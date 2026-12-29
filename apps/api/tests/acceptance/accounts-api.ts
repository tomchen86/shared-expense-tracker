import {
  X509Certificate,
  createHash,
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  randomBytes,
  sign,
  type KeyObject,
} from 'node:crypto';
import { format } from 'node:util';
import {
  ACCOUNT_PATH,
  ACCOUNT_REFUSAL_STATUS,
  type AccountRefusal,
  type Provider,
} from '@shared-expense/domain/api';
import { startServer, type NodeServer } from '../../src/node';
import { sendTo } from '../support/signed';
import {
  T,
  databaseContents,
  databaseUrl,
  fieldOf,
  newPhone,
  now,
  register,
  serverUrl,
  setTime,
  signedBy,
  sql,
  usageOptions,
  type Answer,
  type Contents,
  type Phone,
  type RequestInput,
} from './sharing-api';
import { useSyncApi } from './sync-api';

// The accounts tests stand in for phones that sign in, and for Apple and Google (ADR-0101).
// They run in the world of the sync tests: a database of their own with the real
// migrations, served through the Node entry file, where a test sets the API's time. The
// tokens, their signatures and the sign-in nonce are put together in this file from the
// words of the accounts spec, with key pairs of the test's own.
//
// The API reaches the providers with `fetch`. A stand-in takes every request that does not
// go to this machine, records it and answers as the test scripts it, so nothing leaves the
// machine. The Node server and the Workers entry file both run in the test's process.
//
// Where the API keeps a provider's keys is its own affair, also for the whole process. So
// each test starts a day after the one before it, when nothing that was kept is still good,
// and its keys have key IDs of their own. Within a file the API's time only goes forward.
// An instance that has never had a key is another matter: `newInstance` starts one.

// The scenarios

/** The app's one ID at Apple. */
export const APPLE_APP = 'com.tomchen.sharedexpensetracker';
/** The app's IDs at Google, for an API that is given them. */
export const GOOGLE_APP = '123456789012-tests.apps.googleusercontent.com';
export const GOOGLE_APP_TOO = '123456789012-more.apps.googleusercontent.com';

export const TAYLORS_APPLE = '001234.0a1b2c3d4e5f60718293a4b5c6d7e8f9.0632';
export const CASEYS_APPLE = '001234.f9e8d7c6b5a4938271605f4e3d2c1b0a.0633';
export const TAYLORS_GOOGLE = '110248495921238986420';
export const CASEYS_GOOGLE = '103547991597142817347';

export const SECOND = 1_000;
export const MINUTE = 60_000;
export const HOUR = 3_600_000;
export const DAY = 86_400_000;

// Phones

export interface AccountPhone extends Phone {
  /** The raw X25519 public key, as 64 lowercase hexadecimal characters. */
  boxKey: string;
}

const rawPublicKey = (key: KeyObject) =>
  Buffer.from(key.export({ format: 'jwk' }).x!, 'base64url').toString('hex');

/** A phone that has registered, with a signing key and a box key of its own. */
export async function accountPhone(deviceId?: string): Promise<AccountPhone> {
  const boxKey = rawPublicKey(generateKeyPairSync('x25519').publicKey);
  const phone = { ...newPhone(deviceId), boxKey };
  await register(phone);
  return phone;
}

/** Taylor's phone of ACCOUNTS-1.1's first scenario, registered. */
export async function phoneOfTheVector(): Promise<AccountPhone> {
  const publicKey =
    '6fd0e31e547724487390b224a27934039e75568c032ed392a162b0537e9217f8';
  const inBase64url = (hex: string) =>
    Buffer.from(hex, 'hex').toString('base64url');
  const phone: AccountPhone = {
    deviceId: '0f8fad5b-d9cb-469f-a165-70867728950e',
    privateKey: createPrivateKey({
      format: 'jwk',
      key: {
        kty: 'OKP',
        crv: 'Ed25519',
        d: inBase64url(
          'bdbb0a00ab23997ad90a4549a3b99cef1eb93f42150a20916a56f85bd31dcf81',
        ),
        x: inBase64url(publicKey),
      },
    }),
    publicKey,
    boxKey: 'bc908a559c76aef30842db38b5e1844f63847c087cf94b793fe477da10d44e75',
  };
  await register(phone);
  return phone;
}

