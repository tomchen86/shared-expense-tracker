import * as fs from 'node:fs';
import * as path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { ActionSheetIOS, Alert } from 'react-native';
import { fireEvent, screen, within } from '@testing-library/react-native';
import {
  REPLACE,
  alertsShown,
  allowWrites,
  close,
  copyOf,
  dataIn,
  exportData,
  exportFrom,
  failWrites,
  fileWith,
  importFile,
  newPhone,
  pressAlertButton,
  removePhones,
  resetPhones,
  startOn,
  tablesIn,
  writeData,
  writeSamsData,
  type Phone,
} from './backup-app';
import { expectOpen, goBackFrom, screenOf } from './group-details-app';
import { groupsRoot } from './groups-app';
import {
  expectFormClosed,
  openNewExpense,
  press,
  resetPhone,
} from './ledger-expense-app';
import {
  cardTitles,
  drawnTexts,
  expensesRoot,
} from './ledger-expense-list-app';
import { fillGroupExpense, groupCardTitles } from './ledger-group-expense-app';
import { listCount } from './ledger-list-find-app';
import {
  CLEAR_FILTERS,
  FILTER_SAVED,
  SAVE_FILTER,
  amountTexts,
  applySaved,
  capsuleRow,
  capsuleTexts,
  conditionRow,
  deletableFilters,
  filtersAction,
  filtersButton,
  filtersButtonEnabled,
  hasSavedSection,
  paidByMeCapsuleSelected,
  paidByMeOn,
  pressDeleteSaved,
  pressInFilters,
  pressInRow,
  rowOptions,
  rowView,
  savedFilters,
  setAmounts,
  typeAmount,
  watchPrompts,
} from './ledger-list-filter-app';
import {
  closeFilters,
  filtersRoot,
  payday,
  setPayday,
  setShortcut,
  shortcutOn,
  openFilters,
} from './ledger-list-period-app';
import {
  deleteRepayment,
  recordRepayment,
  repaymentRowTitles,
  restoreRepayment,
} from './ledger-repayment-app';
import { pressUndo, restoreFromTrash, undoButton } from './ledger-trash-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from './shell-appearance-app';
import { tapTab } from './shell-tabs-app';

// Runs on iOS, as backup-import.test.tsx does, each test on a phone of its own (backup-app)
// in Taipei at 2026-11-18 14:32. A list's filter and its saved filters are stored as JSON
// texts, which the table's CHECK judges with SQLite's JSON functions and the app reads with
// JSON.parse: where a text writes a key twice, the CHECK reads the first value and the app
// the last, and nothing judges what a list of saved filters holds. So a text in a form the
// app never writes reaches a phone in an export file edited by hand. Each test here makes
// such a file from the app's own Export Data, writes the text with the table's CHECK in
// force and checks the file's integrity as the import does, imports it with Import Data and
// Replace, and then looks at the screens (LEDGER-416.3, LEDGER-417.2). The same goes for a
// text the CHECK takes whole but the app never writes: a condition the list does not have,
// an amount that is no number, a choice listed twice, NUL, or a name stored twice
// (LEDGER-421.1 to LEDGER-425.1).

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

const READ_ERROR = 'Unable to Load Local Data';
const USD_CAPSULES = [
  'Category',
  'Ledger',
  'Paid by Me',
  'Amount',
  'usd',
  'Store',
];

let phone: Phone;
let prompts: ReturnType<typeof watchPrompts>;

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  prompts = watchPrompts();
  jest
    .spyOn(ActionSheetIOS, 'showActionSheetWithOptions')
    .mockImplementation(() => undefined);
  resetPhones();
  resetPhone();
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
  phone = newPhone();
});

afterEach(async () => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  await removePhones();
});

// The export file every test starts from

/** What taylorsFile's phone holds. */
const TAYLORS_DATA: Parameters<typeof writeData>[1] = {
  name: 'Taylor',
  groups: [{ name: 'Brisbane', members: ['Casey'] }],
  expenses: [
    { title: 'Lunch', amount: '12', date: '2026-11-09', trashed: true },
    {
      title: 'Shoes',
      amount: '20',
      date: '2026-11-10',
      category: 'Shopping',
    },
    {
      title: 'Coffee run',
      amount: '8.75',
      date: '2026-11-11',
      category: 'Food & Dining',
    },
    {
      title: 'Dinner',
      amount: '60',
      date: '2026-11-12',
      group: 'Brisbane',
    },
    {
      title: 'Taxi',
      amount: '30',
      date: '2026-11-13',
      group: 'Brisbane',
      paidBy: 'Casey',
    },
  ],
};

let exported: { name: string; bytes: Buffer } | undefined;

/**
 * An export file of Taylor's data, exported by the app itself once for the whole test file;
 * each test gets a copy. Shoes of Shopping, 20.00, Coffee run of Food & Dining, 8.75, and in
 * Brisbane, with Casey, Dinner of 60.00, which Taylor paid, and Taxi of 30.00, which Casey
 * paid, each shared by the two: added in that order on four days of this month, so the
 * expense list shows Taxi, Dinner, Coffee run, Shoes, with Taylor's share of Dinner, 30.00,
 * and of Taxi, 15.00. Lunch is in the Trash. No list has a filter or a saved filter.
 */
async function taylorsFile(): Promise<string> {
  if (exported === undefined) {
    const source = newPhone();
    await writeData(source, TAYLORS_DATA);
    const { file } = await exportFrom(source);
    exported = { name: path.basename(file), bytes: fs.readFileSync(file) };
  }
  return fileWith(exported.name, exported.bytes);
}

let exportedWithRepayments: { name: string; bytes: Buffer } | undefined;

const CASEY_PAID = 'Casey paid you';
const YOU_PAID = 'You paid Casey';

/**
 * A file of the same data as taylorsFile's with two repayments in Brisbane, recorded and deleted on the app's own
 * screens before the export: Casey paid Taylor 10.00, which is on Brisbane's screen, and
 * Taylor paid Casey 5.00, which is in Brisbane's Deleted Expenses.
 */
async function taylorsFileWithRepayments(): Promise<string> {
  if (exportedWithRepayments === undefined) {
    const source = newPhone();
    await writeData(source, TAYLORS_DATA);
    const app = await startOn(source, { url: '/' });
    await recordRepayment('Brisbane', {
      from: 'Casey',
      to: 'Taylor (You)',
      amount: '10',
    });
    await recordRepayment('Brisbane', {
      from: 'Taylor (You)',
      to: 'Casey',
      amount: '5',
    });
    await deleteRepayment('Brisbane', YOU_PAID);
    expect(repaymentRowTitles('Brisbane')).toEqual([CASEY_PAID]);
    await goBackFrom('Brisbane');
    await tapTab('Settings');
    const { copy } = await exportData();
    exportedWithRepayments = {
      name: path.basename(copy),
      bytes: fs.readFileSync(copy),
    };
    await close(app);
    jest.mocked(Alert.alert).mockClear();
  }
  return fileWith(exportedWithRepayments.name, exportedWithRepayments.bytes);
}

const EVERY_CARD = ['Taxi', 'Dinner', 'Coffee run', 'Shoes'];
const BRISBANE_CARDS = ['Taxi', 'Dinner'];

/** The two lists a test stores a filter for: the expense list, and Brisbane's screen. */
type List = 'Expenses' | 'Brisbane';

/** What the export file `file` calls the personal space, Brisbane, and Casey in Brisbane. */
function idsIn(file: string) {
  const database = new DatabaseSync(file, { readOnly: true });
  try {
    const one = (sql: string) => {
      const rows = database.prepare(sql).all() as { id: string }[];
      expect(rows).toHaveLength(1);
      return rows[0].id;
    };
    return {
      personal: one('SELECT personalSpaceId AS id FROM local_identity'),
      brisbane: one("SELECT id FROM groups WHERE name = 'Brisbane'"),
      casey: one("SELECT id FROM group_members WHERE name = 'Casey'"),
    };
  } finally {
    database.close();
  }
}

const spaceOf = (file: string, list: List) =>
  list === 'Expenses' ? idsIn(file).personal : idsIn(file).brisbane;

// The texts stored for a list

/** All conditions off as written, including the omission of Store. */
const OFF = {
  categories: [],
  ledgers: [],
  payers: [],
  paidByMe: false,
  min: '',
  max: '',
  currency: '',
};
type Condition = keyof typeof OFF;
type Conditions = Partial<Record<Condition, unknown>>;

/**
 * The text of a stored filter: every condition off but those of `first`, and each condition
 * of `second` written a second time, right after its first, with the value given there.
 */
function filterText(first: Conditions = {}, second: Conditions = {}): string {
  const held: Record<string, unknown> = { ...OFF, ...first };
  return `{${Object.keys(held)
    .map((key) => {
      const written = (value: unknown) =>
        `${JSON.stringify(key)}:${JSON.stringify(value)}`;
      return key in second
        ? `${written(held[key])},${written(second[key as Condition])}`
        : written(held[key]);
    })
    .join(',')}}`;
}

/** The stored text `text` with `key` added after what it holds. */
const withKey = (text: string, key: string, value: unknown) =>
  `${text.slice(0, -1)},${JSON.stringify(key)}:${JSON.stringify(value)}}`;

/** The text of one saved filter: `name` with the conditions whose text is `filter`. */
const savedText = (name: unknown, filter: string) =>
  `{"name":${JSON.stringify(name)},"filter":${filter}}`;

/** Big is 25 or more, which leaves Dinner on the expense list; Small is 9 or less, which leaves Coffee run. */
const BIG = savedText('Big', filterText({ min: '25' }));
const SMALL = savedText('Small', filterText({ max: '9' }));

/** What a list's row holds: its filter, none unless given, and its saved filters, none unless given. */
interface Stored {
  filter?: string;
  saved?: string;
}

const storedIn = (file: string, list: List) => {
  const database = new DatabaseSync(file, { readOnly: true });
  try {
    return database
      .prepare(
        'SELECT currentFilter AS filter, savedFilters AS saved FROM expense_list_orders WHERE spaceId = ?',
      )
      .get(spaceOf(file, list)) as { filter: string | null; saved: string };
  } finally {
    database.close();
  }
};

/**
 * A copy of the export file `file` in which the row of `list` holds these texts, written
 * with the table's CHECK in force, as an edit by hand that SQLite takes: a text the CHECK
 * refuses throws here. The copy passes the integrity check the import runs.
 */
function withStored(file: string, list: List, stored: Stored): string {
  const copy = copyOf(file);
  const database = new DatabaseSync(copy);
  try {
    database
      .prepare(
        `INSERT INTO expense_list_orders (spaceId, sortOrder, currentFilter, savedFilters)
         VALUES (?, 'newest', ?, ?)
         ON CONFLICT (spaceId) DO UPDATE SET
           currentFilter = excluded.currentFilter, savedFilters = excluded.savedFilters`,
      )
      .run(spaceOf(copy, list), stored.filter ?? null, stored.saved ?? '[]');
    expect(database.prepare('PRAGMA integrity_check').all()).toEqual([
      { integrity_check: 'ok' },
    ]);
  } finally {
    database.close();
  }
  expect(storedIn(copy, list)).toEqual({
    filter: stored.filter ?? null,
    saved: stored.saved ?? '[]',
  });
  return copy;
}

/**
 * Checks that the filter stored for `list` in `file` writes `condition` twice: JSON.parse
 * reads `last` there, and SQLite's JSON functions, which the table's CHECK uses, read `first`.
 */
function expectWrittenTwice(
  file: string,
  list: List,
  condition: Condition,
  first: unknown,
  last: unknown,
) {
  const { filter } = storedIn(file, list);
  expect(JSON.parse(filter!)[condition]).toEqual(last);
  const database = new DatabaseSync(file, { readOnly: true });
  try {
    const [{ taken }] = database
      .prepare('SELECT ? -> ? AS taken')
      .all(filter, `$.${condition}`) as { taken: string }[];
    expect(JSON.parse(taken)).toEqual(first);
  } finally {
    database.close();
  }
}

// The app

/**
 * Imports `file` with Import Data and Replace on a phone that holds Sam's data, which shows
 * that the import takes the file (importFile waits for Replace All Data?), and leaves the app
 * on the expense list.
 */
async function importOnSamsPhone(file: string) {
  await writeSamsData(phone);
  const app = await startOn(phone);
  await importFile(file);
  expect(alertTitles()).toEqual([REPLACE]);
  return app;
}

const alertTitles = () => alertsShown().map(([title]) => title);

/** Exports the data from Settings, closes the app, and gives the texts the export file holds for `list`. */
async function exportedFor(app: { unmount: () => Promise<void> }, list: List) {
  await tapTab('Settings');
  const { copy } = await exportData();
  await close(app);
  return storedIn(copy, list);
}

/** Closes the app and starts it again on the expense list. */
async function relaunch(app: { unmount: () => Promise<void> }) {
  await close(app);
  return startOn(phone, { url: '/' });
}

/** Opens Brisbane's screen from its card on the Groups root. */
async function openBrisbane() {
  await tapTab('Groups');
  await fireEvent.press(
    within(groupsRoot()).getByRole('button', { name: 'Open Brisbane' }),
  );
  await settle();
  expect(screen.queryByText(READ_ERROR)).toBeNull();
  await expectOpen('Brisbane');
}

const rootOf = (list: List) =>
  list === 'Expenses' ? expensesRoot() : screenOf('Brisbane');

const titlesOn = (list: List) =>
  list === 'Expenses' ? cardTitles() : groupCardTitles('Brisbane');

/** Shows `list`: the Expenses tab, or Brisbane's screen, opened unless it is open. */
async function show(list: List) {
  if (list === 'Expenses') {
    await tapTab('Expenses');
    expect(screen.queryByText(READ_ERROR)).toBeNull();
  } else await openBrisbane();
}

/**
 * `list`, which is on screen, has no filter and shows `titles`: no error in place of the
 * screen, Filters in its header, no capsule row, no count beside the sort button, and in
 * Filters every condition off, with nothing to save and nothing to clear.
 */
