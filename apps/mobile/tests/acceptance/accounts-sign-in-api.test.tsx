import { Buffer } from 'node:buffer';
import { generateKeyPairSync, sign } from 'node:crypto';
import { request as httpRequest } from 'node:http';
import { waitFor } from '@testing-library/react-native';
import { runMigrations } from '../../../api/src/database/migrate';
import { migrations } from '../../../api/src/migrations';
import type { NodeServer } from '../../../api/src/node';
import {
  createTestDatabase,
  type TestDatabase,
} from '../../../api/tests/support/database';
import {
  DAY,
  IN_USE,
  NO_SIGN_IN,
  OFFLINE,
  T,
  TAYLORS_APPLE,
  WENT_WRONG,
  deviceIdOf,
  endAccountsWorld,
  leavePage,
  openPage,
  pageShows,
  signOut,
  startAccountsWorld,
  takeSecureStore,
  tapApple,
  taylorsPhone,
} from './accounts-app';
import { resetApple, sheets } from './accounts-apple-app';
import { alertsShown, close, startOn, type Phone } from './backup-app';

// Runs in Node against the real API (ADR-0027): the whole app with its real code, on a
// phone that has never needed the API, signs in at the API's Node entry with a PostgreSQL
// database of its own. Only Apple is a stand-in, on both sides: its sheet
// (accounts-apple-app) signs its tokens with a key pair, and the API gets that key where
// Apple lists its own. What the API stands for in the other accounts tests is so held to
// what the real one does.
//
// The API's time is `api.timeMs`, which is Apple's too. Once the app runs, only `Date` is
// faked: its requests are real ones.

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

/** Everything Jest can fake but `Date`. */
const NOT_FAKED = [
  'hrtime',
  'nextTick',
  'performance',
  'queueMicrotask',
  'requestAnimationFrame',
  'cancelAnimationFrame',
  'requestIdleCallback',
  'cancelIdleCallback',
  'setImmediate',
  'clearImmediate',
  'setInterval',
  'clearInterval',
  'setTimeout',
  'clearTimeout',
] as const;

const APPLES_KEYS = 'https://appleid.apple.com/auth/keys';
const KEY_ID = 'Sf2lFqwkpX';
const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });

interface Arrived {
  method: string;
  path: string;
}

const api = {
  timeMs: T,
  server: undefined as NodeServer | undefined,
  database: undefined as TestDatabase | undefined,
  /** What reached the API, in order. */
  arrived: [] as Arrived[],
  /** The API handles the next request of this method to /account, and its answer is lost. */
  loses: undefined as string | undefined,
};

const noNetwork = () => new TypeError('Network request failed');

/** Hands a request to the API over HTTP, and gives its answer. */
function reach(sent: Request, body: Buffer): Promise<Response> {
  const { hostname, port, pathname, search } = new URL(sent.url);
  return new Promise((resolve, reject) => {
    const outgoing = httpRequest(
      {
        hostname,
        port,
        method: sent.method,
        path: pathname + search,
        headers: {
          ...Object.fromEntries(sent.headers.entries()),
          ...(body.length > 0 && { 'content-length': String(body.length) }),
        },
        agent: false,
      },
      (response) => {
        const chunks: Buffer[] = [];
        response.on('data', (chunk: Buffer) => chunks.push(chunk));
        response.on('error', reject);
        response.on('end', () =>
          resolve(
            new Response(new Uint8Array(Buffer.concat(chunks)), {
              status: response.statusCode,
            }),
          ),
        );
      },
    );
    outgoing.on('error', () => reject(noNetwork()));
    outgoing.end(body.length > 0 ? body : undefined);
  });
}

/** The phone's way to the API, and the API's way to Apple's keys. */
async function network(input: RequestInfo | URL, init?: RequestInit) {
  const sent = new Request(input, init);
  if (sent.url === APPLES_KEYS) {
    const { n, e } = privateKey.export({ format: 'jwk' });
    return Response.json({
      keys: [{ kty: 'RSA', kid: KEY_ID, use: 'sig', alg: 'RS256', n, e }],
    });
  }
  const { origin, pathname: path } = new URL(sent.url);
  if (origin !== api.server?.url) throw noNetwork();
  const { method } = sent;
  api.arrived.push({ method, path });
  const answer = await reach(sent, Buffer.from(await sent.arrayBuffer()));
  if (path === '/account' && api.loses === method) {
    api.loses = undefined;
    throw noNetwork();
  }
  return answer;
}

/** The accounts the API has, from its database. */
const accounts = async () =>
  (
    await api.database!.sql<Record<string, unknown>[]>`
      SELECT provider, subject, device_id, signed_in_at_ms FROM accounts`
  ).map((row) => ({
    provider: row.provider,
    subject: row.subject,
    deviceId: row.device_id,
    signedInAtMs: Number(row.signed_in_at_ms),
  }));

const onlyDateIsFaked = (now: number) =>
  jest.useFakeTimers({ now, doNotFake: [...NOT_FAKED] });

