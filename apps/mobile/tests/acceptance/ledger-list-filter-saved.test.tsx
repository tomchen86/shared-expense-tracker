import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { ActionSheetIOS } from 'react-native';
import {
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';
import {
  addExpense,
  editCategory,
  nameOf,
  resetPhone,
  restart,
  startExpenses,
  watchAlerts,
} from './ledger-expense-app';
import {
  allowReads,
  asRead,
  cardTitles,
  expensesRoot,
  phoneDatabaseWithReads,
} from './ledger-expense-list-app';
import { chooseSort, sortName } from './ledger-list-find-app';
import {
  REMOVE_FILTERS,
  FILTER_SAVED,
  SAVE_FILTER,
  amountTexts,
  applySaved,
  applySavedFrom,
  capsuleOf,
  capsuleRow,
  capsuleTexts,
  choose,
  removeInFilters,
  conditionRow,
  deletableFilters,
  filtersButton,
  filtersButtonEnabled,
  hasSavedSection,
  inOrder,
  paidByMeCapsuleSelected,
  paidByMeOn,
  deleteSaved,
  pressInFilters,
  pressInRow,
  rowView,
  savedFilterNames,
  savedFilters,
  setAmounts,
  setPaidByMe,
  turnPaidByMe,
  typeAmount,
  watchPrompts,
} from './ledger-list-filter-app';
import {
  chooseLastMonth,
  closeFilters,
  filtersOpen,
  filtersRoot,
  openFilters,
  periodName,
} from './ledger-list-period-app';
import {
  addGroupExpense,
  groupCardTitles,
  startWithGroups,
} from './ledger-group-expense-app';
import { expectOpen, goBackFrom, screenOf } from './group-details-app';
import { groupsRoot, storedGroups } from './groups-app';
import { showGroup } from './group-balances-app';
import { deleteByAction } from './ledger-trash-app';
import { allowWrites, failWrites, settle } from './shell-appearance-app';
import { tapTab } from './shell-tabs-app';
import type { Database } from '../../src/storage';

// Runs on iOS, as ledger-list-filter.test.tsx does. A filter is named in a system prompt
// (LEDGER-143.6): the tests answer it as the system reports the button pressed and the text in
// its field (ledger-list-filter-app).

let mockOpen: () => Promise<Database>;

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () => mockOpen(),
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

jest.mock('expo-haptics', () => ({
  ImpactFeedbackStyle: {
    Light: 'light',
    Medium: 'medium',
    Heavy: 'heavy',
    Soft: 'soft',
    Rigid: 'rigid',
  },
  NotificationFeedbackType: {
    Success: 'success',
    Warning: 'warning',
    Error: 'error',
  },
  impactAsync: jest.fn(async () => undefined),
  notificationAsync: jest.fn(async () => undefined),
  selectionAsync: jest.fn(async () => undefined),
}));

const BRISBANE = { Brisbane: ['Casey', 'Blake'] };
const FOOD = 'Food & Dining';

let directory: string;
let alerts: ReturnType<typeof watchAlerts>;
let prompts: ReturnType<typeof watchPrompts>;

beforeEach(() => {
  jest.clearAllMocks();
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'list-filter-saved-'));
  const file = path.join(directory, 'app.db');
  mockOpen = async () => phoneDatabaseWithReads(file);
  allowWrites();
  allowReads();
  resetPhone();
  alerts = watchAlerts();
  prompts = watchPrompts();
  jest
    .spyOn(ActionSheetIOS, 'showActionSheetWithOptions')
    .mockImplementation(() => undefined);
});

afterEach(() => {
  jest.restoreAllMocks();
  fs.rmSync(directory, { recursive: true, force: true });
});

/** Adds a personal expense titled `title`: 8.75 of Food & Dining today unless told otherwise. */
const spend = (
  title: string,
  { date = '2026-10-30', amount = '8.75', category = FOOD } = {},
) => addExpense({ title, date, amount, category });

/** Shoes and Hat of Shopping, 20.00 and 5.00, Train of Travel and Coffee run of Food & Dining, all today. */
async function startWithShopping() {
  const app = await startExpenses();
  await spend('Shoes', { amount: '20.00', category: 'Shopping' });
  await spend('Hat', { amount: '5.00', category: 'Shopping' });
  await spend('Train', { amount: '30.00', category: 'Travel' });
  await spend('Coffee run');
  return app;
}

