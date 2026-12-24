import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { ActionSheetIOS } from 'react-native';
import {
  fireEvent,
  renderHook,
  waitFor,
  within,
} from '@testing-library/react-native';
import {
  addExpense,
  phoneDatabase,
  resetPhone,
  setPhoneClock,
  setRegionCurrency,
  watchAlerts,
} from './ledger-expense-app';
import {
  cardTitles,
  drawnTexts,
  expectOneFadingLine,
  expensesRoot,
  linesIn,
  listTotal,
  shownInOrder,
} from './ledger-expense-list-app';
import { iconsIn } from './shell-actions-app';
import { allowWrites, resetTextSize } from './shell-appearance-app';
import { tapTab } from './shell-tabs-app';
import { NO_EXPENSES, goBackFrom, isOpen, screenOf } from './group-details-app';
import { openArchivedGroup, openArchivedGroups } from './group-archive-app';
import {
  addGroupExpense,
  addToGroup,
  archiveGroup,
  deleteFromGroup,
  groupCardTitles,
  groupCards,
  groupLines,
  memberIds,
  removeFromGroup,
  renameInGroup,
  startWithGroups,
} from './ledger-group-expense-app';
import {
  EVERYONE_SETTLED,
  NO_SPENDING,
  allBalancesLines,
  balanceButtons,
  balanceLines,
  balancesLines,
  closeBalances,
  groupRootCardLines,
  groupTotalButtons,
  groupTotals,
  openBalances,
  showGroup,
} from './group-balances-app';
import {
  expectInsights,
  expectTotals,
  goBackFromInsights,
  openInsights,
  rows,
} from './insights-app';
import {
  chooseLastMonth,
  choosePeriod,
  emptyPeriodTitle,
  periodName,
  totalLines,
} from './ledger-list-period-app';
import {
  chooseSort,
  dateHeadings,
  endSearch,
  listCount,
  noResultsTitle,
  sortOnDateLine,
  sortView,
  typeSearch,
} from './ledger-list-find-app';
import { capsuleRow, choose, removeInFilters } from './ledger-list-filter-app';
import {
  categoryCardTitles,
  categorySummary,
  openCategory,
} from './insights-category-app';
import {
  NO_DELETED,
  actionLabels,
  deleteByAction,
  deletedLines,
  openTrash,
  pressEmptyTrash,
  showDeletedExpenses,
  trashLines,
} from './ledger-trash-app';
import {
  type RepaymentInput,
  deleteRepayment,
  orderOf,
  recordRepayment,
  repaymentRowIcons,
  repaymentRowNames,
  repaymentRowOn,
  repaymentRowTitles,
  repaymentRowsOn,
  storedRepayments,
} from './ledger-repayment-app';
import type { Database } from '../../src/storage';
import { useThemeColors } from '../../src/ui/theme';

// Runs on iOS; ledger-repayment-android.test.tsx checks the row's symbol on Android.
// Each test starts the app as the group expense tests do: its own phone database
// file, in Taipei on 2026-10-30, in a region whose currency is USD unless a test
// adds an expense in another currency, with Taylor saved as your name. It adds group
// expenses through New Expense, records repayments through New Repayment, opened
// from the group's Balances, and reads the repayment rows and the group's amounts
// where the app shows them.

let mockOpen: () => Promise<Database>;

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () => mockOpen(),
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

/** Brisbane, with Casey and Blake added after you. */
const BRISBANE = { Brisbane: ['Casey', 'Blake'] };
const YOU = 'Taylor (You)';
const EVERYONE = [YOU, 'Casey', 'Blake'];

let directory: string;
let file: string;
let alerts: ReturnType<typeof watchAlerts>;

beforeEach(() => {
  jest.clearAllMocks();
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ledger-repayment-list-'));
  file = path.join(directory, 'app.db');
  mockOpen = async () => phoneDatabase(file);
  allowWrites();
  resetPhone();
  alerts = watchAlerts();
  jest
    .spyOn(ActionSheetIOS, 'showActionSheetWithOptions')
    .mockImplementation(() => undefined);
});

afterEach(() => {
  jest.restoreAllMocks();
  resetTextSize();
  fs.rmSync(directory, { recursive: true, force: true });
});

/** The screen of Brisbane, on whichever tab shows it. */
const brisbane = () => screenOf('Brisbane');

/** Adds a Brisbane expense through New Expense: 60.00 USD today, split between all three, unless told otherwise. */
async function spend(
  title: string,
  payer: string,
  {
    amount = '60.00',
    sharers = EVERYONE,
    date,
    currency = 'USD',
  }: {
    amount?: string;
    sharers?: string[];
    date?: string;
    currency?: string;
  } = {},
) {
  setRegionCurrency(currency);
  await addGroupExpense({
    group: 'Brisbane',
    title,
    amount,
    payer,
    sharers,
    date,
  });
  setRegionCurrency('USD');
}

/** Records a repayment in Brisbane; ends on Brisbane's screen. */
const repay = (input: RepaymentInput) => recordRepayment('Brisbane', input);

/** Starts with Brisbane and Dinner, 60.00 USD today that `payer` pays, split between all three. */
async function startWithDinner(payer = YOU) {
  const app = await startWithGroups(BRISBANE);
  await spend('Dinner', payer);
  return app;
}

/** Taylor pays for Dinner, 60.00 split between all three; Taxi, 20.00 between Casey and Blake; and Tickets, 20.00 for Blake alone: nets of +80.00, -30.00 and -50.00. */
async function startWithTaylorsThree() {
  await startWithGroups(BRISBANE);
  await spend('Dinner', YOU);
  await spend('Taxi', YOU, { amount: '20.00', sharers: ['Casey', 'Blake'] });
  await spend('Tickets', YOU, { amount: '20.00', sharers: ['Blake'] });
}

