import {
  addMatchingLabels,
  customNames,
  numberedRows,
  extraFilters,
  gapInNumbers,
  editFromRow,
  inspectEqualRows,
  mixedCases,
  mixedTitles,
  pickerCases,
  rowCases,
} from './interface-collisions';
import { deleteReadOnlyCopy, makeReadOnlyCopy } from '../../src/sync';
import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { Alert, AccessibilityInfo } from 'react-native';
import {
  addCategory,
  categoryNamed,
  chooseCategory,
  addExpense,
  anyButton,
  barControl,
  openEditExpense,
  archiveCategory,
  deleteCategory,
  editCategory,
  fillForm,
  formScreen,
  openNewExpense,
  presentedScreen,
  restart,
  restoreCategory,
  setAppLanguage,
  setPhoneLanguage,
  setPhoneRegion,
  setRegionCurrency,
  startExpenses,
  storedExpenses,
  titleField,
} from './ledger-expense-app';
import { addExpenseAt, resetMap } from './ledger-store-app';
import { expensesRoot, linesIn } from './ledger-expense-list-app';
import {
  addGroupExpense,
  startWithGroups,
  setSplit,
  choosePayer,
  chooseSharers,
} from './ledger-group-expense-app';
import {
  openCategories,
  openEditCategory,
  changeCategory,
  GAME,
  select,
  typeName,
} from './categories-icon-app';
import {
  choosePeriod,
  periodChoices,
  pickPeriod,
  pressTotal,
  setShortcut,
  setPayday,
  closeFilters,
  filtersRoot,
  leaveAndComeBack,
  openFilters,
} from './ledger-list-period-app';
import { typeSearch } from './ledger-list-find-app';
import {
  choose,
  SAVE_FILTER,
  applySavedFrom,
  pressInFilters,
  watchPrompts,
} from './ledger-list-filter-app';
import * as phone from './sync-app';
import { screenOf } from './group-details-app';
import { openBalances, readInBalances, showGroup } from './group-balances-app';
import { recordRepayment } from './ledger-repayment-app';
import { expectInsights, openInsights } from './insights-app';
import { openCategory } from './insights-category-app';
import {
  componentsIn,
  nativeViews,
  navigationBars,
  openApp,
  selectedTab,
  navigationBarTitles,
  tab,
  tabs,
  tapTab,
} from './shell-tabs-app';
import { settle } from './shell-appearance-app';
import {
  allCategories,
  at,
  categoryOf,
  changed,
  eachTestGetsAPhone,
  eventsOf,
  groupId,
  LATER,
  receive,
  removeGroupCategory,
  openGroupCategories,
  SHARED_STAMP,
  startShared,
  YOU,
} from './sync-app';
import { showDeletedExpenses } from './ledger-trash-app';
import {
  haveLunch,
  lunchUnits as phoneLunch,
  LUNCH,
  openSheet,
  uploadedHere,
  aheadStamp,
  refuseOwn,
} from './sync-unapplied-app';
import type { SyncStamp } from '@shared-expense/domain';
import { DateField } from '../../src/ui/date-field';
import { Label, Picker, Toggle } from '@expo/ui/swift-ui';
import { CapsuleMenu } from '../../src/ui/filter-capsules';
import { MenuField, type MenuFieldProps } from '../../src/ui/menu-field';
import { MenuOverlay } from '../../src/ui/menu-field.ios';

jest.mock('../../src/ledger/map-search', () =>
  jest.requireActual('./map-stand-in'),
);

// Substitute a frozen input before lookup, never the renderer or a screen.
let mockBlankThree = false;
let mockThreeReads = 0;
jest.mock('../../src/ui/i18n/catalog', () => {
  const source = jest.requireActual<typeof import('../../src/ui/i18n/catalog')>(
    '../../src/ui/i18n/catalog',
  );
  const zh = source.messages['zh-Hant'];
  const original = zh['groups.payers'];
  return {
    ...source,
    messages: Object.freeze({
      ...source.messages,
      'zh-Hant': Object.freeze({
        ...zh,
        'groups.payers': (args: { count: number }) => {
          if (mockBlankThree && args.count === 3) {
            mockThreeReads++;
            return '   ';
          }
          return typeof original === 'function'
            ? original(args as never)
            : original;
        },
      }),
    }),
  };
});

let mockOpenGate: Promise<void> | undefined;
jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: async () => {
    if (mockOpenGate) await mockOpenGate;
    return jest
      .requireActual<typeof import('./sync-app')>('./sync-app')
      .openPhone();
  },
}));

// Expo's hook is invalidated by a locale notification independently of
// React Native AppState. No component is remounted to send one.
const mockLocaleListeners = new Set<() => void>();
async function reportChange(change: () => void) {
  await act(() => {
    change();
    for (const listener of mockLocaleListeners) listener();
  });
  await settle();
}

// Not virtual, as in ledger-expense-form.test.tsx.
jest.mock('expo-localization', () => {
  const phone = () =>
    jest.requireActual<typeof import('./ledger-expense-app')>(
      './ledger-expense-app',
    );
  const locales = () =>
    phone()
      .phoneLocales()
      .map((entry) => {
        // iOS distinguishes the preferred language's currency from the
        // independently configured currency of Locale.current.
        const languageCurrency =
          entry.languageRegionCode === 'US'
            ? 'USD'
            : entry.languageRegionCode === 'JP'
              ? 'JPY'
              : entry.languageRegionCode === 'AU'
                ? 'AUD'
                : null;
        return {
          ...entry,
          languageCurrencyCode: languageCurrency,
          languageCurrencySymbol: languageCurrency,
        };
      });
  return {
    ...jest.requireActual<object>('expo-localization'),
    getLocales: locales,
    getCalendars: () => phone().phoneCalendars(),
    useLocales() {
      const react = jest.requireActual<typeof import('react')>('react');
      const [, refresh] = react.useReducer((n: number) => n + 1, 0);
      react.useEffect(() => {
        mockLocaleListeners.add(refresh);
        return () => {
          mockLocaleListeners.delete(refresh);
        };
      }, [refresh]);
      return locales();
    },
    useCalendars: () => phone().phoneCalendars(),
  };
});

eachTestGetsAPhone('interface-');

const zh = 'zh-Hant';
const chineseLabel = expect.stringMatching(/^[\p{Script=Han}]+$/u);
const automaticIcon =
  /^(?=.*(?:自動|依.*名|按.*名|根據.*名))(?=.*(?:圖示|圖案|圖標))[^a-z]+$/iu;
const switchToChinese = () => leaveAndComeBack(() => setAppLanguage(zh));
const lines = () => linesIn(screen.container);
const labels = () =>
  nativeViews(/./)
    .flatMap(({ props }) => [
      props.accessibilityLabel,
      props.accessibilityHint,
      props.accessibilityValue?.text,
      props.placeholder,
      ...(props.accessibilityActions ?? []).map(
        (item: { label?: string }) => item.label,
      ),
    ])
    .filter((v): v is string => typeof v === 'string');
const front = () => presentedScreen(navigationBars().at(-1)!)!;
/**
 * The top screen of the selected tab. Every tab stays mounted, so with no sheet up
 * `front` is a screen of Settings, the last tab, whichever tab is selected.
 */
const tabScreen = () =>
  presentedScreen(navigationBars(tab(selectedTab()!)).at(-1)!)!;
const menusIn = (root = front()) =>
  componentsIn(root, (type) => type === MenuField).map(
    ({ props }) => props as MenuFieldProps,
  );
const menuOptions = (root = front()) =>
  menusIn(root).flatMap((menu) => menu.options.map((option) => option.name));
async function openingVersions(group: string, id: string) {
  const [row] = await phone
    .appDatabase()
    .all<{ record: string }>(
      "SELECT record FROM sync_records WHERE groupId = ? AND type = 'category' AND id = ?",
      [group, id],
    );
  const { units } = JSON.parse(row.record) as {
    units: Record<string, { stamp: SyncStamp }>;
  };
  return { name: units.name.stamp, color: units.color.stamp };
}
const tabTitles = () => tabs().map((tab) => tab.props.title);

test.each([
  ['fr-FR', 'zh-Hant-TW', null, '支出'],
  ['zh-Hans-TW', 'en', null, 'Expenses'],
  ['en-AU', 'fr-FR', zh, '支出'],
  ['zh-Hant-AU', 'fr-FR', 'en', 'Expenses'],
  ['ja-TW', 'de', null, 'Expenses'],
])(
  '[SHELL-77.2] the app starts with preferences %s, %s and selection %s',
  async (first, second, choice, expected) => {
    setPhoneLanguage(first!, second!);
    setAppLanguage(choice);
    await startExpenses();
    expect(tabTitles()).toEqual(
      expected === '支出'
        ? ['群組', '支出', chineseLabel]
        : ['Groups', 'Expenses', 'Settings'],
    );
  },
);

test('[SHELL-79.2] the empty Traditional Chinese screen contains no English interface text, spoken actions or hints', async () => {
  setPhoneLanguage('zh-Hant-AU');
  await startExpenses();
  const copy = [
    ...tabTitles(),
    ...navigationBarTitles(),
    ...lines(),
    ...labels(),
  ];
  expect(copy.filter((text) => /[A-Za-z]/.test(text))).toEqual([]);
  expect(tabTitles()).toEqual(['群組', '支出', chineseLabel]);
  expect(new Set(tabTitles()).size).toBe(3);
  expect(copy).toContain('新增支出');
});

