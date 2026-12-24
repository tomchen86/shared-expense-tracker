import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { ActionSheetIOS } from 'react-native';
import type { Database } from '../../src/storage';
import {
  categoryNamed,
  expectFormClosed,
  fillForm,
  formCategory,
  phoneDatabase,
  press,
  resetPhone,
  setRegionCurrency,
  startExpenses,
  storedExpenses,
  watchAlerts,
} from './ledger-expense-app';
import {
  allowReads,
  failReads,
  holdStoreLookups,
  phoneDatabaseWithReads,
} from './ledger-expense-list-app';
import {
  categoryIn,
  chooseGroup,
  setSplit,
  startWithGroups,
  storedGroup,
} from './ledger-group-expense-app';
import {
  DELI,
  DELI_FILLED,
  EMPTY,
  GROCER,
  SIGN,
  doScan,
  formShows,
  openNewExpenseAtRest,
  scanButton,
  scanEnds,
  setScanning,
  stopReading,
} from './ledger-scan-app';
import {
  groupHasCategory,
  named,
  phoneHas,
  receiptOf,
  type Seeded,
} from './ledger-scan-store-app';
import { announcements } from './ledger-trash-app';
import {
  letAllGo,
  resetScanner,
  userChooses,
  type StandInPage,
} from './receipt-scanner-stand-in';
import { allowWrites, settle } from './shell-appearance-app';
import { invoiceCodes } from './taiwan-invoice-codes';

// The category that a scan's store brings to New Expense (LEDGER-664.1), and what the screen reader
// says of it (LEDGER-665.1): the category of the last expense at the store, which is looked up in
// the phone's database once the receipt is read, or else the merchant list's (LEDGER-520.1 to
// LEDGER-525.1). A test can hold that look-up, and do something meanwhile.
//
// Runs on iOS. Each test starts the app on a phone database file of its own, in Taipei on
// 2026-10-30, in a region whose currency is USD unless the test sets another.

let mockOpen: () => Promise<Database>;

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () => mockOpen(),
}));

jest.mock('../../src/ledger/receipt-scanner', () =>
  jest.requireActual('./receipt-scanner-stand-in'),
);

