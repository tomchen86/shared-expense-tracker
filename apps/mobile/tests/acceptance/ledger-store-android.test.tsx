import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { screen, within } from '@testing-library/react-native';
import {
  addExpense,
  expectFormClosed,
  fillForm,
  formScreen,
  openEditExpense,
  openNewExpense,
  phoneDatabase,
  press,
  resetPhone,
  startExpenses,
  storedExpenses,
  watchAlerts,
} from './ledger-expense-app';
import { detailLines, expectDetails } from './ledger-expense-list-app';
import { allowWrites, settle } from './shell-appearance-app';
import { push } from './shell-tabs-app';
import type { Database } from '../../src/storage';

// Runs on Android only, as the expense form tests there do: a phone database file of
// its own, in Taipei on 2026-10-30, in a region whose currency is USD. Android shows
// no store (LEDGER-252.1), so a store is put on an expense the way an import from an
// iPhone would bring it: in the phone database, under the columns the backup tests
// name.

let mockOpen: () => Promise<Database>;

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () => mockOpen(),
}));

// Not virtual, as in the iOS file.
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

jest.mock('expo-symbols', () => ({
  ...jest.requireActual('expo-symbols'),
  unstable_getMaterialSymbolSourceAsync: async (symbol: string) => ({
    uri: `material-symbol:${symbol}`,
  }),
}));

let directory: string;
let file: string;

beforeEach(() => {
  jest.clearAllMocks();
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'stores-android-'));
  file = path.join(directory, 'app.db');
  mockOpen = async () => phoneDatabase(file);
  allowWrites();
  resetPhone();
  watchAlerts();
});

afterEach(() => {
  jest.restoreAllMocks();
  fs.rmSync(directory, { recursive: true, force: true });
});

const STARBUCKS = {
  storeName: 'Starbucks Taipei 101',
  storeAddress:
    'No. 7, Section 5, Xinyi Road, Xinyi District, Taipei City, Taiwan 110',
  storeLatitude: 25.033964,
  storeLongitude: 121.564468,
};

/** The store columns of the expense titled `title`, read from the phone database file. */
function storeOf(title: string) {
  const database = new DatabaseSync(file, { readOnly: true });
  try {
    return database
      .prepare(
        'SELECT storeName, storeAddress, storeLatitude, storeLongitude FROM expenses WHERE title = ?',
      )
      .get(title);
  } finally {
    database.close();
  }
}

/** Adds Coffee run through the form, then gives it Starbucks Taipei 101 in the phone database while the app is closed. */
async function startWithCoffeeAtStarbucks() {
  const first = await startExpenses();
  await addExpense();
  await first.unmount();
  await settle();
  const database = new DatabaseSync(file);
  try {
    database
      .prepare(
        'UPDATE expenses SET storeName = ?, storeAddress = ?, storeLatitude = ?, storeLongitude = ? WHERE title = ?',
      )
      .run(
        STARBUCKS.storeName,
        STARBUCKS.storeAddress,
        STARBUCKS.storeLatitude,
        STARBUCKS.storeLongitude,
        'Coffee run',
      );
  } finally {
    database.close();
  }
  await startExpenses();
  const [coffee] = await storedExpenses();
  return coffee.id;
}

test('[LEDGER-252.1] shows no Store row on New Expense on Android', async () => {
  await startExpenses();

  await openNewExpense();

  expect(within(formScreen()).queryAllByLabelText(/Store/)).toEqual([]);
  expect(within(formScreen()).queryAllByText(/Store/)).toEqual([]);
});

test("[LEDGER-252.1] shows no store on an expense's Edit Expense or details on Android, and a save there keeps it", async () => {
  const id = await startWithCoffeeAtStarbucks();

  await push(`/expenses/${id}`);
  await expectDetails('Coffee run');
  expect(detailLines().join('\n')).not.toMatch(/Starbucks|Xinyi/);
  expect(screen.queryAllByLabelText(/^Store|in Maps$/)).toEqual([]);

  await openEditExpense(id);
  expect(within(formScreen()).queryAllByText(/Starbucks|Store/)).toEqual([]);
  await fillForm({ title: 'Lunch' });
  await press('Save');
  await expectFormClosed();

  expect(storeOf('Lunch')).toEqual(STARBUCKS);
});
