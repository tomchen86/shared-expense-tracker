import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fireEvent, renderHook, within } from '@testing-library/react-native';
import {
  DISCARD_CHANGES,
  addExpense,
  amountField,
  categoryButton,
  editExpense,
  expectForm,
  expectFormClosed,
  fillForm,
  formButton,
  formCategory,
  formScreen,
  formTitle,
  inTreeOrder,
  openEditExpense,
  openNewExpense,
  phoneDatabase,
  press,
  resetPhone,
  restart,
  startExpenses,
  storedExpenses,
  titleField,
  watchAlerts,
} from './ledger-expense-app';
import {
  detailLines,
  openDetails,
  shownInOrder,
} from './ledger-expense-list-app';
import { fillGroupExpense, startWithGroups } from './ledger-group-expense-app';
import {
  announcements,
  deleteByAction,
  expenseScreen,
  openDeletedExpense,
  openTrash,
  openTrashed,
  showDeletedExpenses,
} from './ledger-trash-app';
import { barItems } from './group-details-app';
import { allowWrites, holdWrites } from './shell-appearance-app';
import {
  DIN_TAI_FUNG,
  ELEPHANT_MOUNTAIN,
  NO_NETWORK,
  NO_STORE,
  SEARCH_FIELD,
  SEARCH_STORES,
  STARBUCKS_101,
  STARBUCKS_A11,
  STARBUCKS_NANJING,
  STARBUCKS_XINYI,
  TAIPEI_101_ADDRESS,
  addExpenseAt,
  answerSearch,
  cancelStoreSheet,
  chooseInStoreMenu,
  chooseStore,
  chooseStoreOption,
  colorInForm,
  colorOnDetails,
  detailStore,
  detailStoreAsRead,
  detailStoreIconFollows,
  detailStoreIcons,
  detailStoreTexts,
  expectStoreSheetClosed,
  formText,
  isDoneDisabled,
  isStoreBarOpen,
  isStoreRowDisabled,
  mapFinds,
  mapSearches,
  openStoreSheet,
  openedUrls,
  placeCards,
  placeName,
  phoneShowsNoPlaceCards,
  pressDetailStore,
  pressDone,
  pressReturn,
  pressStoreChoice,
  removeStore,
  resetMap,
  storeChoices,
  storeMenu,
  storeMenuNames,
  storeMenuRows,
  storeRow,
  storeRowValue,
  storeSearchField,
  storeSheet,
  swipeStoreSheetDown,
  tapDetailText,
  typeInSearch,
  wait,
  watchOpenedUrls,
} from './ledger-store-app';
import { useThemeColors } from '../../src/ui/theme';
import type { MapPlace } from '../../src/ledger/map-search';
import type { Database } from '../../src/storage';

// Runs on iOS. Each test starts the app on a phone database file of its own, in
// Taipei on 2026-10-30, in a region whose currency is USD, as the expense form tests
// do. The map finds nothing unless a test says what it finds (ledger-store-app).

let mockOpen: () => Promise<Database>;

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () => mockOpen(),
}));

jest.mock('../../src/ledger/map-search', () =>
  jest.requireActual('./map-stand-in'),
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
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'stores-'));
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
const MAPS = 'https://maps.apple.com/';

async function idOf(title: string) {
  const found = (await storedExpenses()).find(
    (expense) => expense.title === title,
  );
  if (found === undefined) throw new Error(`No expense titled ${title}`);
  return found.id;
}

