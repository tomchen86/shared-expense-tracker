import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { ActionSheetIOS, StyleSheet } from 'react-native';
import { screen, waitFor, within } from '@testing-library/react-native';
import type { Database } from '../../src/storage';
import {
  SAVE_FAILED,
  addExpense,
  expectFormClosed,
  fillForm,
  formButton,
  formScreen,
  formCategory,
  openEditExpense,
  openNewExpense,
  phoneDatabase,
  press,
  resetPhone,
  restart,
  setAppLanguage,
  setRegionCurrency,
  storedExpenses,
  watchAlerts,
} from './ledger-expense-app';
import {
  cardTitles,
  detailLines,
  detailScreen,
  expensesRoot,
  goBackFromDetails,
  linesIn,
  openDetails,
  pressEdit,
} from './ledger-expense-list-app';
import {
  addItem,
  addItems,
  addNewCategoryFromForm,
  chooseGroup,
  chooseWay,
  discountText,
  fillDiscount,
  fillItem,
  fillPercentages,
  itemCount,
  itemNameField,
  itemSentenceTexts,
  itemTexts,
  itemsFor,
  leftOver,
  removeItem,
  rowValue,
  setSplit,
  startWithGroups,
} from './ledger-group-expense-app';
import { localData } from './groups-app';
import { pressAlertButton } from './group-details-app';
import { chooseSort } from './ledger-list-find-app';
import { leaveAndComeBack } from './ledger-list-period-app';
import {
  MISREAD,
  NAMELESS,
  NOTHING_STORED,
  OVER,
  SOUP,
  SOUP_WITH_VOUCHER,
  TWELVE,
  TWELVE_ITEMS,
  VOUCHER_ITEMS,
  VOUCHER_LINES,
  VOUCHER_RECEIPT,
  addPersonal,
  addTheExpense,
  deli,
  expectNoFocus,
  itemsHeading,
  linesUnderItems,
  openPersonalForm,
  scanPersonal,
  showsItems,
  storedItems,
} from './ledger-personal-items-app';
import { DELI, doScan, openNewExpenseAtRest } from './ledger-scan-app';
import { chooseStore, resetMap } from './ledger-store-app';
import {
  chooseExpenseAction,
  deleteByAction,
  expenseLines,
  openTrash,
  openTrashed,
  pressEmptyTrash,
  pressRestore,
  pressUndo,
} from './ledger-trash-app';
import { letAllGo, resetScanner } from './receipt-scanner-stand-in';
import { headingsDrawn, inLook, iosLook } from './heading-look';
import { allowWrites, failWritesAfter, settle } from './shell-appearance-app';
import { tapTab } from './shell-tabs-app';

// The items of a personal expense after Add (LEDGER-635.2 to LEDGER-638.2): what is stored of
// them, what Edit Expense brings in, what becomes of them when the expense becomes a group's, and
// what the details show. The form itself is in ledger-personal-items.test.tsx, which this file
// runs as; that the event of a shared ledger has nothing of them is in sync-split-events.test.tsx,
// and export and import are in backup-personal-items.test.tsx.

let mockOpen: () => Promise<Database>;

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () => mockOpen(),
}));

jest.mock('../../src/ledger/receipt-scanner', () =>
  jest.requireActual('./receipt-scanner-stand-in'),
);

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

const EVERYONE = ['Taylor (You)', 'Casey', 'Blake'];
const VOUCHER_STORED = {
  items: [
    ['Soup', 650],
    ['Rye Bread', 300],
  ],
  discounts: [200],
};

type HostView = ReturnType<typeof detailScreen>;

let directory: string;
let file: string;
let alerts: ReturnType<typeof watchAlerts>;

beforeEach(() => {
  jest.clearAllMocks();
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'personal-stored-'));
  file = path.join(directory, 'app.db');
  mockOpen = async () => phoneDatabase(file);
  allowWrites();
  resetPhone();
  resetScanner();
  resetMap();
  alerts = watchAlerts();
  jest
    .spyOn(ActionSheetIOS, 'showActionSheetWithOptions')
    .mockImplementation(() => undefined);
});

