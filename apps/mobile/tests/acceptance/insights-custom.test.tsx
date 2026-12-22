import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { ActionSheetIOS } from 'react-native';
import { screen, waitFor } from '@testing-library/react-native';
import {
  addExpense,
  editExpense,
  resetPhone,
  setRegionCurrency,
  storedExpenses,
  watchAlerts,
} from './ledger-expense-app';
import {
  allowReads,
  holdReads,
  phoneDatabaseWithReads,
  startExpensesAt,
} from './ledger-expense-list-app';
import {
  periodChoices,
  defaultPeriods,
  pickPeriod,
  chooseRangeDate,
  rangeDates,
} from './ledger-list-period-app';
import {
  addGroupExpense,
  startWithGroups,
  storedGroup,
} from './ledger-group-expense-app';
import {
  NO_EXPENSES,
  chartKinds,
  chartMenu,
  expectInsights,
  expectPeriod,
  expectTotals,
  headings,
  insightsBars,
  insightsLines,
  insightsScreen,
  nextButton,
  previousButton,
  rows,
  selectedPeriod,
  totalCards,
  totals,
} from './insights-app';
import { allowWrites, settle } from './shell-appearance-app';
import { push, tapTab } from './shell-tabs-app';
import type { Database } from '../../src/storage';

// Runs on iOS. Each test starts the app as the Insights tests do (insights.test.tsx), in Taipei
// on 2026-10-30. Direct links specify dates or a calendar period. Custom dates are
// read and set as on the lists (ledger-list-period-app).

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
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'insights-custom-'));
  file = path.join(directory, 'app.db');
  mockOpen = async () => phoneDatabaseWithReads(file);
  allowWrites();
  allowReads();
  resetPhone();
  watchAlerts();
  jest
    .spyOn(ActionSheetIOS, 'showActionSheetWithOptions')
    .mockImplementation(() => undefined);
});

afterEach(() => {
  jest.restoreAllMocks();
  fs.rmSync(directory, { recursive: true, force: true });
});

/** Adds a personal expense in USD unless `currency` says otherwise. */
async function spend(
  date: string,
  amount: string,
  category = 'Food & Dining',
  currency = 'USD',
) {
  setRegionCurrency(currency);
  await addExpense({
    date,
    amount,
    category,
    title: `${category} on ${date}`,
  });
  setRegionCurrency('USD');
}

/** Opens the personal Insights on the Expenses tab at /insights with `query`, as a link in the app would. */
async function openInsightsAt(query: string) {
  await tapTab('Expenses');
  await push(`/insights${query}`);
  await expectInsights();
}

/** Starts the app, adds `expenses` as [date, amount, category?] and opens the personal Insights at /insights with `query`. */
async function insightsAt(
  query: string,
  ...expenses: [string, string, string?][]
) {
  const app = await startExpensesAt('/');
  for (const [date, amount, category] of expenses)
    await spend(date, amount, category);
  await openInsightsAt(query);
  return app;
}

/** 1.00 on December 31, 2024, 2.00 on January 20, 2025 and 3.00 on March 10, 2025. */
const THREE_MONTHS: [string, string][] = [
  ['2024-12-31', '1.00'],
  ['2025-01-20', '2.00'],
  ['2025-03-10', '3.00'],
];

/** The From and To of the custom range Insights shows, as YYYY-MM-DD. */
const range = (on = 'Expenses') => {
  const dates = rangeDates(insightsScreen(on));
  return dates && [dates.from, dates.to];
};

const groupId = async (name: string) => (await storedGroup(file, name)).id;

const expenseId = async (title: string) => {
  const found = (await storedExpenses()).find(
    (expense) => expense.title === title,
  );
  if (found === undefined) throw new Error(`No expense titled ${title}`);
  return found.id;
};

// The period a URL names

test('[INSIGHTS-45.2] opens on the month the URL names, not on the latest one', async () => {
  await insightsAt('?period=2025-01', ...THREE_MONTHS);

  expect(selectedPeriod()).toBe('January 2025');
  expect(totals()).toEqual(['$2.00']);
});

test('[INSIGHTS-45.2] opens on the year the URL names, on Year', async () => {
  await insightsAt('?period=2024', ...THREE_MONTHS);

  expect(selectedPeriod()).toBe('2024');
  expect(totals()).toEqual(['$1.00']);
});

