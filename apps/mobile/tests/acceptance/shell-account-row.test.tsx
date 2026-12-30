import { screen } from '@testing-library/react-native';
import {
  PAGE,
  PAGE_ZH,
  accountRequests,
  accountRow,
  endAccountsWorld,
  pageShows,
  relaunch,
  rests,
  secondsPass,
  signIn,
  signedIn,
  leavePage,
  startAccountsWorld,
  taylorsPhone,
  started,
} from './accounts-app';
import { buildWithoutApple } from './accounts-apple-app';
import { close, startOn } from './backup-app';
import { isOpen, textsOn, accessibleName } from './group-details-app';
import { setAppLanguage } from './ledger-expense-app';
import { goOffline, holdSecureStoreReads, received } from './sharing-app';
import { tap } from './sharing-invite-app';
import { navigationBarTitles, push, tab } from './shell-tabs-app';

// Runs on iOS. The row "Account" in Settings (SHELL-169.1), with accounts-app. Where it
// stands among the others is shell-settings.test.tsx's.

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () =>
    jest
      .requireActual<typeof import('./backup-app')>('./backup-app')
      .openPhoneDatabase(),
}));

jest.mock(
  '../../src/storage/expo-files',
  () =>
    jest.requireActual<typeof import('./backup-app')>('./backup-app')
      .phoneFiles,
);

// Not virtual, as in the expense form tests.
jest.mock('expo-localization', () => {
  const phone = () =>
    jest.requireActual<typeof import('./ledger-expense-app')>(
      './ledger-expense-app',
    );
  return {
    ...jest.requireActual<object>('expo-localization'),
    getLocales: () => phone().phoneLocales(),
    getCalendars: () => phone().phoneCalendars(),
    useLocales: () => phone().phoneLocales(),
    useCalendars: () => phone().phoneCalendars(),
  };
});

// The language selected for the app is the phone's, as in interface-language-choice.test.tsx.
jest.mock('../../src/ui/i18n/system-locales', () => {
  const phone = () =>
    jest.requireActual<typeof import('./ledger-expense-app')>(
      './ledger-expense-app',
    );
  return {
    androidLocaleSettings: () => null,
    chosenAppLanguage: () => phone().appLanguage(),
    chooseAppLanguage: (language: string | null) =>
      phone().setAppLanguage(language),
  };
});

jest.mock(
  'expo-secure-store',
  () =>
    jest.requireActual<typeof import('./sharing-app')>('./sharing-app')
      .secureStore,
  { virtual: true },
);

jest.mock(
  'expo-crypto',
  () =>
    jest.requireActual<typeof import('./sharing-app')>('./sharing-app')
      .randomSource,
  { virtual: true },
);

// The system's notifications (sharing-push-app): they are not allowed.
jest.mock(
  '../../src/sharing/push',
  () =>
    jest.requireActual<typeof import('./sharing-push-app')>(
      './sharing-push-app',
    ).pushStandIn,
);

// Apple's button and sheet (accounts-apple-app).
jest.mock(
  '../../src/accounts/apple',
  () =>
    jest.requireActual<typeof import('./accounts-apple-app')>(
      './accounts-apple-app',
    ).appleStandIn,
);

beforeEach(startAccountsWorld);
afterEach(endAccountsWorld);

/** The texts of the row "Account", as they show. */
const rowTexts = (name: string) => {
  const row = screen
    .queryAllByRole('button')
    .find((view) => accessibleName(view) === name);
  return row
    ?.queryAll((view) => String(view.type) === 'Text')
    .map((text) => text.children.join(''));
};

test.each([
  [
    'English',
    'en',
    PAGE,
    'Settings',
    'Account, Not Signed In',
    'Not Signed In',
  ],
  ['Traditional Chinese', 'zh-Hant', PAGE_ZH, '設定', '帳號，未登入', '未登入'],
])(
  '[SHELL-169.1] says in %s that the phone is not signed in, and opens the account page and comes back',
  async (_, language, page, settings, row, value) => {
    setAppLanguage(language);
    await startOn(await taylorsPhone({ registered: false }));
    await rests();
    expect(accountRow(page)).toBe(row);
    expect(rowTexts(row)).toEqual(expect.arrayContaining([page, value]));

    await tap(screen.getByRole('button', { name: row }));
    await rests();

    expect(navigationBarTitles(tab(settings))).toEqual([settings, page]);
    expect(pageShows(page)).toBe('out');

    await leavePage(page);

    expect(navigationBarTitles(tab(settings))).toEqual([settings]);
    expect(accountRow(page)).toBe(row);
  },
);

test('[SHELL-169.1] says Apple once the phone has signed in, also after a launch without a connection, and asks the API nothing', async () => {
  const it = await started();
  await rests();
  expect(accountRow()).toBe('Account, Not Signed In');
  await signIn();
  await leavePage();

  expect(accountRow()).toBe('Account, Apple');

  const asked = accountRequests().length;
  await relaunch(it);
  expect(accountRow()).toBe('Account, Apple');
  expect(accountRequests()).toHaveLength(asked);

  goOffline();
  await relaunch(it);

  expect(accountRow()).toBe('Account, Apple');
});

test('[SHELL-169.1] has no value until the phone has read which holds, and never the wrong one', async () => {
  const it = await signedIn();
  await close(it.app);
  const answers = holdSecureStoreReads();
  await startOn(it.phone);
  await rests();

  expect(accountRow()).toBe('Account');
  await secondsPass(5);
  expect(accountRow()).toBe('Account');

  answers();
  await rests();

  expect(accountRow()).toBe('Account, Apple');
});

test("[SHELL-169.1] a build without Apple's sign-in has no row, and the page has its title and nothing else", async () => {
  buildWithoutApple();
  await startOn(await taylorsPhone());
  await rests();
  const from = received().length;
  expect(screen.getByLabelText('Your name')).toBeOnTheScreen();
  expect(accountRow()).toBeUndefined();

  await push('/settings/account');
  await rests();

  expect(isOpen(PAGE)).toBe(true);
  expect(textsOn(PAGE)).toEqual([]);
  expect(pageShows()).toBe('neither');
  expect(received()).toHaveLength(from);
});
