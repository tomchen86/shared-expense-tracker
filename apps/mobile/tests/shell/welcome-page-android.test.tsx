import { StatusBar, useColorScheme } from 'react-native';
import { render } from '@testing-library/react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { WelcomePage } from '../../src/shell/welcome-page';
import { LanguageProvider } from '../../src/ui/i18n/provider';

// Android's status bar over the welcome page, where the navigator that sets it elsewhere is not there
// yet.

jest.mock('expo-router', () => ({ usePathname: () => '/' }));
jest.mock('../../src/ui/page-button', () => ({ PageButton: () => null }));
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: jest.fn(),
}));

const page = () => (
  <SafeAreaInsetsContext value={{ top: 24, right: 0, bottom: 24, left: 0 }}>
    <LanguageProvider>
      <WelcomePage rows={['add']} onContinue={jest.fn()} />
    </LanguageProvider>
  </SafeAreaInsetsContext>
);

let setBarStyle: jest.SpyInstance;
beforeEach(() => {
  setBarStyle = jest.spyOn(StatusBar, 'setBarStyle').mockReturnValue();
});
afterEach(() => jest.restoreAllMocks());

test.each([
  ['light', 'dark-content'],
  ['dark', 'light-content'],
] as const)(
  'in the %s appearance, the status bar over the page has %s, and nothing sets it when the page goes',
  async (scheme, style) => {
    jest.mocked(useColorScheme).mockReturnValue(scheme);
    const { unmount } = await render(page());
    expect(setBarStyle.mock.calls).toEqual([[style]]);
    await unmount();
    expect(setBarStyle).toHaveBeenCalledTimes(1);
  },
);

test('the status bar follows the appearance while the page is open', async () => {
  jest.mocked(useColorScheme).mockReturnValue('light');
  const { rerender } = await render(page());
  jest.mocked(useColorScheme).mockReturnValue('dark');
  await rerender(page());
  expect(setBarStyle.mock.calls).toEqual([['dark-content'], ['light-content']]);
});
