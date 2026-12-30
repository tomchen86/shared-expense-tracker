import { Buffer } from 'node:buffer';
import { ACCOUNT_REFUSAL_STATUS } from '@shared-expense/domain/api';
import {
  CASEYS_PHONE,
  DAY,
  IN_USE,
  NO_SIGN_IN,
  OFFLINE,
  T,
  TAYLORS_APPLE,
  WENT_WRONG,
  accountIs,
  accountRow,
  askedFromNow,
  boxKeyOf,
  deviceIdOf,
  endAccountsWorld,
  expectOnlyTheSeed,
  isDevices,
  keepAnswersBack,
  leavePage,
  linkedTo,
  neverArrive,
  nextSignInIsRefused,
  nonceOf,
  openPage,
  pageShows,
  question,
  relaunch,
  rests,
  secondsPass,
  signInRequest,
  signIns,
  signOut,
  signedIn,
  startAccountsWorld,
  started,
  storeEntries,
  tapApple,
  taylorsPhone,
} from './accounts-app';
import {
  nextSheetWaits,
  onNextSheet,
  sheets,
  type Claims,
} from './accounts-apple-app';
import {
  alertsShown,
  close,
  lastAlertButtons,
  pressAlertButton,
  startOn,
} from './backup-app';
import { setAppLanguage } from './ledger-expense-app';
import {
  apiAnswersNext,
  apiIsAhead,
  apiLosesNextAnswer,
  emptySecureStore,
  failSecureStoreReads,
  failSecureStoreWrites,
  goOffline,
  goOnline,
  holdSecureStoreWrites,
  received,
  registeredKeyOf,
  secureStore,
  secureStoreWorks,
} from './sharing-app';
import { deviceOn } from './sharing-transfer-app';

// Runs on iOS. A sign-in from the tap on Apple's button on (ACCOUNTS-37.1, 39.1, 40.1, 42.1
// and 43.1): what the API receives and when, what the phone notes, and what the user sees
// when it fails (accounts-app).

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

const SECONDS = T / 1000;
const HOUR = 3_600_000;
/** The one alert of a sign-in that failed for this. */
const failed = (message: string) => [[NO_SIGN_IN, message]];

/** Taylor's phone, registered, on the account page, signed out. */
async function onThePage() {
  const it = await started();
  await openPage();
  expect(pageShows()).toBe('out');
  return it;
}

// The order

test('[ACCOUNTS-37.1] a phone that never needed the API registers, asks, turns to Apple and then sends the sign-in', async () => {
  const phone = await taylorsPhone({ registered: false });
  await startOn(phone);
  await openPage();
  expect(received()).toEqual([]);
  expect(pageShows()).toBe('out');
  let before = -1;
  onNextSheet((sheet) => {
    before = received().length;
    sheet.signIn();
  });

  await tapApple();

  const deviceId = await deviceIdOf(phone);
  expect(
    received().map((each) => [each.method, each.path, each.deviceId]),
  ).toEqual([
    ['POST', '/devices', deviceId],
    ['GET', '/account', deviceId],
    ['PUT', '/account', deviceId],
  ]);
  expect(before).toBe(2);
  const boxKey = boxKeyOf(deviceId);
  expect(sheets().map(({ nonce }) => nonce)).toEqual([
    nonceOf(deviceId, registeredKeyOf(deviceId)!, boxKey, 1794983520000),
  ]);
  expect(signIns()).toEqual([
    {
      provider: 'apple',
      token: sheets()[0].token,
      boxKey,
      startedAtMs: 1794983520000,
      deviceId,
    },
  ]);
  expect(pageShows()).toBe('in');
});

test.each([
  ['ahead', 'registered when it was right', 25 * HOUR, true],
  ['behind', 'registered when it was right', -25 * HOUR, true],
  ['ahead', 'has no device identity', 25 * HOUR, false],
  ['behind', 'has no device identity', -25 * HOUR, false],
])(
  '[ACCOUNTS-37.1] a phone whose clock is 25 hours %s, and that %s, signs in with the right start',
  async (_, __, off, registered) => {
    const phone = await taylorsPhone({ registered });
    apiIsAhead(-off);
    await startOn(phone, { now: new Date(T + off).toISOString() });
    await openPage();
    expect(pageShows()).toBe('out');

    await tapApple();

    expect(signIns().map(({ startedAtMs }) => startedAtMs)).toEqual([
      1794983520000,
    ]);
    expect(pageShows()).toBe('in');
  },
);