async function expectNoFilter(list: List, titles: string[]) {
  expect(screen.queryByText(READ_ERROR)).toBeNull();
  expect(filtersAction(list).name).toBe('Filters');
  expect(capsuleRow(rootOf(list))).toBeUndefined();
  expect(listCount(rootOf(list))).toBeUndefined();
  expect(titlesOn(list)).toEqual(titles);

  await openFilters(list);
  expect(conditionRow('Category')).toBe('Category, Any');
  if (list === 'Expenses') {
    expect(conditionRow('Ledger')).toBe('Ledger, All');
    expect(paidByMeOn()).toBe(false);
  } else expect(conditionRow('Paid by')).toBe('Paid by, Anyone');
  expect(conditionRow('Currency')).toBeUndefined();
  expect(amountTexts()).toEqual(['', '']);
  expect(filtersButton(SAVE_FILTER)).toBeDefined();
  expect(filtersButtonEnabled(SAVE_FILTER)).toBe(false);
  expect(filtersButtonEnabled(CLEAR_FILTERS)).toBe(false);
  await closeFilters();
}

/** The saved filters the open Filters lists, by name, top to bottom. */
const savedNames = () => savedFilters().map(([name]) => name);

// A filter in a form the app does not write (LEDGER-416.3)

test('[LEDGER-416.3] [LEDGER-140.3] shows the expense list with no filter after importing a file whose stored filter writes the Category selection a second time as a number', async () => {
  const file = withStored(await taylorsFile(), 'Expenses', {
    filter: filterText({ categories: ['Shopping'] }, { categories: 7 }),
  });
  expectWrittenTwice(file, 'Expenses', 'categories', ['Shopping'], 7);

  await importOnSamsPhone(file);

  await expectNoFilter('Expenses', EVERY_CARD);
  await openFilters('Expenses');
  expect(hasSavedSection()).toBe(false);
});

/** A condition written twice: on `list`, first with a value that is on, then in a form the app does not write. */
type Twice = [
  list: List,
  condition: Condition,
  first: (ids: ReturnType<typeof idsIn>) => unknown,
  last: unknown,
];
const TWICE: Twice[] = [
  ['Expenses', 'categories', () => ['Shopping'], 'Shopping'],
  ['Expenses', 'categories', () => ['Shopping'], null],
  ['Expenses', 'categories', () => ['Shopping'], { 0: 'Shopping' }],
  ['Expenses', 'ledgers', ({ personal }) => [personal], 7],
  ['Expenses', 'ledgers', ({ personal }) => [personal], 'Personal'],
  ['Expenses', 'paidByMe', () => true, 'yes'],
  ['Expenses', 'paidByMe', () => true, 1],
  ['Expenses', 'min', () => '25', 25],
  ['Expenses', 'min', () => '25', ['25']],
  ['Expenses', 'max', () => '9', 9],
  ['Expenses', 'currency', () => 'USD', 7],
  ['Expenses', 'currency', () => 'USD', ['USD']],
  ['Brisbane', 'categories', () => ['Shopping'], 7],
  ['Brisbane', 'payers', ({ casey }) => [casey], 7],
  ['Brisbane', 'payers', ({ casey }) => [casey], null],
  ['Brisbane', 'min', () => '50', 50],
];

test.each(TWICE)(
  '[LEDGER-416.3] [LEDGER-140.3] shows %s with no filter when its stored filter writes %s a second time in a form the app does not write (case %#)',
  async (list, condition, first, last) => {
    const source = await taylorsFile();
    const on = first(idsIn(source));
    const file = withStored(source, list, {
      filter: filterText({ [condition]: on }, { [condition]: last }),
    });
    expectWrittenTwice(file, list, condition, on, last);

    await importOnSamsPhone(file);

    await show(list);
    await expectNoFilter(
      list,
      list === 'Expenses' ? EVERY_CARD : BRISBANE_CARDS,
    );
  },
);

/** A selection that holds something that is no text, or a text that is empty. */
type Items = [
  list: List,
  condition: 'categories' | 'ledgers' | 'payers',
  items: (ids: ReturnType<typeof idsIn>) => unknown[],
];
const ITEMS: Items[] = [
  ['Expenses', 'categories', () => ['Shopping', 7]],
  ['Expenses', 'ledgers', ({ personal }) => [personal, 7]],
  ['Expenses', 'ledgers', () => [null]],
  ['Expenses', 'ledgers', ({ personal }) => [[personal]]],
  ['Brisbane', 'payers', ({ casey }) => [casey, null]],
  ['Brisbane', 'payers', ({ casey }) => [{ id: casey }]],
  ['Expenses', 'categories', () => ['Shopping', '']],
  ['Expenses', 'ledgers', () => ['']],
  ['Expenses', 'ledgers', ({ personal }) => [personal, '']],
  ['Brisbane', 'payers', () => ['']],
  ['Brisbane', 'payers', ({ casey }) => [casey, '']],
];

test.each(ITEMS)(
  '[LEDGER-416.3] shows %s with no filter when a choice stored under %s is no text, or is an empty text (case %#)',
  async (list, condition, items) => {
    const source = await taylorsFile();
    const file = withStored(source, list, {
      filter: filterText({ [condition]: items(idsIn(source)) }),
    });

    await importOnSamsPhone(file);

    await show(list);
    await expectNoFilter(
      list,
      list === 'Expenses' ? EVERY_CARD : BRISBANE_CARDS,
    );
  },
);

test('[LEDGER-416.3] keeps none of the stored conditions when one of them is in a form the app does not write, the ones in the right form included', async () => {
  const file = withStored(await taylorsFile(), 'Expenses', {
    filter: filterText({ categories: ['Shopping'], max: '9' }, { min: 10 }),
  });
  expectWrittenTwice(file, 'Expenses', 'min', '', 10);

  await importOnSamsPhone(file);

  await expectNoFilter('Expenses', EVERY_CARD);
});

test("[LEDGER-416.3] [LEDGER-140.3] leaves the filter of a group's screen as it is stored when the expense list's is in a form the app does not write", async () => {
  const source = await taylorsFile();
  const { casey } = idsIn(source);
  const file = withStored(
    withStored(source, 'Expenses', {
      filter: filterText({ categories: ['Shopping'] }, { categories: 7 }),
    }),
    'Brisbane',
    { filter: filterText({ payers: [casey] }) },
  );

  await importOnSamsPhone(file);

  await expectNoFilter('Expenses', EVERY_CARD);
  await openBrisbane();
  expect(filtersAction('Brisbane').name).toBe('Filters, on');
  expect(capsuleTexts(screenOf('Brisbane'))).toEqual([
    'Category',
    'Paid by Casey',
    'Amount',
    'Store',
  ]);
  expect(groupCardTitles('Brisbane')).toEqual(['Taxi']);
  expect(listCount(screenOf('Brisbane'))).toBe('1 item');
});

test("[LEDGER-416.3] [LEDGER-140.3] leaves the expense list's filter as it is stored when the filter of a group's screen is in a form the app does not write", async () => {
  const source = await taylorsFile();
  const { casey } = idsIn(source);
  const file = withStored(
    withStored(source, 'Brisbane', {
      filter: filterText({ payers: [casey] }, { payers: 7 }),
    }),
    'Expenses',
    { filter: filterText({ categories: ['Shopping'] }) },
  );

  await importOnSamsPhone(file);

  expect(screen.queryByText(READ_ERROR)).toBeNull();
  expect(filtersAction('Expenses').name).toBe('Filters, on');
  expect(capsuleTexts(expensesRoot())).toEqual([
    'Shopping',
    'Ledger',
    'Paid by Me',
    'Amount',
    'Store',
  ]);
  expect(cardTitles()).toEqual(['Shoes']);
  await openBrisbane();
  await expectNoFilter('Brisbane', BRISBANE_CARDS);
});

test('[LEDGER-416.3] [LEDGER-142.1] saves an expense added to a group whose screen, not open, has a stored filter in a form the app does not write, and shows it on both lists', async () => {
  // Read as the text holds it, Min "500" alone would hide Hotel, and the add would clear it.
  const filter = filterText(
    { categories: ['Shopping'], min: '500' },
    { categories: 7 },
  );
  const file = withStored(await taylorsFile(), 'Brisbane', { filter });
  expectWrittenTwice(file, 'Brisbane', 'categories', ['Shopping'], 7);
  const app = await importOnSamsPhone(file);

  await openNewExpense();
  await fillGroupExpense({
    group: 'Brisbane',
    title: 'Hotel',
    amount: '90',
    sharers: ['Taylor (You)', 'Casey'],
  });
  await press('Add');
  await settle();

  expect(alertTitles()).toEqual([REPLACE]);
  await expectFormClosed();
  expect(cardTitles()).toEqual(['Hotel', ...EVERY_CARD]);
  expect(capsuleRow(expensesRoot())).toBeUndefined();
  await openBrisbane();
  await expectNoFilter('Brisbane', ['Hotel', ...BRISBANE_CARDS]);

  // The add had no filter to clear, and wrote nothing for the stored text.
  await goBackFrom('Brisbane');
  expect((await exportedFor(app, 'Brisbane')).filter).toBe(filter);
});

test('[LEDGER-416.3] [LEDGER-142.1] restores an expense from Trash while the expense list has a stored filter in a form the app does not write, and shows it there', async () => {
  // Read as the text holds it, Min "500" alone would hide Lunch, and the restore would clear it.
  const filter = filterText(
    { categories: ['Shopping'], min: '500' },
    { categories: 7 },
  );
  const file = withStored(await taylorsFile(), 'Expenses', { filter });
  expectWrittenTwice(file, 'Expenses', 'categories', ['Shopping'], 7);
  const app = await importOnSamsPhone(file);

  await restoreFromTrash('Lunch');

  expect(alertTitles()).toEqual([REPLACE]);
  await tapTab('Expenses');
  await expectNoFilter('Expenses', [...EVERY_CARD, 'Lunch']);

  // The restore had no filter to clear, and wrote nothing for the stored text. Trash is
  // still open on Settings, so the app is started again to reach Export Data.
  expect((await exportedFor(await relaunch(app), 'Expenses')).filter).toBe(
    filter,
  );
});

/** Taylor's file with the two repayments, and for Brisbane's screen a stored filter that writes Paid by a second time as a number. */
async function importWithRepayments() {
  const source = await taylorsFileWithRepayments();
  const { casey } = idsIn(source);
  // Read as the text holds it, Min "500" alone is a filter, and the repayment would clear it.
  const filter = filterText({ payers: [casey], min: '500' }, { payers: 7 });
  const file = withStored(source, 'Brisbane', { filter });
  expectWrittenTwice(file, 'Brisbane', 'payers', [casey], 7);
  const app = await importOnSamsPhone(file);
  await openBrisbane();
  expect(repaymentRowTitles('Brisbane')).toEqual([CASEY_PAID]);
  return { app, filter };
}

/** Brisbane's screen, which is open, has no filter and these repayment rows, and the export file holds `filter` for it. */
async function expectRepaymentsOverStored(
  app: { unmount: () => Promise<void> },
  rows: string[],
  filter: string,
) {
  expect(alertTitles()).toEqual([REPLACE]);
  expect(repaymentRowTitles('Brisbane')).toEqual(rows);
  await expectNoFilter('Brisbane', BRISBANE_CARDS);
  await goBackFrom('Brisbane');
  expect((await exportedFor(app, 'Brisbane')).filter).toBe(filter);
}

test('[LEDGER-416.3] [LEDGER-352.1] records a repayment in a group whose screen has a stored filter in a form the app does not write, and leaves what is stored as it is', async () => {
  const { app, filter } = await importWithRepayments();

  await recordRepayment('Brisbane', {
    from: 'Casey',
    to: 'Taylor (You)',
    amount: '3',
  });

  // The repayment found no filter to remove, and wrote nothing for the stored text.
  await expectRepaymentsOverStored(app, [CASEY_PAID, CASEY_PAID], filter);
});

test('[LEDGER-416.3] [LEDGER-381.1] restores a repayment from Deleted Expenses in a group whose screen has a stored filter in a form the app does not write, and leaves what is stored as it is', async () => {
  const { app, filter } = await importWithRepayments();

  await restoreRepayment('Brisbane', YOU_PAID);

  await expectRepaymentsOverStored(app, [YOU_PAID, CASEY_PAID], filter);
});

test('[LEDGER-416.3] [LEDGER-381.1] restores a repayment with Undo in a group whose screen has a stored filter in a form the app does not write, and leaves what is stored as it is', async () => {
  const { app, filter } = await importWithRepayments();
  await deleteRepayment('Brisbane', CASEY_PAID);
  expect(repaymentRowTitles('Brisbane')).toEqual([]);
  expect(undoButton('repayment')).not.toBeNull();

  await pressUndo('repayment');

  expect(undoButton('repayment')).toBeNull();
  await expectRepaymentsOverStored(app, [CASEY_PAID], filter);
});

test('[LEDGER-416.3] [LEDGER-140.3] still shows no filter after a restart, starts the next change from no filter, and keeps that change over a restart', async () => {
  const file = withStored(await taylorsFile(), 'Expenses', {
    filter: filterText(
      { categories: ['Shopping'], paidByMe: true },
      { categories: 7 },
    ),
  });
  let app = await importOnSamsPhone(file);

  app = await relaunch(app);
  await expectNoFilter('Expenses', EVERY_CARD);

  await setAmounts('Expenses', '25');
  const shown = ['Category', 'Ledger', 'Paid by Me', '25 or more', 'Store'];
  expect(capsuleTexts(expensesRoot())).toEqual(shown);
  expect(cardTitles()).toEqual(['Dinner']);
  expect(alertTitles()).toEqual([REPLACE]);

  await relaunch(app);
  expect(capsuleTexts(expensesRoot())).toEqual(shown);
  expect(cardTitles()).toEqual(['Dinner']);
  await openFilters('Expenses');
  expect(conditionRow('Category')).toBe('Category, Any');
  expect(paidByMeOn()).toBe(false);
  expect(amountTexts()).toEqual(['25', '']);
});

