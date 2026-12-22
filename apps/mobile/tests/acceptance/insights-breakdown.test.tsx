import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { ActionSheetIOS } from 'react-native';
import { act, fireEvent, within } from '@testing-library/react-native';
import type { Database } from '../../src/storage';
import type { MenuFieldProps } from '../../src/ui/menu-field';
import {
  addExpense,
  openNewExpense,
  expectFormClosed,
  press,
  resetPhone,
  setRegionCurrency,
  watchAlerts,
  startExpenses,
  restart,
  nameOf,
} from './ledger-expense-app';
import {
  allowReads,
  phoneDatabaseWithReads,
  expensesRoot,
  cardTitles,
  dotColors,
  linesIn,
  inContentOf,
} from './ledger-expense-list-app';
import {
  choose,
  conditionRow,
  capsuleName,
  capsuleOptions,
  capsuleTexts,
  pressInCapsule,
  turnPaidByMe,
  setAmounts,
  pressInRow,
  rowOptions,
  rowTakesSeveral,
  watchPrompts,
  SAVE_FILTER,
  pressInFilters,
  applySavedFrom,
  removeInFilters,
} from './ledger-list-filter-app';
import {
  choosePeriod,
  chooseRangeDate,
  rangeDates,
  pressTotal,
  openFilters,
  closeFilters,
  periodName,
  totalRead,
  totalLines,
  pickPeriod,
  arrows,
} from './ledger-list-period-app';
import {
  addGroupExpense,
  fillGroupExpense,
  startWithGroups,
  expectDetailsOn,
} from './ledger-group-expense-app';
import {
  addExpenseAt,
  chooseStore,
  resetMap,
  STARBUCKS_XINYI,
  STARBUCKS_NANJING,
} from './ledger-store-app';
import { deleteByAction } from './ledger-trash-app';
import { showGroup } from './group-balances-app';
import { screenOf } from './group-details-app';
import {
  chartKinds,
  chartCategories,
  rowViews,
  chooseChart,
  chartMenu,
  expectInsights,
  headings,
  insightsLines,
  insightsScreen,
  rows,
  rowsRead,
  selectedPeriod,
  totalCards,
  totals,
  goBackFromInsights,
  pressPrevious,
  pressNext,
} from './insights-app';
import {
  categorySummary,
  categoryCardTitles,
  goBackFromCategory,
  openCategory,
  goBackFromDetailsOn,
} from './insights-category-app';
import { allowWrites, settle } from './shell-appearance-app';
import { push, componentsIn } from './shell-tabs-app';

// The list, the amount and every drill-down use the same phone database.
// Only the map and the phone's own system services are simulated.
jest.mock('../../src/ledger/map-search', () =>
  jest.requireActual('./map-stand-in'),
);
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

/** Brisbane, with Casey and Blake added after you. */
const BRISBANE = { Brisbane: ['Casey', 'Blake'] };

const NO_EXPENSES_IN_DATES = [
  'No Expenses in These Dates',
  'Choose other dates to see spending insights.',
];

let directory: string;
let file: string;

beforeEach(() => {
  jest.clearAllMocks();
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'insights-breakdown-'));
  file = path.join(directory, 'app.db');
  mockOpen = async () => phoneDatabaseWithReads(file);
  allowWrites();
  allowReads();
  resetPhone();
  resetMap();
  watchAlerts();
  jest
    .spyOn(ActionSheetIOS, 'showActionSheetWithOptions')
    .mockImplementation(() => undefined);
});

afterEach(() => {
  jest.restoreAllMocks();
  fs.rmSync(directory, { recursive: true, force: true });
});

const food = 'Food & Dining';
const me = 'Taylor (You)';
const personal = () => insightsScreen();
const group = () => screenOf('Brisbane');
async function fromExpenses() {
  await pressTotal(expensesRoot());
  await expectInsights();
}
async function fromGroup() {
  await pressTotal(group());
  await expectInsights('Groups');
}

// The public options, label and selection of the iOS menu, as in Filters.
function breakdown(on = 'Expenses') {
  return componentsIn(insightsScreen(on), (t) => typeof t === 'function')
    .map(({ props }) => props as MenuFieldProps)
    .find(
      (p) =>
        p.label === 'Breakdown' &&
        Array.isArray(p.options) &&
        typeof p.onSelect === 'function',
    );
}
function expectMenu(names: string[], current: string, on = 'Expenses') {
  const menu = breakdown(on);
  expect(menu?.options.map((o) => o.name)).toEqual(names);
  expect(menu?.value).toBe(current);
  expect(
    menu?.options
      .filter((o) => menu.selected.includes(o.id))
      .map((o) => o.name),
  ).toEqual([current]);
}
async function select(name: string, on = 'Expenses') {
  const menu = breakdown(on);
  expect(menu?.options.map((o) => o.name) ?? []).toContain(name);
  await act(async () =>
    menu!.onSelect(menu!.options.find((o) => o.name === name)!.id),
  );
  await settle();
}

