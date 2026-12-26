import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Linking } from 'react-native';
import { renderHook, within } from '@testing-library/react-native';
import {
  DISCARD_CHANGES,
  addExpense,
  amountField,
  categoryButton,
  expectFormClosed,
  fillForm,
  formButton,
  formScreen,
  inTreeOrder,
  nameOf,
  openEditExpense,
  openNewExpense,
  phoneDatabase,
  press,
  resetPhone,
  restart,
  startExpenses,
  storedExpenses,
  watchAlerts,
} from './ledger-expense-app';
import {
  detailLines,
  expectDetails,
  goBackFromDetails,
  inOneRow,
  openDetails,
  shownInOrder,
} from './ledger-expense-list-app';
import { fillGroupExpense, startWithGroups } from './ledger-group-expense-app';
import {
  deleteByAction,
  expenseScreen,
  openTrash,
  openTrashed,
} from './ledger-trash-app';
import { allowWrites, holdWrites } from './shell-appearance-app';
import { push } from './shell-tabs-app';
import {
  DIN_TAI_FUNG,
  NANJING_SHORT,
  NO_STORE,
  SEARCH_STORES,
  STARBUCKS_101,
  TAIPEI_101_ADDRESS,
  addAndroidExpenseAt,
  androidBarButtons,
  androidStoreChoices,
  androidStoreMenu,
  androidStoreMenuRowTextViews,
  androidStoreMenuRowTexts,
  androidStoreMenuRows,
  androidStoreRow,
  androidStoreSearch,
  chooseAndroidStore,
  colorInForm,
  detailStore,
  detailStoreAsRead,
  formText,
  mapSearches,
  openAndroidStoreMenu,
  openAndroidStoreSearch,
  openedUrls,
  STARBUCKS_NANJING,
  STARBUCKS_XINYI,
  XINYI_SHORT,
  placeName,
  pressAndroidDone,
  pressAndroidStoreMenuRow,
  pressAndroidStoreChoice,
  pressBackOnSheet,
  pressDetailStore,
  pressInAndroidStoreMenu,
  resetMap,
  storeSearchField,
  typeInSearch,
  wait,
  watchOpenedUrls,
} from './ledger-store-app';
import { useThemeColors } from '../../src/ui/theme';
import type { MapCenter, MapPlace } from '../../src/ledger/map-search';
import type { Database } from '../../src/storage';

// Runs on Android only, as the expense form tests there do: a phone database file of
// its own, in Taipei on 2026-10-30, in a region whose currency is USD. A store with an
// address or a location can't be chosen on Android (LEDGER-275.1), so one is put on an
// expense the way an import from an iPhone brings it: in the phone database, under the
// columns the backup tests name, while the app is closed. The tests stand in for the
// map search as on iOS, to see that Android sends none.

let mockOpen: () => Promise<Database>;

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () => mockOpen(),
}));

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
let alerts: ReturnType<typeof watchAlerts>;

beforeEach(() => {
  jest.clearAllMocks();
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'stores-android-'));
  file = path.join(directory, 'app.db');
  mockOpen = async () => phoneDatabase(file);
  allowWrites();
  resetPhone();
  resetMap();
  alerts = watchAlerts();
  watchOpenedUrls();
});

afterEach(() => {
  jest.restoreAllMocks();
  fs.rmSync(directory, { recursive: true, force: true });
});

const BRISBANE = { Brisbane: ['Casey', 'Blake'] };
const YOU = 'Taylor (You)';

type HostView = ReturnType<typeof formScreen>;
type App = Awaited<ReturnType<typeof startExpenses>>;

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

/** A store as the phone database keeps it: a place, or a name alone. */
type StoredStore = Omit<MapPlace, 'latitude' | 'longitude'> & {
  latitude: number | null;
  longitude: number | null;
};

const NIGHT_MARKET: StoredStore = {
  name: 'Night market stall',
  address: null,
  latitude: null,
  longitude: null,
};

const STARBUCKS_101_COLUMNS = {
  storeName: 'Starbucks Taipei 101',
  storeAddress: TAIPEI_101_ADDRESS,
  storeLatitude: 25.033964,
  storeLongitude: 121.564468,
};

