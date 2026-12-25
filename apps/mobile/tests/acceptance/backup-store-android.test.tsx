import { Alert } from 'react-native';
import {
  close,
  dataIn,
  edited,
  exportData,
  importFile,
  newPhone,
  removePhones,
  resetPhones,
  rowsOf,
  startOn,
  taylorsExport,
  type Phone,
} from './backup-app';
import { openNewExpense, resetPhone } from './ledger-expense-app';
import { openDetails } from './ledger-expense-list-app';
import {
  NANJING_SHORT,
  SEARCH_STORES,
  STARBUCKS_NANJING,
  STARBUCKS_XINYI,
  TAIPEI_101_ADDRESS,
  XINYI_SHORT,
  addAndroidExpenseAt,
  androidStoreMenuRows,
  detailStoreAsRead,
  openAndroidStoreMenu,
  pressDetailStore,
  resetMap,
  watchOpenedUrls,
} from './ledger-store-app';
import { tapTab } from './shell-tabs-app';
import type { MapCenter } from '../../src/ledger/map-search';

// Runs on Android, with the phones of backup-store.test.tsx (backup-app): in Taipei at
// 2026-11-18 14:32, in a region whose currency is USD. An export file holds the same
// tables on either platform, so a file from an iPhone is one with the store written
// into it under the columns the expense keeps it in, as an iPhone's Store sheet saves
// one with an address and a location.

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () =>
    jest
      .requireActual<typeof import('./backup-app')>('./backup-app')
      .openPhoneDatabase(),
}));

jest.mock(
  '../../src/storage/expo-files',
  () =>
    jest.requireActual<typeof import('./backup-app')>('./backup-app')
      .phoneFiles,
);

jest.mock('../../src/ledger/map-search', () => ({
  searchMapPlaces: (text: string, center?: MapCenter) =>
    jest
      .requireActual<typeof import('./ledger-store-app')>('./ledger-store-app')
      .searchMapPlacesForTests(text, center),
}));

// Not virtual, as in the expense form tests.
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

let phone: Phone;

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  resetPhones();
  resetPhone();
  resetMap();
  watchOpenedUrls();
  phone = newPhone();
});

afterEach(async () => {
  jest.restoreAllMocks();
  await removePhones();
});

interface StoreColumns {
  title: string;
  storeName: string | null;
  storeAddress: string | null;
  storeLatitude: number | null;
  storeLongitude: number | null;
}

/** The store columns of the expense titled `title` in the phone database file `database`. */
function storeIn(database: string, title: string) {
  const found = rowsOf<StoreColumns>(dataIn(database), 'expenses').find(
    (row) => row.title === title,
  );
  if (found === undefined) throw new Error(`No expense titled ${title}`);
  const { storeName, storeAddress, storeLatitude, storeLongitude } = found;
  return { storeName, storeAddress, storeLatitude, storeLongitude };
}

const STARBUCKS_101_COLUMNS = {
  storeName: 'Starbucks Taipei 101',
  storeAddress: TAIPEI_101_ADDRESS,
  storeLatitude: 25.033964,
  storeLongitude: 121.564468,
};

test("[BACKUP-13.5] [LEDGER-276.1] [LEDGER-277.1] keeps the store of an iPhone's export file, with its address and location, on the Android phone it is imported on, and shows it there", async () => {
  const { file } = await taylorsExport();
  const fromIPhone = edited(
    file,
    `UPDATE expenses SET storeName = 'Starbucks Taipei 101', storeAddress = '${TAIPEI_101_ADDRESS}', storeLatitude = 25.033964, storeLongitude = 121.564468 WHERE title = 'Coffee run'`,
  );
  await startOn(phone);

  await importFile(fromIPhone);

  expect(storeIn(phone.database, 'Coffee run')).toEqual(STARBUCKS_101_COLUMNS);
  await tapTab('Expenses');
  await openDetails('Coffee run');
  expect(detailStoreAsRead().name).toBe('Open Starbucks Taipei 101 in Maps');
  expect(await pressDetailStore()).toBe(
    'geo:25.033964,121.564468?q=25.033964,121.564468(Starbucks%20Taipei%20101)',
  );
});

test('[BACKUP-13.5] keeps the store chosen on Android, its name alone, on the phone its export file is imported on', async () => {
  const source = newPhone();
  const app = await startOn(source, { url: '/' });
  await addAndroidExpenseAt('Night market stall', { title: 'Snack' });
  await tapTab('Settings');
  const { copy } = await exportData();
  await close(app);
  await startOn(phone);

  await importFile(copy);

  expect(storeIn(phone.database, 'Snack')).toEqual({
    storeName: 'Night market stall',
    storeAddress: null,
    storeLatitude: null,
    storeLongitude: null,
  });
});

test("[BACKUP-13.5] [LEDGER-480.1] brings each store's short address in an iPhone's export file to the Android phone it is imported on, whose Store menu shows it", async () => {
  const source = newPhone();
  const app = await startOn(source, { url: '/' });
  // Typing a store moves the clock on, so Latte is the one edited last.
  await addAndroidExpenseAt('Starbucks', { title: 'Coffee' });
  await addAndroidExpenseAt('Starbucks', { title: 'Latte' });
  await tapTab('Settings');
  const { copy } = await exportData();
  await close(app);
  const [coffee] = rowsOf<object>(dataIn(copy), 'expenses');
  expect(Object.keys(coffee)).toContain('storeShortAddress');
  const at = (place: typeof STARBUCKS_XINYI, short: string, title: string) =>
    `UPDATE expenses SET storeName = 'Starbucks', storeAddress = '${place.address}', storeLatitude = ${place.latitude}, storeLongitude = ${place.longitude}, storeShortAddress = '${short}' WHERE title = '${title}'`;
  const fromIPhone = edited(
    copy,
    `${at(STARBUCKS_XINYI, XINYI_SHORT, 'Coffee')};
    ${at(STARBUCKS_NANJING, NANJING_SHORT, 'Latte')}`,
  );
  await startOn(phone);

  await importFile(fromIPhone);
  await tapTab('Expenses');
  await openNewExpense();
  await openAndroidStoreMenu();

  expect(androidStoreMenuRows()).toEqual([
    [`Starbucks, ${NANJING_SHORT}`, false],
    [`Starbucks, ${XINYI_SHORT}`, false],
    [SEARCH_STORES, false],
  ]);
});
