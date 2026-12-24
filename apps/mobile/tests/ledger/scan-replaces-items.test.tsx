import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { act } from '@testing-library/react-native';
import {
  formButton,
  menuFields,
  openEditExpense,
  resetPhone,
  storedExpenses,
  watchAlerts,
} from '../acceptance/ledger-expense-app';
import { phoneDatabaseWithReads } from '../acceptance/ledger-expense-list-app';
import {
  addGroupExpense,
  addItem,
  chooseGroup,
  chooseWay,
  fillDiscount,
  itemAmountField,
  itemNameField,
  itemTexts,
  itemsFor,
  pressItemPeople,
  removeItem,
  startWithGroups,
} from '../acceptance/ledger-group-expense-app';
import {
  DELI,
  GROCER,
  doScan,
  formShows,
  openNewExpenseAtRest,
  receipt,
  setScanning,
} from '../acceptance/ledger-scan-app';
import { letAllGo, resetScanner } from '../acceptance/receipt-scanner-stand-in';
import { allowWrites, settle } from '../acceptance/shell-appearance-app';
import type { Database } from '../../src/storage';

// What a scan does to the items that are on the form: cases that the acceptance tests leave open.
// The receipts are made up.

let mockOpen: () => Promise<Database>;

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () => mockOpen(),
}));

jest.mock('../../src/ledger/receipt-scanner', () =>
  jest.requireActual('../acceptance/receipt-scanner-stand-in'),
);

// Not virtual, as in the expense form's acceptance tests.
jest.mock('expo-localization', () => {
  const phone = () =>
    jest.requireActual<typeof import('../acceptance/ledger-expense-app')>(
      '../acceptance/ledger-expense-app',
    );
  return {
    ...jest.requireActual<object>('expo-localization'),
    getLocales: () => phone().phoneLocales(),
    getCalendars: () => phone().phoneCalendars(),
    useLocales: () => phone().phoneLocales(),
    useCalendars: () => phone().phoneCalendars(),
  };
});

let directory: string;

beforeEach(() => {
  jest.clearAllMocks();
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'scan-replaces-items-'));
  mockOpen = async () => phoneDatabaseWithReads(path.join(directory, 'app.db'));
  allowWrites();
  resetPhone();
  resetScanner();
  watchAlerts();
});

afterEach(async () => {
  letAllGo();
  await settle();
  jest.restoreAllMocks();
  fs.rmSync(directory, { recursive: true, force: true });
});

const DELI_ITEMS = [
  ['Soup', '6.50'],
  ['Rye Bread', '4.00'],
];
const GROCER_ITEMS = [
  ['Olive Oil', '17.00'],
  ['Pears', '6.00'],
];

/** New Expense, split By item in Brisbane, with scanning on. */
async function openByItem() {
  await startWithGroups({ Brisbane: ['Casey', 'Blake'] });
  await setScanning(true);
  await openNewExpenseAtRest();
  await chooseGroup('Brisbane');
  await chooseWay('By item');
}

function expectNoFocus() {
  for (const item of [1, 2]) {
    expect(itemNameField(item).props.autoFocus).not.toBe(true);
    expect(itemAmountField(item).props.autoFocus).not.toBe(true);
  }
}

test('gives no item of the receipt the focus of one that was added and removed', async () => {
  await openByItem();
  await addItem();
  expect(itemNameField(1).props.autoFocus).toBe(true);
  await removeItem(1);

  await doScan([DELI]);

  expect(itemTexts()).toEqual(DELI_ITEMS);
  expectNoFocus();
});

test('keeps an empty item, and whom it is for, when the receipt has no items', async () => {
  await openByItem();
  await addItem();
  await pressItemPeople(1, 'Casey');
  const people = itemsFor();
  expect(people).not.toEqual(['Everyone']);

  await doScan([receipt({ items: [], total: '23.00' })]);

  expect(formShows().amount).toBe('23.00');
  expect(itemTexts()).toEqual([['', '']]);
  expect(itemsFor()).toEqual(people);
});

test('hands no open field or For list of an item over to one of the next receipt', async () => {
  await openByItem();
  await doScan([DELI]);
  const nameField = itemNameField(1);
  const [forList] = menuFields().filter(({ props }) => props.label === 'For');
  const casey = forList.props.options.find(({ name }) => name === 'Casey')!.id;

  await doScan([GROCER]);

  expect(itemTexts()).toEqual(GROCER_ITEMS);
  // Compared here: Jest cannot write a field into its report.
  expect(itemNameField(1) === nameField).toBe(false);
  await act(async () => forList.props.onSelect(casey));
  await settle();
  expect(itemsFor()).toEqual(['Everyone', 'Everyone']);
});

// Wine is the only item and what is left over follows the items, so each owes half either way.
test("can save another discount that changes nobody's share", async () => {
  await startWithGroups({ Brisbane: ['Casey', 'Blake'] });
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: ['Taylor (You)', 'Casey'],
    items: [{ name: 'Wine', amount: '30' }],
    discount: '10',
    leftOver: 'In proportion',
  });
  const [{ id }] = await storedExpenses();
  await openEditExpense(id);
  expect(formButton('Save').disabled).toBe(true);

  await fillDiscount('9');

  expect(formButton('Save').disabled).toBe(false);
});