test('[ACCOUNTS-37.1] [ACCOUNTS-42.1] a sign-in whose answer was lost ends with the next tap, without a second one', async () => {
  await onThePage();
  const asked = askedFromNow();
  apiLosesNextAnswer(signInRequest);
  await tapApple();
  expect(alertsShown()).toEqual(failed(OFFLINE));
  expect(pageShows()).toBe('out');
  await pressAlertButton('OK');

  await tapApple();

  expect(asked()).toEqual(['GET', 'PUT', 'GET']);
  expect(sheets()).toHaveLength(1);
  expect(pageShows()).toBe('in');
});

// The token

test.each([
  [-86_400, 'in'],
  [86_400, 'in'],
  [-86_401, 'out'],
  [86_401, 'out'],
])(
  '[ACCOUNTS-39.1] a token issued %i seconds from the start leaves the page signed %s',
  async (seconds, shows) => {
    await onThePage();
    const iat = SECONDS + seconds;
    onNextSheet((sheet) =>
      sheet.signIn({
        claims: { iat, auth_time: iat, exp: SECONDS + 200_000 },
      }),
    );

    await tapApple();

    expect(sheets()).toHaveLength(1);
    expect(signIns()).toHaveLength(shows === 'in' ? 1 : 0);
    expect(alertsShown()).toEqual(shows === 'in' ? [] : failed(WENT_WRONG));
    expect(pageShows()).toBe(shows);
  },
);

/** Changes the middle part of a token. */
const middle = (change: (part: string) => string) => (token: string) => {
  const [header, claims, signature] = token.split('.');
  return [header, change(claims), signature].join('.');
};

type Wrong = Claims | ((right: string) => string);

test.each<[string, (startsLater: string) => Wrong]>([
  ['no nonce', () => ({ nonce: undefined })],
  [
    'the nonce of a start a millisecond later',
    (startsLater) => ({ nonce: startsLater }),
  ],
  ['no sub', () => ({ sub: undefined })],
  ['an empty sub', () => ({ sub: '' })],
  ['a number for a sub', () => ({ sub: 1 })],
  ['a space in its sub', () => ({ sub: '001234.0a1b 2c3d.0632' })],
  ['a sub of 256 characters', () => ({ sub: '0'.repeat(256) })],
  ['no iat', () => ({ iat: undefined })],
  ['a text for an iat', () => ({ iat: '1794983520' })],
  ['half a second in its iat', () => ({ iat: 1794983520.5 })],
  [
    'a middle part that is not base64url',
    () => middle((part) => `${part.slice(0, 8)}\n${part.slice(8)}`),
  ],
  [
    'a middle part that is not JSON',
    () =>
      middle((part) =>
        Buffer.from(
          Buffer.from(part, 'base64url').toString().slice(0, -1),
        ).toString('base64url'),
      ),
  ],
  ['no middle part', () => (right) => right.split('.')[0]],
])(
  '[ACCOUNTS-39.1] a token with %s is neither noted nor sent',
  async (_, wrong) => {
    const { deviceId } = await onThePage();
    const how = wrong(
      nonceOf(deviceId, registeredKeyOf(deviceId)!, boxKeyOf(deviceId), T + 1),
    );
    onNextSheet((sheet) =>
      sheet.signIn(
        typeof how === 'function' ? { token: how } : { claims: how },
      ),
    );

    await tapApple();

    expect(sheets()).toHaveLength(1);
    expect(signIns()).toEqual([]);
    expect(alertsShown()).toEqual(failed(WENT_WRONG));
    expect(pageShows()).toBe('out');
    expectOnlyTheSeed(deviceId);
  },
);

test('[ACCOUNTS-39.1] a sub of 255 characters is as good as a shorter one', async () => {
  await onThePage();
  onNextSheet((sheet) => sheet.signIn({ sub: '0'.repeat(255) }));

  await tapApple();

  expect(signIns()).toHaveLength(1);
  expect(pageShows()).toBe('in');
});

// The note