beforeEach(async () => {
  startAccountsWorld();
  onlyDateIsFaked(T);
  api.timeMs = T;
  api.arrived = [];
  api.loses = undefined;
  api.database = await createTestDatabase();
  await runMigrations(api.database.sql, migrations);
  // A copy of the API's code for each test: it keeps Apple's keys in its memory (ACCOUNTS-23.1).
  let node!: typeof import('../../../api/src/node');
  jest.isolateModules(() => {
    node = jest.requireActual<typeof node>('../../../api/src/node');
  });
  api.server = await node.startServer({
    databaseUrl: api.database.url,
    now: () => api.timeMs,
    // Without a key the API registers no device (SHARING-44.1).
    ipHashKey: 'a key for the accounts tests',
    databaseUsage: {
      environment: 'test',
      planBytes: 1_000_000_000_000_000,
      tellAtPercent: 70,
      refuseAtPercent: 90,
    },
  });
  process.env.EXPO_PUBLIC_API_URL = api.server.url;
  globalThis.fetch = network as typeof fetch;
  resetApple({
    clock: () => api.timeMs,
    sign: (content) => ({
      kid: KEY_ID,
      signature: sign('sha256', Buffer.from(content, 'latin1'), privateKey),
    }),
  });
});

afterEach(async () => {
  onlyDateIsFaked(T);
  await api.server?.close();
  await api.database?.drop();
  await endAccountsWorld();
  jest.useRealTimers();
});

/** Opens the account page on the phone, whose clock is at `clock`. */
async function launch(phone: Phone, clock = T) {
  const app = await startOn(phone, { now: new Date(clock).toISOString() });
  onlyDateIsFaked(clock);
  await openPage();
  return app;
}

const pageBecomes = (what: string) =>
  waitFor(() => expect(pageShows()).toBe(what), { timeout: 5000 });
const alertsAre = (messages: string[]) =>
  waitFor(
    () =>
      expect(alertsShown()).toEqual(
        messages.map((message) => [NO_SIGN_IN, message]),
      ),
    { timeout: 5000 },
  );
const methods = () => api.arrived.map(({ method }) => method);

test('[ACCOUNTS-37.1] [ACCOUNTS-44.1] [ACCOUNTS-46.1] signs in at the real API, is still signed in when the page opens again, and signs out', async () => {
  const phone = await taylorsPhone({ registered: false });
  await launch(phone);
  expect(pageShows()).toBe('out');

  await tapApple();
  await pageBecomes('in');

  expect(api.arrived).toEqual([
    { method: 'POST', path: '/devices' },
    { method: 'GET', path: '/account' },
    { method: 'PUT', path: '/account' },
  ]);
  const deviceId = await deviceIdOf(phone);
  expect(await accounts()).toEqual([
    {
      provider: 'apple',
      subject: TAYLORS_APPLE,
      deviceId,
      signedInAtMs: 1794983520000,
    },
  ]);

  await leavePage();
  await openPage();
  await waitFor(() => expect(methods().slice(3)).toEqual(['GET']));
  await pageBecomes('in');

  await signOut();
  await pageBecomes('out');

  expect(methods().slice(4)).toEqual(['DELETE']);
  expect(await accounts()).toEqual([]);
});

test.each([
  ['ahead', 25 * 3_600_000],
  ['behind', -25 * 3_600_000],
])(
  '[ACCOUNTS-37.1] the real API takes the sign-in of a phone whose clock is 25 hours %s',
  async (_, off) => {
    await launch(await taylorsPhone({ registered: false }), T + off);

    await tapApple();
    await pageBecomes('in');

    expect((await accounts()).map((one) => one.signedInAtMs)).toEqual([T]);
  },
);

test('[ACCOUNTS-37.1] a sign-in that the real API took, with its answer lost, ends with the next tap', async () => {
  await launch(await taylorsPhone({ registered: false }));
  api.loses = 'PUT';

  await tapApple();
  await alertsAre([OFFLINE]);
  expect(pageShows()).toBe('out');
  expect(await accounts()).toHaveLength(1);
  await tapApple();
  await pageBecomes('in');

  expect(methods()).toEqual(['POST', 'GET', 'PUT', 'GET']);
  expect(sheets()).toHaveLength(1);
});

test('[ACCOUNTS-42.1] the real API keeps the account with the phone that has it, and the other one says so', async () => {
  const taylors = await taylorsPhone({ registered: false });
  const app = await launch(taylors);
  await tapApple();
  await pageBecomes('in');
  await close(app);
  takeSecureStore();

  await launch(await taylorsPhone({ registered: false }));
  await tapApple();
  await alertsAre([IN_USE]);

  expect(pageShows()).toBe('out');
  expect((await accounts()).map((one) => one.deviceId)).toEqual([
    await deviceIdOf(taylors),
  ]);
});

test('[ACCOUNTS-43.1] the real API takes the same sign-in when it is sent again, and refuses it a day later', async () => {
  const phone = await taylorsPhone({ registered: false });
  await launch(phone);
  // Apple's keys cannot be had: the API puts the sign-in off (ACCOUNTS-22.1).
  const there = globalThis.fetch;
  const withoutApple = async (...request: Parameters<typeof fetch>) => {
    if (new Request(...request).url === APPLES_KEYS) throw noNetwork();
    return there(...request);
  };
  globalThis.fetch = withoutApple as typeof fetch;
  await tapApple();
  await alertsAre([WENT_WRONG]);
  expect(await accounts()).toEqual([]);

  api.timeMs = T + DAY;
  jest.setSystemTime(T + DAY);
  await tapApple();
  await alertsAre([WENT_WRONG, WENT_WRONG]);
  expect(sheets()).toHaveLength(1);

  await tapApple();
  await alertsAre([WENT_WRONG, WENT_WRONG, WENT_WRONG]);
  expect(sheets()).toHaveLength(2);

  globalThis.fetch = there;
  api.timeMs += 60_000;
  jest.setSystemTime(T + DAY + 60_000);
  await tapApple();
  await pageBecomes('in');

  expect(sheets()).toHaveLength(2);
  expect((await accounts()).map((one) => one.signedInAtMs)).toEqual([T + DAY]);
});
