import { Alert } from 'react-native';
import { screen } from '@testing-library/react-native';
import {
  CANNOT_USE_FILE,
  REPLACE,
  alertsShown,
  chooseFile,
  close,
  dataIn,
  edited,
  exportData,
  fromBeforeStores,
  importFile,
  newPhone,
  nextAlert,
  removePhones,
  resetPhones,
  rowsOf,
  startOn,
  taylorsExport,
  writeSamsData,
  type Phone,
} from './backup-app';
import {
  openEditExpense,
  openNewExpense,
  resetPhone,
} from './ledger-expense-app';
import { goBackFromDetails, openDetails } from './ledger-expense-list-app';
import {
  NANJING_SHORT,
  SEARCH_STORES,
  STARBUCKS_101,
  STARBUCKS_NANJING,
  STARBUCKS_XINYI,
  TAIPEI_101_ADDRESS,
  XINYI_SHORT,
  addExpenseAt,
  detailStore,
  detailStoreAsRead,
  phoneShowsNoPlaceCards,
  pressDetailStore,
  resetMap,
  storeMenuRows,
  storeRowValue,
  watchOpenedUrls,
} from './ledger-store-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from './shell-appearance-app';
import { tapTab } from './shell-tabs-app';

// Runs on iOS, as backup-import.test.tsx does: each test starts the app on a phone of
// its own (backup-app), in Taipei at 2026-11-18 14:32, in a region whose currency is
// USD. The stores come from the Store sheet (ledger-store-app), or are written into
// an export file under the columns the expense keeps them in.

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

jest.mock('../../src/ledger/map-search', () =>
  jest.requireActual('./map-stand-in'),
);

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

let phone: Phone;

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  resetPhones();
  resetPhone();
  resetMap();
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
  watchOpenedUrls();
  phone = newPhone();
});

afterEach(async () => {
  jest.restoreAllMocks();
  await removePhones();
});

const MAPS = 'https://maps.apple.com/';

/** Sam's phone is as it was: the same data, on the Settings root, with Sam's name. */
function expectNothingChanged(
  app: { getPathname: () => string },
  before: ReturnType<typeof dataIn>,
) {
  expect(dataIn(phone.database)).toEqual(before);
  expect(app.getPathname()).toBe('/settings');
  expect(screen.getByLabelText('Your name')).toHaveDisplayValue('Sam');
}

async function startWithSamsData() {
  await writeSamsData(phone);
  return startOn(phone);
}

test("[BACKUP-13.5] [LEDGER-262.2] brings each expense's store, with its address and location, to the phone an export file is imported on", async () => {
  const source = newPhone();
  const app = await startOn(source, { url: '/' });
  await addExpenseAt(STARBUCKS_101, { title: 'Coffee' });
  await addExpenseAt('Night market stall', { title: 'Snack' });
  await tapTab('Settings');
  const { copy } = await exportData();
  await close(app);
  await startOn(phone);

  await importFile(copy);
  await tapTab('Expenses');

  await openDetails('Coffee');
  expect(detailStoreAsRead().name).toBe('Open Starbucks Taipei 101 in Maps');
  // Where the phone shows no place cards, the link opens Maps at the stored location.
  phoneShowsNoPlaceCards();
  expect(await pressDetailStore()).toBe(
    `${MAPS}?q=Starbucks%20Taipei%20101&ll=25.033964,121.564468`,
  );
  await goBackFromDetails();
  await openDetails('Snack');
  expect(detailStoreAsRead().name).toBe('Open Night market stall in Maps');
  expect(await pressDetailStore()).toBe(`${MAPS}?q=Night%20market%20stall`);
});

test("[BACKUP-13.5] [LEDGER-480.1] brings each store's short address to the phone an export file is imported on, whose Store menu shows it", async () => {
  const source = newPhone();
  const app = await startOn(source, { url: '/' });
  await addExpenseAt(
    { ...STARBUCKS_XINYI, shortAddress: XINYI_SHORT },
    { title: 'Coffee' },
  );
  await addExpenseAt(
    { ...STARBUCKS_NANJING, shortAddress: NANJING_SHORT },
    { title: 'Latte' },
  );
  await tapTab('Settings');
  const { copy } = await exportData();
  await close(app);
  await startOn(phone);

  await importFile(copy);
  await tapTab('Expenses');
  await openNewExpense();

  expect(storeMenuRows()).toEqual([
    ['Starbucks', NANJING_SHORT, false],
    ['Starbucks', XINYI_SHORT, false],
    [SEARCH_STORES, null, false],
  ]);
});

const COFFEE_RUN = "title = 'Coffee run'";

