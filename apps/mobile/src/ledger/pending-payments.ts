import { notifiedPayments, type NotifiedPayment } from '@shared-expense/domain';
import { listCategories, type Category } from '../categories';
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

export const isPendingPayment = (item: object): item is PendingPayment =>
  'notificationIds' in item;

/** What was paid, when that is known (LEDGER-711.1). */
export const amountPaid = ({ amounts }: NotifiedPayment) =>
  amounts.length === 1 ? amounts[0] : undefined;

/**
 * The payments that the recorded payments tell of, in the order in which they arrived.
 * `regionCurrency` is the currency of the phone's region now (LEDGER-708.1).
 */
export async function readPayments(
  database: SqlExecutor,
  regionCurrency: string,
): Promise<DatedPayment[]> {
  const recorded = await listRecordedPayments(database);
  return notifiedPayments(
    // ponytail: both go once recorded_payments has them (#500).
    recorded.map((payment) => ({
      ...payment,
      utcOffsetMinutes: -new Date(payment.arrivedAt).getTimezoneOffset(),
      regionCurrency: null,
    })),
    regionCurrency,
  ).map((payment, arrivedOrder) => ({
    ...payment,
    id: payment.notificationIds[0],
    date: new Date(payment.arrivedAt + payment.utcOffsetMinutes * 60_000)
      .toISOString()
      .slice(0, 10),
    arrivedOrder,
  }));
}

/**
 * `payments`, in the order in which they arrived, without those that `expenses`, in the order in
 * which they were added, take off: each expense one (LEDGER-720.1).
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
    const fitting = (ofDay.get(expense.date) ?? []).filter(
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
