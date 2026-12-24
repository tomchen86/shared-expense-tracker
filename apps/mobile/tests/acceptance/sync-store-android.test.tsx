import { waitFor } from '@testing-library/react-native';
import {
  expectFormClosed,
  nameOf,
  openEditExpense,
  openNewExpense,
  press,
  storedExpenses,
} from './ledger-expense-app';
import {
  detailLines,
  expectDetails,
  shownInOrder,
} from './ledger-expense-list-app';
import {
  NO_STORE,
  SEARCH_STORES,
  TAIPEI_101_ADDRESS,
  androidStoreMenuRows,
  androidStoreRow,
  chooseAndroidStore,
  detailStore,
  detailStoreAsRead,
  formText,
  openAndroidStoreMenu,
  pressDetailStore,
  pressInAndroidStoreMenu,
  resetMap,
  watchOpenedUrls,
} from './ledger-store-app';
import { push } from './shell-tabs-app';
import {
  LATER,
  MINUTE,
  at,
  changed,
  created,
  eachTestGetsAPhone,
  eventsOf,
  expenseTitled,
  groupId,
  receive,
  refused,
  startShared,
} from './sync-app';
import { addDinner } from './sync-conflict-app';
import { LUNCH, TAXI, lunchUnits } from './sync-unapplied-app';
import type { MapCenter } from '../../src/ledger/map-search';

// Runs on Android only (apps/mobile/jest.config.cjs), as sync-store-split-apply.test.tsx
// and sync-expense-store.test.tsx do on iOS: Brisbane is a shared ledger with phone-a as
// this phone's device ID, Dinner is added at LATER/0 without a store, and the tests hand
// the app phone-b's events. A store syncs on Android as on iOS (LEDGER-265.2); what
// differs is the screens: the details' card (LEDGER-276.1), its geo: link (LEDGER-277.1)
// and the Store row's sheets (LEDGER-273.1, LEDGER-274.6).

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: async () =>
    jest.requireActual<typeof import('./sync-app')>('./sync-app').openPhone(),
}));

// The tests stand in for the map search, to see that Android sends none (LEDGER-275.1).
jest.mock('../../src/ledger/map-search', () => ({
  searchMapPlaces: (text: string, center?: MapCenter) =>
    jest
      .requireActual<typeof import('./ledger-store-app')>('./ledger-store-app')
      .searchMapPlacesForTests(text, center),
}));

// Not virtual, as in the iOS files.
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

// Material Symbols drawn as images come from the symbol font on the phone. Here
// each image is named after its symbol instead, as in the tab bar's tests.
jest.mock('expo-symbols', () => ({
  ...jest.requireActual('expo-symbols'),
  unstable_getMaterialSymbolSourceAsync: async (symbol: string) => ({
    uri: `material-symbol:${symbol}`,
  }),
}));

eachTestGetsAPhone('sync-store-android-');

beforeEach(() => {
  resetMap();
  watchOpenedUrls();
});

/** T+120000 of the sync spec's scenarios: LATER is T+60000. */
const T120 = LATER + MINUTE;

const STARBUCKS = {
  name: 'Starbucks Taipei 101',
  address: TAIPEI_101_ADDRESS,
  latitude: 25.033964,
  longitude: 121.564468,
};
const STALL = {
  name: 'Night market stall',
  address: null,
  latitude: null,
  longitude: null,
};

/** Brisbane is a shared ledger with Dinner, and phone-b has chosen Starbucks for it at T+120000. */
async function withDinnerAtStarbucks() {
  await startShared();
  const brisbane = await groupId('Brisbane');
  await addDinner();
  const dinner = await expenseTitled('Dinner');
  await receive(
    brisbane,
    changed('expense', dinner.id, at(T120), { store: STARBUCKS }),
  );
  expect(await refused()).toEqual([]);
  return { brisbane, dinner };
}

/** The store of the stored expense with this ID, or undefined when it has none. */
const storedStoreOf = async (id: string) =>
  (await storedExpenses()).find((expense) => expense.id === id)?.store;

type Written = { value: unknown; base?: unknown } | undefined;

const unitsIn = (event: unknown) =>
  (event as { units: Record<string, Written> }).units;