const nameOnly = (name: string) => ({
  storeName: name,
  storeAddress: null,
  storeLatitude: null,
  storeLongitude: null,
});

/**
 * Closes the app, gives each expense titled as a key of `stores` that store in the
 * phone database, as an import from an iPhone would, and starts the app again.
 */
async function putStores(app: App, stores: Record<string, StoredStore>) {
  await app.unmount();
  const database = new DatabaseSync(file);
  try {
    for (const [title, place] of Object.entries(stores))
      database
        .prepare(
          'UPDATE expenses SET storeName = ?, storeAddress = ?, storeLatitude = ?, storeLongitude = ? WHERE title = ?',
        )
        .run(place.name, place.address, place.latitude, place.longitude, title);
    for (const [title, { shortAddress }] of Object.entries(stores)) {
      if (shortAddress === undefined) continue;
      expect(
        database
          .prepare("SELECT name FROM pragma_table_info('expenses')")
          .all(),
      ).toContainEqual({ name: 'storeShortAddress' });
      database
        .prepare('UPDATE expenses SET storeShortAddress = ? WHERE title = ?')
        .run(shortAddress, title);
    }
  } finally {
    database.close();
  }
  return startExpenses();
}

async function idOf(title: string) {
  const found = (await storedExpenses()).find(
    (expense) => expense.title === title,
  );
  if (found === undefined) throw new Error(`No expense titled ${title}`);
  return found.id;
}

/** Starts with Coffee run at Starbucks Taipei 101, a store with an address and a location. */
async function startWithCoffeeAtStarbucks() {
  const first = await startExpenses();
  await addExpense();
  await putStores(first, { 'Coffee run': STARBUCKS_101 });
  return idOf('Coffee run');
}

/** Starts with Lunch at Din Tai Fung, then Snack at Night market stall, added after it. */
async function startWithLunchAndSnack() {
  const first = await startExpenses();
  await addExpense({ title: 'Lunch' });
  await addExpense({ title: 'Snack' });
  await putStores(first, { Lunch: DIN_TAI_FUNG, Snack: NIGHT_MARKET });
}

/** What the Store row says: its name on Android. */
const storeRowName = () => {
  const row = androidStoreRow();
  if (row === null) throw new Error('The form has no Store row');
  return nameOf(row);
};

/** The smallest view around both `one` and `other`. */
function around(one: HostView, other: HostView) {
  const outer = new Set<HostView>();
  for (let node: HostView | null = one; node; node = node.parent)
    outer.add(node);
  for (let node: HostView | null = other; node; node = node.parent)
    if (outer.has(node)) return node;
  throw new Error('The two views are not in one tree');
}

/** Whether `inner` is `outer` or inside it. */
function isInside(inner: HostView, outer: HostView) {
  for (let node: HostView | null = inner; node; node = node.parent)
    if (node === outer) return true;
  return false;
}

/** Presses Din Tai Fung's row in the open Store menu, which is read by its name alone while no other row has its name (LEDGER-274.6). */
async function pressDinTaiFung() {
  expect(androidStoreMenuRows().map(([name]) => name)).toContain(
    DIN_TAI_FUNG.name,
  );
  await pressInAndroidStoreMenu(DIN_TAI_FUNG.name);
}

/** Starts with Lunch at Din Tai Fung, then Coffee and Latte at two branches of Starbucks, Latte's used last. */
async function startWithLunchAndTwoBranches() {
  const first = await startExpenses();
  await addExpense({ title: 'Lunch' });
  await addExpense({ title: 'Coffee' });
  await addExpense({ title: 'Latte' });
  await putStores(first, {
    Lunch: DIN_TAI_FUNG,
    Coffee: STARBUCKS_XINYI,
    Latte: STARBUCKS_NANJING,
  });
}

const mutedColor = async () =>
  (await renderHook(() => useThemeColors())).result.current.textMuted;

// The Store row

test('[LEDGER-273.2] puts a Store row showing None under the amount, in its section, on New Expense on Android', async () => {
  await startExpenses();

  await openNewExpense();

  const row = androidStoreRow();
  expect(row).not.toBeNull();
  expect(nameOf(row!)).toBe('Store, None');
  expect(inTreeOrder(amountField(), row!, categoryButton())).toBe(true);
  expect(isInside(categoryButton(), around(amountField(), row!))).toBe(false);
});