test.each([
  ['the latest month of its year', '?period=2025-02'],
  ['the latest month when its year has none', '?period=2026-10'],
])(
  '[INSIGHTS-45.2] opens on %s when the month the URL names has no expenses',
  async (_what, query) => {
    await insightsAt(query, ...THREE_MONTHS);

    expect(selectedPeriod()).toBe('March 2025');
  },
);

test('[INSIGHTS-45.2] opens on the latest year when the year the URL names has no expenses', async () => {
  await insightsAt('?period=2023', ...THREE_MONTHS);

  expect(selectedPeriod()).toBe('2025');
});

test('[INSIGHTS-45.2] opens on Custom with the dates the URL names', async () => {
  await insightsAt('?from=2025-01-01&to=2025-01-31', ...THREE_MONTHS);

  expect(selectedPeriod()).toBe('Custom Range');
  expect(range()).toEqual(['2025-01-01', '2025-01-31']);
  expect(totals()).toEqual(['$2.00']);
});

test.each([
  ['a To after today', '?from=2026-10-01&to=2026-10-31', '2026-10-01'],
  ['both dates after today', '?from=2026-11-05&to=2026-11-20', '2026-10-30'],
])(
  '[INSIGHTS-45.2] opens with today in place of %s',
  async (_what, query, from) => {
    await insightsAt(query, ...THREE_MONTHS);

    expect(selectedPeriod()).toBe('Custom Range');
    expect(range()).toEqual([from, '2026-10-30']);
  },
);

test('[INSIGHTS-45.2] opens on the dates when the URL names a period too', async () => {
  await insightsAt(
    '?period=2024-12&from=2025-01-01&to=2025-01-31',
    ...THREE_MONTHS,
  );

  expect(selectedPeriod()).toBe('Custom Range');
  expect(range()).toEqual(['2025-01-01', '2025-01-31']);
});

test.each([
  '?period=2025-13',
  '?period=2025-1',
  '?period=abc',
  '?from=2025-01-01',
  '?to=2025-01-31',
  '?from=2025-02-30&to=2025-03-10',
])(
  '[INSIGHTS-45.2] opens on the latest month when the URL names no valid period: %s',
  async (query) => {
    await insightsAt(query, ...THREE_MONTHS);

    expect(selectedPeriod()).toBe('March 2025');
    expect(totals()).toEqual(['$3.00']);
  },
);

test.each([
  '?period=2025-01&from=2025-02-30&to=2025-03-10',
  '?period=2025-01&from=2025-01-05',
])(
  '[INSIGHTS-45.2] opens on the period the URL names when its dates are not both there and valid: %s',
  async (query) => {
    await insightsAt(query, ...THREE_MONTHS);

    expect(selectedPeriod()).toBe('January 2025');
    expect(totals()).toEqual(['$2.00']);
  },
);

test('[INSIGHTS-45.2] opens on the named month when the app starts at the URL', async () => {
  const first = await startExpensesAt('/');
  for (const [date, amount] of THREE_MONTHS) await spend(date, amount);
  await first.unmount();
  await settle();

  await startExpensesAt('/insights?period=2025-01');
  await expectInsights();

  await expectPeriod('January 2025');
});

test("[INSIGHTS-45.2] opens a group's Insights on the month the URL names", async () => {
  await startWithGroups(BRISBANE);
  const dinner = (date: string, amount: string) =>
    addGroupExpense({
      group: 'Brisbane',
      payer: 'Casey',
      sharers: ['Taylor (You)', 'Casey', 'Blake'],
      title: `Dinner on ${date}`,
      date,
      amount,
    });
  await dinner('2026-09-30', '25.00');
  await dinner('2026-10-29', '60.00');
  const id = await groupId('Brisbane');

  await tapTab('Groups');
  await push(`/groups/insights?groupId=${id}&period=2026-09`);
  await expectInsights('Groups');

  expect(selectedPeriod('Groups')).toBe('September 2026');
  await expectTotals(['$25.00'], 'Groups');
});

// Custom

test('[INSIGHTS-28.3] offers the period menu and keeps its name above From and To', async () => {
  await insightsAt('', ...THREE_MONTHS);
  expect(periodChoices(insightsScreen())?.options.map((o) => o.name)).toEqual(
    defaultPeriods,
  );
  expect(range()).toBeUndefined();

  await pickPeriod(insightsScreen(), 'Custom Range…');

  expect(range()).toBeDefined();
  expect(previousButton()).toBeNull();
  expect(nextButton()).toBeNull();
  expect(selectedPeriod()).toBe('Custom Range');
});