afterEach(async () => {
  letAllGo();
  await settle();
  jest.restoreAllMocks();
  fs.rmSync(directory, { recursive: true, force: true });
});

/** Every value of every table on the phone, to look for a text in. */
const everything = () => JSON.stringify(localData(file));

/** Opens the details of the expense titled `title`, and gives the lines below Items. */
async function itemsOnDetails(title = 'Harbour Deli') {
  await openDetails(title);
  const lines = linesUnderItems(detailLines());
  await goBackFromDetails();
  return lines;
}

/** Taps Save on the open form. */
async function save() {
  await press('Save');
  await expectFormClosed();
}

/**
 * Taps Add or Save on the open form with a disk that fills up at the first write, then at the
 * second, and so on until the expense is saved, and does `check` after each time it is not.
 */
async function saveOnADiskThatFillsUp(
  button: 'Add' | 'Save',
  check: () => Promise<void>,
) {
  let failed = 0;
  for (; failed < 40; failed += 1) {
    const before = alerts.shown().length;
    failWritesAfter(failed);
    await press(button);
    await settle();
    allowWrites();
    if (alerts.shown().length === before) break;
    expect(alerts.shown().at(-1)).toEqual(SAVE_FAILED);
    await check();
  }
  await expectFormClosed();
  return failed;
}

// LEDGER-635.2 and LEDGER-636.1: stored, and back in Edit Expense

test('[LEDGER-635.2] [LEDGER-636.1] has the items and the discount in Edit Expense after the app starts again, with no field in focus and Save disabled', async () => {
  const app = await openPersonalForm();
  await doScan([VOUCHER_RECEIPT]);
  const id = await addTheExpense();

  await restart(app);
  await openEditExpense(id);

  expect(itemsHeading()).not.toBeNull();
  expect(itemTexts()).toEqual(VOUCHER_ITEMS);
  expect(discountText()).toBe('2.00');
  expect(itemsFor()).toEqual([]);
  expectNoFocus();
  expect(formButton('Save').disabled).toBe(true);
});

test('[LEDGER-635.2] [LEDGER-636.1] stores a name without the spaces around it, an item with only a name or only an amount, and none with neither', async () => {
  await scanPersonal(DELI);
  await fillItem(1, { name: '  Broth  ', amount: '' });
  await fillItem(2, { name: '   ' });
  await addItem();
  await fillItem(3, { amount: '0' });
  await addItem();
  await fillItem(4, { name: 'Pie' });
  const id = await addTheExpense();

  expect(await storedItems(file)).toEqual({
    items: [
      ['Broth', 0],
      [null, 400],
      ['Pie', 0],
    ],
    discounts: [],
  });
  await openEditExpense(id);
  expect(itemTexts()).toEqual([
    ['Broth', ''],
    ['', '4.00'],
    ['Pie', ''],
  ]);
  expect(itemNameField(2)).toHaveProp('placeholder', 'Item 2');
});

test('[SHELL-76.1] [LEDGER-635.2] takes a line feed and NUL out of a name pasted into an item, and stores the name without them', async () => {
  await scanPersonal(DELI);

  await fillItem(1, { name: 'Wi\nne\u0000' });

  expect(itemTexts()[0]).toEqual(['Wine', '6.50']);
  await addTheExpense();
  expect((await storedItems(file)).items).toEqual([
    ['Wine', 650],
    ['Rye Bread', 400],
  ]);
});

test('[LEDGER-635.2] stores no discount when no item is stored', async () => {
  await scanPersonal(SOUP_WITH_VOUCHER);
  await fillItem(1, { name: '', amount: '' });
  expect(discountText()).toBe('2.00');
  const id = await addTheExpense();

  expect(await storedItems(file)).toEqual(NOTHING_STORED);
  expect(await itemsOnDetails()).toBeUndefined();

  await openEditExpense(id);
  expect(showsItems()).toBe(false);
  await press('Cancel');
  await expectFormClosed();
  await openDetails('Harbour Deli');
  expect(detailLines()).not.toContain('Discount');
});

