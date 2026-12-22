import { conditionRow, pressInRow } from './ledger-list-filter-app';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { Alert } from 'react-native';
import {
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';
import {
  addExpense,
  inTreeOrder,
  nameOf,
  pressBack,
  resetPhone,
  setAppLanguage,
} from './ledger-expense-app';
import {
  expensesRoot,
  allowReads,
  linesIn,
  phoneDatabaseWithReads,
  startExpensesAt,
} from './ledger-expense-list-app';
import {
  headings,
  rows,
  expectInsights,
  chartButton,
  chartKinds,
  chartViews,
  insightsLines,
  insightsScreen,
  nextButton,
  openInsights,
  periodButton,
  pickerButtons,
  pickerLines,
  pickerSelected,
  pickerTitle,
  pressBackOnPicker,
  pressInPicker,
  previousButton,
  selectedPeriod,
  totalCards,
} from './insights-app';
import {
  screenOf,
  alertsShown,
  lastAlertButtons,
  lastAlertCancelable,
  pressAlertButton,
} from './group-details-app';
import {
  openFilters,
  closeFilters,
  pressTotal,
  leaveAndComeBack,
  periodChoices,
  pickPeriod,
  defaultPeriods,
} from './ledger-list-period-app';
import { iconNames, ripplesOn } from './shell-actions-app';
import { allowWrites, settle } from './shell-appearance-app';
import { navigationBarTitles, selectedTab, tab } from './shell-tabs-app';
import type { Database } from '../../src/storage';

// Runs on Android only (apps/mobile/jest.config.cjs). insights.test.tsx checks
// Insights' rules on iOS; this file checks what Android shows differently: the
// chart menu, accessible controls and period picker dialogs.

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

// Material Symbols drawn as images come from the symbol font on the phone. Here
// each image is named after its symbol instead, as in the tab bar's tests.
jest.mock('expo-symbols', () => ({
  ...jest.requireActual('expo-symbols'),
  unstable_getMaterialSymbolSourceAsync: async (symbol: string) => ({
    uri: `material-symbol:${symbol}`,
  }),
}));

let directory: string;

beforeEach(() => {
  jest.clearAllMocks();
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'insights-android-'));
  const file = path.join(directory, 'app.db');
  mockOpen = async () => phoneDatabaseWithReads(file);
  allowWrites();
  allowReads();
  resetPhone();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
});

afterEach(() => {
  jest.restoreAllMocks();
  fs.rmSync(directory, { recursive: true, force: true });
});

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** Starts the app, adds a personal expense on each date and opens the personal Insights. */
async function insightsOn(...dates: string[]) {
  await startExpensesAt('/');
  for (const [index, date] of dates.entries())
    await addExpense({ date, amount: `${index + 1}.00`, title: date });
  await openInsights();
}

test('[INSIGHTS-13.1] goes back to the expense list on the back button', async () => {
  await insightsOn('2025-01-10');

  await pressBack();

  await waitFor(() =>
    expect(navigationBarTitles(tab('Expenses'))).toEqual(['Expenses']),
  );
  expect(selectedTab()).toBe('Expenses');
});

// The chart menu

test('[INSIGHTS-26.2] puts a bar_chart button named for the chart type in the header on Android, with a dialog of the three types', async () => {
  await insightsOn('2025-01-10');

  const button = await waitFor(() => {
    const found = chartButton();
    expect(found).toBeDefined();
    return found!;
  });
  expect(nameOf(button)).toBe('Chart visualization, Auto selected');
  await waitFor(() =>
    expect(iconNames(button, 'android')).toEqual(['bar_chart']),
  );
  await fireEvent.press(button);
  await settle();

  expect(alertsShown().at(-1)?.[0]).toBe('Chart visualization');
  expect(lastAlertButtons()).toEqual(['Auto, selected', 'Donut', 'Bar']);
  expect(lastAlertCancelable()).toBe(true);
});

test('[INSIGHTS-26.2] redraws with the chart type chosen in the dialog and names the button after it', async () => {
  await insightsOn('2025-01-10');
  await fireEvent.press(chartButton()!);
  await settle();

  await pressAlertButton('Bar');

  await waitFor(() =>
    expect(nameOf(chartButton()!)).toBe('Chart visualization, Bar selected'),
  );
  expect(chartKinds()).toEqual(['bar']);
  await fireEvent.press(chartButton()!);
  await settle();
  expect(lastAlertButtons()).toEqual(['Auto', 'Donut', 'Bar, selected']);
});