/** Presses Save Current Filter… in the open Filters and answers the prompt with Save and `name`. */
async function saveAs(name: string) {
  await pressInFilters(SAVE_FILTER);
  await prompts.answer('Save', name);
}

/** Sets the expense list's filter to Shopping of 10 or more and saves it as Big shopping; leaves Filters open. */
async function saveBigShopping() {
  await choose('Expenses', 'Category', 'Shopping');
  await setAmounts('Expenses', '10');
  await openFilters('Expenses');
  await saveAs('Big shopping');
}

// Saving the filter a list has

test('[LEDGER-143.6] asks for a name in a system prompt titled Save Filter, starting from the texts of the capsules that are on', async () => {
  await startWithShopping();
  await choose('Expenses', 'Category', 'Shopping');
  await turnPaidByMe(true);
  await setAmounts('Expenses', '10');
  await openFilters('Expenses');
  expect(filtersButtonEnabled(SAVE_FILTER)).toBe(true);

  await pressInFilters(SAVE_FILTER);

  expect(prompts.count()).toBe(1);
  expect(prompts.shown()).toEqual([
    'Save Filter',
    'Name this filter to use it again later.',
  ]);
  expect(prompts.buttons()).toEqual(['Cancel', 'Save']);
  expect(prompts.suggested()).toBe('Shopping, Paid by Me, 10 or more');
});

test('[LEDGER-143.6] [LEDGER-144.2] saves the conditions under the name given, without the spaces around it, and then reads Filter Saved', async () => {
  await startWithShopping();
  await choose('Expenses', 'Category', 'Shopping');
  await setAmounts('Expenses', '10');
  await openFilters('Expenses');
  expect(hasSavedSection()).toBe(false);

  await saveAs(' Big shopping ');

  expect(filtersOpen()).toBe(true);
  expect(hasSavedSection()).toBe(true);
  expect(savedFilters()).toEqual([['Big shopping', true]]);
  expect(filtersButton(SAVE_FILTER)).toBeUndefined();
  expect(filtersButton(FILTER_SAVED)).toBeDefined();
  expect(filtersButtonEnabled(FILTER_SAVED)).toBe(false);
});

test('[LEDGER-143.6] offers to save again once a condition differs from every saved filter', async () => {
  await startWithShopping();
  await saveBigShopping();
  expect(filtersButton(FILTER_SAVED)).toBeDefined();

  await typeAmount('Lowest amount', '20');

  expect(filtersButton(FILTER_SAVED)).toBeUndefined();
  expect(filtersButtonEnabled(SAVE_FILTER)).toBe(true);
  expect(savedFilters()).toEqual([['Big shopping', false]]);
});

test('[LEDGER-143.6] [LEDGER-144.2] takes an amount written another way for the same condition while its value is the same', async () => {
  await startWithShopping();
  await setAmounts('Expenses', '10');
  await openFilters('Expenses');
  await saveAs('Ten up');
  expect(savedFilters()).toEqual([['Ten up', true]]);

  await typeAmount('Lowest amount', '10.0');

  expect(filtersButton(SAVE_FILTER)).toBeUndefined();
  expect(filtersButtonEnabled(FILTER_SAVED)).toBe(false);
  expect(filtersButton(FILTER_SAVED)).toBeDefined();
  expect(savedFilters()).toEqual([['Ten up', true]]);

  await typeAmount('Lowest amount', '10.5');
  expect(filtersButtonEnabled(SAVE_FILTER)).toBe(true);
  expect(savedFilters()).toEqual([['Ten up', false]]);
});

test('[LEDGER-143.6] [LEDGER-144.2] replaces the saved filter of the same name, which then comes last', async () => {
  await startWithShopping();
  await saveBigShopping();
  await pressInFilters(REMOVE_FILTERS);
  await typeAmount('Highest amount', '90');
  await saveAs('Cheap');
  expect(savedFilterNames()).toEqual(['Big shopping', 'Cheap']);

  await pressInFilters(REMOVE_FILTERS);
  await pressInRow('Category', 'Travel');
  await saveAs('Big shopping');

  expect(savedFilterNames()).toEqual(['Cheap', 'Big shopping']);
  await pressInFilters(REMOVE_FILTERS);
  await applySaved('Big shopping');
  expect(capsuleOf(expensesRoot(), 'Category')).toBe('Travel');
  expect(capsuleOf(expensesRoot(), 'Amount')).toBe('Amount');
  expect(cardTitles()).toEqual(['Train']);
});