/** Sushi, 3000 JPY that Casey pays for Taylor and Casey. */
const addSushi = () =>
  spend('Sushi', 'Casey', {
    amount: '3000',
    sharers: [YOU, 'Casey'],
    currency: 'JPY',
  });

/** Opens Brisbane's Balances from its screen and reads the lines of its blocks. */
async function brisbaneBalances() {
  await showGroup('Brisbane');
  await openBalances('Brisbane');
  return balancesLines();
}

// Repayment rows on the group's screen

test('[LEDGER-350.3] lists a repayment to you as a row that is one button, without Delete expense, under the date it shares with the cards', async () => {
  await startWithDinner();

  await repay({ from: 'Casey', to: YOU, amount: '20' });

  await waitFor(() =>
    expect(repaymentRowNames('Brisbane')).toEqual([
      'Casey paid you, $20.00, Repayment, Oct 30, 2026',
    ]),
  );
  const [row] = repaymentRowsOn('Brisbane');
  expect(linesIn(row)).toEqual(['Casey paid you', '$20.00', 'Repayment']);
  const expected = ['Oct 30, 2026', 'Casey paid you', 'Dinner'];
  expect(shownInOrder(groupLines('Brisbane'), expected)).toEqual(expected);
  expect(dateHeadings(brisbane())).toEqual(['Oct 30, 2026']);
  expect(groupCardTitles('Brisbane')).toEqual(['Dinner']);
  expect(within(brisbane()).queryAllByRole('button')).toContain(row);
  expect(
    within(row)
      .queryAllByRole('button')
      .filter((button) => button !== row),
  ).toHaveLength(0);
  expect(actionLabels(row)).not.toContain('Delete expense');
});

test('[LEDGER-350.3] names a repayment from you You paid <receiver> and one between others by both names', async () => {
  await startWithDinner('Casey');

  await repay({ to: 'Casey', amount: '5' });
  await repay({ from: 'Blake', to: 'Casey', amount: '12.50' });

  await waitFor(() =>
    expect(repaymentRowNames('Brisbane')).toEqual([
      'Blake paid Casey, $12.50, Repayment, Oct 30, 2026',
      'You paid Casey, $5.00, Repayment, Oct 30, 2026',
    ]),
  );
});

test('[LEDGER-350.3] draws the arrow.left.arrow.right symbol on a repayment row, which a screen reader does not read', async () => {
  await startWithDinner();

  await repay({ from: 'Casey', to: YOU, amount: '20' });

  const row = repaymentRowOn('Brisbane', 'Casey paid you');
  expect(repaymentRowIcons(row)).toEqual(['arrow.left.arrow.right']);
  expect(repaymentRowNames('Brisbane')).toEqual([
    'Casey paid you, $20.00, Repayment, Oct 30, 2026',
  ]);
});

test('[LEDGER-350.3] draws the symbol of a repayment row in the color of secondary text', async () => {
  // Before the app starts: a hook's render becomes what `screen` queries.
  const { textMuted } = (await renderHook(() => useThemeColors())).result
    .current;
  await startWithDinner();

  await repay({ from: 'Casey', to: YOU, amount: '20' });

  const row = repaymentRowOn('Brisbane', 'Casey paid you');
  expect(iconsIn(row, 'ios').map(({ name, color }) => [name, color])).toEqual([
    ['arrow.left.arrow.right', textMuted],
  ]);
});

test('[LEDGER-350.3] [SHELL-68.1] keeps a long name on one line that fades out, with the amount whole and the whole name read', async () => {
  const long = 'a'.repeat(200);
  await startWithDinner();
  await repay({ from: 'Casey', to: YOU, amount: '20' });
  await goBackFrom('Brisbane');

  await renameInGroup('Brisbane', 'Casey', long);
  await showGroup('Brisbane');

  await waitFor(() =>
    expect(repaymentRowNames('Brisbane')).toEqual([
      `${long} paid you, $20.00, Repayment, Oct 30, 2026`,
    ]),
  );
  const [row] = repaymentRowsOn('Brisbane');
  const [title] = drawnTexts(row, `${long} paid you`);
  expectOneFadingLine(title);
  expect(drawnTexts(row, '$20.00')).toHaveLength(1);
});

test('[LEDGER-350.3] names a renamed member by the new name and a former member by the name kept', async () => {
  await startWithDinner();
  await repay({ from: 'Blake', to: 'Casey', amount: '12.50' });
  await goBackFrom('Brisbane');
  await renameInGroup('Brisbane', 'Casey', 'Cass');
  await removeFromGroup('Brisbane', 'Blake');

  await showGroup('Brisbane');

  await waitFor(() =>
    expect(repaymentRowTitles('Brisbane')).toEqual(['Blake paid Cass']),
  );
});

/** Today's Dinner, then Casey pays Taylor 20.00 today, then today's Taxi, then Blake pays Taylor 5.00 on 2026-10-28; ends on Brisbane's screen. */
async function startWithFour() {
  await startWithGroups(BRISBANE);
  await spend('Dinner', YOU);
  await repay({ from: 'Casey', to: YOU, amount: '20' });
  await spend('Taxi', YOU, { amount: '25.00' });
  await repay({ from: 'Blake', to: YOU, amount: '5', date: '2026-10-28' });
  await showGroup('Brisbane');
}

test('[LEDGER-350.3] orders repayment rows among the cards by date, then by when each was saved, newest first', async () => {
  await startWithFour();

  const expected = [
    'Oct 30, 2026',
    'Taxi',
    'Casey paid you',
    'Dinner',
    'Oct 28, 2026',
    'Blake paid you',
  ];
  await waitFor(() =>
    expect(shownInOrder(groupLines('Brisbane'), expected)).toEqual(expected),
  );
  expect(dateHeadings(brisbane())).toEqual(['Oct 30, 2026', 'Oct 28, 2026']);
});