/** The sign-in nonce, as ACCOUNTS-1.1 words it. */
export const nonceOf = (phone: AccountPhone, startedAtMs: number): string =>
  createHash('sha256')
    .update(
      `["shared-expense/sign-in/v1","${phone.deviceId}","${phone.publicKey}","${phone.boxKey}",${startedAtMs}]`,
      'utf8',
    )
    .digest('hex');

// Keys

/** A key pair that signs tokens, under a key ID. */
export interface SigningKey {
  kid: string;
  privateKey: KeyObject;
  /** The public key as its provider lists it. */
  listed: Record<string, unknown>;
}

// An RSA key pair takes long to make, so a file makes each of them once.
const pairs: KeyObject[] = [];

/** The key pair of this number under `kid`, written as `provider` writes its keys. */
export function keyPair(
  number: number,
  kid: string,
  provider: Provider = 'apple',
): SigningKey {
  const privateKey = (pairs[number] ??= generateKeyPairSync('rsa', {
    modulusLength: 2048,
  }).privateKey);
  const { n, e } = privateKey.export({ format: 'jwk' });
  return {
    kid,
    privateKey,
    listed:
      provider === 'apple'
        ? { kty: 'RSA', kid, use: 'sig', alg: 'RS256', n, e }
        : { n, use: 'sig', kid, e, alg: 'RS256', kty: 'RSA' },
  };
}

/** A P-256 key pair under `kid`, as a provider would list one beside its RSA keys. */
export function ellipticKeyPair(kid: string): SigningKey {
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const { x, y } = privateKey.export({ format: 'jwk' });
  return {
    kid,
    privateKey,
    listed: { kty: 'EC', kid, use: 'sig', alg: 'ES256', crv: 'P-256', x, y },
  };
}

/** A value in DER, under its tag. */
function der(tag: number, ...parts: Uint8Array[]): Buffer {
  const content = Buffer.concat(parts);
  const { length } = content;
  const size =
    length < 0x80
      ? [length]
      : length < 0x100
        ? [0x81, length]
        : [0x82, length >> 8, length & 0xff];
  return Buffer.concat([Buffer.of(tag, ...size), content]);
}

/**
 * The certificate that somebody makes for an RSA key of their own, as the text that stands
 * in `x5c`: X.509, signed by that very key, and good for as long as the tests' time goes.
 */
export function certificateOf(key: SigningKey): string {
  const publicKey = createPublicKey(key.privateKey);
  const [SEQUENCE, SET, INTEGER, BITS, TEXT, TIME] = [
    0x30, 0x31, 0x02, 0x03, 0x0c, 0x17,
  ];
  // sha256WithRSAEncryption, and the common name.
  const algorithm = Buffer.from('300d06092a864886f70d01010b0500', 'hex');
  const commonName = Buffer.from('0603550403', 'hex');
  const name = der(
    SEQUENCE,
    der(SET, der(SEQUENCE, commonName, der(TEXT, Buffer.from('Somebody')))),
  );
  const said = der(
    SEQUENCE,
    der(0xa0, der(INTEGER, Buffer.of(2))),
    der(INTEGER, Buffer.of(1)),
    algorithm,
    name,
    der(
      SEQUENCE,
      der(TIME, Buffer.from('200101000000Z')),
      der(TIME, Buffer.from('491231235959Z')),
    ),
    name,
    publicKey.export({ type: 'spki', format: 'der' }),
  );
  const signature = sign('sha256', said, key.privateKey);
  const certificate = der(
    SEQUENCE,
    said,
    algorithm,
    der(BITS, Buffer.of(0), signature),
  );
  expect(new X509Certificate(certificate).verify(publicKey)).toBe(true);
  return certificate.toString('base64');
}

