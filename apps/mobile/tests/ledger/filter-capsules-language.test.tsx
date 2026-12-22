import { act, render, screen } from '@testing-library/react-native';
import { FilterCapsules } from '../../src/ledger/list-filter-ui';
import type { ListFilterState } from '../../src/ledger/use-list-filter';
import { NO_FILTER } from '../../src/ledger/list-filter';
import { LanguageProvider } from '../../src/ui/i18n/provider';

// The phone's language, changed while the screen stays mounted.
let mockLanguage = 'en-US';
const mockListeners = new Set<() => void>();
jest.mock('expo-localization', () => {
  const { useSyncExternalStore } = jest.requireActual('react');
  const locales = () => [
    { languageTag: mockLanguage, regionCode: 'US', currencyCode: 'USD' },
  ];
  return {
    getLocales: locales,
    useLocales: () => {
      useSyncExternalStore(
        (listener: () => void) => {
          mockListeners.add(listener);
          return () => mockListeners.delete(listener);
        },
        () => mockLanguage,
      );
      return locales();
    },
  };
});
jest.mock('expo-router', () => ({ usePathname: () => '/' }));
// Only the text each capsule is given matters here, not the native capsule.
jest.mock('../../src/ui/filter-capsules', () => {
  const { Text } = jest.requireActual('react-native');
  const shown = ({ text, value }: { text?: string; value: string }) => (
    <Text testID="capsule">{text ?? value}</Text>
  );
  return { CapsuleMenu: shown, CapsuleButton: shown, AmountCapsule: shown };
});

const menu = (field: 'categories' | 'payers' | 'stores', value: string) => ({
  label: field,
  field,
  placeholder: '',
  value,
  multiple: true,
  selected: value ? ['one'] : [],
  options: [],
  select: () => (filter: typeof NO_FILTER) => filter,
});

test('the capsules follow a language change in the same render that delivers it', async () => {
  const state = {
    filter: { ...NO_FILTER, min: '1' },
    change: jest.fn(),
    category: menu('categories', ''),
    scope: menu('payers', 'Alex'),
    store: menu('stores', ''),
  } as unknown as ListFilterState;
  await render(
    <LanguageProvider>
      <FilterCapsules state={state} onAmountPresented={() => {}} />
    </LanguageProvider>,
  );
  const capsules = () =>
    screen.getAllByTestId('capsule').map((v) => v.props.children);
  expect(capsules()).toEqual(['', 'Paid by Alex', '1 or more', '']);
  await act(() => {
    mockLanguage = 'zh-Hant-US';
    for (const listener of mockListeners) listener();
  });
  expect(capsules()).toEqual(['', '由Alex付款', '1 以上', '']);
});
