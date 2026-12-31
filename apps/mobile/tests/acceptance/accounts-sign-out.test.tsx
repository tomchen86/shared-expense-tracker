import { Buffer } from 'node:buffer';
import {
  NO_SIGN_OUT,
  OFFLINE,
  PAGE,
  PAGE_ZH,
  SIGN_OUT,
  SIGN_OUT_ZH,
  TAYLORS_APPLE,
  WENT_WRONG,
  accountRow,
  askToSignOut,
  askedFromNow,
  deviceIdOf,
  endAccountsWorld,
  everyAlert,
  expectOnlyTheSeed,
  filesOf,
  keepAnswersBack,
  leavePage,
  linkedTo,
  nextSignInIsRefused,
  nextTokenSays,
  openPage,
  pageShows,
  relaunch,
  rests,
  secondsPass,
  secretsOf,
  signIn,
  signOut,
  signOutRequest,
  signOuts,
  signedIn,
  startAccountsWorld,
  started,
  storeEntries,
  tapApple,
  watchTheConsole,
} from './accounts-app';
import { onNextSheet, sheets } from './accounts-apple-app';
import {
  alertsShown,
  dataIn,
  lastAlertButtons,
  pressAlertButton,
} from './backup-app';
import { setAppLanguage } from './ledger-expense-app';
import {
  apiAnswersNext,
  apiLosesNextAnswer,
  failSecureStoreDeletes,
  goOffline,
  goOnline,
  secureStoreEntries,
} from './sharing-app';

// Runs on iOS. Signing out (ACCOUNTS-44.1, 45.1), and what signing in and out leaves on
// the phone (ACCOUNTS-41.2), with accounts-app. What it leaves in a shared ledger is in
// sync-sign-in.test.tsx.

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

/** The question before a sign-out, as it stands in the alerts. */
const ASKED = ['Sign Out?', 'Your groups stay on this phone.'];

test('[ACCOUNTS-44.1] signs out once the user has said so, and stays signed out', async () => {
  const it = await signedIn();
  await openPage();
  const asked = askedFromNow();

  await askToSignOut();

  expect(alertsShown()).toEqual([ASKED]);
  expect(lastAlertButtons()).toEqual([
    ['Cancel', 'cancel'],
    [SIGN_OUT, 'destructive'],
  ]);
  expect(asked()).toEqual([]);

  await pressAlertButton(SIGN_OUT);
  await rests();

  expect(asked()).toEqual(['DELETE']);
  expect(signOuts()[0].body).toHaveLength(0);
  expect(pageShows()).toBe('out');
  expectOnlyTheSeed(it.deviceId);
  await leavePage();
  expect(accountRow()).toBe('Account, Not Signed In');

  goOffline();
  await relaunch(it);

  expect(accountRow()).toBe('Account, Not Signed In');
});

test('[ACCOUNTS-44.1] asks in Traditional Chinese, and Cancel changes nothing', async () => {
  const it = await signedIn();
  setAppLanguage('zh-Hant');
  await relaunch(it);
  await openPage();
  const asked = askedFromNow();

  await askToSignOut(PAGE_ZH);

  expect(alertsShown()).toEqual([['要登出嗎？', '你的群組會留在這支手機上。']]);
  expect(lastAlertButtons()).toEqual([
    ['取消', 'cancel'],
    [SIGN_OUT_ZH, 'destructive'],
  ]);

  await pressAlertButton('取消');
  await rests();

  expect(asked()).toEqual([]);
  expect(pageShows(PAGE_ZH)).toBe('in');
});

test.each([
  ['English', 'en', PAGE, [NO_SIGN_OUT, OFFLINE], 'OK'],
  [
    'Traditional Chinese',
    'zh-Hant',
    PAGE_ZH,
    ['無法登出', '請連上網路後再試一次。'],
    '好',
  ],
])(
  '[ACCOUNTS-45.1] without a connection says so in %s and stays signed in, and signs out with one',
  async (_, language, page, alert, ok) => {
    const it = await signedIn();
    setAppLanguage(language);
    await relaunch(it);
    await openPage();
    goOffline();

    await signOut(page);

    expect(alertsShown().at(-1)).toEqual(alert);
    expect(alertsShown()).toHaveLength(2);
    expect(lastAlertButtons().map(([text]) => text)).toEqual([ok]);
    expect(pageShows(page)).toBe('in');

    goOnline();
    await signOut(page);

    expect(alertsShown()).toHaveLength(3);
    expect(pageShows(page)).toBe('out');
  },
);