test('[INSIGHTS-62.1] [INSIGHTS-63.1] [INSIGHTS-66.1] a single result leaves all three choices, only the selection between the total and chart, and no saved choice on re-entry', async () => {
  await startExpenses();
  await addExpense({ title: 'Tea', amount: '3' });
  await fromExpenses();
  expectMenu(['Category', 'Store', 'Ledger'], 'Category');
  const lines = insightsLines();
  expect(lines).toContain('$3.00');
  expect(lines).toContain(food);
  expect(lines.slice(lines.indexOf('$3.00') + 1, lines.indexOf(food))).toEqual([
    'Category',
  ]);
  expect(headings()).toContain('USD categories');
  await select('Ledger');
  expectMenu(['Category', 'Store', 'Ledger'], 'Ledger');
  expect(rows()).toEqual([['Personal', '$3.00 · 100.0%']]);
  await goBackFromInsights();
  await fromExpenses();
  expectMenu(['Category', 'Store', 'Ledger'], 'Category');
});

test('[INSIGHTS-60.1] [INSIGHTS-61.1] [INSIGHTS-62.1] [INSIGHTS-63.1] filters apply on entry, on clearing and on return without changing Expenses', async () => {
  await startExpenses();
  await addExpense({ title: 'Lunch', amount: '8.75' });
  await addExpense({ title: 'Shoes', category: 'Shopping', amount: '12.50' });
  await choose('Expenses', 'Category', 'Shopping');
  await fromExpenses();
  expect(totals()).toEqual(['$12.50']);
  expect(capsuleTexts(personal())).toEqual([
    'Shopping',
    'Ledger',
    'Paid by Me',
    'Amount',
    'Store',
  ]);
  expect(capsuleName(personal(), 'Category')).toBe('Category, Shopping');
  expectMenu(['Store', 'Ledger'], 'Store');
  expect(rows()).toEqual([['No Store', '$12.50 · 100.0%']]);
  await pressInCapsule(personal, 'Category', 'Shopping');
  expect(capsuleTexts(personal())).toEqual([]);
  expect(totals()).toEqual(['$21.25']);
  expectMenu(['Category', 'Store', 'Ledger'], 'Store');
  await goBackFromInsights();
  expect(capsuleName(expensesRoot(), 'Category')).toBe('Category, Shopping');
  expect(totalLines(expensesRoot())).toEqual(['$12.50']);
  await removeInFilters('Expenses');
  await fromExpenses();
  expectMenu(['Category', 'Store', 'Ledger'], 'Category');
});

test('[INSIGHTS-61.1] [INSIGHTS-62.1] [INSIGHTS-63.1] multiple selections with one result keep the choice, losing Ledger falls back to Category, then Store alone', async () => {
  await startExpenses();
  await addExpense({
    title: 'Shoes',
    category: 'Shopping',
    date: '2026-09-01',
  });
  await addExpense({ title: 'Tea', amount: '3' });
  await choose('Expenses', 'Category', food, 'Shopping');
  expect(cardTitles()).toEqual(['Tea']);
  await fromExpenses();
  expect(capsuleName(personal(), 'Category')).toBe('Category, 2 Categories');
  expectMenu(['Category', 'Store', 'Ledger'], 'Category');
  await select('Ledger');
  await pressInCapsule(personal, 'Ledger', 'Personal');
  expectMenu(['Category', 'Store'], 'Category');
  await pressInCapsule(personal, 'Category', 'Shopping');
  expect(breakdown()).toBeUndefined();
  const lines = insightsLines();
  expect(
    lines.slice(lines.indexOf('$3.00') + 1, lines.indexOf('No Store')),
  ).toEqual(['Store']);
  expect(headings()).toContain('USD stores');
  expect(rows()).toEqual([['No Store', '$3.00 · 100.0%']]);
  await pressInCapsule(personal, 'Category', 'Shopping');
  expectMenu(['Category', 'Store'], 'Store');
});

test('[INSIGHTS-40.2] [INSIGHTS-69.1] removing Food & Dining in the capsule leaves October empty until the user steps to September', async () => {
  await startExpenses();
  await addExpense({
    title: 'Shoes',
    amount: '7',
    category: 'Shopping',
    date: '2026-09-01',
  });
  await addExpense({
    title: 'Tea',
    amount: '3',
    category: food,
    date: '2026-10-09',
  });
  await choose('Expenses', 'Category', food, 'Shopping');
  expect(periodName(expensesRoot())).toBe('October 2026');
  expect(capsuleName(expensesRoot(), 'Category')).toBe(
    'Category, 2 Categories',
  );
  expect(cardTitles()).toEqual(['Tea']);
  expect(totalLines(expensesRoot())).toEqual(['$3.00']);

  await fromExpenses();
  expect(selectedPeriod()).toBe('October 2026');
  expect(totals()).toEqual(['$3.00']);
  expect(capsuleName(personal(), 'Category')).toBe('Category, 2 Categories');
  await pressInCapsule(personal, 'Category', food);
  expect(selectedPeriod()).toBe('October 2026');
  expect(insightsLines()).toEqual(expect.arrayContaining(NO_EXPENSES_IN_DATES));
  expect(capsuleName(personal(), 'Category')).toBe('Category, Shopping');
  expect(totals()).toEqual([]);

  await pressPrevious();
  expect(selectedPeriod()).toBe('September 2026');
  expect(capsuleName(personal(), 'Category')).toBe('Category, Shopping');
  expect(totals()).toEqual(['$7.00']);
});