test('[LEDGER-273.2] [LEDGER-262.2] shows a store from an iPhone on the Store row of its Edit Expense, with the gray address under it, on Android', async () => {
  // Before the app starts: a hook's render becomes what `screen` queries.
  const muted = await mutedColor();
  const id = await startWithCoffeeAtStarbucks();

  await openEditExpense(id);

  expect(storeRowName()).toBe('Store, Starbucks Taipei 101');
  const address = formText(TAIPEI_101_ADDRESS);
  expect(address).not.toBeNull();
  expect(colorInForm(TAIPEI_101_ADDRESS)).toBe(muted);
  expect(address!.props.numberOfLines).toBe(2);
  expect(inTreeOrder(androidStoreRow()!, address!, categoryButton())).toBe(
    true,
  );
});

test('[LEDGER-273.2] shows the name alone, with no address, for a store typed in on Android', async () => {
  await startExpenses();
  await openNewExpense();

  await chooseAndroidStore('Night market stall');

  expect(storeRowName()).toBe('Store, Night market stall');
  expect(formText(TAIPEI_101_ADDRESS)).toBeNull();
});

// The Store menu

test('[LEDGER-274.6] opens a sheet titled Store with Cancel from the Store row, listing the stores used recently, then Search Stores…, on Android', async () => {
  await startWithLunchAndSnack();
  await openNewExpense();

  await openAndroidStoreMenu();

  expect(androidBarButtons(androidStoreMenu()!)).toEqual(['Cancel']);
  expect(androidStoreMenuRows()).toEqual([
    ['Night market stall', false],
    ['Din Tai Fung', false],
    [SEARCH_STORES, false],
  ]);
});

test('[LEDGER-274.6] [LEDGER-253.7] shows the gray address under the names of two branches of one name in the Store menu, and the name alone of another store that has an address, on Android', async () => {
  // Before the app starts: a hook's render becomes what `screen` queries.
  const colors = (await renderHook(() => useThemeColors())).result.current;
  await startWithLunchAndTwoBranches();
  await openNewExpense();

  await openAndroidStoreMenu();

  expect(androidStoreMenuRows()).toEqual([
    [placeName(STARBUCKS_NANJING), false],
    [placeName(STARBUCKS_XINYI), false],
    ['Din Tai Fung', false],
    [SEARCH_STORES, false],
  ]);
  expect(androidStoreMenuRowTexts(0)).toEqual([
    { text: 'Starbucks', color: colors.text },
    { text: STARBUCKS_NANJING.address, color: colors.textMuted },
  ]);
  expect(androidStoreMenuRowTexts(1)).toEqual([
    { text: 'Starbucks', color: colors.text },
    { text: STARBUCKS_XINYI.address, color: colors.textMuted },
  ]);
  expect(androidStoreMenuRowTexts(2)).toEqual([
    { text: 'Din Tai Fung', color: colors.text },
  ]);
  // Under the name, not beside it.
  const [name, address] = androidStoreMenuRowTextViews(0);
  expect(inOneRow(name, address)).toBe(false);
});

test('[LEDGER-274.6] keeps the address of a branch in the Store menu to two lines, cut at its end, on Android', async () => {
  await startWithLunchAndTwoBranches();
  await openNewExpense();

  await openAndroidStoreMenu();

  for (const [row, branch] of [STARBUCKS_NANJING, STARBUCKS_XINYI].entries()) {
    expect(androidStoreMenuRowTexts(row).map(({ text }) => text)).toEqual([
      'Starbucks',
      branch.address,
    ]);
    const { props } = androidStoreMenuRowTextViews(row)[1];
    expect(props.numberOfLines).toBe(2);
    // A Text cuts at its end unless it says otherwise.
    expect(['tail', undefined]).toContain(props.ellipsizeMode);
  }
});