/** A key ID as Apple writes them. */
export const appleKeyId = () =>
  randomBytes(8).toString('base64url').slice(0, 10).replace(/[-_]/g, 'x');
/** A key ID as Google writes them. */
const googleKeyId = () => randomBytes(20).toString('hex');

// The providers

export const KEYS_URL: Record<Provider, string> = {
  apple: 'https://appleid.apple.com/auth/keys',
  google: 'https://www.googleapis.com/oauth2/v3/certs',
};
/** Where somebody else has a key list, with their own key under every listed key ID. */
export const ELSEWHERE_URL = 'https://keys.example.test/list';

/** A request that left the API for somewhere else. */
interface OutsideRequest {
  url: string;
  method: string;
  /** Header names in lower case. */
  headers: Record<string, string>;
  body: string;
  /** When it arrived, by the machine's clock. */
  receivedAt: number;
}

/** What a provider does with a request for its keys. */
export type KeysAnswer =
  | { status?: number; body: unknown }
  | { status?: number; text: string }
  | { redirect: string }
  /** The headers and the first half of the right list, and the rest after this. */
  | { restAfter: Promise<void> }
  /** The headers and the first half of the right list, and then nothing more. */
  | 'half'
  /** Nothing at all. */
  | 'hang'
  | 'unreachable';

/** `undefined` is the right list. */
type Script = () => KeysAnswer | undefined | Promise<KeysAnswer>;

const outside = {
  requests: [] as OutsideRequest[],
  keys: { apple: [] as SigningKey[], google: [] as SigningKey[] },
  scripts: {} as Partial<Record<Provider, Script>>,
  /** Ends the requests that are still without an answer, when the test ends. */
  giveUp: [] as (() => void)[],
};

/** From now on `provider` lists these keys. */
export function lists(provider: Provider, ...keys: SigningKey[]) {
  outside.keys[provider] = keys;
}

/** The key that `provider` signs with: the last one it lists. */
export const signingKey = (provider: Provider = 'apple') =>
  outside.keys[provider].at(-1)!;

/** From now on `provider` answers as `script` says, or with its list for `undefined`. */
export function answersWith(provider: Provider, script: Script | undefined) {
  outside.scripts[provider] = script;
}

/** Every request that left the API since the test began. */
export const outsideRequests = () => outside.requests.slice();

/** How often `provider` was asked for its keys since the test began. */
export const timesAsked = (provider: Provider = 'apple') =>
  outside.requests.filter(({ url }) => url === KEYS_URL[provider]).length;

export const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Waits until Apple was asked `count` times, for ten seconds at most. */
export async function askedTimes(count: number) {
  const until = Date.now() + 10_000;
  while (timesAsked() < count && Date.now() < until) await sleep(10);
  expect(timesAsked()).toBe(count);
}

/** The key of somebody who is no provider, under `kid`. */
export const strangersKey = (kid: string) => keyPair(3, kid);

const listOf = (keys: SigningKey[]) => ({ keys: keys.map((k) => k.listed) });

const HEADERS: Record<Provider, Record<string, string>> = {
  apple: {
    'content-type': 'application/json;charset=UTF-8',
    'cache-control': 'no-store',
  },
  google: {
    'content-type': 'application/json; charset=UTF-8',
    'cache-control': 'public, max-age=19700, must-revalidate, no-transform',
  },
};