test('[INSIGHTS-28.3] keeps Custom Range available even with only one month', async () => {
  await insightsAt('', ['2025-01-20', '8.75']);
  expect(insightsLines()).toContain('January 2025');

  await pickPeriod(insightsScreen(), 'Custom Range…');

  expect(range()).toEqual(['2025-01-01', '2025-01-31']);
  expect(insightsLines()).not.toContain('January 2025');
  expect(previousButton()).toBeNull();
  expect(nextButton()).toBeNull();
  expect(totals()).toEqual(['$8.75']);
});

test('[INSIGHTS-46.2] starts Custom on the first and last day of the month that was selected, with no comparison', async () => {
  await insightsAt('', ...THREE_MONTHS);
  expect(selectedPeriod()).toBe('March 2025');

  await pickPeriod(insightsScreen(), 'Custom Range…');

  expect(rangeDates(insightsScreen())).toEqual({
    from: '2025-03-01',
    to: '2025-03-31',
    latest: ['2026-10-30', '2026-10-30'],
  });
  expect(insightsLines()).toContain('–');
  // The total alone: March 2025 compares with January 2025 on Month.
  expect(totalCards()).toEqual([['$3.00']]);
});

test('[INSIGHTS-46.2] starts Custom no later than today from this month and from this year', async () => {
  await insightsAt('', ['2026-10-05', '4.00']);
  expect(selectedPeriod()).toBe('October 2026');

  await pickPeriod(insightsScreen(), 'Custom Range…');
  expect(range()).toEqual(['2026-10-01', '2026-10-30']);

  await pickPeriod(insightsScreen(), 'This Year');
  await pickPeriod(insightsScreen(), 'Custom Range…');
  expect(range()).toEqual(['2026-01-01', '2026-10-30']);
});

test('[INSIGHTS-46.2] totals the expenses from From to To as soon as a date is chosen, with their categories and chart', async () => {
  await insightsAt(
    '?from=2025-01-01&to=2025-01-31',
    ['2025-01-20', '8.00', 'Food & Dining'],
    ['2025-03-10', '12.00', 'Transportation'],
  );
  expect(totals()).toEqual(['$8.00']);

  await chooseRangeDate(insightsScreen(), 'To', '2025-03-31');

  expect(totalCards()).toEqual([['$20.00']]);
  expect(headings()).toContain('USD categories');
  expect(rows()).toEqual([
    ['Transportation', '$12.00 · 60.0%'],
    ['Food & Dining', '$8.00 · 40.0%'],
  ]);
  expect(chartKinds()).toEqual(['donut']);
  expect(chartMenu()).toBeDefined();
});

test('[INSIGHTS-46.2] counts both the first and the last day of the range', async () => {
  await insightsAt(
    '?from=2025-01-10&to=2025-01-20',
    ['2025-01-09', '1.00'],
    ['2025-01-10', '2.00'],
    ['2025-01-20', '4.00'],
    ['2025-01-21', '8.00'],
  );

  expect(totals()).toEqual(['$6.00']);
});

test('[INSIGHTS-46.2] totals the days from To to From when From is the later one', async () => {
  await insightsAt(
    '?from=2025-01-01&to=2025-03-31',
    ['2025-01-20', '8.00'],
    ['2025-03-10', '12.00'],
  );

  await chooseRangeDate(insightsScreen(), 'From', '2025-03-31');
  await chooseRangeDate(insightsScreen(), 'To', '2025-01-01');

  expect(range()).toEqual(['2025-03-31', '2025-01-01']);
  expect(totals()).toEqual(['$20.00']);
});

test('[INSIGHTS-46.2] says the dates hold no expenses under From and To, without totals or the chart menu', async () => {
  await insightsAt('?from=2025-02-01&to=2025-02-28', ...THREE_MONTHS);

  expect(headings()).toContain(NO_EXPENSES_IN_DATES[0]);
  expect(insightsLines()).toEqual(expect.arrayContaining(NO_EXPENSES_IN_DATES));
  expect(totalCards()).toEqual([]);
  expect(chartMenu()).toBeUndefined();
  // What changes the dates stays.
  expect(periodChoices(insightsScreen())?.options.map((o) => o.name)).toEqual(
    defaultPeriods,
  );
  expect(range()).toEqual(['2025-02-01', '2025-02-28']);

  await chooseRangeDate(insightsScreen(), 'To', '2025-03-31');

  await waitFor(() => expect(totals()).toEqual(['$3.00']));
  expect(insightsLines()).not.toContain(NO_EXPENSES_IN_DATES[0]);
});