test.each(['', '   '])(
  '[LEDGER-143.6] saves nothing under the name %p',
  async (name) => {
    await startWithShopping();
    await setAmounts('Expenses', '1');
    await openFilters('Expenses');

    await saveAs(name);

    expect(savedFilterNames()).toEqual([]);
    expect(hasSavedSection()).toBe(false);
    expect(filtersButtonEnabled(SAVE_FILTER)).toBe(true);
  },
);

// The system prompt supplies the text on Save. These are the strings received
// from it, independent of what a particular keyboard can enter.
test.each([
  ['NUL alone', '\u0000'],
  ['spaces around DEL and a C1 control', ' \u007f\u0080 '],
  ['controls around spaces', '\u0001  \u001f'],
  ['a tab, a line feed, a carriage return and U+0085', '\t\n\r\u0085'],
  ['unpaired surrogates around U+009F', '\udc00\u009f\ud800'],
])(
  '[LEDGER-427.1] [LEDGER-143.6] saves nothing when the iOS prompt returns %s',
  async (_what, text) => {
    const app = await startExpenses();
    await setAmounts('Expenses', '7');
    await openFilters('Expenses');
    await saveAs(text);

    expect(hasSavedSection()).toBe(false);
    expect(filtersButtonEnabled(SAVE_FILTER)).toBe(true);
    expect(amountTexts()).toEqual(['7', '']);
    await closeFilters();
    await restart(app);
    await openFilters('Expenses');
    expect(savedFilters()).toEqual([]);
    expect(amountTexts()).toEqual(['7', '']);
  },
);

test('[LEDGER-429.1] saves a group filter under the new name after removing controls before trimming', async () => {
  const app = await startWithGroups({ Brisbane: ['Casey'] });
  await showGroup('Brisbane');
  await setAmounts('Brisbane', '7');
  await openFilters('Brisbane');
  await saveAs('\u0001 Bay\u0080Sea \u009f');
  expect(savedFilters()).toEqual([['BaySea', true]]);
  await closeFilters();

  await restart(app);
  await openFilters('Expenses');
  expect(hasSavedSection()).toBe(false);
  await closeFilters();
  await showGroup('Brisbane');
  await openFilters('Brisbane');
  expect(deletableFilters()).toEqual(['BaySea']);
  expect(amountTexts()).toEqual(['7', '']);
});

test('[LEDGER-143.6] saves nothing when the prompt is answered with Cancel', async () => {
  await startWithShopping();
  await setAmounts('Expenses', '1');
  await openFilters('Expenses');

  await pressInFilters(SAVE_FILTER);
  await prompts.answer('Cancel', 'Mine');

  expect(savedFilterNames()).toEqual([]);
  expect(amountTexts()).toEqual(['1', '']);
});

test('[LEDGER-143.6] [LEDGER-140.3] says the settings could not be saved when a filter cannot be stored under a name, and saves nothing', async () => {
  const alerts = watchAlerts();
  await startWithShopping();
  await choose('Expenses', 'Category', 'Shopping');
  await openFilters('Expenses');
  failWrites();

  await saveAs('Shopping');

  await waitFor(() =>
    expect(alerts.shown()).toEqual([
      [
        'Unable to Save Settings',
        'Your settings could not be saved. Please try again.',
      ],
    ]),
  );
  expect(hasSavedSection()).toBe(false);
  expect(filtersButtonEnabled(SAVE_FILTER)).toBe(true);
  expect(capsuleOf(expensesRoot(), 'Category')).toBe('Shopping');
});

