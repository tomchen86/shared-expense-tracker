import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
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
import { announcements, deleteByAction } from './ledger-trash-app';
import { allowWrites, holdWrites } from './shell-appearance-app';
import {
  DIN_TAI_FUNG,
  NO_NETWORK,
  SEARCH_FIELD,
  STARBUCKS_101,
  STARBUCKS_A11,
  STARBUCKS_NANJING,
  STARBUCKS_XINYI,
  TAIPEI_101_ADDRESS,
  addExpenseAt,
  answerSearch,
  cancelStoreSheet,
  chooseStore,
  colorInStoreRow,
  detailStore,
  detailStoreAsRead,
  expectStoreSheetClosed,
  isOperable,
  isStoreBarOpen,
  mapFinds,
  mapSearches,
  openStoreSheet,
  openedUrls,
  placeName,
  pressDetailStore,
  pressReturn,
  pressStoreChoice,
  removeStore,
  removeStoreButton,
  resetMap,
  storeChoices,
  storeRow,
  storeRowName,
  storeRowTexts,
  storeSearchField,
  storeSheet,
  typeInSearch,
  wait,
  watchOpenedUrls,
} from './ledger-store-app';
import { useThemeColors } from '../../src/ui/theme';
import type { Database } from '../../src/storage';
import type { MapCenter } from '../../src/ledger/map-search';

// Runs on iOS. Each test starts the app on a phone database file of its own, in
// Taipei on 2026-10-30, in a region whose currency is USD, as the expense form tests
// do. The map finds nothing unless a test says what it finds (ledger-store-app).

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
let alerts: ReturnType<typeof watchAlerts>;

beforeEach(() => {
  jest.clearAllMocks();
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'stores-'));
  const file = path.join(directory, 'app.db');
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

async function idOf(title: string) {
  const found = (await storedExpenses()).find(
    (expense) => expense.title === title,
  );
  if (found === undefined) throw new Error(`No expense titled ${title}`);
  return found.id;
}

/** Opens New Expense and the Store sheet over it. */
async function openStoreOnNewExpense() {
  await openNewExpense();
  await openStoreSheet();
}

/** The smallest view around both `one` and `other`. */
function around(one: ReturnType<typeof formScreen>, other: typeof one) {
  const outer = new Set<typeof one>();
  for (let node: typeof one | null = one; node; node = node.parent)
    outer.add(node);
  for (let node: typeof one | null = other; node; node = node.parent)
    if (outer.has(node)) return node;
  throw new Error('The two views are not in one tree');
}

const categoryAnnouncements = () =>
  announcements().filter((message) => message.startsWith('Category set to'));

const MAPS = 'https://maps.apple.com/';

// The Store row

test('[LEDGER-252.1] puts a gray Store row under the amount, in its section, with no Remove Store on New Expense', async () => {
  const { textMuted } = (await renderHook(() => useThemeColors())).result
    .current;
  await startExpenses();

  await openNewExpense();

  const row = storeRow();
  expect(row).not.toBeNull();
  expect(storeRowName()).toBe('Store');
  expect(storeRowTexts()).toEqual(['Store']);
  expect(colorInStoreRow('Store')).toBe(textMuted);
  expect(row!.props.accessibilityRole ?? row!.props.role).toBe('button');
  expect(inTreeOrder(amountField(), row!, categoryButton())).toBe(true);
  expect(
    within(around(amountField(), row!)).queryByLabelText(/^Category, /),
  ).toBeNull();
  expect(removeStoreButton()).toBeNull();
});

test('[LEDGER-252.1] shows the name, the gray address under it and Remove Store once a store with an address is chosen', async () => {
  const { textMuted } = (await renderHook(() => useThemeColors())).result
    .current;
  await startExpenses();
  await openNewExpense();

  await chooseStore(STARBUCKS_XINYI);

  expect(storeRowTexts()).toEqual(['Starbucks', STARBUCKS_XINYI.address]);
  expect(colorInStoreRow(STARBUCKS_XINYI.address!)).toBe(textMuted);
  expect(storeRowName()).toBe(`Store, Starbucks, ${STARBUCKS_XINYI.address}`);
  expect(removeStoreButton()).not.toBeNull();
});

