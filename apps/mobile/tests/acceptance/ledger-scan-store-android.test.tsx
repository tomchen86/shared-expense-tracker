import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import type { MapCenter } from '../../src/ledger/map-search';
import type { Store } from '../../src/ledger/expenses';
import type { Database } from '../../src/storage';
import {
  expectFormClosed,
  nameOf,
  phoneDatabase,
  press,
  resetPhone,
  startExpenses,
  storedExpenses,
} from './ledger-expense-app';
import {
  DELI,
  DELI_FILLED,
  doScan,
  formShows,
  openNewExpenseAtRest,
  setScanning,
} from './ledger-scan-app';
import {
  MILL_RD,
  QUAY_ST,
  addressesShown,
  named,
  phoneHas,
} from './ledger-scan-store-app';
import {
  androidStoreChoices,
  androidStoreRow,
  mapSearches,
  openAndroidStoreSearch,
  pressAndroidDone,
  resetMap,
  storeSearchField,
  wait,
} from './ledger-store-app';
import { letAllGo, onAndroid, resetScanner } from './receipt-scanner-stand-in';
import { allowWrites, settle } from './shell-appearance-app';

// The store that a scan brings on Android: one used before on the Store row (LEDGER-661.1), and the
// name in the field of the Store sheet, which has no map to search (LEDGER-663.1, LEDGER-275.1).
// The rules that are the same on iOS are tested there.
//
// Runs on Android only, in Taipei on 2026-10-30, in a region whose currency is USD.

let mockOpen: () => Promise<Database>;

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () => mockOpen(),
}));

jest.mock('../../src/ledger/receipt-scanner', () =>
  jest.requireActual('./receipt-scanner-stand-in'),
);

jest.mock('../../src/ledger/map-search', () => ({
  searchMapPlaces: (text: string, center?: MapCenter) =>
    jest
      .requireActual<typeof import('./ledger-store-app')>('./ledger-store-app')
      .searchMapPlacesForTests(text, center),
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
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'scan-store-android-'));
  file = path.join(directory, 'app.db');
  mockOpen = async () => phoneDatabase(file);
  allowWrites();
  resetPhone();
  resetScanner();
  resetMap();
  onAndroid('ready');
});

afterEach(async () => {
  letAllGo();
  await settle();
  jest.restoreAllMocks();
  fs.rmSync(directory, { recursive: true, force: true });
});

/** Opens New Expense on a phone with an expense at each of these stores, the last one the latest. */
async function openFormAfter(...stores: Store[]) {
  await startExpenses();
  await setScanning(true);
  await phoneHas(file, ...stores.map((store) => ({ store })));
  await openNewExpenseAtRest();
}

/** What the Store row shows, and the address below it. */
const storeShown = () => [nameOf(androidStoreRow()!), ...addressesShown()];

test('[LEDGER-661.1] fills in the store without an address rather than another branch', async () => {
  await openFormAfter(named('Harbour Deli'), MILL_RD);

  await doScan([DELI]);

  expect(storeShown()).toEqual(['Store, Harbour Deli']);
  expect(formShows()).toEqual(DELI_FILLED);
});

test('[LEDGER-661.1] fills in the branch at the printed address, with its short address and location', async () => {
  await openFormAfter(QUAY_ST, MILL_RD);

  await doScan([DELI]);
  expect(formShows()).toEqual(DELI_FILLED);
  await press('Add');
  await expectFormClosed();

  expect(await storedExpenses()).toContainEqual(
    expect.objectContaining({ title: 'Harbour Deli', store: QUAY_ST }),
  );
});

test('[LEDGER-663.1] opens the search with the store’s name, and sends no request', async () => {
  const fetch = jest
    .spyOn(globalThis, 'fetch')
    .mockRejectedValue(new Error('No network'));
  await openFormAfter();
  fetch.mockClear();
  await doScan([DELI]);

  await openAndroidStoreSearch();
  await wait(1000);

  expect(storeSearchField()!.props.value).toBe('Harbour Deli');
  expect(androidStoreChoices()).toEqual(['Use “Harbour Deli”']);
  expect(mapSearches()).toEqual([]);
  expect(fetch).not.toHaveBeenCalled();

  await pressAndroidDone();
  expect(storeShown()).toEqual(['Store, Harbour Deli']);
});
