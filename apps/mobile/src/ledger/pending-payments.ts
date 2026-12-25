import { notifiedPayments, type NotifiedPayment } from '@shared-expense/domain';
// Not from the index, which loads a screen: the sync loads this file (ADR-0027).
import { listCategories, type Category } from '../categories/repository';
import type { SqlExecutor } from '../storage';
import {
  readEnteredExpenses,
  type EnteredExpense,
  type ListIdentity,
  type ListSelection,
} from './expense-list';
import { categoriesForStores, isAtStore } from './expenses';
import { hasFilter } from './list-filter';
import { listRecordedPayments } from './recorded-payments';

/** A payment that the recorded payments tell of, with its day (LEDGER-716.1). */
export interface DatedPayment extends NotifiedPayment {
  /** The ID of the first of its notifications. */
  id: string;
  /** YYYY-MM-DD, where the phone was when it arrived. */
  date: string;
  /** Its place in the order of arrival, by ID at the same moment. */
  arrivedOrder: number;
}

/** A payment that no expense takes off, as its row shows it (LEDGER-716.1). */
export interface PendingPayment extends DatedPayment {
  category: Category;
}

/** The last moment whose date has a year of four digits. */
const LAST_MOMENT = Date.UTC(10000, 0) - 1;

/** The date in UTC of any moment, also of one that no phone gives and only an edited file brings. */
const dateOf = (moment: number) =>
  new Date(Math.min(Math.max(moment, 0), LAST_MOMENT))
    .toISOString()
    .slice(0, 10);

export const isPendingPayment = (item: object): item is PendingPayment =>
  'notificationIds' in item;

/** What was paid, when that is known (LEDGER-711.1). */
export const amountPaid = ({ amounts }: NotifiedPayment) =>
  amounts.length === 1 ? amounts[0] : undefined;

/**
 * The payments that the recorded payments tell of, in the order in which they arrived.
 * `regionCurrency` is the currency of the phone's region now, for one that was recorded without
 * its own (LEDGER-708.1).
 */
export async function readPayments(
  database: SqlExecutor,
  regionCurrency: string,
): Promise<DatedPayment[]> {
  return notifiedPayments(
    await listRecordedPayments(database),
    regionCurrency,
  ).map((payment, arrivedOrder) => ({
    ...payment,
    id: payment.notificationIds[0],
    date: dateOf(payment.arrivedAt + payment.utcOffsetMinutes * 60_000),
    arrivedOrder,
  }));
}

/**
 * `payments`, in the order in which they arrived, without those that `expenses`, of their days and
 * in the order in which they were added, take off: each expense one (LEDGER-720.1).
 */
export function withoutEntered<Payment extends DatedPayment>(
  payments: readonly Payment[],
  expenses: readonly EnteredExpense[],
): Payment[] {
  const left = new Set(payments);
  const ofDay = new Map<string, Payment[]>();
  for (const payment of payments) {
    const others = ofDay.get(payment.date);
    if (others) others.push(payment);
    else ofDay.set(payment.date, [payment]);
  }
  for (const expense of expenses) {
    const fitting = ofDay
      .get(expense.date)!
      .filter(
        (payment) =>
          left.has(payment) &&
          payment.amounts.some(
            ({ currency, amountMinor }) =>
              currency === expense.currency &&
              (amountMinor === expense.amountMinor ||
                amountMinor === expense.yourPaid),
          ),
      );
    // Which of them, LEDGER-721.1 says.
    const taken =
      fitting.find(
        ({ title }) => title !== null && isAtStore(expense, title),
      ) ??
      fitting.find(amountPaid) ??
      fitting[0];
    left.delete(taken);
  }
  return [...left];
}

/** Those of `payments` that no expense takes off, each with its category (LEDGER-724.1). */
export async function readPendingPayments(
  database: SqlExecutor,
  identity: ListIdentity,
  payments: readonly DatedPayment[],
): Promise<PendingPayment[]> {
  if (payments.length === 0) return [];
  const pending = withoutEntered(
    payments,
    await readEnteredExpenses(database, identity, [
      ...new Set(payments.map(({ date }) => date)),
    ]),
  );
  const { personalSpaceId } = identity;
  const [found, categories] = await Promise.all([
    categoriesForStores(
      database,
      pending.flatMap(({ title }) => title ?? []),
      personalSpaceId,
    ),
    listCategories(database, personalSpaceId),
  ]);
  const byId = new Map(categories.map((category) => [category.id, category]));
  const uncategorized = categories.find((each) => each.isUncategorized)!;
  return pending.map((payment) => ({
    ...payment,
    category: byId.get(found.get(payment.title ?? '') ?? '') ?? uncategorized,
  }));
}

/** Those of `payments` that the expense list shows: none with a search or a filter (LEDGER-719.1). */
export function paymentsInList(
  payments: readonly PendingPayment[],
  { dates, filter }: ListSelection,
  query: string,
): readonly PendingPayment[] {
  if (query !== '' || hasFilter(filter)) return [];
  return dates
    ? payments.filter(({ date }) => date >= dates.from && date <= dates.to)
    : payments;
}
