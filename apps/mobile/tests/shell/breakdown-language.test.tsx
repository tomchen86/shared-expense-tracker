import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { ActionSheetIOS } from 'react-native';
import { act, screen } from '@testing-library/react-native';
import { MenuField } from '../../src/ui/menu-field';
import { MenuOverlay } from '../../src/ui/menu-field.ios';
import type { MenuFieldProps } from '../../src/ui/menu-field';
import type { Database } from '../../src/storage';
import { showGroup } from '../acceptance/group-balances-app';
import { screenOf } from '../acceptance/group-details-app';
import { expectInsights, openInsights } from '../acceptance/insights-app';
import {
  addExpense,
  resetPhone,
  setAppLanguage,
  startExpenses,
  watchAlerts,
} from '../acceptance/ledger-expense-app';
import {
  allowReads,
  expensesRoot,
  linesIn,
  phoneDatabaseWithReads,
} from '../acceptance/ledger-expense-list-app';
import {
  addGroupExpense,
  startWithGroups,
} from '../acceptance/ledger-group-expense-app';
import { choose } from '../acceptance/ledger-list-filter-app';
import {
  leaveAndComeBack,
  periodChoices,
  pickPeriod,
  pressTotal,
  setShortcut,
} from '../acceptance/ledger-list-period-app';
import { allowWrites, settle } from '../acceptance/shell-appearance-app';
import {
  componentsIn,
  nativeViews,
  tapTab,
} from '../acceptance/shell-tabs-app';

// The names of the new menus and settings after the phone's language changes under the open screen.

let mockOpen: () => Promise<Database>;
jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () => mockOpen(),
}));
jest.mock('expo-localization', () => {
  const phone = () =>
    jest.requireActual<typeof import('../acceptance/ledger-expense-app')>(
      '../acceptance/ledger-expense-app',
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
beforeEach(() => {
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'breakdown-language-'));
  const file = path.join(directory, 'app.db');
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

const toChinese = () => leaveAndComeBack(() => setAppLanguage('zh-Hant-TW'));
const toEnglish = () => leaveAndComeBack(() => setAppLanguage('en-US'));
const lines = () => linesIn(screen.container);
const labels = () =>
  nativeViews(/./).map(({ props }) => props.accessibilityLabel);
/** What the system menus over the drawn buttons are called. */
const spokenMenus = () =>
  componentsIn(screen.root!, (type) => type === MenuOverlay).map(
    ({ props }) => props.accessibilityLabel,
  );
const menu = (label: string) =>
  componentsIn(screen.root!, (type) => type === MenuField)
    .map(({ props }) => props as MenuFieldProps)
    .find((props) => props.label === label);

async function chooseBreakdown(name: string) {
  const { options, onSelect } = menu('分析方式')!;
  await act(async () => onSelect(options.find((o) => o.name === name)!.id));
  await settle();
}

test('the breakdown and its rows of your own Insights', async () => {
  await startExpenses();
  await addExpense({ title: 'Tea' });
  await openInsights();
  await toChinese();
  expect(menu('分析方式')?.options.map(({ name }) => name)).toEqual([
    '分類',
    '商店',
    '帳本',
  ]);
  expect(spokenMenus()).toContain('分析方式，分類');
  expect(labels()).toContain('USD 支出分類');
  expect(lines()).not.toContain('USD 支出分類');
  await chooseBreakdown('商店');
  expect(labels()).toContain('USD 商店');
  expect(lines()).toContain('未指定商店');
  await chooseBreakdown('帳本');
  expect(spokenMenus()).toContain('分析方式，帳本');
  expect(labels()).toContain('USD 帳本');
});

test("the payers of a group's Insights", async () => {
  await startWithGroups({ Brisbane: ['Casey'] });
  await addGroupExpense({
    group: 'Brisbane',
    title: 'Taxi',
    amount: '2',
    payer: 'Casey',
    sharers: ['Casey'],
  });
  await showGroup('Brisbane');
  await pressTotal(screenOf('Brisbane'));
  await expectInsights('Groups');
  await toChinese();
  await chooseBreakdown('付款人');
  expect(spokenMenus()).toContain('分析方式，付款人');
  expect(labels()).toContain('USD 付款人');
  expect(lines()).not.toContain('USD 付款人');
});

test('the store condition, and the expenses once no breakdown is left', async () => {
  await startWithGroups({ Brisbane: ['Casey'] });
  await addExpense({ title: 'Tea' });
  await choose('Expenses', 'Category', 'Food & Dining');
  await choose('Expenses', 'Store', 'No Store');
  await choose('Expenses', 'Ledger', 'Personal');
  await toChinese();
  expect(spokenMenus()).toContain('商店，未指定商店');
  await toEnglish();
  await pressTotal(expensesRoot());
  await expectInsights();
  await toChinese();
  expect(lines()).toEqual(expect.arrayContaining(['支出', 'Tea']));
  expect(menu('分析方式')).toBeUndefined();
});

test('the optional periods and their settings', async () => {
  await startExpenses('Asia/Taipei', '2026-01-10T04:00:00Z');
  await tapTab('Settings');
  await setShortcut('Quarter', true);
  await setShortcut('Fortnight', true);
  await toChinese();
  expect(lines()).toContain('期間選單');
  for (const name of ['雙週', '季度'])
    expect(screen.getByRole('switch', { name })).toBeTruthy();
  await toEnglish();
  await tapTab('Expenses');
  await pickPeriod(expensesRoot(), 'This Quarter');
  const root = expensesRoot();
  await toChinese();
  expect(periodChoices(root).options.map(({ name }) => name)).toEqual([
    '本月',
    '最近 3 個月',
    '本期（雙週）',
    '本季',
    '今年',
    '全部期間',
    '選擇月份…',
    '選擇年份…',
    '自訂期間…',
  ]);
  expect(spokenMenus()).toContain('選擇期間。2026年第1季');
  await pickPeriod(root, '本期（雙週）');
  expect(spokenMenus()).toContain('選擇期間。2026年1月1日至2026年1月14日');
});