test("[LEDGER-416.3] shows a group's screen with no filter, and no alert, while the local data cannot be written", async () => {
  const source = await taylorsFile();
  const { casey } = idsIn(source);
  const file = withStored(source, 'Brisbane', {
    filter: filterText({ payers: [casey] }, { payers: 7 }),
  });
  await importOnSamsPhone(file);
  failWrites();

  await openBrisbane();

  expect(alertTitles()).toEqual([REPLACE]);
  await expectNoFilter('Brisbane', BRISBANE_CARDS);
  expect(alertTitles()).toEqual([REPLACE]);
});

test('[LEDGER-416.3] writes nothing for a stored filter in a form the app does not write: the next export holds the text as it was imported', async () => {
  const filter = filterText({ categories: ['Shopping'] }, { categories: 7 });
  const source = await taylorsFile();
  const file = withStored(
    withStored(source, 'Expenses', { filter }),
    'Brisbane',
    { filter },
  );
  let app = await importOnSamsPhone(file);
  await expectNoFilter('Expenses', EVERY_CARD);
  await openBrisbane();
  await expectNoFilter('Brisbane', BRISBANE_CARDS);
  await goBackFrom('Brisbane');
  app = await relaunch(app);
  await expectNoFilter('Expenses', EVERY_CARD);

  await tapTab('Settings');
  const { copy } = await exportData();
  await close(app);

  expect(storedIn(copy, 'Expenses').filter).toBe(filter);
  expect(storedIn(copy, 'Brisbane').filter).toBe(filter);
});

test('[LEDGER-140.3] [LEDGER-416.3] uses a stored filter whose every condition is in the form the app writes, though it writes one of them twice', async () => {
  // Passes before LEDGER-416.3 is built, and must still pass: the text is read as the app
  // reads it everywhere, so the lowest amount is the last one written, and no condition is
  // dropped for being written twice.
  const file = withStored(await taylorsFile(), 'Expenses', {
    filter: filterText({ min: '5', max: '40' }, { min: '25' }),
  });
  expectWrittenTwice(file, 'Expenses', 'min', '5', '25');

  await importOnSamsPhone(file);

  expect(capsuleTexts(expensesRoot())).toEqual([
    'Category',
    'Ledger',
    'Paid by Me',
    '25 – 40',
    'Store',
  ]);
  expect(cardTitles()).toEqual(['Dinner']);
  expect(listCount(expensesRoot())).toBe('1 item');
});

test('[LEDGER-140.3] [LEDGER-416.3] uses a stored filter whose Currency is a text that is no currency code', async () => {
  // Passes before LEDGER-416.3 is built, and must still pass: Currency is a text, which is
  // the form the app writes, whatever the text says.
  const file = withStored(await taylorsFile(), 'Expenses', {
    filter: filterText({ currency: 'usd' }),
  });

  await importOnSamsPhone(file);

  expect(screen.queryByText(READ_ERROR)).toBeNull();
  expect(filtersAction('Expenses').name).toBe('Filters, on');
  expect(capsuleTexts(expensesRoot())).toEqual(USD_CAPSULES);
  expect(cardTitles()).toEqual([]);
  await openFilters('Expenses');
  expect(conditionRow('Currency')).toBe('Currency, usd');
  expect(filtersButtonEnabled(CLEAR_FILTERS)).toBe(true);
});

test('[LEDGER-140.3] [LEDGER-416.3] uses a stored filter that holds, beside its conditions, a key the app does not write', async () => {
  // Passes before LEDGER-416.3 is built, and must still pass: every condition is in the form
  // the app writes, and what the text holds besides them does not count.
  const file = withStored(await taylorsFile(), 'Expenses', {
    filter: withKey(filterText({ min: '25' }), 'extra', 7),
  });

  await importOnSamsPhone(file);

  expect(screen.queryByText(READ_ERROR)).toBeNull();
  expect(capsuleTexts(expensesRoot())).toEqual([
    'Category',
    'Ledger',
    'Paid by Me',
    '25 or more',
    'Store',
  ]);
  expect(cardTitles()).toEqual(['Dinner']);
  expect(listCount(expensesRoot())).toBe('1 item');
});

// A saved filter in a form the app does not write (LEDGER-417.2)

test('[LEDGER-417.2] [LEDGER-140.3] [LEDGER-144.1] lists and applies the saved filters around one that is a number, after importing a file that holds the three', async () => {
  const file = withStored(await taylorsFile(), 'Expenses', {
    saved: `[${BIG},7,${SMALL}]`,
  });

  await importOnSamsPhone(file);

  await expectSavedOnly(['Big', 'Small']);
  expect(deletableFilters()).toEqual(['Big', 'Small']);

  await applySaved('Small');
  expect(capsuleTexts(expensesRoot())).toEqual([
    'Category',
    'Ledger',
    'Paid by Me',
    '9 or less',
    'Store',
  ]);
  expect(cardTitles()).toEqual(['Coffee run']);
  await openFilters('Expenses');
  expect(savedFilters()).toEqual([
    ['Big', false],
    ['Small', true],
  ]);
  expect(filtersButton(FILTER_SAVED)).toBeDefined();
});

/**
 * `list`, the expense list unless given, is on screen and shows every card with no filter,
 * and its Filters, left open, lists exactly the saved filters named `names`, none of them
 * marked.
 */
async function expectSavedOnly(names: string[], list: List = 'Expenses') {
  expect(screen.queryByText(READ_ERROR)).toBeNull();
  expect(capsuleRow(rootOf(list))).toBeUndefined();
  expect(titlesOn(list)).toEqual(
    list === 'Expenses' ? EVERY_CARD : BRISBANE_CARDS,
  );
  await openFilters(list);
  expect(savedFilters()).toEqual(names.map((name) => [name, false]));
  expect(hasSavedSection()).toBe(names.length > 0);
}

const MIN_10 = filterText({ min: '10' });

/** What the app does not write as a saved filter, each stored between Big and Small. */
const NOT_SAVED_FILTERS: [what: string, text: string][] = [
  ['a text', '"Bad"'],
  ['null', 'null'],
  ['an empty list', '[]'],
  ['a filter with no name around it', MIN_10],
  ['a name with no conditions', '{"name":"Bad"}'],
  ['conditions with no name', `{"filter":${MIN_10}}`],
  ['a name that is a number', savedText(7, MIN_10)],
  ['a name that is null', savedText(null, MIN_10)],
  ['an empty name', savedText('', MIN_10)],
  ['a name of spaces', savedText('  ', MIN_10)],
  ['a name with a space at each end', savedText(' Pad ', MIN_10)],
  [
    'a name written a second time as a number',
    `{"name":"Bad","name":7,"filter":${MIN_10}}`,
  ],
  ['conditions that are a number', savedText('Bad', '7')],
  ['conditions that are null', savedText('Bad', 'null')],
  ['conditions that hold nothing', savedText('Bad', '{}')],
  [
    'conditions written a second time as a number',
    `{"name":"Bad","filter":${MIN_10},"filter":7}`,
  ],
  [
    'a Category selection that is a number',
    savedText('Bad', filterText({ categories: 7 })),
  ],
  [
    'a Category choice that is a number',
    savedText('Bad', filterText({ categories: ['Shopping', 7] })),
  ],
  [
    'a Category choice that is an empty text',
    savedText('Bad', filterText({ categories: ['Shopping', ''] })),
  ],
  [
    'a Ledger selection that is a number',
    savedText('Bad', filterText({ ledgers: 7 })),
  ],
  [
    'a Ledger choice that is a number',
    savedText('Bad', filterText({ ledgers: [7] })),
  ],
  [
    'a Ledger choice that is an empty text',
    savedText('Bad', filterText({ ledgers: [''] })),
  ],
  [
    'Paid by Me that is a text',
    savedText('Bad', filterText({ paidByMe: 'yes' })),
  ],
  [
    'a lowest amount that is a number',
    savedText('Bad', filterText({ min: 10 })),
  ],
  [
    'a highest amount that is a number',
    savedText('Bad', filterText({ max: 9 })),
  ],
  [
    'a currency that is a number',
    savedText('Bad', filterText({ currency: 7 })),
  ],
  [
    'conditions with no highest amount',
    savedText(
      'Bad',
      '{"categories":[],"ledgers":[],"payers":[],"paidByMe":false,"min":"10","currency":""}',
    ),
  ],
];

test.each(NOT_SAVED_FILTERS)(
  '[LEDGER-417.2] leaves out of SAVED FILTERS %s, and lists the saved filters around it',
  async (_what, text) => {
    const file = withStored(await taylorsFile(), 'Expenses', {
      saved: `[${BIG},${text},${SMALL}]`,
    });

    await importOnSamsPhone(file);

    await expectSavedOnly(['Big', 'Small']);
    expect(deletableFilters()).toEqual(['Big', 'Small']);
  },
);

/** The same for Paid by, the condition only a group's screen has, each stored between Big and Small for Brisbane's screen. */
const NOT_SAVED_FILTERS_OF_A_GROUP: [what: string, text: string][] = [
  [
    'a Paid by selection that is a number',
    savedText('Bad', filterText({ payers: 7 })),
  ],
  [
    'a Paid by selection that is null',
    savedText('Bad', filterText({ payers: null })),
  ],
  [
    'a Paid by choice that is a number',
    savedText('Bad', filterText({ payers: [7] })),
  ],
  [
    'a Paid by choice that is an empty text',
    savedText('Bad', filterText({ payers: [''] })),
  ],
];

test.each(NOT_SAVED_FILTERS_OF_A_GROUP)(
  "[LEDGER-417.2] leaves out of a group's SAVED FILTERS %s, and lists the saved filters around it",
  async (_what, text) => {
    const file = withStored(await taylorsFile(), 'Brisbane', {
      saved: `[${BIG},${text},${SMALL}]`,
    });

    await importOnSamsPhone(file);

    await openBrisbane();
    await expectSavedOnly(['Big', 'Small'], 'Brisbane');
    expect(deletableFilters()).toEqual(['Big', 'Small']);
  },
);

test('[LEDGER-417.2] [LEDGER-144.1] shows the expense list, and no SAVED FILTERS, when the only saved filter stored is a number', async () => {
  const file = withStored(await taylorsFile(), 'Expenses', { saved: '[7]' });

  await importOnSamsPhone(file);

  await expectSavedOnly([]);
  expect(rowView('Date')).toBeDefined();
});

test('[LEDGER-417.2] [LEDGER-143.5] [LEDGER-144.1] saves a filter beside the ones listed, deletes one of them, and lists the same after a restart', async () => {
  const file = withStored(await taylorsFile(), 'Expenses', {
    saved: `[${BIG},7,${savedText(' Pad ', MIN_10)},${SMALL}]`,
  });
  let app = await importOnSamsPhone(file);
  await expectSavedOnly(['Big', 'Small']);

  await typeAmount('Lowest amount', '5');
  await pressInFilters(SAVE_FILTER);
  await prompts.answer('Save', 'New');
  expect(savedFilters()).toEqual([
    ['Big', false],
    ['Small', false],
    ['New', true],
  ]);

  await pressDeleteSaved('Big');
  expect(alertTitles()).toEqual([REPLACE, 'Delete “Big”?']);
  await pressAlertButton('Delete');
  expect(savedNames()).toEqual(['Small', 'New']);
  expect(alertTitles()).toEqual([REPLACE, 'Delete “Big”?']);

  await closeFilters();
  app = await relaunch(app);
  expect(screen.queryByText(READ_ERROR)).toBeNull();
  await openFilters('Expenses');
  expect(savedFilters()).toEqual([
    ['Small', false],
    ['New', true],
  ]);
  await closeFilters();

  // The save and the delete each wrote the saved filters listed: the two left out are gone.
  expect(JSON.parse((await exportedFor(app, 'Expenses')).saved)).toEqual([
    { name: 'Small', filter: { ...OFF, max: '9' } },
    { name: 'New', filter: { ...OFF, min: '5' } },
  ]);
});

test('[LEDGER-417.2] [LEDGER-144.1] stores only the remaining listed filter when a delete is the first write after import', async () => {
  const file = withStored(await taylorsFile(), 'Expenses', {
    saved: `[${BIG},7,${savedText(' Pad ', MIN_10)},${SMALL}]`,
  });
  const app = await importOnSamsPhone(file);
  await expectSavedOnly(['Big', 'Small']);

  await pressDeleteSaved('Small');
  expect(alertTitles()).toEqual([REPLACE, 'Delete “Small”?']);
  await pressAlertButton('Delete');
  expect(savedNames()).toEqual(['Big']);
  await closeFilters();

  expect(JSON.parse((await exportedFor(app, 'Expenses')).saved)).toEqual([
    { name: 'Big', filter: { ...OFF, min: '25' } },
  ]);
});

test('[LEDGER-417.2] [LEDGER-141.2] [LEDGER-133.3] stores only the saved filters listed when a category that no longer exists is dropped from one of them', async () => {
  const saved = `[7,${savedText(
    'Gone',
    filterText({ categories: ['Nope'], min: '25' }),
  )},${savedText(' Pad ', MIN_10)},${SMALL}]`;
  const file = withStored(await taylorsFile(), 'Expenses', { saved });
  const app = await importOnSamsPhone(file);

  await expectSavedOnly(['Gone', 'Small']);
  await applySaved('Gone');
  expect(capsuleTexts(expensesRoot())).toEqual([
    'Category',
    'Ledger',
    'Paid by Me',
    '25 or more',
    'Store',
  ]);
  expect(cardTitles()).toEqual(['Dinner']);
  expect(alertTitles()).toEqual([REPLACE]);

  expect(JSON.parse((await exportedFor(app, 'Expenses')).saved)).toEqual([
    { name: 'Gone', filter: { ...OFF, min: '25' } },
    { name: 'Small', filter: { ...OFF, max: '9' } },
  ]);
});