/** The store columns of the expense titled `title`, read from the phone database file. */
function storeColumnsOf(title: string) {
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

/** The store columns of a place, as the phone database keeps them. */
const columnsOf = (place: {
  name: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
}) => ({
  storeName: place.name,
  storeAddress: place.address,
  storeLatitude: place.latitude,
  storeLongitude: place.longitude,
});

/**
 * Closes the app, gives the expense titled `title` the store `place` in the phone database,
 * as an import brings one the map never gave, and starts the app again.
 */
async function putStore(
  app: { unmount: () => Promise<void> },
  title: string,
  place: Parameters<typeof columnsOf>[0],
) {
  await app.unmount();
  const database = new DatabaseSync(file);
  try {
    database
      .prepare(
        'UPDATE expenses SET storeName = ?, storeAddress = ?, storeLatitude = ?, storeLongitude = ? WHERE title = ?',
      )
      .run(place.name, place.address, place.latitude, place.longitude, title);
  } finally {
    database.close();
  }
  return startExpenses();
}

const NO_STORE_COLUMNS = {
  storeName: null,
  storeAddress: null,
  storeLatitude: null,
  storeLongitude: null,
};

/** Opens New Expense and the Store sheet over it. */
async function openStoreOnNewExpense() {
  await openNewExpense();
  await openStoreSheet();
}

/** Adds Brisbane's Dinner, paid by you and shared with Casey, at `store`. */
async function addDinnerAt(store: Parameters<typeof chooseStore>[0]) {
  await openNewExpense();
  await fillGroupExpense({
    group: 'Brisbane',
    payer: YOU,
    sharers: [YOU, 'Casey'],
  });
  await chooseStore(store);
  await press('Add');
  await expectFormClosed();
}

type HostView = ReturnType<typeof formScreen>;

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

const categoryAnnouncements = () =>
  announcements().filter((message) => message.startsWith('Category set to'));

const mutedColor = async () =>
  (await renderHook(() => useThemeColors())).result.current.textMuted;

// The Store row

test('[LEDGER-252.3] puts a Store row showing None under the amount, in its section, on New Expense', async () => {
  await startExpenses();

  await openNewExpense();

  const row = storeRow();
  expect(row).toBeDefined();
  expect(storeRowValue()).toBe('None');
  expect(inTreeOrder(amountField(), row!.view, categoryButton())).toBe(true);
  expect(isInside(categoryButton(), around(amountField(), row!.view))).toBe(
    false,
  );
});

test('[LEDGER-252.3] shows the name on the Store row and the gray address under it once a store with an address is chosen', async () => {
  // Before the app starts: a hook's render becomes what `screen` queries.
  const muted = await mutedColor();
  await startExpenses();
  await openNewExpense();

  await chooseStore(STARBUCKS_XINYI);

  expect(storeRowValue()).toBe('Starbucks');
  const address = formText(STARBUCKS_XINYI.address!);
  expect(address).not.toBeNull();
  expect(colorInForm(STARBUCKS_XINYI.address!)).toBe(muted);
  expect(address!.props.numberOfLines).toBe(2);
  expect(inTreeOrder(storeRow()!.view, address!, categoryButton())).toBe(true);
});

test('[LEDGER-252.3] shows the name alone, with no address, for a store that has only a name', async () => {
  await startExpenses();
  await openNewExpense();
  await chooseStore(STARBUCKS_XINYI);

  await chooseStore('Night market stall');

  expect(storeRowValue()).toBe('Night market stall');
  expect(formText(STARBUCKS_XINYI.address!)).toBeNull();
});

// The Store menu

test('[LEDGER-253.7] lists the stores used recently in the Store menu, most recently changed first, each once, then Search Stores…', async () => {
  await startExpenses();
  await addExpenseAt(DIN_TAI_FUNG, { title: 'Lunch' });
  await addExpenseAt(STARBUCKS_XINYI, { title: 'Coffee' });
  await addExpenseAt('Night market stall', { title: 'Snack' });
  await addExpenseAt(DIN_TAI_FUNG, { title: 'Dinner' });

  await openNewExpense();

  expect(storeMenu()).toEqual([
    ['Din Tai Fung', false],
    ['Night market stall', false],
    ['Starbucks', false],
    [SEARCH_STORES, false],
  ]);
});

test("[LEDGER-253.7] counts a group expense's store among the stores used recently of a personal expense", async () => {
  await startWithGroups(BRISBANE);
  await addDinnerAt('Night market stall');

  await openNewExpense();

  expect(storeMenuNames()).toEqual(['Night market stall', SEARCH_STORES]);
});

test('[LEDGER-253.7] lists two branches of one name apart, each with its address under the name, and chooses the one pressed with its address and location', async () => {
  await startExpenses();
  await addExpenseAt(STARBUCKS_XINYI, { title: 'Coffee' });
  await addExpenseAt(STARBUCKS_NANJING, { title: 'Latte' });
  await openNewExpense();
  await fillForm({ title: 'Mocha', amount: '6.00' });
  expect(storeMenuRows()).toEqual([
    ['Starbucks', STARBUCKS_NANJING.address, false],
    ['Starbucks', STARBUCKS_XINYI.address, false],
    [SEARCH_STORES, null, false],
  ]);

  await chooseStoreOption(1);

  expect(storeRowValue()).toBe('Starbucks');
  expect(formText(STARBUCKS_XINYI.address!)).not.toBeNull();
  expect(storeMenuRows().slice(0, 2)).toEqual([
    ['Starbucks', STARBUCKS_NANJING.address, false],
    ['Starbucks', STARBUCKS_XINYI.address, true],
  ]);
  await press('Add');
  await expectFormClosed();
  expect(storeColumnsOf('Mocha')).toEqual(columnsOf(STARBUCKS_XINYI));
});

test('[LEDGER-253.7] shows no address under 8 stores with different names, each with an address, and the addresses of the two that share a name once a branch of one is used', async () => {
  const shop = (number: number): MapPlace => ({
    name: `Shop ${number}`,
    address: `No. ${number}, Section 5, Xinyi Road, Xinyi District, Taipei City, Taiwan 110`,
    latitude: 25.03 + number / 1_000,
    longitude: 121.56,
  });
  const branch: MapPlace = {
    name: 'Shop 3',
    address:
      'No. 30, Section 3, Nanjing East Road, Zhongshan District, Taipei City, Taiwan 104',
    latitude: 25.052,
    longitude: 121.544,
  };
  await startExpenses();
  for (let number = 1; number <= 8; number += 1)
    await addExpenseAt(shop(number), { title: `Spend ${number}` });
  await openNewExpense();
  expect(storeMenuRows()).toEqual([
    ...Array.from({ length: 8 }, (_, index) => [
      `Shop ${8 - index}`,
      null,
      false,
    ]),
    [SEARCH_STORES, null, false],
  ]);
  await press('Cancel');
  await expectFormClosed();

  await addExpenseAt(branch, { title: 'Refill' });
  await openNewExpense();

  expect(storeMenuRows()).toEqual([
    ['Shop 3', branch.address, false],
    ...[8, 7, 6, 5, 4].map((number) => [`Shop ${number}`, null, false]),
    ['Shop 3', shop(3).address, false],
    ['Shop 2', null, false],
    [SEARCH_STORES, null, false],
  ]);
});

test('[LEDGER-253.7] shows the addresses of two branches of one name, and the name alone of another store that has an address', async () => {
  await startExpenses();
  await addExpenseAt(DIN_TAI_FUNG, { title: 'Lunch' });
  await addExpenseAt(STARBUCKS_XINYI, { title: 'Coffee' });
  await addExpenseAt(STARBUCKS_NANJING, { title: 'Latte' });

  await openNewExpense();

  expect(storeMenuRows()).toEqual([
    ['Starbucks', STARBUCKS_NANJING.address, false],
    ['Starbucks', STARBUCKS_XINYI.address, false],
    ['Din Tai Fung', null, false],
    [SEARCH_STORES, null, false],
  ]);
});

test('[LEDGER-253.7] lists one branch used by two expenses once, with no address under it', async () => {
  await startExpenses();
  await addExpenseAt(STARBUCKS_XINYI, { title: 'Coffee' });
  await addExpenseAt(STARBUCKS_XINYI, { title: 'Tea' });

  await openNewExpense();

  expect(storeMenuRows()).toEqual([
    ['Starbucks', null, false],
    [SEARCH_STORES, null, false],
  ]);
});

test('[LEDGER-253.7] lists a store with only a name apart from a store of the map with that name, with nothing under it, and chooses it with no address or location', async () => {
  await startExpenses();
  await addExpenseAt(STARBUCKS_XINYI, { title: 'Coffee' });
  await addExpenseAt('Starbucks', { title: 'Tea' });
  await openNewExpense();
  await fillForm({ title: 'Mocha', amount: '6.00' });
  expect(storeMenuRows()).toEqual([
    ['Starbucks', null, false],
    ['Starbucks', STARBUCKS_XINYI.address, false],
    [SEARCH_STORES, null, false],
  ]);

  await chooseStoreOption(0);

  expect(storeRowValue()).toBe('Starbucks');
  expect(formText(STARBUCKS_XINYI.address!)).toBeNull();
  await press('Add');
  await expectFormClosed();
  expect(storeColumnsOf('Mocha')).toEqual({
    storeName: 'Starbucks',
    storeAddress: null,
    storeLatitude: null,
    storeLongitude: null,
  });
});

test('[LEDGER-253.7] lists stores of one name and address apart when only one has a location, and chooses the one pressed without a location', async () => {
  const unplaced = { ...STARBUCKS_XINYI, latitude: null, longitude: null };
  const app = await startExpenses();
  await addExpenseAt(STARBUCKS_XINYI, { title: 'Coffee' });
  await addExpense({ title: 'Tea' });
  await putStore(app, 'Tea', unplaced);
  await openNewExpense();
  await fillForm({ title: 'Mocha', amount: '6.00' });
  expect(storeMenuRows()).toEqual([
    ['Starbucks', STARBUCKS_XINYI.address, false],
    ['Starbucks', STARBUCKS_XINYI.address, false],
    [SEARCH_STORES, null, false],
  ]);

  await chooseStoreOption(0);

  expect(storeMenuRows().slice(0, 2)).toEqual([
    ['Starbucks', STARBUCKS_XINYI.address, true],
    ['Starbucks', STARBUCKS_XINYI.address, false],
  ]);
  await press('Add');
  await expectFormClosed();
  expect(storeColumnsOf('Mocha')).toEqual(columnsOf(unplaced));
});

test('[LEDGER-253.7] lists stores of one name and address apart when their locations differ, the one used last first', async () => {
  const moved = { ...STARBUCKS_XINYI, latitude: 25.0329, longitude: 121.5687 };
  await startExpenses();
  await addExpenseAt(STARBUCKS_XINYI, { title: 'Coffee' });
  await addExpenseAt(moved, { title: 'Latte' });
  await openNewExpense();
  await fillForm({ title: 'Mocha', amount: '6.00' });
  expect(storeMenuRows()).toEqual([
    ['Starbucks', STARBUCKS_XINYI.address, false],
    ['Starbucks', STARBUCKS_XINYI.address, false],
    [SEARCH_STORES, null, false],
  ]);

  await chooseStoreOption(1);
  await press('Add');
  await expectFormClosed();

  expect(storeColumnsOf('Mocha')).toEqual(columnsOf(STARBUCKS_XINYI));
});

test('[LEDGER-253.7] lists stores of one name and location apart when their addresses differ, and chooses the one pressed with its address', async () => {
  const readdressed = {
    ...STARBUCKS_101,
    address: 'No. 45, City Hall Rd, Xinyi District, Taipei',
  };
  await startExpenses();
  await addExpenseAt(STARBUCKS_101, { title: 'Coffee' });
  await addExpenseAt(readdressed, { title: 'Tea' });
  await openNewExpense();
  await fillForm({ title: 'Mocha', amount: '6.00' });
  expect(storeMenuRows()).toEqual([
    ['Starbucks Taipei 101', readdressed.address, false],
    ['Starbucks Taipei 101', TAIPEI_101_ADDRESS, false],
    [SEARCH_STORES, null, false],
  ]);

  await chooseStoreOption(1);
  await press('Add');
  await expectFormClosed();

  expect(storeColumnsOf('Mocha')).toEqual(columnsOf(STARBUCKS_101));
});

test('[LEDGER-253.7] lists stores with only a name apart when their names differ only in the case of their letters, and chooses the one pressed', async () => {
  await startExpenses();
  await addExpenseAt('Starbucks', { title: 'Coffee' });
  await addExpenseAt('STARBUCKS', { title: 'Tea' });
  await openNewExpense();
  await fillForm({ title: 'Mocha', amount: '6.00' });
  expect(storeMenuRows()).toEqual([
    ['STARBUCKS', null, false],
    ['Starbucks', null, false],
    [SEARCH_STORES, null, false],
  ]);

  await chooseStoreOption(1);

  expect(storeRowValue()).toBe('Starbucks');
  expect(storeMenuRows().slice(0, 2)).toEqual([
    ['STARBUCKS', null, false],
    ['Starbucks', null, true],
  ]);
  await press('Add');
  await expectFormClosed();
  expect(storeColumnsOf('Mocha')).toEqual({
    ...NO_STORE_COLUMNS,
    storeName: 'Starbucks',
  });
});

test('[LEDGER-253.7] shows no address under stores whose names differ only in the case of their letters, each with an address, and the addresses of the two that share a name letter for letter', async () => {
  const shouted: MapPlace = { ...STARBUCKS_NANJING, name: 'STARBUCKS' };
  await startExpenses();
  await addExpenseAt(STARBUCKS_XINYI, { title: 'Coffee' });
  await addExpenseAt(shouted, { title: 'Tea' });
  await openNewExpense();
  expect(storeMenuRows()).toEqual([
    ['STARBUCKS', null, false],
    ['Starbucks', null, false],
    [SEARCH_STORES, null, false],
  ]);
  await press('Cancel');
  await expectFormClosed();

  await addExpenseAt(STARBUCKS_NANJING, { title: 'Latte' });
  await openNewExpense();

  expect(storeMenuRows()).toEqual([
    ['Starbucks', STARBUCKS_NANJING.address, false],
    ['STARBUCKS', null, false],
    ['Starbucks', STARBUCKS_XINYI.address, false],
    [SEARCH_STORES, null, false],
  ]);
});

test('[LEDGER-253.7] counts a change to an expense as a use of its store', async () => {
  await startExpenses();
  await addExpenseAt(STARBUCKS_XINYI, { title: 'Coffee' });
  await addExpenseAt(DIN_TAI_FUNG, { title: 'Lunch' });
  await wait(60_000);

  await editExpense(await idOf('Coffee'), { title: 'Morning coffee' });
  await openNewExpense();

  expect(storeMenuNames()).toEqual([
    'Starbucks',
    'Din Tai Fung',
    SEARCH_STORES,
  ]);
});

test('[LEDGER-253.7] leaves out the store of an expense in the trash', async () => {
  await startExpenses();
  await addExpenseAt(STARBUCKS_XINYI, { title: 'Coffee' });
  await addExpenseAt(DIN_TAI_FUNG, { title: 'Lunch' });

  await deleteByAction('Coffee');
  await openNewExpense();

  expect(storeMenuNames()).toEqual(['Din Tai Fung', SEARCH_STORES]);
});

test('[LEDGER-253.7] lists at most 8 stores in the Store menu', async () => {
  await startExpenses();
  for (let shop = 1; shop <= 9; shop += 1)
    await addExpenseAt(`Shop ${shop}`, { title: `Spend ${shop}` });

  await openNewExpense();

  expect(storeMenuNames()).toEqual([
    ...Array.from({ length: 8 }, (_, index) => `Shop ${9 - index}`),
    SEARCH_STORES,
  ]);
});

test('[LEDGER-253.7] counts each branch of one name toward the 8 stores of the Store menu', async () => {
  await startExpenses();
  for (let shop = 1; shop <= 7; shop += 1)
    await addExpenseAt(`Shop ${shop}`, { title: `Spend ${shop}` });
  await addExpenseAt(STARBUCKS_XINYI, { title: 'Coffee' });
  await addExpenseAt(STARBUCKS_NANJING, { title: 'Latte' });

  await openNewExpense();

  expect(storeMenuRows()).toEqual([
    ['Starbucks', STARBUCKS_NANJING.address, false],
    ['Starbucks', STARBUCKS_XINYI.address, false],
    ...Array.from({ length: 6 }, (_, index) => [
      `Shop ${7 - index}`,
      null,
      false,
    ]),
    [SEARCH_STORES, null, false],
  ]);
});

test('[LEDGER-253.7] shows no address under a store whose name only a store after the first 8 has', async () => {
  await startExpenses();
  await addExpenseAt(STARBUCKS_NANJING, { title: 'Latte' });
  for (let shop = 1; shop <= 7; shop += 1)
    await addExpenseAt(`Shop ${shop}`, { title: `Spend ${shop}` });
  await addExpenseAt(STARBUCKS_XINYI, { title: 'Coffee' });

  await openNewExpense();

  expect(storeMenuRows()).toEqual([
    ['Starbucks', null, false],
    ...Array.from({ length: 7 }, (_, index) => [
      `Shop ${7 - index}`,
      null,
      false,
    ]),
    [SEARCH_STORES, null, false],
  ]);
});

test("[LEDGER-253.7] marks only the branch that is the form's store among branches of one name, and the other once it is chosen", async () => {
  await startExpenses();
  await addExpenseAt(STARBUCKS_XINYI, { title: 'Coffee' });
  await addExpenseAt(STARBUCKS_NANJING, { title: 'Latte' });
  await openEditExpense(await idOf('Coffee'));
  expect(storeMenuRows()).toEqual([
    ['Starbucks', STARBUCKS_NANJING.address, false],
    ['Starbucks', STARBUCKS_XINYI.address, true],
    [NO_STORE, null, false],
    [SEARCH_STORES, null, false],
  ]);

  await chooseStoreOption(0);

  expect(formText(STARBUCKS_NANJING.address!)).not.toBeNull();
  expect(storeMenuRows()).toEqual([
    ['Starbucks', STARBUCKS_NANJING.address, true],
    ['Starbucks', STARBUCKS_XINYI.address, false],
    [NO_STORE, null, false],
    [SEARCH_STORES, null, false],
  ]);
  expect(formButton('Save').disabled).toBe(false);
  await chooseStoreOption(1);
  expect(formButton('Save').disabled).toBe(true);
});

test("[LEDGER-253.7] lists the form's store first, marked, when a store used recently has its name and is another store, and leaves it as it is when chosen", async () => {
  await startExpenses();
  await addExpenseAt(STARBUCKS_XINYI, { title: 'Coffee' });
  await openNewExpense();
  await chooseStore('Starbucks');
  expect(storeMenuRows()).toEqual([
    ['Starbucks', null, true],
    ['Starbucks', STARBUCKS_XINYI.address, false],
    [NO_STORE, null, false],
    [SEARCH_STORES, null, false],
  ]);

  await chooseStoreOption(0);

  expect(storeRowValue()).toBe('Starbucks');
  expect(formText(STARBUCKS_XINYI.address!)).toBeNull();
  expect(storeMenuRows()[0]).toEqual(['Starbucks', null, true]);
});

test("[LEDGER-253.7] shows the address of the form's store, listed first, and of the store used recently that has its name, and the name alone of another store", async () => {
  await startExpenses();
  await addExpenseAt(DIN_TAI_FUNG, { title: 'Lunch' });
  await addExpenseAt(STARBUCKS_XINYI, { title: 'Coffee' });
  await openNewExpense();

  await chooseStore(STARBUCKS_NANJING);

  expect(storeMenuRows()).toEqual([
    ['Starbucks', STARBUCKS_NANJING.address, true],
    ['Starbucks', STARBUCKS_XINYI.address, false],
    ['Din Tai Fung', null, false],
    [NO_STORE, null, false],
    [SEARCH_STORES, null, false],
  ]);
});

test("[LEDGER-253.7] shows no address under the form's store, listed first, when it has an address and no other option has its name", async () => {
  await startExpenses();
  await addExpenseAt(DIN_TAI_FUNG, { title: 'Lunch' });
  await openNewExpense();

  await chooseStore(STARBUCKS_XINYI);

  expect(formText(STARBUCKS_XINYI.address!)).not.toBeNull();
  expect(storeMenuRows()).toEqual([
    ['Starbucks', null, true],
    ['Din Tai Fung', null, false],
    [NO_STORE, null, false],
    [SEARCH_STORES, null, false],
  ]);
});

test('[LEDGER-253.7] shows no address under a store named No Store that has an address, next to the option No Store', async () => {
  const place: MapPlace = {
    name: NO_STORE,
    address:
      "No. 12, Section 4, Zhongxiao East Road, Da'an District, Taipei City, Taiwan 106",
    latitude: 25.0416,
    longitude: 121.5508,
  };
  await startExpenses();
  await addExpenseAt(place, { title: 'Snack' });

  await openEditExpense(await idOf('Snack'));

  expect(formText(place.address!)).not.toBeNull();
  expect(storeMenuRows()).toEqual([
    [NO_STORE, null, true],
    [NO_STORE, null, false],
    [SEARCH_STORES, null, false],
  ]);
});

test("[LEDGER-253.7] marks the form's store, lists it first when no store used recently has its name, and offers No Store", async () => {
  await startExpenses();
  await addExpenseAt(STARBUCKS_XINYI, { title: 'Coffee' });
  await openEditExpense(await idOf('Coffee'));

  expect(storeMenu()).toEqual([
    ['Starbucks', true],
    [NO_STORE, false],
    [SEARCH_STORES, false],
  ]);
  await chooseStore('Night market stall');
  expect(storeMenu()).toEqual([
    ['Night market stall', true],
    ['Starbucks', false],
    [NO_STORE, false],
    [SEARCH_STORES, false],
  ]);
  await chooseInStoreMenu('Night market stall');
  expect(storeRowValue()).toBe('Night market stall');
});

test("[LEDGER-253.7] lists the form's store first when the stores used recently have its name only after the first 8", async () => {
  await startExpenses();
  await addExpenseAt('Corner Deli', { title: 'Sandwich' });
  for (let shop = 1; shop <= 8; shop += 1)
    await addExpenseAt(`Shop ${shop}`, { title: `Spend ${shop}` });

  await openEditExpense(await idOf('Sandwich'));

  expect(storeMenu()).toEqual([
    ['Corner Deli', true],
    ...Array.from({ length: 8 }, (_, index) => [`Shop ${8 - index}`, false]),
    [NO_STORE, false],
    [SEARCH_STORES, false],
  ]);
});

// The Store sheet

test('[LEDGER-254.2] opens a sheet titled Store over the form from Search Stores…, with Cancel, a disabled Done and the search field focused', async () => {
  await startExpenses();
  await openNewExpense();

  await openStoreSheet();

  expect(isStoreBarOpen()).toBe(true);
  expect(barItems('Store')).toEqual({
    left: ['Cancel (plain)'],
    right: ['Done (prominent)'],
  });
  expect(isDoneDisabled()).toBe(true);
  expect(formTitle()).toBe('New Expense');
  expect(storeSheet()).not.toBe(formScreen());
  const field = storeSearchField()!;
  expect(field.props.placeholder).toBe(SEARCH_FIELD);
  expect(field.props.autoFocus).toBe(true);
  expect(field).toHaveDisplayValue('');
  expect(storeChoices()).toEqual([]);
});

test('[LEDGER-254.2] lists the first 12 stores used recently, each with its address', async () => {
  await startExpenses();
  await addExpenseAt(STARBUCKS_XINYI, { title: 'Coffee' });
  for (let shop = 1; shop <= 12; shop += 1)
    await addExpenseAt(`Shop ${shop}`, { title: `Spend ${shop}` });

  await openStoreOnNewExpense();

  expect(storeChoices()).toEqual(
    Array.from({ length: 12 }, (_, index) => `Shop ${12 - index}`),
  );
});

test('[LEDGER-254.2] [LEDGER-253.7] lists two branches of one name as two rows of the Store sheet, and chooses the one pressed', async () => {
  await startExpenses();
  await addExpenseAt(STARBUCKS_XINYI, { title: 'Coffee' });
  await addExpenseAt(STARBUCKS_NANJING, { title: 'Latte' });
  await openNewExpense();
  await fillForm({ title: 'Mocha', amount: '6.00' });
  await openStoreSheet();
  expect(storeChoices()).toEqual([
    placeName(STARBUCKS_NANJING),
    placeName(STARBUCKS_XINYI),
  ]);

  await pressStoreChoice(placeName(STARBUCKS_XINYI));

  expect(formText(STARBUCKS_XINYI.address!)).not.toBeNull();
  await press('Add');
  await expectFormClosed();
  expect(storeColumnsOf('Mocha')).toEqual(columnsOf(STARBUCKS_XINYI));
});

test('[LEDGER-254.2] chooses a store used recently with its address and its location', async () => {
  await startExpenses();
  await addExpenseAt(DIN_TAI_FUNG, { title: 'Lunch' });
  await openNewExpense();
  await fillForm({ title: 'Dinner', amount: '30.00' });
  await openStoreSheet();
  expect(storeChoices()).toEqual([placeName(DIN_TAI_FUNG)]);

  await pressStoreChoice(placeName(DIN_TAI_FUNG));

  expect(storeRowValue()).toBe('Din Tai Fung');
  expect(formText(DIN_TAI_FUNG.address!)).not.toBeNull();
  await press('Add');
  await expectFormClosed();
  await openDetails('Dinner');
  // Where the phone shows no place cards, the link opens Maps at the stored location.
  phoneShowsNoPlaceCards();
  expect(await pressDetailStore()).toBe(
    `${MAPS}?q=Din%20Tai%20Fung&ll=25.033493,121.529961`,
  );
});

test('[LEDGER-254.2] chooses the text typed, without its spaces, as a store with a name and no address or location on Done', async () => {
  await startExpenses();
  await openNewExpense();
  await fillForm({ title: 'Snack', amount: '2.00' });
  await openStoreSheet();
  await typeInSearch(' Night market stall ');
  expect(isDoneDisabled()).toBe(false);

  await pressDone();

  expect(storeRowValue()).toBe('Night market stall');
  await press('Add');
  await expectFormClosed();
  expect(storeColumnsOf('Snack')).toEqual({
    ...NO_STORE_COLUMNS,
    storeName: 'Night market stall',
  });
  await openDetails('Snack');
  expect(await pressDetailStore()).toBe(`${MAPS}?q=Night%20market%20stall`);
});

test('[LEDGER-254.2] chooses only the name on Done when the text typed is the name of a store used recently, with no address or location', async () => {
  await startExpenses();
  await addExpenseAt(DIN_TAI_FUNG, { title: 'Lunch' });
  mapFinds(DIN_TAI_FUNG.name, []);
  await openNewExpense();
  await fillForm({ title: 'Dinner', amount: '30.00' });
  await openStoreSheet();
  await typeInSearch('Din Tai Fung');
  expect(storeChoices()).toEqual([placeName(DIN_TAI_FUNG)]);

  await pressDone();

  expect(storeRowValue()).toBe('Din Tai Fung');
  expect(formText(DIN_TAI_FUNG.address!)).toBeNull();
  await press('Add');
  await expectFormClosed();
  expect(storeColumnsOf('Dinner')).toEqual({
    ...NO_STORE_COLUMNS,
    storeName: 'Din Tai Fung',
  });
});

test('[LEDGER-254.2] chooses the text typed when return is pressed on the keyboard', async () => {
  await startExpenses();
  await openStoreOnNewExpense();
  await typeInSearch('Night market stall');

  await pressReturn();

  await expectStoreSheetClosed();
  expect(storeRowValue()).toBe('Night market stall');
});

test('[LEDGER-254.2] closes the Store sheet and keeps the store when return is pressed with nothing typed', async () => {
  await startExpenses();
  await openNewExpense();
  await chooseStore(STARBUCKS_XINYI);
  await openStoreSheet();

  await pressReturn();

  await expectStoreSheetClosed();
  expect(storeRowValue()).toBe('Starbucks');
  expect(formText(STARBUCKS_XINYI.address!)).not.toBeNull();
});

test('[LEDGER-254.2] leaves the store as it was when the Store sheet is cancelled after typing', async () => {
  await startExpenses();
  await openNewExpense();
  await chooseStore(STARBUCKS_XINYI);
  await openStoreSheet();
  await typeInSearch('Din');

  await cancelStoreSheet();

  expect(formTitle()).toBe('New Expense');
  expect(storeRowValue()).toBe('Starbucks');
  expect(formText(STARBUCKS_XINYI.address!)).not.toBeNull();
});

test('[LEDGER-254.2] leaves the store as it was when the Store sheet is swiped down', async () => {
  await startExpenses();
  await openNewExpense();
  await chooseStore(STARBUCKS_XINYI);
  await openStoreSheet();
  await typeInSearch('Din');

  await swipeStoreSheetDown();

  expect(formTitle()).toBe('New Expense');
  expect(storeRowValue()).toBe('Starbucks');
});

// Typing in the Store sheet

test('[LEDGER-255.2] lists the stores used recently that the text names, then what the map found, then Use “<text>”', async () => {
  await startExpenses();
  await addExpenseAt(STARBUCKS_XINYI, { title: 'Coffee' });
  await addExpenseAt(DIN_TAI_FUNG, { title: 'Lunch' });
  mapFinds('star', [STARBUCKS_101, STARBUCKS_A11]);
  await openStoreOnNewExpense();

  await typeInSearch(' star ');

  expect(storeChoices()).toEqual([
    placeName(STARBUCKS_XINYI),
    placeName(STARBUCKS_101),
    placeName(STARBUCKS_A11),
    'Use “star”',
  ]);
});

test('[LEDGER-255.2] lists no Use “<text>” when the text is the name of a store listed', async () => {
  await startExpenses();
  await addExpenseAt(STARBUCKS_XINYI, { title: 'Coffee' });
  mapFinds('din tai fung', [DIN_TAI_FUNG]);
  await openStoreOnNewExpense();

  await typeInSearch('starbucks');
  expect(storeChoices()).toEqual([placeName(STARBUCKS_XINYI)]);
  await typeInSearch('din tai fung');

  expect(storeChoices()).toEqual([placeName(DIN_TAI_FUNG)]);
});

test('[LEDGER-255.2] [LEDGER-253.7] lists each store used recently that the text names, branches of one name apart, with no Use “<text>”', async () => {
  await startExpenses();
  await addExpenseAt(STARBUCKS_XINYI, { title: 'Coffee' });
  await addExpenseAt(STARBUCKS_NANJING, { title: 'Latte' });
  await addExpenseAt('Starbucks', { title: 'Tea' });
  await openStoreOnNewExpense();

  await typeInSearch('starbucks');

  expect(storeChoices()).toEqual([
    'Starbucks',
    placeName(STARBUCKS_NANJING),
    placeName(STARBUCKS_XINYI),
  ]);
});

test('[LEDGER-255.2] chooses the text typed with Use “<text>”, as Done does', async () => {
  await startExpenses();
  await openStoreOnNewExpense();
  await typeInSearch('Night market stall');

  await pressStoreChoice('Use “Night market stall”');

  expect(storeRowValue()).toBe('Night market stall');
  expect(formText(TAIPEI_101_ADDRESS)).toBeNull();
});

test('[LEDGER-255.2] chooses a place the map found with its name, address and location', async () => {
  await startExpenses();
  await openNewExpense();
  await fillForm({ title: 'Coffee', amount: '5.00' });
  mapFinds('starbucks', [STARBUCKS_101]);
  await openStoreSheet();
  await typeInSearch('starbucks');

  await pressStoreChoice(placeName(STARBUCKS_101));

  expect(storeRowValue()).toBe('Starbucks Taipei 101');
  expect(formText(TAIPEI_101_ADDRESS)).not.toBeNull();
  await press('Add');
  await expectFormClosed();
  expect(storeColumnsOf('Coffee')).toEqual({
    storeName: 'Starbucks Taipei 101',
    storeAddress: TAIPEI_101_ADDRESS,
    storeLatitude: 25.033964,
    storeLongitude: 121.564468,
  });
});

test('[LEDGER-255.2] chooses a place the map found with no address with its name and location', async () => {
  await startExpenses();
  await openNewExpense();
  await fillForm({ title: 'Hike', amount: '1.00' });
  mapFinds('elephant', [ELEPHANT_MOUNTAIN]);
  await openStoreSheet();
  await typeInSearch('elephant');
  expect(storeChoices()).toEqual(['Elephant Mountain', 'Use “elephant”']);

  await pressStoreChoice('Elephant Mountain');

  expect(storeRowValue()).toBe('Elephant Mountain');
  await press('Add');
  await expectFormClosed();
  expect(storeColumnsOf('Hike')).toEqual({
    storeName: 'Elephant Mountain',
    storeAddress: null,
    storeLatitude: 25.027222,
    storeLongitude: 121.576944,
  });
  await openDetails('Hike');
  // Where the phone shows no place cards, the link opens Maps at the stored location.
  phoneShowsNoPlaceCards();
  expect(await pressDetailStore()).toBe(
    `${MAPS}?q=Elephant%20Mountain&ll=25.027222,121.576944`,
  );
});

test('[LEDGER-255.2] lists at most 3 of the stores used recently that the text names', async () => {
  await startExpenses();
  for (const [index, store] of [
    'Starbucks',
    'Star Bakery',
    'Starlight Cafe',
    'Five Stars',
  ].entries())
    await addExpenseAt(store, { title: `Spend ${index}` });
  await openStoreOnNewExpense();

  await typeInSearch('star');

  expect(storeChoices()).toEqual([
    'Five Stars',
    'Starlight Cafe',
    'Star Bakery',
    'Use “star”',
  ]);
});

test('[LEDGER-255.2] finds a store used recently that is not among the 12 listed with no text', async () => {
  await startExpenses();
  await addExpenseAt('Corner Deli', { title: 'Sandwich' });
  for (let shop = 1; shop <= 12; shop += 1)
    await addExpenseAt(`Shop ${shop}`, { title: `Spend ${shop}` });
  await openStoreOnNewExpense();
  expect(storeChoices()).not.toContain('Corner Deli');

  await typeInSearch('deli');

  expect(storeChoices()).toEqual(['Corner Deli', 'Use “deli”']);
});

test('[LEDGER-255.2] lists the first 6 places the map found', async () => {
  await startExpenses();
  const places = Array.from({ length: 8 }, (_, index) => ({
    name: `Pizza ${index + 1}`,
    address: `${index + 1} Pizza Lane, Taipei`,
    latitude: 25 + index / 100,
    longitude: 121.5,
  }));
  mapFinds('pizza', places);
  await openStoreOnNewExpense();

  await typeInSearch('pizza');

  expect(storeChoices()).toEqual([
    ...places.slice(0, 6).map(placeName),
    'Use “pizza”',
  ]);
});

test('[LEDGER-255.2] goes back to the stores used recently, with Done disabled, when the text is cleared', async () => {
  await startExpenses();
  await addExpenseAt(STARBUCKS_XINYI, { title: 'Coffee' });
  mapFinds('star', [STARBUCKS_101]);
  await openStoreOnNewExpense();
  await typeInSearch('star');

  await typeInSearch('');

  expect(storeChoices()).toEqual([placeName(STARBUCKS_XINYI)]);
  expect(isDoneDisabled()).toBe(true);
  await typeInSearch('   ');
  expect(storeChoices()).toEqual([placeName(STARBUCKS_XINYI)]);
  expect(isDoneDisabled()).toBe(true);
});

// When the map is searched

test('[LEDGER-256.2] searches the map once, with the text typed last, when typing pauses for 0.35 seconds', async () => {
  await startExpenses();
  await openStoreOnNewExpense();

  await typeInSearch('S', 100);
  await typeInSearch('St', 100);
  await typeInSearch('Sta', 100);
  await typeInSearch('Star', 0);
  await wait(349);
  expect(mapSearches()).toEqual([]);
  await wait(1);

  expect(mapSearches()).toEqual([{ text: 'Star', center: undefined }]);
});

test('[LEDGER-256.2] does not search the map for one letter', async () => {
  await startExpenses();
  await openStoreOnNewExpense();

  await typeInSearch('S', 1000);

  expect(mapSearches()).toEqual([]);
  expect(storeChoices()).toEqual(['Use “S”']);
});

test('[LEDGER-256.2] does not search the map for one character that takes two UTF-16 units', async () => {
  await startExpenses();
  await openStoreOnNewExpense();

  await typeInSearch('𠮷', 1000);

  expect(mapSearches()).toEqual([]);
  expect(storeChoices()).toEqual(['Use “𠮷”']);
});

test('[LEDGER-256.2] centers the search on the store of the first expense, by Recently Edited, whose store has a location', async () => {
  await startExpenses();
  await addExpenseAt(DIN_TAI_FUNG, { title: 'Lunch' });
  await addExpenseAt('Night market stall', { title: 'Snack' });
  await openStoreOnNewExpense();

  await typeInSearch('coffee');

  expect(mapSearches().at(-1)).toEqual({
    text: 'coffee',
    center: { latitude: 25.033493, longitude: 121.529961 },
  });
});

test('[LEDGER-256.2] leaves out the store of an expense in the trash when it centers the search', async () => {
  await startExpenses();
  await addExpenseAt(DIN_TAI_FUNG, { title: 'Lunch' });
  await addExpenseAt(STARBUCKS_XINYI, { title: 'Coffee' });
  await deleteByAction('Coffee');
  await openStoreOnNewExpense();

  await typeInSearch('coffee');

  expect(mapSearches().at(-1)).toEqual({
    text: 'coffee',
    center: { latitude: 25.033493, longitude: 121.529961 },
  });
});

test('[LEDGER-256.2] centers the search on the first expense whose own store has a location, not on an older location of the same name', async () => {
  await startExpenses();
  await addExpenseAt(DIN_TAI_FUNG, { title: 'Lunch' });
  await addExpenseAt(STARBUCKS_XINYI, { title: 'Coffee' });
  await addExpenseAt('Din Tai Fung', { title: 'Dinner' });
  await openStoreOnNewExpense();

  await typeInSearch('coffee');

  expect(mapSearches().at(-1)).toEqual({
    text: 'coffee',
    center: { latitude: 25.032726, longitude: 121.568524 },
  });
});

test('[LEDGER-256.2] gives no center when no store used recently has a location', async () => {
  await startExpenses();
  await openStoreOnNewExpense();

  await typeInSearch('coffee');

  expect(mapSearches()).toEqual([{ text: 'coffee', center: undefined }]);
});

test('[LEDGER-256.2] never lists the places of a search whose text was changed before they came, and keeps those listed until the next search answers', async () => {
  await startExpenses();
  mapFinds('Sta', [STARBUCKS_A11]);
  mapFinds('Star', 'held');
  mapFinds('Starbucks', 'held');
  await openStoreOnNewExpense();
  await typeInSearch('Sta');
  await typeInSearch('Star');
  expect(storeChoices()).toEqual([placeName(STARBUCKS_A11), 'Use “Star”']);

  await typeInSearch('Starbucks', 0);
  await answerSearch(1, [STARBUCKS_XINYI]);
  expect(storeChoices()).toEqual([placeName(STARBUCKS_A11), 'Use “Starbucks”']);
  await wait(350);
  expect(storeChoices()).toEqual([placeName(STARBUCKS_A11), 'Use “Starbucks”']);
  await answerSearch(2, [STARBUCKS_101]);

  expect(storeChoices()).toEqual([placeName(STARBUCKS_101), 'Use “Starbucks”']);
});

test('[LEDGER-256.2] lists the places of the search sent last when an earlier one answers after it', async () => {
  await startExpenses();
  mapFinds('Star', 'held');
  mapFinds('Starbucks', 'held');
  await openStoreOnNewExpense();
  await typeInSearch('Star');
  await typeInSearch('Starbucks');

  await answerSearch(1, [STARBUCKS_101]);
  expect(storeChoices()).toEqual([placeName(STARBUCKS_101), 'Use “Starbucks”']);
  await answerSearch(0, [STARBUCKS_A11]);

  expect(storeChoices()).toEqual([placeName(STARBUCKS_101), 'Use “Starbucks”']);
});

test('[LEDGER-256.2] lists no place from the map once the text is shorter than 2 letters', async () => {
  await startExpenses();
  mapFinds('Star', [STARBUCKS_101]);
  await openStoreOnNewExpense();
  await typeInSearch('Star');

  await typeInSearch('S');

  expect(storeChoices()).toEqual(['Use “S”']);
});

// When the map cannot be searched

test('[LEDGER-257.1] lists the stores used recently that the text names and Use “<text>”, with no alert, when the search fails', async () => {
  await startExpenses();
  await addExpenseAt(STARBUCKS_XINYI, { title: 'Coffee' });
  mapFinds('star', NO_NETWORK);
  await openStoreOnNewExpense();

  await typeInSearch('star');

  expect(storeChoices()).toEqual([placeName(STARBUCKS_XINYI), 'Use “star”']);
  expect(alerts.shown()).toEqual([]);
  await pressStoreChoice(placeName(STARBUCKS_XINYI));
  expect(storeRowValue()).toBe('Starbucks');
});

test('[LEDGER-257.1] lists none of the places listed before once the search for the new text fails, and Done still chooses the text', async () => {
  await startExpenses();
  mapFinds('coffee', [STARBUCKS_101]);
  mapFinds('coffee shop', NO_NETWORK);
  await openStoreOnNewExpense();
  await typeInSearch('coffee');
  expect(storeChoices()).toEqual([placeName(STARBUCKS_101), 'Use “coffee”']);

  await typeInSearch('coffee shop');

  expect(storeChoices()).toEqual(['Use “coffee shop”']);
  expect(alerts.shown()).toEqual([]);
  await pressDone();
  expect(storeRowValue()).toBe('coffee shop');
});

test('[LEDGER-257.1] keeps the places of the new text when a search for the text before fails after the text changed', async () => {
  await startExpenses();
  mapFinds('coffee', 'held');
  mapFinds('coffee shop', [STARBUCKS_101]);
  await openStoreOnNewExpense();
  await typeInSearch('coffee');
  await typeInSearch('coffee shop');
  expect(storeChoices()).toEqual([
    placeName(STARBUCKS_101),
    'Use “coffee shop”',
  ]);

  await answerSearch(0, NO_NETWORK);

  expect(storeChoices()).toEqual([
    placeName(STARBUCKS_101),
    'Use “coffee shop”',
  ]);
});

// No location permission

test('[LEDGER-258.1] declares no use of the location and depends on no location library', () => {
  const root = path.join(__dirname, '..', '..');
  const config = fs.readFileSync(path.join(root, 'app.json'), 'utf8');
  const packages = JSON.parse(
    fs.readFileSync(path.join(root, 'package.json'), 'utf8'),
  ) as Record<string, Record<string, string> | undefined>;

  expect(config).not.toMatch(
    /NSLocation|expo-location|ACCESS_(FINE|COARSE)_LOCATION/,
  );
  expect(
    Object.keys({
      ...packages.dependencies,
      ...packages.devDependencies,
    }).filter((name) => /location|geoloc/i.test(name)),
  ).toEqual([]);
});

// Removing the store

test('[LEDGER-259.1] takes the store off the form with No Store, and the expense keeps no name, address or location once saved', async () => {
  await startExpenses();
  await addExpenseAt(STARBUCKS_101, { title: 'Coffee' });
  await openEditExpense(await idOf('Coffee'));

  await removeStore();

  expect(storeRowValue()).toBe('None');
  expect(formText(TAIPEI_101_ADDRESS)).toBeNull();
  expect(storeMenuNames()).not.toContain(NO_STORE);
  await press('Save');
  await expectFormClosed();
  expect(storeColumnsOf('Coffee')).toEqual(NO_STORE_COLUMNS);
  await openDetails('Coffee');
  expect(detailStore()).toBeNull();
  expect(detailLines()).not.toContain('Store');
});

test('[LEDGER-259.1] keeps no name, address or location of a group expense whose store was removed', async () => {
  await startWithGroups(BRISBANE);
  await addDinnerAt(STARBUCKS_101);
  await openEditExpense(await idOf('Dinner'));

  await removeStore();
  await press('Save');
  await expectFormClosed();

  expect(storeColumnsOf('Dinner')).toEqual(NO_STORE_COLUMNS);
});

// The title and the category

test('[LEDGER-260.1] leaves the title empty and the category as it was when a store is chosen', async () => {
  await startExpenses();
  await openNewExpense();

  await chooseStore(STARBUCKS_101);

  expect(titleField()).toHaveDisplayValue('');
  expect(formCategory()).toBe('Food & Dining');
});

test("[LEDGER-260.1] does not follow a store's name that names a merchant", async () => {
  await startExpenses();
  await openNewExpense();
  await fireEvent.changeText(titleField(), 'Lunch');

  await chooseStore('Netflix');

  expect(titleField()).toHaveDisplayValue('Lunch');
  expect(formCategory()).toBe('Food & Dining');
  expect(categoryAnnouncements()).toEqual([]);
  await removeStore();
  expect(titleField()).toHaveDisplayValue('Lunch');
  expect(formCategory()).toBe('Food & Dining');
});

test('[LEDGER-260.1] still has the category follow the title typed after a store was chosen', async () => {
  await startExpenses();
  await openNewExpense();
  await chooseStore('Night market stall');

  await fireEvent.changeText(titleField(), 'Netflix');

  expect(formCategory()).toBe('Entertainment');
});

// The store is a field of the form

test('[LEDGER-261.1] enables Save, asks before discarding, and keeps the expense without a store on Discard, when only the store changed', async () => {
  await startExpenses();
  await addExpense({ title: 'Coffee' });
  await openEditExpense(await idOf('Coffee'));
  expect(formButton('Save').disabled).toBe(true);

  await chooseStore(STARBUCKS_XINYI);

  expect(formButton('Save').disabled).toBe(false);
  await press('Cancel');
  expect(alerts.shown().at(-1)).toEqual(DISCARD_CHANGES);
  await alerts.choose('Discard');
  await expectFormClosed();
  expect(storeColumnsOf('Coffee')).toEqual(NO_STORE_COLUMNS);
  await openDetails('Coffee');
  expect(detailStore()).toBeNull();
});

test('[LEDGER-261.1] keeps Save disabled when the store is removed and the same one chosen again', async () => {
  await startExpenses();
  await addExpenseAt(STARBUCKS_XINYI, { title: 'Coffee' });
  await openEditExpense(await idOf('Coffee'));

  await removeStore();
  expect(formButton('Save').disabled).toBe(false);
  await chooseInStoreMenu('Starbucks');

  expect(formButton('Save').disabled).toBe(true);
  await press('Cancel');
  await expectFormClosed();
  expect(alerts.shown()).toEqual([]);
});

test('[LEDGER-261.1] enables Save when the store chosen differs only in its location', async () => {
  const moved = { ...STARBUCKS_XINYI, latitude: 25.0329, longitude: 121.5687 };
  await startExpenses();
  await addExpenseAt(STARBUCKS_XINYI, { title: 'Coffee' });
  await addExpenseAt(moved, { title: 'Latte' });
  await openEditExpense(await idOf('Coffee'));

  // The first Starbucks is Latte's, the one used last.
  await chooseStoreOption(0);

  expect(formButton('Save').disabled).toBe(false);
  await press('Save');
  await expectFormClosed();
  expect(storeColumnsOf('Coffee')).toEqual({
    storeName: 'Starbucks',
    storeAddress: STARBUCKS_XINYI.address,
    storeLatitude: 25.0329,
    storeLongitude: 121.5687,
  });
});

test('[LEDGER-261.1] disables the Store row while the expense is saved', async () => {
  await startExpenses();
  await openNewExpense();
  await fillForm({ title: 'Coffee', amount: '5.00' });
  await chooseStore(STARBUCKS_XINYI);
  const writes = holdWrites();

  await formButton('Add').press();

  expect(isStoreRowDisabled()).toBe(true);
  await writes.release();
  await expectFormClosed();
});

// Saving the store

test('[LEDGER-262.2] keeps the store an expense was added with after a restart, and opens Edit Expense with it', async () => {
  const app = await startExpenses();
  await addExpenseAt(STARBUCKS_101, { title: 'Coffee', amount: '5.00' });

  await restart(app);
  await openEditExpense(await idOf('Coffee'));

  expect(storeRowValue()).toBe('Starbucks Taipei 101');
  expect(formText(TAIPEI_101_ADDRESS)).not.toBeNull();
});

test('[LEDGER-262.2] saves the store of a group expense', async () => {
  await startWithGroups(BRISBANE);
  await addDinnerAt('Night market stall');

  await openEditExpense(await idOf('Dinner'));

  await expectForm('Edit Expense');
  expect(storeRowValue()).toBe('Night market stall');
});

test('[LEDGER-262.2] keeps the store, with its address and location, when only another field is changed', async () => {
  await startExpenses();
  await addExpenseAt(STARBUCKS_101, { title: 'Coffee', amount: '5.00' });

  await editExpense(await idOf('Coffee'), { amount: '6.00' });

  expect(storeColumnsOf('Coffee')).toEqual({
    storeName: 'Starbucks Taipei 101',
    storeAddress: TAIPEI_101_ADDRESS,
    storeLatitude: 25.033964,
    storeLongitude: 121.564468,
  });
});

// The details

test('[LEDGER-263.2] shows the store in a card under the category tag on the details, in a row read as the link Open <name> in Maps', async () => {
  await startExpenses();
  await addExpenseAt(STARBUCKS_101, {
    title: 'Coffee',
    amount: '5.00',
    note: 'Oat milk',
  });

  await openDetails('Coffee');

  const expected = [
    'Coffee',
    '$5.00',
    'Oct 30, 2026',
    'Food & Dining',
    'Store',
    'Starbucks Taipei 101',
    TAIPEI_101_ADDRESS,
    'NOTE',
    'Oat milk',
  ];
  expect(shownInOrder(detailLines(), expected)).toEqual(expected);
  expect(detailStoreAsRead()).toEqual({
    name: 'Open Starbucks Taipei 101 in Maps',
    role: 'link',
  });
  // The whole row is the link, without the address; the name has no › of its own.
  expect(detailStoreTexts()).toEqual(['Store', 'Starbucks Taipei 101']);
  expect(within(detailStore()!).queryByText(TAIPEI_101_ADDRESS)).toBeNull();
});

test('[LEDGER-263.2] draws the store name in the secondary text color, with chevron.right after it in that color', async () => {
  // Before the app starts: a hook's render becomes what `screen` queries.
  const colors = (await renderHook(() => useThemeColors())).result.current;
  await startExpenses();
  await addExpenseAt(STARBUCKS_101, { title: 'Coffee' });

  await openDetails('Coffee');

  expect(detailStoreIcons()).toEqual([
    { name: 'chevron.right', color: colors.textMuted },
  ]);
  expect(colorOnDetails('Starbucks Taipei 101')).toEqual(colors.textMuted);
  expect(detailStoreIconFollows('Starbucks Taipei 101')).toBe(true);
  expect(colorOnDetails('Store')).toEqual(colors.text);
  expect(colorOnDetails(TAIPEI_101_ADDRESS)).toEqual(colors.textMuted);
});

test('[LEDGER-263.2] [LEDGER-269.3] shows the card of a store with a location from a press on Store, at the left of the row', async () => {
  await startExpenses();
  await addExpenseAt(STARBUCKS_101, { title: 'Coffee' });
  await openDetails('Coffee');
  const searched = mapSearches().length;

  await tapDetailText('Store');

  expect(mapSearches().slice(searched)).toEqual([
    {
      text: 'Starbucks Taipei 101',
      center: { latitude: 25.033964, longitude: 121.564468 },
      meters: 500,
    },
  ]);
  expect(placeCards()).toEqual([
    expect.objectContaining({ name: 'Starbucks Taipei 101' }),
  ]);
  expect(openedUrls()).toEqual([]);
});

test('[LEDGER-263.2] [LEDGER-264.5] opens Maps for a store with no location from a press on Store, at the left of the row', async () => {
  await startExpenses();
  await addExpenseAt("Ben & Jerry's", { title: 'Ice cream' });
  await openDetails('Ice cream');

  await tapDetailText('Store');

  expect(openedUrls()).toEqual([`${MAPS}?q=Ben%20%26%20Jerry's`]);
});

test('[LEDGER-263.2] shows only the name of a store that has only a name', async () => {
  await startExpenses();
  await addExpenseAt('Night market stall', { title: 'Snack' });

  await openDetails('Snack');

  const expected = ['Snack', 'Food & Dining', 'Store', 'Night market stall'];
  expect(shownInOrder(detailLines(), expected)).toEqual(expected);
  expect(detailStoreAsRead().name).toBe('Open Night market stall in Maps');
  expect(detailStoreTexts()).toEqual(['Store', 'Night market stall']);
  expect(detailStoreIcons().map(({ name }) => name)).toEqual(['chevron.right']);
});

test('[LEDGER-263.2] shows the store of a group expense between the category tag and YOUR POSITION', async () => {
  await startWithGroups(BRISBANE);
  await addDinnerAt('Night market stall');

  await openDetails('Dinner');

  const expected = [
    'Dinner',
    'Food & Dining',
    'Store',
    'Night market stall',
    'YOUR POSITION',
  ];
  expect(shownInOrder(detailLines(), expected)).toEqual(expected);
  expect(detailStoreTexts()).toEqual(['Store', 'Night market stall']);
});

test('[LEDGER-263.2] [LEDGER-264.5] shows the store on the read-only details on Trash, and its link opens Maps where Maps has no card of it', async () => {
  await startExpenses();
  await addExpenseAt(STARBUCKS_101, { title: 'Coffee' });
  mapFinds(STARBUCKS_101.name, []);
  await deleteByAction('Coffee');

  await openTrash();
  await openTrashed('Coffee');

  const trashed = expenseScreen('Settings');
  expect(detailStoreAsRead(trashed).name).toBe(
    'Open Starbucks Taipei 101 in Maps',
  );
  expect(detailStoreTexts(trashed)).toEqual(['Store', 'Starbucks Taipei 101']);
  expect(await pressDetailStore(trashed)).toBe(
    `${MAPS}?q=Starbucks%20Taipei%20101&ll=25.033964,121.564468`,
  );
});

test("[LEDGER-263.2] [LEDGER-264.5] shows the store on the read-only details on a group's Deleted Expenses, and its link opens Maps where Maps has no card of it", async () => {
  await startWithGroups(BRISBANE);
  await addDinnerAt(STARBUCKS_101);
  mapFinds(STARBUCKS_101.name, []);
  await deleteByAction('Dinner');
  await showDeletedExpenses('Brisbane');

  await openDeletedExpense('Dinner');

  const deleted = expenseScreen('Groups');
  expect(detailStoreAsRead(deleted).name).toBe(
    'Open Starbucks Taipei 101 in Maps',
  );
  expect(await pressDetailStore(deleted)).toBe(
    `${MAPS}?q=Starbucks%20Taipei%20101&ll=25.033964,121.564468`,
  );
});

test('[LEDGER-263.2] shows no store on the details of an expense without one', async () => {
  await startExpenses();
  await addExpense({ title: 'Coffee' });

  await openDetails('Coffee');

  expect(detailStore()).toBeNull();
  expect(detailLines()).not.toContain('Store');
});

// Opening Maps

test('[LEDGER-264.5] opens Maps at the location of a store that has one when Maps finds no such place near it', async () => {
  await startExpenses();
  await addExpenseAt(STARBUCKS_101, { title: 'Coffee' });
  mapFinds(STARBUCKS_101.name, []);
  await openDetails('Coffee');

  const url = await pressDetailStore();

  expect(url).toBe(
    `${MAPS}?q=Starbucks%20Taipei%20101&ll=25.033964,121.564468`,
  );
  expect(openedUrls()).toEqual([url]);
});

test('[LEDGER-264.5] searches Maps for the name, encoded for a URL, of a store with no location, without searching the map', async () => {
  await startExpenses();
  await addExpenseAt("Ben & Jerry's", { title: 'Ice cream' });
  await openDetails('Ice cream');
  const searched = mapSearches().length;

  expect(await pressDetailStore()).toBe(`${MAPS}?q=Ben%20%26%20Jerry's`);
  expect(mapSearches()).toHaveLength(searched);
  expect(openedUrls()).toHaveLength(1);
});