test('[INSIGHTS-60.1] [INSIGHTS-61.1] [INSIGHTS-22.4] [INSIGHTS-49.2] [INSIGHTS-69.1] comparison and category details use the same inclusive amount limits, even across an empty month', async () => {
  await startExpenses();
  for (const [date, title, amount] of [
    ['2026-08-30', 'Earlier', '10'],
    ['2026-09-30', 'Above', '20.01'],
    ['2026-10-01', 'Below', '9.99'],
    ['2026-10-09', 'Included', '20'],
  ])
    await addExpense({ date, title, amount });
  await setAmounts('Expenses', '10', '20');
  await fromExpenses();
  expect(totalCards()).toEqual([
    ['$20.00', '$10.00 more than August 2026, 100.0 percent.'],
  ]);
  expect(rows()).toEqual([[food, '$20.00 · 100.0%']]);
  await openCategory(food);
  expect(categorySummary(food)).toEqual([
    'October 2026',
    '$20.00',
    '1 expense',
  ]);
  expect(categoryCardTitles(food)).toEqual(['Included']);
  await goBackFromCategory(food);
  await pressPrevious();
  expect(selectedPeriod()).toBe('September 2026');
  expect(insightsLines()).toEqual(expect.arrayContaining(NO_EXPENSES_IN_DATES));
  expect(totals()).toEqual([]);
  expect(chartMenu()).toBeUndefined();
  expect(rows()).toEqual([]);
  expect(breakdown()).toBeUndefined();
  expect(capsuleTexts(personal())).toContain('10 – 20');
  await pressPrevious();
  expect(totalCards()).toEqual([['$10.00']]);
  await pressNext();
  expect(selectedPeriod()).toBe('September 2026');
});

test('[INSIGHTS-60.1] [INSIGHTS-16.2] [INSIGHTS-61.1] carries paid by me, ledger, amount and currency, taking my share only and keeping a direct visit independent', async () => {
  await startWithGroups(BRISBANE);
  await addExpense({ title: 'Personal', amount: '8.75' });
  const shared = { group: 'Brisbane', sharers: [me, 'Casey', 'Blake'] };
  await addGroupExpense({
    ...shared,
    title: 'Casey paid',
    amount: '60',
    payer: 'Casey',
  });
  setRegionCurrency('JPY');
  await addGroupExpense({ ...shared, title: 'Yen', amount: '60', payer: me });
  setRegionCurrency('USD');
  await addGroupExpense({
    ...shared,
    title: 'Dinner',
    amount: '60',
    payer: me,
  });
  await addGroupExpense({
    ...shared,
    title: 'Too much',
    amount: '90',
    payer: me,
  });
  await choose('Expenses', 'Ledger', 'Brisbane');
  await choose('Expenses', 'Currency', 'USD');
  await turnPaidByMe(true);
  await setAmounts('Expenses', '10', '25');
  expect(totalLines(expensesRoot())).toEqual(['$20.00']);
  await fromExpenses();
  expect(totals()).toEqual(['$20.00']);
  expect(capsuleTexts(personal())).toEqual([
    'Category',
    'Brisbane',
    'Paid by Me',
    '10 – 25',
    'USD',
    'Store',
  ]);
  expectMenu(['Category', 'Store'], 'Category');
  await openCategory(food);
  expect(categoryCardTitles(food)).toEqual(['Dinner']);
  await goBackFromCategory(food);
  await goBackFromInsights();
  await push('/insights?period=2026-10');
  await expectInsights();
  expect(totals()).toEqual(['¥20', '$78.75']);
  expect(capsuleTexts(personal())).toEqual([]);
});

test('[LEDGER-35.7] [INSIGHTS-69.1] [INSIGHTS-18.2] a payer-only zero opens the matching empty month without counting the payment as a share', async () => {
  await startWithGroups(BRISBANE);
  await addGroupExpense({
    group: 'Brisbane',
    title: 'Ride',
    payer: me,
    sharers: ['Casey'],
    amount: '8',
  });
  expect(totalLines(expensesRoot())).toEqual(['$0.00']);
  await fromExpenses();
  expect(insightsLines()).toEqual(expect.arrayContaining(NO_EXPENSES_IN_DATES));
  expect(selectedPeriod()).toBe('October 2026');
  expect(totals()).toEqual([]);
  expect(breakdown()).toBeUndefined();
  expect(chartKinds()).toEqual([]);
});

test('[GROUPS-68.10] [INSIGHTS-60.1] [INSIGHTS-61.1] [INSIGHTS-62.1] [INSIGHTS-71.1] filtered All Time opens on matching full expenses, with your share separate, and clears locally', async () => {
  await startWithGroups(BRISBANE);
  await addGroupExpense({
    group: 'Brisbane',
    title: 'Earlier',
    date: '2024-01-01',
    payer: 'Casey',
    sharers: ['Blake'],
    amount: '4',
  });
  await addGroupExpense({
    group: 'Brisbane',
    title: 'Dinner',
    payer: 'Casey',
    sharers: [me, 'Casey'],
    amount: '10',
  });
  await addGroupExpense({
    group: 'Brisbane',
    title: 'Train',
    payer: me,
    sharers: [me, 'Blake'],
    amount: '8',
  });
  await showGroup('Brisbane');
  await choose('Brisbane', 'Paid by', 'Casey');
  await fromGroup();
  expect(totalCards('Groups')).toEqual([['$14.00', 'Your share: $5.00']]);
  expect(selectedPeriod('Groups')).toBe('All Time');
  expect(capsuleTexts(insightsScreen('Groups'))).toEqual([
    'Category',
    'Paid by Casey',
    'Amount',
    'Store',
  ]);
  expectMenu(['Category', 'Store'], 'Category', 'Groups');
  await pressInCapsule(() => insightsScreen('Groups'), 'Paid by', 'Casey');
  expect(totalCards('Groups')).toEqual([['$22.00', 'Your share: $9.00']]);
  expectMenu(['Category', 'Store', 'Paid By'], 'Category', 'Groups');
  await goBackFromInsights('Groups');
  expect(periodName(group())).toBe('All Time');
  expect(totalRead(group())).toEqual(['All Time: $14.00']);
  await removeInFilters('Brisbane');
  expect(periodName(group())).toBe('Group Total');
  expect(totalRead(group())).toEqual(['Group Total: $22.00']);
  await fromGroup();
  expect(selectedPeriod('Groups')).toBe('All Time');
  expect(totalCards('Groups')).toEqual([['$22.00', 'Your share: $9.00']]);
});