const STORES_AGAINST_THE_RULES: [string, string][] = [
  [
    'an empty store name',
    `UPDATE expenses SET storeName = '' WHERE ${COFFEE_RUN}`,
  ],
  [
    'a store address with no store name',
    `UPDATE expenses SET storeAddress = '${TAIPEI_101_ADDRESS}' WHERE ${COFFEE_RUN}`,
  ],
  [
    'an empty store address',
    `UPDATE expenses SET storeName = 'Starbucks', storeAddress = '' WHERE ${COFFEE_RUN}`,
  ],
  [
    'a latitude with no longitude',
    `UPDATE expenses SET storeName = 'Starbucks', storeLatitude = 25.033964 WHERE ${COFFEE_RUN}`,
  ],
  [
    'a longitude with no latitude',
    `UPDATE expenses SET storeName = 'Starbucks', storeLongitude = 121.564468 WHERE ${COFFEE_RUN}`,
  ],
  [
    'a latitude of 91',
    `UPDATE expenses SET storeName = 'Starbucks', storeLatitude = 91, storeLongitude = 121.564468 WHERE ${COFFEE_RUN}`,
  ],
  [
    'a longitude of −181',
    `UPDATE expenses SET storeName = 'Starbucks', storeLatitude = 25.033964, storeLongitude = -181 WHERE ${COFFEE_RUN}`,
  ],
  [
    'a latitude that is no number',
    `UPDATE expenses SET storeName = 'Starbucks', storeLatitude = 'north', storeLongitude = 121.564468 WHERE ${COFFEE_RUN}`,
  ],
  [
    'a location with no store name',
    `UPDATE expenses SET storeLatitude = 25.033964, storeLongitude = 121.564468 WHERE ${COFFEE_RUN}`,
  ],
];

test.each(STORES_AGAINST_THE_RULES)(
  '[BACKUP-16.8] writes nothing and says the file cannot be used for %s',
  async (_what, sql) => {
    const { file } = await taylorsExport();
    const app = await startWithSamsData();
    const before = dataIn(phone.database);

    await chooseFile(edited(file, sql));

    expect(await nextAlert(1)).toEqual(CANNOT_USE_FILE);
    await settle();
    expect(alertsShown()).toEqual([CANNOT_USE_FILE]);
    expectNothingChanged(app, before);
  },
);

test.each([
  [
    'a store with only a name',
    `UPDATE expenses SET storeName = 'Night market stall' WHERE ${COFFEE_RUN}`,
  ],
  [
    'a store with a name and an address and no location',
    `UPDATE expenses SET storeName = 'Starbucks', storeAddress = '${TAIPEI_101_ADDRESS}' WHERE ${COFFEE_RUN}`,
  ],
  [
    'a store with a name and a location and no address',
    `UPDATE expenses SET storeName = 'Elephant Mountain', storeLatitude = 25.027222, storeLongitude = 121.576944 WHERE ${COFFEE_RUN}`,
  ],
  [
    'a latitude of 90 and a longitude of 180',
    `UPDATE expenses SET storeName = 'North Pole', storeLatitude = 90, storeLongitude = 180 WHERE ${COFFEE_RUN}`,
  ],
  [
    'a latitude of −90 and a longitude of −180',
    `UPDATE expenses SET storeName = 'South Pole', storeLatitude = -90, storeLongitude = -180 WHERE ${COFFEE_RUN}`,
  ],
  [
    'a store with a name, an address and a location',
    `UPDATE expenses SET storeName = 'Starbucks', storeAddress = '${TAIPEI_101_ADDRESS}', storeLatitude = 25.033964, storeLongitude = 121.564468 WHERE ${COFFEE_RUN}`,
  ],
])('[BACKUP-16.8] asks to replace for a file with %s', async (_what, sql) => {
  const { file } = await taylorsExport();
  await startWithSamsData();

  await chooseFile(edited(file, sql));

  expect((await nextAlert(1))[0]).toBe(REPLACE);
});

test('[BACKUP-18.1] [LEDGER-252.2] imports a file exported before expenses had a store, with no store on its expenses', async () => {
  const { file } = await taylorsExport();
  await startOn(phone);

  await importFile(await fromBeforeStores(file));
  await tapTab('Expenses');
  await openDetails('Coffee run');

  expect(detailStore()).toBeNull();
  const coffee = rowsOf<{ id: string; title: string }>(
    dataIn(phone.database),
    'expenses',
  ).find((row) => row.title === 'Coffee run')!;
  await openEditExpense(coffee.id);
  expect(storeRowValue()).toBe('None');
});