/** What the stand-in answers a request to `sent.url`, as `fetch` would give it. */
async function answerOutside(sent: Request): Promise<Response> {
  const aborted = new Promise<never>((_, failed) => {
    const abort = () => failed(new DOMException('Aborted', 'AbortError'));
    if (sent.signal.aborted) abort();
    sent.signal.addEventListener('abort', abort);
    outside.giveUp.push(abort);
  });
  aborted.catch(() => undefined);
  const provider = (['apple', 'google'] as const).find(
    (each) => KEYS_URL[each] === sent.url,
  );
  if (!provider) {
    // Somebody else's list has each listed key ID, with a key of their own.
    const kids = [...outside.keys.apple, ...outside.keys.google].map(
      ({ kid }) => kid,
    );
    return sent.url === ELSEWHERE_URL
      ? Response.json(listOf(kids.map(strangersKey)))
      : new Response('Not found', { status: 404 });
  }
  const answer = (await Promise.race([
    outside.scripts[provider]?.(),
    aborted,
  ])) ?? { body: listOf(outside.keys[provider]) };
  if (answer === 'unreachable') throw new TypeError('fetch failed');
  if (answer === 'hang') return aborted;
  if (answer === 'half' || 'restAfter' in answer) {
    const whole = Buffer.from(JSON.stringify(listOf(outside.keys[provider])));
    const half = Math.floor(whole.length / 2);
    const rest = answer === 'half' ? aborted : answer.restAfter;
    return new Response(
      new ReadableStream<Uint8Array>({
        start(stream) {
          stream.enqueue(Uint8Array.from(whole.subarray(0, half)));
          Promise.race([rest, aborted]).then(
            () => {
              stream.enqueue(Uint8Array.from(whole.subarray(half)));
              stream.close();
            },
            (reason: unknown) => stream.error(reason),
          );
        },
      }),
      { headers: HEADERS[provider] },
    );
  }
  if ('redirect' in answer) {
    if (sent.redirect === 'follow') return outsideFetch(answer.redirect);
    return new Response(null, {
      status: 302,
      headers: { location: answer.redirect },
    });
  }
  return new Response(
    'text' in answer ? answer.text : JSON.stringify(answer.body),
    { status: answer.status ?? 200, headers: HEADERS[provider] },
  );
}

async function outsideFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const sent = new Request(input, init);
  // Node's `fetch` takes these options and that of Workers refuses them (tried in Wrangler's
  // local runtime): with one of them the deployed API would never get a key.
  const cache = init?.cache ?? (sent.cache === 'default' ? '' : sent.cache);
  if (
    sent.redirect === 'error' ||
    !['', 'no-store', 'no-cache'].includes(cache)
  ) {
    throw new TypeError('Workers has no such option');
  }
  outside.requests.push({
    url: sent.url,
    method: sent.method,
    headers: Object.fromEntries(sent.headers),
    body: await sent.clone().text(),
    receivedAt: Date.now(),
  });
  return answerOutside(sent);
}

// Tokens

/** The e-mail address and the name in every token, which the API has no use for. */
export const EMAIL = 'taylor.example@icloud.example.test';
export const NAME = 'Taylor Exämple';

export const base64url = (content: string | Uint8Array) =>
  Buffer.from(content).toString('base64url');

/** How RS256 signs. */
const rs256 = (content: string, key: SigningKey): Uint8Array =>
  sign('sha256', Buffer.from(content, 'latin1'), key.privateKey);

/** How RS512 and ES256 sign. */
export const rs512 = (content: string, key: SigningKey): Uint8Array =>
  sign('sha512', Buffer.from(content, 'latin1'), key.privateKey);
export const es256 = (content: string, key: SigningKey): Uint8Array =>
  sign('sha256', Buffer.from(content, 'latin1'), {
    key: key.privateKey,
    dsaEncoding: 'ieee-p1363',
  });

/** The token of a header and claims that are written already, signed over what they are. */
export const signedToken = (
  header: string,
  claims: string,
  key: SigningKey,
  how: (content: string, key: SigningKey) => Uint8Array = rs256,
) => `${header}.${claims}.${base64url(how(`${header}.${claims}`, key))}`;

/** `fields` without those that are `undefined`. */
const present = (fields: Record<string, unknown>) =>
  Object.fromEntries(
    Object.entries(fields).filter(([, value]) => value !== undefined),
  );