test('[LEDGER-417.2] [LEDGER-143.5] offers to save the current filter though a stored saved filter of the same conditions has a name that is a number', async () => {
  const file = withStored(await taylorsFile(), 'Expenses', {
    filter: filterText({ min: '25' }),
    saved: `[${savedText(7, filterText({ min: '25' }))}]`,
  });

  await importOnSamsPhone(file);

  expect(screen.queryByText(READ_ERROR)).toBeNull();
  expect(cardTitles()).toEqual(['Dinner']);
  await openFilters('Expenses');
  expect(hasSavedSection()).toBe(false);
  expect(filtersButton(FILTER_SAVED)).toBeUndefined();
  expect(filtersButtonEnabled(SAVE_FILTER)).toBe(true);
});

test("[LEDGER-417.2] [LEDGER-140.3] uses the list's stored filter when its only saved filter is a number", async () => {
  const file = withStored(await taylorsFile(), 'Expenses', {
    filter: filterText({ min: '25' }),
    saved: '[7]',
  });

  await importOnSamsPhone(file);

  expect(screen.queryByText(READ_ERROR)).toBeNull();
  expect(capsuleTexts(expensesRoot())).toEqual([
    'Category',
    'Ledger',
    'Paid by Me',
    '25 or more',
    'Store',
  ]);
  expect(cardTitles()).toEqual(['Dinner']);
  await openFilters('Expenses');
  expect(hasSavedSection()).toBe(false);
  expect(amountTexts()).toEqual(['25', '']);
});

test('[LEDGER-417.2] [LEDGER-416.3] [LEDGER-144.1] lists and applies a saved filter of a list whose own stored filter is in a form the app does not write', async () => {
  const file = withStored(await taylorsFile(), 'Expenses', {
    filter: filterText({ categories: ['Shopping'] }, { categories: 7 }),
    saved: `[${BIG}]`,
  });

  await importOnSamsPhone(file);

  await expectSavedOnly(['Big']);
  await applySaved('Big');
  expect(capsuleTexts(expensesRoot())).toEqual([
    'Category',
    'Ledger',
    'Paid by Me',
    '25 or more',
    'Store',
  ]);
  expect(cardTitles()).toEqual(['Dinner']);
});

test("[LEDGER-417.2] shows a group's screen, with no SAVED FILTERS, when its only saved filter stored is a number, and lists the expense list's own", async () => {
  const file = withStored(
    withStored(await taylorsFile(), 'Brisbane', { saved: '[7]' }),
    'Expenses',
    { saved: `[${BIG}]` },
  );

  await importOnSamsPhone(file);

  await expectSavedOnly(['Big']);
  await closeFilters();
  await openBrisbane();
  expect(groupCardTitles('Brisbane')).toEqual(BRISBANE_CARDS);
  expect(capsuleRow(screenOf('Brisbane'))).toBeUndefined();
  await openFilters('Brisbane');
  expect(hasSavedSection()).toBe(false);
  expect(savedNames()).toEqual([]);
});

test('[LEDGER-417.2] lists the saved filters, with no alert, while the local data cannot be written, and writes nothing for the one left out: the next export holds the text as it was imported', async () => {
  const saved = `[${BIG},7,${SMALL}]`;
  const file = withStored(await taylorsFile(), 'Expenses', { saved });
  let app = await importOnSamsPhone(file);
  failWrites();
  await tapTab('Groups');
  await tapTab('Expenses');

  await expectSavedOnly(['Big', 'Small']);
  expect(alertTitles()).toEqual([REPLACE]);
  await closeFilters();

  allowWrites();
  app = await relaunch(app);
  await expectSavedOnly(['Big', 'Small']);
  await closeFilters();
  await tapTab('Settings');
  const { copy } = await exportData();
  await close(app);

  expect(storedIn(copy, 'Expenses').saved).toBe(saved);
});

test('[LEDGER-417.2] [LEDGER-141.2] lists a stored saved filter that has every condition off, in the form the app writes', async () => {
  // Passes before LEDGER-417.2 is built, and must still pass: a saved filter left with no
  // condition is one the app writes (LEDGER-141.2), so it is not left out.
  const file = withStored(await taylorsFile(), 'Expenses', {
    saved: `[${savedText('None', filterText())},${SMALL}]`,
  });

  await importOnSamsPhone(file);

  await expectSavedOnly(['None', 'Small']);
  await applySaved('None');
  expect(capsuleRow(expensesRoot())).toBeUndefined();
  expect(cardTitles()).toEqual(EVERY_CARD);
});

test('[LEDGER-417.2] [LEDGER-144.1] [LEDGER-133.3] lists and applies a stored saved filter that holds, beside its name and its conditions, keys the app does not write', async () => {
  // Passes before LEDGER-417.2 is built, and must still pass: the name and every condition
  // are in the form the app writes, and what the text holds besides them does not count.
  const extra = withKey(
    savedText('Extra', withKey(filterText({ min: '25' }), 'extra', 7)),
    'extra',
    7,
  );
  const file = withStored(await taylorsFile(), 'Expenses', {
    saved: `[${extra},${SMALL}]`,
  });

  await importOnSamsPhone(file);

  await expectSavedOnly(['Extra', 'Small']);
  await applySaved('Extra');
  expect(capsuleTexts(expensesRoot())).toEqual([
    'Category',
    'Ledger',
    'Paid by Me',
    '25 or more',
    'Store',
  ]);
  expect(cardTitles()).toEqual(['Dinner']);
});

// Conditions the app does not write, in a text the table's CHECK takes as it is: the tests
// from here on write the text once, with no condition written twice.

type Ids = ReturnType<typeof idsIn>;

const cardsOf = (list: List) =>
  list === 'Expenses' ? EVERY_CARD : BRISBANE_CARDS;

/** Adds Hotel, 90.00 today, to Brisbane from the Expenses tab: Taylor pays, and shares it with Casey. */
async function addHotel() {
  await openNewExpense();
  await fillGroupExpense({
    group: 'Brisbane',
    title: 'Hotel',
    amount: '90',
    sharers: ['Taylor (You)', 'Casey'],
  });
  await press('Add');
  await settle();
  expect(alertTitles()).toEqual([REPLACE]);
  await expectFormClosed();
}

// A condition the screen does not have (LEDGER-421.1)

test('[LEDGER-421.1] [LEDGER-129.2] shows the expense list with no filter after importing a file whose stored filter has a payer selected under Paid by', async () => {
  const source = await taylorsFile();
  const file = withStored(source, 'Expenses', {
    filter: filterText({ payers: [idsIn(source).casey] }),
  });

  await importOnSamsPhone(file);

  await expectNoFilter('Expenses', EVERY_CARD);
  await openFilters('Expenses');
  expect(hasSavedSection()).toBe(false);
});

/** Conditions stored for `list` that turn on a condition that screen does not have. */
const OF_ANOTHER_SCREEN: [
  list: List,
  what: string,
  conditions: (ids: Ids) => Conditions,
][] = [
  [
    'Brisbane',
    'the personal space selected under Ledger',
    ({ personal }) => ({ ledgers: [personal] }),
  ],
  [
    'Brisbane',
    'the group itself selected under Ledger',
    ({ brisbane }) => ({ ledgers: [brisbane] }),
  ],
  ['Brisbane', 'Paid by Me on', () => ({ paidByMe: true })],
  [
    'Brisbane',
    'Paid by Me on and a payer selected under Paid by',
    ({ casey }) => ({ paidByMe: true, payers: [casey] }),
  ],
  [
    'Expenses',
    'under Paid by a text that names no member',
    () => ({ payers: ['nobody'] }),
  ],
  [
    'Expenses',
    'a payer selected under Paid by, a category and a lowest amount',
    ({ casey }) => ({ payers: [casey], categories: ['Shopping'], min: '25' }),
  ],
];

test.each(OF_ANOTHER_SCREEN)(
  '[LEDGER-421.1] shows %s with no filter when its stored filter has %s',
  async (list, _what, conditions) => {
    const source = await taylorsFile();
    const file = withStored(source, list, {
      filter: filterText(conditions(idsIn(source))),
    });

    await importOnSamsPhone(file);

    await show(list);
    await expectNoFilter(list, cardsOf(list));
  },
);

/** A saved filter of `list` whose conditions turn on a condition that screen does not have, stored between Big and Small. */
const SAVED_OF_ANOTHER_SCREEN: [
  list: List,
  what: string,
  conditions: (ids: Ids) => Conditions,
][] = [
  [
    'Expenses',
    'a payer selected under Paid by and a lowest amount',
    ({ casey }) => ({ payers: [casey], min: '10' }),
  ],
  [
    'Expenses',
    'only a payer selected under Paid by',
    ({ casey }) => ({ payers: [casey] }),
  ],
  [
    'Brisbane',
    'the personal space selected under Ledger and a lowest amount',
    ({ personal }) => ({ ledgers: [personal], min: '10' }),
  ],
  [
    'Brisbane',
    'Paid by Me on and a lowest amount',
    () => ({ paidByMe: true, min: '10' }),
  ],
];

test.each(SAVED_OF_ANOTHER_SCREEN)(
  '[LEDGER-421.1] leaves out of the SAVED FILTERS of %s one with %s, and lists the saved filters around it',
  async (list, _what, conditions) => {
    const source = await taylorsFile();
    const bad = savedText('Bad', filterText(conditions(idsIn(source))));
    const file = withStored(source, list, {
      saved: `[${BIG},${bad},${SMALL}]`,
    });

    await importOnSamsPhone(file);

    await show(list);
    await expectSavedOnly(['Big', 'Small'], list);
    expect(deletableFilters()).toEqual(['Big', 'Small']);
  },
);

test('[LEDGER-421.1] [LEDGER-142.1] saves a group expense you paid while the expense list has a stored filter with a payer selected under Paid by, and leaves what is stored as it is', async () => {
  const source = await taylorsFile();
  // Read as the text holds it, Paid by Casey would hide Hotel, and the add would clear it.
  const filter = filterText({ payers: [idsIn(source).casey] });
  const app = await importOnSamsPhone(
    withStored(source, 'Expenses', { filter }),
  );

  await addHotel();

  await expectNoFilter('Expenses', ['Hotel', ...EVERY_CARD]);
  await openBrisbane();
  await expectNoFilter('Brisbane', ['Hotel', ...BRISBANE_CARDS]);
  await goBackFrom('Brisbane');
  expect((await exportedFor(app, 'Expenses')).filter).toBe(filter);
});

test('[LEDGER-421.1] [LEDGER-142.1] saves an expense added to a group whose screen, not open, has a stored filter with a ledger selected under Ledger, and leaves what is stored as it is', async () => {
  const source = await taylorsFile();
  // Read as the text holds it, the personal space under Ledger would hide Hotel, and the add would clear it.
  const filter = filterText({ ledgers: [idsIn(source).personal] });
  const app = await importOnSamsPhone(
    withStored(source, 'Brisbane', { filter }),
  );

  await addHotel();

  expect(cardTitles()).toEqual(['Hotel', ...EVERY_CARD]);
  await openBrisbane();
  await expectNoFilter('Brisbane', ['Hotel', ...BRISBANE_CARDS]);
  await goBackFrom('Brisbane');
  expect((await exportedFor(app, 'Brisbane')).filter).toBe(filter);
});

test('[LEDGER-421.1] [LEDGER-352.1] records a repayment in a group whose screen has a stored filter with Paid by Me on, and leaves what is stored as it is', async () => {
  // Read as the text holds it, Paid by Me is a filter, and the repayment would remove it.
  const filter = filterText({ paidByMe: true });
  const app = await importOnSamsPhone(
    withStored(await taylorsFile(), 'Brisbane', { filter }),
  );
  await openBrisbane();

  await recordRepayment('Brisbane', {
    from: 'Casey',
    to: 'Taylor (You)',
    amount: '3',
  });

  await expectRepaymentsOverStored(app, [CASEY_PAID], filter);
});

test('[LEDGER-421.1] writes nothing for stored conditions that turn on a condition their screen does not have: the next export holds the texts as they were imported', async () => {
  const source = await taylorsFile();
  const { casey, personal } = idsIn(source);
  const ofExpenses = filterText({ payers: [casey] });
  const ofBrisbane = filterText({ ledgers: [personal] });
  const saved = `[${BIG},${savedText('Bad', ofExpenses)},${SMALL}]`;
  const file = withStored(
    withStored(source, 'Expenses', { filter: ofExpenses, saved }),
    'Brisbane',
    { filter: ofBrisbane },
  );
  let app = await importOnSamsPhone(file);
  await expectNoFilter('Expenses', EVERY_CARD);
  await openBrisbane();
  await expectNoFilter('Brisbane', BRISBANE_CARDS);
  await goBackFrom('Brisbane');
  app = await relaunch(app);
  await expectSavedOnly(['Big', 'Small']);
  await closeFilters();

  await tapTab('Settings');
  const { copy } = await exportData();
  await close(app);

  expect(storedIn(copy, 'Expenses')).toEqual({ filter: ofExpenses, saved });
  expect(storedIn(copy, 'Brisbane').filter).toBe(ofBrisbane);
});

test('[LEDGER-421.1] [LEDGER-416.3] [LEDGER-140.3] starts the next change on the expense list from no filter when its stored filter has a payer selected under Paid by, and stores only that change', async () => {
  const source = await taylorsFile();
  const file = withStored(source, 'Expenses', {
    filter: filterText({ payers: [idsIn(source).casey] }),
  });
  let app = await importOnSamsPhone(file);

  await setAmounts('Expenses', '25');

  const shown = ['Category', 'Ledger', 'Paid by Me', '25 or more', 'Store'];
  expect(capsuleTexts(expensesRoot())).toEqual(shown);
  expect(paidByMeCapsuleSelected(expensesRoot())).toBe(false);
  expect(cardTitles()).toEqual(['Dinner']);
  expect(alertTitles()).toEqual([REPLACE]);

  app = await relaunch(app);
  expect(capsuleTexts(expensesRoot())).toEqual(shown);
  expect(cardTitles()).toEqual(['Dinner']);
  expect(JSON.parse((await exportedFor(app, 'Expenses')).filter!)).toEqual({
    ...OFF,
    min: '25',
  });
});

