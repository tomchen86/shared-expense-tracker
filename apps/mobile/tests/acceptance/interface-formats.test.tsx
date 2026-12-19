import './interface-format-platform';
import { Alert } from 'react-native';
import { screen } from '@testing-library/react-native';
import { MenuField, type MenuFieldProps } from '../../src/ui/menu-field';
import {
  addExpense,
  setAppLanguage,
  setPhoneRegion,
  setRegionCurrency,
  startExpenses,
  storedExpenses,
} from './ledger-expense-app';
import { linesIn } from './ledger-expense-list-app';
import { addGroupExpense, startWithGroups } from './ledger-group-expense-app';
import { componentsIn, nativeViews } from './shell-tabs-app';
import {
  filtersRoot,
  leaveAndComeBack,
  openFilters,
} from './ledger-list-period-app';
import { openInsights } from './insights-app';
import { eachTestGetsAPhone } from './sync-app';
import {
  answerPicker,
  newPhone,
  nextAlert,
  openPicker,
  removePhones,
  resetPhones,
  startOn,
  taylorsExport,
  writeData,
} from './backup-app';

let mockBackup = false;
jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: async () =>
    mockBackup
      ? jest
          .requireActual<typeof import('./backup-app')>('./backup-app')
          .openPhoneDatabase()
      : jest
          .requireActual<typeof import('./sync-app')>('./sync-app')
          .openPhone(),
}));
jest.mock(
  '../../src/storage/expo-files',
  () =>
    jest.requireActual<typeof import('./backup-app')>('./backup-app')
      .phoneFiles,
);
jest.mock('expo-localization', () => {
  const phone = () =>
    jest.requireActual<typeof import('./ledger-expense-app')>(
      './ledger-expense-app',
    );
  return {
    ...jest.requireActual<object>('expo-localization'),
    getLocales: () => phone().phoneLocales(),
    useLocales: () => phone().phoneLocales(),
    getCalendars: () => phone().phoneCalendars(),
    useCalendars: () => phone().phoneCalendars(),
  };
});

eachTestGetsAPhone('interface-formats-');
afterEach(async () => {
  if (mockBackup) await removePhones();
  mockBackup = false;
});
const lines = () => linesIn(screen.container);
const change = (language: string, region: string) =>
  leaveAndComeBack(() => {
    setPhoneRegion(region);
    setAppLanguage(language);
  });

test('[SHELL-84.1] [LEDGER-40.3] English dates and amounts still use Western digits after both English requests resolve to Arabic', async () => {
  await startExpenses();
  await addExpense({ title: 'Taxi' });
  await change('en', 'EG');
  expect(lines()).toEqual(expect.arrayContaining(['Oct 30, 2026', '$8.75']));
  expect(lines().join(' ')).not.toMatch(/[٠-٩]/u);
});

test.each([
  ['US', 'USD', '8.75', 'US$8.75'],
  ['US', 'JPY', '1200', '¥1,200'],
  ['US', 'KWD', '1.234', 'KWD 1.234'],
  ['HK', 'TWD', '8.75', 'NT$8.75'],
  ['AU', 'TWD', '8.75', '$8.75'],
])(
  '[SHELL-84.1] [LEDGER-40.3] no Traditional Chinese dates on a phone in %s, %s input %s still displays %s',
  async (region, currency, amount, shown) => {
    setPhoneRegion('US');
    setRegionCurrency(currency);
    await startExpenses('America/Los_Angeles', '2026-10-31T02:00:00Z');
    await addExpense({ title: 'Taxi', amount });
    const before = await storedExpenses();
    await change('zh-Hant', region);
    expect({
      copy: lines(),
      rows: await storedExpenses(),
      saved: before.map(({ currency, date }) => [currency, date]),
    }).toEqual({
      copy: expect.arrayContaining(['2026年10月30日', shown]),
      rows: before,
      saved: [[currency, '2026-10-30']],
    });
  },
);

test('[SHELL-84.1] [BACKUP-11.4] a local short time and the previous day survive the loss of every Traditional Chinese date and time format', async () => {
  mockBackup = true;
  resetPhones();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  const { file } = await taylorsExport();
  await startOn(newPhone(), { timeZone: 'America/Los_Angeles' });
  await openPicker();
  await change('zh-Hant', 'AU');
  await answerPicker(file);
  const [, message] = await nextAlert(1);
  expect(message).toContain('2026年11月17日 晚上10:32');
});

// The same instant, 2026-11-18T06:32:00Z, falls on each side of every boundary
// between Taiwan's parts of the day in these time zones.
test.each([
  ['Etc/GMT+6', '凌晨12:32'],
  ['Etc/GMT+2', '凌晨4:32'],
  ['Etc/GMT+1', '清晨5:32'],
  ['Etc/GMT-1', '清晨7:32'],
  ['Etc/GMT-2', '上午8:32'],
  ['Etc/GMT-5', '上午11:32'],
  ['Etc/GMT-6', '中午12:32'],
  ['Etc/GMT-7', '下午1:32'],
  ['Etc/GMT-12', '下午6:32'],
  ['Etc/GMT-13', '晚上7:32'],
])(
  '[SHELL-84.1] [BACKUP-11.4] with no Traditional Chinese time format, the export time in %s reads %s',
  async (timeZone, time) => {
    mockBackup = true;
    resetPhones();
    jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const { file } = await taylorsExport();
    await startOn(newPhone(), { timeZone });
    await openPicker();
    await change('zh-Hant', 'AU');
    await answerPicker(file);
    const [, message] = await nextAlert(1);
    expect(message).toContain(`2026年11月18日 ${time}`);
  },
);