test('[LEDGER-252.1] shows the name alone for a store that has only a name', async () => {
  await startExpenses();
  await openNewExpense();

  await chooseStore('Night market stall');

  expect(storeRowTexts()).toEqual(['Night market stall']);
  expect(storeRowName()).toBe('Store, Night market stall');
  expect(removeStoreButton()).not.toBeNull();
});

// The Store sheet

test('[LEDGER-253.1] opens a sheet titled Store over the form, with Cancel and the search field focused', async () => {
  await startExpenses();
  await openNewExpense();

  await openStoreSheet();

  expect(isStoreBarOpen()).toBe(true);
  expect(formTitle()).toBe('New Expense');
  expect(storeSheet()).not.toBe(formScreen());
  const field = storeSearchField()!;
  expect(field.props.placeholder).toBe(SEARCH_FIELD);
  expect(field.props.autoFocus).toBe(true);
  expect(storeChoices()).toEqual([]);
});

test('[LEDGER-253.1] lists the stores used recently, most recently changed first, each once', async () => {
  await startExpenses();
  await addExpenseAt(DIN_TAI_FUNG, { title: 'Lunch' });
  await addExpenseAt(STARBUCKS_XINYI, { title: 'Coffee' });
  await addExpenseAt('Night market stall', { title: 'Snack' });
  await addExpenseAt(DIN_TAI_FUNG, { title: 'Dinner' });

  await openStoreOnNewExpense();

  expect(storeChoices()).toEqual([
    placeName(DIN_TAI_FUNG),
    'Night market stall',
    placeName(STARBUCKS_XINYI),
  ]);
});

test('[LEDGER-253.1] lists two stores with one name and different addresses as two', async () => {
  await startExpenses();
  await addExpenseAt(STARBUCKS_XINYI, { title: 'Coffee' });
  await addExpenseAt(STARBUCKS_NANJING, { title: 'Latte' });

  await openStoreOnNewExpense();

  expect(storeChoices()).toEqual([
    placeName(STARBUCKS_NANJING),
    placeName(STARBUCKS_XINYI),
  ]);
});

test('[LEDGER-253.1] counts a change to an expense as a use of its store', async () => {
  await startExpenses();
  await addExpenseAt(STARBUCKS_XINYI, { title: 'Coffee' });
  await addExpenseAt(DIN_TAI_FUNG, { title: 'Lunch' });
  await wait(60_000);

  await editExpense(await idOf('Coffee'), { title: 'Morning coffee' });
  await openStoreOnNewExpense();

  expect(storeChoices()).toEqual([
    placeName(STARBUCKS_XINYI),
    placeName(DIN_TAI_FUNG),
  ]);
});

test('[LEDGER-253.1] leaves out the store of an expense in the trash', async () => {
  await startExpenses();
  await addExpenseAt(STARBUCKS_XINYI, { title: 'Coffee' });
  await addExpenseAt(DIN_TAI_FUNG, { title: 'Lunch' });

  await deleteByAction('Coffee');
  await openStoreOnNewExpense();

  expect(storeChoices()).toEqual([placeName(DIN_TAI_FUNG)]);
});

test('[LEDGER-253.1] lists at most 12 stores', async () => {
  await startExpenses();
  for (let shop = 1; shop <= 13; shop += 1)
    await addExpenseAt(`Shop ${shop}`, { title: `Spend ${shop}` });

  await openStoreOnNewExpense();

  expect(storeChoices()).toEqual(
    Array.from({ length: 12 }, (_, index) => `Shop ${13 - index}`),
  );
});