test('[INSIGHTS-65.1] [INSIGHTS-67.1] [INSIGHTS-48.2] two joint payments form one full-amount row by payer set, independent of order or contribution', async () => {
  await startWithGroups(BRISBANE);
  const shared = { group: 'Brisbane', sharers: [me, 'Blake'] };
  await addGroupExpense({
    ...shared,
    title: 'Lunch',
    amount: '10',
    payers: [
      ['Blake', '3'],
      ['Casey', '7'],
    ],
  });
  await addGroupExpense({
    ...shared,
    title: 'Tea',
    amount: '6',
    payers: [
      ['Casey', '5'],
      ['Blake', '1'],
    ],
  });
  await addGroupExpense({
    ...shared,
    title: 'Milk',
    amount: '4',
    payer: 'Casey',
  });
  await showGroup('Brisbane');
  await fromGroup();
  await select('Paid By', 'Groups');
  expect(headings('Groups')).toContain('USD payers');
  expect(rows('Groups')).toEqual([
    ['Blake + Casey', '$16.00 · 80.0%'],
    ['Casey', '$4.00 · 20.0%'],
  ]);
  await openCategory('Blake + Casey', 'Groups');
  expect(categorySummary('Blake + Casey', 'Groups')).toEqual([
    'All Time',
    '$16.00',
    '2 expenses',
  ]);
  expect(categoryCardTitles('Blake + Casey', 'Groups')).toEqual([
    'Tea',
    'Lunch',
  ]);
  await goBackFromCategory('Blake + Casey', 'Groups');
  expectMenu(['Category', 'Store', 'Paid By'], 'Paid By', 'Groups');
});

test('[INSIGHTS-65.1] puts You before the other payers of a joint payment', async () => {
  await startWithGroups(BRISBANE);
  const shared = { group: 'Brisbane', sharers: [me, 'Blake'] };
  await addGroupExpense({
    ...shared,
    title: 'Lunch',
    amount: '6',
    payers: [
      ['Casey', '4'],
      [me, '2'],
    ],
  });
  await addGroupExpense({ ...shared, title: 'Tea', amount: '4', payer: me });
  await showGroup('Brisbane');
  await fromGroup();
  await select('Paid By', 'Groups');
  expect(rows('Groups')).toEqual([
    ['You + Casey', '$6.00 · 60.0%'],
    ['You', '$4.00 · 40.0%'],
  ]);
});

test('[INSIGHTS-64.1] [INSIGHTS-66.1] [INSIGHTS-67.1] separates absent and literal No Store, merges equal names across addresses and drills into the tapped identity', async () => {
  await startExpenses();
  await addExpenseAt(STARBUCKS_XINYI, { title: 'Coffee', amount: '3' });
  await addExpenseAt(STARBUCKS_NANJING, { title: 'Tea', amount: '2' });
  await addExpense({ title: 'Rent', amount: '1' });
  await addExpenseAt('No Store', { title: 'Shop', amount: '14' });
  await fromExpenses();
  await select('Store');
  expect(rowsRead()).toEqual([
    'No Store, $14.00, 70.0 percent',
    'Starbucks, $5.00, 25.0 percent',
    'No Store, $1.00, 5.0 percent',
  ]);
  expect(headings()).toContain('USD stores');
  expect(insightsLines()).not.toContain('USD');
  expect(chartKinds()).toHaveLength(1);
  await openCategory('No Store');
  expect(categorySummary('No Store')).toEqual([
    'October 2026',
    '$14.00',
    '1 expense',
  ]);
  expect(categoryCardTitles('No Store')).toEqual(['Shop']);
  await goBackFromCategory('No Store');
  await openCategory('No Store', 'Expenses', 1);
  expect(categoryCardTitles('No Store')).toEqual(['Rent']);
});

test('[INSIGHTS-64.1] [INSIGHTS-67.1] identifies a group named Personal separately from my personal ledger and counts only my share', async () => {
  await startWithGroups({ Personal: ['Blake'] });
  await addExpense({ title: 'Mine', amount: '4' });
  await addGroupExpense({
    title: 'Ours',
    group: 'Personal',
    sharers: [me, 'Blake'],
    payer: 'Blake',
    amount: '16',
  });
  await fromExpenses();
  await select('Ledger');
  expect(rows()).toEqual([
    ['Personal', '$8.00 · 66.7%'],
    ['Personal', '$4.00 · 33.3%'],
  ]);
  await openCategory('Personal');
  expect(categoryCardTitles('Personal')).toEqual(['Ours']);
  expect(categorySummary('Personal')).toEqual([
    'October 2026',
    '$8.00',
    '1 expense',
  ]);
  await goBackFromCategory('Personal');
  await openCategory('Personal', 'Expenses', 1);
  expect(categoryCardTitles('Personal')).toEqual(['Mine']);
});

