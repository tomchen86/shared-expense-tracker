import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { listExpenses } from '../../src/ledger';
import type { Seed } from '../../src/shell/e2e-seed';
import { inTheApp, type Phone } from './backup-app';
import {
  amountField,
  categoryButton,
  dateField,
  doAction,
  expectForm,
  expectFormClosed,
  formCategory,
  formCurrency,
  formScreen,
  nameOf,
  noteField,
  press,
  titleField,
} from './ledger-expense-app';
import { drawnTexts, expensesRoot, linesIn } from './ledger-expense-list-app';
import {
  at,
  expectRows,
  open,
  record,
  row,
  wallet,
  write,
  type Notification,
} from './ledger-pending-payments-app';
import { storeRowValue } from './ledger-store-app';
import { settle } from './shell-appearance-app';
import { navigationBars, push } from './shell-tabs-app';

// What the user makes of a pending payment: New Expense opened from it, and its dismissal
// (LEDGER-730.1 to LEDGER-749.1). The phone is that of ledger-pending-payments-app, and the
// payments are those of the scenarios: Bean Bar's and, an hour later, Green Grocer's, so that a
// rule that takes the wrong one of two shows. Every notification, card and shop here is made up.

/** Bean Bar's payment: Wallet's $4.50 of today at noon. */
export const beanBar = (rest: Notification & { amount?: string } = {}) =>
  wallet('Bean Bar, Newtown', rest);

/** Green Grocer's payment: Wallet's $20.00 of an hour later. */
export const greenGrocer = (rest: Notification & { amount?: string } = {}) =>
  wallet('Green Grocer', { amount: '$20.00', arrivedAt: at('13:00'), ...rest });

/** The rows of the two, as the list has them: the later one first. */
export const BOTH = ['Green Grocer', 'Bean Bar'];

/**
 * Starts the app on `phone`, which has what `seed` says and these payments, Bean Bar's and Green
 * Grocer's unless given, once the rows titled `titles` show.
 */
export async function startWith(
  phone: Phone,
  titles: readonly string[] = BOTH,
  notifications: readonly Notification[] = [beanBar(), greenGrocer()],
  seed: Seed = {},
) {
  await write(phone, seed);
  record(phone, ...notifications);
  const app = await open(phone);
  await expectRows(titles);
  return app;
}

/** Taps the row of the payment titled `title`, and waits for the form that it opens. */
export async function openFrom(title: string) {
  await fireEvent.press(row(title));
  await expectForm('New Expense');
}

/** Opens New Expense, which is titled `title`, by the URL that has `payment` in it. */
export async function openByUrl(payment: string, title = 'New Expense') {
  await push(`/expenses/new?payment=${payment}`);
  if (title === 'New Expense') await expectForm(title);
  else
    await waitFor(() =>
      expect(navigationBars().map(({ props }) => props.title)).toContain(title),
    );
}

/** Taps the row of the payment titled `title`, and Add on the form that it opens. */
export async function enter(title: string) {
  await openFrom(title);
  await press('Add');
  await expectFormClosed();
}

/** Uses the Dismiss payment action of the row titled `title`, as a screen reader does. */
export const dismissByAction = (title: string) =>
  doAction(expensesRoot(), nameOf(row(title)), 'Dismiss payment');

/** What says that a dismissal or its Undo could not be saved (LEDGER-746.1). */
export const UPDATE_FAILED = [
  'Unable to Update Payment',
  'Your change could not be saved. Please try again.',
];

/** The Undo of the message for the payment titled `title`, if the app shows one (LEDGER-744.1). */
export const undoDismissal = (title: string) =>
  screen.queryByRole('button', { name: `Undo dismissal of ${title}` });

/** Taps the Undo of the message for the payment titled `title`, and lets the save, if any, finish. */
export async function pressUndoDismissal(title: string) {
  const button = undoDismissal(title);
  if (button === null) throw new Error(`No Undo for ${title}`);
  await fireEvent.press(button);
  await settle();
}

/** What the form holds: its fields, the currency at the amount's left, and its rows. */
export const formHolds = () => ({
  title: String(titleField().props.value),
  amount: String(amountField().props.value),
  currency: formCurrency(),
  date: dateField().value,
  category: formCategory(),
  store: storeRowValue(),
  note: String(noteField().props.value),
});

/** What the form holds as Bean Bar's payment opens it on a phone that has no expense. */
export const BEAN_BAR = {
  title: 'Bean Bar',
  amount: '4.50',
  currency: 'USD',
  date: '2026-11-18',
  category: 'Uncategorized',
  store: 'Bean Bar',
  note: '',
};

/** What New Expense holds when it is not opened from a payment (LEDGER-14.4). */
export const EMPTY = {
  title: '',
  amount: '',
  currency: 'USD',
  date: '2026-11-18',
  category: 'Food & Dining',
  store: 'None',
  note: '',
};

/**
 * What the form says of the payment's notifications (LEDGER-749.1): the lines between the heading
 * NOTIFICATION and the category, or undefined without that heading.
 */
export function notificationLines() {
  const form = formScreen();
  const [heading, ...others] = drawnTexts(form, 'NOTIFICATION');
  if (heading === undefined) return undefined;
  if (others.length > 0) throw new Error('The form has two such headings');
  const all = form.queryAll(() => true);
  const isText = (view: (typeof all)[number] | null) =>
    String(view?.type) === 'Text';
  return all
    .slice(all.indexOf(heading) + 1, all.indexOf(categoryButton()))
    .filter((view) => isText(view) && !isText(view.parent))
    .flatMap(linesIn);
}

/** Another screen comes over the form, as from a link, and the form is in front again. */
export async function leaveFormAndComeBack() {
  await push('/backup-probe');
  await settle();
  await act(async () => router.back());
  await expectForm('New Expense');
}

/** The expenses that the running app has stored, not in the trash, as [title, amount, currency, date]. */
export const storedNow = async () =>
  (await inTheApp(listExpenses)).map(
    ({ title, amountMinor, currency, date }) =>
      [title, amountMinor, currency, date] as const,
  );

/** What the running app has stored of the payments that were dismissed or entered. */
export const marksNow = () =>
  inTheApp(async (database) => [
    ...(await database.all('SELECT * FROM dismissed_payments')),
    ...(await database.all('SELECT * FROM entered_payments')),
  ]);