test('[SHELL-82.2] changing only the app language keeps the open form and draft', async () => {
  await startExpenses();
  await openNewExpense();
  await fillForm({ title: 'Coffee', note: 'Shopping' });
  await switchToChinese();
  expect({
    titles: navigationBarTitles(),
    draft: screen.queryAllByDisplayValue(/^(Coffee|Shopping)$/).length,
  }).toEqual({ titles: expect.arrayContaining(['新增支出']), draft: 2 });
  expect(lines()).toContain('日期');
});

test('[SHELL-81.1] the English title Save remains data even where the action must be translated', async () => {
  const app = await startExpenses();
  await addExpense({
    title: 'Save',
    note: 'Shopping',
    category: 'Food & Dining',
  });
  setAppLanguage(zh);
  await restart(app);
  const card = labels().find((text) => /^Save[,，]/.test(text));
  expect({
    card,
    title: lines().filter((text) => text === 'Save'),
    stored: (await storedExpenses()).map(({ title, note, category }) => [
      title,
      note,
      category.name,
    ]),
  }).toEqual({
    card: expect.stringMatching(/^Save[,，].*餐飲.*2026年10月30日/),
    title: ['Save'],
    stored: [['Save', 'Shopping', 'Food & Dining']],
  });
  expect(labels()).not.toContain('Save');
});

test('[SHELL-84.1] [LEDGER-40.3] the same AU region changes date and USD amount without changing the expense', async () => {
  setPhoneRegion('AU');
  await startExpenses();
  await addExpense({ title: 'Coffee' });
  const before = await storedExpenses();
  expect(lines()).toEqual(expect.arrayContaining(['30 Oct 2026', 'USD 8.75']));
  await switchToChinese();
  expect({ shown: lines(), expenses: await storedExpenses() }).toEqual({
    shown: expect.arrayContaining(['2026年10月30日', 'US$8.75']),
    expenses: before,
  });
  expect(labels().find((line) => /^Coffee[,，]/.test(line))).toMatch(
    /US\$8\.75.*2026年10月30日/,
  );
});

test('[SHELL-82.2] changing the region alone updates the visible amount and date', async () => {
  await startExpenses();
  await addExpense({ title: 'Coffee' });
  await leaveAndComeBack(() => setPhoneRegion('AU'));
  expect(lines()).toEqual(expect.arrayContaining(['30 Oct 2026', 'USD 8.75']));
});

test('[LEDGER-15.1] [SHELL-79.2] a regionless app choice leaves an Australian new expense in AUD', async () => {
  setPhoneLanguage('en-AU');
  setRegionCurrency('AUD');
  setAppLanguage(zh);
  await startExpenses();
  await fireEvent.press(
    screen.getByRole('button', { name: /^(Add expense|新增支出)$/ }),
  );
  await settle();
  expect({
    amount: labels().find(
      (text) => text.includes('金額') && text.includes('AUD'),
    ),
    code: lines().includes('AUD'),
  }).toEqual({ amount: expect.any(String), code: true });
});

test.each([
  ['2026-10-30', '2026年8月至10月'],
  ['2026-02-01', '2025年12月至2026年2月'],
])(
  '[LEDGER-108.4] [LEDGER-430.1] the three months ending on %s',
  async (day, expected) => {
    await startExpenses('Asia/Taipei', day + 'T04:00:00Z');
    await choosePeriod('Expenses', 'Last 3 Months');
    await switchToChinese();
    expect(lines()).toContain(expected);
    expect(labels().some((label) => label.includes(expected))).toBe(true);
  },
);

test('[CATEGORIES-73.2] all original names on a Traditional Chinese phone, including the reserved one', async () => {
  await startExpenses();
  await openCategories();
  await switchToChinese();
  expect(lines()).toEqual(
    expect.arrayContaining([
      '餐飲',
      '交通',
      '購物',
      '娛樂',
      '帳單與公用事業費',
      '健康',
      '旅遊',
      '其他',
      '未分類',
    ]),
  );
});

test.each([
  ['SHOPPING', 'SHOPPING'],
  ['Books', 'Books'],
  ['Travel', 'Travel'],
])('[CATEGORIES-77.1] a rename to %s is data', async (name, expected) => {
  await startExpenses();
  if (name === 'Travel') await editCategory('Travel', 'Trips');
  await editCategory('Shopping', name);
  await openCategories();
  await switchToChinese();
  expect(lines()).toEqual(expect.arrayContaining([expected, '餐飲']));
  expect(lines()).not.toContain('購物');
});

test('[CATEGORIES-76.2] [CATEGORIES-77.1] restored spelling and a replacement of the same name stay user text', async () => {
  const app = await startExpenses();
  await editCategory('Shopping', 'Books');
  await editCategory('Books', 'Shopping');
  await deleteCategory('Travel');
  await addCategory('Travel');
  await restart(app);
  await openCategories();
  await switchToChinese();
  expect(lines()).toEqual(
    expect.arrayContaining(['Shopping', 'Travel', '餐飲']),
  );
  expect(lines()).not.toContain('購物');
  expect(lines()).not.toContain('旅遊');
});

test('[CATEGORIES-76.2] recoloring, choosing an icon, archiving and restoring do not rename a default', async () => {
  const app = await startExpenses();
  await changeCategory('Shopping', { icon: select(GAME), color: '#43A047' });
  await addExpense({ title: 'Coffee', category: 'Shopping' });
  await archiveCategory('Shopping');
  await restoreCategory('Shopping');
  setAppLanguage(zh);
  await restart(app);
  expect(lines()).toEqual(expect.arrayContaining(['Coffee', '購物']));
  expect((await storedExpenses())[0].category.name).toBe('Shopping');
});

test('[CATEGORIES-75.3] a custom name may be the translation of an existing default', async () => {
  await startExpenses();
  await addCategory('餐飲');
  await openNewExpense();
  await switchToChinese();
  expect(menuOptions().filter((name) => name.includes('餐飲'))).toEqual(
    expect.arrayContaining(['餐飲（預設）', '餐飲']),
  );
});

test('[CATEGORIES-8.4] [CATEGORIES-66.2] [CATEGORIES-74.2] [CATEGORIES-78.1] an untouched translation follows a change while editing, including its automatic preview', async () => {
  await startExpenses();
  await openCategories();
  await openEditCategory('Bills & Utilities');
  await switchToChinese();
  expect(screen.queryByDisplayValue('帳單與公用事業費')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: automaticIcon })).toHaveTextContent(
    /^(?:自動\s*⚡️|⚡️\s*自動)$/u,
  );
});

test('[CATEGORIES-78.1] typed names survive a change of language', async () => {
  await startExpenses();
  await openCategories();
  await openEditCategory('Shopping');
  await typeName('Travel plans');
  await switchToChinese();
  expect({
    typed: screen.queryByDisplayValue('Travel plans') !== null,
    actions: labels(),
  }).toEqual({
    typed: true,
    actions: expect.arrayContaining([expect.stringMatching(automaticIcon)]),
  });
});

test.each([
  ['en', 'Save'],
  ['zh-Hant', '儲存'],
])(
  '[SHELL-79.2] [SHELL-47.2] the category action in %s is named %s and saves the edited name',
  async (lang, expected) => {
    await startExpenses();
    const { id } = await categoryNamed('Shopping');
    await openCategories();
    await openEditCategory('Shopping');
    if (lang === 'zh-Hant') await switchToChinese();
    await fireEvent.changeText(screen.getByDisplayValue(/.+/), 'Books');
    await settle();
    const { confirm, action } = categoryConfirmation();
    await action?.press();
    await settle();
    expect({
      icon: confirm?.icon?.name,
      spoken: confirm?.accessibilityLabel,
      saved: (await allCategories()).find((row) => row.id === id)?.name,
    }).toEqual({
      icon: 'checkmark',
      spoken: expected,
      saved: 'Books',
    });
  },
);

// Manage Categories has its own actions behind the editor. Select the
// confirmation inside the sheet containing the actual input. This lets
// edits run even if the separately asserted translation is missing.
function categoryConfirmation() {
  const field = screen.queryByDisplayValue(/.+/);
  const sheet = field && presentedScreen(field);
  const bar = sheet && navigationBars(sheet).at(-1);
  const items = bar?.props.headerRightBarButtonItems ?? [];
  const confirm = items.find(
    (item: { type?: string; icon?: { name?: string } }) =>
      item.type === 'button' && item.icon?.name === 'checkmark',
  );
  const label = confirm?.accessibilityLabel || confirm?.title;
  return { confirm, action: bar && label ? barControl(bar, label) : undefined };
}
async function saveName(name: string) {
  await fireEvent.changeText(screen.getByDisplayValue(/.+/), name);
  await categoryConfirmation().action?.press();
  await settle();
}

test('[CATEGORIES-11.4] [CATEGORIES-74.2] [SYNC-38.4] [SYNC-476.2] explicitly typing the stored English text writes a new name version', async () => {
  await startShared();
  const group = await groupId('Brisbane');
  const { id } = await categoryOf('Brisbane', 'Shopping');
  const opening = await openingVersions(group, id);
  await openCategories(group);
  await openEditCategory('Shopping');
  await switchToChinese();
  const events = await eventsOf(() => saveName(' Shopping '));
  expect(events).toEqual([
    expect.objectContaining({
      id,
      type: 'category',
      units: { name: { value: 'Shopping', base: opening.name } },
    }),
  ]);
  expect(lines()).toContain('Shopping');
});