test('[ACCOUNTS-45.1] a sign-out whose answer was lost shows once the page opens again', async () => {
  const { deviceId } = await signedIn();
  await openPage();
  apiLosesNextAnswer(signOutRequest);

  await signOut();

  expect(linkedTo(deviceId)).toBeUndefined();
  expect(alertsShown()).toEqual([ASKED, [NO_SIGN_OUT, OFFLINE]]);
  expect(pageShows()).toBe('in');

  await leavePage();
  const asked = askedFromNow();
  await openPage();

  expect(asked()).toEqual(['GET']);
  expect(pageShows()).toBe('out');
});

test('[ACCOUNTS-45.1] gives a sign-out up after 60 seconds without an answer', async () => {
  await signedIn();
  await openPage();
  void keepAnswersBack(signOutRequest);
  await signOut();
  expect(signOuts()).toHaveLength(1);

  await secondsPass(55);

  expect(alertsShown()).toEqual([ASKED]);

  await secondsPass(10);
  await rests();

  expect(alertsShown()).toEqual([ASKED, [NO_SIGN_OUT, OFFLINE]]);
  expect(pageShows()).toBe('in');
});

test.each([
  ['the API answers with 500', () => apiAnswersNext(signOutRequest, 500, '')],
  ['the note cannot be deleted', () => failSecureStoreDeletes()],
])(
  '[ACCOUNTS-45.1] says that something went wrong, and stays signed in, when %s',
  async (_, goesWrong) => {
    await signedIn();
    await openPage();
    goesWrong();

    await signOut();

    expect(signOuts()).toHaveLength(1);
    expect(alertsShown()).toEqual([ASKED, [NO_SIGN_OUT, WENT_WRONG]]);
    expect(pageShows()).toBe('in');
  },
);

// What it leaves

test('[ACCOUNTS-41.2] leaves the local data of a phone without a shared ledger exactly as it was, signing in and signing out', async () => {
  const { phone } = await started();
  const before = dataIn(phone.database);

  await signIn();

  expect(dataIn(phone.database)).toEqual(before);

  await signOut();

  expect(pageShows()).toBe('out');
  expect(dataIn(phone.database)).toEqual(before);
});

test('[ACCOUNTS-41.2] leaves nothing of the token, the sub or the nonce in a file, in the log or in an alert, however it ends', async () => {
  const written = watchTheConsole();
  const { phone, deviceId } = await started();
  await openPage();
  expect(pageShows()).toBe('out');

  /** What gives the last sign-in away, by name: whatever of it lies where it must not. */
  const found = () => {
    const { token, nonce } = sheets().at(-1)!;
    const secrets = { ...secretsOf(token!, nonce), sub: TAYLORS_APPLE };
    const places = {
      files: Buffer.concat(filesOf(phone)),
      log: Buffer.from(written.join('\n')),
      alerts: Buffer.from(everyAlert()),
      store: Buffer.from(JSON.stringify(secureStoreEntries())),
    };
    return Object.entries(places).flatMap(([place, bytes]) =>
      Object.entries(secrets)
        .filter(([, secret]) =>
          [
            secret,
            Buffer.from(secret).toString('base64').replace(/=+$/, ''),
            Buffer.from(secret).toString('hex'),
          ].some((writing) => bytes.includes(writing)),
        )
        .map(([name]) => `${name} in ${place}`),
    );
  };

  for (const reason of ['request', 'token', 'in-use', 'unavailable'] as const) {
    await leavePage();
    await openPage();
    nextSignInIsRefused(reason);
    await tapApple();
    expect(found()).toEqual([]);
  }
  await leavePage();
  await openPage();
  nextTokenSays({ iat: '1794983520' });
  await tapApple();
  expect(found()).toEqual([]);

  onNextSheet((sheet) => {
    goOffline();
    sheet.signIn();
  });
  await tapApple();
  expect(sheets()).toHaveLength(6);
  expect(found()).toEqual(['sub in store']);
  goOnline();

  await tapApple();
  expect(pageShows()).toBe('in');
  expect(found()).toEqual(['sub in store']);
  expect(storeEntries(deviceId).others).toHaveLength(1);

  await signOut();
  expect(found()).toEqual([]);
  expect(await deviceIdOf(phone)).toBe(deviceId);
});