test('[INSIGHTS-46.2] shows only No expenses yet when nothing is counted at all, whatever dates the URL names', async () => {
  await startExpensesAt('/');

  await openInsightsAt('?from=2026-10-01&to=2026-10-30');

  await waitFor(() => expect(insightsLines()).toEqual(NO_EXPENSES));
  expect(headings()).toEqual(['No expenses yet']);
  expect(range()).toBeUndefined();
  expect(chartMenu()).toBeUndefined();
});

test('[INSIGHTS-46.2] keeps Custom and its dates when the only expense in them is moved to another date, and says the dates hold no expenses', async () => {
  await startExpensesAt('/');
  await spend('2024-11-10', '1.00');
  await addExpense({ date: '2025-03-10', amount: '3.00' });
  await openInsightsAt('?from=2025-03-01&to=2025-03-31');
  expect(selectedPeriod()).toBe('Custom Range');
  expect(totals()).toEqual(['$3.00']);

  await editExpense(await expenseId('Coffee run'), { date: '2024-11-15' });
  await tapTab('Expenses');

  await waitFor(() => expect(headings()).toContain(NO_EXPENSES_IN_DATES[0]));
  expect(insightsLines()).toEqual(expect.arrayContaining(NO_EXPENSES_IN_DATES));
  expect(selectedPeriod()).toBe('Custom Range');
  expect(range()).toEqual(['2025-03-01', '2025-03-31']);
  expect(totalCards()).toEqual([]);
});

test('[INSIGHTS-19.3] does not say the dates hold no expenses before Insights has read the expenses', async () => {
  const first = await startExpensesAt('/');
  await addExpense();
  await first.unmount();
  await settle();
  const reads = holdReads();

  await startExpensesAt('/insights?from=2026-10-01&to=2026-10-30');
  await waitFor(() => expect(insightsBars()).toHaveLength(1));
  await settle();

  for (const text of NO_EXPENSES_IN_DATES)
    expect(screen.queryByText(text)).toBeNull();
  await reads.release();
  await expectTotals(['$8.75']);
  expect(range()).toEqual(['2026-10-01', '2026-10-30']);
  for (const text of NO_EXPENSES_IN_DATES)
    expect(screen.queryByText(text)).toBeNull();
});

test("[INSIGHTS-46.2] shows your share under the total of a group's custom range", async () => {
  await startWithGroups(BRISBANE);
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: ['Taylor (You)', 'Casey', 'Blake'],
    title: 'Dinner',
    date: '2025-01-20',
    amount: '60.00',
  });
  const id = await groupId('Brisbane');

  await tapTab('Groups');
  await push(`/groups/insights?groupId=${id}&from=2025-01-01&to=2025-01-31`);
  await expectInsights('Groups');

  await waitFor(() =>
    expect(totalCards('Groups')).toEqual([['$60.00', 'Your share: $20.00']]),
  );
});

test('[INSIGHTS-46.2] leaves custom dates using the current calendar shortcuts', async () => {
  await insightsAt('?from=2024-12-01&to=2025-01-31', ...THREE_MONTHS);
  await pickPeriod(insightsScreen(), 'This Month');
  expect(selectedPeriod()).toBe('October 2026');
  expect(range()).toBeUndefined();
  await pickPeriod(insightsScreen(), 'This Year');
  expect(selectedPeriod()).toBe('2026');
  expect(range()).toBeUndefined();
});

test('[INSIGHTS-70.1] [INSIGHTS-71.1] period=all combines years with no dates or comparison', async () => {
  await insightsAt('?period=all', ...THREE_MONTHS);
  expect(selectedPeriod()).toBe('All Time');
  expect(range()).toBeUndefined();
  expect(totalCards()).toEqual([['$6.00']]);
  expect(previousButton()).toBeNull();
  expect(nextButton()).toBeNull();
});

test('[INSIGHTS-70.1] [INSIGHTS-45.2] explicit dates take precedence even over all', async () => {
  await insightsAt(
    '?period=all&from=2025-01-01&to=2025-01-31',
    ...THREE_MONTHS,
  );
  expect(selectedPeriod()).toBe('Custom Range');
  expect(range()).toEqual(['2025-01-01', '2025-01-31']);
  expect(totals()).toEqual(['$2.00']);
});