test('[CATEGORIES-74.2] [SYNC-476.2] a concurrent name while editing cannot replace the exact opening base for an explicit rename', async () => {
  await startShared();
  const group = await groupId('Brisbane');
  const { id } = await categoryOf('Brisbane', 'Shopping');
  const opening = await openingVersions(group, id);
  await openCategories(group);
  await switchToChinese();
  const row = screen.queryAllByText(/^(購物|Shopping)$/).at(-1);
  if (row) await fireEvent.press(row);
  await settle();
  const opened = screen.queryByDisplayValue('購物') !== null;
  await receive(
    group,
    changed('category', id, at(LATER - 1), { name: 'Books' }),
  );
  const events = await eventsOf(() => saveName(' Shopping '));
  expect({ opened, events }).toEqual({
    opened: true,
    events: [
      expect.objectContaining({
        id,
        type: 'category',
        units: { name: { value: 'Shopping', base: opening.name } },
      }),
    ],
  });
});

test('[CATEGORIES-12.4] a duplicate is checked against stored names even when their translations differ', async () => {
  await startExpenses();
  await openCategories();
  await openEditCategory('Travel');
  await switchToChinese();
  await saveName('SHOPPING');
  expect(screen.queryByDisplayValue('SHOPPING')).toBeOnTheScreen();
  expect(lines()).toEqual(
    expect.arrayContaining([
      expect.stringMatching(
        /^(?=.*(?:重複|已|相同|同名))(?=.*分類)(?=.*(?:名|存在|使用))[^a-z]+$/iu,
      ),
    ]),
  );
});

test('[SYNC-507.1] a newer version alone removes the translation and replay cannot restore it', async () => {
  await startShared();
  const group = await groupId('Brisbane');
  const { id } = await categoryOf('Brisbane', 'Shopping');
  await openCategories(group);
  await switchToChinese();
  const before = lines();
  const rename = changed('category', id, at(LATER), { name: 'Shopping' });
  await receive(group, rename);
  const after = lines();
  await receive(
    group,
    rename,
    changed('category', id, at(LATER - 1), { name: 'Books' }),
  );
  expect([before, after, lines()]).toEqual(
    ['購物', 'Shopping', 'Shopping'].map((name) =>
      expect.arrayContaining([name]),
    ),
  );
  expect((await allCategories()).find((c) => c.id === id)?.name).toBe(
    'Shopping',
  );
});

test.each([
  ['Uber', 'Transportation', '交通'],
  ['Uber Eats', 'Food & Dining', '餐飲'],
  ['星巴克', 'Food & Dining', '餐飲'],
  ['亞馬遜', 'Shopping', '購物'],
])(
  '[SHELL-79.2] [CATEGORIES-61.1] [LEDGER-245.1] [LEDGER-247.1] [CATEGORIES-73.2] the merchant in %s still selects the same stored name',
  async (title, original, shown) => {
    await startExpenses();
    await openNewExpense();
    const field = titleField();
    const form = formScreen();
    await fillForm({ amount: '1' });
    const notice = jest.spyOn(
      AccessibilityInfo,
      'announceForAccessibilityWithOptions',
    );
    await switchToChinese();
    await fireEvent.changeText(field, title);
    await settle();
    const displayed = lines();
    const announced = notice.mock.calls.map((call) => call[0]);
    const add = navigationBars(form)
      .flatMap((bar) =>
        (bar.props.headerRightBarButtonItems ?? []).map(
          (item: { title?: string; accessibilityLabel?: string }) =>
            barControl(bar, item.accessibilityLabel || item.title || ''),
        ),
      )
      .find(Boolean);
    await add?.press();
    await settle();
    expect({
      displayed,
      announced,
      stored: (await storedExpenses()).map((e) => [e.title, e.category.name]),
    }).toEqual({
      displayed: expect.arrayContaining([shown]),
      announced: original === 'Food & Dining' ? [] : [`分類已改為${shown}`],
      stored: [[title, original]],
    });
  },
);

async function bothNames(
  mode: 'mixed' | 'templates' | 'reverse' | 'collision' = 'mixed',
) {
  await startWithGroups({ Trips: ['Casey'] });
  const id = await groupId('Trips');
  if (mode === 'mixed' || mode === 'reverse') {
    const space = mode === 'mixed' ? id : undefined;
    await editCategory('Shopping', 'Books', undefined, space);
    await editCategory('Books', 'Shopping', undefined, space);
  }
  if (mode === 'collision')
    await editCategory('Shopping', '購物', undefined, id);
  await addExpense({ title: 'Coffee', category: 'Shopping', amount: '3' });
  await addGroupExpense({
    group: 'Trips',
    title: 'Tea',
    category: mode === 'collision' ? '購物' : 'Shopping',
    payer: YOU,
    sharers: [YOU],
    amount: '2',
  });
}

test.each([
  ['shop', 'Tea', 'Coffee'],
  ['購', 'Coffee', 'Tea'],
])(
  '[LEDGER-432.2] searches only the visible category for %s',
  async (query, include, exclude) => {
    await bothNames();
    await switchToChinese();
    await typeSearch(tabTitles()[1], query);
    const results = lines().filter((t) => t === include || t === exclude);
    expect(results).toEqual([include]);
  },
);

test('[LEDGER-130.2] [LEDGER-431.3] the mixed-name option stays one choice', async () => {
  await bothNames();
  await openFilters('Expenses');
  const root = filtersRoot();
  const original = menuOptions(root).filter((name) => name === 'Shopping');
  await switchToChinese();
  const choices = menuOptions(root);
  expect(original).toEqual(['Shopping']);
  expect(choices.filter((n) => /Shopping|購物/.test(n))).toEqual([
    '購物／Shopping',
  ]);
});

test('[INSIGHTS-58.1] grouping still uses the stored name and the personal representative', async () => {
  await bothNames();
  await openInsights();
  await switchToChinese();
  expect(
    labels().filter(
      (label) => label.includes('購物') && label.includes('5.00'),
    ),
  ).toHaveLength(1);
});

test('[INSIGHTS-52.2] [INSIGHTS-59.1] the open drill-down keeps both cards and translates its heading and period', async () => {
  await bothNames();
  await openInsights();
  await openCategory('Shopping');
  await switchToChinese();
  expect(navigationBarTitles()).toContain('購物');
  expect(lines()).toEqual(
    expect.arrayContaining(['2026年10月', 'Coffee', 'Tea']),
  );
});

test('[SHELL-79.2] the balance and the user names in the group list change independently', async () => {
  await startWithGroups({ Brisbane: ['Casey'] });
  await addGroupExpense({
    group: 'Brisbane',
    title: 'Lunch',
    payer: 'Casey',
    sharers: [YOU, 'Casey'],
    amount: '60',
  });
  await tapTab('Groups');
  await switchToChinese();
  expect(lines()).toEqual(
    expect.arrayContaining([
      'Brisbane',
      expect.stringMatching(
        /^(?=.*(?:應付|要付|需付|欠))(?=.*30\.00)(?!.*(?:You|應收|欠你|欠您)).+$/u,
      ),
    ]),
  );
});

test.each(['rename', 'delete', 'delete with concurrent rename'])(
  '[SYNC-509.1] the received name after refusing a %s',
  async (mode) => {
    await startShared();
    const group = await groupId('Brisbane');
    const { id } = await categoryOf('Brisbane', 'Shopping');
    if (mode === 'rename') {
      await editCategory('Shopping', 'Books', undefined, group);
      await openGroupCategories(group);
    } else {
      await openGroupCategories(group);
      await removeGroupCategory('Shopping', 'Delete');
    }
    const remote = mode === 'delete with concurrent rename';
    if (remote)
      await receive(
        group,
        changed('category', id, at(LATER - 1), { name: 'Books' }),
      );
    await refuseOwn(group);
    await switchToChinese();
    const shown = lines();
    expect(shown).toEqual(
      expect.arrayContaining(['餐飲', remote ? 'Books' : '購物']),
    );
    expect(shown).not.toContain(remote ? '購物' : 'Books');
  },
);

test('[SYNC-507.1] replay of a losing rename and an independent color does not count as a rename', async () => {
  await startShared();
  const group = await groupId('Brisbane');
  const { id } = await categoryOf('Brisbane', 'Shopping');
  await openGroupCategories(group);
  const older = changed('category', id, at(SHARED_STAMP.ms - 1), {
    name: 'Books',
  });
  await receive(
    group,
    older,
    changed('category', id, at(LATER), { color: '#43A047' }),
    older,
  );
  await switchToChinese();
  expect(lines()).toContain('購物');
  expect((await categoryOf('Brisbane', 'Shopping')).color).toBe('#43A047');
});

test('[SHELL-84.1] [LEDGER-130.2] the open filter reorders translated labels using the new language', async () => {
  await startExpenses();
  await addExpense({ title: 'Bus', category: 'Transportation' });
  await addExpense({ title: 'Lunch', category: 'Food & Dining' });
  await addExpense({ title: 'Book', category: 'Shopping' });
  await openFilters('Expenses');
  const root = filtersRoot();
  const options = () =>
    menuOptions(root).filter((n) =>
      [
        'Food & Dining',
        'Shopping',
        'Transportation',
        '交通',
        '餐飲',
        '購物',
      ].includes(n),
    );
  const english = options();
  await switchToChinese();
  expect([english, options()]).toEqual([
    ['Food & Dining', 'Shopping', 'Transportation'],
    ['交通', '餐飲', '購物'],
  ]);
});