test('[LEDGER-253.1] chooses a store used recently with its address and its location', async () => {
  await startExpenses();
  await addExpenseAt(DIN_TAI_FUNG, { title: 'Lunch' });
  await openNewExpense();
  await fillForm({ title: 'Dinner', amount: '30.00' });
  await openStoreSheet();

  await pressStoreChoice(placeName(DIN_TAI_FUNG));

  expect(storeRowName()).toBe(`Store, ${placeName(DIN_TAI_FUNG)}`);
  await press('Add');
  await expectFormClosed();
  await openDetails('Dinner');
  expect(await pressDetailStore()).toBe(
    `${MAPS}?q=Din%20Tai%20Fung&ll=25.033493,121.529961`,
  );
});

test('[LEDGER-253.1] leaves the store as it was when the Store sheet is cancelled', async () => {
  await startExpenses();
  await openNewExpense();
  await chooseStore(STARBUCKS_XINYI);
  await openStoreSheet();

  await cancelStoreSheet();

  expect(formTitle()).toBe('New Expense');
  expect(storeRowName()).toBe(`Store, ${placeName(STARBUCKS_XINYI)}`);
});

// Typing in the Store sheet

test('[LEDGER-254.1] lists Use “<text>”, the stores used recently that the text names, then what the map found', async () => {
  await startExpenses();
  await addExpenseAt(STARBUCKS_XINYI, { title: 'Coffee' });
  await addExpenseAt(DIN_TAI_FUNG, { title: 'Lunch' });
  mapFinds('star', [STARBUCKS_101, STARBUCKS_A11]);
  await openStoreOnNewExpense();

  await typeInSearch(' star ');

  expect(storeChoices()).toEqual([
    'Use “star”',
    placeName(STARBUCKS_XINYI),
    placeName(STARBUCKS_101),
    placeName(STARBUCKS_A11),
  ]);
});

test('[LEDGER-254.1] chooses the text typed as a store with a name and no address or location', async () => {
  await startExpenses();
  await openNewExpense();
  await fillForm({ title: 'Snack', amount: '2.00' });
  await openStoreSheet();
  await typeInSearch('Night market stall');

  await pressStoreChoice('Use “Night market stall”');

  expect(storeRowTexts()).toEqual(['Night market stall']);
  await press('Add');
  await expectFormClosed();
  await openDetails('Snack');
  expect(detailStoreAsRead().name).toBe('Store, Night market stall');
  expect(await pressDetailStore()).toBe(`${MAPS}?q=Night%20market%20stall`);
});

test('[LEDGER-254.1] chooses the text typed when return is pressed on the keyboard', async () => {
  await startExpenses();
  await openStoreOnNewExpense();
  await typeInSearch('Night market stall');

  await pressReturn();

  await expectStoreSheetClosed();
  expect(storeRowName()).toBe('Store, Night market stall');
});

test('[LEDGER-254.1] chooses a place the map found with its name, address and location', async () => {
  await startExpenses();
  await openNewExpense();
  await fillForm({ title: 'Coffee', amount: '5.00' });
  mapFinds('starbucks', [STARBUCKS_101]);
  await openStoreSheet();
  await typeInSearch('starbucks');

  await pressStoreChoice(placeName(STARBUCKS_101));

  expect(storeRowTexts()).toEqual(['Starbucks Taipei 101', TAIPEI_101_ADDRESS]);
  await press('Add');
  await expectFormClosed();
  await openDetails('Coffee');
  expect(await pressDetailStore()).toBe(
    `${MAPS}?q=Starbucks%20Taipei%20101&ll=25.033964,121.564468`,
  );
});

test('[LEDGER-254.1] lists at most 3 of the stores used recently that the text names', async () => {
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
    'Use “star”',
    'Five Stars',
    'Starlight Cafe',
    'Star Bakery',
  ]);
});

test('[LEDGER-254.1] lists the first 6 places the map found', async () => {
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
    'Use “pizza”',
    ...places.slice(0, 6).map(placeName),
  ]);
});