test("[LEDGER-143.6] keeps the saved filters of the expense list and of each group's screen apart, and names a group's from its own capsules", async () => {
  await startWithGroups({ Brisbane: ['Casey', 'Blake'], Tokyo: ['Casey'] });
  await spend('Coffee run');
  for (const group of ['Brisbane', 'Tokyo'])
    await addGroupExpense({
      group,
      payer: 'Casey',
      sharers: ['Taylor (You)', 'Casey'],
      title: 'Taxi',
      amount: '25.00',
    });
  await showGroup('Brisbane');
  await choose('Brisbane', 'Paid by', 'Casey');
  await setAmounts('Brisbane', '1');
  await openFilters('Brisbane');

  await pressInFilters(SAVE_FILTER);
  expect(prompts.suggested()).toBe('Paid by Casey, 1 or more');
  await prompts.answer('Save', 'Casey paid');
  expect(savedFilterNames()).toEqual(['Casey paid']);
  await closeFilters();
  await goBackFrom('Brisbane');

  await tapTab('Expenses');
  await openFilters('Expenses');
  expect(savedFilterNames()).toEqual([]);
  await closeFilters();

  await showGroup('Tokyo');
  await openFilters('Tokyo');
  expect(savedFilterNames()).toEqual([]);
});

// Using the saved filters

test('[LEDGER-144.2] [LEDGER-446.1] lists the saved filters in the order they were saved, under SAVED FILTERS and above Date, each row one button that also offers Delete', async () => {
  await startWithShopping();
  await saveBigShopping();
  await pressInFilters(REMOVE_FILTERS);
  await typeAmount('Highest amount', '90');
  await saveAs('Cheap');

  expect(hasSavedSection()).toBe(true);
  expect(savedFilterNames()).toEqual(['Big shopping', 'Cheap']);
  expect(deletableFilters()).toEqual(['Big shopping', 'Cheap']);
  expect(
    inOrder(
      filtersButton('Apply saved filter Big shopping'),
      filtersButton('Apply saved filter Cheap'),
      rowView('Date'),
      rowView('Category'),
    ),
  ).toBe(true);
  // No button beside the row's name, minus or other: only the row itself is one.
  const named = within(filtersRoot())
    .queryAllByRole('button')
    .map((button) => asRead(nameOf(button)))
    .filter((name) => /Big shopping|Cheap|Delete/.test(name));
  expect(named).toEqual([
    'Apply saved filter Big shopping',
    'Apply saved filter Cheap',
  ]);
});

test('[LEDGER-144.2] shows no SAVED FILTERS while the list has no saved filter, with Date as the first row', async () => {
  await startWithShopping();

  await openFilters('Expenses');

  expect(hasSavedSection()).toBe(false);
  expect(savedFilterNames()).toEqual([]);
  expect(rowView('Date')).toBeDefined();
});

test('[LEDGER-144.2] [LEDGER-143.6] applies a saved filter, closes Filters, and keeps the period and the order of the list', async () => {
  await startExpenses();
  await spend('Shoes', {
    date: '2026-09-12',
    amount: '20.00',
    category: 'Shopping',
  });
  await spend('Hat', {
    date: '2026-09-13',
    amount: '40.00',
    category: 'Shopping',
  });
  await spend('Socks', {
    date: '2026-09-14',
    amount: '5.00',
    category: 'Shopping',
  });
  await spend('Coffee run');
  await saveBigShopping();
  await pressInFilters(REMOVE_FILTERS);
  await closeFilters();
  await chooseLastMonth('Expenses');
  await chooseSort(expensesRoot(), 'Oldest First');
  expect(capsuleRow(expensesRoot())).toBeUndefined();

  await applySavedFrom('Expenses', 'Big shopping');

  expect(filtersOpen()).toBe(false);
  expect(capsuleOf(expensesRoot(), 'Category')).toBe('Shopping');
  expect(capsuleOf(expensesRoot(), 'Amount')).toBe('10 or more');
  expect(periodName(expensesRoot())).toBe('September 2026');
  expect(sortName(expensesRoot())).toBe('Sort By, Oldest First');
  expect(cardTitles()).toEqual(['Shoes', 'Hat']);
});