test('[LEDGER-635.2] [LEDGER-638.2] adds an expense with 0 in Discount, with its items and no discount', async () => {
  await scanPersonal(VOUCHER_RECEIPT);
  await fillDiscount('0');

  await addTheExpense();

  expect(await storedItems(file)).toEqual({ ...VOUCHER_STORED, discounts: [] });
  expect(await itemsOnDetails()).toEqual(VOUCHER_LINES.slice(0, 4));
});

test('[LEDGER-635.2] [LEDGER-636.1] [LEDGER-638.2] keeps the items of two receipts apart, each in its own order, when one of them is changed, and gives none to an expense typed by hand', async () => {
  const deliId = await addPersonal(VOUCHER_RECEIPT);
  await openNewExpenseAtRest();
  await doScan([TWELVE_ITEMS]);
  await press('Add');
  await expectFormClosed();
  const grocer = (await storedExpenses()).find(({ id }) => id !== deliId)!;

  await openEditExpense(grocer.id);
  expect(itemTexts()).toEqual(TWELVE);
  expect(discountText()).toBe('');
  await fillItem(1, { name: 'Sea Salt' });
  await save();

  expect(await itemsOnDetails('Elm Grocer')).toEqual(
    [['Sea Salt', '1.00'], ...TWELVE.slice(1)].flatMap(([name, amount]) => [
      name,
      `$${amount}`,
    ]),
  );
  expect(await itemsOnDetails()).toEqual(VOUCHER_LINES);
  await openEditExpense(deliId);
  expect(itemTexts()).toEqual(VOUCHER_ITEMS);
  expect(discountText()).toBe('2.00');
  await press('Cancel');
  await expectFormClosed();
  await addExpense({ title: 'Bus', amount: '3' });
  const bus = (await storedExpenses()).find(({ title }) => title === 'Bus')!;
  await openEditExpense(bus.id);
  expect(showsItems()).toBe(false);
});

test('[LEDGER-635.2] puts the items and the discount of the form in the place of those stored before, and none when there are none', async () => {
  const id = await addPersonal(VOUCHER_RECEIPT);
  await openEditExpense(id);
  await fillItem(2, { name: 'Toast' });
  await removeItem(1);
  await addItem();
  await fillItem(2, { name: 'Pie', amount: '2' });
  await fillDiscount('');
  await save();

  expect(await itemsOnDetails()).toEqual(['Toast', '$3.00', 'Pie', '$2.00']);
  expect(await storedItems(file)).toEqual({
    items: [
      ['Toast', 300],
      ['Pie', 200],
    ],
    discounts: [],
  });

  await openEditExpense(id);
  await removeItem(1);
  await removeItem(1);
  await save();

  expect(await itemsOnDetails()).toBeUndefined();
  expect(await storedItems(file)).toEqual(NOTHING_STORED);
});

test('[LEDGER-635.2] keeps the items and the discount when only the title is changed', async () => {
  const id = await addPersonal(VOUCHER_RECEIPT);
  await openEditExpense(id);

  await fillForm({ title: 'Lunch' });
  await save();

  expect(await itemsOnDetails('Lunch')).toEqual(VOUCHER_LINES);
  expect(await storedItems(file)).toEqual(VOUCHER_STORED);
});

test('[LEDGER-635.2] [LEDGER-120.1] puts an expense of which only an item was changed first in the order Recently Edited', async () => {
  const id = await addPersonal(VOUCHER_RECEIPT);
  jest.setSystemTime(Date.now() + 60_000);
  await addExpense({ title: 'Bus', amount: '3' });
  await chooseSort(expensesRoot(), 'Recently Edited');
  expect(cardTitles()).toEqual(['Bus', 'Harbour Deli']);
  jest.setSystemTime(Date.now() + 60_000);

  await openEditExpense(id);
  await fillItem(1, { name: 'Broth' });
  await save();

  await waitFor(() => expect(cardTitles()).toEqual(['Harbour Deli', 'Bus']));
});

