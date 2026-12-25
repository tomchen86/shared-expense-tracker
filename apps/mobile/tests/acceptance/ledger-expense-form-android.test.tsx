import { localData } from './groups-app';

import {
  addMatchingLabels,
  customNames,
  editFromRow,
  extraFilters,
  inspectEqualRows,
  mixedCases,
  mixedTitles,
  pickerCases,
  rowCases,
} from './interface-collisions';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { processColor } from 'react-native';
import { fireEvent, within, screen } from '@testing-library/react-native';
import {
  DISCARD_CHANGES,
  amountField,
  addCategory,
  addExpense,
  categoryNamed,
  editCategory,
  cancelCategoryList,
  categoryButton,
  categoryListView,
  chooseDate,
  dateFieldForScreenReaders,
  dateFieldView,
  expectFormClosed,
  fillForm,
  formBarSides,
  formCategory,
  formIsInATab,
  formScreen,
  formTitle,
  inTreeOrder,
  isCategoryListOpen,
  noteField,
  openCategoryList,
  openNewExpense,
  phoneDatabase,
  press,
  pressBack,
  resetPhone,
  restart,
  setAppLanguage,
  setPhoneLanguage,
  setPhoneRegion,
  startExpenses,
  storedExpenses,
  titleField,
  watchAlerts,
  chooseCategory,
} from './ledger-expense-app';
import { linesIn, dotColors, PALETTE } from './ledger-expense-list-app';
import {
  allowWrites,
  colorsInBoth,
  fakePhoneAppearance,
  fixedColors,
  holdWrites,
  settle,
  switchPhoneTo,
  textsWithoutColor,
} from './shell-appearance-app';
import { selectedTab, tabs } from './shell-tabs-app';
import { openList, closeList } from './ledger-list-filter-app';
import {
  closeFilters,
  openFilters,
  leaveAndComeBack,
} from './ledger-list-period-app';
import {
  addGroupExpense,
  startWithGroups,
  storedGroup,
} from './ledger-group-expense-app';
import { pushNewRepayment, repaymentCurrency } from './ledger-repayment-app';
import type { androidLocaleSettings } from '../../src/ui/i18n/system-locales';

let mockAndroid: ReturnType<typeof androidLocaleSettings> = null;

jest.mock('../../src/ui/i18n/system-locales', () => ({
  androidLocaleSettings: () => mockAndroid,
  chosenAppLanguage: () => mockAndroid?.appLanguage ?? null,
  chooseAppLanguage: () => undefined,
}));
import type { Database } from '../../src/storage';

// Runs on Android only (apps/mobile/jest.config.cjs), as the expense form tests do
// on iOS: a phone database file of its own, in Taipei on 2026-10-30, in a region
// whose currency is USD.

let mockOpen: () => Promise<Database>;

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () => mockOpen(),
}));