test('[INSIGHTS-66.1] [INSIGHTS-67.1] [INSIGHTS-61.1] changes both currencies at once and limits the tapped row by date, filter, currency and store', async () => {
  await startExpenses();
  await addExpenseAt('Elm', {
    title: 'Old Tea',
    amount: '2',
    date: '2026-09-30',
  });
  await addExpenseAt('Elm', { title: 'Tea', amount: '3' });
  await addExpenseAt('Elm', {
    title: 'Excluded',
    category: 'Shopping',
    amount: '3',
  });
  await addExpenseAt('Oak', { title: 'Milk', amount: '1' });
  setRegionCurrency('JPY');
  await addExpenseAt('Elm', { title: 'Bread', amount: '800' });
  setRegionCurrency('USD');
  await choose('Expenses', 'Category', food);
  await fromExpenses();
  expect(totals()).toEqual(['¥800', '$4.00']);
  expect(headings().filter((s) => s.endsWith(' stores'))).toEqual([
    'JPY stores',
    'USD stores',
  ]);
  const lines = insightsLines();
  expect(
    lines
      .slice(lines.indexOf('$4.00') + 1)
      .filter((s) => /^(?:[A-Z]{3}(?: stores)?|Store)$/.test(s)),
  ).toEqual(['Store', 'JPY', 'USD']);
  expect(rows()).toEqual([
    ['Elm', '¥800 · 100.0%'],
    ['Elm', '$3.00 · 75.0%'],
    ['Oak', '$1.00 · 25.0%'],
  ]);
  expect(chartKinds()).toHaveLength(2);
  await openCategory('Elm', 'Expenses', 1);
  expect(categorySummary('Elm')).toEqual([
    'October 2026',
    '$3.00',
    '1 expense',
  ]);
  expect(categoryCardTitles('Elm')).toEqual(['Tea']);
  await goBackFromCategory('Elm');
  expect(capsuleName(personal(), 'Category')).toBe('Category, Food & Dining');
  await select('Ledger');
  expect(headings().filter((s) => s.endsWith(' ledgers'))).toEqual([
    'JPY ledgers',
    'USD ledgers',
  ]);
  expect(rows()).toEqual([
    ['Personal', '¥800 · 100.0%'],
    ['Personal', '$4.00 · 100.0%'],
  ]);
  await pressPrevious();
  expectMenu(['Store', 'Ledger'], 'Ledger');
  expect(rows()).toEqual([['Personal', '$2.00 · 100.0%']]);
});

test('[LEDGER-443.1] [LEDGER-444.1] [LEDGER-140.3] [LEDGER-143.6] Store selections survive relaunch, saving, clearing and a selected store no longer in use', async () => {
  const prompts = watchPrompts();
  const app = await startExpenses();
  await addExpenseAt('Elm', { title: 'Tea', amount: '3' });
  await addExpenseAt('Oak', { title: 'Milk', amount: '1' });
  await addExpense({ title: 'Rent', amount: '10' });
  await openFilters('Expenses');
  expect(conditionRow('Store')).toBe('Store, All');
  expect(rowTakesSeveral('Store')).toBe(true);
  expect(await rowOptions('Store')).toEqual([
    ['Elm', false],
    ['No Store', false],
    ['Oak', false],
  ]);
  await pressInRow('Store', 'Elm', 'No Store');
  expect(conditionRow('Store')).toBe('Store, 2 Stores');
  await pressInFilters(SAVE_FILTER);
  expect(prompts.suggested()).toBe('2 Stores');
  await prompts.answer('Save', 'Regular');
  await closeFilters();
  expect(cardTitles()).toEqual(['Rent', 'Tea']);
  await restart(app);
  expect(capsuleName(expensesRoot(), 'Store')).toBe('Store, 2 Stores');
  expect(capsuleTexts(expensesRoot()).at(-1)).toBe('2 Stores');
  expect(cardTitles()).toEqual(['Rent', 'Tea']);
  await removeInFilters('Expenses');
  expect(cardTitles()).toEqual(['Rent', 'Milk', 'Tea']);
  await applySavedFrom('Expenses', 'Regular');
  expect(cardTitles()).toEqual(['Rent', 'Tea']);
  await deleteByAction('Tea');
  expect(capsuleOptions(expensesRoot(), 'Store')).toEqual([
    ['Elm', true],
    ['No Store', true],
    ['Oak', false],
  ]);
  await pressInCapsule(expensesRoot, 'Store', 'Elm');
  expect(capsuleName(expensesRoot(), 'Store')).toBe('Store, No Store');
  expect(capsuleOptions(expensesRoot(), 'Store')).toEqual([
    ['No Store', true],
    ['Oak', false],
  ]);
});