export interface SignInInput {
  /** Apple unless given. */
  provider?: Provider;
  /** The ID of the account at its provider: Taylor's there unless given. */
  sub?: string;
  /** The start of the sign-in: the API's time unless given. */
  startedAtMs?: number;
  /** When the provider issued the token, in milliseconds: the start unless given. */
  issuedAtMs?: number;
  /** Claims in place of the right ones; `undefined` leaves one out. */
  claims?: Record<string, unknown>;
  /** Fields of the header in place of the right ones; `undefined` leaves one out. */
  header?: Record<string, unknown>;
  /** The key that signs: the provider's unless given. */
  key?: SigningKey;
  /** How it signs: as RS256 does unless given. */
  how?: (content: string, key: SigningKey) => Uint8Array;
}

/** The header of the provider's right token, with the changes of `input`. */
export function headerOf(input: SignInInput = {}): Record<string, unknown> {
  const { provider = 'apple' } = input;
  const { kid } = input.key ?? signingKey(provider);
  return present({
    ...(provider === 'apple'
      ? { kid, alg: 'RS256' }
      : { alg: 'RS256', kid, typ: 'JWT' }),
    ...input.header,
  });
}

/** The claims of the right token for `phone`, with the changes of `input`. */
export function claimsOf(
  phone: AccountPhone,
  input: SignInInput = {},
): Record<string, unknown> {
  const { provider = 'apple', startedAtMs = now() } = input;
  const iat = Math.floor((input.issuedAtMs ?? startedAtMs) / 1000);
  const nonce = nonceOf(phone, startedAtMs);
  return present({
    ...(provider === 'apple'
      ? {
          iss: 'https://appleid.apple.com',
          aud: APPLE_APP,
          exp: iat + 86_400,
          iat,
          sub: input.sub ?? TAYLORS_APPLE,
          nonce,
          c_hash: 'Cb1VvQGZbQzV0E0r1Zc4Gw',
          email: EMAIL,
          email_verified: true,
          is_private_email: true,
          auth_time: iat,
          nonce_supported: true,
          name: NAME,
        }
      : {
          iss: 'https://accounts.google.com',
          azp: '123456789012-android.apps.googleusercontent.com',
          aud: GOOGLE_APP,
          sub: input.sub ?? TAYLORS_GOOGLE,
          email: EMAIL,
          email_verified: true,
          nonce,
          name: NAME,
          picture: 'https://lh3.example.test/a/taylor=s96-c',
          given_name: 'Taylor',
          family_name: 'Exämple',
          iat,
          exp: iat + 86_400,
        }),
    ...input.claims,
  });
}

/** A token that is right for `phone` and the start, apart from what `input` changes. */
export const tokenOf = (phone: AccountPhone, input: SignInInput = {}) =>
  signedToken(
    base64url(JSON.stringify(headerOf(input))),
    base64url(JSON.stringify(claimsOf(phone, input))),
    input.key ?? signingKey(input.provider),
    input.how,
  );

// Requests

const accountServers: NodeServer[] = [];

async function startedWithGoogle(start: typeof startServer) {
  const server = await start({
    databaseUrl: databaseUrl(),
    now,
    googleClientIds: [GOOGLE_APP, GOOGLE_APP_TOO],
    ...usageOptions(),
  });
  accountServers.push(server);
  return server;
}

/** Serves the API a second time on the test's database, with IDs of the app at Google. */
export const serverWithGoogle = () => startedWithGoogle(startServer);

/**
 * The same from a copy of the API's code that is loaded for it alone, as a new instance is:
 * whatever the code keeps in its memory, this one has never had.
 */
export function newInstance(): Promise<NodeServer> {
  let start = startServer;
  jest.isolateModules(() => {
    ({ startServer: start } =
      jest.requireActual<typeof import('../../src/node')>('../../src/node'));
  });
  return startedWithGoogle(start);
}

/**
 * What the API stores of each request this file sent since the test began (SHARING-37.1):
 * its nonce, its phone and its time, as the database has them, by the nonce.
 */
const sentRequests = new Map<string, Set<unknown>>();
/** The text of every answer this file got since the test began. */
const answers: string[] = [];

/** Everything the API has answered a phone since the test began, as one text. */
export const answered = () => answers.join('\n');