test('[LEDGER-274.6] [LEDGER-253.7] lists two branches of one name apart in the Store menu, marks only the one on the form, and saves the one pressed, on Android', async () => {
  const first = await startExpenses();
  await addExpense({ title: 'Coffee' });
  await addExpense({ title: 'Latte' });
  await putStores(first, { Coffee: STARBUCKS_XINYI, Latte: STARBUCKS_NANJING });
  await openEditExpense(await idOf('Coffee'));
  await openAndroidStoreMenu();
  expect(androidStoreMenuRows()).toEqual([
    [placeName(STARBUCKS_NANJING), false],
    [placeName(STARBUCKS_XINYI), true],
    [NO_STORE, false],
    [SEARCH_STORES, false],
  ]);

  await pressAndroidStoreMenuRow(0);

  expect(formText(STARBUCKS_NANJING.address!)).not.toBeNull();
  await press('Save');
  await expectFormClosed();
  expect(storeOf('Coffee')).toEqual({
    storeName: 'Starbucks',
    storeAddress: STARBUCKS_NANJING.address,
    storeLatitude: STARBUCKS_NANJING.latitude,
    storeLongitude: STARBUCKS_NANJING.longitude,
  });
});

/** The two branches with the short address an iPhone's map gives each. */
const XINYI: StoredStore = { ...STARBUCKS_XINYI, shortAddress: XINYI_SHORT };
const NANJING: StoredStore = {
  ...STARBUCKS_NANJING,
  shortAddress: NANJING_SHORT,
};

test('[LEDGER-274.6] [LEDGER-480.1] shows the gray short addresses under the names of two branches in the Store menu, reads each row as it shows, and saves the one pressed with its address and short address, on Android', async () => {
  // Before the app starts: a hook's render becomes what `screen` queries.
  const colors = (await renderHook(() => useThemeColors())).result.current;
  const first = await startExpenses();
  await addExpense({ title: 'Coffee' });
  await addExpense({ title: 'Latte' });
  await putStores(first, { Coffee: XINYI, Latte: NANJING });
  await openEditExpense(await idOf('Coffee'));

  await openAndroidStoreMenu();

  expect(androidStoreMenuRows()).toEqual([
    [`Starbucks, ${NANJING_SHORT}`, false],
    [`Starbucks, ${XINYI_SHORT}`, true],
    [NO_STORE, false],
    [SEARCH_STORES, false],
  ]);
  for (const [row, { address, shortAddress }] of [NANJING, XINYI].entries()) {
    const texts = androidStoreMenuRowTexts(row);
    // The marked row draws its mark after them.
    expect(texts.slice(0, 2)).toEqual([
      { text: 'Starbucks', color: colors.text },
      { text: shortAddress, color: colors.textMuted },
    ]);
    expect(texts.map(({ text }) => text)).not.toContain(address);
    const [name, under] = androidStoreMenuRowTextViews(row);
    expect(inOneRow(name, under)).toBe(false);
    expect(under.props.numberOfLines).toBe(2);
    expect(['tail', undefined]).toContain(under.props.ellipsizeMode);
  }

  await pressAndroidStoreMenuRow(0);

  expect(formText(STARBUCKS_NANJING.address!)).not.toBeNull();
  expect(formText(NANJING_SHORT)).toBeNull();
  await press('Save');
  await expectFormClosed();
  const coffee = (await storedExpenses()).find(
    ({ title }) => title === 'Coffee',
  );
  expect(coffee?.store).toEqual(NANJING);
});

test('[LEDGER-481.1] [LEDGER-274.6] shows the addresses of two branches that have one short address in the Store menu on Android', async () => {
  const first = await startExpenses();
  await addExpense({ title: 'Tea' });
  await addExpense({ title: 'Latte' });
  const floor = (which: string): StoredStore => ({
    ...XINYI,
    address: `110台灣臺北市信義區松仁路100號${which}`,
    shortAddress: '信義區 松仁路100號',
  });
  await putStores(first, { Tea: floor('1樓'), Latte: floor('6樓之1') });
  await openNewExpense();

  await openAndroidStoreMenu();

  expect(androidStoreMenuRows()).toEqual([
    ['Starbucks, 110台灣臺北市信義區松仁路100號6樓之1', false],
    ['Starbucks, 110台灣臺北市信義區松仁路100號1樓', false],
    [SEARCH_STORES, false],
  ]);
});