test("[LEDGER-421.1] [LEDGER-416.3] [LEDGER-140.3] starts the next change on a group's screen from no filter when its stored filter has a ledger selected under Ledger, and stores only that change", async () => {
  const source = await taylorsFile();
  const file = withStored(source, 'Brisbane', {
    filter: filterText({ ledgers: [idsIn(source).personal] }),
  });
  let app = await importOnSamsPhone(file);
  await openBrisbane();

  await setAmounts('Brisbane', '40');

  // On Brisbane's screen a card shows the whole amount: Dinner is 60.00 and Taxi 30.00.
  const shown = ['Category', 'Paid by', '40 or more', 'Store'];
  expect(capsuleTexts(screenOf('Brisbane'))).toEqual(shown);
  expect(groupCardTitles('Brisbane')).toEqual(['Dinner']);
  expect(alertTitles()).toEqual([REPLACE]);

  app = await relaunch(app);
  await openBrisbane();
  expect(capsuleTexts(screenOf('Brisbane'))).toEqual(shown);
  expect(groupCardTitles('Brisbane')).toEqual(['Dinner']);
  await goBackFrom('Brisbane');
  expect(JSON.parse((await exportedFor(app, 'Brisbane')).filter!)).toEqual({
    ...OFF,
    min: '40',
  });
});

test('[LEDGER-421.1] [LEDGER-140.3] uses a stored filter that turns on only conditions its screen has', async () => {
  // Passes before LEDGER-421.1 is built, and must still pass: Ledger and Paid by Me are the
  // expense list's conditions, and Paid by is a group's.
  const source = await taylorsFile();
  const { casey, personal } = idsIn(source);
  const file = withStored(
    withStored(source, 'Expenses', {
      filter: filterText({ ledgers: [personal], paidByMe: true }),
    }),
    'Brisbane',
    { filter: filterText({ payers: [casey] }) },
  );

  await importOnSamsPhone(file);

  expect(screen.queryByText(READ_ERROR)).toBeNull();
  expect(filtersAction('Expenses').name).toBe('Filters, on');
  expect(capsuleTexts(expensesRoot())).toEqual([
    'Category',
    'Personal',
    'Paid by Me',
    'Amount',
    'Store',
  ]);
  expect(paidByMeCapsuleSelected(expensesRoot())).toBe(true);
  expect(cardTitles()).toEqual(['Coffee run', 'Shoes']);
  await openBrisbane();
  expect(capsuleTexts(screenOf('Brisbane'))).toEqual([
    'Category',
    'Paid by Casey',
    'Amount',
    'Store',
  ]);
  expect(groupCardTitles('Brisbane')).toEqual(['Taxi']);
});

// A lowest or highest amount that is no number as the app stores it (LEDGER-422.1)

test('[LEDGER-422.1] [LEDGER-133.3] shows the expense list with no filter after importing a file whose stored filter has a lowest amount that is no number', async () => {
  const file = withStored(await taylorsFile(), 'Expenses', {
    filter: filterText({ min: 'abc' }),
  });

  await importOnSamsPhone(file);

  await expectNoFilter('Expenses', EVERY_CARD);
  await openFilters('Expenses');
  expect(hasSavedSection()).toBe(false);
});

/** A text stored as the lowest or the highest amount of `list` that is no number as the app stores it. */
const NOT_NUMBERS: [
  list: List,
  side: 'lowest' | 'highest',
  what: string,
  text: string,
][] = [
  ['Expenses', 'lowest', 'a space', ' '],
  ['Expenses', 'lowest', 'an exponent', '1e3'],
  ['Expenses', 'lowest', 'Infinity', 'Infinity'],
  ['Expenses', 'lowest', 'NaN', 'NaN'],
  ['Expenses', 'lowest', 'a minus sign', '-5'],
  ['Expenses', 'lowest', 'a plus sign', '+5'],
  ['Expenses', 'lowest', 'a comma', '1,000'],
  ['Expenses', 'lowest', 'two points', '1.2.3'],
  ['Expenses', 'lowest', 'only a point', '.'],
  ['Expenses', 'lowest', 'a hexadecimal number', '0x1A'],
  ['Expenses', 'lowest', 'a space before a number', ' 5'],
  ['Expenses', 'lowest', 'a space after a number', '5 '],
  ['Expenses', 'lowest', 'a line feed after a number', '5\n'],
  ['Expenses', 'lowest', 'full-width digits', '１２'],
  ['Expenses', 'highest', 'letters', 'abc'],
  ['Expenses', 'highest', 'a minus sign', '-5'],
  ['Expenses', 'highest', 'a comma', '1,000'],
  ['Brisbane', 'lowest', 'letters', 'abc'],
  ['Brisbane', 'highest', 'an exponent', '1e3'],
];

test.each(NOT_NUMBERS)(
  '[LEDGER-422.1] shows %s with no filter when the %s amount its stored filter has is a text with %s',
  async (list, side, _what, text) => {
    const file = withStored(await taylorsFile(), list, {
      filter: filterText({ [side === 'lowest' ? 'min' : 'max']: text }),
    });

    await importOnSamsPhone(file);

    await show(list);
    await expectNoFilter(list, cardsOf(list));
  },
);

test('[LEDGER-422.1] keeps none of the stored conditions when the highest amount is no number, and writes nothing for the stored text', async () => {
  const filter = filterText({
    categories: ['Shopping'],
    min: '10',
    max: 'abc',
  });
  const app = await importOnSamsPhone(
    withStored(await taylorsFile(), 'Expenses', { filter }),
  );

  await expectNoFilter('Expenses', EVERY_CARD);

  expect((await exportedFor(app, 'Expenses')).filter).toBe(filter);
});

/** A saved filter of `list` whose lowest or highest amount is no number as the app stores it, stored between Big and Small. */
const SAVED_NOT_NUMBERS: [list: List, what: string, conditions: Conditions][] =
  [
    ['Expenses', 'a lowest amount of letters', { min: 'abc' }],
    ['Expenses', 'a highest amount with an exponent', { max: '1e3' }],
    [
      'Expenses',
      'a category and a lowest amount with a space before it',
      { categories: ['Shopping'], min: ' 5' },
    ],
    ['Brisbane', 'a highest amount with a minus sign', { max: '-5' }],
  ];

test.each(SAVED_NOT_NUMBERS)(
  '[LEDGER-422.1] leaves out of the SAVED FILTERS of %s one with %s, and lists the saved filters around it',
  async (list, _what, conditions) => {
    const bad = savedText('Bad', filterText(conditions));
    const file = withStored(await taylorsFile(), list, {
      saved: `[${BIG},${bad},${SMALL}]`,
    });

    await importOnSamsPhone(file);

    await show(list);
    await expectSavedOnly(['Big', 'Small'], list);
    expect(deletableFilters()).toEqual(['Big', 'Small']);
  },
);

test('[LEDGER-422.1] [LEDGER-142.1] saves an expense added while the expense list has a stored filter whose lowest amount is no number, and leaves what is stored as it is', async () => {
  // Read as the text holds it, "1e3" as a lowest amount would hide Hotel, and the add would clear it.
  const filter = filterText({ min: '1e3' });
  const app = await importOnSamsPhone(
    withStored(await taylorsFile(), 'Expenses', { filter }),
  );

  await addHotel();

  await expectNoFilter('Expenses', ['Hotel', ...EVERY_CARD]);
  expect((await exportedFor(app, 'Expenses')).filter).toBe(filter);
});

/** Amounts in the form the app stores them, with the Amount capsule and the cards the expense list shows for each. */
const STORED_NUMBERS: [
  what: string,
  conditions: Conditions,
  capsule: string,
  titles: string[],
][] = [
  ['a lowest amount of zero', { min: '0' }, '0 or more', EVERY_CARD],
  [
    'a lowest amount with a zero in front',
    { min: '025' },
    '025 or more',
    ['Dinner'],
  ],
  [
    'a lowest amount that ends in a point',
    { min: '25.' },
    '25. or more',
    ['Dinner'],
  ],
  [
    'a highest amount that starts with a point',
    { max: '.5' },
    '.5 or less',
    [],
  ],
  [
    'a lowest amount above the highest',
    { min: '50', max: '10' },
    '50 – 10',
    [],
  ],
];

test.each(STORED_NUMBERS)(
  '[LEDGER-422.1] [LEDGER-140.3] uses a stored filter with %s',
  async (_what, conditions, capsule, titles) => {
    // Passes before LEDGER-422.1 is built, and must still pass: each is a number as the app
    // stores one, whatever number it is.
    const file = withStored(await taylorsFile(), 'Expenses', {
      filter: filterText(conditions),
    });

    await importOnSamsPhone(file);

    expect(screen.queryByText(READ_ERROR)).toBeNull();
    expect(filtersAction('Expenses').name).toBe('Filters, on');
    expect(capsuleTexts(expensesRoot())).toEqual([
      'Category',
      'Ledger',
      'Paid by Me',
      capsule,
      'Store',
    ]);
    expect(cardTitles()).toEqual(titles);
  },
);

// A choice listed twice in a selection (LEDGER-423.1)

/** Shoes is the one expense of Shopping, and no expense is of Travel, a category the personal space has. */
const TWO_CATEGORIES = ['Shopping', 'Travel'];

test('[LEDGER-423.1] [LEDGER-131.2] shows the expense list with no filter after importing a file whose stored filter lists a category twice under Category', async () => {
  const file = withStored(await taylorsFile(), 'Expenses', {
    filter: filterText({ categories: ['Shopping', 'Shopping'] }),
  });

  await importOnSamsPhone(file);

  await expectNoFilter('Expenses', EVERY_CARD);
  await openFilters('Expenses');
  expect(hasSavedSection()).toBe(false);
});

/** Conditions stored for `list` that list a choice twice in a selection. */
const LISTED_TWICE: [
  list: List,
  what: string,
  conditions: (ids: Ids) => Conditions,
][] = [
  [
    'Expenses',
    'the personal space twice under Ledger',
    ({ personal }) => ({ ledgers: [personal, personal] }),
  ],
  [
    'Expenses',
    'the personal space, a group and the personal space again under Ledger',
    ({ personal, brisbane }) => ({ ledgers: [personal, brisbane, personal] }),
  ],
  [
    'Expenses',
    'a category, another and the first again under Category',
    () => ({ categories: [...TWO_CATEGORIES, 'Shopping'] }),
  ],
  [
    'Brisbane',
    'a payer twice under Paid by',
    ({ casey }) => ({ payers: [casey, casey] }),
  ],
];

test.each(LISTED_TWICE)(
  '[LEDGER-423.1] shows %s with no filter when its stored filter lists %s',
  async (list, _what, conditions) => {
    const source = await taylorsFile();
    const file = withStored(source, list, {
      filter: filterText(conditions(idsIn(source))),
    });

    await importOnSamsPhone(file);

    await show(list);
    await expectNoFilter(list, cardsOf(list));
  },
);

test('[LEDGER-423.1] keeps none of the stored conditions when a category is listed twice under Category, and writes nothing for the stored text', async () => {
  const filter = filterText({
    categories: ['Shopping', 'Shopping'],
    min: '25',
  });
  const app = await importOnSamsPhone(
    withStored(await taylorsFile(), 'Expenses', { filter }),
  );

  await expectNoFilter('Expenses', EVERY_CARD);

  expect((await exportedFor(app, 'Expenses')).filter).toBe(filter);
});

test('[LEDGER-423.1] [LEDGER-143.5] [LEDGER-144.1] does not take a stored filter that lists one category twice as a saved filter of two categories', async () => {
  const file = withStored(await taylorsFile(), 'Expenses', {
    filter: filterText({ categories: ['Shopping', 'Shopping'] }),
    saved: `[${savedText('Two', filterText({ categories: TWO_CATEGORIES }))}]`,
  });

  await importOnSamsPhone(file);

  await expectSavedOnly(['Two']);
  expect(filtersButton(FILTER_SAVED)).toBeUndefined();
  expect(filtersButtonEnabled(SAVE_FILTER)).toBe(false);
});

test('[LEDGER-423.1] [LEDGER-143.5] offers to save a filter of two categories though a stored saved filter lists one of them twice', async () => {
  const file = withStored(await taylorsFile(), 'Expenses', {
    filter: filterText({ categories: TWO_CATEGORIES }),
    saved: `[${savedText('Dup', filterText({ categories: ['Shopping', 'Shopping'] }))}]`,
  });

  await importOnSamsPhone(file);

  expect(screen.queryByText(READ_ERROR)).toBeNull();
  expect(capsuleTexts(expensesRoot())).toEqual([
    '2 Categories',
    'Ledger',
    'Paid by Me',
    'Amount',
    'Store',
  ]);
  expect(cardTitles()).toEqual(['Shoes']);
  await openFilters('Expenses');
  expect(hasSavedSection()).toBe(false);
  expect(filtersButton(FILTER_SAVED)).toBeUndefined();
  expect(filtersButtonEnabled(SAVE_FILTER)).toBe(true);
});

/** A saved filter of `list` whose conditions list a choice twice, stored between Big and Small. */
const SAVED_LISTED_TWICE: [
  list: List,
  what: string,
  conditions: (ids: Ids) => Conditions,
][] = [
  [
    'Expenses',
    'a category twice under Category',
    () => ({ categories: ['Shopping', 'Shopping'] }),
  ],
  [
    'Expenses',
    'the personal space twice under Ledger',
    ({ personal }) => ({ ledgers: [personal, personal] }),
  ],
  [
    'Brisbane',
    'a payer twice under Paid by',
    ({ casey }) => ({ payers: [casey, casey] }),
  ],
];

test.each(SAVED_LISTED_TWICE)(
  '[LEDGER-423.1] leaves out of the SAVED FILTERS of %s one that lists %s, and lists the saved filters around it',
  async (list, _what, conditions) => {
    const source = await taylorsFile();
    const bad = savedText('Bad', filterText(conditions(idsIn(source))));
    const file = withStored(source, list, {
      saved: `[${BIG},${bad},${SMALL}]`,
    });

    await importOnSamsPhone(file);

    await show(list);
    await expectSavedOnly(['Big', 'Small'], list);
    expect(deletableFilters()).toEqual(['Big', 'Small']);
  },
);

