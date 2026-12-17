import { deleteReadOnlyCopy, makeReadOnlyCopy } from '../../src/sync';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import {
  addCategory,
  addExpense,
  anyButton,
  barControl,
  openEditExpense,
  archiveCategory,
  deleteCategory,
  editCategory,
  fillForm,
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
import { linesIn } from './ledger-expense-list-app';
import { addGroupExpense, startWithGroups } from './ledger-group-expense-app';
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
  filtersRoot,
  leaveAndComeBack,
  openFilters,
} from './ledger-list-period-app';
import { typeSearch } from './ledger-list-find-app';
import {
  choose,
  SAVE_FILTER,
  pressInFilters,
  watchPrompts,
} from './ledger-list-filter-app';
import * as phone from './sync-app';
import { screenOf } from './group-details-app';
import { showGroup } from './group-balances-app';
import { openInsights } from './insights-app';
import { openCategory } from './insights-category-app';
import {
  componentsIn,
  nativeViews,
  navigationBars,
  openApp,
  selectedTab,
  navigationBarTitles,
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
import { refuseOwn } from './sync-unapplied-app';
import { messages } from '../../src/ui/i18n';
import { DateField } from '../../src/ui/date-field';
import type { MenuFieldProps } from '../../src/ui/menu-field';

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
const menuOptions = (root = presentedScreen(navigationBars().at(-1)!)!) =>
  componentsIn(
    root,
    (type) => typeof type === 'function' && type.name === 'MenuField',
  )
    .map(({ props }) => props as MenuFieldProps)
    .flatMap((menu) => menu.options.map((option) => option.name));
const tabTitles = () => tabs().map((tab) => tab.props.title);

test.each([
  ['fr-FR', 'zh-Hant-TW', null, '支出'],
  ['zh-Hans-TW', 'en', null, 'Expenses'],
  ['en-AU', 'fr-FR', zh, '支出'],
  ['zh-Hant-AU', 'fr-FR', 'en', 'Expenses'],
  ['ja-TW', 'de', null, 'Expenses'],
])(
  '[SHELL-77.1] the app starts with preferences %s, %s and selection %s',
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

test('[SHELL-79.1] the empty Traditional Chinese screen contains no English interface text, spoken actions or hints', async () => {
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

test('[LEDGER-15.1] [SHELL-79.1] a regionless app choice leaves an Australian new expense in AUD', async () => {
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
  '[LEDGER-108.3] [LEDGER-430.1] the three months ending on %s',
  async (day, expected) => {
    await startExpenses('Asia/Taipei', day + 'T04:00:00Z');
    await choosePeriod('Expenses', 'Last 3 Months');
    await switchToChinese();
    expect(lines()).toContain(expected);
    expect(labels().some((label) => label.includes(expected))).toBe(true);
  },
);

test('[CATEGORIES-73.1] all original names on a Traditional Chinese phone, including the reserved one', async () => {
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

test('[CATEGORIES-76.1] [CATEGORIES-77.1] restored spelling and a replacement of the same name stay user text', async () => {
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

test('[CATEGORIES-76.1] recoloring, choosing an icon, archiving and restoring do not rename a default', async () => {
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

test('[CATEGORIES-75.1] a custom name may be the translation of an existing default', async () => {
  await startExpenses();
  await addCategory('餐飲');
  await openNewExpense();
  await switchToChinese();
  expect(menuOptions().filter((name) => name.includes('餐飲'))).toEqual(
    expect.arrayContaining(['餐飲（預設）', '餐飲']),
  );
});

test('[CATEGORIES-8.4] [CATEGORIES-66.2] [CATEGORIES-74.1] an untouched translation follows a change while editing, including its automatic preview', async () => {
  await startExpenses();
  await openCategories();
  await openEditCategory('Bills & Utilities');
  await switchToChinese();
  expect(screen.queryByDisplayValue('帳單與公用事業費')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: '自動圖示' })).toHaveTextContent(
    '⚡️',
  );
});

test('[CATEGORIES-74.1] typed names survive a change of language', async () => {
  await startExpenses();
  await openCategories();
  await openEditCategory('Shopping');
  await typeName('Travel plans');
  await switchToChinese();
  expect({
    typed: screen.queryByDisplayValue('Travel plans') !== null,
    actions: labels(),
  }).toEqual({ typed: true, actions: expect.arrayContaining(['自動圖示']) });
});

// Use either label to exercise Save even on a build still displaying the English form.
async function saveName(name: string) {
  await fireEvent.changeText(
    screen.getByLabelText(/^(Category name|分類名稱)$/),
    name,
  );
  const save = screen.queryByLabelText('分類名稱') ? '儲存' : 'Save';
  await anyButton(save).press();
  await settle();
}

test('[CATEGORIES-11.4] [CATEGORIES-74.1] [SYNC-38.4] [SYNC-476.2] explicitly typing the stored English text writes a new name version', async () => {
  await startShared();
  const group = await groupId('Brisbane');
  const { id } = await categoryOf('Brisbane', 'Shopping');
  await openCategories(group);
  await openEditCategory('Shopping');
  await switchToChinese();
  const events = await eventsOf(() => saveName(' Shopping '));
  expect(events).toEqual([
    expect.objectContaining({
      id,
      type: 'category',
      units: { name: { value: 'Shopping', base: SHARED_STAMP } },
    }),
  ]);
  expect(lines()).toContain('Shopping');
});

test('[CATEGORIES-12.4] a duplicate is checked against stored names even when their translations differ', async () => {
  await startExpenses();
  await openCategories();
  await openEditCategory('Travel');
  await switchToChinese();
  await saveName('SHOPPING');
  expect(screen.queryByDisplayValue('SHOPPING')).toBeOnTheScreen();
  expect(lines()).toContain('已有相同名稱的分類。');
});

test('[SYNC-503.1] a newer version alone removes the translation and replay cannot restore it', async () => {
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
])(
  '[CATEGORIES-61.1] [LEDGER-245.1] [LEDGER-247.1] [CATEGORIES-73.1] the merchant in %s still selects the same stored name',
  async (title, original, shown) => {
    await startExpenses();
    await openNewExpense();
    const field = titleField();
    const notice = jest.spyOn(
      AccessibilityInfo,
      'announceForAccessibilityWithOptions',
    );
    await switchToChinese();
    await fireEvent.changeText(field, title);
    await settle();
    const displayed = lines();
    const announced = notice.mock.calls.map((call) => call[0]);
    await leaveAndComeBack(() => setAppLanguage('en'));
    await fillForm({ amount: '1' });
    await anyButton('Add').press();
    await settle();
    expect({
      displayed,
      stored: (await storedExpenses()).map((e) => [e.title, e.category.name]),
    }).toEqual({
      displayed: expect.arrayContaining([shown]),
      stored: [[title, original]],
    });
    if (title === 'Uber')
      expect(
        announced.some(
          (line) => line.includes('交通') && !line.includes('Category'),
        ),
      ).toBe(true);
  },
);

async function bothNames() {
  await startWithGroups({ Trips: ['Casey'] });
  const id = await groupId('Trips');
  await editCategory('Shopping', 'Books', undefined, id);
  await editCategory('Books', 'Shopping', undefined, id);
  await addExpense({ title: 'Coffee', category: 'Shopping', amount: '3' });
  await addGroupExpense({
    group: 'Trips',
    title: 'Tea',
    category: 'Shopping',
    payer: YOU,
    sharers: [YOU],
    amount: '2',
  });
}

test.each([
  ['shop', 'Tea', 'Coffee'],
  ['購', 'Coffee', 'Tea'],
])(
  '[LEDGER-432.1] searches only the visible category for %s',
  async (query, include, exclude) => {
    await bothNames();
    await switchToChinese();
    await typeSearch(tabTitles()[1], query);
    const results = lines().filter((t) => t === include || t === exclude);
    expect(results).toEqual([include]);
  },
);

test('[LEDGER-130.2] [LEDGER-431.1] the mixed-name option stays one choice', async () => {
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

test('[SHELL-79.1] the balance and the user names in the group list change independently', async () => {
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
  '[SYNC-504.1] the received name after refusing a %s',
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

test('[SYNC-503.1] replay of a losing rename and an independent color does not count as a rename', async () => {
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

test('[LEDGER-431.1] a mixed category filter keeps both records across a change of language', async () => {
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

test('[SHELL-79.1] startup errors use the selected language before a database is available', async () => {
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

test('[SHELL-79.1] [GROUPS-61.7] the three-payer sentence is translated on the group card and read aloud', async () => {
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

test('[SYNC-505.1] discarding a read-only copy removes every reference to the group’s category', async () => {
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

test('[LEDGER-431.1] [SHELL-81.1] a saved filter uses the original key and keeps the user’s English name', async () => {
  const prompts = watchPrompts();
  await bothNames();
  await choose('Expenses', 'Category', 'Shopping');
  await openFilters('Expenses');
  await pressInFilters(SAVE_FILTER);
  await prompts.answer('Save', 'My Shopping');
  const root = filtersRoot();
  const saved = () => phone.everything().expense_list_orders;
  const before = saved();
  await switchToChinese();
  const stored = saved();
  expect({
    same: JSON.stringify(before) === JSON.stringify(stored),
    option: menuOptions(root).filter((name) => name.includes('Shopping')),
    name: lines().includes('My Shopping'),
  }).toEqual({ same: true, option: ['購物／Shopping'], name: true });
  expect(JSON.stringify(stored)).toContain('Shopping');
  expect(JSON.stringify(stored)).not.toContain('購物');
});

test.each(['color', 'icon'])(
  '[CATEGORIES-74.1] [SYNC-476.2] saving only the %s leaves the translated name and writes no name event',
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
    const save = screen.queryByLabelText('分類名稱') ? '儲存' : 'Save';
    const events = await eventsOf(async () => {
      await anyButton(save).press();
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

test('[SHELL-1.2] [SHELL-77.1] the initial loading indicator is already in Traditional Chinese before local data opens', async () => {
  setPhoneLanguage('zh-Hant');
  const release = await holdStartup();
  const spoken = nativeViews(/ActivityIndicator/).map(
    (v) => v.props.accessibilityLabel,
  );
  await release();
  expect(spoken).toEqual([
    expect.stringMatching(/^(?=.*(?:載入|還原|恢復|復原))(?=.*資料)[^a-z]+$/iu),
  ]);
});

test('[SHELL-86.1] [SHELL-87.1] switching while local data is still opening updates the indicator and the resulting screen', async () => {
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
    pending: [expect.stringMatching(/^[^a-z]*資料[^a-z]*$/iu)],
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
  const catalog = messages['zh-Hant'];
  const key = 'groups.payers';
  const original = catalog[key];
  const descriptor = Object.getOwnPropertyDescriptor(catalog, key);
  // Change the shipped translation, leaving the English lookup and all screen
  // code untouched. There is no replacement for the other count.
  Object.defineProperty(catalog, key, {
    configurable: true,
    value: (args: { count: number }) =>
      args.count === 3
        ? '   '
        : typeof original === 'function'
          ? original(args as never)
          : original,
  });
  try {
    await switchToChinese();
    const group = screenOf('Brisbane');
    const spoken = nativeViews(/./, group)
      .map((v) => v.props.accessibilityLabel)
      .filter((v): v is string => typeof v === 'string');
    const dinner = spoken.find((s) => s.includes('Dinner'));
    const tea = spoken.find((s) => s.includes('Tea'));
    expect({
      lines: linesIn(group),
      dinner,
      tea,
      add: spoken.filter((s) => s === '新增支出').length,
    }).toEqual({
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
    if (descriptor) Object.defineProperty(catalog, key, descriptor);
    else Reflect.deleteProperty(catalog, key);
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