test('[LEDGER-254.1] goes back to the stores used recently when the text is cleared', async () => {
  await startExpenses();
  await addExpenseAt(STARBUCKS_XINYI, { title: 'Coffee' });
  mapFinds('star', [STARBUCKS_101]);
  await openStoreOnNewExpense();
  await typeInSearch('star');

  await typeInSearch('');

  expect(storeChoices()).toEqual([placeName(STARBUCKS_XINYI)]);
  await typeInSearch('   ');
  expect(storeChoices()).toEqual([placeName(STARBUCKS_XINYI)]);
});

// When the map is searched

test('[LEDGER-255.1] searches the map once, with the text typed last, when typing pauses for 0.3 seconds', async () => {
  await startExpenses();
  await openStoreOnNewExpense();

  await typeInSearch('S', 100);
  await typeInSearch('St', 100);
  await typeInSearch('Sta', 100);
  await typeInSearch('Star', 0);
  await wait(299);
  expect(mapSearches()).toEqual([]);
  await wait(1);

  expect(mapSearches()).toEqual([{ text: 'Star', center: undefined }]);
});

test('[LEDGER-255.1] does not search the map for one letter', async () => {
  await startExpenses();
  await openStoreOnNewExpense();

  await typeInSearch('S', 1000);

  expect(mapSearches()).toEqual([]);
  expect(storeChoices()).toEqual(['Use “S”']);
});