test('[LEDGER-144.2] puts the saved conditions in place of the ones that were on, and keeps none of those', async () => {
  await startWithShopping();
  await saveBigShopping();
  await pressInFilters(REMOVE_FILTERS);
  await pressInRow('Category', 'Travel');
  await typeAmount('Highest amount', '90');
  await closeFilters();
  expect(cardTitles()).toEqual(['Train']);

  await applySavedFrom('Expenses', 'Big shopping');

  expect(capsuleOf(expensesRoot(), 'Category')).toBe('Shopping');
  expect(capsuleOf(expensesRoot(), 'Amount')).toBe('10 or more');
  expect(cardTitles()).toEqual(['Shoes']);
});

test('[LEDGER-144.2] turns Paid by Me off when the saved filter applied does not have it on', async () => {
  await startWithShopping();
  await saveBigShopping();
  await pressInFilters(REMOVE_FILTERS);
  await setPaidByMe(true);
  await closeFilters();
  expect(paidByMeCapsuleSelected(expensesRoot())).toBe(true);

  await applySavedFrom('Expenses', 'Big shopping');

  expect(paidByMeCapsuleSelected(expensesRoot())).toBe(false);
  await openFilters('Expenses');
  expect(paidByMeOn()).toBe(false);
});

test('[LEDGER-144.2] marks the saved filter whose conditions the list has now, and no other', async () => {
  await startWithShopping();
  await saveBigShopping();
  await pressInFilters(REMOVE_FILTERS);
  await typeAmount('Highest amount', '90');
  await saveAs('Cheap');
  expect(savedFilters()).toEqual([
    ['Big shopping', false],
    ['Cheap', true],
  ]);

  await applySaved('Big shopping');
  await openFilters('Expenses');
  expect(savedFilters()).toEqual([
    ['Big shopping', true],
    ['Cheap', false],
  ]);

  await typeAmount('Lowest amount', '20');
  expect(savedFilters()).toEqual([
    ['Big shopping', false],
    ['Cheap', false],
  ]);
});

// Deleting a saved filter

test("[LEDGER-446.1] deletes a saved filter at once, with no question and no Undo, and leaves the list's filter as it is", async () => {
  await startWithShopping();
  await saveBigShopping();

  await deleteSaved('Big shopping');

  expect(alerts.shown()).toEqual([]);
  expect(savedFilterNames()).toEqual([]);
  expect(hasSavedSection()).toBe(false);
  expect(screen.queryByText(/Undo/)).toBeNull();
  expect(filtersOpen()).toBe(true);
  expect(conditionRow('Category')).toBe('Category, Shopping');
  expect(filtersButtonEnabled(SAVE_FILTER)).toBe(true);
  await closeFilters();
  expect(screen.queryByText(/Undo/)).toBeNull();
  expect(cardTitles()).toEqual(['Shoes']);
});

test('[LEDGER-446.1] deletes only the saved filter in the middle, also after a restart, and keeps the others in their order', async () => {
  const app = await startWithShopping();
  await saveBigShopping();
  await pressInFilters(REMOVE_FILTERS);
  await typeAmount('Highest amount', '90');
  await saveAs('Cheap');
  await pressInFilters(REMOVE_FILTERS);
  await setPaidByMe(true);
  await saveAs('Mine');
  expect(savedFilterNames()).toEqual(['Big shopping', 'Cheap', 'Mine']);

  await deleteSaved('Cheap');

  const kept = [
    ['Big shopping', false],
    ['Mine', true],
  ];
  expect(savedFilters()).toEqual(kept);
  expect(paidByMeOn()).toBe(true);
  await closeFilters();
  await restart(app);
  await openFilters('Expenses');
  expect(savedFilters()).toEqual(kept);
});

test("[LEDGER-446.1] keeps another screen's saved filter of the same name", async () => {
  await startWithGroups(BRISBANE);
  await spend('Coffee run');
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: ['Taylor (You)', 'Casey'],
    title: 'Taxi',
  });
  await setAmounts('Expenses', '1');
  await openFilters('Expenses');
  await saveAs('Mine');
  await closeFilters();
  await showGroup('Brisbane');
  await setAmounts('Brisbane', '1');
  await openFilters('Brisbane');
  await saveAs('Mine');

  await deleteSaved('Mine');

  expect(savedFilterNames()).toEqual([]);
  await closeFilters();
  await tapTab('Expenses');
  await openFilters('Expenses');
  expect(savedFilters()).toEqual([['Mine', true]]);
});