test('[INSIGHTS-62.1] [INSIGHTS-63.1] [INSIGHTS-68.1] [LEDGER-443.1] [LEDGER-129.2] [INSIGHTS-26.2] one remaining label gives way to actual repeated expenses without a chart or menu, and details return here', async () => {
  await startExpenses();
  await addExpenseAt('Elm', { title: 'Tea', date: '2026-10-09', amount: '3' });
  await addExpenseAt('Elm', { title: 'Tea', date: '2026-10-09', amount: '3' });
  await addExpenseAt('Oak', { title: 'Milk', date: '2026-10-09', amount: '1' });
  await addExpenseAt('Elm', {
    title: 'Hat',
    category: 'Shopping',
    date: '2026-10-09',
    amount: '12',
  });
  await choose('Expenses', 'Category', food);
  await openFilters('Expenses');
  expect(conditionRow('Store')).toBe('Store, All');
  await pressInRow('Store', 'Elm');
  await closeFilters();
  await fromExpenses();
  expect(breakdown()).toBeUndefined();
  const lines = insightsLines();
  expect(
    lines.slice(lines.indexOf('$6.00') + 1, lines.lastIndexOf('Personal')),
  ).toEqual(['Ledger']);
  expect(rows()).toEqual([['Personal', '$6.00 · 100.0%']]);
  await pressInCapsule(personal, 'Ledger', 'Personal');
  expect(totals()).toEqual(['$6.00']);
  expect(breakdown()).toBeUndefined();
  expect(chartMenu()).toBeUndefined();
  expect(chartKinds()).toEqual([]);
  expect(rows()).toEqual([]);
  expect(insightsLines()).toContain('Expenses');
  expect(headings()).toContain('Oct 9, 2026');
  const teas = within(personal())
    .queryAllByRole('button')
    .filter((b) => inContentOf(personal(), b) && linesIn(b)[0] === 'Tea');
  expect(teas.map((b) => linesIn(b).slice(0, 2))).toEqual([
    ['Tea', '$3.00'],
    ['Tea', '$3.00'],
  ]);
  for (const card of teas)
    expect(card.props.accessibilityActions ?? []).toEqual([]);
  expect(insightsLines()).not.toContain('Milk');
  expect(insightsLines()).not.toContain('Hat');
  await fireEvent.press(teas[1]);
  await expectDetailsOn('Expenses', 'Tea');
  await goBackFromDetailsOn('Expenses');
  expect(capsuleName(personal(), 'Ledger')).toBe('Ledger, Personal');
  expect(insightsLines().filter((t) => t === 'Tea')).toHaveLength(2);
  await pressInCapsule(personal, 'Category', food);
  expect(rows()).toEqual([
    ['Shopping', '$12.00 · 66.7%'],
    [food, '$6.00 · 33.3%'],
  ]);
});

test('[INSIGHTS-68.1] with no breakdown left lists the cards of every currency by date, newest first, then the one added last', async () => {
  await startExpenses();
  setRegionCurrency('JPY');
  await addExpense({ title: 'Ramen', date: '2026-10-08', amount: '300' });
  setRegionCurrency('USD');
  await addExpense({ title: 'Tea', date: '2026-10-09', amount: '3' });
  await addExpense({ title: 'Milk', date: '2026-10-08', amount: '1' });
  await choose('Expenses', 'Category', food);
  await choose('Expenses', 'Ledger', 'Personal');
  await choose('Expenses', 'Store', 'No Store');
  await fromExpenses();
  expect(breakdown()).toBeUndefined();
  expect(totals()).toEqual(['¥300', '$4.00']);
  expect(
    insightsLines().filter((line) =>
      /^(Tea|Milk|Ramen|Oct \d+, 2026)$/.test(line),
    ),
  ).toEqual(['Oct 9, 2026', 'Tea', 'Oct 8, 2026', 'Milk', 'Ramen']);
});

test('[INSIGHTS-68.1] [INSIGHTS-62.1] [LEDGER-443.1] all three group conditions keep full cards and matching share, including a joint payment with no store', async () => {
  await startWithGroups(BRISBANE);
  await addGroupExpense({
    group: 'Brisbane',
    title: 'Dinner',
    sharers: [me, 'Blake'],
    payers: [
      ['Blake', '3'],
      ['Casey', '7'],
    ],
    amount: '10',
  });
  await addGroupExpense({
    group: 'Brisbane',
    title: 'Other',
    sharers: [me, 'Casey'],
    payer: 'Blake',
    amount: '5',
  });
  await showGroup('Brisbane');
  await openFilters('Brisbane');
  expect(conditionRow('Store')).toBe('Store, All');
  await pressInRow('Store', 'No Store');
  await pressInRow('Category', food);
  await pressInRow('Paid by', 'Casey');
  await closeFilters();
  await fromGroup();
  expect(totalCards('Groups')).toEqual([['$10.00', 'Your share: $5.00']]);
  expect(breakdown('Groups')).toBeUndefined();
  expect(rows('Groups')).toEqual([]);
  expect(chartKinds('Groups')).toEqual([]);
  expect(chartMenu('Groups')).toBeUndefined();
  const cards = within(insightsScreen('Groups'))
    .queryAllByRole('button')
    .filter((v) => linesIn(v)[0] === 'Dinner');
  expect(cards.map((v) => linesIn(v).slice(0, 2))).toEqual([
    ['Dinner', '$10.00'],
  ]);
  expect(nameOf(cards[0])).toContain('Paid by Blake and Casey');
  expect(insightsLines('Groups')).not.toContain('Other');
});