test('[LEDGER-482.1] shows the address, not the short address, on the details, on the form and in the Store sheet on Android', async () => {
  const first = await startExpenses();
  await addExpense({ title: 'Coffee' });
  await putStores(first, { Coffee: XINYI });

  await openDetails('Coffee');
  expect(detailLines()).toContain(STARBUCKS_XINYI.address);
  expect(detailLines().join('\n')).not.toContain(XINYI_SHORT);
  await goBackFromDetails();
  await openEditExpense(await idOf('Coffee'));
  expect(formText(STARBUCKS_XINYI.address!)).not.toBeNull();
  expect(formText(XINYI_SHORT)).toBeNull();
  await openAndroidStoreSearch();
  expect(androidStoreChoices()).toEqual([placeName(STARBUCKS_XINYI)]);
  expect(within(androidStoreSearch()!).queryByText(XINYI_SHORT)).toBeNull();
});

test('[LEDGER-274.6] [LEDGER-253.7] lists a store typed in apart from a store of that name from an iPhone, and marks only the one on the form, on Android', async () => {
  const first = await startExpenses();
  await addExpense({ title: 'Coffee' });
  await putStores(first, { Coffee: STARBUCKS_XINYI });
  await openNewExpense();
  await chooseAndroidStore('Starbucks');

  await openAndroidStoreMenu();

  expect(androidStoreMenuRows()).toEqual([
    ['Starbucks', true],
    [placeName(STARBUCKS_XINYI), false],
    [NO_STORE, false],
    [SEARCH_STORES, false],
  ]);
});

test('[LEDGER-274.6] chooses a store used recently in the Store menu, with its address and location, and closes it on Android', async () => {
  await startWithLunchAndSnack();
  await openNewExpense();
  await fillForm({ title: 'Dinner', amount: '20.00' });
  await openAndroidStoreMenu();

  await pressDinTaiFung();

  expect(androidStoreMenu()).toBeUndefined();
  expect(storeRowName()).toBe('Store, Din Tai Fung');
  expect(formText(DIN_TAI_FUNG.address!)).not.toBeNull();
  await press('Add');
  await expectFormClosed();
  expect(storeOf('Dinner')).toEqual({
    storeName: 'Din Tai Fung',
    storeAddress: DIN_TAI_FUNG.address,
    storeLatitude: DIN_TAI_FUNG.latitude,
    storeLongitude: DIN_TAI_FUNG.longitude,
  });
});

test("[LEDGER-274.6] [LEDGER-259.1] marks the form's store and offers No Store, which takes it off, on Android", async () => {
  await startWithLunchAndSnack();
  await openNewExpense();
  await openAndroidStoreMenu();
  await pressDinTaiFung();

  await openAndroidStoreMenu();

  expect(androidStoreMenuRows()).toEqual([
    ['Night market stall', false],
    ['Din Tai Fung', true],
    [NO_STORE, false],
    [SEARCH_STORES, false],
  ]);
  await pressInAndroidStoreMenu(NO_STORE);
  expect(storeRowName()).toBe('Store, None');
  expect(formText(DIN_TAI_FUNG.address!)).toBeNull();
});

test('[LEDGER-274.6] [LEDGER-259.1] takes the stored store off an expense with No Store and Save on Android', async () => {
  const id = await startWithCoffeeAtStarbucks();
  await openEditExpense(id);
  await openAndroidStoreMenu();

  await pressInAndroidStoreMenu(NO_STORE);
  await press('Save');
  await expectFormClosed();

  expect(storeOf('Coffee run')).toEqual({
    storeName: null,
    storeAddress: null,
    storeLatitude: null,
    storeLongitude: null,
  });
});

test('[LEDGER-274.6] keeps the store when the Store menu is cancelled or closed with Back on Android', async () => {
  await startWithLunchAndSnack();
  await openNewExpense();
  await openAndroidStoreMenu();
  await pressDinTaiFung();

  await openAndroidStoreMenu();
  await pressInAndroidStoreMenu('Cancel');
  expect(storeRowName()).toBe('Store, Din Tai Fung');

  await openAndroidStoreMenu();
  await pressBackOnSheet(androidStoreMenu()!);
  expect(androidStoreMenu()).toBeUndefined();
  expect(storeRowName()).toBe('Store, Din Tai Fung');
});