test('[LEDGER-423.1] [LEDGER-142.1] saves an expense added while the expense list has a stored filter that lists a category twice, and leaves what is stored as it is', async () => {
  // Read as the text holds it, Shopping under Category would hide Hotel, and the add would clear it.
  const filter = filterText({ categories: ['Shopping', 'Shopping'] });
  const app = await importOnSamsPhone(
    withStored(await taylorsFile(), 'Expenses', { filter }),
  );

  await addHotel();

  await expectNoFilter('Expenses', ['Hotel', ...EVERY_CARD]);
  expect((await exportedFor(app, 'Expenses')).filter).toBe(filter);
});

/** Selections that list each choice once, with the capsules and the cards the expense list shows for each. */
const LISTED_ONCE: [
  what: string,
  conditions: (ids: Ids) => Conditions,
  capsules: string[],
  titles: string[],
][] = [
  [
    'two categories under Category',
    () => ({ categories: TWO_CATEGORIES }),
    ['2 Categories', 'Ledger', 'Paid by Me', 'Amount', 'Store'],
    ['Shoes'],
  ],
  [
    'the personal space and a group under Ledger',
    ({ personal, brisbane }) => ({ ledgers: [personal, brisbane] }),
    ['Category', '2 Ledgers', 'Paid by Me', 'Amount', 'Store'],
    EVERY_CARD,
  ],
];

test.each(LISTED_ONCE)(
  '[LEDGER-423.1] [LEDGER-140.3] uses a stored filter that lists %s, each once',
  async (_what, conditions, capsules, titles) => {
    // Passes before LEDGER-423.1 is built, and must still pass: two choices that differ are
    // two options.
    const source = await taylorsFile();
    const file = withStored(source, 'Expenses', {
      filter: filterText(conditions(idsIn(source))),
    });

    await importOnSamsPhone(file);

    expect(screen.queryByText(READ_ERROR)).toBeNull();
    expect(filtersAction('Expenses').name).toBe('Filters, on');
    expect(capsuleTexts(expensesRoot())).toEqual(capsules);
    expect(cardTitles()).toEqual(titles);
  },
);

/** Two choices under Category that differ only in case. */
const CASES = filterText({ categories: ['Shopping', 'shopping'] });

test('[LEDGER-423.1] [LEDGER-140.3] uses a stored filter whose two choices under Category differ only in case', async () => {
  // Passes before LEDGER-423.1 is built, and must still pass: the same choice is exactly the
  // same text, so neither is listed twice.
  const file = withStored(await taylorsFile(), 'Expenses', { filter: CASES });

  await importOnSamsPhone(file);

  expect(screen.queryByText(READ_ERROR)).toBeNull();
  expect(filtersAction('Expenses').name).toBe('Filters, on');
  expect(capsuleRow(expensesRoot())).toBeDefined();
  expect(cardTitles()).toEqual(['Shoes']);
});

test('[LEDGER-423.1] [LEDGER-144.1] lists a saved filter whose two choices under Category differ only in case', async () => {
  // Passes before LEDGER-423.1 is built, and must still pass.
  const file = withStored(await taylorsFile(), 'Expenses', {
    saved: `[${BIG},${savedText('Two', CASES)},${SMALL}]`,
  });

  await importOnSamsPhone(file);

  await expectSavedOnly(['Big', 'Two', 'Small']);
  expect(deletableFilters()).toEqual(['Big', 'Two', 'Small']);
});

// NUL in a text of the conditions (LEDGER-424.1). JSON.stringify writes a NUL as the escape
// \u0000, six characters and no NUL among the file's bytes, so the import takes the file.

const NUL = '\u0000';

test('[LEDGER-424.1] shows the expense list with no filter after importing a file whose stored filter has NUL in its currency', async () => {
  const filter = filterText({ currency: `USD${NUL}x` });
  expect(filter).toContain('"currency":"USD\\u0000x"');
  expect(filter).not.toContain(NUL);
  const file = withStored(await taylorsFile(), 'Expenses', { filter });

  await importOnSamsPhone(file);

  await expectNoFilter('Expenses', EVERY_CARD);
  await openFilters('Expenses');
  expect(hasSavedSection()).toBe(false);
});

/** Conditions stored for `list` with NUL in a text. */
const WITH_NUL: [
  list: List,
  what: string,
  conditions: (ids: Ids) => Conditions,
][] = [
  ['Expenses', 'NUL after its currency', () => ({ currency: `USD${NUL}` })],
  ['Expenses', 'NUL before its currency', () => ({ currency: `${NUL}USD` })],
  ['Expenses', 'only NUL as its currency', () => ({ currency: NUL })],
  [
    'Expenses',
    'NUL in one of two choices under Category',
    // Without Shopping beside it, LEDGER-141.2's drop of a name no category has leaves no filter too.
    () => ({ categories: ['Shopping', `Shopping${NUL}x`] }),
  ],
  [
    'Expenses',
    'NUL in a choice under Ledger',
    ({ personal }) => ({ ledgers: [`${personal}${NUL}x`] }),
  ],
  [
    'Brisbane',
    'NUL after a choice under Paid by',
    ({ casey }) => ({ payers: [`${casey}${NUL}`] }),
  ],
  ['Brisbane', 'NUL in its currency', () => ({ currency: `USD${NUL}x` })],
];

test.each(WITH_NUL)(
  '[LEDGER-424.1] shows %s with no filter when its stored filter has %s',
  async (list, _what, conditions) => {
    const source = await taylorsFile();
    const file = withStored(source, list, {
      filter: filterText(conditions(idsIn(source))),
    });

    await importOnSamsPhone(file);

    await show(list);
    await expectNoFilter(list, cardsOf(list));
  },
);

test('[LEDGER-424.1] keeps none of the stored conditions when a choice under Category has NUL, and writes nothing for the stored text', async () => {
  const filter = filterText({ categories: [`Shopping${NUL}x`], min: '25' });
  const app = await importOnSamsPhone(
    withStored(await taylorsFile(), 'Expenses', { filter }),
  );

  await expectNoFilter('Expenses', EVERY_CARD);

  expect((await exportedFor(app, 'Expenses')).filter).toBe(filter);
});

/** A saved filter of `list` with NUL in a text of its conditions, stored between Big and Small. */
const SAVED_WITH_NUL: [
  list: List,
  what: string,
  conditions: (ids: Ids) => Conditions,
][] = [
  ['Expenses', 'NUL in its currency', () => ({ currency: `USD${NUL}x` })],
  [
    'Expenses',
    'NUL in a choice under Category',
    () => ({ categories: [`Shopping${NUL}x`] }),
  ],
  [
    'Brisbane',
    'NUL after a choice under Paid by',
    ({ casey }) => ({ payers: [`${casey}${NUL}`] }),
  ],
];

test.each(SAVED_WITH_NUL)(
  '[LEDGER-424.1] leaves out of the SAVED FILTERS of %s one with %s, and lists the saved filters around it',
  async (list, _what, conditions) => {
    const source = await taylorsFile();
    const bad = savedText('Bad', filterText(conditions(idsIn(source))));
    const file = withStored(source, list, {
      saved: `[${BIG},${bad},${SMALL}]`,
    });

    await importOnSamsPhone(file);

    await show(list);
    await expectSavedOnly(['Big', 'Small'], list);
    expect(deletableFilters()).toEqual(['Big', 'Small']);
  },
);

test('[LEDGER-424.1] [LEDGER-142.1] saves an expense added while the expense list has a stored filter with NUL in its currency, and leaves what is stored as it is', async () => {
  // Read as the text holds it, the currency is a filter: where it hides Hotel, the add would clear it.
  const filter = filterText({ currency: `USD${NUL}x` });
  const app = await importOnSamsPhone(
    withStored(await taylorsFile(), 'Expenses', { filter }),
  );

  await addHotel();

  await expectNoFilter('Expenses', ['Hotel', ...EVERY_CARD]);
  expect((await exportedFor(app, 'Expenses')).filter).toBe(filter);
});

test('[LEDGER-422.1] [LEDGER-424.1] shows the expense list with no filter when the lowest amount its stored filter has is a number followed by NUL', async () => {
  const file = withStored(await taylorsFile(), 'Expenses', {
    filter: filterText({ min: `5${NUL}` }),
  });

  await importOnSamsPhone(file);

  await expectNoFilter('Expenses', EVERY_CARD);
});

/** Currencies with no NUL, as the stored text writes them, with the currency capsule and the cards the expense list shows for each. */
const WITHOUT_NUL: [
  what: string,
  written: string,
  capsule: string,
  titles: string[],
][] = [
  ['its first letter as an escape', '\\u0055SD', 'USD', EVERY_CARD],
  ['the character U+0001 after it', 'USD\\u0001', 'USD\u0001', []],
];

test.each(WITHOUT_NUL)(
  '[LEDGER-424.1] [LEDGER-140.3] uses a stored filter whose currency is written with %s',
  async (_what, written, capsule, titles) => {
    // Passes before LEDGER-424.1 is built, and must still pass: only NUL counts, not an
    // escape in the stored text or another control character.
    const filter = filterText({ currency: 'USD' }).replace(
      '"currency":"USD"',
      `"currency":"${written}"`,
    );
    expect(JSON.parse(filter).currency).toBe(capsule);
    const file = withStored(await taylorsFile(), 'Expenses', { filter });

    await importOnSamsPhone(file);

    expect(screen.queryByText(READ_ERROR)).toBeNull();
    expect(filtersAction('Expenses').name).toBe('Filters, on');
    // Escape SOH on both sides so a failed comparison keeps the JUnit XML valid.
    const expected = [
      'Category',
      'Ledger',
      'Paid by Me',
      'Amount',
      capsule,
      'Store',
    ];
    expect(JSON.stringify(capsuleTexts(expensesRoot()))).toBe(
      JSON.stringify(expected),
    );
    expect(cardTitles()).toEqual(titles);
  },
);

// Saved filters stored under one name (LEDGER-425.1)

/** A second Big, stored after the first: 10 to 20, which leaves Taxi, 15.00 of it Taylor's, and Shoes on the expense list. */
const BIG_AGAIN = savedText('Big', filterText({ min: '10', max: '20' }));
const BIG_TWICE = `[${BIG},${SMALL},${BIG_AGAIN}]`;

test('[LEDGER-425.1] [LEDGER-144.1] [LEDGER-133.3] lists once a name that two stored saved filters have, and applies the conditions of the one stored last', async () => {
  const file = withStored(await taylorsFile(), 'Expenses', {
    saved: BIG_TWICE,
  });

  await importOnSamsPhone(file);

  await expectSavedOnly(['Small', 'Big']);
  expect(deletableFilters()).toEqual(['Small', 'Big']);

  await applySaved('Big');
  expect(capsuleTexts(expensesRoot())).toEqual([
    'Category',
    'Ledger',
    'Paid by Me',
    '10 – 20',
    'Store',
  ]);
  expect(cardTitles()).toEqual(['Taxi', 'Shoes']);
  await openFilters('Expenses');
  expect(savedFilters()).toEqual([
    ['Small', false],
    ['Big', true],
  ]);
  expect(filtersButton(FILTER_SAVED)).toBeDefined();
});

test('[LEDGER-425.1] [LEDGER-143.5] [LEDGER-144.1] offers to save a filter that has the conditions of the saved filter left out, and marks none', async () => {
  const file = withStored(await taylorsFile(), 'Expenses', {
    filter: filterText({ min: '25' }),
    saved: BIG_TWICE,
  });

  await importOnSamsPhone(file);

  expect(screen.queryByText(READ_ERROR)).toBeNull();
  expect(cardTitles()).toEqual(['Dinner']);
  await openFilters('Expenses');
  expect(savedFilters()).toEqual([
    ['Small', false],
    ['Big', false],
  ]);
  expect(filtersButton(FILTER_SAVED)).toBeUndefined();
  expect(filtersButtonEnabled(SAVE_FILTER)).toBe(true);
});

test('[LEDGER-425.1] [LEDGER-144.1] deletes the saved filter listed under a name stored twice, and stores only the ones still listed', async () => {
  const file = withStored(await taylorsFile(), 'Expenses', {
    saved: BIG_TWICE,
  });
  const app = await importOnSamsPhone(file);
  await expectSavedOnly(['Small', 'Big']);

  await pressDeleteSaved('Big');
  expect(alertTitles()).toEqual([REPLACE, 'Delete “Big”?']);
  await pressAlertButton('Delete');

  expect(savedNames()).toEqual(['Small']);
  expect(alertTitles()).toEqual([REPLACE, 'Delete “Big”?']);
  await closeFilters();
  expect(JSON.parse((await exportedFor(app, 'Expenses')).saved)).toEqual([
    { name: 'Small', filter: { ...OFF, max: '9' } },
  ]);
});

test('[LEDGER-425.1] [LEDGER-143.5] replaces the saved filter listed under a name stored twice when a filter is saved under that name', async () => {
  const file = withStored(await taylorsFile(), 'Expenses', {
    saved: BIG_TWICE,
  });
  const app = await importOnSamsPhone(file);
  await expectSavedOnly(['Small', 'Big']);

  await typeAmount('Lowest amount', '5');
  await pressInFilters(SAVE_FILTER);
  await prompts.answer('Save', 'Big');

  expect(savedFilters()).toEqual([
    ['Small', false],
    ['Big', true],
  ]);
  await closeFilters();
  expect(JSON.parse((await exportedFor(app, 'Expenses')).saved)).toEqual([
    { name: 'Small', filter: { ...OFF, max: '9' } },
    { name: 'Big', filter: { ...OFF, min: '5' } },
  ]);
});