test('[ACCOUNTS-40.1] is noted in the secure store, readable after the first unlock on this phone only, before it is sent', async () => {
  const { deviceId } = await onThePage();
  let saved = () => {};
  onNextSheet((sheet) => {
    saved = holdSecureStoreWrites();
    sheet.signIn();
  });

  await tapApple();
  await secondsPass(5);

  expect(sheets()).toHaveLength(1);
  expect(signIns()).toEqual([]);

  saved();
  await rests();

  expect(signIns()).toHaveLength(1);
  const { seed, others } = storeEntries(deviceId);
  expect(seed).toHaveLength(1);
  expect(others).toHaveLength(1);
  expect(others[0].key).toContain(deviceId);
  expect(others[0].options.keychainAccessible).toBe(
    secureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
  );
  expect(others[0].options.requireAuthentication ?? false).toBe(false);
});

test('[ACCOUNTS-40.1] an app that ended before the sign-in arrived finds out when the page opens', async () => {
  const it = await onThePage();
  neverArrive(signInRequest);
  await tapApple();
  expect(sheets()).toHaveLength(1);
  expect(storeEntries(it.deviceId).others).toHaveLength(1);

  await relaunch(it);

  expect(accountRow()).toBe('Account, Not Signed In');
  const asked = askedFromNow();
  await openPage();
  expect(asked()).toEqual(['GET']);
  expect(pageShows()).toBe('out');
  expectOnlyTheSeed(it.deviceId);
});

test('[ACCOUNTS-40.1] an app that ended before the answer arrived finds out when the page opens, and remembers it', async () => {
  const it = await onThePage();
  void keepAnswersBack(signInRequest);
  await tapApple();
  expect(linkedTo(it.deviceId)).toBeDefined();

  await relaunch(it);

  expect(accountRow()).toBe('Account, Not Signed In');
  await openPage();
  expect(pageShows()).toBe('in');
  expect(sheets()).toHaveLength(1);
  await leavePage();
  expect(accountRow()).toBe('Account, Apple');

  goOffline();
  await relaunch(it);

  expect(accountRow()).toBe('Account, Apple');
});

test("[ACCOUNTS-40.1] a user who took 7 seconds over Apple's sheet is still signed in when the page opens again", async () => {
  await onThePage();
  nextSheetWaits();
  await tapApple();
  jest.setSystemTime(T + 7_400);
  sheets()[0].signIn();
  await rests();
  expect(pageShows()).toBe('in');
  await leavePage();

  await openPage();

  expect(pageShows()).toBe('in');
});

test('[ACCOUNTS-40.1] a sign-in that cannot be noted is not sent, and the next tap begins anew', async () => {
  await onThePage();
  onNextSheet((sheet) => {
    failSecureStoreWrites();
    sheet.signIn();
  });

  await tapApple();

  expect(sheets()).toHaveLength(1);
  expect(signIns()).toEqual([]);
  expect(alertsShown()).toEqual(failed(WENT_WRONG));
  expect(pageShows()).toBe('out');

  secureStoreWorks();
  await tapApple();

  expect(sheets()).toHaveLength(2);
  expect(pageShows()).toBe('in');
});

test.each(['request', 'token', 'in-use', 'unavailable'] as const)(
  '[ACCOUNTS-40.1] the refusal %s deletes the note',
  async (reason) => {
    const { deviceId } = await onThePage();
    nextSignInIsRefused(reason);

    await tapApple();

    expect(signIns()).toHaveLength(1);
    expectOnlyTheSeed(deviceId);
    await leavePage();
    expect(accountRow()).toBe('Account, Not Signed In');
  },
);

test('[ACCOUNTS-40.1] another iPhone with the local data of one that is signed in is not', async () => {
  const it = await signedIn();
  expect(accountRow()).toBe('Account, Apple');
  await close(it.app);
  emptySecureStore();

  await startOn(it.phone);
  await rests();

  expect(accountRow()).toBe('Account, Not Signed In');
  await openPage();
  expect(pageShows()).toBe('out');
});

// What fails

test("[ACCOUNTS-42.1] closing Apple's sheet shows no alert and sends nothing", async () => {
  await onThePage();
  onNextSheet((sheet) => sheet.close());

  await tapApple();

  expect(sheets()).toHaveLength(1);
  expect(alertsShown()).toEqual([]);
  expect(signIns()).toEqual([]);
  expect(pageShows()).toBe('out');
});

