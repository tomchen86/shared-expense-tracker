import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  fillForm,
  resetPhone,
  watchAlerts,
} from '../acceptance/ledger-expense-app';
import { phoneDatabaseWithReads } from '../acceptance/ledger-expense-list-app';
import {
  chooseGroup,
  chooseWay,
  discountText,
  itemSentenceTexts,
  itemTexts,
  leftOver,
  startWithGroups,
} from '../acceptance/ledger-group-expense-app';
import {
  doScan,
  openNewExpenseAtRest,
  receipt,
  setScanning,
} from '../acceptance/ledger-scan-app';
import { letAllGo, resetScanner } from '../acceptance/receipt-scanner-stand-in';
import { allowWrites, settle } from '../acceptance/shell-appearance-app';
import type { Database } from '../../src/storage';

// Which charges of a receipt the form tries before it says that the items do not come to the
// amount: cases that the acceptance tests of the sentence leave open. The receipt is made up, and
// its items come to 10.50.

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
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'receipt-charges-'));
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

const FIVE_CHARGES = [
  ['Sales Tax', '0.75'],
  ['City Tax', '0.40'],
  ['Service Charge', '1.05'],
  ['Tip', '2.00'],
  ['Card Fee', '0.16'],
] as const;

/** Scans a receipt with these rows below its items, for an expense that is split By item. */
async function scan(total: string, ...below: (readonly [string, string])[]) {
  await startWithGroups({ Brisbane: ['Casey'] });
  await setScanning(true);
  await openNewExpenseAtRest();
  await doScan([
    receipt({
      store: 'Harbour Deli',
      date: '14/10/2026',
      items: [
        ['Soup', '6.50'],
        ['Rye Bread', '4.00'],
        ['Subtotal', '10.50'],
        ...below,
      ],
      total,
    }),
  ]);
  await chooseGroup('Brisbane');
  await chooseWay('By item');
  expect(itemTexts()).toEqual([
    ['Soup', '6.50'],
    ['Rye Bread', '4.00'],
  ]);
}

// Neither the charges before it nor those after it: they are not taken off one after another, and
// more than two can be missing.
test('says nothing when only the fourth of five charges is in the amount', async () => {
  await scan('14.86', ...FIVE_CHARGES);

  await fillForm({ amount: '12.50' });

  expect(leftOver()).toBe('Left over $2.00, Shared equally');
  expect(itemSentenceTexts()).toEqual([]);
});

test('counts no money off among the five charges of which some may be missing', async () => {
  await scan('12.86', ['Voucher', '-2.00'], ...FIVE_CHARGES);
  expect(discountText()).toBe('2.00');
  expect(leftOver()).toBe('Left over $4.36, Shared equally');
  expect(itemSentenceTexts()).toEqual([]);

  // Without the tip.
  await fillForm({ amount: '10.86' });

  expect(leftOver()).toBe('Left over $2.36, Shared equally');
  expect(itemSentenceTexts()).toEqual([]);
});

test('counts two charges of the same amount as two', async () => {
  await scan('12.00', ['State Tax', '0.75'], ['City Tax', '0.75']);

  expect(leftOver()).toBe('Left over $1.50, Shared equally');
  expect(itemSentenceTexts()).toEqual([]);
});

test('tries no choice of six charges, not even among the five largest', async () => {
  await scan('15.86', ...FIVE_CHARGES, ['Donation', '1.00']);
  expect(itemSentenceTexts()).toEqual([]);

  // Without the card fee, the smallest.
  await fillForm({ amount: '15.70' });

  expect(itemSentenceTexts()).toEqual([
    "There's a $0.16 mismatch. Items may be missing or misread.",
  ]);
});
