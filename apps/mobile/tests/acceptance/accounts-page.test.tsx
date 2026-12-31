import { within } from '@testing-library/react-native';
import {
  CASEYS_PHONE,
  DAY,
  PAGE,
  PAGE_ZH,
  SIGN_OUT,
  T,
  TAYLORS_APPLE,
  accountIs,
  accountRow,
  appleButton,
  askToSignOut,
  askedFromNow,
  caseysFile,
  deviceIdOf,
  endAccountsWorld,
  expectOnlyTheSeed,
  keepAnswersBack,
  leavePage,
  openPage,
  pageShows,
  question,
  register,
  relaunch,
  rests,
  secondsPass,
  signIn,
  signInRequest,
  signIns,
  signOut,
  signOutButton,
  signOutRequest,
  signedIn,
  startAccountsWorld,
  started,
  tapApple,
  tapTwice,
  taylorsPhone,
} from './accounts-app';
import {
  CASEYS_APPLE,
  nextSheetWaits,
  onNextSheet,
  sheets,
} from './accounts-apple-app';
import {
  REPLACE,
  alertsShown,
  chooseFile,
  importFile,
  newPhone,
  nextAlert,
  pressAlertButton,
  startOn,
  writeSamsData,
} from './backup-app';
import { setAppLanguage } from './ledger-expense-app';
import { colorOf } from './ledger-group-expense-app';
import {
  addSecureStoreEntry,
  apiAnswersNext,
  emptySecureStore,
  failSecureStoreReads,
  fetchCalls,
  goOffline,
  goOnline,
  holdSecureStoreReads,
  secureStoreEntries,
  secureStoreWorks,
} from './sharing-app';
import { deviceOn } from './sharing-transfer-app';
import { fakePhoneAppearance } from './shell-appearance-app';
import { selectedTab, tapTab } from './shell-tabs-app';

// Runs on iOS. The account page (ACCOUNTS-35.1, 36.1, 46.1 to 48.1): what it shows, one
// thing at a time, what it asks the API when it opens, and what becomes of what was begun
// once the user leaves it or the phone's data is another phone's (accounts-app).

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

// What it shows

test.each(['light', 'dark'] as const)(
  "[ACCOUNTS-35.1] signed out, has Apple's button for the %s appearance and nothing else",
  async (appearance) => {
    // Sam's app follows the phone's appearance; Taylor's is always dark.
    fakePhoneAppearance(appearance);
    const phone = newPhone();
    await writeSamsData(phone);
    await register(phone);
    await startOn(phone);

    await openPage();

    expect(pageShows()).toBe('out');
    expect(appleButton()?.props.testID).toBe(`apple-button-${appearance}`);
  },
);

test('[ACCOUNTS-35.1] signed in, says so as text above a red Sign Out, and nothing else, in English and in Traditional Chinese', async () => {
  const it = await signedIn();
  await openPage();

  expect(pageShows(PAGE)).toBe('in');
  const words = within(signOutButton()!).getByText(SIGN_OUT);
  expect(colorOf(words)).toEqual(
    expect.objectContaining({ semantic: ['systemRedColor'] }),
  );

  setAppLanguage('zh-Hant');
  await relaunch(it);
  await openPage();

  expect(pageShows(PAGE_ZH)).toBe('in');
});

test('[ACCOUNTS-35.1] has neither button while the secure store cannot be read, and reads again the next time it opens', async () => {
  const it = await signedIn();
  await relaunch(it);
  failSecureStoreReads();

  await openPage();

  expect(pageShows()).toBe('neither');

  secureStoreWorks();
  await leavePage();
  await openPage();

  expect(pageShows()).toBe('in');
});

// One at a time

test("[ACCOUNTS-36.1] two quick taps on Apple's button ask once, show one sheet and send one sign-in", async () => {
  await started();
  await openPage();
  expect(pageShows()).toBe('out');
  const asked = askedFromNow();

  await tapTwice(appleButton()!);

  expect(asked()).toEqual(['GET', 'PUT']);
  expect(sheets()).toHaveLength(1);
  expect(pageShows()).toBe('in');
});

