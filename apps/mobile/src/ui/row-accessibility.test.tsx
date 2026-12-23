import { Platform, StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { holdDown } from '../../tests/acceptance/shell-actions-app';
import { MemberAndStoreRows } from '../../tests/ui/row-accessibility-fixtures';
import { LanguageProvider } from './i18n/provider';
import { ListDialog } from './list-dialog.android';
import { MenuField } from './menu-field';
import type { SheetProps } from './sheet';

let mockLanguage = 'en';
jest.mock('expo-localization', () => ({
  useLocales: () => [{ languageTag: mockLanguage }],
}));
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  usePathname: () => '/',
  useLocalSearchParams: () => ({ id: 'group' }),
  useNavigation: () => ({}),
}));
jest.mock('expo-router/react-navigation', () => ({
  useHeaderHeight: () => 0,
  usePreventRemove: () => {},
  useRoute: () => ({ key: 'members' }),
  useNavigationState: (
    select: (state: { index: number; routes: { key: string }[] }) => unknown,
  ) => select({ index: 0, routes: [{ key: 'members' }] }),
}));
jest.mock('./header-actions', () => ({ HeaderActions: () => null }));
jest.mock('./sheet', () => ({
  Sheet: ({ visible, children }: SheetProps) => (visible ? children : null),
}));
jest.mock('./use-sheet-scroll', () => ({
  useSheetScroll: () => ({ scrollProps: {}, bottomPadding: 0 }),
}));

/** The rows with the safe area that Members reads. */
const Rows = () => (
  <SafeAreaProvider
    initialMetrics={{
      frame: { x: 0, y: 0, width: 402, height: 874 },
      insets: { top: 62, right: 0, bottom: 34, left: 0 },
    }}
  >
    <MemberAndStoreRows />
  </SafeAreaProvider>
);

test.each([
  {
    language: 'zh-Hant',
    member: 'Alex，已加入',
    request: 'Sam，想以新成員的身分加入',
    store: '書店，和平路',
    option: '茶館，中山路',
    actionLabel: '已刪除的支出',
    action: '已刪除的支出，2',
  },
  {
    language: 'en',
    member: 'Alex, Joined',
    request: 'Sam, Wants to join as a new member',
    store: '書店, 和平路',
    option: '茶館, 中山路',
    actionLabel: 'Deleted Expenses',
    action: 'Deleted Expenses, 2',
  },
])(
  'rows with details use the spoken separator for $language',
  async ({ language, member, request, store, option, actionLabel, action }) => {
    mockLanguage = language;
    await render(
      <LanguageProvider>
        <Rows />
        {Platform.OS === 'android' && (
          <>
            <MenuField
              title="商店"
              label="商店"
              value="茶館"
              options={[{ id: 'tea', name: '茶館', detail: '中山路' }]}
              selected={['tea']}
              openOnMount
              onSelect={() => {}}
            />
            <ListDialog
              title="更多"
              actions={[{ label: actionLabel, detail: '2', onPress: () => {} }]}
              onClose={() => {}}
            />
          </>
        )}
      </LanguageProvider>,
    );

    const labels = screen
      .getAllByRole('button')
      .map((view) => view.props.accessibilityLabel);
    expect(labels).toEqual(expect.arrayContaining([member, request, store]));
    if (Platform.OS === 'android') {
      expect(labels).toEqual(expect.arrayContaining([option, action]));
    }
  },
);

test('the row of a member shows that it is pressed', async () => {
  mockLanguage = 'en';
  await render(
    <LanguageProvider>
      <Rows />
    </LanguageProvider>,
  );
  const row = screen.getByRole('button', { name: 'Alex, Joined' });
  const background = () => StyleSheet.flatten(row.props.style).backgroundColor;
  expect(background()).toBeUndefined();
  await holdDown(row);
  expect(background()).toBeDefined();
});