test('[LEDGER-425.1] [LEDGER-417.2] [LEDGER-144.1] lists the last stored of a name in its own place, before a name stored after it, and stores only the ones listed when that other name is deleted', async () => {
  const file = withStored(await taylorsFile(), 'Expenses', {
    saved: `[${BIG},${BIG_AGAIN},${SMALL}]`,
  });
  const app = await importOnSamsPhone(file);
  await expectSavedOnly(['Big', 'Small']);

  await pressDeleteSaved('Small');
  expect(alertTitles()).toEqual([REPLACE, 'Delete “Small”?']);
  await pressAlertButton('Delete');

  expect(savedNames()).toEqual(['Big']);
  await closeFilters();
  expect(JSON.parse((await exportedFor(app, 'Expenses')).saved)).toEqual([
    { name: 'Big', filter: { ...OFF, min: '10', max: '20' } },
  ]);
});

test('[LEDGER-425.1] [LEDGER-141.2] writes nothing for a saved filter left out because its name is stored again, though it has a category that no longer exists', async () => {
  const saved = `[${savedText(
    'Big',
    filterText({ categories: ['Nope'], min: '25' }),
  )},${SMALL},${BIG_AGAIN}]`;
  const file = withStored(await taylorsFile(), 'Expenses', { saved });
  const app = await importOnSamsPhone(file);

  await expectSavedOnly(['Small', 'Big']);
  await closeFilters();

  expect((await exportedFor(app, 'Expenses')).saved).toBe(saved);
});

test("[LEDGER-425.1] [LEDGER-144.1] [LEDGER-133.3] lists once a name that three saved filters stored for a group's screen have, and applies the conditions of the one stored last", async () => {
  // On Brisbane's screen a card shows the whole amount: Dinner is 60.00 and Taxi 30.00. Of
  // the three, only 40 or less leaves Taxi alone.
  const saved = `[${BIG},${savedText('Big', filterText({ min: '50' }))},${SMALL},${savedText('Big', filterText({ max: '40' }))}]`;
  const file = withStored(await taylorsFile(), 'Brisbane', { saved });

  await importOnSamsPhone(file);

  await openBrisbane();
  await expectSavedOnly(['Small', 'Big'], 'Brisbane');
  await applySaved('Big');
  expect(capsuleTexts(screenOf('Brisbane'))).toEqual([
    'Category',
    'Paid by',
    '40 or less',
    'Store',
  ]);
  expect(groupCardTitles('Brisbane')).toEqual(['Taxi']);
});

/** Saved filters of the expense list in which Big, 25 or more, shares its name only with one left out for another reason. */
const LEFT_OUT_FOR_ANOTHER_REASON: [what: string, saved: string][] = [
  [
    'after it, one with conditions that are a number',
    `[${BIG},${SMALL},${savedText('Big', '7')}]`,
  ],
  [
    'after it, one whose lowest amount is no number',
    `[${BIG},${SMALL},${savedText('Big', filterText({ min: 'abc' }))}]`,
  ],
  [
    'after it, one whose name has a space at each end',
    `[${BIG},${SMALL},${savedText(' Big ', MIN_10)}]`,
  ],
  [
    'before it, one with conditions that are a number',
    `[${savedText('Big', '7')},${BIG},${SMALL}]`,
  ],
];

test.each(LEFT_OUT_FOR_ANOTHER_REASON)(
  '[LEDGER-425.1] [LEDGER-417.2] [LEDGER-133.3] lists a saved filter though the same name is stored again, %s',
  async (_what, saved) => {
    const file = withStored(await taylorsFile(), 'Expenses', { saved });

    await importOnSamsPhone(file);

    await expectSavedOnly(['Big', 'Small']);
    await applySaved('Big');
    expect(capsuleTexts(expensesRoot())).toEqual([
      'Category',
      'Ledger',
      'Paid by Me',
      '25 or more',
      'Store',
    ]);
    expect(cardTitles()).toEqual(['Dinner']);
  },
);

test('[LEDGER-425.1] writes nothing for a saved filter left out because its name is stored again: the next export holds the text as it was imported', async () => {
  const file = withStored(await taylorsFile(), 'Expenses', {
    saved: BIG_TWICE,
  });
  let app = await importOnSamsPhone(file);
  await expectSavedOnly(['Small', 'Big']);
  await closeFilters();

  app = await relaunch(app);
  await expectSavedOnly(['Small', 'Big']);
  await closeFilters();
  expect(alertTitles()).toEqual([REPLACE]);

  expect((await exportedFor(app, 'Expenses')).saved).toBe(BIG_TWICE);
});

test('[LEDGER-425.1] [LEDGER-144.1] [LEDGER-133.3] lists, applies and deletes each of two stored saved filters whose names differ only in case', async () => {
  // Passes before LEDGER-425.1 is built, and must still pass: exactly the same name is the
  // same text, and these are two names.
  const file = withStored(await taylorsFile(), 'Expenses', {
    saved: `[${BIG},${savedText('big', filterText({ max: '9' }))}]`,
  });

  await importOnSamsPhone(file);

  await expectSavedOnly(['Big', 'big']);
  await applySaved('big');
  expect(capsuleTexts(expensesRoot())).toEqual([
    'Category',
    'Ledger',
    'Paid by Me',
    '9 or less',
    'Store',
  ]);
  expect(cardTitles()).toEqual(['Coffee run']);

  await openFilters('Expenses');
  await pressDeleteSaved('big');
  await pressAlertButton('Delete');
  expect(savedNames()).toEqual(['Big']);
});

// Save Filter starts from the capsule texts. Currency may hold controls
// other than NUL (LEDGER-424.1), even though a user cannot type a currency.
test('[LEDGER-426.1] [LEDGER-143.5] suggests a name without SOH on a group and saves it with the original Currency', async () => {
  const currency = 'Ash\u0001Elm';
  const filter = filterText({ currency });
  const file = withStored(await taylorsFile(), 'Brisbane', { filter });
  const app = await importOnSamsPhone(file);
  await openBrisbane();
  await openFilters('Brisbane');
  await pressInFilters(SAVE_FILTER);
  expect(prompts.suggested()).toBe('AshElm');

  await prompts.answer('Save', prompts.suggested());
  expect(savedFilters()).toEqual([['AshElm', true]]);
  await closeFilters();
  // Keep SOH escaped in JUnit failure messages.
  const lastTwo = capsuleTexts(rootOf('Brisbane')).slice(-2);
  expect(JSON.stringify(lastTwo)).toBe(JSON.stringify([currency, 'Store']));
  const stored = await exportedFor(app, 'Brisbane');
  expect(stored.filter).toBe(filter);
  expect(JSON.parse(stored.saved)).toEqual([
    { name: 'AshElm', filter: { ...OFF, currency } },
  ]);
});

test('[LEDGER-426.1] [LEDGER-427.1] starts with an empty name when only a control is suggested, leaving the imported filter alone', async () => {
  const filter = filterText({ currency: '\u0001' });
  const file = withStored(await taylorsFile(), 'Expenses', { filter });
  const app = await importOnSamsPhone(file);
  await openFilters('Expenses');
  await pressInFilters(SAVE_FILTER);
  expect(prompts.suggested()).toBe('');

  await prompts.answer('Save', prompts.suggested());
  expect(hasSavedSection()).toBe(false);
  expect(filtersButtonEnabled(SAVE_FILTER)).toBe(true);
  await closeFilters();
  expect(await exportedFor(app, 'Expenses')).toEqual({ filter, saved: '[]' });
});

test('[LEDGER-426.1] removes controls and unpaired surrogates from the suggestion and keeps the other characters in order', async () => {
  const currency =
    '\ud800灣\t\n\r\u001f \u007f👩‍💻\u0080  e\u0301\u0085\u009f\u2028A\u2029B\udc00';
  const filter = filterText({ paidByMe: true, min: '7', currency });
  const file = withStored(await taylorsFile(), 'Expenses', { filter });
  const app = await importOnSamsPhone(file);
  await openFilters('Expenses');
  await pressInFilters(SAVE_FILTER);
  expect(prompts.suggested()).toBe(
    'Paid by Me, 7 or more, 灣 👩‍💻  e\u0301\u2028A\u2029B',
  );
  await prompts.answer('Cancel');
  await closeFilters();
  expect(await exportedFor(app, 'Expenses')).toEqual({ filter, saved: '[]' });
});

test('[LEDGER-427.1] a blank submission cannot replace a previously saved name consisting of NUL', async () => {
  const filter = filterText({ min: '7' });
  const saved = `[${savedText('\u0000', MIN_10)}]`;
  const file = withStored(await taylorsFile(), 'Brisbane', { filter, saved });
  const app = await importOnSamsPhone(file);
  await openBrisbane();
  await openFilters('Brisbane');
  await pressInFilters(SAVE_FILTER);
  await prompts.answer('Save', '\u0000');
  expect(filtersButtonEnabled(SAVE_FILTER)).toBe(true);
  await closeFilters();
  expect(await exportedFor(app, 'Brisbane')).toEqual({ filter, saved });
});

// The screen helpers collapse whitespace. Check exact text in the export.
const ordinaryName = '灣 👩‍💻  e\u0301\u2028A\u2029B\\u0000';
const pine = { name: 'Pine', filter: { ...OFF, min: '11' } };
const embeddedOak = { name: 'Pine\u0000Oak', filter: { ...OFF, min: '25' } };
const onlyNul = { name: '\u0000', filter: { ...OFF, min: '33' } };
const joinedOak = { name: 'PineOak', filter: { ...OFF, min: '55' } };
const lowerOak = { name: 'pineOak', filter: { ...OFF, min: '40' } };

test.each([
  ['[LEDGER-143.5]', 'ordinary text', '  ' + ordinaryName + '  ', ordinaryName],
  [
    '[LEDGER-429.1]',
    'NUL in several places',
    '\u0000 Pine\u0000O\u0000ak \u0000',
    'PineOak',
  ],
  [
    '[LEDGER-429.1]',
    'an embedded NUL as in an existing name',
    'Pine\u0000Oak',
    'PineOak',
  ],
  [
    '[LEDGER-429.1]',
    'controls and isolated surrogates',
    '\ud800灣\t \n👩‍💻 \u001f\r e\u0301\u007f\u0085\u2028A\u009f\u2029B\\u0000\udc00',
    ordinaryName,
  ],
])(
  '%s saves a new name from %s and preserves the existing saved names in an export',
  async (_requirement, _what, text, expected) => {
    const filter = filterText({ min: '7' });
    const earlier = [pine, embeddedOak, onlyNul];
    const file = withStored(await taylorsFile(), 'Expenses', {
      filter,
      saved: JSON.stringify(earlier),
    });
    const app = await importOnSamsPhone(file);
    await openFilters('Expenses');
    await pressInFilters(SAVE_FILTER);
    await prompts.answer('Save', text);
    await closeFilters();

    const stored = await exportedFor(app, 'Expenses');
    expect(JSON.parse(stored.saved)).toEqual([
      ...earlier,
      { name: expected, filter: { ...OFF, min: '7' } },
    ]);
    expect(stored.filter).toBe(filter);
  },
);

test('[LEDGER-143.5] [LEDGER-144.1] saving as PineOak replaces only that exact name when an imported name has NUL between Pine and Oak', async () => {
  const file = withStored(await taylorsFile(), 'Expenses', {
    filter: filterText({ min: '7' }),
    saved: JSON.stringify([joinedOak, pine, embeddedOak]),
  });
  const app = await importOnSamsPhone(file);
  await openFilters('Expenses');
  await pressInFilters(SAVE_FILTER);
  await prompts.answer('Save', ' PineOak ');
  expect(prompts.count()).toBe(1);
  expect(alertTitles()).toEqual([REPLACE]);
  await closeFilters();
  expect(JSON.parse((await exportedFor(app, 'Expenses')).saved)).toEqual([
    pine,
    embeddedOak,
    { name: 'PineOak', filter: { ...OFF, min: '7' } },
  ]);
});

// The text returned by Save can be the full name of one imported filter
// while the name to save is that of a different filter on the same list.
test.each([
  {
    list: 'Expenses',
    result:
      'replaces PineOak even when the submitted text matches the name with NUL',
    before: [joinedOak, pine, embeddedOak, lowerOak],
    text: 'Pine\u0000Oak',
    kept: [pine, embeddedOak, lowerOak],
    name: 'PineOak',
  },
  {
    list: 'Brisbane',
    result:
      'replaces PineOak when the name matches only after removing controls and trimming',
    before: [joinedOak, pine],
    text: '\u0001 Pine\u0080Oak \u009f',
    kept: [pine],
    name: 'PineOak',
  },
  {
    list: 'Expenses',
    result: 'adds PINEOAK when the other names differ in case',
    before: [joinedOak, lowerOak],
    text: 'PINE\u0000OAK',
    kept: [joinedOak, lowerOak],
    name: 'PINEOAK',
  },
] as const)(
  '[LEDGER-429.1] [LEDGER-143.5] [LEDGER-144.1] one tap on Save on $list $result',
  async ({ list, before, text, kept, name }) => {
    const other = list === 'Expenses' ? 'Brisbane' : 'Expenses';
    const filter = filterText({ min: '7' });
    const file = withStored(await taylorsFile(), list, {
      filter,
      saved: JSON.stringify(before),
    });
    const untouched = {
      filter: filterText({ max: '90' }),
      saved: JSON.stringify([
        embeddedOak,
        { name, filter: { ...OFF, min: '66' } },
      ]),
    };
    let app = await importOnSamsPhone(withStored(file, other, untouched));
    await show(list);
    await openFilters(list);
    expect(savedFilters()).toEqual(before.map((item) => [item.name, false]));
    expect(prompts.count()).toBe(0);
    await pressInFilters(SAVE_FILTER);
    expect(prompts.count()).toBe(1);
    expect(prompts.suggested()).toBe('7 or more');
    await prompts.answer('Save', text);

    // Replace All Data? belongs to the import. No second prompt or alert
    // was answered to make this save take effect.
    expect(prompts.count()).toBe(1);
    expect(alertTitles()).toEqual([REPLACE]);
    const rows = [...kept.map((item) => [item.name, false]), [name, true]];
    expect(savedFilters()).toEqual(rows);
    expect(amountTexts()).toEqual(['7', '']);
    await closeFilters();

    app = await relaunch(app);
    await show(list);
    await openFilters(list);
    expect(savedFilters()).toEqual(rows);
    expect(amountTexts()).toEqual(['7', '']);
    await closeFilters();
    await tapTab('Settings');
    const { copy } = await exportData();
    await close(app);
    const stored = storedIn(copy, list);
    expect(stored.filter).toBe(filter);
    expect(JSON.parse(stored.saved)).toEqual([
      ...kept,
      { name, filter: { ...OFF, min: '7' } },
    ]);
    expect(storedIn(copy, other)).toEqual(untouched);
  },
);