// Not virtual, as in ledger-expense-form.test.tsx.
jest.mock('expo-localization', () => {
  const phone = () =>
    jest.requireActual<typeof import('./ledger-expense-app')>(
      './ledger-expense-app',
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
let file: string;
let alerts: ReturnType<typeof watchAlerts>;

beforeEach(() => {
  jest.clearAllMocks();
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'scan-category-'));
  file = path.join(directory, 'app.db');
  mockOpen = async () => phoneDatabaseWithReads(file);
  phoneDatabase(file);
  allowReads();
  allowWrites();
  resetPhone();
  resetScanner();
  alerts = watchAlerts();
  jest
    .spyOn(ActionSheetIOS, 'showActionSheetWithOptions')
    .mockImplementation(() => undefined);
});

afterEach(async () => {
  allowReads();
  letAllGo();
  await settle();
  jest.restoreAllMocks();
  fs.rmSync(directory, { recursive: true, force: true });
});

const AT_THE_DELI: Seeded = {
  store: named('Harbour Deli'),
  category: 'Shopping',
};
const NETFLIX = receiptOf('Netflix');

/** Opens New Expense on a phone with these expenses, the last one the latest. */
async function openFormAfter(...expenses: Seeded[]) {
  await startExpenses();
  await setScanning(true);
  await phoneHas(file, ...expenses);
  await openNewExpenseAtRest();
  expect(formCategory()).toBe('Food & Dining');
}

/** The same on a phone with the groups Brisbane and Tokyo, in one of which `category` is new. */
async function openFormWithGroups(expenses: Seeded[], category?: string) {
  await startWithGroups({ Brisbane: ['Casey'], Tokyo: ['Casey'] });
  if (category !== undefined)
    await groupHasCategory(file, 'Brisbane', category);
  await setScanning(true);
  await phoneHas(file, ...expenses);
  await openNewExpenseAtRest();
  expect(formCategory()).toBe('Food & Dining');
}

/** Scans the receipt until the category of its store is being looked up, and holds that. */
async function scanUntilLookUp(scanned: StandInPage) {
  const lookUps = holdStoreLookups();
  userChooses([scanned]);
  await scanButton().tap();
  await settle();
  await settle();
  expect(lookUps.held()).toBeGreaterThan(0);
  return {
    answer: async () => {
      await lookUps.release();
      await settle();
      await settle();
    },
  };
}

test('[LEDGER-664.1] takes the category of the last expense at the store, and keeps it when the title changes', async () => {
  await openFormAfter(AT_THE_DELI);

  await doScan([DELI]);
  expect(formShows()).toEqual(DELI_FILLED);
  expect(formCategory()).toBe('Shopping');

  await fillForm({ title: 'Netflix' });
  expect(formCategory()).toBe('Shopping');
});

test('[LEDGER-664.1] takes the category of the last expense before that of the merchant list', async () => {
  await openFormAfter({ title: 'Netflix', category: 'Shopping' });

  await doScan([NETFLIX]);

  expect(formShows().title).toBe('Netflix');
  expect(formCategory()).toBe('Shopping');
});

test('[LEDGER-664.1] looks a merchant up by the name that the receipt prints, not by that of the list', async () => {
  await openFormAfter({ title: 'Starbucks Northcote', category: 'Shopping' });

  await doScan([receiptOf('STARBUCKS NORTHCOTE')]);

  expect(formShows().title).toBe('Starbucks');
  expect(formCategory()).toBe('Shopping');
});

test('[LEDGER-664.1] takes the category of the typed title only for a store that has none', async () => {
  await openFormAfter();
  await fillForm({ title: 'Netflix' });

  await doScan([DELI]);
  expect(formCategory()).toBe('Entertainment');

  await doScan([receiptOf('Zara Northcote')]);
  expect(formShows()).toEqual({ ...DELI_FILLED, title: 'Netflix' });
  expect(formCategory()).toBe('Shopping');
});

test('[LEDGER-664.1] keeps the category that the user chose before the scan', async () => {
  await openFormAfter(AT_THE_DELI);
  await fillForm({ category: 'Travel' });

  await doScan([DELI]);
  expect(formShows()).toEqual(DELI_FILLED);
  expect(formCategory()).toBe('Travel');

  // A form on which the user chose none gets the store's.
  await press('Add');
  await expectFormClosed();
  await phoneHas(file, AT_THE_DELI);
  await openNewExpenseAtRest();
  await doScan([DELI]);
  expect(formCategory()).toBe('Shopping');
});

test('[LEDGER-664.1] keeps the category that the user chose while the store’s was looked up', async () => {
  await openFormAfter(AT_THE_DELI);
  const lookUp = await scanUntilLookUp(DELI);

  await fillForm({ category: 'Travel' });
  await lookUp.answer();
  await scanEnds();

  expect(formShows()).toEqual(DELI_FILLED);
  expect(formCategory()).toBe('Travel');
});

test('[LEDGER-664.1] keeps the title and the amount that the user typed while the category was looked up', async () => {
  await openFormAfter(AT_THE_DELI);
  const lookUp = await scanUntilLookUp(DELI);

  await fillForm({ title: 'Lunch', amount: '12' });
  await lookUp.answer();
  await scanEnds();

  expect(formShows()).toEqual({
    title: 'Lunch',
    amount: '12',
    date: DELI_FILLED.date,
  });
  expect(formCategory()).toBe('Shopping');
});

test('[LEDGER-664.1] takes the store’s category in the space that the form changes to', async () => {
  await openFormWithGroups([
    { ...AT_THE_DELI, category: 'Travel', group: 'Brisbane' },
    AT_THE_DELI,
  ]);
  await doScan([DELI]);
  expect(formCategory()).toBe('Shopping');

  await chooseGroup('Brisbane');
  await settle();
  expect(formCategory()).toBe('Travel');

  await setSplit(false);
  await settle();
  expect(formCategory()).toBe('Shopping');
});

test('[LEDGER-664.1] takes the category of the space chosen while the store’s was looked up in another', async () => {
  await openFormWithGroups([
    { ...AT_THE_DELI, category: 'Travel', group: 'Brisbane' },
    AT_THE_DELI,
  ]);
  const lookUp = await scanUntilLookUp(DELI);

  await chooseGroup('Brisbane');
  await lookUp.answer();
  await scanEnds();
  expect(formShows()).toEqual(DELI_FILLED);
  expect(formCategory()).toBe('Travel');

  await press('Add');
  await expectFormClosed();
  const { id } = await storedGroup(file, 'Brisbane');
  expect(await storedExpenses()).toContainEqual(
    expect.objectContaining({
      title: 'Harbour Deli',
      spaceId: id,
      category: await categoryIn(file, id, 'Travel'),
    }),
  );
});

test('[LEDGER-664.1] keeps nothing of a space that the form has left before its answer', async () => {
  await openFormWithGroups(
    [{ ...AT_THE_DELI, category: 'Flights', group: 'Brisbane' }],
    'Flights',
  );
  await doScan([DELI]);
  const lookUps = holdStoreLookups();
  await chooseGroup('Brisbane');
  await settle();
  expect(lookUps.held()).toBeGreaterThan(0);

  await chooseGroup('Tokyo');
  await lookUps.release();
  await settle();
  await settle();
  expect(formCategory()).toBe('Food & Dining');

  await chooseGroup('Brisbane');
  await settle();
  expect(formCategory()).toBe('Flights');
});

test.each([
  ['another store', 'USD', () => GROCER, 'Food & Dining'],
  [
    'an invoice',
    'TWD',
    () => ({ codes: invoiceCodes({ date: '1151016' }) }),
    'Food & Dining',
  ],
  ['nothing read', 'USD', () => SIGN, 'Shopping'],
])(
  '[LEDGER-664.1] goes by the receipt read last: %s',
  async (_, currency, second, category) => {
    setRegionCurrency(currency);
    await openFormAfter(AT_THE_DELI);
    await doScan([DELI]);
    expect(formCategory()).toBe('Shopping');

    await doScan([second()]);

    expect(formCategory()).toBe(category);
  },
);

test('[LEDGER-664.1] fills in the rest and says nothing when the expenses cannot be read', async () => {
  await openFormAfter(AT_THE_DELI);
  failReads();

  await doScan([DELI]);
  expect(formShows()).toEqual(DELI_FILLED);
  expect(formCategory()).toBe('Food & Dining');
  expect(alerts.shown()).toEqual([]);

  allowReads();
  await doScan([DELI]);
  expect(formCategory()).toBe('Shopping');
});

test('[LEDGER-664.1] saves the expense as it was when Add is tapped while the category is looked up', async () => {
  await openFormAfter(AT_THE_DELI);
  await fillForm({ title: 'Coffee run', amount: '8.75' });
  const lookUp = await scanUntilLookUp(DELI);

  await press('Add');
  await expectFormClosed();
  await lookUp.answer();

  expect(await storedExpenses()).toContainEqual(
    expect.objectContaining({
      title: 'Coffee run',
      amountMinor: 875,
      currency: 'USD',
      date: '2026-10-30',
      category: await categoryNamed('Food & Dining'),
    }),
  );
  expect(alerts.shown()).toEqual([]);
});

test('[LEDGER-664.1] fills in nothing on the next form when the first is closed while the category is looked up', async () => {
  await openFormAfter(AT_THE_DELI);
  const lookUp = await scanUntilLookUp(DELI);

  await press('Cancel');
  await expectFormClosed();
  await openNewExpenseAtRest();
  await lookUp.answer();

  expect(formShows()).toEqual(EMPTY);
  expect(formCategory()).toBe('Food & Dining');
  expect(alerts.shown()).toEqual([]);
});

test('[LEDGER-664.1] fills in nothing when Stop Reading is tapped while the category is looked up', async () => {
  await openFormAfter(AT_THE_DELI);
  const lookUp = await scanUntilLookUp(DELI);

  await stopReading();
  await lookUp.answer();

  expect(formShows()).toEqual(EMPTY);
  expect(formCategory()).toBe('Food & Dining');
  expect(alerts.shown()).toEqual([]);
});

/** What the screen reader was asked to read about the category and the end of a scan. */
const said = () =>
  announcements().filter((text) =>
    /^(Category set to |Finished Reading$)/.test(text),
  );

test('[LEDGER-665.1] tells the screen reader the category that the scan ends with, once and before the end', async () => {
  await openFormAfter({ title: 'Netflix', category: 'Shopping' });

  await doScan([NETFLIX]);
  expect(said()).toEqual(['Category set to Shopping', 'Finished Reading']);

  await doScan([DELI]);
  expect(said().slice(2)).toEqual([
    'Category set to Food & Dining',
    'Finished Reading',
  ]);
});

test('[LEDGER-665.1] tells nothing of a category that stays, or that another space brings', async () => {
  await openFormWithGroups([
    { ...AT_THE_DELI, category: 'Travel', group: 'Brisbane' },
    { ...AT_THE_DELI, category: 'Food & Dining' },
  ]);

  await doScan([DELI]);
  expect(formCategory()).toBe('Food & Dining');
  await chooseGroup('Brisbane');
  await settle();
  expect(formCategory()).toBe('Travel');

  expect(said()).toEqual(['Finished Reading']);
});