test('[LEDGER-635.2] keeps the expense, its items and its discount as they were when a change cannot be saved, wherever it fails', async () => {
  const id = await addPersonal(VOUCHER_RECEIPT);
  const [stored] = await storedExpenses();
  await openEditExpense(id);
  await fillForm({ title: 'Lunch' });
  await fillItem(1, { name: 'Broth' });
  await removeItem(2);
  await fillDiscount('1');

  const failures = await saveOnADiskThatFillsUp('Save', async () => {
    expect(await storedItems(file)).toEqual(VOUCHER_STORED);
    expect(await storedExpenses()).toEqual([stored]);
  });

  expect(failures).toBeGreaterThan(3);
  expect(await itemsOnDetails('Lunch')).toEqual([
    'Broth',
    '$6.50',
    'Discount',
    '-$1.00',
  ]);
});

test('[LEDGER-635.2] adds no expense, no item and no discount when a scanned receipt cannot be saved, wherever it fails, and then one with all of them', async () => {
  await scanPersonal(VOUCHER_RECEIPT);

  const failures = await saveOnADiskThatFillsUp('Add', async () => {
    expect(await storedExpenses()).toEqual([]);
    expect(await storedItems(file)).toEqual(NOTHING_STORED);
  });

  expect(failures).toBeGreaterThan(3);
  expect(await storedExpenses()).toHaveLength(1);
  expect(await storedItems(file)).toEqual(VOUCHER_STORED);
});

test.each<[string, () => Promise<void>]>([
  [
    'deleted permanently',
    async () => {
      await openTrashed('Harbour Deli');
      await chooseExpenseAction('Settings', 'Delete Permanently');
      await pressAlertButton('Delete');
    },
  ],
  [
    'in the trash when it is emptied',
    async () => {
      await pressEmptyTrash();
      await pressAlertButton('Empty Trash');
    },
  ],
])(
  '[LEDGER-635.2] keeps the items of an expense in the trash, through Undo and Restore too, and nothing of them once it is %s',
  async (_, deleteForGood) => {
    await addPersonal(VOUCHER_RECEIPT);
    await deleteByAction('Harbour Deli');
    await pressUndo('Harbour Deli');
    expect(await itemsOnDetails()).toEqual(VOUCHER_LINES);
    await deleteByAction('Harbour Deli');
    await openTrash();
    await openTrashed('Harbour Deli');
    await pressRestore();
    await tapTab('Expenses');
    expect(await itemsOnDetails()).toEqual(VOUCHER_LINES);
    await deleteByAction('Harbour Deli');
    expect(everything()).toContain('Rye Bread');
    await openTrash();

    await deleteForGood();

    expect(await storedItems(file)).toEqual(NOTHING_STORED);
    expect(everything()).not.toContain('Rye Bread');
  },
);

test('[LEDGER-636.1] [LEDGER-631.1] says nothing in Edit Expense of items that are off or have no name', async () => {
  await scanPersonal(deli('10.50', SOUP, ['400123', '3.00']));
  expect(itemSentenceTexts()).toHaveLength(1);
  const id = await addTheExpense();

  await openEditExpense(id);

  expect(itemTexts()).toEqual([
    ['Soup', '6.50'],
    ['', '3.00'],
  ]);
  expect(itemNameField(2)).toHaveProp('placeholder', 'Item 2');
  expect(itemSentenceTexts()).toEqual([]);
  await fillItem(1, { name: 'Broth' });
  expect(itemSentenceTexts()).toEqual([]);
});

