import {
  expectFormClosed,
  fillForm,
  nameOf,
  openNewExpense,
  press,
} from './ledger-expense-app';
import {
  DIN_TAI_FUNG,
  NO_STORE,
  SEARCH_STORES,
  androidStoreChoices,
  androidStoreMenu,
  androidStoreMenuRowTextViews,
  androidStoreMenuRows,
  androidStoreRow,
  formText,
  openAndroidStoreMenu,
  openAndroidStoreSearch,
  placeName,
  pressAndroidStoreChoice,
  pressAndroidStoreMenuRow,
  pressBackOnSheet,
  pressInAndroidStoreMenu,
  resetMap,
  typeInSearch,
} from './ledger-store-app';
import { eachTestGetsAPhone } from './sync-app';
import {
  CORNER_DELI,
  STALL,
  STARBUCKS,
  STARBUCKS_MOVED,
  lunchArrives,
  starbucksMoves,
  startWithStores,
  storeOf,
  taxiArrives,
  touch,
} from './sync-store-form-app';
import type { MapCenter } from '../../src/ledger/map-search';

// Runs on Android only (apps/mobile/jest.config.cjs), as sync-store-form.test.tsx does on
// iOS: the stores that phone-b's events bring while New Expense is open. The Store menu is
// the app's own sheet here (LEDGER-274.6), so the tests read and press what it draws.

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: async () =>
    jest.requireActual<typeof import('./sync-app')>('./sync-app').openPhone(),
}));

// The tests stand in for the map search, which Android never sends (LEDGER-275.1).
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

eachTestGetsAPhone('sync-store-form-android-');

beforeEach(resetMap);

/** A store's row in the Store menu that shows its name alone, not marked. */
const row = ({ name }: { name: string }) => [name, false];
const SEARCH = [SEARCH_STORES, false];

/** Opens the Store menu as a finger on its row does. */
async function openMenu() {
  await touch(androidStoreRow()!);
  await openAndroidStoreMenu();
}

test('[SYNC-390.4] [LEDGER-253.7] [LEDGER-274.6] lists a new store and a changed address in the Store menu of a New Expense that was open when they arrived on Android, and saves the address chosen there', async () => {
  const { brisbane, dinner } = await startWithStores();
  await openNewExpense();
  await fillForm({ title: 'Mocha', amount: '6.00' });

  await lunchArrives(brisbane);
  await starbucksMoves(brisbane, dinner);

  await openMenu();
  expect(androidStoreMenuRows()).toEqual([
    row(STARBUCKS),
    row(DIN_TAI_FUNG),
    row(STALL),
    SEARCH,
  ]);
  await pressAndroidStoreMenuRow(0);
  expect(formText(STARBUCKS_MOVED.address)).not.toBeNull();
  await press('Add');
  await expectFormClosed();
  expect(await storeOf('Mocha')).toEqual(STARBUCKS_MOVED);
});

test('[LEDGER-590.1] [LEDGER-274.6] keeps the rows of the open Store menu on Android as they are while stores arrive and a finger comes down on one, and that row chooses the store it was for, with the address it had', async () => {
  const { brisbane, dinner } = await startWithStores();
  await openNewExpense();
  await fillForm({ title: 'Mocha', amount: '6.00' });
  await openMenu();
  const opened = [row(STALL), row(STARBUCKS), SEARCH];
  expect(androidStoreMenuRows()).toEqual(opened);

  await lunchArrives(brisbane);
  await starbucksMoves(brisbane, dinner);
  expect(androidStoreMenuRows()).toEqual(opened);
  await touch(androidStoreMenuRowTextViews(1)[0]);
  expect(androidStoreMenuRows()).toEqual(opened);

  await pressAndroidStoreMenuRow(1);
  expect(nameOf(androidStoreRow()!)).toBe('Store, Starbucks Taipei 101');
  expect(formText(STARBUCKS.address)).not.toBeNull();
  await openMenu();
  expect(androidStoreMenuRows()).toEqual([
    [`${STARBUCKS.name}, ${STARBUCKS.address}`, true],
    [`${STARBUCKS.name}, ${STARBUCKS_MOVED.address}`, false],
    row(DIN_TAI_FUNG),
    row(STALL),
    [NO_STORE, false],
    SEARCH,
  ]);
});

test('[LEDGER-590.1] [LEDGER-274.6] lists the stores as they are each time the Store menu opens on Android, whether Cancel or the back button closed it before', async () => {
  const { brisbane, dinner } = await startWithStores();
  await openNewExpense();
  await openMenu();
  await lunchArrives(brisbane);
  expect(androidStoreMenuRows()).toEqual([row(STALL), row(STARBUCKS), SEARCH]);
  await pressInAndroidStoreMenu('Cancel');

  await openMenu();
  const again = [row(DIN_TAI_FUNG), row(STALL), row(STARBUCKS), SEARCH];
  expect(androidStoreMenuRows()).toEqual(again);
  await taxiArrives(brisbane);
  expect(androidStoreMenuRows()).toEqual(again);
  await pressBackOnSheet(androidStoreMenu()!);

  await starbucksMoves(brisbane, dinner);
  await openMenu();
  expect(androidStoreMenuRows()).toEqual([
    row(STARBUCKS_MOVED),
    row(CORNER_DELI),
    row(DIN_TAI_FUNG),
    row(STALL),
    SEARCH,
  ]);
});

test('[LEDGER-590.1] [LEDGER-254.1] keeps the recent stores the open Store sheet lists on Android while others arrive, for a text typed too, and lists the others the next time it opens', async () => {
  const { brisbane, dinner } = await startWithStores();
  await openNewExpense();
  await openMenu();
  await lunchArrives(brisbane);
  await pressInAndroidStoreMenu(SEARCH_STORES);
  const opened = [placeName(DIN_TAI_FUNG), STALL.name, placeName(STARBUCKS)];
  expect(androidStoreChoices()).toEqual(opened);
  await typeInSearch('ta');

  await taxiArrives(brisbane);
  await starbucksMoves(brisbane, dinner);

  expect(androidStoreChoices()).toEqual([...opened, 'Use “ta”']);
  await typeInSearch('');
  expect(androidStoreChoices()).toEqual(opened);
  await pressAndroidStoreChoice(placeName(STARBUCKS));
  expect(formText(STARBUCKS.address)).not.toBeNull();
  await openAndroidStoreSearch();
  expect(androidStoreChoices()).toEqual([
    placeName(STARBUCKS_MOVED),
    CORNER_DELI.name,
    placeName(DIN_TAI_FUNG),
    STALL.name,
  ]);
});

test('[LEDGER-591.1] leaves the store chosen on New Expense on Android as it is when another phone changes its address, and lists both in the menu', async () => {
  const { brisbane, dinner } = await startWithStores();
  await openNewExpense();
  await openMenu();
  await pressAndroidStoreMenuRow(1);

  await starbucksMoves(brisbane, dinner);

  expect(nameOf(androidStoreRow()!)).toBe('Store, Starbucks Taipei 101');
  expect(formText(STARBUCKS.address)).not.toBeNull();
  await openMenu();
  expect(androidStoreMenuRows()).toEqual([
    [`${STARBUCKS.name}, ${STARBUCKS.address}`, true],
    [`${STARBUCKS.name}, ${STARBUCKS_MOVED.address}`, false],
    row(STALL),
    [NO_STORE, false],
    SEARCH,
  ]);
});