test('[SHELL-50.1] shows a round ripple of radius 24 on the chart button', async () => {
  await insightsOn('2025-01-10');

  await waitFor(() => expect(chartButton()).toBeDefined());
  expect(ripplesOn(chartButton()!)).toContainEqual(
    expect.objectContaining({ round24: true }),
  );
});

test('[INSIGHTS-24.2] hides each chart from screen readers on Android', async () => {
  await insightsOn('2025-01-10');

  const views = chartViews();
  expect(views).toHaveLength(1);
  for (const view of views)
    expect(
      view?.props['aria-hidden'] === true ||
        view?.props.importantForAccessibility === 'no-hide-descendants',
    ).toBe(true);
});

const select = (choice: string) => pickPeriod(insightsScreen(), choice);

test('[INSIGHTS-28.3] [LEDGER-434.1] the period menu takes the place of the radio group on Android', async () => {
  await insightsOn('2025-01-20', '2025-03-10');
  expect(screen.queryByLabelText('Period aggregation')).toBeNull();
  expect(periodChoices(insightsScreen())?.options.map((o) => o.name)).toEqual(
    defaultPeriods,
  );
  const [card] = within(insightsScreen()).queryAllByLabelText(/^Total spent /);
  expect(
    inTreeOrder(previousButton()!, periodButton()!, nextButton()!, card),
  ).toBe(true);
  expect(nameOf(periodButton()!)).toBe('Choose period. March 2025');
});

test('[INSIGHTS-46.2] opens Custom Range with both dates and no step arrows', async () => {
  await insightsOn('2025-01-20', '2025-03-10');
  await select('Custom Range…');
  const dates = ['From', 'To'].map(
    (name) =>
      within(insightsScreen()).getByRole('button', { name }).props
        .accessibilityValue?.text,
  );
  expect(dates).toEqual(['Mar 1, 2025', 'Mar 31, 2025']);
  expect(previousButton()).toBeNull();
  expect(nextButton()).toBeNull();
  expect(nameOf(periodButton()!)).toBe('Choose period. Custom Range');
  expect(totalCards()).toEqual([['$2.00']]);
});

test('[LEDGER-435.1] [INSIGHTS-22.4] applies a year immediately and compares with the previous populated year', async () => {
  await startExpensesAt('/');
  await addExpense({ date: '2022-06-10', amount: '10.00' });
  await addExpense({ date: '2025-02-10', amount: '15.00' });
  await openInsights();
  await select('Select Year…');
  expect(pickerTitle()).toBe('Select Year');
  expect(pickerButtons().filter((n) => /^\d{4}$/.test(n))).toEqual([
    '2025',
    '2022',
  ]);
  await pressInPicker('2025');
  expect(pickerTitle()).toBeUndefined();
  expect(selectedPeriod()).toBe('2025');
  expect(totalCards()).toEqual([
    ['$15.00', '$5.00 more than 2022, 50.0 percent.'],
  ]);
  await select('Select Year…');
  expect(pickerSelected()).toContain('2025');
  await pressInPicker('2022');
  expect(selectedPeriod()).toBe('2022');
  expect(totalCards()).toEqual([['$10.00']]);
});

test('[LEDGER-436.1] [LEDGER-437.1] shows twelve months, skips missing years and applies on a month tap', async () => {
  await insightsOn('2022-11-10', '2025-01-20', '2025-03-10');
  await select('Select Month…');
  expect(pickerTitle()).toBe('Select Month');
  expect(
    pickerButtons().filter(
      (n) => / 2025$/.test(n) && !n.startsWith('Select Year'),
    ),
  ).toEqual(MONTH_NAMES.map((n) => n + ' 2025'));
  expect(pickerSelected()).toContain('March 2025');
  await pressInPicker('Previous period');
  expect(pickerTitle()).toBe('Select Month');
  expect(pickerLines()).toContain('2022');
  await pressInPicker('November 2022');
  expect(pickerTitle()).toBeUndefined();
  expect(selectedPeriod()).toBe('November 2022');
  expect(totalCards()).toEqual([['$1.00']]);
});

