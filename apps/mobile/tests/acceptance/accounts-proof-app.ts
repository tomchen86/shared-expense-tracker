import { randomFillSync, randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { SyncAccount, SyncStamp } from '@shared-expense/domain';
import type { Database } from '../../src/storage';
import type { ShownProof } from '../../src/accounts/sign-in-proof';
import {
  BRISBANE,
  CASEYS_APPLE_CODE,
  HOUR,
  NEW_PHONE,
  OLD_PHONE,
  SIGNED_IN,
  T,
  listedKeys,
  proofOf,
  type SigningKey,
  type TokenChanges,
} from '../../../../packages/domain/tests/acceptance/accounts-proof-tokens';

// What the tests of a phone that checks the proof of a sign-in share (ACCOUNTS-65.1 to
// 73.1). The app's own code runs in Node, on a phone database of its own with the app's
// migrations: Taylor's, with Brisbane as a shared ledger, whose members and roster come from
// events that the app applies as its sync does.
//
// The app reaches the providers with `fetch`. The stand-in here takes every request, records
// it and answers as a provider does or as the test scripts it, so nothing leaves the machine.
// It treats a request as the phone's own `fetch` does: it follows a redirect and sends the
// cookies it was given unless it is told not to, and a body can stop halfway. The phone's
// clock, its timers among them, stands still unless a test moves it.

export const TAYLORS_PHONE = '0f8fad5b-d9cb-469f-a165-70867728950e';
export const BLAKES_PHONE = 'e2b1c0d9-7f6e-4a5b-8c4d-3e2f1a0b9c8d';
export const TAYLOR = '1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed';
export const CASEY = '6ec0bd7f-11c0-43da-975e-2a8ad9ebae0b';
export const BLAKE = '3f2c1d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f';

/** When a check comes, unless a test says otherwise: two hours after Casey began to sign in. */
const CHECKED_AT = T + 2 * HOUR;

export const APPLES_KEYS = 'https://appleid.apple.com/auth/keys';
export const GOOGLES_KEYS = 'https://www.googleapis.com/oauth2/v3/certs';
/** Where nobody but a redirect leads, and where the right list lies too. */
export const ELSEWHERE = 'https://keys.example.test/list';

/** A request that left the app. */
interface Outgoing {
  method: string;
  url: string;
  /** The headers that the app gave it, with their names in lower case. */
  headers: [string, string][];
  body: unknown;
  /** The cookies that the phone's `fetch` put into it. */
  cookies: string[];
}

/** What a provider does with a request for its keys. */
export type KeysAnswer =
  | { status?: number; body: unknown }
  | { status?: number; text: string }
  | { redirect: string }
  /** The headers after `after` milliseconds and half of the right list, and then the rest after `rest`, or never. */
  | { half: true; after?: number; rest?: number }
  /** Nothing at all. */
  | 'hang'
  | 'unreachable';

interface PhoneState {
  directory: string;
  file: string;
  store: Map<string, string>;
}

interface World {
  root: string;
  requests: Outgoing[];
  /** What each address answers next; its own list while there is nothing here. */
  scripts: Map<string, () => KeysAnswer | undefined>;
  lists: Record<string, unknown[]>;
  cookies: Map<string, string>;
  /** Whether a request that the app gives up goes on all the same. */
  deafToAbort: boolean;
  starting?: PhoneState;
  open: Database[];
  fetchBefore: typeof fetch;
}

const holder = globalThis as { proofWorld?: World };

function world(): World {
  if (!holder.proofWorld) throw new Error('startProofWorld has not run');
  return holder.proofWorld;
}

// In place of the two native modules

/** Stands in for the `expo-secure-store` module of the phone that is being started. */
export function secureStoreOfStartingPhone() {
  const { starting } = world();
  if (!starting) throw new Error('No phone is being started');
  const { store } = starting;
  return {
    AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 1,
    getItemAsync: async (key: string) => store.get(key) ?? null,
    setItemAsync: async (key: string, value: string) => {
      store.set(key, value);
    },
    deleteItemAsync: async (key: string) => {
      store.delete(key);
    },
  };
}

/** Stands in for the `expo-crypto` module. */
export const randomSource = {
  randomUUID: () => randomUUID(),
  getRandomValues: <A extends NodeJS.ArrayBufferView>(array: A): A =>
    randomFillSync(array),
};

// The providers

/** From now on Apple lists these keys. */
export function appleLists(...keys: SigningKey[]) {
  world().lists[APPLES_KEYS] = keys.map(({ listed }) => listed);
}

/** From now on Apple answers as `script` says, or with its list for `undefined`. */
export function appleAnswers(
  answer: KeysAnswer | undefined,
  { deafToAbort = false } = {},
) {
  world().scripts.set(APPLES_KEYS, () => answer);
  world().deafToAbort = deafToAbort;
}

/** Every request that left the app since the test began. */
export const requests = () => world().requests.slice();
/** How often Apple was asked for its keys since the test began. */
export const timesAsked = () =>
  world().requests.filter(({ url }) => url === APPLES_KEYS).length;

const HEADERS: Record<string, Record<string, string>> = {
  [APPLES_KEYS]: {
    'content-type': 'application/json;charset=UTF-8',
    'cache-control': 'no-store',
    'set-cookie': 'dslang=US-EN; Domain=apple.com; Path=/; Secure; HttpOnly',
  },
  [GOOGLES_KEYS]: {
    'content-type': 'application/json; charset=UTF-8',
    'cache-control': 'public, max-age=19700, must-revalidate, no-transform',
    'set-cookie': 'NID=511; Domain=.googleapis.com; Path=/; Secure; HttpOnly',
  },
};

const aborted = () =>
  Object.assign(new Error('The operation was aborted.'), {
    name: 'AbortError',
  });

/** The phone's `fetch`, and whoever is at the other end. */
async function theFetch(
  input: RequestInfo | URL,
  init: RequestInit = {},
): Promise<Response> {
  const state = world();
  const url = String(input instanceof Request ? input.url : input);
  const sent = {
    method: init.method ?? 'GET',
    url,
    headers: [...new Headers(init.headers)],
    body: init.body ?? undefined,
    cookies:
      init.credentials === 'omit'
        ? []
        : [state.cookies.get(new URL(url).host)].filter(
            (cookie) => cookie !== undefined,
          ),
  };
  state.requests.push(sent);
  if (init.signal?.aborted) throw aborted();

  const givenUp = new Promise<never>((_, reject) => {
    if (!state.deafToAbort)
      init.signal?.addEventListener('abort', () => reject(aborted()));
  });
  givenUp.catch(() => undefined);
  const answer = state.scripts.get(url)?.() ?? {
    body: { keys: state.lists[url] ?? [] },
  };
  const headers = new Headers(HEADERS[url]);
  const cookie = headers.get('set-cookie')?.split(';')[0];
  const answered = (status: number, body: BodyInit | null) => {
    if (cookie && init.credentials !== 'omit')
      state.cookies.set(new URL(url).host, cookie);
    return new Response(body, { status, headers });
  };

  if (answer === 'unreachable') throw new TypeError('Network request failed');
  if (answer === 'hang') return givenUp;
  if ('redirect' in answer) {
    if (init.redirect === 'error')
      throw new TypeError('Network request failed');
    if (init.redirect !== 'manual') return theFetch(answer.redirect, init);
    headers.set('location', answer.redirect);
    return answered(302, null);
  }
  if ('half' in answer) {
    const whole = new TextEncoder().encode(
      JSON.stringify({ keys: state.lists[url] }),
    );
    const middle = whole.length >> 1;
    await Promise.race([passes(answer.after ?? 0), givenUp]);
    return answered(
      200,
      new ReadableStream<Uint8Array>({
        start(body) {
          body.enqueue(whole.slice(0, middle));
          givenUp.catch((error: unknown) => body.error(error));
          if (answer.rest !== undefined)
            void passes(answer.rest).then(() => {
              body.enqueue(whole.slice(middle));
              body.close();
            });
        },
      }),
    );
  }
  return answered(
    answer.status ?? 200,
    'text' in answer ? answer.text : JSON.stringify(answer.body),
  );
}

// Time

/** Resolves once this much has passed by the phone's clock. */
const passes = (ms: number) =>
  ms > 0
    ? new Promise<void>((resolve) => setTimeout(resolve, ms))
    : Promise.resolve();

/** Lets the app go on for as far as it gets while the clock stands still. */
export async function works() {
  for (let turn = 0; turn < 30; turn += 1)
    await new Promise<void>((resolve) => setImmediate(resolve));
}

/** Moves the phone's clock on by so many milliseconds, while the app works. */
export async function clockGoesOn(ms: number) {
  await jest.advanceTimersByTimeAsync(ms);
  await works();
}

/** Moves the phone's clock on to `ms`. */
export const clockIs = (ms: number) => clockGoesOn(ms - Date.now());

/** What became of a check so far: its answer, or `waits`. */
export function watched<A>(check: Promise<A>) {
  const seen: { answer: A | 'waits' } = { answer: 'waits' };
  check.then(
    (answer) => {
      seen.answer = answer;
    },
    () => undefined, // The test awaits the check itself.
  );
  return seen;
}

// Phones

export interface ProofPhone {
  state: PhoneState;
  database: Database;
  sync: typeof import('../../src/sync');
  proofs: typeof import('../../src/accounts/sign-in-proof');
  keys: typeof import('../../src/accounts/provider-keys');
}

/**
 * Starts the app's code on the phone as a new process would: nothing that an earlier run
 * kept in memory is left.
 */
async function startOn(state: PhoneState): Promise<ProofPhone> {
  world().starting = state;
  jest.resetModules();
  const actual = <M extends object>(module: string) =>
    jest.requireActual<M>(module);
  const { openNodeDatabase } = actual<typeof import('../../src/storage/node')>(
    '../../src/storage/node',
  );
  const { initializeDatabase } =
    actual<typeof import('../../src/storage')>('../../src/storage');
  const { appMigrations } = actual<typeof import('../../src/shell/migrations')>(
    '../../src/shell/migrations',
  );
  const { ensureLocalIdentity } = actual<
    typeof import('../../src/shell/identity')
  >('../../src/shell/identity');
  const { ensureDefaultCategories } = actual<
    typeof import('../../src/categories/repository')
  >('../../src/categories/repository');
  const database = openNodeDatabase(state.file);
  world().open.push(database);
  await initializeDatabase(database, appMigrations, false, async (tx) => {
    const made = await ensureLocalIdentity(tx);
    await ensureDefaultCategories(tx, made.personalSpaceId);
    return made;
  });
  return {
    state,
    database,
    sync: actual<typeof import('../../src/sync')>('../../src/sync'),
    proofs: actual<typeof import('../../src/accounts/sign-in-proof')>(
      '../../src/accounts/sign-in-proof',
    ),
    keys: actual<typeof import('../../src/accounts/provider-keys')>(
      '../../src/accounts/provider-keys',
    ),
  };
}

/** Ends the app on the phone and launches it again on the same data. */
export async function launchAgain(phone: ProofPhone): Promise<ProofPhone> {
  await phone.database.close();
  return startOn(phone.state);
}

const inBrisbane = [
  { id: TAYLOR, name: 'Taylor', phone: TAYLORS_PHONE },
  { id: CASEY, name: 'Casey', phone: OLD_PHONE },
  { id: BLAKE, name: 'Blake', phone: BLAKES_PHONE },
];

/** Adds a group with these members to the phone, as it would be before it is shared. */
export const addGroup = (
  { database }: ProofPhone,
  groupId: string,
  members: { id: string; name: string }[] = inBrisbane,
) =>
  database.transaction(async (tx) => {
    await tx.run(
      `INSERT INTO groups (id, name, position)
       SELECT ?, 'Brisbane', COUNT(*) + 1 FROM groups`,
      [groupId],
    );
    for (const [index, { id, name }] of members.entries())
      await tx.run(
        `INSERT INTO group_members (id, groupId, userId, name, position)
         VALUES (?, ?, ${index === 0 ? '(SELECT userId FROM local_identity)' : 'NULL'}, ?, ?)`,
        [id, groupId, name, index + 1],
      );
  });

let written = 0;

/** Where a change is made, by which phone, and when: later than every one before it, unless `at` says. */
interface Change {
  groupId?: string;
  by?: string;
  at?: Partial<Omit<SyncStamp, 'device'>>;
}

/** The phone applies a change of another phone's to one of its groups, as its sync does. */
export function applies(
  phone: ProofPhone,
  type: 'member' | 'device',
  id: string,
  units: Record<string, unknown>,
  { groupId = BRISBANE, by = BLAKES_PHONE, at }: Change = {},
) {
  written += 1;
  const stamp = { ms: CHECKED_AT + written, counter: 0, ...at, device: by };
  return phone.sync.applySyncEvents(phone.database, groupId, [
    {
      id: randomUUID(),
      device: by,
      receivedAtMs: stamp.ms,
      content: {
        version: 1,
        stamp,
        type,
        id,
        units: Object.fromEntries(
          Object.entries(units).map(([name, value]) => [name, { value }]),
        ),
      },
    },
  ]);
}

/**
 * From now on the member's account unit is this one. The phone that the member has in
 * Brisbane wrote it, unless `by` names another (ACCOUNTS-73.1).
 */
export const accountIs = (
  phone: ProofPhone,
  memberId: string,
  account: SyncAccount,
  change: Change = {},
) =>
  applies(
    phone,
    'member',
    memberId,
    { account },
    { by: inBrisbane.find(({ id }) => id === memberId)?.phone, ...change },
  );

/** From now on a phone's record in the roster represents this member, or no one. */
export const represents = (
  phone: ProofPhone,
  deviceId: string,
  memberId: string | null,
  change?: Change,
) =>
  applies(
    phone,
    'device',
    deviceId,
    {
      member: memberId && {
        memberId,
        userId: randomUUID(),
        boxKey: NEW_PHONE.boxKey,
      },
    },
    change,
  );

/** A group of the phone's own becomes a shared ledger. */
export const sharesGroup = ({ database, sync }: ProofPhone, groupId: string) =>
  sync.shareGroup(database, { groupId, device: TAYLORS_PHONE });

/**
 * Taylor's phone, with Brisbane as a shared ledger in which each of the three has a phone,
 * and in which Casey is signed in on the old phone to the account of the spec, unless
 * `casey` says otherwise.
 */
export async function taylorsPhone({
  casey = { code: CASEYS_APPLE_CODE, signedInAtMs: SIGNED_IN },
}: { casey?: SyncAccount | 'never signed in' } = {}): Promise<ProofPhone> {
  const directory = path.join(world().root, 'taylor');
  fs.mkdirSync(directory);
  const phone = await startOn({
    directory,
    file: path.join(directory, 'app.db'),
    store: new Map([[`device-seed.${TAYLORS_PHONE}`, 'a1'.repeat(32)]]),
  });
  await addGroup(phone, BRISBANE);
  await sharesGroup(phone, BRISBANE);
  for (const { id, phone: deviceId } of inBrisbane)
    await represents(phone, deviceId, id);
  if (casey !== 'never signed in') await accountIs(phone, CASEY, casey);
  return phone;
}

/** Casey's proof as the new phone shows it, with these changes to its token. */
export const shownProof = (
  changes: TokenChanges = {},
  asked: Partial<ShownProof> = {},
): ShownProof => ({
  ...proofOf('apple', changes),
  groupId: BRISBANE,
  replacedDeviceId: OLD_PHONE,
  ...asked,
});

/** The phone checks a proof: Casey's, unless the test says another. */
export const checks = (phone: ProofPhone, shown = shownProof()) =>
  phone.proofs.checkSignInProof(phone.database, shown);

/** What the phone answers without its clock going on. */
export async function answers(phone: ProofPhone, shown = shownProof()) {
  const check = checks(phone, shown);
  const seen = watched(check);
  await works();
  return seen.answer === 'waits' ? Promise.race([check, 'waits']) : check;
}

// What the phone keeps

/** Every row of every table of the phone database, and every entry of the secure store. */
export function everythingOn({ state }: ProofPhone) {
  const database = new DatabaseSync(state.file, { readOnly: true });
  try {
    const tables = database
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
      .all() as { name: string }[];
    return {
      store: [...state.store],
      files: fs.readdirSync(state.directory).sort(),
      tables: Object.fromEntries(
        tables.map(({ name }) => [
          name,
          database
            .prepare(`SELECT * FROM "${name}"`)
            .all()
            .map((row) => JSON.stringify(row))
            .sort(),
        ]),
      ),
    };
  } finally {
    database.close();
  }
}

/** Whether a file of the phone's or its secure store holds this text. */
export const phoneHolds = ({ state }: ProofPhone, text: string) =>
  [...state.store].flat().some((entry) => entry.includes(text)) ||
  fs
    .readdirSync(state.directory)
    .some((file) =>
      fs.readFileSync(path.join(state.directory, file)).includes(text),
    );

// Before and after each test

/** Call from beforeEach: no phones, providers that list their keys, and the clock at the time of a check. */
export function startProofWorld() {
  jest.useFakeTimers({
    now: CHECKED_AT,
    // Node's own work goes on while the phone's clock stands still.
    doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate', 'clearImmediate'],
  });
  holder.proofWorld = {
    root: fs.mkdtempSync(path.join(os.tmpdir(), 'accounts-proof-')),
    requests: [],
    scripts: new Map(),
    lists: {
      [APPLES_KEYS]: listedKeys('apple'),
      [GOOGLES_KEYS]: listedKeys('google'),
      [ELSEWHERE]: listedKeys('apple'),
    },
    cookies: new Map(),
    deafToAbort: false,
    open: [],
    fetchBefore: globalThis.fetch,
  };
  globalThis.fetch = theFetch;
}

/** Call from afterEach. */
export async function endProofWorld() {
  const state = world();
  globalThis.fetch = state.fetchBefore;
  for (const database of state.open)
    await database.close().catch(() => undefined);
  fs.rmSync(state.root, { recursive: true, force: true });
  holder.proofWorld = undefined;
  jest.useRealTimers();
}