test('[LEDGER-446.1] [LEDGER-140.3] says the settings could not be saved when a saved filter cannot be deleted, and keeps it', async () => {
  await startWithShopping();
  await saveBigShopping();
  failWrites();

  await deleteSaved('Big shopping');

  await waitFor(() =>
    expect(alerts.shown()).toEqual([
      [
        'Unable to Save Settings',
        'Your settings could not be saved. Please try again.',
      ],
    ]),
  );
  expect(savedFilters()).toEqual([['Big shopping', true]]);
  expect(deletableFilters()).toEqual(['Big shopping']);
});

test('[LEDGER-144.2] [LEDGER-140.3] keeps the saved filters over a restart', async () => {
  const app = await startWithShopping();
  await saveBigShopping();
  await pressInFilters(REMOVE_FILTERS);
  await closeFilters();

  await restart(app);

  expect(capsuleRow(expensesRoot())).toBeUndefined();
  await openFilters('Expenses');
  expect(savedFilters()).toEqual([['Big shopping', false]]);
  await applySaved('Big shopping');
  expect(cardTitles()).toEqual(['Shoes']);
});

test("[LEDGER-144.2] applies a saved filter of a group's screen to that screen only", async () => {
  await startWithGroups(BRISBANE);
  await spend('Coffee run');
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: ['Taylor (You)', 'Casey'],
    title: 'Taxi',
  });
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Taylor (You)',
    sharers: ['Taylor (You)', 'Casey'],
    title: 'Dinner',
  });
  await showGroup('Brisbane');
  await choose('Brisbane', 'Paid by', 'Casey');
  await openFilters('Brisbane');
  await saveAs('Casey paid');
  await pressInFilters(REMOVE_FILTERS);
  await closeFilters();
  expect(groupCardTitles('Brisbane')).toEqual(['Dinner', 'Taxi']);

  await applySavedFrom('Brisbane', 'Casey paid');

  expect(capsuleTexts(screenOf('Brisbane'))).toContain('Paid by Casey');
  expect(groupCardTitles('Brisbane')).toEqual(['Taxi']);
  await tapTab('Expenses');
  expect(capsuleRow(expensesRoot())).toBeUndefined();
});

// A saved filter with a category that no longer exists

test('[LEDGER-141.2] [LEDGER-144.2] drops from a saved filter a category that no longer exists, and keeps a saved filter left with no condition, which takes every condition off', async () => {
  await startWithShopping();
  await saveBigShopping();
  await pressInFilters(REMOVE_FILTERS);
  await pressInRow('Category', 'Shopping');
  await saveAs('Only shopping');
  await pressInFilters(REMOVE_FILTERS);
  await closeFilters();

  await editCategory('Shopping', 'Groceries');
  await openFilters('Expenses');

  expect(savedFilters()).toEqual([
    ['Big shopping', false],
    ['Only shopping', false],
  ]);
  expect(filtersButton(SAVE_FILTER)).toBeDefined();
  expect(filtersButtonEnabled(SAVE_FILTER)).toBe(false);
  expect(filtersButton(FILTER_SAVED)).toBeUndefined();

  await applySaved('Big shopping');

  expect(capsuleOf(expensesRoot(), 'Category')).toBe('Category');
  expect(capsuleOf(expensesRoot(), 'Amount')).toBe('10 or more');
  expect(cardTitles()).toEqual(['Train', 'Shoes']);

  await applySavedFrom('Expenses', 'Only shopping');

  expect(capsuleRow(expensesRoot())).toBeUndefined();
  expect(cardTitles()).toEqual(['Coffee run', 'Train', 'Hat', 'Shoes']);
});

test('[LEDGER-141.2] keeps the category of a saved filter once its last expenses are in the Trash', async () => {
  await startExpenses();
  await spend('Shoes', { amount: '20.00', category: 'Shopping' });
  await spend('Coffee run');
  await choose('Expenses', 'Category', 'Shopping');
  await openFilters('Expenses');
  await saveAs('Only shopping');
  await pressInFilters(REMOVE_FILTERS);
  await closeFilters();

  await deleteByAction('Shoes');
  await applySavedFrom('Expenses', 'Only shopping');

  expect(capsuleOf(expensesRoot(), 'Category')).toBe('Shopping');
  expect(cardTitles()).toEqual([]);
});