/** Sends a request that `phone` signs, to the test's server unless `server` is given. */
export async function sendAs(
  phone: Phone,
  input: RequestInput,
  server?: NodeServer,
): Promise<Answer> {
  const request = signedBy(phone, input);
  const nonce = `bytes:${fieldOf(request, 'nonce')}`;
  sentRequests.set(nonce, new Set([nonce, phone.deviceId, String(now())]));
  const answer = await sendTo(server?.url ?? serverUrl(), request);
  answers.push(JSON.stringify(answer.body));
  return answer;
}

/** The request that carries `body` as a sign-in. */
export const signInWith = (body: unknown, query = ''): RequestInput => ({
  method: 'PUT',
  path: `${ACCOUNT_PATH}${query}`,
  body: typeof body === 'string' ? body : JSON.stringify(body),
});

/** The body of a sign-in of `phone` with `token`, which the other fields fit. */
export const bodyOf = (
  phone: AccountPhone,
  token: string,
  { provider = 'apple', startedAtMs = now() }: SignInInput = {},
) => ({ provider, token, boxKey: phone.boxKey, startedAtMs });

/** The request of a sign-in that is right apart from what `input` changes in its token. */
export const signInOf = (phone: AccountPhone, input: SignInInput = {}) =>
  signInWith(bodyOf(phone, tokenOf(phone, input), input));

export const signIn = (
  phone: AccountPhone,
  input: SignInInput = {},
  server?: NodeServer,
) => sendAs(phone, signInOf(phone, input), server);

/** `phone` signs in with `token` as it is given. */
export const signInWithToken = (
  phone: AccountPhone,
  token: string,
  input: SignInInput = {},
  server?: NodeServer,
) => sendAs(phone, signInWith(bodyOf(phone, token, input)), server);

export const SIGN_OUT: RequestInput = { method: 'DELETE', path: ACCOUNT_PATH };
export const signOut = (phone: Phone) => sendAs(phone, SIGN_OUT);

export const ask = (phone: Phone) => sendAs(phone, { path: ACCOUNT_PATH });

// Answers

/** What a sign-in and a sign-out are answered. */
export const DONE: Answer = { status: 200, body: {} };

export const refusedFor = (error: AccountRefusal['error']): Answer => ({
  status: ACCOUNT_REFUSAL_STATUS[error],
  body: { error },
});

/** What a phone gets that asks and is linked to an account at `provider` since `atMs`. */
export const linkedTo = (provider: Provider, atMs: number): Answer => ({
  status: 200,
  body: { account: { provider, signedInAtMs: atMs } },
});
export const LINKED_TO_NONE: Answer = { status: 200, body: { account: null } };

// The database

/**
 * What the database holds, apart from the record of each request this file sent. A row is
 * such a record only when it has the nonce of one and nothing beside it but that request's
 * phone and time, so whatever else is stored with a nonce is part of this. Checks that no
 * table is where nobody looks for one.
 */
export async function contents(): Promise<Contents> {
  const elsewhere = await sql()`
    SELECT n.nspname AS schema, c.relname AS name
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE c.relkind IN ('r', 'p', 'm', 'f')
      AND n.nspname !~ '^pg_' AND n.nspname <> 'information_schema'
      AND NOT (n.nspname = 'public' AND c.relkind IN ('r', 'p'))`;
  expect(elsewhere.map(({ schema, name }) => `${schema}.${name}`)).toEqual([]);
  const isRequest = (row: string) => {
    const values = Object.values(JSON.parse(row) as object) as unknown[];
    const nonce = values.find((value) => sentRequests.has(value as string));
    const known = sentRequests.get(nonce as string);
    return !!known && values.every((value) => known.has(value));
  };
  return Object.fromEntries(
    Object.entries(await databaseContents()).map(([table, rows]) => [
      table,
      rows.filter((row) => !isRequest(row)),
    ]),
  );
}

/** Runs `work` and checks that the database holds what it held, but for the requests. */
export async function leavingEverythingAsItWas<R>(
  work: () => Promise<R>,
): Promise<R> {
  const before = await contents();
  const result = await work();
  expect(await contents()).toEqual(before);
  return result;
}