test('[LEDGER-431.3] a mixed category filter keeps both records across a change of language', async () => {
  await bothNames();
  await addExpense({ title: 'Bus', category: 'Transportation' });
  await choose('Expenses', 'Category', 'Shopping');
  await switchToChinese();
  const shown = lines();
  expect(shown).toEqual(
    expect.arrayContaining(['Coffee', 'Tea', '購物', 'Shopping']),
  );
  expect(shown).not.toContain('Bus');
});

test('[SHELL-82.2] going back to the phone language restores its first supported preference', async () => {
  setPhoneLanguage('fr-AU', 'zh-Hant', 'en');
  setAppLanguage('en');
  await startExpenses();
  const original = tabTitles();
  await leaveAndComeBack(() => setAppLanguage(null));
  expect([original, tabTitles()]).toEqual([
    ['Groups', 'Expenses', 'Settings'],
    ['群組', '支出', chineseLabel],
  ]);
});

test('[SHELL-79.2] startup errors use the selected language before a database is available', async () => {
  setPhoneLanguage('zh-Hant-TW');
  const failure = jest.spyOn(phone, 'openPhone').mockImplementation(() => {
    throw new Error('Read failed');
  });
  try {
    await startExpenses();
    expect(lines()).toEqual(['無法載入本機資料', '你的資料未變更。']);
  } finally {
    failure.mockRestore();
  }
});

test('[SHELL-79.2] [GROUPS-61.7] the three-payer sentence is translated on the group card and read aloud', async () => {
  await startWithGroups({ Brisbane: ['Casey', 'Blake'] });
  await addGroupExpense({
    group: 'Brisbane',
    title: 'Dinner',
    payers: [
      [YOU, ''],
      ['Casey', ''],
      ['Blake', ''],
    ],
    sharers: ['Casey'],
  });
  await showGroup('Brisbane');
  const before = lines().includes('Paid by 3 people');
  await switchToChinese();
  const spoken = labels().filter((text) => text.includes('Dinner'));
  expect({ before, line: lines().includes('由 3 人付款'), spoken }).toEqual({
    before: true,
    line: true,
    spoken: expect.arrayContaining([expect.stringContaining('由 3 人付款')]),
  });
  expect(spoken.join(' ')).not.toMatch(/Paid by|people/);
});

test('[SYNC-510.1] [GROUPS-158.1] discarding a read-only copy removes every reference to the group’s category', async () => {
  await startShared();
  const group = await groupId('Brisbane');
  const { id } = await categoryOf('Brisbane', 'Shopping');
  await act(async () =>
    makeReadOnlyCopy(phone.appDatabase(), group, 'not-a-member'),
  );
  await openGroupCategories(group);
  await switchToChinese();
  const kept = lines().includes('購物');
  await leaveAndComeBack(() => setAppLanguage('en'));
  await phone.closeGroupCategories();
  await act(async () => deleteReadOnlyCopy(phone.appDatabase(), group));
  await settle();
  expect({
    kept,
    stale: JSON.stringify(phone.everything()).includes(id),
  }).toEqual({ kept: true, stale: false });
});

test('[INSIGHTS-59.1] the previous month is translated in the comparison, including its spoken form', async () => {
  await startExpenses();
  await addExpense({ date: '2026-09-10', amount: '8', title: 'First' });
  await addExpense({ date: '2026-10-10', amount: '12', title: 'Second' });
  await openInsights();
  const english = lines().find((line) => line.includes('September 2026'));
  await switchToChinese();
  const comparison = lines().find((line) => line.includes('2026年9月'));
  const spoken = labels().find((line) => line.includes('2026年9月'));
  expect({ english, comparison, spoken }).toEqual({
    english: expect.stringContaining('$4.00 more than September 2026'),
    comparison: expect.stringContaining('4.00'),
    spoken: expect.stringContaining('4.00'),
  });
  expect([comparison, spoken].join(' ')).not.toMatch(
    /September|more than|percent/,
  );
});

test.each(['color', 'icon'])(
  '[CATEGORIES-74.2] [SYNC-476.2] saving only the %s leaves the translated name and writes no name event',
  async (mode) => {
    await startShared();
    const group = await groupId('Brisbane');
    await openGroupCategories(group);
    await openEditCategory('Shopping');
    if (mode === 'color')
      await fireEvent.press(
        screen.getByRole('button', { name: 'Select color #43A047' }),
      );
    else
      await fireEvent.press(screen.getByRole('button', { name: select(GAME) }));
    await switchToChinese();
    const events = await eventsOf(async () => {
      await categoryConfirmation().action?.press();
      await settle();
    });
    expect({
      units: events.map((e) => ('units' in e ? Object.keys(e.units) : [])),
      display: lines().includes('購物'),
      raw: (await allCategories()).some(
        (row) => row.spaceId === group && row.name === 'Shopping',
      ),
    }).toEqual({ units: [[mode]], display: true, raw: true });
  },
);

async function holdStartup() {
  let release!: () => void;
  mockOpenGate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await openApp();
  return async () => {
    mockOpenGate = undefined;
    await act(async () => {
      release();
    });
    await settle();
  };
}

test('[SHELL-79.2] [SHELL-1.2] [SHELL-77.2] the initial loading indicator is already in Traditional Chinese before local data opens', async () => {
  setPhoneLanguage('zh-Hant');
  const release = await holdStartup();
  const spoken = nativeViews(/ActivityIndicator/).map(
    (v) => v.props.accessibilityLabel,
  );
  await release();
  expect(spoken).toEqual(['正在載入本機資料']);
});

test('[SHELL-79.2] [SHELL-86.1] [SHELL-87.1] switching while local data is still opening updates the indicator and the resulting screen', async () => {
  setPhoneLanguage('en-US');
  const release = await holdStartup();
  const restoring = () =>
    nativeViews(/ActivityIndicator/).map((v) => v.props.accessibilityLabel);
  const first = restoring();
  await reportChange(() => setAppLanguage(zh));
  const pending = restoring();
  await release();
  expect({
    first,
    pending,
    selected: selectedTab(),
    add: labels().includes('新增支出'),
  }).toEqual({
    first: ['Restoring local data'],
    pending: ['正在載入本機資料'],
    selected: '支出',
    add: true,
  });
});

test('[SHELL-86.1] [SHELL-81.1] Save is title data in the active edit, the note and selected day survive and the action is translated', async () => {
  await startExpenses();
  await addExpense({ title: 'Save', note: 'Shopping' });
  const before = await storedExpenses();
  await openEditExpense(before[0].id);
  await fillForm({ note: 'Coffee', date: '2024-12-25' });
  await reportChange(() => setAppLanguage(zh));
  const bar = navigationBars().at(-1)!;
  const day = componentsIn(
    presentedScreen(bar)!,
    (type) => type === DateField,
  ).map((v) => [v.props.label, v.props.value]);
  expect({
    title: screen.queryAllByDisplayValue('Save').length,
    note: screen.queryAllByDisplayValue('Coffee').length,
    day,
    save: barControl(bar, '儲存')?.disabled,
    english: barControl(bar, 'Save') !== undefined,
    stored: await storedExpenses(),
  }).toEqual({
    title: 1,
    note: 1,
    day: [['日期', '2024-12-25']],
    save: false,
    english: false,
    stored: before,
  });
});

test('[SHELL-86.1] changing only the region on the active screen reformats the same stored expense without a resume', async () => {
  await startExpenses();
  await addExpense({ title: 'Coffee' });
  const before = await storedExpenses();
  const initial = lines();
  await reportChange(() => setPhoneRegion('AU'));
  expect({ initial, updated: lines(), data: await storedExpenses() }).toEqual({
    initial: expect.arrayContaining(['Oct 30, 2026', '$8.75']),
    updated: expect.arrayContaining(['30 Oct 2026', 'USD 8.75']),
    data: before,
  });
});

test('[SHELL-84.1] [LEDGER-15.1] an iPhone with an explicit American preference and Australian region opens an AUD form', async () => {
  setPhoneLanguage('ja-JP');
  setAppLanguage('en-US');
  setPhoneRegion('AU');
  setRegionCurrency('AUD');
  await startExpenses();
  await openNewExpense();
  expect(labels()).toContain('Amount in AUD');
});

test('[SHELL-80.1] [GROUPS-61.7] blanking just the three-payer form changes the displayed and spoken sentence but leaves its siblings Chinese', async () => {
  await startWithGroups({ Brisbane: ['Casey', 'Blake', 'Dana'] });
  for (const count of [4, 3]) {
    await addGroupExpense({
      group: 'Brisbane',
      title: count === 3 ? 'Dinner' : 'Tea',
      amount: '12',
      payers: [YOU, 'Casey', 'Blake', 'Dana']
        .slice(0, count)
        .map((name) => [name, '']),
      sharers: ['Casey'],
    });
  }
  await showGroup('Brisbane');
  mockThreeReads = 0;
  mockBlankThree = true;
  try {
    await switchToChinese();
    const group = screenOf('Brisbane');
    const spoken = nativeViews(/./, group)
      .map((v) => v.props.accessibilityLabel)
      .filter((v): v is string => typeof v === 'string');
    const dinner = spoken.find((s) => s.includes('Dinner'));
    const tea = spoken.find((s) => s.includes('Tea'));
    expect({
      readBlankForm: mockThreeReads > 0,
      lines: linesIn(group),
      dinner,
      tea,
      add: spoken.filter((s) => s === '新增支出').length,
    }).toEqual({
      readBlankForm: true,
      lines: expect.arrayContaining([
        'Dinner',
        'Tea',
        'Paid by 3 people',
        expect.stringMatching(/^(?!.*Paid by)(?=.*4)(?=.*付).+$/u),
      ]),
      dinner: expect.stringMatching(
        /^(?=.*Dinner)(?=.*US\$12\.00)(?=.*Paid by 3 people)(?=.*2026年10月30日).+$/u,
      ),
      tea: expect.stringMatching(/^(?!.*Paid by)(?=.*4)(?=.*付).+$/u),
      add: 1,
    });
  } finally {
    mockBlankThree = false;
  }
});