test('[INSIGHTS-70.1] [INSIGHTS-45.2] [INSIGHTS-71.1] a direct All Time URL spans years without comparison, unless a valid date pair wins', async () => {
  await startExpenses();
  await addExpense({ title: 'Old', date: '2024-10-10', amount: '5' });
  await addExpense({ title: 'New', date: '2026-10-10', amount: '1' });
  await push('/insights?period=all');
  await expectInsights();
  expect(totalCards()).toEqual([['$6.00']]);
  expect(selectedPeriod()).toBe('All Time');
  expect(arrows(personal())).toEqual([]);
  await pickPeriod(personal(), 'Custom Range…');
  expect(rangeDates(personal())).toMatchObject({
    from: '2026-10-01',
    to: '2026-10-30',
  });
  await goBackFromInsights();
  await push('/insights?period=all&from=2024-10-09&to=2024-10-10');
  await expectInsights();
  expect(selectedPeriod()).toBe('Custom Range');
  expect(totalCards()).toEqual([['$5.00']]);
});

test('[INSIGHTS-60.1] [INSIGHTS-71.1] keeps Last 3 Months distinct from Custom Range, including its first day', async () => {
  await startExpenses();
  await addExpense({ title: 'July', date: '2026-07-31', amount: '7' });
  await addExpense({ title: 'August', date: '2026-08-01', amount: '8' });
  await addExpense({ title: 'October', date: '2026-10-30', amount: '10' });
  await choosePeriod('Expenses', 'Last 3 Months');
  await fromExpenses();
  expect(selectedPeriod()).toBe('Aug – Oct 2026');
  expect(totalCards()).toEqual([['$18.00']]);
  expect(rangeDates(personal())).toBeUndefined();
  expect(arrows(personal())).toEqual([]);
});

test('[INSIGHTS-60.1] [INSIGHTS-46.2] keeps reversed fields on entry with the exact filter and inclusive dates', async () => {
  await startExpenses();
  await addExpense({ title: 'First', date: '2026-09-01', amount: '1' });
  await addExpense({ title: 'Outside', date: '2026-08-31', amount: '2' });
  await addExpense({
    title: 'Excluded',
    date: '2026-10-01',
    category: 'Shopping',
    amount: '4',
  });
  await addExpense({ title: 'Last', date: '2026-10-02', amount: '8' });
  await choosePeriod('Expenses', 'Custom Range');
  await chooseRangeDate(expensesRoot(), 'To', '2026-09-01');
  await chooseRangeDate(expensesRoot(), 'From', '2026-10-02');
  await choose('Expenses', 'Category', food);
  await fromExpenses();
  expect(rangeDates(personal())).toMatchObject({
    from: '2026-10-02',
    to: '2026-09-01',
  });
  expect(totalCards()).toEqual([['$9.00']]);
  expect(capsuleName(personal(), 'Category')).toBe('Category, Food & Dining');
});

test('[INSIGHTS-60.1] [LEDGER-35.7] [INSIGHTS-71.1] filtered All Time on Expenses carries both currencies across years, and a count returns after clearing', async () => {
  const app = await startExpenses();
  await addExpense({ title: 'Old', date: '2023-12-31', amount: '12' });
  await addExpense({ title: 'Excluded', category: 'Shopping', amount: '4' });
  setRegionCurrency('JPY');
  await addExpense({ title: 'Tea', amount: '300' });
  setRegionCurrency('USD');
  await choose('Expenses', 'Category', food);
  await choosePeriod('Expenses', 'All Time');
  expect(totalLines(expensesRoot())).toEqual(['¥300, $12.00']);
  expect(totalRead(expensesRoot())).toEqual([
    'View expense insights. Spent in All Time ¥300, $12.00.',
  ]);
  await fromExpenses();
  expect(selectedPeriod()).toBe('All Time');
  expect(app.getSearchParams()).toMatchObject({ period: 'all' });
  expect(totalCards()).toEqual([['¥300'], ['$12.00']]);
  expectMenu(['Store', 'Ledger'], 'Store');
  await goBackFromInsights();
  await removeInFilters('Expenses');
  expect(linesIn(expensesRoot())).toContain('3 items');
  expect(totalRead(expensesRoot())).toEqual([]);
});

test('[GROUPS-68.10] [LEDGER-108.4] [INSIGHTS-60.1] changing the currency on an all-time group changes the spoken and visible total each time', async () => {
  await startWithGroups(BRISBANE);
  const shared = { group: 'Brisbane', payer: 'Casey', sharers: [me, 'Blake'] };
  await addGroupExpense({ ...shared, title: 'Coffee', amount: '9' });
  setRegionCurrency('JPY');
  await addGroupExpense({ ...shared, title: 'Tea', amount: '800' });
  setRegionCurrency('USD');
  await showGroup('Brisbane');
  expect(totalRead(group())).toEqual(['Group Total: ¥800, $9.00']);
  await choose('Brisbane', 'Currency', 'JPY');
  expect(linesIn(group())).toContain('All Time');
  expect(linesIn(group())).not.toContain('Group Total');
  expect(totalRead(group())).toEqual(['All Time: ¥800']);
  await fromGroup();
  expect(totalCards('Groups')).toEqual([['¥800', 'Your share: ¥400']]);
  await goBackFromInsights('Groups');
  await pressInCapsule(group, 'Currency', 'USD');
  expect(totalRead(group())).toEqual(['All Time: $9.00']);
  await pressInCapsule(group, 'Currency', 'All');
  expect(linesIn(group())).toContain('Group Total');
  expect(totalRead(group())).toEqual(['Group Total: ¥800, $9.00']);
});