test('[LEDGER-417.2] [LEDGER-144.1] a stored name consisting of NUL can still be applied and deleted', async () => {
  const file = withStored(await taylorsFile(), 'Expenses', {
    saved: JSON.stringify([onlyNul, pine]),
  });
  const app = await importOnSamsPhone(file);
  await openFilters('Expenses');
  await applySaved(onlyNul.name);
  await openFilters('Expenses');
  expect(amountTexts()).toEqual(['33', '']);
  expect(alertTitles()).toEqual([REPLACE]);
  await pressDeleteSaved(onlyNul.name);
  expect(alertTitles()).toEqual([REPLACE, 'Delete “\u0000”?']);
  await pressAlertButton('Delete');
  expect(savedNames()).toEqual(['Pine']);
  await closeFilters();

  const stored = await exportedFor(app, 'Expenses');
  expect(JSON.parse(stored.saved)).toEqual([pine]);
  expect(JSON.parse(stored.filter!)).toEqual(onlyNul.filter);
});

// The stored names are distinct. A tap addresses the full name, even where
// the platform draws no glyph for one of its characters.
test.each(['Expenses', 'Brisbane'] as const)(
  '[LEDGER-417.2] [LEDGER-144.1] applies and deletes only the imported name with embedded NUL on %s',
  async (list) => {
    const other = list === 'Brisbane' ? 'Expenses' : 'Brisbane';
    const rows = [
      pine,
      embeddedOak,
      onlyNul,
      { name: 'Ash\u0001Elm', filter: { ...OFF, min: '44' } },
      { name: 'Bay\u0080Sea', filter: { ...OFF, min: '48' } },
      joinedOak,
    ];
    const saved = JSON.stringify(rows);
    const first = withStored(await taylorsFile(), list, { saved });
    let app = await importOnSamsPhone(withStored(first, other, { saved }));
    await show(list);
    await expectSavedOnly(
      rows.map(({ name }) => name),
      list,
    );
    expect(deletableFilters()).toEqual(rows.map(({ name }) => name));
    for (const { name } of rows) {
      expect(drawnTexts(filtersRoot(), name)).toHaveLength(1);
    }
    await applySaved(embeddedOak.name);
    expect(titlesOn(list)).toEqual(
      list === 'Expenses' ? ['Dinner'] : BRISBANE_CARDS,
    );
    await openFilters(list);
    expect(amountTexts()).toEqual(['25', '']);
    expect(alertTitles()).toEqual([REPLACE]);
    await pressDeleteSaved(embeddedOak.name);
    expect(alertTitles()).toEqual([REPLACE, 'Delete “Pine\u0000Oak”?']);
    await pressAlertButton('Delete');
    await closeFilters();

    app = await relaunch(app);
    await show(list);
    await openFilters(list);
    expect(deletableFilters()).toEqual([
      'Pine',
      '\u0000',
      'Ash\u0001Elm',
      'Bay\u0080Sea',
      'PineOak',
    ]);
    expect(amountTexts()).toEqual(['25', '']);
    await closeFilters();
    await tapTab('Settings');
    const { copy } = await exportData();
    await close(app);
    expect(JSON.parse(storedIn(copy, list).saved)).toEqual([
      rows[0],
      ...rows.slice(2),
    ]);
    expect(storedIn(copy, other)).toEqual({ filter: null, saved });
  },
);

// A stored filter with every condition off: in the form the app writes, though the app
// itself stores no text for a list with no filter. Nothing finds a filter to clear in it, so
// the text stays (LEDGER-142.1, LEDGER-352.1, LEDGER-381.1). These pass as the app is.

const ALL_OFF = filterText();

/** Taylor's file with the two repayments, and for Brisbane's screen a stored filter with every condition off. */
async function importAllOffWithRepayments() {
  const file = withStored(await taylorsFileWithRepayments(), 'Brisbane', {
    filter: ALL_OFF,
  });
  const app = await importOnSamsPhone(file);
  await openBrisbane();
  expect(repaymentRowTitles('Brisbane')).toEqual([CASEY_PAID]);
  return app;
}

test('[LEDGER-352.1] leaves a stored filter with every condition off as it is when a repayment is recorded', async () => {
  const app = await importAllOffWithRepayments();

  await recordRepayment('Brisbane', {
    from: 'Casey',
    to: 'Taylor (You)',
    amount: '3',
  });

  await expectRepaymentsOverStored(app, [CASEY_PAID, CASEY_PAID], ALL_OFF);
});

test('[LEDGER-381.1] leaves a stored filter with every condition off as it is when a repayment is restored from Deleted Expenses', async () => {
  const app = await importAllOffWithRepayments();

  await restoreRepayment('Brisbane', YOU_PAID);

  await expectRepaymentsOverStored(app, [YOU_PAID, CASEY_PAID], ALL_OFF);
});

test('[LEDGER-381.1] leaves a stored filter with every condition off as it is when a repayment is restored with Undo', async () => {
  const app = await importAllOffWithRepayments();
  await deleteRepayment('Brisbane', CASEY_PAID);
  expect(repaymentRowTitles('Brisbane')).toEqual([]);
  expect(undoButton('repayment')).not.toBeNull();

  await pressUndo('repayment');

  expect(undoButton('repayment')).toBeNull();
  await expectRepaymentsOverStored(app, [CASEY_PAID], ALL_OFF);
});

test('[LEDGER-142.1] leaves stored filters with every condition off as they are when an expense is added to a group', async () => {
  const file = withStored(
    withStored(await taylorsFile(), 'Expenses', { filter: ALL_OFF }),
    'Brisbane',
    { filter: ALL_OFF },
  );
  const app = await importOnSamsPhone(file);

  await addHotel();

  await expectNoFilter('Expenses', ['Hotel', ...EVERY_CARD]);
  await openBrisbane();
  await expectNoFilter('Brisbane', ['Hotel', ...BRISBANE_CARDS]);
  await goBackFrom('Brisbane');
  await tapTab('Settings');
  const { copy } = await exportData();
  await close(app);
  expect(storedIn(copy, 'Expenses').filter).toBe(ALL_OFF);
  expect(storedIn(copy, 'Brisbane').filter).toBe(ALL_OFF);
});

test('[LEDGER-142.1] leaves stored filters with every condition off as they are when an expense is restored from Trash', async () => {
  const file = withStored(
    withStored(await taylorsFile(), 'Expenses', { filter: ALL_OFF }),
    'Brisbane',
    { filter: ALL_OFF },
  );
  let app = await importOnSamsPhone(file);

  await restoreFromTrash('Lunch');

  expect(alertTitles()).toEqual([REPLACE]);
  await tapTab('Expenses');
  await expectNoFilter('Expenses', [...EVERY_CARD, 'Lunch']);
  await openBrisbane();
  await expectNoFilter('Brisbane', BRISBANE_CARDS);
  // Trash is still open on Settings, so the app is started again to reach Export Data.
  app = await relaunch(app);
  await tapTab('Settings');
  const { copy } = await exportData();
  await close(app);
  expect(storedIn(copy, 'Expenses').filter).toBe(ALL_OFF);
  expect(storedIn(copy, 'Brisbane').filter).toBe(ALL_OFF);
});

// Read the Store key from an actual selection. Only the distinction between
// missing and named stores, and the form of a choice, matter to these files.
let writtenStoreKey: string | undefined;
async function storeKey() {
  if (writtenStoreKey !== undefined) return writtenStoreKey;
  const source = newPhone();
  await writeData(source, TAYLORS_DATA);
  const app = await startOn(source, { url: '/' });
  await openFilters('Expenses');
  expect(conditionRow('Store')).toBe('Store, All');
  await pressInRow('Store', 'No Store');
  await closeFilters();
  const { filter } = await exportedFor(app, 'Expenses');
  const written = JSON.parse(filter!);
  const keys = Object.keys(written).filter((key) => !(key in OFF));
  expect(keys).toHaveLength(1);
  expect(written).toEqual({ ...OFF, [keys[0]]: [null] });
  writtenStoreKey = keys[0];
  return keys[0];
}

test.each(['omitted', 'empty'])(
  '[LEDGER-444.1] Store off (%s) preserves other conditions in both current and saved filters',
  async (form) => {
    const key = form === 'empty' ? await storeKey() : undefined;
    const off = (text: string) =>
      key === undefined ? text : withKey(text, key, []);
    const file = withStored(await taylorsFile(), 'Expenses', {
      filter: off(filterText({ min: '25' })),
      saved: `[${savedText('Small', off(filterText({ max: '9' })))}]`,
    });
    const app = await importOnSamsPhone(file);
    expect(cardTitles()).toEqual(['Dinner']);
    await openFilters('Expenses');
    expect(conditionRow('Store')).toBe('Store, All');
    await applySaved('Small');
    expect(cardTitles()).toEqual(['Coffee run']);
    await setAmounts('Expenses', '1');
    const { filter } = await exportedFor(app, 'Expenses');
    expect(JSON.parse(filter!)).toEqual({ ...OFF, min: '1', max: '9' });
  },
);

test('[LEDGER-444.1] [LEDGER-443.1] missing and literal No Store remain distinct through Replace, applying saved filters and exporting again', async () => {
  const key = await storeKey();
  const source = await taylorsFile();
  const db = new DatabaseSync(source);
  try {
    db.exec(
      "UPDATE expenses SET storeName = 'No Store' WHERE title = 'Coffee run'",
    );
  } finally {
    db.close();
  }
  const missing = withKey(filterText(), key, [null]);
  const named = withKey(filterText(), key, ['No Store']);
  const file = withStored(source, 'Expenses', {
    filter: missing,
    saved: `[${savedText('Named', named)},${savedText('Missing', missing)}]`,
  });
  const app = await importOnSamsPhone(file);
  expect(cardTitles()).toEqual(['Taxi', 'Dinner', 'Shoes']);
  await openFilters('Expenses');
  expect(await rowOptions('Store')).toEqual([
    ['No Store', true],
    ['No Store', false],
  ]);
  await applySaved('Named');
  expect(cardTitles()).toEqual(['Coffee run']);
  await openFilters('Expenses');
  expect(await rowOptions('Store')).toEqual([
    ['No Store', false],
    ['No Store', true],
  ]);
  await closeFilters();
  await tapTab('Settings');
  const { copy } = await exportData();
  await close(app);
  await startOn(phone);
  await importFile(copy);
  expect(cardTitles()).toEqual(['Coffee run']);
  await openFilters('Expenses');
  await applySaved('Missing');
  expect(cardTitles()).toEqual(['Taxi', 'Dinner', 'Shoes']);
});

// Exercise invalid active and saved filters independently so one cannot mask the other.
const BAD_STORES: [string, unknown][] = [
  ['duplicate', ['Elm', 'Elm']],
  ['duplicate missing store', [null, null]],
  ['null instead of list', null],
  ['empty name', ['']],
  ['non-text', [7]],
  ['NUL', ['A\u0000B']],
  ['not a list', 'Elm'],
];

test.each(BAD_STORES)(
  '[LEDGER-444.1] rejects %s in Store in the active filter, including its valid minimum',
  async (_what, stores) => {
    const filter = withKey(filterText({ min: '25' }), await storeKey(), stores);
    const file = withStored(await taylorsFile(), 'Expenses', { filter });
    await importOnSamsPhone(file);
    await expectNoFilter('Expenses', EVERY_CARD);
  },
);

test.each(BAD_STORES)(
  '[LEDGER-444.1] leaves out a saved filter with %s in Store, keeping both neighbours',
  async (_what, stores) => {
    const filter = withKey(filterText({ min: '25' }), await storeKey(), stores);
    const file = withStored(await taylorsFile(), 'Expenses', {
      saved: `[${BIG},${savedText('Bad', filter)},${SMALL}]`,
    });
    await importOnSamsPhone(file);
    await expectSavedOnly(['Big', 'Small']);
  },
);

test('[LEDGER-444.1] [LEDGER-443.1] a stored selection of two unused stores survives alongside another condition', async () => {
  const filter = withKey(filterText({ min: '25' }), await storeKey(), [
    'Elm',
    'ELM',
  ]);
  const file = withStored(await taylorsFile(), 'Expenses', { filter });
  await importOnSamsPhone(file);
  expect(cardTitles()).toEqual([]);
  await openFilters('Expenses');
  expect(conditionRow('Store')).toBe('Store, 2 Stores');
  expect(amountTexts()).toEqual(['25', '']);
});

test('[SHELL-89.1] Export Data leaves out period preferences and Replace keeps this phone’s switches and Payday', async () => {
  const source = newPhone();
  await writeData(source, TAYLORS_DATA);
  const app = await startOn(source);
  const before = dataIn(source.database);
  await setShortcut('Quarter', true);
  await setShortcut('Fortnight', true);
  await setPayday('2026-11-01');
  await setShortcut('Fortnight', false);
  const { copy } = await exportData();
  await close(app);
  expect(tablesIn(dataIn(copy), before)).toEqual(before);

  await writeSamsData(phone);
  await startOn(phone);
  await setShortcut('Quarter', false);
  await setShortcut('Fortnight', true);
  await setPayday('2026-09-25');
  await importFile(copy);
  expect(alertTitles()).toEqual([REPLACE]);
  expect(cardTitles()).toEqual(EVERY_CARD);
  await tapTab('Settings');
  expect(shortcutOn('Quarter')).toBe(false);
  expect(shortcutOn('Fortnight')).toBe(true);
  expect(payday()?.value).toBe('2026-09-25');
});