test('[LEDGER-274.6] closes the Store menu and opens the Store sheet with its search field from Search Stores… on Android', async () => {
  await startExpenses();
  await openNewExpense();

  await openAndroidStoreSearch();

  expect(androidStoreMenu()).toBeUndefined();
  expect(storeSearchField()).not.toBeNull();
  expect(androidBarButtons(androidStoreSearch()!)).toEqual(['Cancel', 'Done']);
});

// Back reaches the Store sheet once the keyboard is down; the press that only hides
// the keyboard never reaches the app, so a test can't send it.
test('[LEDGER-274.6] keeps the store when Back reaches the Store sheet on Android', async () => {
  const id = await startWithCoffeeAtStarbucks();
  await openEditExpense(id);
  await openAndroidStoreSearch();
  await typeInSearch('Din');

  await pressBackOnSheet(androidStoreSearch()!);

  expect(androidStoreSearch()).toBeUndefined();
  expect(storeRowName()).toBe('Store, Starbucks Taipei 101');
});

// The Store sheet

test('[LEDGER-254.2] [LEDGER-275.1] chooses a store used recently in the Store sheet with its address and its location on Android', async () => {
  await startWithLunchAndSnack();
  await openNewExpense();
  await fillForm({ title: 'Dinner', amount: '20.00' });
  await openAndroidStoreSearch();
  expect(androidStoreChoices()).toEqual([
    'Night market stall',
    placeName(DIN_TAI_FUNG),
  ]);

  await pressAndroidStoreChoice(placeName(DIN_TAI_FUNG));

  expect(storeRowName()).toBe('Store, Din Tai Fung');
  expect(formText(DIN_TAI_FUNG.address!)).not.toBeNull();
  await press('Add');
  await expectFormClosed();
  expect(storeOf('Dinner')).toEqual({
    storeName: 'Din Tai Fung',
    storeAddress: DIN_TAI_FUNG.address,
    storeLatitude: DIN_TAI_FUNG.latitude,
    storeLongitude: DIN_TAI_FUNG.longitude,
  });
});

test('[LEDGER-254.2] [LEDGER-275.1] chooses only the name on Done when the text typed is the name of a store used recently, with no address or location, on Android', async () => {
  await startWithLunchAndSnack();
  await openNewExpense();
  await fillForm({ title: 'Dinner', amount: '20.00' });
  await openAndroidStoreSearch();
  await typeInSearch('Din Tai Fung');
  expect(androidStoreChoices()).toEqual([placeName(DIN_TAI_FUNG)]);

  await pressAndroidDone();

  expect(storeRowName()).toBe('Store, Din Tai Fung');
  expect(formText(DIN_TAI_FUNG.address!)).toBeNull();
  await press('Add');
  await expectFormClosed();
  expect(storeOf('Dinner')).toEqual(nameOnly('Din Tai Fung'));
});

// No map search

test('[LEDGER-275.1] lists only the stores used recently that the text names and Use “<text>”, and searches no map, on Android', async () => {
  const first = await startExpenses();
  await addExpense({ title: 'Coffee' });
  await addExpense({ title: 'Lunch' });
  await putStores(first, {
    Coffee: STARBUCKS_101,
    Lunch: DIN_TAI_FUNG,
  });
  await openNewExpense();
  await openAndroidStoreSearch();
  const requests = jest
    .spyOn(globalThis, 'fetch')
    .mockRejectedValue(new Error('No network in this test'));

  await typeInSearch(' star ');
  await wait(1000);

  expect(androidStoreChoices()).toEqual([
    'Starbucks Taipei 101, No. 7, Section 5, Xinyi Road, Xinyi District, Taipei City, Taiwan 110',
    'Use “star”',
  ]);
  expect(mapSearches()).toEqual([]);
  expect(requests).not.toHaveBeenCalled();
  expect(alerts.shown()).toEqual([]);
});

