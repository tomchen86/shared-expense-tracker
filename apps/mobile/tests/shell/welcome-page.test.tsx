import { StatusBar, StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { WelcomePage } from '../../src/shell/welcome-page';
import { useDisplayLocale } from '../../src/ui/use-display-locale';
import { LanguageProvider } from '../../src/ui/i18n/provider';

// What the acceptance tests of the welcome page leave open: what a screen reader says of a row, a phone
// that is turned, and iOS's status bar.

jest.mock('expo-router', () => ({ usePathname: () => '/' }));
jest.mock('../../src/ui/use-display-locale', () => ({
  useDisplayLocale: jest.fn(),
}));

const show = (insets = { top: 0, right: 0, bottom: 0, left: 0 }) =>
  render(
    <SafeAreaInsetsContext value={insets}>
      <LanguageProvider>
        <WelcomePage rows={['add']} onContinue={jest.fn()} />
      </LanguageProvider>
    </SafeAreaInsetsContext>,
  );

beforeEach(() => {
  jest.mocked(useDisplayLocale).mockReturnValue({ tag: 'en' });
});

test.each([
  ['en', 'Add Expenses, No sign-up, and it works offline.'],
  ['zh-Hant', '記帳，不用註冊，沒有網路也能記。'],
])(
  'a screen reader has a pause between the name of a row and its text, in %s',
  async (tag, label) => {
    jest.mocked(useDisplayLocale).mockReturnValue({ tag });
    await show();
    expect(screen.getByLabelText(label)).toBeOnTheScreen();
  },
);

test('the page keeps clear of the camera and the bar of a phone that is turned', async () => {
  await show({ top: 0, right: 48, bottom: 21, left: 62 });
  const [page] = screen.container.children;
  if (typeof page === 'string') throw new Error('No page');
  expect(StyleSheet.flatten(page.props.style)).toMatchObject({
    paddingLeft: 62,
    paddingRight: 48,
  });
});

test('on iOS the page leaves the status bar to the system', async () => {
  const setBarStyle = jest.spyOn(StatusBar, 'setBarStyle');
  await show();
  expect(setBarStyle).not.toHaveBeenCalled();
});