test('[SHELL-81.1] Save and Shopping remain the two text fields beside the Traditional Chinese save action', async () => {
  await startExpenses();
  await addExpense({ title: 'Save', note: 'Shopping' });
  const [row] = await storedExpenses();
  await openEditExpense(row.id);
  await switchToChinese();
  const bar = navigationBars().at(-1)!;
  expect({
    title: screen.queryAllByDisplayValue('Save').length,
    note: screen.queryAllByDisplayValue('Shopping').length,
    translated: !!barControl(bar, '儲存'),
    english: !!barControl(bar, 'Save'),
  }).toEqual({ title: 1, note: 1, translated: true, english: false });
});

const backToEnglish = () => leaveAndComeBack(() => setAppLanguage('en'));
const exactCards = () =>
  lines()
    .filter((text) => ['Coffee', 'Tea', 'Bus'].includes(text))
    .sort();
const selectedKeys = () => {
  const rows = phone
    .everything()
    .expense_list_orders.map((text) => JSON.parse(text));
  return {
    current: rows.flatMap((row) =>
      row.currentFilter ? JSON.parse(row.currentFilter).categories : [],
    ),
    saved: rows.flatMap((row) =>
      JSON.parse(row.savedFilters ?? '[]').map(
        (item: { name: string; filter: { categories: string[] } }) => [
          item.name,
          item.filter.categories,
        ],
      ),
    ),
  };
};

// Exercise the selection at the native SwiftUI control boundary. Its label is
// both the visible and spoken option. Real VoiceOver remains a device check.
async function toggleCategory(
  root: ReturnType<typeof filtersRoot>,
  wanted: string,
) {
  const toggles = componentsIn(root, (type) => type === Toggle).map(
    ({ props }) =>
      props as { label: string; onIsOnChange: (value: boolean) => void },
  );
  const names = toggles
    .map((t) => t.label)
    .filter((name) => /Shopping|購物/.test(name));
  const option = toggles.find((t) => t.label === wanted);
  if (option) await act(async () => option.onIsOnChange(true));
  await settle();
  return names;
}

test.each([
  ['templates', '購物'],
  ['mixed', '購物／Shopping'],
  ['templates', 'Shopping'],
] as const)(
  '[LEDGER-431.3] [LEDGER-130.2] [CATEGORIES-79.1] [SHELL-81.1] select and save one option for %s (%s), clear it and reapply it in English',
  async (mode, label) => {
    const prompts = watchPrompts();
    await bothNames(mode);
    await addExpense({ title: 'Bus', category: 'Transportation' });
    await openFilters('Expenses');
    const root = filtersRoot();
    const english = label === 'Shopping';
    if (!english) await switchToChinese();
    const offered = await toggleCategory(root, label);
    const chosen = selectedKeys().current;
    const save = within(root)
      .queryAllByRole('button')
      .find((button) =>
        english
          ? button.props.accessibilityLabel === SAVE_FILTER
          : /儲存|保存/.test(button.props.accessibilityLabel ?? ''),
      );
    if (save) {
      await fireEvent.press(save);
      const confirm = prompts
        .buttons()
        .find((t) => t && (english ? t === 'Save' : /儲存|保存/.test(t)));
      if (confirm) await prompts.answer(confirm, 'Weekend');
    }
    const saved = selectedKeys();
    const labelShown = lines().includes('Weekend');
    const first = exactCards();
    const clear = within(root)
      .queryAllByRole('button')
      .find((button) =>
        ['Remove Filters', '移除篩選條件'].includes(
          button.props.accessibilityLabel ?? '',
        ),
      );
    if (clear) await fireEvent.press(clear);
    await settle();
    const cleared = selectedKeys();
    const all = exactCards();
    if (!english) await backToEnglish();
    await closeFilters();
    if (saved.saved.length) await applySavedFrom('Expenses', 'Weekend');
    expect({
      offered,
      chosen,
      saved,
      labelShown,
      first,
      all,
      cleared,
      reapplied: selectedKeys(),
      after: exactCards(),
    }).toEqual({
      offered: [label],
      chosen: ['Shopping'],
      saved: { current: ['Shopping'], saved: [['Weekend', ['Shopping']]] },
      labelShown: true,
      first: ['Coffee', 'Tea'],
      all: ['Bus', 'Coffee', 'Tea'],
      cleared: { current: [], saved: [['Weekend', ['Shopping']]] },
      reapplied: { current: ['Shopping'], saved: [['Weekend', ['Shopping']]] },
      after: ['Coffee', 'Tea'],
    });
  },
);

test.each([
  ['購物（預設）', 'Shopping', 'Coffee'],
  ['購物', '購物', 'Tea'],
])(
  '[CATEGORIES-75.3] [LEDGER-431.3] choose the distinct filter %s by its spoken label',
  async (label, key, title) => {
    await bothNames('collision');
    await addExpense({ title: 'Bus', category: 'Transportation' });
    await openFilters('Expenses');
    const root = filtersRoot();
    await switchToChinese();
    const offered = await toggleCategory(root, label);
    await backToEnglish();
    await closeFilters();
    expect({
      offered: offered.sort(),
      keys: selectedKeys().current,
      cards: exactCards(),
    }).toEqual({
      offered: ['購物', '購物（預設）'],
      keys: [key],
      cards: [title],
    });
  },
);

test('[LEDGER-431.3] [LEDGER-141.2] a selected category survives its last expense but leaves both filters when the name disappears', async () => {
  const prompts = watchPrompts();
  await startExpenses();
  await addExpense({ title: 'Coffee', category: 'Shopping' });
  await choose('Expenses', 'Category', 'Shopping');
  await openFilters('Expenses');
  await pressInFilters(SAVE_FILTER);
  await prompts.answer('Save', 'Weekend');
  await closeFilters();
  await phone.editWith((await storedExpenses())[0].id, async () => {
    await chooseCategory('Transportation');
  });
  await openFilters('Expenses');
  const root = filtersRoot();
  await switchToChinese();
  const retained = selectedKeys();
  const choices = menuOptions(root);
  const noMatches = exactCards();
  await backToEnglish();
  await closeFilters();
  await editCategory('Shopping', 'Goods');
  await settle();
  expect({ choices, retained, noMatches, dropped: selectedKeys() }).toEqual({
    noMatches: [],
    choices: expect.arrayContaining(['購物']),
    retained: { current: ['Shopping'], saved: [['Weekend', ['Shopping']]] },
    dropped: { current: [], saved: [['Weekend', []]] },
  });
});

test('[LEDGER-432.2] [LEDGER-433.1] an active query immediately stops matching just the translated card', async () => {
  await bothNames();
  await addExpense({ title: 'Bus', category: 'Transportation' });
  await typeSearch('Expenses', 'shop');
  const before = exactCards();
  await switchToChinese();
  const during = exactCards();
  await backToEnglish();
  expect([before, during, exactCards()]).toEqual([
    ['Coffee', 'Tea'],
    ['Tea'],
    ['Coffee', 'Tea'],
  ]);
});

test.each(pickerCases)(
  '[CATEGORIES-75.3] the iOS picker label $label among $labels saves the corresponding category ID',
  async ({ label, name, labels, rows }) => {
    await startExpenses();
    await customNames(rows);
    const expected = await categoryNamed(name);
    await openNewExpense();
    await fillForm({ title: 'Postage', amount: '2' });
    await switchToChinese();
    const root = front();
    const menu = menusIn(root).find((m) =>
      m.options.some((o) => o.name === '購物'),
    );
    const option = menu?.options.find((o) => o.name === label);
    const nativeOptions = componentsIn(root, (t) => t === Label)
      .map(({ props }) => ({
        name: props.title,
        id: props.modifiers?.find(
          (modifier: { $type: string }) => modifier.$type === 'tag',
        )?.tag,
      }))
      .filter(
        (item) => typeof item.name === 'string' && item.name.includes('購物'),
      );
    const spoken = nativeOptions.map((item) => item.name);
    const pick = nativeOptions.find((item) => item.name === label);
    const picker = componentsIn(root, (t) => t === Picker).find(
      ({ props }) => props.selection === menu?.selected[0],
    );
    if (pick && picker)
      await act(async () => picker.props.onSelectionChange(pick.id));
    await settle();
    await backToEnglish();
    await anyButton('Add').press();
    await settle();
    expect({
      spoken: spoken.sort(),
      id: option?.id,
      tag: pick?.id,
      record: (await storedExpenses())[0]?.category,
    }).toEqual({
      spoken: [...labels].sort(),
      id: expected.id,
      tag: expected.id,
      record: expected,
    });
  },
);