test('[LEDGER-275.1] [LEDGER-262.2] saves a store typed in with its name only, and keeps it after a restart, on Android', async () => {
  const app = await startExpenses();
  await openNewExpense();
  await fillForm({ title: 'Coffee', amount: '5.00' });

  await chooseAndroidStore(' Night market stall ');
  await press('Add');
  await expectFormClosed();

  expect(storeOf('Coffee')).toEqual(nameOnly('Night market stall'));
  await restart(app);
  await openEditExpense(await idOf('Coffee'));
  expect(storeRowName()).toBe('Store, Night market stall');
});

test('[LEDGER-275.1] [LEDGER-262.2] replaces a store that has a location with a name typed in and Done, saving the name only, on Android', async () => {
  const id = await startWithCoffeeAtStarbucks();
  await openEditExpense(id);

  await chooseAndroidStore('Night market stall');
  await press('Save');
  await expectFormClosed();

  expect(storeOf('Coffee run')).toEqual(nameOnly('Night market stall'));
});

test('[LEDGER-258.1] asks for no location permission on Android', () => {
  const config = JSON.parse(
    fs.readFileSync(path.join(__dirname, '../../app.json'), 'utf8'),
  ) as { expo: { android?: { permissions?: string[] } } };

  const permissions = config.expo.android?.permissions ?? [];

  expect(
    permissions.filter((permission) => permission.includes('LOCATION')),
  ).toEqual([]);
});

// Saving

test('[LEDGER-262.2] keeps the address and location of a store from an iPhone when only the amount is changed on Android', async () => {
  const id = await startWithCoffeeAtStarbucks();
  await openEditExpense(id);

  await fillForm({ amount: '6.00' });
  await press('Save');
  await expectFormClosed();

  expect(storeOf('Coffee run')).toEqual(STARBUCKS_101_COLUMNS);
});

test('[LEDGER-485.1] keeps the short address of a store from an iPhone when only the amount is changed on Android', async () => {
  const first = await startExpenses();
  await addExpense({ title: 'Coffee' });
  await putStores(first, { Coffee: XINYI });
  await openEditExpense(await idOf('Coffee'));

  await fillForm({ amount: '6.00' });
  await press('Save');
  await expectFormClosed();

  const [coffee] = await storedExpenses();
  expect(coffee.amountMinor).toBe(600);
  expect(coffee.store).toEqual(XINYI);
});

test('[LEDGER-261.1] keeps the stored store, with its address and location, when a changed store is discarded on Android', async () => {
  const id = await startWithCoffeeAtStarbucks();
  await openEditExpense(id);
  expect(formButton('Save').disabled).toBe(true);

  await chooseAndroidStore('Night market stall');

  expect(formButton('Save').disabled).toBe(false);
  await press('Cancel');
  expect(alerts.shown().at(-1)).toEqual(DISCARD_CHANGES);
  await alerts.choose('Discard');
  await expectFormClosed();
  expect(storeOf('Coffee run')).toEqual(STARBUCKS_101_COLUMNS);
});

test('[LEDGER-261.1] disables the Store row while the expense is saved on Android', async () => {
  await startExpenses();
  await openNewExpense();
  await fillForm({ title: 'Coffee', amount: '5.00' });
  await chooseAndroidStore('Night market stall');
  const writes = holdWrites();

  await formButton('Add').press();

  expect(androidStoreRow()!.props.accessibilityState?.disabled).toBe(true);
  await writes.release();
  await expectFormClosed();
});

// The details

test('[LEDGER-276.1] shows the store in a card under the category tag on the details on Android: Store, the name and the address, read as Open <name> in Maps', async () => {
  const id = await startWithCoffeeAtStarbucks();

  await push(`/expenses/${id}`);
  await expectDetails('Coffee run');

  const expected = [
    'Coffee run',
    'Food & Dining',
    'Store',
    'Starbucks Taipei 101',
    TAIPEI_101_ADDRESS,
  ];
  expect(shownInOrder(detailLines(), expected)).toEqual(expected);
  expect(detailLines().join('\n')).not.toContain('›');
  expect(detailStoreAsRead()).toEqual({
    name: 'Open Starbucks Taipei 101 in Maps',
    role: 'link',
  });
  const card = within(detailStore()!);
  for (const line of ['Store', 'Starbucks Taipei 101', TAIPEI_101_ADDRESS])
    expect(card.queryByText(line)).not.toBeNull();
});