test('[LEDGER-436.1] a single year still offers empty months and disables months after today', async () => {
  await insightsOn('2026-04-10');
  await select('Select Month…');
  expect(pickerLines()).toContain('2026');
  for (const name of ['November 2026', 'December 2026'])
    expect(screen.getByRole('button', { name })).toBeDisabled();
  await pressInPicker('August 2026');
  expect(selectedPeriod()).toBe('August 2026');
  expect(insightsLines()).toContain('No Expenses in These Dates');
});

test('[LEDGER-437.1] closes a browsed month dialog without applying the year', async () => {
  await insightsOn('2024-11-10', '2025-03-10');
  await select('Select Month…');
  await pressInPicker('Previous period');
  await pressInPicker('Close Select Month');
  expect(pickerTitle()).toBeUndefined();
  expect(selectedPeriod()).toBe('March 2025');
});

test('[LEDGER-437.1] Android Back dismisses the year dialog', async () => {
  await insightsOn('2024-11-10', '2025-03-10');
  await select('Select Year…');
  await pressBackOnPicker();
  expect(pickerTitle()).toBeUndefined();
  expect(insightsLines()).toContain('March 2025');
});

test('[INSIGHTS-59.1] [LEDGER-436.1] shows and reads the months with the year in Traditional Chinese', async () => {
  await insightsOn('2024-11-10', '2025-01-20', '2025-03-10');
  await leaveAndComeBack(() => setAppLanguage('zh-Hant'));
  await pickPeriod(screenOf('統計'), '選擇月份…');
  let picker = screen.getAllByText('選擇月份').at(-1)!;
  while (picker.parent && typeof picker.props.onRequestClose !== 'function')
    picker = picker.parent;
  const lines = linesIn(picker);
  expect(lines).toContain('2025年');
  expect(lines.filter((line) => /^\d+月$/.test(line))).toEqual(
    MONTH_NAMES.map((_, i) => String(i + 1) + '月'),
  );
  expect(lines.filter((line) => /^\d{4}$/.test(line))).toEqual([]);
  expect(within(picker).queryAllByRole('button').map(nameOf)).toEqual(
    expect.arrayContaining(['2025年1月', '2025年3月', '2025年12月']),
  );
});

test('[INSIGHTS-62.1] [INSIGHTS-63.1] [INSIGHTS-66.1] Android reads the selected choice and offers the other two even with just one expense', async () => {
  await startExpensesAt('/');
  await addExpense({ title: 'Tea', amount: '3' });
  await openInsights();
  const control = within(insightsScreen()).queryByRole('button', {
    name: 'Breakdown, Category',
  });
  expect(control).toBeTruthy();
  await fireEvent.press(control!);
  await settle();
  expect(
    screen.getByRole('button', { name: 'Category', selected: true }),
  ).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Store' }));
  await settle();
  expect(
    screen.getByRole('button', { name: 'Breakdown, Store' }),
  ).toBeVisible();
  expect(headings()).toContain('USD stores');
  expect(rows()).toEqual([['No Store', '$3.00 · 100.0%']]);
  await fireEvent.press(
    screen.getByRole('button', { name: 'Breakdown, Store' }),
  );
  await settle();
  await fireEvent.press(screen.getByRole('button', { name: 'Ledger' }));
  await settle();
  expect(rows()).toEqual([['Personal', '$3.00 · 100.0%']]);
});

test('[LEDGER-443.1] [INSIGHTS-60.1] [INSIGHTS-61.1] [INSIGHTS-68.1] Android Store selection follows the amount and zero choices show the expense', async () => {
  await startExpensesAt('/');
  await addExpense({ title: 'Tea', amount: '3' });
  await openFilters('Expenses');
  expect(conditionRow('Store')).toBe('Store, All');
  await pressInRow('Store', 'No Store');
  await pressInRow('Category', 'Food & Dining');
  await pressInRow('Ledger', 'Personal');
  await closeFilters();
  await pressTotal(expensesRoot());
  await expectInsights();
  expect(totalCards()).toEqual([['$3.00']]);
  expect(
    within(insightsScreen()).queryByRole('button', { name: /^Breakdown/ }),
  ).toBeNull();
  expect(
    within(insightsScreen()).getByLabelText('Store, No Store'),
  ).toBeTruthy();
  expect(chartButton()).toBeUndefined();
  expect(rows()).toEqual([]);
  expect(
    within(insightsScreen()).getByRole('button', { name: /^Tea, / }),
  ).toBeVisible();
});
