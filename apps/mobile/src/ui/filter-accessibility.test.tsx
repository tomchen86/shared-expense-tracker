import { Platform, View } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { AmountCapsule, CapsuleButton, CapsuleMenu } from './filter-capsules';
import { LanguageProvider, useMessages } from './i18n/provider';
import { MenuField } from './menu-field';

let mockLanguage = 'en';
jest.mock('expo-localization', () => ({
  useLocales: () => [{ languageTag: mockLanguage }],
}));
jest.mock('expo-router', () => ({ usePathname: () => '/' }));

function menu(label: string, value: string) {
  return {
    label,
    title: label,
    value,
    options: [{ id: 'one', name: value }],
    selected: ['one'],
    onSelect: () => {},
  };
}

function Controls() {
  const t = useMessages();
  const category = menu(t('categories.singular'), t('categories.shopping'));
  return (
    <>
      <MenuField {...category} />
      <MenuField
        {...menu(t('filters.sort'), t('filters.newest'))}
        trigger={<View />}
      />
      <CapsuleMenu {...category} multiple />
      <AmountCapsule
        label={t('ledger.amount')}
        value={t('filters.minAmount', { amount: '10' })}
        min="10"
        max=""
        onAmount={() => {}}
        onPresented={() => {}}
      />
      <CapsuleButton
        label={t('filters.ledger')}
        value={t('filters.personal')}
        onPress={() => {}}
      />
      <CapsuleButton
        label={t('filters.paidByMe')}
        value=""
        selected
        onPress={() => {}}
      />
    </>
  );
}

const roleLabels = (role: 'button' | 'checkbox') =>
  screen.getAllByRole(role).map((view) => view.props.accessibilityLabel);

test.each([
  {
    language: 'zh-Hant',
    category: '分類，購物',
    sort: '排序方式，日期由新到舊',
    amount: '金額，10 以上',
    ledger: '帳本，個人',
    paid: '由我付款',
  },
  {
    language: 'en',
    category: 'Category, Shopping',
    sort: 'Sort By, Newest First',
    amount: 'Amount, 10 or more',
    ledger: 'Ledger, Personal',
    paid: 'Paid by Me',
  },
])(
  'menu and filter triggers expose their full accessible names in $language',
  async ({ language, category, sort, amount, ledger, paid }) => {
    mockLanguage = language;
    await render(
      <LanguageProvider>
        <Controls />
      </LanguageProvider>,
    );

    if (Platform.OS === 'android') {
      expect(roleLabels('button')).toEqual([category, sort]);
      expect(roleLabels('checkbox')).toEqual([category, amount, ledger, paid]);
    } else {
      const swiftLabels = screen.container
        .queryAll(
          (view) =>
            typeof view.type === 'string' &&
            /^ViewManagerAdapter_ExpoUI/.test(view.type),
        )
        .flatMap((view) => view.props.modifiers ?? [])
        .filter((modifier) => modifier.$type === 'accessibilityLabel')
        .map((modifier) => modifier.label);
      expect(swiftLabels).toEqual([category, sort, category, amount]);
      expect(roleLabels('button')).toEqual([ledger, paid]);
    }
  },
);