test('[LEDGER-276.1] shows only the name of a store that has only a name on Android', async () => {
  await startExpenses();
  await addAndroidExpenseAt('Night market stall', { title: 'Snack' });

  await openDetails('Snack');

  const expected = ['Snack', 'Food & Dining', 'Store', 'Night market stall'];
  expect(shownInOrder(detailLines(), expected)).toEqual(expected);
  expect(detailStoreAsRead().name).toBe('Open Night market stall in Maps');
  const card = within(detailStore()!);
  for (const line of ['Store', 'Night market stall'])
    expect(card.queryByText(line)).not.toBeNull();
});

test('[LEDGER-276.1] shows the store of a group expense between the category tag and YOUR POSITION on Android', async () => {
  await startWithGroups(BRISBANE);
  await openNewExpense();
  await fillGroupExpense({
    group: 'Brisbane',
    payer: YOU,
    sharers: [YOU, 'Casey'],
  });
  await chooseAndroidStore('Night market stall');
  await press('Add');
  await expectFormClosed();

  await openDetails('Dinner');

  const expected = [
    'Dinner',
    'Food & Dining',
    'Store',
    'Night market stall',
    'YOUR POSITION',
  ];
  expect(shownInOrder(detailLines(), expected)).toEqual(expected);
});

test('[LEDGER-276.1] [LEDGER-277.1] shows the store on the read-only details on Trash, and the card opens the map app, on Android', async () => {
  await startWithCoffeeAtStarbucks();
  await deleteByAction('Coffee run');

  await openTrash();
  await openTrashed('Coffee run');

  const trashed = expenseScreen('Settings');
  expect(detailStoreAsRead(trashed).name).toBe(
    'Open Starbucks Taipei 101 in Maps',
  );
  expect(await pressDetailStore(trashed)).toBe(
    'geo:25.033964,121.564468?q=25.033964,121.564468(Starbucks%20Taipei%20101)',
  );
});

test('[LEDGER-276.1] shows no store on the details of an expense without one on Android', async () => {
  await startExpenses();
  await addExpense({ title: 'Coffee' });

  await openDetails('Coffee');

  expect(detailStore()).toBeNull();
  expect(detailLines()).not.toContain('Store');
});

// Opening the map app

test('[LEDGER-277.1] opens a geo: link at the location of a store that has one, labelled with its name, on Android', async () => {
  const id = await startWithCoffeeAtStarbucks();
  await push(`/expenses/${id}`);
  await expectDetails('Coffee run');

  const url = await pressDetailStore();

  expect(url).toBe(
    'geo:25.033964,121.564468?q=25.033964,121.564468(Starbucks%20Taipei%20101)',
  );
  expect(openedUrls()).toEqual([url]);
});

test('[LEDGER-277.1] encodes the whole name in the geo: link of a store with a location, so # & ? and % in it cut nothing, on Android', async () => {
  const first = await startExpenses();
  await addExpense();
  await putStores(first, {
    'Coffee run': { ...STARBUCKS_101, name: 'Bar #1 & Grill? 100% fun' },
  });
  await openDetails('Coffee run');

  expect(await pressDetailStore()).toBe(
    'geo:25.033964,121.564468?q=25.033964,121.564468(Bar%20%231%20%26%20Grill%3F%20100%25%20fun)',
  );
});

test('[LEDGER-277.1] opens a geo: link that searches for the name, encoded for a URL, of a store with no location on Android', async () => {
  await startExpenses();
  await addAndroidExpenseAt("Ben & Jerry's", { title: 'Ice cream' });
  await openDetails('Ice cream');

  expect(await pressDetailStore()).toBe("geo:0,0?q=Ben%20%26%20Jerry's");
});

test('[LEDGER-277.1] shows no alert and keeps the details when no app opens the geo: link on Android', async () => {
  const id = await startWithCoffeeAtStarbucks();
  jest
    .mocked(Linking.openURL)
    .mockRejectedValue(new Error('No Activity found to handle Intent'));
  await push(`/expenses/${id}`);
  await expectDetails('Coffee run');

  await pressDetailStore();

  expect(alerts.shown()).toEqual([]);
  expect(detailLines()).toContain('Coffee run');
  expect(detailStore()).not.toBeNull();
});