test('[INSIGHTS-64.1] [INSIGHTS-66.1] [INSIGHTS-67.1] [INSIGHTS-24.2] the donut groups small stores only in the chart and leaves both rows tappable', async () => {
  await startExpenses();
  const purchases = [
    ['Elm', '7'],
    ['Oak', '6'],
    ['Pine', '5'],
    ['Ash', '4'],
    ['Cedar', '3'],
    ['Zed', '1'],
    ['Birch', '1'],
  ];
  for (const [store, amount] of purchases)
    await addExpenseAt(store, { title: store + ' purchase', amount });
  await fromExpenses();
  await select('Store');
  expect(totals()).toEqual(['$27.00']);
  expect(chartKinds()).toEqual(['bar']);
  const names = ['Elm', 'Oak', 'Pine', 'Ash', 'Cedar', 'Birch', 'Zed'];
  expect(rows().map(([name]) => name)).toEqual(names);
  const [chart] = chartCategories();
  expect(chart.map(([name, , amount]) => [name, amount])).toEqual([
    ['Elm', 700],
    ['Oak', 600],
    ['Pine', 500],
    ['Ash', 400],
    ['Cedar', 300],
    ['Birch', 100],
    ['Zed', 100],
  ]);
  expect(rowViews().map(dotColors)).toEqual(chart.map(([, color]) => [color]));
  await chooseChart('Donut');
  expect(chartKinds()).toEqual(['donut']);
  expect(
    chartCategories()[0].map(([name, , amount]) => [name, amount]),
  ).toEqual([
    ['Elm', 700],
    ['Oak', 600],
    ['Pine', 500],
    ['Ash', 400],
    ['Cedar', 300],
    ['Others', 200],
  ]);
  expect(rows().map(([name]) => name)).toEqual(names);
  await openCategory('Birch');
  expect(categoryCardTitles('Birch')).toEqual(['Birch purchase']);
});

test('[LEDGER-443.1] [INSIGHTS-64.1] [INSIGHTS-62.1] [INSIGHTS-67.1] combines a store across ledgers on Expenses but offers only group stores on the group screen', async () => {
  await startWithGroups(BRISBANE);
  await addExpenseAt('Elm', { title: 'Personal', amount: '3' });
  await addExpenseAt('Oak', { title: 'Other store', amount: '1' });
  await openNewExpense();
  await fillGroupExpense({
    group: 'Brisbane',
    title: 'Group order',
    sharers: [me, 'Casey'],
    payer: 'Casey',
    amount: '4',
  });
  await chooseStore('Elm');
  await press('Add');
  await expectFormClosed();
  expect(totalLines(expensesRoot())).toEqual(['$6.00']);
  await openFilters('Expenses');
  expect(conditionRow('Store')).toBe('Store, All');
  await pressInRow('Store', 'Elm', 'Oak');
  await closeFilters();
  await fromExpenses();
  expectMenu(['Category', 'Store', 'Ledger'], 'Category');
  await select('Store');
  expect(rows()).toEqual([
    ['Elm', '$5.00 · 83.3%'],
    ['Oak', '$1.00 · 16.7%'],
  ]);
  await openCategory('Elm');
  expect(categorySummary('Elm')).toEqual([
    'October 2026',
    '$5.00',
    '2 expenses',
  ]);
  expect(categoryCardTitles('Elm')).toEqual(['Group order', 'Personal']);
  await goBackFromCategory('Elm');
  await goBackFromInsights();
  await showGroup('Brisbane');
  await openFilters('Brisbane');
  expect(await rowOptions('Store')).toEqual([['Elm', false]]);
});

test('[INSIGHTS-62.1] one selected payer hides Paid By even when the matches include both solo and joint payments', async () => {
  await startWithGroups(BRISBANE);
  const shared = { group: 'Brisbane', sharers: [me, 'Blake'] };
  await addGroupExpense({
    ...shared,
    title: 'Lunch',
    amount: '10',
    payers: [
      ['Blake', '3'],
      ['Casey', '7'],
    ],
  });
  await addGroupExpense({
    ...shared,
    title: 'Milk',
    amount: '4',
    payer: 'Casey',
  });
  await addGroupExpense({
    ...shared,
    title: 'Other',
    amount: '8',
    payer: 'Blake',
  });
  await showGroup('Brisbane');
  await choose('Brisbane', 'Paid by', 'Casey');
  await fromGroup();
  expect(totalCards('Groups')).toEqual([['$14.00', 'Your share: $7.00']]);
  expectMenu(['Category', 'Store'], 'Category', 'Groups');
});

test('[INSIGHTS-64.1] a missing store comes first when a literal No Store ties it on both amount and label', async () => {
  await startExpenses();
  await addExpenseAt('No Store', { title: 'Shop', amount: '3' });
  await addExpense({ title: 'Rent', amount: '3' });
  await fromExpenses();
  await select('Store');
  expect(rowsRead()).toEqual([
    'No Store, $3.00, 50.0 percent',
    'No Store, $3.00, 50.0 percent',
  ]);
  await openCategory('No Store');
  expect(categoryCardTitles('No Store')).toEqual(['Rent']);
});