test('[SHELL-84.1] [INSIGHTS-23.4] the percentage and spoken number use Traditional Chinese even without a compatible number formatter', async () => {
  await startExpenses();
  await addExpense({ title: 'Taxi' });
  await openInsights();
  await change('zh-Hant', 'AU');
  const spoken = nativeViews(/./)
    .map((v) => v.props.accessibilityLabel)
    .filter((s) => typeof s === 'string' && s.includes('100.0'));
  expect({ shown: lines(), spoken }).toEqual({
    shown: expect.arrayContaining([
      expect.stringContaining('US$8.75 · 100.0%'),
    ]),
    spoken: expect.arrayContaining([
      expect.stringMatching(/^(?!.*percent).*US\$8\.75.*100\.0/u),
    ]),
  });
});

test('[SHELL-84.1] [INSIGHTS-23.4] a share too small for a tenth of a percent reads 0.0% without a Traditional Chinese number format', async () => {
  await startExpenses();
  await addExpense({ title: 'Mints', amount: '0.01', category: 'Shopping' });
  await addExpense({ title: 'Rent', amount: '1234.56' });
  await openInsights();
  await change('zh-Hant', 'AU');
  expect(lines()).toEqual(
    expect.arrayContaining([
      expect.stringContaining('US$0.01 · 0.0%'),
      expect.stringContaining('US$1,234.56 · 100.0%'),
    ]),
  );
});

test('[SHELL-84.1] an unavailable Traditional Chinese collator cannot order the ledger names in Simplified Chinese or English', async () => {
  await startWithGroups({ 乙: ['Casey'], 丁: ['Casey'], 一: ['Casey'] });
  for (const group of ['丁', '一', '乙'])
    await addGroupExpense({
      group,
      title: group,
      sharers: ['Taylor (You)', 'Casey'],
    });
  await openFilters('Expenses');
  const root = filtersRoot();
  const order = () =>
    componentsIn(root, (t) => t === MenuField)
      .flatMap((v) => (v.props as MenuFieldProps).options.map((o) => o.name))
      .filter((name) => ['乙', '一', '丁'].includes(name));
  const original = order();
  await change('zh-Hant', 'HK');
  expect([original, order()]).toEqual([
    ['一', '丁', '乙'],
    ['一', '乙', '丁'],
  ]);
});

// Taiwan's order as Node's ICU 79.1 gives it for zh-Hant-TW: symbols, then numbers,
// then Han by stroke count, then Latin letters ignoring case. A tone mark on a vowel
// comes before the bare vowel, other accents after it, and ß counts as ss.
test('[SHELL-84.1] [LEDGER-130.2] without a Traditional Chinese collator, ledger names in several scripts still sort as in Taiwan', async () => {
  const names = [
    'Straße',
    'Café',
    'Lǜdǎo',
    'Phở',
    '#1 Fund',
    'Cafe',
    '❤️ Gifts',
    'Çay',
    '$ Savings',
    '丁',
    '一',
  ];
  mockBackup = true;
  resetPhones();
  const phone = newPhone();
  await writeData(phone, {
    name: 'Taylor',
    groups: names.map((name) => ({ name, members: ['Casey'] })),
    expenses: names.map((group) => ({
      group,
      title: 'Taxi',
      amount: '100.01',
      date: '2026-11-18',
      splitBetween: ['Taylor', 'Casey'],
    })),
  });
  await startOn(phone, { url: '/' });
  await openFilters('Expenses');
  const root = filtersRoot();
  await change('zh-Hant', 'HK');
  expect(
    componentsIn(root, (t) => t === MenuField)
      .flatMap((v) => (v.props as MenuFieldProps).options.map((o) => o.name))
      .filter((name) => names.includes(name)),
  ).toEqual([
    '#1 Fund',
    '❤️ Gifts',
    '$ Savings',
    '一',
    '丁',
    'Café',
    'Cafe',
    'Çay',
    'Lǜdǎo',
    'Phở',
    'Straße',
  ]);
});

test('[SHELL-84.1] [LEDGER-40.3] the available regional calendar formats the day but cannot change its stored year', async () => {
  for (const formatter of [
    Intl.DateTimeFormat('en-TH'),
    new Intl.DateTimeFormat('en-TH'),
  ]) {
    expect(formatter.resolvedOptions()).toMatchObject({
      locale: 'en-TH',
      calendar: 'buddhist',
    });
    expect(formatter.format(new Date('2026-11-07T04:00:00Z'))).toContain(
      '2569',
    );
  }
  setPhoneRegion('TH');
  await startExpenses('Asia/Bangkok', '2026-11-07T04:00:00Z');
  await addExpense({ title: 'Coffee' });
  expect({
    display: lines(),
    days: (await storedExpenses()).map((row) => row.date),
  }).toEqual({
    display: expect.arrayContaining(['7 Nov 2569 BE']),
    days: ['2026-11-07'],
  });
});