test('[LEDGER-350.3] orders repayment rows among the cards by the order chosen for the screen', async () => {
  await startWithFour();
  const order = () => orderOf(groupLines('Brisbane'), ['Dinner', 'Taxi']);
  await waitFor(() => expect(order()).toHaveLength(4));

  await chooseSort(brisbane(), 'Oldest First');
  await waitFor(() =>
    expect(order()).toEqual([
      'Blake paid you',
      'Dinner',
      'Casey paid you',
      'Taxi',
    ]),
  );

  await chooseSort(brisbane(), 'Highest Amount');
  await waitFor(() =>
    expect(order()).toEqual([
      'Dinner',
      'Taxi',
      'Casey paid you',
      'Blake paid you',
    ]),
  );
});

test('[LEDGER-350.3] orders repayment rows among the cards from the lowest amount', async () => {
  await startWithFour();
  const order = () => orderOf(groupLines('Brisbane'), ['Dinner', 'Taxi']);
  await waitFor(() => expect(order()).toHaveLength(4));

  await chooseSort(brisbane(), 'Lowest Amount');

  await waitFor(() =>
    expect(order()).toEqual([
      'Blake paid you',
      'Casey paid you',
      'Taxi',
      'Dinner',
    ]),
  );
});

test.each(['Highest Amount', 'Lowest Amount'])(
  '[LEDGER-350.3] [LEDGER-121.1] orders a card and repayment rows of one amount as Newest First does under %s',
  async (sort) => {
    await startWithGroups(BRISBANE);
    await spend('Dinner', YOU, { amount: '20.00' });
    await repay({ from: 'Casey', to: YOU, amount: '20' });
    await repay({ from: 'Blake', to: YOU, amount: '20', date: '2026-10-28' });
    const order = () => orderOf(groupLines('Brisbane'), ['Dinner']);
    await waitFor(() => expect(order()).toHaveLength(3));

    await chooseSort(brisbane(), sort);

    await waitFor(() =>
      expect(order()).toEqual(['Casey paid you', 'Dinner', 'Blake paid you']),
    );
  },
);

test('[LEDGER-350.3] [LEDGER-121.1] puts the one saved later first under Recently Edited when a card and a repayment row were written at one moment', async () => {
  // The clock is put back to the moment the app started at before each of the three is
  // saved; at most a retry inside a helper moves it on by milliseconds.
  await startWithGroups(BRISBANE);
  afterMinutes(0);
  await spend('Dinner', YOU);
  afterMinutes(0);
  await repay({ from: 'Casey', to: YOU, amount: '20' });
  afterMinutes(0);
  await spend('Taxi', YOU, { amount: '25.00' });
  await showGroup('Brisbane');
  const order = () => orderOf(groupLines('Brisbane'), ['Dinner', 'Taxi']);
  await waitFor(() => expect(order()).toHaveLength(3));

  await chooseSort(brisbane(), 'Recently Edited');

  await waitFor(() =>
    expect(order()).toEqual(['Taxi', 'Casey paid you', 'Dinner']),
  );
});

/** Puts the phone's clock `minutes` after the moment the app started at. */
const afterMinutes = (minutes: number) =>
  setPhoneClock(
    'Asia/Taipei',
    new Date(Date.parse('2026-10-30T04:00:00Z') + minutes * 60_000)
      .toISOString()
      .replace('.000Z', 'Z'),
  );

test('[LEDGER-350.3] places a repayment by the moment it was recorded under Recently Edited, not by its date and not after the cards', async () => {
  await startWithGroups(BRISBANE);
  afterMinutes(1);
  await spend('Dinner', YOU);
  afterMinutes(2);
  await spend('Taxi', YOU, { amount: '25.00' });
  afterMinutes(3);
  // Dated before both expenses, recorded after both.
  await repay({ from: 'Casey', to: YOU, amount: '20', date: '2026-10-28' });
  await showGroup('Brisbane');
  const order = () => orderOf(groupLines('Brisbane'), ['Dinner', 'Taxi']);
  await waitFor(() =>
    expect(order()).toEqual(['Taxi', 'Dinner', 'Casey paid you']),
  );

  await chooseSort(brisbane(), 'Recently Edited');

  await waitFor(() =>
    expect(order()).toEqual(['Casey paid you', 'Taxi', 'Dinner']),
  );
});

test('[LEDGER-350.3] keeps a repayment where it was recorded within its day after the expense saved just before it is deleted for good', async () => {
  await startWithGroups(BRISBANE);
  await spend('Dinner', YOU);
  // A personal expense, the last one saved before the repayment.
  await tapTab('Expenses');
  await addExpense();
  await repay({ from: 'Casey', to: YOU, amount: '20' });
  await spend('Taxi', YOU, { amount: '25.00' });
  await showGroup('Brisbane');
  const order = () => orderOf(groupLines('Brisbane'), ['Dinner', 'Taxi']);
  await waitFor(() =>
    expect(order()).toEqual(['Taxi', 'Casey paid you', 'Dinner']),
  );

  await tapTab('Expenses');
  await deleteByAction('Coffee run');
  await openTrash();
  await pressEmptyTrash();
  await alerts.choose('Empty Trash');
  await waitFor(() => expect(trashLines()).toEqual([NO_DELETED]));

  await showGroup('Brisbane');
  await waitFor(() => expect(groupCardTitles('Brisbane')).toHaveLength(2));
  expect(order()).toEqual(['Taxi', 'Casey paid you', 'Dinner']);
});

test("[LEDGER-350.3] [LEDGER-122.5] keeps the sort button on the first date's line when a repayment row starts the list", async () => {
  await startWithGroups(BRISBANE);
  await spend('Dinner', YOU, { date: '2026-10-28' });
  await repay({ from: 'Casey', to: YOU, amount: '20' });
  await showGroup('Brisbane');

  const expected = ['Oct 30, 2026', 'Casey paid you', 'Oct 28, 2026', 'Dinner'];
  await waitFor(() =>
    expect(shownInOrder(groupLines('Brisbane'), expected)).toEqual(expected),
  );
  expect(sortOnDateLine(brisbane(), 'Oct 30, 2026')).toBe(true);
  expect(sortOnDateLine(brisbane(), 'Oct 28, 2026')).toBe(false);
});