test('[LEDGER-141.2] does not bring the category back into a saved filter when the name returns', async () => {
  await startWithShopping();
  await saveBigShopping();
  await removeInFilters('Expenses');

  await editCategory('Shopping', 'Groceries');
  await editCategory('Groceries', 'Shopping');
  await applySavedFrom('Expenses', 'Big shopping');

  expect(capsuleOf(expensesRoot(), 'Category')).toBe('Category');
  expect(capsuleOf(expensesRoot(), 'Amount')).toBe('10 or more');
});

test("[LEDGER-141.2] shows a group's screen and its saved filters when the saved filter left without its category cannot be written", async () => {
  await startWithGroups(BRISBANE);
  for (const [title, category] of [
    ['Shoes', 'Shopping'],
    ['Dinner', FOOD],
  ])
    await addGroupExpense({
      group: 'Brisbane',
      payer: 'Taylor (You)',
      sharers: ['Taylor (You)', 'Casey'],
      title,
      category,
    });
  await showGroup('Brisbane');
  await choose('Brisbane', 'Category', 'Shopping');
  await openFilters('Brisbane');
  await saveAs('Only shopping');
  await pressInFilters(REMOVE_FILTERS);
  await closeFilters();
  await goBackFrom('Brisbane');
  // Renamed while Brisbane's screen is closed, so nothing has read its saved filters since.
  const [{ id }] = await storedGroups(path.join(directory, 'app.db'));
  await editCategory('Shopping', 'Groceries', undefined, id);
  failWrites();

  // Checks for the error first: in its place the title would be Group Details (SHELL-60.1).
  await tapTab('Groups');
  await fireEvent.press(
    within(groupsRoot()).getByRole('button', { name: 'Open Brisbane' }),
  );
  await settle();
  expect(screen.queryByText('Unable to Load Local Data')).toBeNull();
  await expectOpen('Brisbane');
  await openFilters('Brisbane');

  expect(savedFilterNames()).toEqual(['Only shopping']);
  expect(alerts.shown()).toEqual([]);

  allowWrites();
  await applySaved('Only shopping');

  expect(capsuleRow(screenOf('Brisbane'))).toBeUndefined();
  expect(groupCardTitles('Brisbane')).toEqual(['Dinner', 'Shoes']);
  expect(alerts.shown()).toEqual([]);
});

test('[LEDGER-141.2] [LEDGER-143.6] [LEDGER-144.2] marks the saved filter that matches once both drop the category, though the drop cannot be written', async () => {
  await startWithGroups(BRISBANE);
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Taylor (You)',
    sharers: ['Taylor (You)', 'Casey'],
    title: 'Shoes',
    category: 'Shopping',
  });
  await showGroup('Brisbane');
  await choose('Brisbane', 'Category', 'Shopping');
  await openFilters('Brisbane');
  await typeAmount('Lowest amount', '10');
  await saveAs('Big shopping');
  await closeFilters();
  await goBackFrom('Brisbane');
  // Renamed while Brisbane's screen is closed, so nothing has read its filters since.
  const [{ id }] = await storedGroups(path.join(directory, 'app.db'));
  await editCategory('Shopping', 'Groceries', undefined, id);
  failWrites();

  await tapTab('Groups');
  await fireEvent.press(
    within(groupsRoot()).getByRole('button', { name: 'Open Brisbane' }),
  );
  await settle();
  expect(screen.queryByText('Unable to Load Local Data')).toBeNull();
  await expectOpen('Brisbane');
  expect(capsuleOf(screenOf('Brisbane'), 'Category')).toBe('Category');
  expect(capsuleOf(screenOf('Brisbane'), 'Amount')).toBe('10 or more');
  await openFilters('Brisbane');

  // As stored, Big shopping still has Shopping; only as dropped does it equal the filter.
  expect(savedFilters()).toEqual([['Big shopping', true]]);
  expect(filtersButton(FILTER_SAVED)).toBeDefined();
  expect(filtersButtonEnabled(FILTER_SAVED)).toBe(false);
  expect(alerts.shown()).toEqual([]);
});