test.each([
  ['on a registered phone', true],
  ['on a phone that is not registered', false],
])(
  "[ACCOUNTS-42.1] without a connection %s, says so and shows no Apple's sheet",
  async (_, registered) => {
    await startOn(await taylorsPhone({ registered }));
    await openPage();
    expect(pageShows()).toBe('out');
    goOffline();

    await tapApple();

    expect(alertsShown()).toEqual(failed(OFFLINE));
    expect(lastAlertButtons().map(([text]) => text)).toEqual(['OK']);
    expect(sheets()).toEqual([]);
    expect(pageShows()).toBe('out');
  },
);

test("[ACCOUNTS-42.1] says so when the connection is lost while Apple's sheet shows", async () => {
  await onThePage();
  nextSheetWaits();
  await tapApple();
  expect(sheets()).toHaveLength(1);
  goOffline();

  sheets()[0].signIn();
  await rests();

  expect(alertsShown()).toEqual(failed(OFFLINE));
  expect(pageShows()).toBe('out');
});

test('[ACCOUNTS-42.1] a build without the address of the API is as one without a connection, and makes no device identity', async () => {
  const phone = await taylorsPhone({ registered: false });
  delete process.env.EXPO_PUBLIC_API_URL;
  await startOn(phone);
  await openPage();
  expect(pageShows()).toBe('out');

  await tapApple();

  expect(alertsShown()).toEqual(failed(OFFLINE));
  expect(sheets()).toEqual([]);
  expect(await deviceOn(phone)).toBeUndefined();
});

test.each([
  ['the registration', false, isDevices, 0],
  ['the question', true, question, 0],
  ['the sign-in', true, signInRequest, 1],
])(
  '[ACCOUNTS-42.1] gives %s up after 60 seconds without an answer',
  async (_, registered, which, shown) => {
    await startOn(await taylorsPhone({ registered }));
    await openPage();
    expect(pageShows()).toBe('out');
    void keepAnswersBack(which);

    await tapApple();
    await secondsPass(55);

    expect(alertsShown()).toEqual([]);
    expect(pageShows()).toBe('out, dimmed, busy');

    await secondsPass(10);
    await rests();

    expect(alertsShown()).toEqual(failed(OFFLINE));
    expect(sheets()).toHaveLength(shown);
    expect(pageShows()).toBe('out');
  },
);

test.each([
  ['English', 'en', [NO_SIGN_IN, IN_USE], 'OK', 'Account'],
  [
    'Traditional Chinese',
    'zh-Hant',
    ['無法登入', '這個 Apple 帳號正在另一支手機上使用。請先在那支手機登出。'],
    '好',
    '帳號',
  ],
])(
  '[ACCOUNTS-42.1] says in %s that the account is in use on another phone, which keeps it',
  async (_, language, alert, ok, page) => {
    const caseys = { subject: TAYLORS_APPLE, signedInAtMs: T - DAY };
    accountIs(CASEYS_PHONE, caseys);
    setAppLanguage(language);
    await started();
    await openPage();
    expect(pageShows(page)).toBe('out');

    await tapApple(page);

    expect(signIns()).toHaveLength(1);
    expect(alertsShown()).toEqual([alert]);
    expect(lastAlertButtons().map(([text]) => text)).toEqual([ok]);
    expect(linkedTo(CASEYS_PHONE)).toMatchObject(caseys);
    expect(pageShows(page)).toBe('out');
  },
);

test.each([
  ["Apple's sheet fails", () => onNextSheet((sheet) => sheet.fail()), 1],
  ...(['unavailable', 'token', 'request'] as const).map(
    (reason) =>
      [
        `the sign-in is refused with ${reason}`,
        () => nextSignInIsRefused(reason),
        1,
      ] as const,
  ),
  [
    'the sign-in is answered with 500',
    () => apiAnswersNext(signInRequest, 500, ''),
    1,
  ],
  [
    'the question is answered with 500',
    () => apiAnswersNext(question, 500, ''),
    0,
  ],
  [
    'the answer to the question cannot be read',
    () => apiAnswersNext(question, 200, '{}'),
    0,
  ],
  [
    'the secure store can be neither read nor written',
    () => {
      failSecureStoreReads();
      failSecureStoreWrites();
    },
    0,
  ],
] as const)(
  '[ACCOUNTS-42.1] says that something went wrong when %s',
  async (_, goesWrong, shown) => {
    await onThePage();
    goesWrong();

    await tapApple();

    expect(alertsShown()).toEqual(failed(WENT_WRONG));
    expect(sheets()).toHaveLength(shown);
  },
);