test('[LEDGER-350.3] lists the repayments dated in the period, under the notice of a period with no expense and without a sort button', async () => {
  await startWithDinner();
  await repay({ from: 'Casey', to: YOU, amount: '20' });
  await repay({ from: 'Blake', to: YOU, amount: '5', date: '2026-09-30' });

  await choosePeriod('Brisbane', 'This Month');
  await waitFor(() =>
    expect(repaymentRowTitles('Brisbane')).toEqual(['Casey paid you']),
  );
  expect(groupCardTitles('Brisbane')).toEqual(['Dinner']);

  await chooseLastMonth('Brisbane');
  const expected = [
    'No Expenses in September 2026',
    'Sep 30, 2026',
    'Blake paid you',
  ];
  await waitFor(() =>
    expect(shownInOrder(groupLines('Brisbane'), expected)).toEqual(expected),
  );
  expect(emptyPeriodTitle(brisbane())).toBe('No Expenses in September 2026');
  expect(repaymentRowTitles('Brisbane')).toEqual(['Blake paid you']);
  expect(sortView(brisbane())).toBeUndefined();
});

test('[LEDGER-350.3] lists the repayments of a group whose expenses are all in the Trash, under its note', async () => {
  await startWithDinner();
  await repay({ from: 'Casey', to: YOU, amount: '20' });

  await deleteFromGroup('Brisbane', 'Dinner');

  const expected = [NO_EXPENSES, 'Oct 30, 2026', 'Casey paid you'];
  await waitFor(() =>
    expect(shownInOrder(groupLines('Brisbane'), expected)).toEqual(expected),
  );
  expect(groupCards('Brisbane')).toHaveLength(0);
});

test('[LEDGER-350.3] lists the repayments on the screen of an archived group', async () => {
  await startWithDinner();
  await repay({ from: 'Casey', to: YOU, amount: '20' });
  await goBackFrom('Brisbane');
  await archiveGroup('Brisbane');

  await openArchivedGroups();
  await openArchivedGroup('Brisbane');

  await waitFor(() =>
    expect(repaymentRowTitles('Brisbane')).toEqual(['Casey paid you']),
  );
});

// Filters and search

test('[LEDGER-351.1] hides repayment rows while a filter is on, counts only expenses, and keeps the repayment in your net balance', async () => {
  await startWithDinner();
  await repay({ from: 'Casey', to: YOU, amount: '20' });
  await waitFor(() =>
    expect(repaymentRowTitles('Brisbane')).toEqual(['Casey paid you']),
  );

  await choose('Brisbane', 'Paid by', 'You');

  await waitFor(() => expect(repaymentRowsOn('Brisbane')).toHaveLength(0));
  expect(groupCardTitles('Brisbane')).toEqual(['Dinner']);
  expect(listCount(brisbane())).toBe('1 item');
  expect(balanceLines('Brisbane')).toEqual(["You're owed $20.00"]);
});

test('[LEDGER-351.1] hides repayment rows during a search, whatever is searched for', async () => {
  await startWithDinner();
  await repay({ from: 'Casey', to: YOU, amount: '20' });
  await waitFor(() =>
    expect(repaymentRowTitles('Brisbane')).toEqual(['Casey paid you']),
  );

  await typeSearch('Brisbane', 'paid');
  expect(repaymentRowsOn('Brisbane')).toHaveLength(0);
  await typeSearch('Brisbane', 'casey');
  expect(repaymentRowsOn('Brisbane')).toHaveLength(0);

  await endSearch('Brisbane');
  await waitFor(() =>
    expect(repaymentRowTitles('Brisbane')).toEqual(['Casey paid you']),
  );
});

test('[LEDGER-351.1] shows the repayment rows again once the filters are cleared', async () => {
  await startWithDinner();
  await repay({ from: 'Casey', to: YOU, amount: '20' });
  await choose('Brisbane', 'Paid by', 'You');
  await waitFor(() => expect(capsuleRow(brisbane())).toBeDefined());

  await removeInFilters('Brisbane');

  await waitFor(() =>
    expect(repaymentRowTitles('Brisbane')).toEqual(['Casey paid you']),
  );
});

// After saving

test('[LEDGER-352.1] moves the group screen to the month of a repayment saved outside its period, and leaves the expense list alone', async () => {
  await startWithDinner();
  const expensesPeriod = periodName(expensesRoot());
  await showGroup('Brisbane');
  await choosePeriod('Brisbane', 'This Month');
  await waitFor(() => expect(periodName(brisbane())).toBe('October 2026'));

  await repay({ from: 'Casey', to: YOU, amount: '20', date: '2026-09-30' });

  await waitFor(() => expect(periodName(brisbane())).toBe('September 2026'));
  expect(repaymentRowTitles('Brisbane')).toEqual(['Casey paid you']);
  await tapTab('Expenses');
  expect(periodName(expensesRoot())).toBe(expensesPeriod);
});

test('[LEDGER-352.1] keeps the period when the repayment is dated inside it', async () => {
  await startWithDinner();

  await repay({ from: 'Casey', to: YOU, amount: '20' });
  await waitFor(() =>
    expect(repaymentRowTitles('Brisbane')).toEqual(['Casey paid you']),
  );
  expect(periodName(brisbane())).toBe('Group Total');

  await choosePeriod('Brisbane', 'This Month');
  await repay({ from: 'Blake', to: YOU, amount: '5' });
  await waitFor(() => expect(repaymentRowsOn('Brisbane')).toHaveLength(2));
  expect(periodName(brisbane())).toBe('October 2026');
});