test('[CATEGORIES-75.3] both rows are identifiable by VoiceOver and the qualifier stays outside the field', async () => {
  await startExpenses();
  await addCategory('購物');
  await openCategories();
  await switchToChinese();
  const rows = screen
    .queryAllByRole('button')
    .filter((v) => /購物/.test(v.props.accessibilityLabel ?? ''));
  const named = rows.map((v) => [v.props.accessibilityLabel, linesIn(v)]);
  const target = rows.find(
    (v) => v.props.accessibilityLabel === '購物（預設）',
  );
  if (target) await fireEvent.press(target);
  await settle();
  expect({
    named,
    field: screen.queryAllByDisplayValue('購物').length,
  }).toEqual({
    named: expect.arrayContaining([
      ['購物（預設）', expect.arrayContaining(['購物（預設）'])],
      ['購物', expect.arrayContaining(['購物'])],
    ]),
    field: 1,
  });
});

test.each([
  [false, 'Shopping'],
  [true, 'Shopping'],
  [false, ' Shopping '],
  [true, ' Shopping '],
] as const)(
  '[CATEGORIES-74.2] [CATEGORIES-78.1] [SYNC-476.2] type Shopping directly over 購物, change language before saving (shared: %s, input "%s")',
  async (shared, draft) => {
    if (shared) await startShared();
    else await startExpenses();
    const group = shared ? await groupId('Brisbane') : undefined;
    const { id } = shared
      ? await categoryOf('Brisbane', 'Shopping')
      : await categoryNamed('Shopping');
    const opening = group ? await openingVersions(group, id) : undefined;
    await openCategories(group);
    await switchToChinese();
    const row = screen.queryAllByText(/^(購物|Shopping)$/).at(-1);
    if (row) await fireEvent.press(row);
    await settle();
    const opened = screen.queryByDisplayValue('購物') !== null;
    const field = screen.queryByDisplayValue(/^(購物|Shopping)$/);
    if (field) await fireEvent.changeText(field, draft);
    await backToEnglish();
    const typed = screen.queryByDisplayValue(draft) !== null;
    const events = await eventsOf(async () => {
      await anyButton('Save').press();
      await settle();
    });
    await switchToChinese();
    expect({
      opened,
      typed,
      events,
      shown: lines().filter((x) => x === 'Shopping' || x === '購物'),
    }).toEqual({
      opened: true,
      typed: true,
      events: shared
        ? [
            expect.objectContaining({
              id,
              type: 'category',
              units: { name: { value: 'Shopping', base: opening?.name } },
            }),
          ]
        : [],
      shown: ['Shopping'],
    });
  },
);

