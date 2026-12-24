import { within } from '@testing-library/react-native';
import { openNodeDatabase } from '../../src/storage/node';
import {
  expectFormClosed,
  formScreen,
  nameOf,
  press,
  storedExpenses,
} from './ledger-expense-app';
import {
  discountField,
  itemAmountField,
  itemCount,
  itemNameField,
  startWithGroups,
} from './ledger-group-expense-app';
import {
  doScan,
  openNewExpenseAtRest,
  receipt,
  setScanning,
} from './ledger-scan-app';
import type { StandInPage } from './receipt-scanner-stand-in';

// The items of a personal expense (LEDGER-630.1 to LEDGER-638.1): the receipts that the tests
// scan, the heading ITEMS on the form, and what the phone's database holds of the items. The
// fields and buttons are By item's, so the helpers of ledger-group-expense-app read them here
// too: they go by the names a screen reader gives.

/** A row of a receipt: a name, and beside it an amount or nothing. */
export type Row = readonly [string, string?];

/** The deli's receipt (LEDGER-580.2) with these rows in place of its items and its total. */
export const deli = (total: string | undefined, ...items: Row[]) =>
  receipt({
    store: 'Harbour Deli',
    date: '14/10/2026',
    items: [...items],
    total,
  });

export const SOUP: Row = ['Soup', '6.50'];
export const RYE_BREAD: Row = ['Rye Bread', '4.00'];
export const VOUCHER: Row = ['Voucher', '-2.00'];

/** The voucher receipt of LEDGER-630.1: money off an item, off everything, and a tax. */
export const VOUCHER_RECEIPT = deli(
  '8.25',
  SOUP,
  RYE_BREAD,
  ['Bakery Deal', '-1.00'],
  ['Subtotal', '9.50'],
  VOUCHER,
  ['Sales Tax', '0.75'],
);
/** What the fields of its items hold, and what its details list below ITEMS. */
export const VOUCHER_ITEMS = [
  ['Soup', '6.50'],
  ['Rye Bread', '3.00'],
];
export const VOUCHER_LINES = [
  'Soup',
  '$6.50',
  'Rye Bread',
  '$3.00',
  'Discount',
  '-$2.00',
];
export const SOUP_WITH_VOUCHER = deli('4.50', SOUP, VOUCHER);
/** The old price of the bread was read as an item too: 4.00 more than the amount. */
export const OVER = deli('10.50', SOUP, ['Was 5.00 now', '4.00'], RYE_BREAD);
/** The bread's 4.00 was read as 3.00. */
export const MISREAD = deli('10.50', SOUP, ['Rye Bread', '3.00']);
/** The second item's row has only a number, and an amount (LEDGER-618.1). */
export const NAMELESS = deli('10.50', SOUP, ['400123', '4.00']);

/** Twelve items that differ, so that the tenth to the twelfth come after the second (LEDGER-635.1). */
export const TWELVE: Row[] = [
  'Salt',
  'Rice',
  'Tofu',
  'Milk',
  'Eggs',
  'Corn',
  'Figs',
  'Soap',
  'Kale',
  'Oats',
  'Plum',
  'Beef',
].map((name, index) => [name, `${index + 1}.00`]);
/** The grocer's receipt (LEDGER-580.2) with them. */
export const TWELVE_ITEMS = receipt({
  store: 'Elm Grocer',
  date: '20/10/2026',
  items: TWELVE,
  total: '78.00',
});

export const mismatch = (amount: string) =>
  `There's a ${amount} mismatch. Items may be missing or misread.`;
export const NO_NAME =
  'An item has no name. Amounts may be on the wrong items.';

/** Starts with Brisbane, turns scanning on, and opens New Expense with no group. Gives the app. */
export async function openPersonalForm() {
  const app = await startWithGroups({ Brisbane: ['Casey', 'Blake'] });
  await setScanning(true);
  await openNewExpenseAtRest();
  return app;
}

/** Scans this receipt on a new form that is not shared. */
export async function scanPersonal(...pages: StandInPage[]) {
  await openPersonalForm();
  await doScan(pages);
}

/** Taps Add on the open form, and gives the ID of the only expense there is then. */
export async function addTheExpense() {
  await press('Add');
  await expectFormClosed();
  const expenses = await storedExpenses();
  expect(expenses).toHaveLength(1);
  return expenses[0].id;
}

/** Scans this receipt on a new form, taps Add, and gives the expense's ID. */
export async function addPersonal(...pages: StandInPage[]) {
  await scanPersonal(...pages);
  return addTheExpense();
}

/** The heading ITEMS on the form, or null when the form has none. */
export const itemsHeading = () => within(formScreen()).queryByText('ITEMS');

/** Whether the form has anything of a personal expense's items: a heading, a row, a button. */
export const showsItems = () =>
  itemsHeading() !== null ||
  itemCount() > 0 ||
  discountField() !== null ||
  within(formScreen())
    .queryAllByRole('button')
    .some((button) => /^(Add Item|Remove item \d+)$/.test(nameOf(button)));

/** No field of an item takes focus, and neither does the discount's. */
export function expectNoFocus() {
  const fields = Array.from({ length: itemCount() }, (_, index) => [
    itemNameField(index + 1),
    itemAmountField(index + 1),
  ]).flat();
  for (const field of [...fields, discountField()!])
    expect(field.props.autoFocus).not.toBe(true);
}

/** What the lines of a details screen say below ITEMS, up to the next section or the end. */
export function linesUnderItems(lines: string[]): string[] | undefined {
  const start = lines.indexOf('ITEMS');
  if (start < 0) return undefined;
  expect(lines.lastIndexOf('ITEMS')).toBe(start);
  const below = lines.slice(start + 1);
  const end = below.findIndex((line) => line === 'NOTE');
  return end < 0 ? below : below.slice(0, end);
}

/** What the phone's database in `file` holds of personal expenses' items, in the stored order. */
export async function storedItems(file: string) {
  const database = openNodeDatabase(file, { readOnly: true });
  try {
    const items = await database.all<{ name: string | null; amount: number }>(
      'SELECT name, amountMinor AS amount FROM personal_expense_items ORDER BY expenseId, position',
    );
    const discounts = await database.all<{ amount: number }>(
      'SELECT discountMinor AS amount FROM personal_expense_discounts',
    );
    return {
      items: items.map(({ name, amount }) => [name, amount]),
      discounts: discounts.map(({ amount }) => amount),
    };
  } finally {
    await database.close();
  }
}

/** The database holds no item and no discount of a personal expense. */
export const NOTHING_STORED = { items: [], discounts: [] };