test('[LEDGER-352.1] removes the filters of the group screen when a repayment is saved', async () => {
  await startWithDinner();
  await spend('Taxi', 'Casey', { amount: '25.00' });
  await showGroup('Brisbane');
  await choose('Brisbane', 'Paid by', 'Casey');
  await waitFor(() => expect(groupCardTitles('Brisbane')).toEqual(['Taxi']));

  await repay({ from: 'Casey', to: YOU, amount: '20' });

  await waitFor(() =>
    expect(repaymentRowTitles('Brisbane')).toEqual(['Casey paid you']),
  );
  expect(capsuleRow(brisbane())).toBeUndefined();
  expect(groupCardTitles('Brisbane')).toEqual(['Taxi', 'Dinner']);
});

// Repayments are not expenses

test('[LEDGER-353.2] leaves a repayment to you and one you made out of the total of the group and of the Insights of the group and of your own', async () => {
  await startWithDinner();
  await repay({ from: 'Casey', to: YOU, amount: '20' });
  // One you made is no spending of yours either.
  await repay({ to: 'Casey', amount: '5' });
  await waitFor(() =>
    expect(repaymentRowTitles('Brisbane')).toEqual([
      'You paid Casey',
      'Casey paid you',
    ]),
  );

  expect(groupTotals('Brisbane')).toEqual(['Group Total: $60.00']);
  await fireEvent.press(groupTotalButtons('Brisbane')[0]);
  await expectInsights('Groups');
  await expectTotals(['$60.00'], 'Groups');
  await goBackFromInsights('Groups');
  await openInsights();
  await expectTotals(['$20.00']);
});

test('[LEDGER-353.2] leaves a repayment to you and one you made out of the expense list, its total and its search', async () => {
  await startWithDinner();
  await repay({ from: 'Casey', to: YOU, amount: '20' });
  await repay({ to: 'Casey', amount: '5' });
  expect(await storedRepayments(file)).toHaveLength(2);

  await tapTab('Expenses');

  await waitFor(() => expect(cardTitles()).toEqual(['Dinner']));
  expect(listTotal()).toEqual(['$20.00']);
  expect(linesIn(expensesRoot()).filter((line) => / paid /.test(line))).toEqual(
    [],
  );
  await typeSearch('Expenses', 'paid');
  await waitFor(() =>
    expect(noResultsTitle(expensesRoot())).toBe('No Results for “paid”'),
  );
  expect(cardTitles()).toEqual([]);
});

test("[LEDGER-353.2] leaves repayments out of the categories of the group's Insights and out of a category's expenses and their count", async () => {
  const FOOD = 'Food & Dining';
  await startWithDinner();
  await repay({ from: 'Casey', to: YOU, amount: '20' });
  await repay({ to: 'Casey', amount: '5' });
  await waitFor(() => expect(repaymentRowsOn('Brisbane')).toHaveLength(2));

  await fireEvent.press(groupTotalButtons('Brisbane')[0]);
  await expectInsights('Groups');

  await waitFor(() =>
    expect(rows('Groups')).toEqual([[FOOD, '$60.00 · 100.0%']]),
  );
  await openCategory(FOOD, 'Groups');
  await waitFor(() =>
    expect(categorySummary(FOOD, 'Groups').slice(1)).toEqual([
      '$60.00',
      '1 expense',
    ]),
  );
  expect(categoryCardTitles(FOOD, 'Groups')).toEqual(['Dinner']);
});

test('[LEDGER-353.2] leaves a repayment out of Deleted Expenses', async () => {
  await startWithDinner();
  await repay({ from: 'Casey', to: YOU, amount: '20' });
  expect(await storedRepayments(file)).toHaveLength(1);

  await showDeletedExpenses('Brisbane');

  await waitFor(() => expect(deletedLines()).toEqual([NO_DELETED]));
});

// The group's total

test('[GROUPS-68.10] leaves a repayment out of the Group Total', async () => {
  await startWithDinner();

  await repay({ from: 'Casey', to: YOU, amount: '20' });

  await waitFor(() =>
    expect(repaymentRowTitles('Brisbane')).toEqual(['Casey paid you']),
  );
  expect(groupTotals('Brisbane')).toEqual(['Group Total: $60.00']);
});

test('[GROUPS-68.10] keeps the period row and shows — for a group left with repayments only', async () => {
  await startWithDinner();
  await repay({ from: 'Casey', to: YOU, amount: '20' });

  await deleteFromGroup('Brisbane', 'Dinner');

  await waitFor(() =>
    expect(groupTotals('Brisbane')).toEqual(['Group Total: nothing']),
  );
  expect(periodName(brisbane())).toBe('Group Total');
  expect(totalLines(brisbane())).toEqual(['—']);
});

// Your net balance

test.each([
  ['part of what you owe', YOU, '5', 'You owe $15.00'],
  ['all you owe', YOU, '20', 'Settled up'],
  ['more than you owe', YOU, '25', "You're owed $5.00"],
  ['between two others', 'Blake', '20', 'You owe $20.00'],
])(
  '[GROUPS-69.7] counts a repayment of %s in your net balance',
  async (_, from, amount, expected) => {
    await startWithDinner('Casey');
    await showGroup('Brisbane');
    expect(balanceLines('Brisbane')).toEqual(['You owe $20.00']);

    await repay({ from, to: 'Casey', amount });

    await waitFor(() => expect(repaymentRowsOn('Brisbane')).toHaveLength(1));
    expect(balanceLines('Brisbane')).toEqual([expected]);
    expect(balanceButtons('Brisbane')).toHaveLength(1);
    await fireEvent.press(balanceButtons('Brisbane')[0]);
    await waitFor(() => expect(isOpen('Balances')).toBe(true));
  },
);