test('[LEDGER-265.2] [SYNC-390.4] shows a store another phone chose in the card on the details on Android, between the category and YOUR POSITION, and the card opens the map app at its location', async () => {
  const { dinner } = await withDinnerAtStarbucks();

  await push(`/expenses/${dinner.id}`);
  await expectDetails('Dinner');

  const expected = [
    'Dinner',
    'Food & Dining',
    'Store',
    'Starbucks Taipei 101',
    TAIPEI_101_ADDRESS,
    'YOUR POSITION',
  ];
  expect(shownInOrder(detailLines(), expected)).toEqual(expected);
  expect(detailStoreAsRead()).toEqual({
    name: 'Open Starbucks Taipei 101 in Maps',
    role: 'link',
  });
  expect(await pressDetailStore()).toBe(
    'geo:25.033964,121.564468?q=25.033964,121.564468(Starbucks%20Taipei%20101)',
  );
});

test('[LEDGER-265.2] [SYNC-390.4] shows a store another phone chose on the Store row of Edit Expense on Android, with its address under it', async () => {
  const { dinner } = await withDinnerAtStarbucks();

  await openEditExpense(dinner.id);

  expect(nameOf(androidStoreRow()!)).toBe('Store, Starbucks Taipei 101');
  expect(formText(TAIPEI_101_ADDRESS)).not.toBeNull();
});

test('[LEDGER-265.2] [SYNC-23.6] writes only the store when a name typed in on Android replaces the store another phone chose, and "no store" when No Store takes it off', async () => {
  const { dinner } = await withDinnerAtStarbucks();

  const events = await eventsOf(async () => {
    await openEditExpense(dinner.id);
    await chooseAndroidStore('Night market stall');
    await press('Save');
    await expectFormClosed();
    await openEditExpense(dinner.id);
    await openAndroidStoreMenu();
    await pressInAndroidStoreMenu(NO_STORE);
    await press('Save');
    await expectFormClosed();
  });

  expect(events).toHaveLength(2);
  expect(unitsIn(events[0])).toEqual({
    store: { value: STALL, base: at(T120) },
  });
  expect(unitsIn(events[1])).toEqual({
    store: { value: null, base: events[0].stamp },
  });
  expect(await storedStoreOf(dinner.id)).toBeUndefined();
});

test('[LEDGER-265.2] [SYNC-390.4] takes the card off the open details on Android once another phone takes the store off', async () => {
  const { brisbane, dinner } = await withDinnerAtStarbucks();
  await push(`/expenses/${dinner.id}`);
  await expectDetails('Dinner');
  expect(detailStore()).not.toBeNull();

  await receive(
    brisbane,
    changed(
      'expense',
      dinner.id,
      at(T120 + MINUTE),
      { store: null },
      { store: at(T120) },
    ),
  );

  await waitFor(() => expect(detailStore()).toBeNull());
  expect(detailLines()).not.toContain('Store');
  expect(await storedStoreOf(dinner.id)).toBeUndefined();
});

test('[LEDGER-480.1] [LEDGER-274.6] [SYNC-390.4] shows the short addresses of two branches another phone chose under their names in the Store menu on Android', async () => {
  const { brisbane } = await withDinnerAtStarbucks();
  const branch = { ...STARBUCKS, name: 'Starbucks' };
  await receive(
    brisbane,
    created('expense', LUNCH, at(T120 + 1_000), {
      ...(await lunchUnits()),
      store: {
        ...branch,
        shortAddress: 'No. 7 Xinyi Rd Sec 5, Xinyi District',
      },
    }),
    created('expense', TAXI, at(T120 + 2_000), {
      ...(await lunchUnits({ title: 'Taxi' })),
      store: {
        ...branch,
        address: '1 Queen St, Brisbane QLD 4000, Australia',
        shortAddress: '1 Queen St, Brisbane',
      },
    }),
  );
  expect(await refused()).toEqual([]);

  await openNewExpense();
  await openAndroidStoreMenu();

  expect(androidStoreMenuRows()).toEqual([
    ['Starbucks, 1 Queen St, Brisbane', false],
    ['Starbucks, No. 7 Xinyi Rd Sec 5, Xinyi District', false],
    ['Starbucks Taipei 101', false],
    [SEARCH_STORES, false],
  ]);
});