test('[ACCOUNTS-36.1] the page opened again during a sign-in is dimmed and busy, asks nothing, and then shows what came of it', async () => {
  await started();
  await openPage();
  expect(pageShows()).toBe('out');
  const answer = keepAnswersBack(signInRequest);
  await tapApple();
  expect(signIns()).toHaveLength(1);
  expect(pageShows()).toBe('out, dimmed, busy');

  await leavePage();
  const asked = askedFromNow();
  await openPage();

  expect(pageShows()).toBe('out, dimmed, busy');
  expect(asked()).toEqual([]);

  await answer();
  await rests();

  expect(pageShows()).toBe('in');
  expect(asked()).toEqual([]);
});

test('[ACCOUNTS-36.1] the page opened again during a sign-out is dimmed and busy, asks nothing, and then shows what came of it', async () => {
  await signedIn();
  await openPage();
  const answer = keepAnswersBack(signOutRequest);
  await signOut();
  expect(pageShows()).toBe('in, dimmed, busy');

  await leavePage();
  const asked = askedFromNow();
  await openPage();

  expect(pageShows()).toBe('in, dimmed, busy');
  expect(asked()).toEqual([]);

  await answer();
  await rests();

  expect(pageShows()).toBe('out');
  expect(asked()).toEqual([]);
});

// What it asks as it opens

test('[ACCOUNTS-46.1] asks once as it opens, and shows what the phone knows until the answer is there', async () => {
  await signedIn();
  const asked = askedFromNow();
  const answer = keepAnswersBack(question);

  await openPage();

  expect(pageShows()).toBe('in, dimmed, busy');
  await secondsPass(5);
  expect(pageShows()).toBe('in, dimmed, busy');

  await answer();
  await rests();

  expect(pageShows()).toBe('in');
  expect(asked()).toEqual(['GET']);
});

test.each([
  ['no account', null],
  ['Apple a second later', { signedInAtMs: T + 1000 }],
  ['Google at the same time', { provider: 'google' as const }],
])(
  '[ACCOUNTS-46.1] is signed out, without an alert, once the API names %s',
  async (_, account) => {
    const { deviceId } = await signedIn();
    expect(accountRow()).toBe('Account, Apple');
    accountIs(deviceId, account);

    await openPage();

    expect(pageShows()).toBe('out');
    expect(alertsShown()).toEqual([]);
    expectOnlyTheSeed(deviceId);
    await leavePage();
    expect(accountRow()).toBe('Account, Not Signed In');
  },
);

test.each([
  ['there is no connection', () => goOffline()],
  ['the answer is 500', () => apiAnswersNext(question, 500, '')],
  ['the answer cannot be read', () => apiAnswersNext(question, 200, '{}')],
  [
    'the request is refused',
    () => apiAnswersNext(question, 401, '{"error":"signature"}'),
  ],
  ['no answer comes', () => void keepAnswersBack(question)],
])(
  '[ACCOUNTS-46.1] stays signed in, without an alert, when %s',
  async (_, goesWrong) => {
    await signedIn();
    goesWrong();

    await openPage();
    await secondsPass(65);
    await rests();

    expect(pageShows()).toBe('in');
    expect(alertsShown()).toEqual([]);
    await leavePage();
    expect(accountRow()).toBe('Account, Apple');
  },
);

test.each([
  ['has no device identity', () => taylorsPhone({ registered: false })],
  [
    'has lost its authorization',
    async () => {
      const phone = await taylorsPhone();
      emptySecureStore();
      return phone;
    },
  ],
  [
    'has not reached the API yet to register',
    async () => {
      const phone = await taylorsPhone({ registered: false });
      goOffline();
      await expect(register(phone)).rejects.toThrow();
      goOnline();
      return phone;
    },
  ],
  ['is registered and never signed in', () => taylorsPhone()],
  [
    'was built without the address of the API',
    async () => {
      const phone = await taylorsPhone();
      delete process.env.EXPO_PUBLIC_API_URL;
      return phone;
    },
  ],
])('[ACCOUNTS-46.1] asks nothing on a phone that %s', async (_, phoneThat) => {
  const phone = await phoneThat();
  const deviceId = await deviceOn(phone);
  await startOn(phone);
  const calls = fetchCalls();

  await openPage();

  expect(pageShows()).toBe('out');
  expect(fetchCalls()).toBe(calls);
  expect(await deviceOn(phone)).toBe(deviceId);
});