test('[GROUPS-69.7] keeps a repayment in one currency out of the net balance of another', async () => {
  await startWithDinner();
  await addSushi();
  await showGroup('Brisbane');
  expect(balanceLines('Brisbane')).toEqual([
    'You owe ¥1,500',
    "You're owed $40.00",
  ]);

  await repay({ to: 'Casey', currency: 'JPY', amount: '1500' });

  await waitFor(() =>
    expect(balanceLines('Brisbane')).toEqual(["You're owed $40.00"]),
  );
});

test('[GROUPS-69.7] says Settled up once repayments bring your net to 0 in both currencies', async () => {
  await startWithDinner('Casey');
  await spend('Ramen', YOU, {
    amount: '3000',
    sharers: [YOU, 'Casey'],
    currency: 'JPY',
  });
  await showGroup('Brisbane');
  expect(balanceLines('Brisbane')).toEqual([
    'You owe $20.00',
    "You're owed ¥1,500",
  ]);

  await repay({ to: 'Casey', currency: 'USD', amount: '20' });
  await repay({ from: 'Casey', to: YOU, currency: 'JPY', amount: '1500' });

  await waitFor(() => expect(balanceLines('Brisbane')).toEqual(['Settled up']));
});

test('[GROUPS-69.7] keeps both lines when nets of two currencies would cancel only if their minor units were added', async () => {
  // Lunch, 30.00 USD that Casey pays for Taylor and Casey: you owe 1500 cents.
  await startWithGroups(BRISBANE);
  await spend('Lunch', 'Casey', { amount: '30.00', sharers: [YOU, 'Casey'] });
  // Ramen, 3000 JPY that Taylor pays for Taylor and Casey: you are owed 1500 yen.
  await spend('Ramen', YOU, {
    amount: '3000',
    sharers: [YOU, 'Casey'],
    currency: 'JPY',
  });
  // Two USD repayments that cancel each other: neither net changes in the end.
  await repay({ to: 'Casey', currency: 'USD', amount: '5' });
  await repay({ from: 'Casey', to: YOU, currency: 'USD', amount: '5' });

  await showGroup('Brisbane');

  await waitFor(() =>
    expect(balanceLines('Brisbane')).toEqual([
      'You owe $15.00',
      "You're owed ¥1,500",
    ]),
  );
});

test('[GROUPS-69.7] shows the cent that is left when you repay 19.99 of the 20.00 you owe', async () => {
  await startWithDinner('Casey');

  await repay({ to: 'Casey', amount: '19.99' });

  await waitFor(() =>
    expect(balanceLines('Brisbane')).toEqual(['You owe $0.01']),
  );
});

test('[GROUPS-69.7] shows your net balance for a group left with repayments only', async () => {
  await startWithDinner('Casey');
  await repay({ to: 'Casey', amount: '20' });

  await deleteFromGroup('Brisbane', 'Dinner');

  await waitFor(() =>
    expect(balanceLines('Brisbane')).toEqual(["You're owed $20.00"]),
  );
  const expected = ['Group Total', '—', '$20.00', "You're owed"];
  expect(shownInOrder(groupLines('Brisbane'), expected)).toEqual(expected);
});

test('[GROUPS-69.7] counts a repayment dated outside the period in your net balance', async () => {
  await startWithDinner('Casey');
  await repay({ to: 'Casey', amount: '20', date: '2026-09-30' });

  await choosePeriod('Brisbane', 'This Month');

  await waitFor(() => expect(periodName(brisbane())).toBe('October 2026'));
  expect(repaymentRowsOn('Brisbane')).toHaveLength(0);
  expect(balanceLines('Brisbane')).toEqual(['Settled up']);
});

// Balances

test('[GROUPS-71.4] adds Repaid and Received to the rows of those a repayment names, and counts it in their nets', async () => {
  await startWithTaylorsThree();

  await repay({ from: 'Casey', to: YOU, amount: '10' });

  expect(await brisbaneBalances()).toEqual([
    YOU,
    'Is Owed $70.00',
    'Paid $100.00 · Share $20.00 · Received $10.00',
    'Casey',
    'Owes $20.00',
    'Share $30.00 · Repaid $10.00',
    'Blake',
    'Owes $50.00',
    'Share $50.00',
  ]);
});

test('[GROUPS-71.4] shows everyone Settled up once every debt is repaid', async () => {
  await startWithTaylorsThree();

  await repay({ from: 'Casey', to: YOU, amount: '30' });
  await repay({ from: 'Blake', to: YOU, amount: '50' });

  expect(await brisbaneBalances()).toEqual([
    YOU,
    'Settled up',
    'Paid $100.00 · Share $20.00 · Received $80.00',
    'Casey',
    'Settled up',
    'Share $30.00 · Repaid $30.00',
    'Blake',
    'Settled up',
    'Share $50.00 · Repaid $50.00',
  ]);
});

test('[GROUPS-71.4] shows someone who repaid too much as owed the rest', async () => {
  await startWithTaylorsThree();

  await repay({ from: 'Casey', to: YOU, amount: '40' });

  expect(await brisbaneBalances()).toEqual([
    YOU,
    'Is Owed $40.00',
    'Paid $100.00 · Share $20.00 · Received $40.00',
    'Casey',
    'Is Owed $10.00',
    'Share $30.00 · Repaid $40.00',
    'Blake',
    'Owes $50.00',
    'Share $50.00',
  ]);
});

test('[GROUPS-71.4] shows both amounts for someone who repaid and received', async () => {
  await startWithTaylorsThree();

  await repay({ from: 'Casey', to: YOU, amount: '10' });
  await repay({ from: YOU, to: 'Casey', amount: '4' });

  expect((await brisbaneBalances()).slice(0, 6)).toEqual([
    YOU,
    'Is Owed $74.00',
    'Paid $100.00 · Share $20.00 · Repaid $4.00 · Received $10.00',
    'Casey',
    'Owes $24.00',
    'Share $30.00 · Repaid $10.00 · Received $4.00',
  ]);
});