test('[ACCOUNTS-42.1] a phone whose secure store cannot be read keeps its device identity', async () => {
  const { phone, deviceId } = await onThePage();
  failSecureStoreReads();

  await tapApple();

  expect(alertsShown()).toEqual(failed(WENT_WRONG));
  expect(sheets()).toEqual([]);
  secureStoreWorks();
  expect(await deviceOn(phone)).toBe(deviceId);
  expectOnlyTheSeed(deviceId);
});

// Once more

test.each([
  [
    'is refused with unavailable',
    ACCOUNT_REFUSAL_STATUS.unavailable,
    '{"error":"unavailable"}',
  ],
  ['is answered with 500', 500, ''],
])(
  "[ACCOUNTS-43.1] a sign-in that %s is sent again as it was by the next tap, without Apple's sheet",
  async (_, status, body) => {
    await onThePage();
    apiAnswersNext(signInRequest, status, body);
    await tapApple();
    expect(alertsShown()).toEqual(failed(WENT_WRONG));
    await pressAlertButton('OK');
    await secondsPass(60);
    const asked = askedFromNow();

    await tapApple();

    expect(asked()).toEqual(['GET', 'PUT']);
    const [first, second] = signIns();
    expect(second).toEqual(first);
    expect(sheets()).toHaveLength(1);
    expect(pageShows()).toBe('in');
  },
);

test('[ACCOUNTS-43.1] a sign-in that was put off is noted again before it is sent again', async () => {
  const { deviceId } = await onThePage();
  nextSignInIsRefused('unavailable');
  await tapApple();
  expect(alertsShown()).toHaveLength(1);
  expectOnlyTheSeed(deviceId);

  neverArrive(signInRequest);
  await tapApple();

  expect(sheets()).toHaveLength(1);
  expect(storeEntries(deviceId).others).toHaveLength(1);
});

test("[ACCOUNTS-43.1] a sign-in outlives a tap without a connection, and is sent by the next one with it, without Apple's sheet", async () => {
  await onThePage();
  onNextSheet((sheet) => {
    goOffline();
    sheet.signIn();
  });
  await tapApple();
  await tapApple();
  expect(alertsShown()).toEqual([...failed(OFFLINE), ...failed(OFFLINE)]);
  goOnline();

  await tapApple();

  expect(alertsShown()).toHaveLength(2);
  expect(sheets()).toHaveLength(1);
  expect(signIns().map(({ token }) => token)).toEqual([sheets()[0].token]);
  expect(pageShows()).toBe('in');
});

test("[ACCOUNTS-43.1] a sign-in of a day ago is refused, and the tap after that shows Apple's sheet again", async () => {
  await onThePage();
  onNextSheet((sheet) => {
    goOffline();
    sheet.signIn();
  });
  await tapApple();
  expect(alertsShown()).toEqual(failed(OFFLINE));
  goOnline();
  jest.setSystemTime(T + 86_400_000);

  await tapApple();

  expect(alertsShown()).toEqual([...failed(OFFLINE), ...failed(WENT_WRONG)]);
  expect(sheets()).toHaveLength(1);
  expect(signIns()).toEqual([
    expect.objectContaining({ token: sheets()[0].token, startedAtMs: T }),
  ]);

  await tapApple();

  expect(sheets()).toHaveLength(2);
  expect(pageShows()).toBe('in');
});

test.each([
  ['was refused with in-use', 'in-use', false],
  ['was put off, and the page left and opened again', 'unavailable', true],
] as const)(
  "[ACCOUNTS-43.1] the tap after a sign-in that %s shows Apple's sheet again",
  async (_, reason, leaves) => {
    await onThePage();
    nextSignInIsRefused(reason);
    await tapApple();
    expect(sheets()).toHaveLength(1);
    if (leaves) {
      await leavePage();
      await openPage();
    }

    await tapApple();

    expect(sheets()).toHaveLength(2);
    expect(pageShows()).toBe('in');
  },
);

test("[ACCOUNTS-43.1] after a sign-out on the same page, the next tap shows Apple's sheet again", async () => {
  await onThePage();
  nextSignInIsRefused('unavailable');
  await tapApple();
  await tapApple();
  expect(sheets()).toHaveLength(1);
  expect(pageShows()).toBe('in');
  await signOut();
  expect(pageShows()).toBe('out');

  await tapApple();

  expect(sheets()).toHaveLength(2);
  expect(pageShows()).toBe('in');
});