test('[LEDGER-636.1] [LEDGER-62.2] keeps a changed item on Edit Expense when a category is added from there', async () => {
  await openEditExpense(await addPersonal(VOUCHER_RECEIPT));
  await fillItem(1, { name: 'Broth' });

  await addNewCategoryFromForm('Gym');

  expect(formCategory()).toBe('Gym');
  expect(itemTexts()).toEqual([['Broth', '6.50'], VOUCHER_ITEMS[1]]);
});

test('[LEDGER-630.2] [LEDGER-50.6] keeps the stored items and the discount on Edit Expense when a group is selected and Split with others is turned off again', async () => {
  await openEditExpense(await addPersonal(VOUCHER_RECEIPT));
  await chooseGroup('Brisbane');
  expect(rowValue('Split')).toBe('Equally');

  await setSplit(false);

  expect(itemsHeading()).not.toBeNull();
  expect(itemTexts()).toEqual(VOUCHER_ITEMS);
  expect(discountText()).toBe('2.00');
});

test('[LEDGER-636.1] [LEDGER-638.2] has the items of an expense in yen, without decimals, in Edit Expense and on the details', async () => {
  setRegionCurrency('JPY');
  await startWithGroups({ Brisbane: ['Casey', 'Blake'] });
  await openNewExpense();
  await chooseGroup('Brisbane');
  await chooseWay('By item');
  await addItems(EVERYONE, { name: 'Sake', amount: '300' });
  await fillDiscount('100');
  await setSplit(false);
  await fillForm({ amount: '200', title: 'Izakaya' });
  const id = await addTheExpense();

  expect(await itemsOnDetails('Izakaya')).toEqual([
    'Sake',
    '¥300',
    'Discount',
    '-¥100',
  ]);
  await openEditExpense(id);
  expect(itemTexts()).toEqual([['Sake', '300']]);
  expect(discountText()).toBe('100');
});

// LEDGER-637.2: into a group

/** Opens the voucher expense's Edit Expense, turns Split with others on and selects Brisbane. */
async function editIntoBrisbane(id: string) {
  await openEditExpense(id);
  await chooseGroup('Brisbane');
  expect(rowValue('Split')).toBe('Equally');
}

test('[LEDGER-637.2] [LEDGER-57.2] brings the items and the discount under By item, each for everyone, and stores them with the split alone', async () => {
  const id = await addPersonal(VOUCHER_RECEIPT);
  await editIntoBrisbane(id);
  await chooseWay('By item');
  expect(itemTexts()).toEqual(VOUCHER_ITEMS);
  expect(itemsFor()).toEqual(['Everyone', 'Everyone']);
  expect(discountText()).toBe('2.00');
  expect(leftOver()).toBe('Left over $0.75, Shared equally');

  await save();

  expect(await storedItems(file)).toEqual(NOTHING_STORED);
  await openDetails('Harbour Deli');
  const lines = detailLines();
  expect(lines).not.toContain('Items');
  expect(lines.slice(lines.indexOf('How It Was Split'))).toEqual([
    'How It Was Split',
    'Split',
    'By item',
    'Soup',
    'Everyone',
    '$6.50',
    'Rye Bread',
    'Everyone',
    '$3.00',
    'Discount',
    '-$2.00',
    'Left over $0.75',
    'Shared equally',
    'Group',
    'Brisbane',
  ]);
});

test.each<[string, () => Promise<void>]>([
  ['Equally', async () => undefined],
  [
    'By percentage',
    async () => {
      await chooseWay('By percentage');
      await fillPercentages(
        ['Taylor (You)', '50'],
        ['Casey', '30'],
        ['Blake', '20'],
      );
    },
  ],
  ['By amount', () => chooseWay('By amount')],
])(
  '[LEDGER-637.2] [LEDGER-57.2] keeps nothing of the items on the phone once the expense is a group expense split %s',
  async (_, choose) => {
    const id = await addPersonal(VOUCHER_RECEIPT);
    expect(everything()).toContain('Rye Bread');
    await editIntoBrisbane(id);
    await choose();

    await save();

    expect(await storedItems(file)).toEqual(NOTHING_STORED);
    expect(everything()).not.toContain('Rye Bread');
    await openDetails('Harbour Deli');
    const lines = detailLines();
    expect(lines).toContain('How It Was Split');
    for (const line of ['Items', 'Soup', 'Discount'])
      expect(lines).not.toContain(line);
    await goBackFromDetails();
    await openEditExpense(id);
    await chooseWay('By item');
    expect(itemCount()).toBe(0);
    expect(discountText()).toBeUndefined();
  },
);