// Left meanwhile

test("[ACCOUNTS-47.1] an Apple's sheet that never answers holds nothing up once the page was left, and what it hands over late is dropped", async () => {
  await started();
  await openPage();
  nextSheetWaits();
  nextSheetWaits();
  expect(pageShows()).toBe('out');
  await tapApple();
  expect(sheets()).toHaveLength(1);
  await leavePage();
  await openPage();
  expect(pageShows()).toBe('out');

  jest.setSystemTime(T + 60_000);
  await tapApple();
  expect(sheets()).toHaveLength(2);
  sheets()[0].signIn();
  await rests();

  expect(signIns()).toEqual([]);
  expect(pageShows()).toBe('out, dimmed, busy');

  sheets()[1].signIn();
  await rests();

  expect(signIns().map(({ startedAtMs }) => startedAtMs)).toEqual([
    1794983580000,
  ]);
  expect(pageShows()).toBe('in');
});

test.each([
  ['goes back', () => leavePage(), () => openPage()],
  [
    'selects the Expenses tab',
    async () => {
      await tapTab('Expenses');
      await rests();
      expect(selectedTab()).toBe('Expenses');
    },
    async () => {
      await tapTab('Settings');
      await rests();
    },
  ],
])(
  "[ACCOUNTS-47.1] shows no Apple's sheet when the user %s before the API has answered the question",
  async (_, leave, comeBack) => {
    await started();
    await openPage();
    expect(pageShows()).toBe('out');
    const asked = askedFromNow();
    const answer = keepAnswersBack(question);
    await tapApple();
    expect(asked()).toEqual(['GET']);

    await leave();
    await answer();
    await rests();

    expect(sheets()).toEqual([]);
    expect(alertsShown()).toEqual([]);
    await comeBack();
    expect(pageShows()).toBe('out');
    expect(sheets()).toEqual([]);
  },
);

test.each([
  ['Account, Apple', 'it answers 200', () => undefined, true],
  [
    'Account, Not Signed In',
    'the account is in use',
    () =>
      accountIs(CASEYS_PHONE, {
        subject: TAYLORS_APPLE,
        signedInAtMs: T - DAY,
      }),
    true,
  ],
  ['Account, Not Signed In', 'no answer comes', () => undefined, false],
])(
  '[ACCOUNTS-47.1] left while the sign-in is on its way, Settings has "%s" once %s, and no alert shows',
  async (row, _, before, answers) => {
    before();
    await started();
    await openPage();
    expect(pageShows()).toBe('out');
    const answer = keepAnswersBack(signInRequest);
    await tapApple();
    expect(signIns()).toHaveLength(1);
    await leavePage();
    expect(accountRow()).toBe('Account, Not Signed In');

    if (answers) await answer();
    else await secondsPass(65);
    await rests();

    expect(accountRow()).toBe(row);
    expect(alertsShown()).toEqual([]);
  },
);

test.each([
  ['Account, Not Signed In', 200],
  ['Account, Apple', 500],
])(
  '[ACCOUNTS-47.1] left while the sign-out is on its way, Settings has "%s" once the API answers %i, and no alert shows',
  async (row, status) => {
    await signedIn();
    await openPage();
    if (status !== 200) apiAnswersNext(signOutRequest, status, '');
    const answer = keepAnswersBack(signOutRequest);
    await signOut();
    const asking = alertsShown();
    await leavePage();

    await answer();
    await rests();

    expect(accountRow()).toBe(row);
    expect(alertsShown()).toEqual(asking);
  },
);

// The data replaced meanwhile

test("[ACCOUNTS-48.1] a sign-in under way changes nothing for the device ID of another phone's file", async () => {
  const casey = await caseysFile();
  const it = await started();
  await openPage();
  expect(pageShows()).toBe('out');
  const answer = keepAnswersBack(signInRequest);
  await tapApple();
  expect(signIns()).toHaveLength(1);
  await leavePage();
  await importFile(casey.file);
  expect(await deviceIdOf(it.phone)).toBe(casey.deviceId);

  await answer();
  await rests();
  const asked = askedFromNow();
  await tapTab('Settings');
  await rests();

  expect(accountRow()).toBe('Account, Not Signed In');
  await openPage();
  expect(pageShows()).toBe('out');
  expect(asked()).toEqual([]);
  expect(
    secureStoreEntries().filter(({ key }) => key.includes(casey.deviceId)),
  ).toEqual([]);
});

