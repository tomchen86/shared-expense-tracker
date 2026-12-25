import { notifiedPayments, type NotifiedPayment } from '@shared-expense/domain';
// Not from the index, which loads a screen: the sync loads this file (ADR-0027).
import { listCategories, type Category } from '../categories/repository';
import type { Database, SqlExecutor } from '../storage';
import {
  readEnteredExpenses,
  type EnteredExpense,
  type ListIdentity,
  type ListSelection,
} from './expense-list';
import {
  categoriesForStores,
  isAtStore,
  notifyExpensesChanged,
} from './expenses';
import { hasFilter } from './list-filter';
import {
  markDismissed,
  readSettledPayments,
  unmarkDismissed,
} from './payment-marks';
import {
  listRecordedPayments,
  type RecordedPayment,
} from './recorded-payments';

/** A payment that the recorded payments tell of, with its day (LEDGER-716.2). */
export interface DatedPayment extends NotifiedPayment {
  /** The ID of the first of its notifications. */
  id: string;
  /** YYYY-MM-DD, where the phone was when it arrived. */
  date: string;
  /** Its place in the order of arrival, by ID at the same moment. */
  arrivedOrder: number;
}

/** A payment that is on the expense list, as its row shows it (LEDGER-716.2). */
export interface PendingPayment extends DatedPayment {
  category: Category;
}

/** A pending payment as New Expense opens from it (LEDGER-730.1). */
export interface PaymentToEnter extends PendingPayment {
  /** What its notifications said, a text to a line (LEDGER-749.1). */
  texts: string[];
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
 * The payments that `recorded` tell of, in the order in which they arrived. `regionCurrency` is
 * the currency of the phone's region now, for one that was recorded without its own
 * (LEDGER-708.1).
 */
const datedPayments = (
  recorded: readonly RecordedPayment[],
  regionCurrency: string,
): DatedPayment[] =>
  notifiedPayments(recorded, regionCurrency).map((payment, arrivedOrder) => ({
    ...payment,
    id: payment.notificationIds[0],
    date: dateOf(payment.arrivedAt + payment.utcOffsetMinutes * 60_000),
    arrivedOrder,
  }));

/** The payments of all recorded payments, as `datedPayments` gives them. */
export const readPayments = async (
  database: SqlExecutor,
  regionCurrency: string,
) => datedPayments(await listRecordedPayments(database), regionCurrency);

/**
 * `payments`, in the order in which they arrived, without those that `expenses`, of their days and
 * in the order in which they were added, take off: each expense one (LEDGER-720.2).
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

/**
 * Those of `payments` that are pending, each with its category (LEDGER-724.1): not one that was
 * dismissed or entered, nor one that another expense takes off. Whatever asks whether a payment is
 * pending asks this.
 */
export async function readPendingPayments(
  database: SqlExecutor,
  identity: ListIdentity,
  payments: readonly DatedPayment[],
): Promise<PendingPayment[]> {
  if (payments.length === 0) return [];
  // The marks come first, so that no expense takes off a payment that is off the list already. One
  // on any of its notifications counts, for another can have joined them since (LEDGER-741.1).
  const settled = await readSettledPayments(database);
  const unsettled = payments.filter(
    ({ notificationIds }) => !notificationIds.some((id) => settled.has(id)),
  );
  if (unsettled.length === 0) return [];
  const pending = withoutEntered(
    unsettled,
    await readEnteredExpenses(database, identity, [
      ...new Set(unsettled.map(({ date }) => date)),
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

/** Whether there is something to see in a text. The phone also draws characters that Hermes does not know. */
const saysSomething = (text: string | null): text is string =>
  text !== null && /[^\s\p{Cc}\p{Cf}]/u.test(text);

/** What the notification said, a text to a line, without the app's name (LEDGER-749.1). */
const textsOf = ({ title, subtitle, body, longText }: RecordedPayment) =>
  [title, subtitle, saysSomething(longText) ? longText : body].filter(
    saysSomething,
  );

/**
 * The pending payment that the recorded payment `id` belongs to, for New Expense to open from;
 * undefined when there is none (LEDGER-736.1).
 */
export async function readPaymentToEnter(
  database: SqlExecutor,
  identity: ListIdentity,
  regionCurrency: string,
  id: string,
): Promise<PaymentToEnter | undefined> {
  const recorded = await listRecordedPayments(database);
  const payment = (
    await readPendingPayments(
      database,
      identity,
      datedPayments(recorded, regionCurrency),
    )
  ).find(({ notificationIds }) => notificationIds.includes(id));
  return (
    payment && {
      ...payment,
      texts: payment.notificationIds.flatMap((each) =>
        textsOf(recorded.find((one) => one.id === each)!),
      ),
    }
  );
}

/** Dismisses the payment (LEDGER-741.1); false when it was dismissed already. */
export async function dismissPayment(
  database: Database,
  { notificationIds }: NotifiedPayment,
): Promise<boolean> {
  const changed = await markDismissed(database, notificationIds);
  notifyExpensesChanged(database);
  return changed;
}

/** Takes the payment's dismissal back (LEDGER-745.1). */
export async function takeDismissalBack(
  database: Database,
  { notificationIds }: NotifiedPayment,
): Promise<void> {
  await unmarkDismissed(database, notificationIds);
  notifyExpensesChanged(database);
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