test('[GROUPS-71.4] keeps the block of a currency that only a repayment uses', async () => {
  await startWithDinner();
  await addSushi();
  await repay({ to: 'Casey', currency: 'JPY', amount: '1500' });

  await deleteFromGroup('Brisbane', 'Sushi');

  const lines = await brisbaneBalances();
  expect(lines.slice(0, lines.indexOf('USD'))).toEqual([
    'JPY',
    YOU,
    'Is Owed ¥1,500',
    'Repaid ¥1,500',
    'Casey',
    'Owes ¥1,500',
    'Received ¥1,500',
    'Blake',
    'Settled up',
  ]);
  expect(lines).toContain('USD');
});

test('[GROUPS-71.4] lists a former member whom only a repayment names', async () => {
  await startWithGroups(BRISBANE);
  await spend('Coffee', YOU, { amount: '20.00', sharers: [YOU] });
  await repay({ from: 'Blake', to: 'Casey', amount: '5' });
  await goBackFrom('Brisbane');

  await removeFromGroup('Brisbane', 'Blake');

  expect(await brisbaneBalances()).toEqual([
    YOU,
    'Settled up',
    'Paid $20.00 · Share $20.00',
    'Casey',
    'Owes $5.00',
    'Received $5.00',
    'Blake',
    'Is Owed $5.00',
    'Repaid $5.00',
  ]);
});

// The group's card

// Everyone is settled up

test('[GROUPS-181.1] says Everyone is settled up at the top of Balances once every debt is repaid', async () => {
  await startWithDinner();
  await repay({ from: 'Casey', to: YOU, amount: '20' });
  await showGroup('Brisbane');
  await openBalances('Brisbane');
  expect(allBalancesLines()).not.toContain(EVERYONE_SETTLED);
  await closeBalances();

  await repay({ from: 'Blake', to: YOU, amount: '20' });
  await showGroup('Brisbane');
  await openBalances('Brisbane');

  await waitFor(() =>
    expect(allBalancesLines().slice(0, 2)).toEqual([
      EVERYONE_SETTLED,
      'Record Repayment',
    ]),
  );
  expect(balancesLines().filter((line) => line === 'Settled up')).toHaveLength(
    3,
  );
  // Text, not a button.
  expect(
    within(screenOf('Balances')).queryByRole('button', {
      name: EVERYONE_SETTLED,
    }),
  ).toBeNull();
});

test('[GROUPS-181.1] does not say Everyone is settled up while you are settled and someone else is not', async () => {
  await startWithDinner('Casey');
  await repay({ to: 'Casey', amount: '20' });
  await showGroup('Brisbane');
  await waitFor(() => expect(balanceLines('Brisbane')).toEqual(['Settled up']));

  await openBalances('Brisbane');

  await waitFor(() => expect(balancesLines()).toContain('Owes $20.00'));
  expect(balancesLines().slice(0, 2)).toEqual([YOU, 'Settled up']);
  expect(allBalancesLines()).not.toContain(EVERYONE_SETTLED);
});

test('[GROUPS-181.1] waits for every currency: one settled block is not enough, and two are', async () => {
  await startWithGroups(BRISBANE);
  await spend('Lunch', YOU, { amount: '30.00', sharers: [YOU, 'Casey'] });
  await addSushi();
  await repay({ from: 'Casey', to: YOU, currency: 'USD', amount: '15' });
  await showGroup('Brisbane');
  await openBalances('Brisbane');
  // Every row of the USD block is settled; Taylor still owes ¥1,500.
  await waitFor(() => expect(balancesLines()).toContain('Owes ¥1,500'));
  expect(
    balancesLines()
      .slice(balancesLines().indexOf('USD'))
      .filter((line) => /^(Owes|Is Owed) /.test(line)),
  ).toHaveLength(0);
  expect(allBalancesLines()).not.toContain(EVERYONE_SETTLED);
  await closeBalances();

  await repay({ to: 'Casey', currency: 'JPY', amount: '1500' });
  await showGroup('Brisbane');
  await openBalances('Brisbane');

  await waitFor(() => expect(allBalancesLines()[0]).toBe(EVERYONE_SETTLED));
});

test('[GROUPS-181.1] does not say Everyone is settled up when the nets of two currencies only cancel as numbers', async () => {
  await startWithGroups(BRISBANE);
  // You owe Casey $15.00 and Casey owes you ¥1,500.
  await spend('Lunch', 'Casey', { amount: '30.00', sharers: [YOU, 'Casey'] });
  await spend('Ramen', YOU, {
    amount: '3000',
    sharers: [YOU, 'Casey'],
    currency: 'JPY',
  });
  await repay({ to: 'Casey', currency: 'USD', amount: '5' });
  await repay({ from: 'Casey', to: YOU, currency: 'USD', amount: '5' });
  await showGroup('Brisbane');

  await openBalances('Brisbane');

  await waitFor(() => expect(balancesLines()).toContain('Owes $15.00'));
  expect(allBalancesLines()).not.toContain(EVERYONE_SETTLED);
});

test('[GROUPS-181.1] counts a former member who still owes', async () => {
  await startWithDinner();
  await repay({ from: 'Casey', to: YOU, amount: '20' });
  await goBackFrom('Brisbane');
  await removeFromGroup('Brisbane', 'Blake');
  await showGroup('Brisbane');
  await openBalances('Brisbane');
  await waitFor(() => expect(balancesLines()).toContain('Owes $20.00'));
  expect(allBalancesLines()).not.toContain(EVERYONE_SETTLED);
  await closeBalances();

  await repay({ from: 'Blake', to: YOU, amount: '20' });
  await showGroup('Brisbane');
  await openBalances('Brisbane');

  await waitFor(() => expect(allBalancesLines()[0]).toBe(EVERYONE_SETTLED));
});