test.each([
  [false, false],
  [true, false],
  [true, true],
])(
  '[CATEGORIES-74.2] [CATEGORIES-66.2] [SYNC-476.2] restoring 購物 before saving a color keeps the whole name and automatic icon (shared: %s, concurrent color: %s)',
  async (shared, concurrent) => {
    if (shared) await startShared();
    else await startExpenses();
    const group = shared ? await groupId('Brisbane') : undefined;
    const { id } = shared
      ? await categoryOf('Brisbane', 'Shopping')
      : await categoryNamed('Shopping');
    const opening = group ? await openingVersions(group, id) : undefined;
    await openCategories(group);
    await switchToChinese();
    const row = screen.queryAllByText(/^(購物|Shopping)$/).at(-1);
    if (row) await fireEvent.press(row);
    await settle();
    const field = screen.queryByDisplayValue(/^(購物|Shopping)$/);
    const preview = () =>
      screen
        .queryAllByRole('button', {
          name: new RegExp(automaticIcon.source + '|^Automatic icon$', 'iu'),
        })
        .flatMap((v) =>
          within(v)
            .queryAllByText(/^🛍️$/u)
            .map(() => '🛍️'),
        );
    const first = preview();
    if (concurrent && group)
      await receive(
        group,
        changed('category', id, at(LATER - 1), { color: '#102030' }),
      );
    if (field) await fireEvent.changeText(field, 'Books');
    const changedIcon = preview();
    if (field) await fireEvent.changeText(field, '購物');
    const restored = preview();
    const color = screen.queryAllByRole('button', { name: /#43A047/ }).at(-1);
    if (color) await fireEvent.press(color);
    const events = await eventsOf(async () => {
      await categoryConfirmation().action?.press();
      await settle();
    });
    const saved = (await allCategories()).find((r) => r.id === id);
    expect({
      first,
      changedIcon,
      restored,
      events,
      stored: [saved?.name, saved?.color, saved?.icon],
      shown: lines(),
    }).toEqual({
      first: expect.arrayContaining(['🛍️']),
      changedIcon: expect.not.arrayContaining(['🛍️']),
      restored: expect.arrayContaining(['🛍️']),
      events: shared
        ? [
            expect.objectContaining({
              id,
              type: 'category',
              units: { color: { value: '#43A047', base: opening?.color } },
            }),
          ]
        : [],
      stored: ['Shopping', '#43A047', undefined],
      shown: expect.arrayContaining(['購物']),
    });
  },
);

test('[CATEGORIES-73.2] [SYNC-39.2] a literal Uncategorized and the reserved category in one shared space', async () => {
  await startShared();
  const group = await groupId('Brisbane');
  const reserved = await categoryOf('Brisbane', 'Uncategorized');
  await receive(
    group,
    phone.created('category', 'another-none', at(LATER), {
      name: 'Uncategorized',
      color: '#123456',
      archived: false,
    }),
  );
  await openGroupCategories(group);
  await switchToChinese();
  const names = lines().filter((t) => t === '未分類' || t === 'Uncategorized');
  expect({
    names: names.sort(),
    reserved: (await allCategories())
      .filter((r) => r.spaceId === group && r.isUncategorized)
      .map((r) => r.id),
    manual: labels().includes('Uncategorized'),
  }).toEqual({
    names: ['Uncategorized', '未分類'],
    reserved: [reserved.id],
    manual: true,
  });
});

test.each([false, true])(
  '[SYNC-41.2] [CATEGORIES-73.2] a missing category shows the reserved translation (deleted expense: %s)',
  async (trashed) => {
    await startShared();
    const group = await groupId('Brisbane');
    const fallback = await categoryOf('Brisbane', 'Uncategorized');
    await haveLunch(group, {
      category: { id: 'missing', name: 'Shopping', color: '#123456' },
      trashed,
    });
    if (trashed) await showDeletedExpenses('Brisbane');
    else await showGroup('Brisbane');
    await switchToChinese();
    const shown = lines();
    expect({
      title: shown.includes('Lunch'),
      fallback: shown.includes('未分類'),
      wrong: shown.includes('購物') || shown.includes('Shopping'),
      stored: (await phone.expenseTitled('Lunch')).category,
    }).toEqual({ title: true, fallback: true, wrong: false, stored: fallback });
  },
);

test('[SYNC-509.1] [CATEGORIES-73.2] [GROUPS-172.4] a refused deletion with no name identifies the restored template in Changes Not Applied', async () => {
  await startShared();
  const group = await groupId('Brisbane');
  await openGroupCategories(group);
  await removeGroupCategory('Shopping', 'Delete');
  await refuseOwn(group);
  await phone.closeGroupCategories();
  await showGroup('Brisbane');
  await openSheet('Brisbane');
  const sheet = screenOf('Changes Not Applied');
  const before = linesIn(sheet);
  await switchToChinese();
  expect({
    before,
    after: linesIn(sheet).filter((line) => /Shopping|購物/u.test(line)),
  }).toEqual({
    before: expect.arrayContaining(['Category: Shopping']),
    after: [expect.stringMatching(/^(?!.*Shopping)(?=.*購物)[^a-z]+$/iu)],
  });
});

test.each(['Shopping', 'Books'])(
  '[CATEGORIES-73.2] [LEDGER-230.5] a refused expense shows historical Shopping while its current category is %s',
  async (current) => {
    await startShared();
    const group = await groupId('Brisbane');
    await haveLunch(group);
    const historical = await categoryOf('Brisbane', 'Shopping');
    if (current === 'Books')
      await receive(
        group,
        changed('category', historical.id, at(LATER), { name: current }),
      );
    await phone.receiveEvents(
      group,
      uploadedHere(
        changed('expense', LUNCH, aheadStamp(), { category: historical }),
        LATER,
      ),
    );
    await showGroup('Brisbane');
    await openSheet('Brisbane');
    const sheet = screenOf('Changes Not Applied');
    await switchToChinese();
    const content = linesIn(sheet);
    expect(content).toContain('Shopping');
    expect(content).not.toContain('購物');
    expect(content).not.toContain('Books');
  },
);

test('[CATEGORIES-73.2] [CATEGORIES-37.2] restore action and archived row use the current name', async () => {
  await startExpenses();
  await addExpense({ title: 'Coffee', category: 'Shopping' });
  await archiveCategory('Shopping');
  await openCategories();
  await switchToChinese();
  expect([
    lines().includes('購物'),
    labels().some(
      (text) =>
        /還原|恢復|復原|取消封存|取消歸檔|重新啟用/.test(text) &&
        text.includes('購物'),
    ),
  ]).toEqual([true, true]);
});

test('[CATEGORIES-73.2] [CATEGORIES-35.1] the alert for removing a used category names the translated category and expense count', async () => {
  await startExpenses();
  await addExpense({ title: 'Coffee', category: 'Shopping' });
  await openCategories();
  await switchToChinese();
  const row = screen
    .queryAllByRole('button', { name: /^(購物|Shopping)$/ })
    .at(-1);
  if (row)
    await fireEvent(row, 'accessibilityAction', {
      nativeEvent: { actionName: 'remove' },
    });
  await settle();
  const alert = jest.mocked(Alert.alert).mock.calls.at(-1);
  expect(alert?.slice(0, 2)).toEqual([
    expect.stringMatching(
      /^(?=.*購物)(?=.*(?:封存|歸檔|停用))(?!.*Shopping).+$/u,
    ),
    expect.stringMatching(/^(?=.*(?:1|一)\s*筆)(?=.*支出)(?!.*expense).+$/iu),
  ]);
});

test('[CATEGORIES-73.2] [CATEGORIES-39.1] [CATEGORIES-40.1] moving to a translated target saves its actual ID and original name', async () => {
  await startShared();
  const group = await groupId('Brisbane');
  await haveLunch(group);
  const target = await categoryOf('Brisbane', 'Shopping');
  await openGroupCategories(group);
  await phone.openMoveList('Food & Dining');
  await switchToChinese();
  const option = screen.queryAllByRole('button', { name: '購物' }).at(-1);
  const visible = option && linesIn(option);
  if (option) await fireEvent.press(option);
  await settle();
  expect({
    visible,
    saved: (await phone.expenseTitled('Lunch')).category,
  }).toEqual({ visible: expect.arrayContaining(['購物']), saved: target });
});

test('[INSIGHTS-58.1] [INSIGHTS-17.1] the personal literal wins even though the group contribution uses the template', async () => {
  await bothNames('reverse');
  await openInsights();
  await switchToChinese();
  const names = labels().filter(
    (l) => l.includes('5.00') && /購物|Shopping/.test(l),
  );
  expect(names).toEqual([expect.stringContaining('Shopping')]);
  expect(names[0]).not.toContain('購物');
});

test('[INSIGHTS-58.1] [INSIGHTS-52.2] a Chinese drill-down freezes the representative, retains the stored grouping key and refreshes its cards and total', async () => {
  const app = await startShared();
  const group = await groupId('Brisbane');
  const original = await categoryOf('Brisbane', 'Shopping');
  await editCategory('Shopping', 'Goods');
  await haveLunch(group, { category: original });
  await openInsights();
  await switchToChinese();
  const row = screen
    .queryAllByRole('button')
    .find(
      (v) =>
        /購物|Shopping/.test(v.props.accessibilityLabel ?? '') &&
        String(v.props.accessibilityLabel).includes('15.00'),
    );
  if (row) await fireEvent.press(row);
  await settle();
  const before = {
    heading: navigationBarTitles(tabs()[1]).at(-1),
    key: app.getSearchParams().categoryKey,
    amount: lines().some((t) => t.includes('15.00')),
  };
  await receive(
    group,
    changed('category', original.id, at(LATER), { name: 'Shopping' }),
    phone.created(
      'expense',
      'b0000000-0000-4000-8000-000000000002',
      at(LATER, 1),
      await phoneLunch({ title: 'Tea', category: original }),
    ),
  );
  const now = linesIn(presentedScreen(navigationBars(tabs()[1]).at(-1)!)!);
  expect({
    before,
    heading: navigationBarTitles(tabs()[1]).at(-1),
    key: app.getSearchParams().categoryKey,
    cards: now.filter((t) => t === 'Lunch' || t === 'Tea').sort(),
    updated: now.filter((t) => t === 'Shopping').length,
    amount: now.some((t) => t.includes('30.00')),
  }).toEqual({
    before: { heading: '購物', key: 'category:shopping', amount: true },
    heading: '購物',
    key: 'category:shopping',
    cards: ['Lunch', 'Tea'],
    updated: 2,
    amount: true,
  });
});

test.each([true, false])(
  '[CATEGORIES-79.1] [LEDGER-51.2] moving between ledgers uses the stored comparison even beside a literal 購物 (matching name present: %s)',
  async (matching) => {
    await startWithGroups({ Trips: ['Casey'] });
    const group = await groupId('Trips');
    await editCategory(
      'Shopping',
      matching ? 'SHOPPING' : 'Goods',
      undefined,
      group,
    );
    await addCategory('購物', group);
    const expected = await categoryOf(
      'Trips',
      matching ? 'SHOPPING' : 'Uncategorized',
    );
    await openNewExpense();
    await fillForm({ title: 'Postage', amount: '2', category: 'Shopping' });
    await setSplit(true);
    await switchToChinese();
    const groupMenu = menusIn().find((menu) =>
      menu.options.some((o) => o.name === 'Trips'),
    );
    const trips = groupMenu?.options.find((o) => o.name === 'Trips');
    if (trips) await act(async () => groupMenu?.onSelect(trips.id));
    await settle();
    const selected = menusIn().find((menu) =>
      menu.options.some((o) => o.name === '購物'),
    );
    const visible = selected?.value;
    const ids = selected?.selected;
    await backToEnglish();
    if (trips) {
      await choosePayer(YOU);
      await chooseSharers(YOU);
      await anyButton('Add').press();
      await settle();
    }
    expect({
      visible,
      ids,
      saved: (await storedExpenses())[0]?.category,
    }).toEqual({
      visible: matching ? 'SHOPPING' : '未分類',
      ids: [expected.id],
      saved: expected,
    });
  },
);

test.each(rowCases)(
  '[CATEGORIES-75.3] VoiceOver edits the exact ID for $label among $labels (Chinese: $chinese)',
  async (example) => {
    await editFromRow(example, async () =>
      (await allCategories()).map(({ id, name }) => ({ id, name })),
    );
  },
);
test.each(rowCases)(
  '[CATEGORIES-75.3] [INSIGHTS-58.1] [INSIGHTS-17.1] VoiceOver opens the equal-amount row $label among $labels by its distinct grouping key (Chinese: $chinese)',
  inspectEqualRows,
);

test.each(extraFilters)(
  '[CATEGORIES-75.3] [LEDGER-431.3] the iOS filter $label stores and matches only $name',
  async ({ rows, labels, label, name, title }) => {
    await startExpenses();
    await customNames(rows);
    for (const [, category, expense] of rows)
      await addExpense({ category, title: expense });
    await openFilters('Expenses');
    const root = filtersRoot();
    await switchToChinese();
    const offered = await toggleCategory(root, label);
    const active = selectedKeys().current;
    await backToEnglish();
    await closeFilters();
    expect({
      offered: offered.sort(),
      active,
      stored: selectedKeys().current,
      cards: lines().filter((t) => rows.some(([, , expense]) => expense === t)),
    }).toEqual({
      offered: labels.sort(),
      active: [name],
      stored: [name],
      cards: [title],
    });
  },
);

test.each(mixedCases)(
  '[CATEGORIES-75.3] [LEDGER-431.3] a combined iOS option or its literal neighbor $label selects $key',
  async ({ label, key, titles, size, choices }) => {
    const prompts = watchPrompts();
    await bothNames();
    await addMatchingLabels(size);
    await openFilters('Expenses');
    const root = filtersRoot();
    await switchToChinese();
    const offered = await toggleCategory(root, label);
    const active = selectedKeys().current;
    await backToEnglish();
    if (active.length) {
      await pressInFilters(SAVE_FILTER);
      await prompts.answer('Save', 'Weekend');
    }
    await closeFilters();
    expect({
      offered: offered.sort(),
      active,
      persisted: selectedKeys(),
      cards: lines()
        .filter((t) => mixedTitles.includes(t))
        .sort(),
    }).toEqual({
      offered: [...choices].sort(),
      active: [key],
      persisted: { current: [key], saved: [['Weekend', [key]]] },
      cards: [...titles].sort(),
    });
  },
);

test('[CATEGORIES-75.3] [LEDGER-432.2] search finds only typed qualifiers, never the number assigned to a template', async () => {
  await startExpenses();
  await customNames(numberedRows);
  for (const [, category, title] of numberedRows)
    await addExpense({ category, title });
  await typeSearch('Expenses', '預設');
  await switchToChinese();
  const found = () =>
    lines()
      .filter((t) => numberedRows.some(([, , expense]) => expense === t))
      .sort();
  const qualified = found();
  await backToEnglish();
  await typeSearch('Expenses', '預設 3');
  await switchToChinese();
  expect([qualified, found()]).toEqual([['Bus', 'Lunch'], []]);
});

test('[CATEGORIES-75.3] a vacant number two precedes an occupied number three', async () => {
  await startExpenses();
  await customNames(gapInNumbers);
  await openCategories();
  await switchToChinese();
  expect(
    screen.queryAllByRole('button', { name: '購物（預設 2）' }),
  ).toHaveLength(1);
  expect(lines().filter((t) => t === '購物（預設 2）')).toHaveLength(1);
});

test('[LEDGER-440.1] translates both group search headings and reads an expense count without the chevron', async () => {
  await startWithGroups({ Brisbane: ['Casey'] });
  await addGroupExpense({
    group: 'Brisbane',
    title: 'Taxi out',
    amount: '2',
    payer: 'Casey',
    sharers: ['Casey'],
  });
  await addExpense({ title: 'Taxi home', amount: '3' });
  await typeSearch('Expenses', 'taxi');
  await switchToChinese();
  expect(lines()).toContain('你的群組中也有：');
  expect(labels()).toContain('Brisbane，1 筆支出');
  await typeSearch(tabTitles()[1], 'out');
  expect(lines()).toContain('在你的群組中：');
  expect(lines()).not.toContain('你的群組中也有：');
});

// On iOS the native menu overlay receives the spoken name separately
// from the visible label and value. Inspect the name sent to it.
const spokenNames = (root = tabScreen()) =>
  componentsIn(root, (type) => type === MenuOverlay)
    .map(({ props }) => props?.accessibilityLabel)
    .filter((name): name is string => typeof name === 'string');

const breakdownMenu = () =>
  componentsIn(
    tabScreen(),
    (type) => type === MenuField || type === CapsuleMenu,
  )
    .map(({ props }) => props as MenuFieldProps)
    .find((m) => m.label === '分析方式');

test('[INSIGHTS-62.1] [INSIGHTS-66.1] uses the Traditional Chinese breakdown name and reads the currency heading without printing it', async () => {
  await startExpenses();
  await addExpense({ title: 'Tea' });
  await openInsights();
  await switchToChinese();
  const menu = breakdownMenu();
  expect(menu?.options.map((o) => o.name)).toEqual(['分類', '商店', '帳本']);
  expect(menu?.value).toBe('分類');
  expect(spokenNames()).toContain('分析方式，分類');
  expect(labels()).toContain('USD 支出分類');
  expect(linesIn(tabScreen())).not.toContain('USD 支出分類');
  await act(async () => menu!.onSelect(menu!.options[1].id));
  await settle();
  expect(labels()).toContain('USD 商店');
  expect(linesIn(tabScreen())).toContain('未指定商店');
  const ledger = breakdownMenu()!;
  await act(async () => ledger.onSelect(ledger.options[2].id));
  await settle();
  expect(spokenNames()).toContain('分析方式，帳本');
  expect(labels()).toContain('USD 帳本');
  expect(linesIn(tabScreen())).not.toContain('USD 帳本');
});

test('[SHELL-88.1] [LEDGER-434.1] [LEDGER-438.1] [LEDGER-439.1] names the optional periods, their settings and their full spoken ranges in Traditional Chinese', async () => {
  await startExpenses('Asia/Taipei', '2026-01-10T04:00:00Z');
  await tapTab('Settings');
  await setShortcut('Quarter', true);
  await setShortcut('Fortnight', true);
  await setPayday('2026-01-01');
  await switchToChinese();
  expect(linesIn(tabScreen())).toContain('期間選單');
  for (const name of ['雙週', '季度'])
    expect(screen.getByRole('switch', { name })).toBeTruthy();
  expect(
    componentsIn(tabScreen(), (t) => t === DateField).map(
      ({ props }) => props.label,
    ),
  ).toContain('發薪日');
  await backToEnglish();
  await tapTab('Expenses');
  await switchToChinese();
  expect(periodChoices(tabScreen()).options.map((o) => o.name)).toEqual([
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
  await pickPeriod(tabScreen(), '本季');
  expect(linesIn(tabScreen())).toContain('2026年第1季');
  expect(spokenNames()).toContain('選擇期間。2026年第1季');
  await pickPeriod(tabScreen(), '本期（雙週）');
  expect(linesIn(tabScreen())).toContain('2026年1月1日至2026年1月14日');
  expect(spokenNames()).toContain('選擇期間。2026年1月1日至2026年1月14日');
});

test('[LEDGER-443.1] names the missing store and reads the selected count in the Traditional Chinese row and capsule', async () => {
  resetMap();
  await startExpenses();
  await addExpenseAt('Elm', { title: 'Tea' });
  await addExpense({ title: 'Rent' });
  await choose('Expenses', 'Store', 'Elm', 'No Store');
  await switchToChinese();
  expect(linesIn(tabScreen())).toContain('2 間商店');
  expect(spokenNames()).toContain('商店，2 間商店');
  await backToEnglish();
  await openFilters('Expenses');
  const root = filtersRoot();
  await switchToChinese();
  const store = menusIn(root).find((m) => m.label === '商店');
  expect(store?.options.map((o) => o.name)).toContain('未指定商店');
  expect(store?.value).toBe('2 間商店');
  expect(spokenNames(root)).toContain('商店，2 間商店');
});

test('[INSIGHTS-62.1] [INSIGHTS-66.1] names the payer choice and currency heading in Traditional Chinese', async () => {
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
  await switchToChinese();
  const menu = breakdownMenu();
  expect(menu?.options.map((o) => o.name)).toEqual(['分類', '商店', '付款人']);
  await act(async () => menu!.onSelect(menu!.options[2].id));
  await settle();
  expect(spokenNames()).toContain('分析方式，付款人');
  expect(labels()).toContain('USD 付款人');
  expect(linesIn(tabScreen())).not.toContain('USD 付款人');
});

test('[INSIGHTS-68.1] names the actual expenses in Traditional Chinese when all three dimensions have one selection', async () => {
  await startWithGroups({ Brisbane: ['Casey'] });
  await addExpense({ title: 'Tea' });
  await choose('Expenses', 'Category', 'Food & Dining');
  await choose('Expenses', 'Store', 'No Store');
  await choose('Expenses', 'Ledger', 'Personal');
  await pressTotal(expensesRoot());
  await expectInsights();
  await switchToChinese();
  expect(linesIn(tabScreen())).toEqual(expect.arrayContaining(['支出', 'Tea']));
  expect(breakdownMenu()).toBeUndefined();
});

test("[GROUPS-69.7] names your net on a group's screen in Traditional Chinese, with the amount before the words and after them when read aloud", async () => {
  await startWithGroups({ Brisbane: ['Casey', 'Blake'] });
  await addGroupExpense({
    group: 'Brisbane',
    title: 'Dinner',
    amount: '60',
    payer: 'Casey',
    sharers: [YOU, 'Casey', 'Blake'],
  });
  await showGroup('Brisbane');
  await switchToChinese();

  expect(labels()).toContain('分帳餘額，你應付 US$20.00');
  const card = within(tabScreen()).getByRole('button', {
    name: '分帳餘額，你應付 US$20.00',
  });
  expect(linesIn(card).join(' ')).toMatch(/^分帳餘額( ›)? US\$20\.00 你應付$/);
});

test('[GROUPS-71.4] [GROUPS-206.1] names what makes up each net in Balances in Traditional Chinese, leaving out what is 0', async () => {
  await startWithGroups({ Brisbane: ['Casey', 'Blake'] });
  await addGroupExpense({
    group: 'Brisbane',
    title: 'Dinner',
    amount: '60',
    payer: YOU,
    sharers: [YOU, 'Casey', 'Blake'],
  });
  await recordRepayment('Brisbane', { from: 'Casey', to: YOU, amount: '5' });
  await showGroup('Brisbane');
  await openBalances('Brisbane');
  await switchToChinese();

  // However many texts a row draws its amounts in, they read on from each other.
  const shown = linesIn(front()).join(' ').replace(/ ?· ?/g, ' ');
  expect(shown).toContain(
    'Taylor（你） 應收 US$35.00 已付 US$60.00 分攤額 US$20.00 已收還款 US$5.00 Casey 應付 US$15.00 分攤額 US$20.00 已還 US$5.00 Blake 應付 US$20.00 分攤額 US$20.00',
  );
  expect(readInBalances(front())).toEqual([
    'Taylor（你），應收 US$35.00，已付 US$60.00，分攤額 US$20.00，已收還款 US$5.00',
    'Casey，應付 US$15.00，分攤額 US$20.00，已還 US$5.00',
    'Blake，應付 US$20.00，分攤額 US$20.00',
  ]);
});

test.each([
  ['you paid', YOU, 'Casey', '你已還款給 Casey'],
  ['you were paid', 'Casey', YOU, 'Casey 已還款給你'],
  ['two others', 'Casey', 'Blake', 'Casey 已還款給 Blake'],
])(
  '[SHELL-79.2] writes a repayment %s with no space beside 你 and one beside each name, also where it is read aloud',
  async (_, from, to, title) => {
    await startWithGroups({ Brisbane: ['Casey', 'Blake'] });
    // Without an expense or a repayment the group has no Balances to record one from.
    await addGroupExpense({
      group: 'Brisbane',
      title: 'Dinner',
      amount: '60',
      payer: YOU,
      sharers: [YOU, 'Casey', 'Blake'],
    });
    await recordRepayment('Brisbane', { from, to, amount: '5' });
    await showGroup('Brisbane');
    await switchToChinese();

    const written = linesIn(tabScreen()).filter((line) =>
      line.includes('還款給'),
    );
    expect(written).toEqual([title]);
    const spoken = labels().filter((label) => label.includes('還款給'));
    expect(spoken.length).toBeGreaterThan(0);
    for (const label of spoken) expect(label).toContain(title);
  },
);

test('[LEDGER-143.6] [LEDGER-139.2] names the two actions at the end of Filters in Traditional Chinese', async () => {
  await startExpenses();
  await addExpense({ title: 'Tea' });
  await openFilters('Expenses');
  const root = filtersRoot();
  await switchToChinese();

  for (const name of ['儲存為常用篩選條件', '移除篩選條件']) {
    expect(linesIn(root)).toContain(name);
    expect(within(root).getByRole('button', { name })).toBeTruthy();
  }
  // Neither the words before nor those of the button under a notice.
  expect(within(root).queryAllByRole('button', { name: /清除/ })).toEqual([]);
});