// Not virtual, as in the iOS file.
jest.mock('expo-localization', () => {
  const phone = () =>
    jest.requireActual<typeof import('./ledger-expense-app')>(
      './ledger-expense-app',
    );
  const locales = () => {
    const entries = phone().phoneLocales();
    if (!mockAndroid) return entries;
    // The first effective locale has *its own* region and currency.
    // A more specific system locale need not appear in this combined list.
    const region = entries[0].languageRegionCode;
    const currency = region === 'US' ? 'USD' : region === 'AU' ? 'AUD' : null;
    return [
      {
        ...entries[0],
        regionCode: region,
        currencyCode: currency,
        currencySymbol: currency,
        languageCurrencyCode: currency,
        languageCurrencySymbol: currency,
      },
    ];
  };
  return {
    ...jest.requireActual<object>('expo-localization'),
    getLocales: locales,
    getCalendars: () => phone().phoneCalendars(),
    useLocales: locales,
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

/** The ways Android shows a screen rising from the bottom. */
const FROM_THE_BOTTOM = ['slide_from_bottom', 'fade_from_bottom'];

let directory: string;
let alerts: ReturnType<typeof watchAlerts>;

beforeEach(() => {
  jest.clearAllMocks();
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'expenses-android-'));
  const file = path.join(directory, 'app.db');
  mockOpen = async () => phoneDatabase(file);
  allowWrites();
  resetPhone();
  mockAndroid = null;
  alerts = watchAlerts();
});

afterEach(() => {
  jest.restoreAllMocks();
  fs.rmSync(directory, { recursive: true, force: true });
});

test('[LEDGER-12.1] opens New Expense rising from the bottom over the tab bar on Android', async () => {
  await startExpenses();

  await openNewExpense();

  expect(FROM_THE_BOTTOM).toContain(formScreen().props.stackAnimation);
  // Android draws no title bar on a form sheet (react-native-screens), which would
  // leave the form without its Cancel and Add.
  expect(formScreen().props.stackPresentation).not.toBe('formSheet');
  expect(formIsInATab()).toBe(false);
  expect(formBarSides()).toEqual({ left: ['Cancel'], right: ['Add'] });
});

test('[LEDGER-13.3] puts Cancel at the left and Add at the right of the header on Android', async () => {
  await startExpenses();

  await openNewExpense();

  expect(formBarSides()).toEqual({ left: ['Cancel'], right: ['Add'] });
});

test('[LEDGER-17.5] [LEDGER-101.3] opens the category list as a sheet titled Category, and keeps the category when it is cancelled', async () => {
  await startExpenses();
  await openNewExpense();

  await openCategoryList();

  expect(isCategoryListOpen()).toBe(true);
  await cancelCategoryList();
  expect(isCategoryListOpen()).toBe(false);
  expect(formTitle()).toBe('New Expense');
  expect(formCategory()).toBe('Food & Dining');
});

test('[LEDGER-17.5] puts a dot of its color before each category in the sheet', async () => {
  await startExpenses();
  await openNewExpense();

  await openCategoryList();

  expect(dotColors(categoryListView()).slice(0, 3)).toEqual([
    '#D81B60',
    '#1E88E5',
    '#FBC02D',
  ]);
});

// SHELL-34.1 leaves out the colors of user data, such as a category's color.
const PALETTE_COLORS = new Set(
  PALETTE.map((color) => (processColor(color) as number) >>> 0),
);

const appColors = (root: Parameters<typeof fixedColors>[0]) => ({
  colors: new Map(
    [...fixedColors(root)].filter(
      ([, { color }]) => !PALETTE_COLORS.has(color),
    ),
  ),
  uncolored: textsWithoutColor(root),
});

test('[SHELL-34.1] colors the category list with colors that follow the appearance', async () => {
  fakePhoneAppearance('light');
  await startExpenses();
  await openNewExpense();
  await openCategoryList();
  const light = appColors(categoryListView());

  await switchPhoneTo('dark');
  const dark = appColors(categoryListView());

  expect(colorsInBoth(light.colors, dark.colors)).toEqual([]);
  expect([...light.uncolored, ...dark.uncolored]).toEqual([]);
});

test('[LEDGER-13.3] shows the title, currency, amount, category, date and note in order on Android', async () => {
  await startExpenses();

  await openNewExpense();

  expect(
    inTreeOrder(
      titleField(),
      within(formScreen()).getByText('USD'),
      amountField(),
      categoryButton(),
      dateFieldView(),
      noteField(),
    ),
  ).toBe(true);
});

test('[LEDGER-23.1] closes an unchanged form when Back is pressed', async () => {
  await startExpenses();
  await openNewExpense();

  await pressBack();

  await expectFormClosed();
  expect(selectedTab()).toBe('Expenses');
  expect(alerts.shown()).toEqual([]);
});

test('[LEDGER-24.1] asks before discarding a change when Back is pressed', async () => {
  await startExpenses();
  await openNewExpense();
  await fillForm({ amount: '8.75', title: 'Coffee' });

  await pressBack();

  expect(formTitle()).toBe('New Expense');
  expect(alerts.shown()).toEqual([DISCARD_CHANGES]);
  await alerts.choose('Discard');
  await expectFormClosed();
  expect(await storedExpenses()).toEqual([]);
});

test('[LEDGER-25.1] keeps the form open without asking when Back is pressed during the save', async () => {
  await startExpenses();
  await openNewExpense();
  await fillForm({ amount: '8.75', title: 'Coffee run' });
  const writes = holdWrites();
  await press('Add');

  await pressBack();

  expect(formTitle()).toBe('New Expense');
  expect(alerts.shown()).toEqual([]);
  await writes.release();
  await settle();
  await expectFormClosed();
  expect((await storedExpenses()).map((expense) => expense.title)).toEqual([
    'Coffee run',
  ]);
});

test('[LEDGER-13.3] names the date field Date on Android, leaving the date out of its name', async () => {
  await startExpenses();

  await openNewExpense();

  expect(dateFieldForScreenReaders().name).toBe('Date');
});

test("[LEDGER-30.3] shows today in the phone region's date format and reads it with the name Date", async () => {
  await startExpenses();

  await openNewExpense();

  expect(within(dateFieldView()).getByText('Oct 30, 2026')).toBeOnTheScreen();
  expect(dateFieldForScreenReaders()).toEqual({
    name: 'Date',
    value: 'Oct 30, 2026',
  });
});

test.each([
  ['Traditional Chinese in Australia', 'zh-Hant-AU', '30 Oct 2026'],
  ['Japanese in Japan', 'ja-JP', 'Oct 30, 2026'],
  ['Japanese with no region', 'ja', 'Oct 30, 2026'],
  ['Vietnamese in Vietnam', 'vi-VN', 'Oct 30, 2026'],
])(
  '[LEDGER-30.3] shows the date in English with the region of a phone in %s',
  async (_phone, language, shown) => {
    setPhoneLanguage(language);
    if (language === 'zh-Hant-AU') setAppLanguage('en');
    await startExpenses();

    await openNewExpense();

    expect(within(dateFieldView()).getByText(shown)).toBeOnTheScreen();
    expect(dateFieldForScreenReaders().value).toBe(shown);
  },
);

test('[LEDGER-30.3] uses the region the phone is set to, not the one in its language', async () => {
  await startExpenses();
  setPhoneLanguage('en-US');
  setPhoneRegion('AU');

  await openNewExpense();

  expect(within(dateFieldView()).getByText('30 Oct 2026')).toBeOnTheScreen();
  expect(dateFieldForScreenReaders().value).toBe('30 Oct 2026');
});

test('[LEDGER-30.3] shows a chosen date in the same format', async () => {
  await startExpenses();
  await openNewExpense();

  await chooseDate('2024-12-25');

  expect(within(dateFieldView()).getByText('Dec 25, 2024')).toBeOnTheScreen();
  expect(dateFieldForScreenReaders().value).toBe('Dec 25, 2024');
});

test('[LEDGER-246.1] still follows the title after the category list is closed without a choice on Android', async () => {
  await startExpenses();
  await openNewExpense();
  await openCategoryList();
  await cancelCategoryList();

  await fireEvent.changeText(titleField(), 'Netflix');

  expect(formCategory()).toBe('Entertainment');
});

test('[LEDGER-245.2] [LEDGER-246.1] follows the title on Android until a category is chosen in the sheet', async () => {
  await startExpenses();
  await openNewExpense();
  await fireEvent.changeText(titleField(), 'Uber');
  expect(formCategory()).toBe('Transportation');

  await chooseCategory('Travel');
  await fireEvent.changeText(titleField(), 'Netflix');

  expect(formCategory()).toBe('Travel');
});

test('[LEDGER-30.3] [SHELL-84.1] Android displays and reads the day in Traditional Chinese over an English system', async () => {
  setPhoneLanguage('en-AU');
  setAppLanguage('zh-Hant');
  await startExpenses();
  await fireEvent.press(
    screen.getByRole('button', { name: /^(Add expense|新增支出)$/ }),
  );
  await settle();
  const date = '2026年10月30日';
  expect({
    text: screen.queryAllByText(date).length,
    spoken: screen.queryByLabelText('日期')?.props.accessibilityValue?.text,
  }).toEqual({ text: 1, spoken: date });
});

// Neither the app language nor the first entry of the merged list gives
// the Australian defaults. These readings come from the phone independently.
function australianPhone(selection: string | null) {
  setPhoneLanguage('zh-Hant-AU');
  setAppLanguage(selection);
  mockAndroid = {
    appLanguage: selection,
    systemLanguages: ['zh-Hant-AU'],
    region: 'AU',
    currency: 'AUD',
  };
}

test.each(['en', 'en-US'])(
  '[LEDGER-15.1] [LEDGER-30.3] [SHELL-84.1] Android uses the system region for a new expense with app language %s',
  async (selection) => {
    australianPhone(selection);
    await startExpenses();
    await openNewExpense();
    expect({
      amount: amountField().props.accessibilityLabel,
      date: dateFieldForScreenReaders().value,
    }).toEqual({ amount: 'Amount in AUD', date: '30 Oct 2026' });
  },
);

test('[LEDGER-342.2] Android starts a repayment in an empty group in the system currency despite en-US for the app', async () => {
  australianPhone('en-US');
  await startWithGroups({ Tokyo: ['Casey'] });
  const group = await storedGroup(path.join(directory, 'app.db'), 'Tokyo');
  await pushNewRepayment(group.id);
  expect(repaymentCurrency()).toBe('AUD');
});

test('[SHELL-77.2] [SHELL-82.2] Android respects an explicit choice absent from the effective list, then its removal', async () => {
  australianPhone('zh-Hant');
  // Expo still reports the phone language. Only the app-specific input changes.
  setPhoneLanguage('en-AU');
  setAppLanguage(null);
  mockAndroid = { ...mockAndroid!, systemLanguages: ['en-AU'] };
  await startExpenses();
  const first = tabs().map((t) => t.props.title);
  await leaveAndComeBack(() => {
    mockAndroid = { ...mockAndroid!, appLanguage: null };
  });
  expect([first, tabs().map((t) => t.props.title)]).toEqual([
    ['群組', '支出', expect.stringMatching(/^[\p{Script=Han}]+$/u)],
    ['Groups', 'Expenses', 'Settings'],
  ]);
});

function followSystem(selection: string | null) {
  // The effective list supplies only its first language. The separate
  // system reading is the only place to find the supported second entry.
  setPhoneLanguage('ja-JP', 'zh-Hant-TW', 'en');
  setAppLanguage(selection);
  mockAndroid = {
    appLanguage: selection,
    systemLanguages: ['ja-JP', 'zh-Hant-TW', 'en'],
    region: 'JP',
    currency: 'JPY',
  };
}

test('[SHELL-77.2] [SHELL-82.2] Android clears an English override, skips Japanese and keeps Traditional Chinese across a restart', async () => {
  followSystem('en');
  const app = await startExpenses();
  const titles = () => tabs().map((t) => t.props.title);
  const english = titles();
  await leaveAndComeBack(() => followSystem(null));
  const reset = titles();
  await restart(app);
  const translated = [
    '群組',
    '支出',
    expect.stringMatching(/^[\p{Script=Han}]+$/u),
  ];
  expect([english, reset, titles()]).toEqual([
    ['Groups', 'Expenses', 'Settings'],
    translated,
    translated,
  ]);
});

test('[SHELL-77.2] a fresh Android launch without an override can match its second system language', async () => {
  followSystem(null);
  await startExpenses();
  expect(tabs().map((t) => t.props.title)).toEqual([
    '群組',
    '支出',
    expect.stringMatching(/^[\p{Script=Han}]+$/u),
  ]);
});

test.each(pickerCases)(
  '[CATEGORIES-75.3] TalkBack and the visible Android choice $label among $labels select one specific expense category',
  async ({ label, name, labels, rows }) => {
    await startExpenses();
    await customNames(rows);
    const expected = await categoryNamed(name);
    await openNewExpense();
    await fillForm({ title: 'Postage', amount: '2' });
    await openCategoryList();
    await leaveAndComeBack(() => setAppLanguage('zh-Hant'));
    const choices = screen
      .queryAllByRole('button')
      .filter((v) => /購物/.test(v.props.accessibilityLabel ?? ''));
    const shown = choices.map((v) => [v.props.accessibilityLabel, linesIn(v)]);
    const target = choices.find((v) => v.props.accessibilityLabel === label);
    if (target) await fireEvent.press(target);
    await settle();
    await leaveAndComeBack(() => setAppLanguage('en'));
    if (isCategoryListOpen()) await cancelCategoryList();
    await press('Add');
    await settle();
    expect({
      shown,
      count: shown.length,
      category: (await storedExpenses())[0]?.category,
    }).toEqual({
      count: labels.length,
      shown: expect.arrayContaining(
        labels.map((text) => [text, expect.arrayContaining([text])]),
      ),
      category: expected,
    });
  },
);

test.each([
  ['購物（預設）', 'Coffee'],
  ['購物', 'Tea'],
])(
  '[CATEGORIES-75.3] [LEDGER-431.3] the spoken and visible Android filter %s selects just its ledger’s matching expense',
  async (label, title) => {
    await startWithGroups({ Trips: ['Casey'] });
    await addCategory('購物');
    await addExpense({ title: 'Tea', category: '購物' });
    await addExpense({ title: 'Bus', category: 'Transportation' });
    await addGroupExpense({
      group: 'Trips',
      title: 'Coffee',
      category: 'Shopping',
      payer: 'Taylor (You)',
      sharers: ['Taylor (You)'],
    });
    await openFilters('Expenses');
    const sheet = await openList('Category');
    await leaveAndComeBack(() => setAppLanguage('zh-Hant'));
    const choices = within(sheet)
      .queryAllByRole('button')
      .filter((v) => /購物/.test(v.props.accessibilityLabel ?? ''));
    const shown = choices.map((v) => [v.props.accessibilityLabel, linesIn(v)]);
    const target = choices.find((v) => v.props.accessibilityLabel === label);
    if (target) await fireEvent.press(target);
    await settle();
    await leaveAndComeBack(() => setAppLanguage('en'));
    await closeList('Category');
    await closeFilters();
    expect({
      shown,
      titles: linesIn(screen.container).filter((t) =>
        ['Tea', 'Coffee', 'Bus'].includes(t),
      ),
    }).toEqual({
      shown: expect.arrayContaining([
        ['購物（預設）', expect.arrayContaining(['購物（預設）'])],
        ['購物', expect.arrayContaining(['購物'])],
      ]),
      titles: [title],
    });
  },
);

test.each(rowCases)(
  '[CATEGORIES-75.3] TalkBack edits the exact ID for $label among $labels (Chinese: $chinese)',
  async (example) => {
    await editFromRow(example, async () =>
      localData(path.join(directory, 'app.db')).categories.map((line) => {
        const { id, name } = JSON.parse(line);
        return { id: String(id), name: String(name) };
      }),
    );
  },
);
test.each(rowCases)(
  '[CATEGORIES-75.3] [INSIGHTS-58.1] [INSIGHTS-17.1] TalkBack opens the equal-amount row $label among $labels by its distinct grouping key (Chinese: $chinese)',
  inspectEqualRows,
);

function activeCategoryKeys() {
  return localData(path.join(directory, 'app.db')).expense_list_orders.flatMap(
    (line) => {
      const row = JSON.parse(line);
      return row.currentFilter ? JSON.parse(row.currentFilter).categories : [];
    },
  );
}

async function chooseFromSheet(label: string) {
  await openFilters('Expenses');
  const sheet = await openList('Category');
  await leaveAndComeBack(() => setAppLanguage('zh-Hant'));
  const choices = within(sheet)
    .queryAllByRole('button')
    .filter((v) => /購物|Shopping/u.test(v.props.accessibilityLabel ?? ''));
  const shown = choices.map((v) => [v.props.accessibilityLabel, linesIn(v)]);
  const target = choices.find((v) => v.props.accessibilityLabel === label);
  if (target) await fireEvent.press(target);
  await settle();
  const current = activeCategoryKeys();
  await leaveAndComeBack(() => setAppLanguage('en'));
  await closeList('Category');
  await closeFilters();
  return { shown, current, persisted: activeCategoryKeys() };
}

test.each(extraFilters)(
  '[CATEGORIES-75.3] [LEDGER-431.3] the Android filter $label stores and matches only $name',
  async ({ rows, labels, label, name, title }) => {
    await startExpenses();
    await customNames(rows);
    for (const [, category, expense] of rows)
      await addExpense({ category, title: expense });
    const selected = await chooseFromSheet(label);
    const cards = linesIn(screen.container).filter((t) =>
      rows.some(([, , expense]) => expense === t),
    );
    expect({ ...selected, cards }).toEqual({
      shown: expect.arrayContaining(
        labels.map((text) => [text, expect.arrayContaining([text])]),
      ),
      current: [name],
      persisted: [name],
      cards: [title],
    });
    expect(selected.shown).toHaveLength(labels.length);
  },
);

test.each(mixedCases)(
  '[CATEGORIES-75.3] [LEDGER-431.3] a combined Android option or its literal neighbor $label selects $key',
  async ({ label, key, titles, size, choices }) => {
    await startWithGroups({ Trips: ['Casey'] });
    const id = (await storedGroup(path.join(directory, 'app.db'), 'Trips')).id;
    await editCategory('Shopping', 'Books', undefined, id);
    await editCategory('Books', 'Shopping', undefined, id);
    await addExpense({ category: 'Shopping', title: 'Coffee' });
    await addGroupExpense({
      group: 'Trips',
      title: 'Tea',
      category: 'Shopping',
      payer: 'Taylor (You)',
      sharers: ['Taylor (You)'],
    });
    await addMatchingLabels(size);
    const selected = await chooseFromSheet(label);
    const cards = linesIn(screen.container)
      .filter((t) => mixedTitles.includes(t))
      .sort();
    expect({ ...selected, cards }).toEqual({
      shown: expect.arrayContaining(
        choices.map((text) => [text, expect.arrayContaining([text])]),
      ),
      current: [key],
      persisted: [key],
      cards: [...titles].sort(),
    });
    expect(selected.shown).toHaveLength(choices.length);
  },
);