test("[ACCOUNTS-48.1] a sign-in that waits for its question goes no further once another phone's file was imported", async () => {
  const casey = await caseysFile();
  await started();
  await openPage();
  expect(pageShows()).toBe('out');
  const answer = keepAnswersBack(question);
  await tapApple();
  await leavePage();
  await importFile(casey.file);
  const asked = askedFromNow();

  await answer();
  await rests();
  await tapTab('Settings');
  await openPage();

  expect(sheets()).toEqual([]);
  expect(asked()).toEqual([]);
  expect(pageShows()).toBe('out');
});

test("[ACCOUNTS-48.1] an answer to the page's question says nothing of the device ID of another phone's file", async () => {
  const casey = await caseysFile();
  const it = await signedIn();
  const answer = keepAnswersBack(question);
  await openPage();
  expect(pageShows()).toBe('in, dimmed, busy');
  await leavePage();
  await importFile(casey.file);
  expect(await deviceIdOf(it.phone)).toBe(casey.deviceId);

  await answer();
  await rests();
  const asked = askedFromNow();
  await tapTab('Settings');
  await rests();

  expect(accountRow()).toBe('Account, Not Signed In');
  await openPage();
  expect(pageShows()).toBe('out');
  expect(asked()).toEqual([]);
  expect(
    secureStoreEntries().filter(({ key }) => key.includes(casey.deviceId)),
  ).toEqual([]);
});

/**
 * Taylor's phone, signed in, which has had two device IDs and has noted a sign-in for each,
 * and an export file of the other one.
 */
async function signedInTwice() {
  let noted: ReturnType<typeof secureStoreEntries> = [];
  const other = await caseysFile(async () => {
    onNextSheet((sheet) => sheet.signIn({ sub: CASEYS_APPLE }));
    await signIn();
    await leavePage();
    noted = secureStoreEntries();
  });
  const it = await signedIn();
  for (const { key, value } of noted) addSecureStoreEntry(key, value);
  return { it, other };
}

test("[ACCOUNTS-48.1] a sign-out that waits for the page's question does not sign out the device ID of a file imported meanwhile", async () => {
  const { it, other } = await signedInTwice();
  const answer = keepAnswersBack(question);
  const letRead = holdSecureStoreReads();
  await openPage();
  await askToSignOut();
  letRead();
  await rests();
  expect(pageShows()).toBe('in, dimmed, busy');
  await pressAlertButton(SIGN_OUT);
  await leavePage();
  await importFile(other.file);
  expect(await deviceIdOf(it.phone)).toBe(other.deviceId);
  const asked = askedFromNow();

  await answer();
  await rests();
  await tapTab('Settings');
  await rests();

  expect(asked()).toEqual([]);
  expect(accountRow()).toBe('Account, Apple');
});

test.each([
  ['confirmed while the file is written', true],
  ['asked for while the file is written, and confirmed after that,', false],
])(
  "[ACCOUNTS-48.1] a sign-out %s does not sign out the device ID of another phone's file",
  async (_when, confirmedFirst) => {
    const { it, other } = await signedInTwice();
    const alerts = alertsShown().length;
    await chooseFile(other.file);
    expect((await nextAlert(alerts + 1))[0]).toBe(REPLACE);
    // The import reads the secure store before it is done, and stands still there. Done, it leaves
    // the app on the Expenses tab (BACKUP-14.1).
    const letRead = holdSecureStoreReads();
    await pressAlertButton('Replace');
    const asked = askedFromNow();
    await openPage();
    await askToSignOut();
    if (confirmedFirst) await pressAlertButton(SIGN_OUT);
    expect(selectedTab()).toBe('Settings');

    letRead();
    await rests();
    expect(await deviceIdOf(it.phone)).toBe(other.deviceId);
    if (!confirmedFirst) await pressAlertButton(SIGN_OUT);
    await rests();
    await tapTab('Settings');
    await rests();

    expect(asked()).not.toContain('DELETE');
    expect(accountRow()).toBe('Account, Apple');
  },
);