/** The name of the table that holds `value` in a column of its own, and that column's. */
export async function placeOf(
  value: string,
  besides?: string,
): Promise<{ table: string; column: string }> {
  const places = Object.entries(await databaseContents()).flatMap(
    ([table, rows]) =>
      rows.flatMap((row) => {
        const fields = Object.entries(JSON.parse(row) as object);
        return besides === undefined ||
          fields.some(([, stored]) => stored === besides)
          ? fields
              .filter(([, stored]) => stored === value)
              .map(([column]) => ({ table, column }))
          : [];
      }),
  );
  if (!places[0]) throw new Error('No table holds this value');
  return places[0];
}

/**
 * From now on the database refuses every row that is stored or changed in the table of the
 * accounts, which it finds by an account it has: the one whose ID is `sub`.
 */
export async function refuseMoreAccounts(sub: string) {
  const { table } = await placeOf(sub);
  await sql().unsafe(
    `ALTER TABLE "${table}" ADD CONSTRAINT no_more CHECK (false) NOT VALID`,
  );
}

/**
 * From now on the database lets no record of the accounts be changed or deleted, in the
 * table that it finds by the account whose ID is `sub`. Its error has the record's values,
 * as PostgreSQL's own errors about a row do.
 */
export async function keepEveryAccount(sub: string) {
  const { table } = await placeOf(sub);
  await sql().unsafe(`
    CREATE FUNCTION keep_the_row() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      RAISE EXCEPTION 'the row % stays', OLD
        USING DETAIL = format('Failing row contains %s.', OLD);
    END $$;
    CREATE TRIGGER keep_the_row BEFORE UPDATE OR DELETE ON "${table}"
      FOR EACH ROW EXECUTE FUNCTION keep_the_row()`);
}

/** From now on the table of the accounts, found in the same way, cannot be read. */
export async function hideAccounts(sub: string) {
  const { table } = await placeOf(sub);
  await sql().unsafe(`ALTER TABLE "${table}" RENAME TO "${table}_hidden"`);
}

// The log

const written: string[] = [];

/** What the API has written to its console since the test began, as one text. */
export const logged = () => written.join('\n');

// The world a test runs in

/** How many days after T the next test begins: at least one after the last test ended. */
let days = 0;

/**
 * Before each test in the calling scope: the world of the sync tests, a day or more after
 * the test before it. Apple and Google each list one key, under a key ID of this test's
 * own, and answer at once; everything else outside this machine is somebody else's.
 * Nothing is written to the console: `logged` has it.
 */
export function useAccountsApi() {
  // Declared before the world's hooks, which close its server and drop the database: what
  // still waits for a provider ends, and these servers close, first.
  afterEach(async () => {
    for (const giveUp of outside.giveUp.splice(0)) giveUp();
    for (const server of accountServers.splice(0)) await server.close();
  });
  useSyncApi();
  const passOn = globalThis.fetch;
  beforeEach(() => {
    setTime(T + days * DAY);
    outside.requests = [];
    outside.scripts = {};
    lists('apple', keyPair(0, appleKeyId()));
    lists('google', keyPair(1, googleKeyId(), 'google'));
    sentRequests.clear();
    answers.length = 0;
    written.length = 0;
    globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
      const { hostname } = new URL(
        input instanceof Request ? input.url : String(input),
      );
      return hostname === '127.0.0.1' || hostname === 'localhost'
        ? passOn(input, init)
        : outsideFetch(input, init);
    }) as typeof fetch;
    for (const method of [
      'log',
      'info',
      'warn',
      'error',
      'debug',
      'trace',
      'dir',
      'table',
    ] as const) {
      jest.spyOn(console, method).mockImplementation((...all: unknown[]) => {
        written.push(format(...all));
      });
    }
  });
  afterEach(() => {
    days = Math.floor((now() - T) / DAY) + 2;
    globalThis.fetch = passOn;
    jest.restoreAllMocks();
  });
}