test('[LEDGER-287.5] keeps nothing of the items on the phone when a scanned receipt is added as a group expense split Equally', async () => {
  await scanPersonal(VOUCHER_RECEIPT);
  await chooseGroup('Brisbane');
  expect(rowValue('Split')).toBe('Equally');

  await addTheExpense();

  expect(await storedItems(file)).toEqual(NOTHING_STORED);
  expect(everything()).not.toContain('Rye Bread');
});

test('[LEDGER-637.2] [LEDGER-302.3] does not let stored items that are over the amount into a group split By item', async () => {
  const id = await addPersonal(OVER);
  await editIntoBrisbane(id);
  expect(formButton('Save').disabled).toBe(false);

  await chooseWay('By item');

  expect(itemSentenceTexts()).toEqual(['The items are $4.00 over.']);
  expect(formButton('Save').disabled).toBe(true);
});

test.each<[string, () => Promise<void>]>([
  ['Equally', async () => undefined],
  ['By item', () => chooseWay('By item')],
])(
  '[LEDGER-637.2] leaves a personal expense with its items when it cannot be saved as a group expense split %s, wherever it fails',
  async (_, choose) => {
    const id = await addPersonal(VOUCHER_RECEIPT);
    const [stored] = await storedExpenses();
    await editIntoBrisbane(id);
    await choose();

    const failures = await saveOnADiskThatFillsUp('Save', async () => {
      expect(await storedItems(file)).toEqual(VOUCHER_STORED);
      expect(await storedExpenses()).toEqual([stored]);
    });

    expect(failures).toBeGreaterThan(3);
    expect(await storedItems(file)).toEqual(NOTHING_STORED);
  },
);

// LEDGER-638.2: the details

test('[LEDGER-638.2] [LEDGER-37.4] lists the items and the discount under Items, below the category and above Note, with nothing about what is left over', async () => {
  await scanPersonal(VOUCHER_RECEIPT);
  await fillForm({ note: 'Oat milk' });
  await addTheExpense();

  await openDetails('Harbour Deli');

  expect(detailLines()).toEqual([
    'Harbour Deli',
    '$8.25',
    'Oct 14, 2026',
    'Food & Dining',
    'Items',
    ...VOUCHER_LINES,
    'Note',
    'Oat milk',
  ]);
});

test('[LEDGER-638.2] [LEDGER-263.3] has Items below the store', async () => {
  await scanPersonal(VOUCHER_RECEIPT);
  await chooseStore('Night market stall');
  await addTheExpense();

  await openDetails('Harbour Deli');

  const lines = detailLines();
  expect(lines.slice(lines.indexOf('Store'))).toEqual([
    'Store',
    'Night market stall',
    'Items',
    ...VOUCHER_LINES,
  ]);
});

test('[LEDGER-638.2] calls an item with no name by its number, and says nothing of items that are off', async () => {
  await scanPersonal(NAMELESS);
  await fillItem(1, { amount: '5' });
  await addTheExpense();

  expect(await itemsOnDetails()).toEqual(['Soup', '$5.00', 'Item 2', '$4.00']);
});

test('[LEDGER-638.2] says $0.00 for an item with no amount', async () => {
  await scanPersonal(DELI);
  await fillItem(2, { amount: '' });
  await addTheExpense();

  expect(await itemsOnDetails()).toEqual([
    'Soup',
    '$6.50',
    'Rye Bread',
    '$0.00',
  ]);
});