test('[GROUPS-181.1] says Everyone is settled up in the Balances of an archived group, which has no Record Repayment', async () => {
  await startWithDinner();
  await repay({ from: 'Casey', to: YOU, amount: '20' });
  await repay({ from: 'Blake', to: YOU, amount: '20' });
  await goBackFrom('Brisbane');
  await archiveGroup('Brisbane');
  await openArchivedGroups();
  await openArchivedGroup('Brisbane');

  await fireEvent.press(balanceButtons('Brisbane')[0]);
  await waitFor(() => expect(isOpen('Balances')).toBe(true));

  await waitFor(() =>
    expect(allBalancesLines().slice(0, 2)).toEqual([EVERYONE_SETTLED, YOU]),
  );
});

test("[GROUPS-73.4] shows Settled up on the group's card once you repaid what you owed", async () => {
  await startWithDinner('Casey');
  await repay({ to: 'Casey', amount: '20' });

  await goBackFrom('Brisbane');

  await waitFor(() =>
    expect(groupRootCardLines('Brisbane').slice(-2)).toEqual([
      'Your share: $20.00',
      'Settled up',
    ]),
  );
});

test('[GROUPS-73.4] shows a share of $0.00 and your net balance on the card of a group left with repayments only', async () => {
  await startWithDinner('Casey');
  await repay({ to: 'Casey', amount: '20' });
  await deleteFromGroup('Brisbane', 'Dinner');

  await goBackFrom('Brisbane');

  await waitFor(() =>
    expect(groupRootCardLines('Brisbane').slice(-2)).toEqual([
      'Your share: $0.00',
      "You're owed: $20.00",
    ]),
  );
  expect(groupRootCardLines('Brisbane')).not.toContain(NO_SPENDING);
});

// Expenses in the Trash

test('[GROUPS-75.3] counts the repayments of a group whose expenses are all in the Trash', async () => {
  await startWithDinner();
  await spend('Taxi', 'Casey', { amount: '30.00' });
  await repay({ from: 'Casey', to: YOU, amount: '10' });

  await deleteFromGroup('Brisbane', 'Dinner');
  await deleteFromGroup('Brisbane', 'Taxi');

  await waitFor(() =>
    expect(balanceLines('Brisbane')).toEqual(['You owe $10.00']),
  );
  expect(periodName(brisbane())).toBe('Group Total');
  expect(groupTotals('Brisbane')).toEqual(['Group Total: nothing']);
  expect(groupLines('Brisbane')).toContain(NO_EXPENSES);
  await openBalances('Brisbane');
  expect(balancesLines()).toEqual([
    YOU,
    'Owes $10.00',
    'Received $10.00',
    'Casey',
    'Is Owed $10.00',
    'Repaid $10.00',
    'Blake',
    'Settled up',
  ]);
});

// An archived group's notice

test('[GROUPS-177.2] [GROUPS-69.7] puts Restore Group under your net balance on an archived group left with repayments only', async () => {
  await startWithDinner('Casey');
  await repay({ to: 'Casey', amount: '20' });
  await deleteFromGroup('Brisbane', 'Dinner');
  await goBackFrom('Brisbane');
  await archiveGroup('Brisbane');
  await openArchivedGroups();

  await openArchivedGroup('Brisbane');

  const expected = [
    'Group Total',
    '—',
    '$20.00',
    "You're owed",
    'Restore Group',
    NO_EXPENSES,
    'Oct 30, 2026',
    'You paid Casey',
  ];
  await waitFor(() =>
    expect(shownInOrder(groupLines('Brisbane'), expected)).toEqual(expected),
  );
});

test('[GROUPS-177.2] [GROUPS-69.7] puts Restore Group right under the large title of an archived group whose only expense and only repayment are both in the Trash', async () => {
  await startWithDinner('Casey');
  await repay({ to: 'Casey', amount: '20' });
  await deleteRepayment('Brisbane', 'You paid Casey');
  await deleteFromGroup('Brisbane', 'Dinner');
  await goBackFrom('Brisbane');
  await archiveGroup('Brisbane');
  await openArchivedGroups();

  await openArchivedGroup('Brisbane');

  await waitFor(() =>
    expect(groupLines('Brisbane')).toEqual([
      'Archived group. Expenses and allocations are read-only.',
      'Restore Group',
      NO_EXPENSES,
    ]),
  );
});

// Removing a member

test('[GROUPS-179.1] keeps the repayments of a member who is removed, and counts them as before', async () => {
  await startWithDinner();
  await repay({ from: 'Blake', to: YOU, amount: '20' });
  const before = await storedRepayments(file);
  expect(before).toHaveLength(1);
  await goBackFrom('Brisbane');

  await removeFromGroup('Brisbane', 'Blake');

  expect(await storedRepayments(file)).toEqual(before);
  await showGroup('Brisbane');
  await waitFor(() =>
    expect(repaymentRowTitles('Brisbane')).toEqual(['Blake paid you']),
  );
  expect(balanceLines('Brisbane')).toEqual(["You're owed $20.00"]);
  await openBalances('Brisbane');
  expect(balancesLines().slice(-3)).toEqual([
    'Blake',
    'Settled up',
    'Share $20.00 · Repaid $20.00',
  ]);
});

test('[GROUPS-179.1] keeps the repayments under the member ID of a former member who is added back', async () => {
  await startWithDinner();
  const blake = (await memberIds(file, 'Brisbane')).Blake;
  await repay({ from: 'Blake', to: YOU, amount: '20' });
  await goBackFrom('Brisbane');
  await removeFromGroup('Brisbane', 'Blake');

  await addToGroup('Brisbane', 'Blake');

  expect((await memberIds(file, 'Brisbane')).Blake).toBe(blake);
  expect(await storedRepayments(file)).toMatchObject([{ payer: blake }]);
  expect((await brisbaneBalances()).slice(-3)).toEqual([
    'Blake',
    'Settled up',
    'Share $20.00 · Repaid $20.00',
  ]);
  await closeBalances();
});