test('[LEDGER-255.1] centers the search on the first store used recently that has a location', async () => {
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

test('[LEDGER-255.1] gives no center when no store used recently has a location', async () => {
  await startExpenses();
  await openStoreOnNewExpense();

  await typeInSearch('coffee');

  expect(mapSearches()).toEqual([{ text: 'coffee', center: undefined }]);
});

test('[LEDGER-255.1] keeps the last results until the next search answers, and lists those of the search sent last', async () => {
  await startExpenses();
  mapFinds('Sta', [STARBUCKS_A11]);
  mapFinds('Star', 'held');
  mapFinds('Starbucks', 'held');
  await openStoreOnNewExpense();
  await typeInSearch('Sta');

  await typeInSearch('Star');
  expect(storeChoices()).toEqual(['Use “Star”', placeName(STARBUCKS_A11)]);
  await typeInSearch('Starbucks');
  await answerSearch(2, [STARBUCKS_101]);
  expect(storeChoices()).toEqual(['Use “Starbucks”', placeName(STARBUCKS_101)]);
  await answerSearch(1, [STARBUCKS_XINYI]);

  expect(storeChoices()).toEqual(['Use “Starbucks”', placeName(STARBUCKS_101)]);
});

test('[LEDGER-255.1] lists no place from the map once the text is shorter than 2 letters', async () => {
  await startExpenses();
  mapFinds('Star', [STARBUCKS_101]);
  await openStoreOnNewExpense();
  await typeInSearch('Star');

  await typeInSearch('S');

  expect(storeChoices()).toEqual(['Use “S”']);
});

// When the map cannot be searched

test('[LEDGER-256.1] lists the text and the stores used recently, with no alert, when the search fails', async () => {
  await startExpenses();
  await addExpenseAt(STARBUCKS_XINYI, { title: 'Coffee' });
  mapFinds('star', NO_NETWORK);
  await openStoreOnNewExpense();

  await typeInSearch('star');

  expect(storeChoices()).toEqual(['Use “star”', placeName(STARBUCKS_XINYI)]);
  expect(alerts.shown()).toEqual([]);
  await pressStoreChoice(placeName(STARBUCKS_XINYI));
  expect(storeRowName()).toBe(`Store, ${placeName(STARBUCKS_XINYI)}`);
});

test('[LEDGER-256.1] chooses the text typed after the search failed', async () => {
  await startExpenses();
  mapFinds('star', NO_NETWORK);
  await openStoreOnNewExpense();
  await typeInSearch('star');

  await pressStoreChoice('Use “star”');

  expect(storeRowName()).toBe('Store, star');
  expect(alerts.shown()).toEqual([]);
});

// No location permission

test('[LEDGER-257.1] declares no use of the location and depends on no location library', () => {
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

test('[LEDGER-258.1] takes the store off the form with Remove Store, and the expense has none once saved', async () => {
  await startExpenses();
  await addExpenseAt(STARBUCKS_XINYI, { title: 'Coffee' });
  await openEditExpense(await idOf('Coffee'));

  await removeStore();

  expect(storeRowTexts()).toEqual(['Store']);
  expect(storeRowName()).toBe('Store');
  expect(removeStoreButton()).toBeNull();
  await press('Save');
  await expectFormClosed();
  await openDetails('Coffee');
  expect(detailStore()).toBeNull();
  expect(detailLines()).not.toContain('Starbucks');
});

// The title and the category

test('[LEDGER-259.1] leaves the title empty and the category as it was when a store is chosen', async () => {
  await startExpenses();
  await openNewExpense();

  await chooseStore(STARBUCKS_101);

  expect(titleField()).toHaveDisplayValue('');
  expect(formCategory()).toBe('Food & Dining');
});

test("[LEDGER-259.1] does not follow a store's name that names a merchant", async () => {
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

// The store is a field of the form

test('[LEDGER-260.1] enables Save, and asks before discarding, when only the store changed', async () => {
  await startExpenses();
  await addExpense({ title: 'Coffee' });
  await openEditExpense(await idOf('Coffee'));
  expect(formButton('Save').disabled).toBe(true);

  await chooseStore(STARBUCKS_XINYI);

  expect(formButton('Save').disabled).toBe(false);
  await press('Cancel');
  expect(alerts.shown().at(-1)).toEqual(DISCARD_CHANGES);
});

test('[LEDGER-260.1] keeps Save disabled when the store is removed and the same one chosen again', async () => {
  await startExpenses();
  await addExpenseAt(STARBUCKS_XINYI, { title: 'Coffee' });
  await openEditExpense(await idOf('Coffee'));

  await removeStore();
  expect(formButton('Save').disabled).toBe(false);
  await openStoreSheet();
  await pressStoreChoice(placeName(STARBUCKS_XINYI));

  expect(formButton('Save').disabled).toBe(true);
  await press('Cancel');
  await expectFormClosed();
  expect(alerts.shown()).toEqual([]);
});

test('[LEDGER-260.1] enables Save when another branch with the same name is chosen', async () => {
  await startExpenses();
  await addExpenseAt(STARBUCKS_XINYI, { title: 'Coffee' });
  await addExpenseAt(STARBUCKS_NANJING, { title: 'Latte' });
  await openEditExpense(await idOf('Coffee'));
  await openStoreSheet();

  await pressStoreChoice(placeName(STARBUCKS_NANJING));

  expect(formButton('Save').disabled).toBe(false);
});

test('[LEDGER-260.1] locks the Store row and Remove Store while the expense is saved', async () => {
  await startExpenses();
  await openNewExpense();
  await fillForm({ title: 'Coffee', amount: '5.00' });
  await chooseStore(STARBUCKS_XINYI);
  const writes = holdWrites();

  await formButton('Add').press();

  expect(isOperable(storeRow()!)).toBe(false);
  expect(isOperable(removeStoreButton()!)).toBe(false);
  await writes.release();
  await expectFormClosed();
});

// Saving the store

test('[LEDGER-261.1] keeps the store an expense was added with after a restart, and opens Edit Expense with it', async () => {
  const app = await startExpenses();
  await addExpenseAt(STARBUCKS_101, { title: 'Coffee', amount: '5.00' });

  await restart(app);
  await openEditExpense(await idOf('Coffee'));

  expect(storeRowTexts()).toEqual(['Starbucks Taipei 101', TAIPEI_101_ADDRESS]);
  expect(storeRowName()).toBe(`Store, ${placeName(STARBUCKS_101)}`);
});

test('[LEDGER-261.1] saves the store of a group expense', async () => {
  await startWithGroups(BRISBANE);
  await openNewExpense();
  await fillGroupExpense({
    group: 'Brisbane',
    payer: YOU,
    sharers: [YOU, 'Casey'],
  });
  await chooseStore('Night market stall');
  await press('Add');
  await expectFormClosed();

  await openEditExpense(await idOf('Dinner'));

  await expectForm('Edit Expense');
  expect(storeRowName()).toBe('Store, Night market stall');
});

test('[LEDGER-261.1] keeps the store, with its address and location, when only another field is changed', async () => {
  await startExpenses();
  await addExpenseAt(STARBUCKS_101, { title: 'Coffee', amount: '5.00' });

  await editExpense(await idOf('Coffee'), { amount: '6.00' });
  await openDetails('Coffee');

  expect(detailStoreAsRead().name).toBe(`Store, ${placeName(STARBUCKS_101)}`);
  expect(await pressDetailStore()).toBe(
    `${MAPS}?q=Starbucks%20Taipei%20101&ll=25.033964,121.564468`,
  );
});

// The details

test('[LEDGER-262.1] shows the store under the category tag on the details, read as a link that opens Maps', async () => {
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
    'Starbucks Taipei 101',
    TAIPEI_101_ADDRESS,
    'NOTE',
    'Oat milk',
  ];
  expect(shownInOrder(detailLines(), expected)).toEqual(expected);
  expect(detailStoreAsRead()).toEqual({
    name: `Store, ${placeName(STARBUCKS_101)}`,
    role: 'link',
    hint: 'Opens in Maps',
  });
});

test('[LEDGER-262.1] shows only the name of a store that has only a name', async () => {
  await startExpenses();
  await addExpenseAt('Night market stall', { title: 'Snack' });

  await openDetails('Snack');

  const expected = ['Snack', 'Food & Dining', 'Night market stall'];
  expect(shownInOrder(detailLines(), expected)).toEqual(expected);
  expect(detailStoreAsRead().name).toBe('Store, Night market stall');
});

test('[LEDGER-262.1] shows the store of a group expense between the category tag and YOUR POSITION', async () => {
  await startWithGroups(BRISBANE);
  await openNewExpense();
  await fillGroupExpense({
    group: 'Brisbane',
    payer: YOU,
    sharers: [YOU, 'Casey'],
  });
  await chooseStore('Night market stall');
  await press('Add');
  await expectFormClosed();

  await openDetails('Dinner');

  const expected = [
    'Dinner',
    'Food & Dining',
    'Night market stall',
    'YOUR POSITION',
  ];
  expect(shownInOrder(detailLines(), expected)).toEqual(expected);
});

test('[LEDGER-262.1] shows no store on the details of an expense without one', async () => {
  await startExpenses();
  await addExpense({ title: 'Coffee' });

  await openDetails('Coffee');

  expect(detailStore()).toBeNull();
});

// Opening Maps

test('[LEDGER-263.1] opens Maps at the location of a store that has one', async () => {
  await startExpenses();
  await addExpenseAt(STARBUCKS_101, { title: 'Coffee' });
  await openDetails('Coffee');

  const url = await pressDetailStore();

  expect(url).toBe(
    `${MAPS}?q=Starbucks%20Taipei%20101&ll=25.033964,121.564468`,
  );
  expect(openedUrls()).toEqual([url]);
});

test('[LEDGER-263.1] searches Maps for the name, encoded for a URL, of a store with no location', async () => {
  await startExpenses();
  await addExpenseAt("Ben & Jerry's", { title: 'Ice cream' });
  await openDetails('Ice cream');

  expect(await pressDetailStore()).toBe(`${MAPS}?q=Ben%20%26%20Jerry's`);
});