test('[LEDGER-638.2] [LEDGER-38.1] has a corrected item once Edit Expense, opened from the details, is saved', async () => {
  await addPersonal(VOUCHER_RECEIPT);
  await openDetails('Harbour Deli');
  expect(linesUnderItems(detailLines())).toEqual(VOUCHER_LINES);

  await pressEdit();
  await fillItem(1, { name: 'Broth' });
  await save();

  await waitFor(() =>
    expect(linesUnderItems(detailLines())).toEqual([
      'Broth',
      ...VOUCHER_LINES.slice(1),
    ]),
  );
});

/** What squeezes the views from `text` up to, not with, the row it stands in. */
function shrinksInItsRow(text: HostView, other: HostView) {
  let shrinks = 0;
  for (let view: HostView | null = text; view; view = view.parent) {
    const style = StyleSheet.flatten(view.props.style) ?? {};
    if (view.queryAll((inner) => inner === other).length > 0) {
      expect(style.flexDirection).toBe('row');
      return shrinks > 0;
    }
    shrinks = Number(style.flexShrink ?? style.flex ?? 0);
  }
  throw new Error('The two texts do not stand in one row');
}

test('[LEDGER-638.2] lets a long name go on over more lines, and its amount keep its place beside it', async () => {
  const name = 'a'.repeat(200);
  await scanPersonal(DELI);
  await fillItem(1, { name });
  await addTheExpense();

  await openDetails('Harbour Deli');

  const inDetails = within(detailScreen());
  const long = inDetails.getByText(name);
  const amount = inDetails.getByText('$6.50');
  expect(long.props.numberOfLines).toBeUndefined();
  expect(amount.props.numberOfLines).toBeUndefined();
  expect(shrinksInItsRow(long, amount)).toBe(true);
  expect(shrinksInItsRow(amount, long)).toBe(false);
});

test('[LEDGER-638.2] [LEDGER-78.6] lists the items on the read-only details in the trash', async () => {
  await addPersonal(VOUCHER_RECEIPT);
  await deleteByAction('Harbour Deli');
  await openTrash();

  await openTrashed('Harbour Deli');

  const lines = expenseLines('Settings');
  expect(lines.slice(lines.indexOf('Food & Dining') + 1)).toEqual([
    'Items',
    ...VOUCHER_LINES,
  ]);
});

test('[LEDGER-638.2] has no Items on the details of an expense typed by hand, beside one with items', async () => {
  await addPersonal(MISREAD);
  await addExpense({ title: 'Coffee run', amount: '8.75' });

  expect(await itemsOnDetails('Coffee run')).toBeUndefined();
  expect(await itemsOnDetails()).toEqual([
    'Soup',
    '$6.50',
    'Rye Bread',
    '$3.00',
  ]);
});

// The helpers of the details go by the English names, so this reads the screen.
test('[LEDGER-638.2] says 品項 and 折扣 on the details in Traditional Chinese', async () => {
  await addPersonal(VOUCHER_RECEIPT);
  await openDetails('Harbour Deli');

  await leaveAndComeBack(() => setAppLanguage('zh-Hant'));

  const lines = linesIn(screen.container);
  const start = lines.indexOf('品項');
  expect(start).toBeGreaterThan(-1);
  expect(lines.slice(start + 1, start + 7)).toEqual([
    'Soup',
    'US$6.50',
    'Rye Bread',
    'US$3.00',
    '折扣',
    '-US$2.00',
  ]);
});

test('[SHELL-160.2] [SHELL-161.1] draws Items as a section heading on the form of a scan and on its details', async () => {
  const look = await iosLook();
  await scanPersonal(VOUCHER_RECEIPT);
  const onForm = headingsDrawn(formScreen(), ['Items'], look);
  await addTheExpense();

  await openDetails('Harbour Deli');

  expect({
    onForm,
    onDetails: headingsDrawn(detailScreen(), ['Items'], look),
  }).toEqual({
    onForm: inLook(['Items'], look),
    onDetails: inLook(['Items'], look),
  });
});
