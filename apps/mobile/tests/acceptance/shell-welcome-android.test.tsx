import { Alert } from 'react-native';
import {
  close,
  newPhone,
  removePhones,
  resetPhones,
  type Phone,
} from './backup-app';
import {
  pressBack,
  resetPhone,
  setAppLanguage,
  setRegionCurrency,
} from './ledger-expense-app';
import { wait } from './ledger-trash-app';
import {
  hold as holdRecording,
  recordingSwitchIs,
  resetNotifications,
} from './payment-notifications-app';
import { letAllGo, onAndroid, resetScanner } from './receipt-scanner-stand-in';
import {
  WHOLE_LINK,
  forgetLinks,
  inviteLinksOpen,
} from './sharing-invite-link-app';
import { comesToForeground, goesToBackground } from './sharing-refresh-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from './shell-appearance-app';
import { TAB_NAMES, selectedTab, tabs } from './shell-tabs-app';
import {
  isWelcomed,
  launch,
  launchWithLink,
  onThePage,
  pageWith,
  pressBackOnThePage,
  resetWelcome,
  tapContinue,
} from './shell-welcome-app';

// The welcome page on Android: its rows there, and the back button. The rest of these rules is tested
// on iOS (shell-welcome.test.tsx).
//
// Runs on Android only, on phones of backup-app, in a region whose currency is USD, in a build that
// names no shortcuts, which Android does not need, on an Android 16 phone that never had recording on
// unless a test says otherwise.

jest.mock(
  '../../src/shell/welcome-mark',
  () =>
    jest.requireActual<typeof import('./shell-welcome-app')>(
      './shell-welcome-app',
    ).welcomeMark,
);

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () =>
    jest
      .requireActual<typeof import('./shell-welcome-app')>(
        './shell-welcome-app',
      )
      .openPhoneDatabase(),
}));

jest.mock(
  '../../src/storage/expo-files',
  () =>
    jest.requireActual<typeof import('./backup-app')>('./backup-app')
      .phoneFiles,
);

jest.mock('../../src/ledger/receipt-scanner', () =>
  jest.requireActual('./receipt-scanner-stand-in'),
);

jest.mock('../../src/ledger/recording-shortcuts', () => ({
  RECORDING_SHORTCUTS: null,
}));

jest.mock(
  '../../src/ledger/recorded-notifications',
  () =>
    jest.requireActual<typeof import('./payment-notifications-app')>(
      './payment-notifications-app',
    ).notificationFiles,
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

// As in backup-store-android.test.tsx: Android draws its icons from a font.
jest.mock('expo-symbols', () => ({
  ...jest.requireActual('expo-symbols'),
  unstable_getMaterialSymbolSourceAsync: async (symbol: string) => ({
    uri: `material-symbol:${symbol}`,
  }),
}));

const ALL = ['add', 'share', 'scan', 'record'] as const;

let phone: Phone;

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  resetPhones();
  resetPhone();
  resetScanner();
  onAndroid('ready');
  resetNotifications('android');
  resetWelcome();
  forgetLinks();
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
  phone = newPhone();
});

afterEach(async () => {
  letAllGo();
  await settle();
  jest.restoreAllMocks();
  await removePhones();
});

function expectExpenses() {
  expect(isWelcomed()).toBe(false);
  expect(tabs().map(({ props }) => props.title)).toEqual(TAB_NAMES);
  expect(selectedTab()).toBe('Expenses');
}

test.each(['en', 'zh-Hant'] as const)(
  '[SHELL-141.1] [SHELL-142.1] [SHELL-143.1] has its title, four rows and its button on Android, in %s, until Continue is tapped',
  async (language) => {
    setAppLanguage(language);
    const app = await launch(phone);
    expect(onThePage(language)).toEqual(pageWith(ALL, language));
    await tapContinue(language);
    expect(isWelcomed(language)).toBe(false);
    await close(app);

    await launch(phone);
    expect(isWelcomed(language)).toBe(false);
  },
);

test.each([
  ['with Android 8.1', 27, 'USD', 'untouched', ['add', 'share', 'record']],
  [
    'that can give no app the access',
    36,
    'USD',
    null,
    ['add', 'share', 'scan'],
  ],
  ['that can do neither', 27, 'USD', null, ['add', 'share']],
  ['in a region with yen', 36, 'JPY', 'untouched', ['add', 'share', 'record']],
] as const)(
  '[SHELL-142.1] leaves out what an Android phone %s cannot do',
  async (_, level, currency, recording, rows) => {
    onAndroid('ready', level);
    setRegionCurrency(currency);
    recordingSwitchIs(recording);
    await launch(phone);
    expect(onThePage()).toEqual(pageWith(rows));
  },
);

test('[SHELL-142.1] leaves out recording while Android has not said how the access is', async () => {
  const release = holdRecording('asking for the access');
  const app = await launch(phone);
  expect(onThePage()).toEqual(pageWith(['add', 'share', 'scan']));
  await release();
  await wait(1000);
  await settle();
  expect(onThePage()).toEqual(pageWith(['add', 'share', 'scan']));
  await close(app);

  await launch(phone);
  expect(onThePage()).toEqual(pageWith(ALL));
});

test('[SHELL-144.1] leaves the app at the back button, and still has the page when the user comes back', async () => {
  await launch(phone);
  expect(isWelcomed()).toBe(true);
  expect(await pressBackOnThePage()).toBe(1);
  await goesToBackground();
  await comesToForeground();
  expect(onThePage()).toEqual(pageWith(ALL));

  await tapContinue();
  expectExpenses();
});

test('[SHELL-145.1] opens Join Group on Android only after Continue when an invite link launches the app', async () => {
  await launchWithLink(phone, WHOLE_LINK);
  await wait(1000);
  await settle();
  expect(isWelcomed()).toBe(true);
  expect(inviteLinksOpen()).toBe(0);

  await tapContinue();
  expect(inviteLinksOpen()).toBe(1);
  await pressBack();
  expect(inviteLinksOpen()).toBe(0);
  expectExpenses();
});
