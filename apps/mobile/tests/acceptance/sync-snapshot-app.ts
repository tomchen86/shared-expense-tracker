import { Buffer } from 'node:buffer';
import { randomBytes, randomUUID } from 'node:crypto';
import { setTimeout as realSetTimeout } from 'node:timers';
import type { SyncSnapshot, SyncSnapshotRecord } from '@shared-expense/domain';
import { SIGNED_REQUEST_HEADERS } from '@shared-expense/domain/api';
import { decrypt, encrypt } from '@shared-expense/domain/crypto';
import { addMemberDevice } from '../../../api/tests/support/group-members';
import type {
  SendSnapshotResult,
  TakeSnapshotResult,
} from '../../src/sync/snapshots';
import {
  NOW,
  apiSql,
  apiUrl,
  deviceId,
  endWorld,
  fromHex,
  giveKey,
  newPhone,
  send,
  sent,
  setClock,
  startWorld,
  toHex,
  utf8,
  type Phone,
  type Sent,
  type Setup,
} from './sync-loop-app';

// The snapshot tests run in the world of the sync loop's tests (sync-loop-app): phones in
// Node against the real API. One phone makes a snapshot of a shared ledger and uploads it;
// another fetches it and takes it in (ADR-0028). No feature starts either yet (#141, #156),
// so the tests call what the sync capability exports for them.
//
// The new phone is a third one: the app with its own personal data and nothing of Brisbane.
// Until a phone can join a group (#141), the tests register it, make it a member device
// through the API's test support, and put the group key in its secure store.

/** The most bytes of a snapshot's plaintext one chunk holds: 262,144 less what encryption adds. */
export const PIECE = 262_144 - 41;

// The network: a request of the snapshot API a test wants to go wrong

type Fault =
  | { kind: 'no-answer' }
  | { kind: 'lose-answer' }
  | { kind: 'never' }
  | { kind: 'answer'; make: (path: string) => { status: number; body: string } }
  | { kind: 'then'; hook: () => Promise<void> };

interface Rule {
  method: string;
  path: RegExp;
  fault: Fault;
}

/** A request of the snapshot API as a phone handed it to the network, whoever answered it. */
export interface SeenSnapshotRequest {
  method: string;
  path: string;
  /** `ask` for the request that asks for a snapshot, or the index of the chunk. */
  which: Which;
  /** The request time it is signed with, and its nonce. */
  timestamp: number;
  nonce: string;
  /** Its body, in hexadecimal. */
  body: string;
}

const holder = globalThis as {
  snapshotRules?: Rule[];
  snapshotsWaiting?: number;
  /** How many of them are still open: the phone has not given them up. */
  snapshotsOpen?: number;
  snapshotsSeen?: SeenSnapshotRequest[];
};

const SNAPSHOT_PATH = /^\/groups\/[^/]+\/snapshot$/;
const CHUNK_PATH = /^\/groups\/[^/]+\/snapshots\/[^/]+\/chunks\/(\d+)$/;

/** The path of the request that asks whether a group stores a snapshot for the phone. */
export const snapshotPath = (groupId: string) => `/groups/${groupId}/snapshot`;

export const chunkPath = (groupId: string, snapshotId: string, index: number) =>
  `/groups/${groupId}/snapshots/${snapshotId}/chunks/${index}`;

/** Which request a fault is for: the one that asks for a snapshot, or the one for chunk `index`. */
export type Which = 'ask' | number;

const pathOf = (which: Which) =>
  which === 'ask'
    ? SNAPSHOT_PATH
    : new RegExp(`^/groups/[^/]+/snapshots/[^/]+/chunks/${which}$`);

function rule(method: string, which: Which, fault: Fault) {
  holder.snapshotRules!.push({ method, path: pathOf(which), fault });
}

/** The next such request gets no answer and does not reach the API. */
export const noAnswerTo = (method: 'PUT' | 'GET', which: Which) =>
  rule(method, which, { kind: 'no-answer' });

/** The next such request reaches the API, and its answer is lost on the way back. */
export const loseAnswerTo = (method: 'PUT' | 'GET', which: Which) =>
  rule(method, which, { kind: 'lose-answer' });

/** The next such request is never answered, and does not reach the API. */
export const neverAnswer = (method: 'PUT' | 'GET', which: Which) =>
  rule(method, which, { kind: 'never' });

const written = (body: unknown) =>
  typeof body === 'string' ? body : JSON.stringify(body);

/** The test answers the next such request in the API's place. */
export const answerNext = (
  method: 'PUT' | 'GET',
  which: Which,
  status: number,
  body: unknown,
) =>
  rule(method, which, {
    kind: 'answer',
    make: () => ({ status, body: written(body) }),
  });

/**
 * The test answers the next upload of chunk `index` with status 200 and what `body` makes
 * of the snapshot ID in the request's path.
 */
export const answerUpload = (
  index: number,
  body: (snapshotId: string) => unknown,
) =>
  rule('PUT', index, {
    kind: 'answer',
    make: (path) => ({ status: 200, body: written(body(path.split('/')[4])) }),
  });

/** How many of the faults a test set have not met their request yet. */
export const faultsLeft = () => holder.snapshotRules!.length;

/**
 * The snapshot API's requests the phones handed to the network since `from`, in order:
 * also the ones a test answered in the API's place or left without an answer, which
 * `sent()` does not hold.
 */
export const seenRequests = (from = 0) => holder.snapshotsSeen!.slice(from);

/** How many such requests there are so far: a mark to read later ones from. */
export const seenMark = () => holder.snapshotsSeen!.length;

/** Which requests they were, in order: `ask`, or the index of the chunk. */
export const seenSince = (from = 0) =>
  seenRequests(from).map((request) => request.which);

/** How many requests that a test said are never answered are waiting now. */
export const neverAnswered = () => holder.snapshotsWaiting ?? 0;

/** Runs `hook` when the API has answered the next such request, before the phone gets the answer. */
export const whenAnswered = (
  method: 'PUT' | 'GET',
  which: Which,
  hook: () => Promise<void>,
) => rule(method, which, { kind: 'then', hook });

const noNetwork = () => new TypeError('Network request failed');

function faulty(inner: typeof fetch): typeof fetch {
  return async (input, init) => {
    const request = new Request(input, { method: init?.method });
    const url = new URL(request.url);
    const chunk = CHUNK_PATH.exec(url.pathname);
    if (chunk || SNAPSHOT_PATH.test(url.pathname)) {
      const headers = new Headers(init?.headers);
      holder.snapshotsSeen!.push({
        method: request.method,
        path: url.pathname + url.search,
        which: chunk ? Number(chunk[1]) : 'ask',
        timestamp: Number(headers.get(SIGNED_REQUEST_HEADERS.timestamp)),
        nonce: headers.get(SIGNED_REQUEST_HEADERS.nonce) ?? '',
        body: ArrayBuffer.isView(init?.body)
          ? Buffer.from(init.body as Uint8Array).toString('hex')
          : '',
      });
    }
    const index = holder.snapshotRules!.findIndex(
      (each) => each.method === request.method && each.path.test(url.pathname),
    );
    if (index < 0) return inner(input, init);
    const { fault } = holder.snapshotRules!.splice(index, 1)[0];
    switch (fault.kind) {
      case 'no-answer':
        throw noNetwork();
      case 'never':
        holder.snapshotsWaiting = (holder.snapshotsWaiting ?? 0) + 1;
        holder.snapshotsOpen = (holder.snapshotsOpen ?? 0) + 1;
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener(
            'abort',
            () => {
              holder.snapshotsOpen = (holder.snapshotsOpen ?? 1) - 1;
              reject(new DOMException('Aborted', 'AbortError'));
            },
            { once: true },
          );
        });
      case 'answer': {
        const { status, body } = fault.make(url.pathname);
        return new Response(body, { status });
      }
      case 'lose-answer':
        await inner(input, init);
        throw noNetwork();
      case 'then': {
        const answer = await inner(input, init);
        await fault.hook();
        return answer;
      }
    }
  };
}

/** Call from beforeEach: the world of the sync loop's tests, where a snapshot's requests can be made to go wrong. */
export async function startSnapshotWorld() {
  await startWorld();
  holder.snapshotRules = [];
  holder.snapshotsWaiting = 0;
  holder.snapshotsOpen = 0;
  holder.snapshotsSeen = [];
  globalThis.fetch = faulty(globalThis.fetch);
}

export const endSnapshotWorld = endWorld;

// Everything Jest can fake but `Date`, as the world leaves it, and the same without the
// timeouts.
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
] as const;

const aTurn = () => new Promise<void>((resolve) => setImmediate(resolve));

/**
 * Runs `work`, whose next request is one a test has said is never answered, and resolves
 * with what it resolves with once 60 seconds have passed on the phone since that request
 * was sent, having checked that it had not resolved a millisecond before.
 */
export async function afterSixtySeconds<T>(
  phone: Phone,
  work: () => Promise<T>,
): Promise<T> {
  const waiting = holder.snapshotsWaiting ?? 0;
  jest.useFakeTimers({ now: phone.state.clockMs, doNotFake: [...NOT_FAKED] });
  try {
    let settled = false;
    const running = work().finally(() => {
      settled = true;
    });
    for (let turn = 0; turn < 10_000; turn += 1) {
      if ((holder.snapshotsWaiting ?? 0) > waiting || settled) break;
      await aTurn();
    }
    if (settled) throw new Error('It ended before the request was sent');
    jest.advanceTimersByTime(59_999);
    for (let turn = 0; turn < 50; turn += 1) await aTurn();
    expect(settled).toBe(false);
    jest.advanceTimersByTime(1);
    return await running;
  } finally {
    jest.useFakeTimers({
      now: phone.state.clockMs,
      doNotFake: [...NOT_FAKED, 'setTimeout', 'clearTimeout'],
    });
  }
}

/** What a test does with the phone's time while its work runs (`whileItRuns`). */
export interface PhoneTime {
  /**
   * Lets `ms` pass on the phone. When a timer ran in that time, waits until what it
   * started is at rest (`until`).
   */
  pass: (ms: number) => Promise<void>;
  /**
   * Waits until `holds` does, and then until the phone is at rest: its work has ended, or
   * no request of it is on its way and it has started a timer since its last request
   * ended, so it waits. No time passes on the phone.
   */
  until: (holds: () => boolean, what: string) => Promise<void>;
  /** Whether the work has ended. */
  ended: () => boolean;
}

// A real wait: the API's answers take real time, whatever the phone's timers are.
const really = (ms: number) =>
  new Promise<void>((resolve) => realSetTimeout(resolve, ms));

/**
 * How long a test waits, in real time, for something the phone is to do before it says it
 * never came: less than Jest's time limit for a test (`testTimeout`), so that a phone that
 * never does it fails the test with what never came, and the timers and `fetch` are put back.
 */
const NEVER_CAME_MS = 10_000;

/**
 * Runs `work` on a phone whose timeouts are faked from its clock, so that a wait the
 * phone starts ends only when `watch` lets that much time pass; requests reach the API
 * as always. Nothing here waits a fixed real time for the phone: it waits until the phone
 * has sent a request, started a timer or ended, however long the machine takes. Resolves
 * with what `work` resolves with, once `watch` is done, and leaves the phone's clock where
 * the time that passed put it.
 */
export async function whileItRuns<T>(
  phone: Phone,
  work: () => Promise<T>,
  watch: (time: PhoneTime) => Promise<void>,
): Promise<T> {
  jest.useFakeTimers({ now: phone.state.clockMs, doNotFake: [...NOT_FAKED] });
  const fakedSetTimeout = globalThis.setTimeout;
  const fetchBefore = globalThis.fetch;
  // Timers started and timers run, requests handed to the network and requests on their
  // way, and how many timers had been started when the last request ended.
  let started = 0;
  let ran = 0;
  let requests = 0;
  let onTheirWay = 0;
  let startedAtLastAnswer = 0;
  globalThis.setTimeout = Object.assign(
    (
      callback: (...given: unknown[]) => void,
      ms?: number,
      ...given: unknown[]
    ) => {
      started += 1;
      return fakedSetTimeout(() => {
        ran += 1;
        callback(...given);
      }, ms);
    },
    fakedSetTimeout,
  ) as typeof setTimeout;
  globalThis.fetch = (async (input, init) => {
    requests += 1;
    onTheirWay += 1;
    try {
      return await fetchBefore(input, init);
    } finally {
      onTheirWay -= 1;
      startedAtLastAnswer = started;
    }
  }) as typeof fetch;
  try {
    let settled = false;
    const running = work().finally(() => {
      settled = true;
    });
    // Its failure is the caller's to see, once `watch` is done.
    running.catch(() => undefined);
    // A request a test never answers stays on its way until the phone gives it up; the
    // phone waits on its timer then.
    const atRest = () =>
      settled ||
      (onTheirWay <= (holder.snapshotsOpen ?? 0) &&
        started > startedAtLastAnswer);
    const comes = async (holds: () => boolean, what: string) => {
      // The machine's own time, which the phone's faked clock does not move.
      const since = performance.now();
      while (!holds()) {
        if (performance.now() - since >= NEVER_CAME_MS) {
          throw new Error(`Never came: ${what}`);
        }
        await really(2);
      }
    };
    await watch({
      pass: async (ms) => {
        const [ranBefore, requestsBefore] = [ran, requests];
        jest.advanceTimersByTime(ms);
        // No timer was due: nothing of the phone ran, so there is nothing to wait for.
        if (ran === ranBefore) return;
        await comes(
          () => settled || requests > requestsBefore,
          'a request or the end, after a timer ran',
        );
        await comes(atRest, 'the phone to wait or to end');
      },
      until: async (holds, what) => {
        await comes(holds, what);
        await comes(atRest, 'the phone to wait or to end');
      },
      ended: () => settled,
    });
    return await running;
  } finally {
    globalThis.fetch = fetchBefore;
    globalThis.setTimeout = fakedSetTimeout;
    phone.state.clockMs = Date.now();
    jest.useFakeTimers({
      now: phone.state.clockMs,
      doNotFake: [...NOT_FAKED, 'setTimeout', 'clearTimeout'],
    });
  }
}

// Phones

/**
 * The new phone: the app with its own personal data, no group, registered, at NOW. Unless
 * said otherwise it is a member device of Brisbane on the API and has Brisbane's key of
 * key epoch 1. The requests this took are before the mark it resolves with.
 */
export async function newcomer(
  setup: Setup,
  {
    member = true,
    key = true,
    name = 'newcomer',
  }: { member?: boolean; key?: boolean; name?: string } = {},
): Promise<Phone> {
  const started = await newPhone(name);
  const { saveLocalName } = jest.requireActual<
    typeof import('../../src/shell/identity')
  >('../../src/shell/identity');
  await saveLocalName(started.database, 'Riley');
  const phone: Phone = {
    ...started,
    identity: { ...started.identity, name: 'Riley' },
    brisbane: setup.brisbane,
    tokyo: setup.tokyo,
  };
  setClock(phone, NOW);
  // Its first request makes and registers its device identity; it is no member device yet.
  await send(phone, 'GET', `/groups/${setup.brisbane}/events?after=0`);
  if (member) await join(phone, setup.brisbane);
  if (key) giveKey(phone, setup.brisbane, 1, setup.key);
  return phone;
}

/** Makes the phone a member device of the group on the API, as approving it will (#141). */
export async function join(phone: Phone, groupId: string) {
  await addMemberDevice(apiSql(), { groupId, deviceId: await deviceId(phone) });
}

/** Uploads a snapshot of the phone's shared ledger for a phone or a device ID, as the app does. */
export async function sendSnapshot(
  phone: Phone,
  recipient: Phone | string,
  groupId = phone.brisbane,
): Promise<SendSnapshotResult> {
  const to =
    typeof recipient === 'string' ? recipient : await deviceId(recipient);
  setClock(phone, phone.state.clockMs);
  return phone.sync.sendSnapshot(phone.database, {
    apiUrl: apiUrl(),
    groupId,
    deviceId: to,
  });
}

/** Fetches the snapshot the group stores for the phone and takes it in, as the app does. */
export async function takeSnapshot(
  phone: Phone,
  groupId = phone.brisbane,
): Promise<TakeSnapshotResult> {
  setClock(phone, phone.state.clockMs);
  return phone.sync.takeSnapshot(phone.database, {
    apiUrl: apiUrl(),
    groupId,
  });
}

/** Uploads a snapshot that must upload, and resolves with its ID and the sequence number it covers. */
export async function sentSnapshot(
  phone: Phone,
  recipient: Phone | string,
  groupId = phone.brisbane,
) {
  const result = await sendSnapshot(phone, recipient, groupId);
  if (result.outcome !== 'uploaded') {
    throw new Error(`The snapshot was not uploaded: ${result.outcome}`);
  }
  return result;
}

// What the phones sent

/** A chunk as a phone uploaded it. */
export interface UploadedChunk {
  groupId: string;
  snapshotId: string;
  index: number;
  /** The device ID the request is signed as. */
  by: string | null;
  /** What the body says the snapshot is. */
  deviceId: string;
  epoch: number;
  sequence: number;
  count: number;
  content: Uint8Array;
  reached: boolean;
  status?: number;
}

const snapshotRequest = (request: Sent) =>
  SNAPSHOT_PATH.test(request.path) || CHUNK_PATH.test(request.path);

/** The snapshot API's requests that were handed to the network since `from`, in order: method and path. */
export const snapshotRequests = (from = 0) =>
  sent()
    .slice(from)
    .filter(snapshotRequest)
    .map((request) => `${request.method} ${request.path}`);

/** The chunks uploaded since `from`, in the order their requests were sent. */
export function uploadedChunks(from = 0): UploadedChunk[] {
  return sent()
    .slice(from)
    .filter(
      (request) => request.method === 'PUT' && CHUNK_PATH.test(request.path),
    )
    .map((request) => {
      const [, , groupId, , snapshotId, , index] = request.path.split('/');
      const body = JSON.parse(Buffer.from(request.body).toString('utf8')) as {
        deviceId: string;
        epoch: number;
        sequence: number;
        count: number;
        content: string;
      };
      return {
        groupId,
        snapshotId,
        index: Number(index),
        by: request.deviceId,
        ...body,
        content: fromHex(body.content),
        reached: request.reached,
        status: request.status,
      };
    });
}

/** The chunk indexes the phone asked the API for since `from`, in order, after `ask` for the request that asks. */
export const downloadsOf = (from = 0) =>
  sent()
    .slice(from)
    .filter((request) => request.method === 'GET' && snapshotRequest(request))
    .map((request) => CHUNK_PATH.exec(request.path)?.[1] ?? 'ask');

// Chunks, as a phone running other code would make and read them

export interface Envelope {
  groupId: string;
  snapshotId: string;
  /** The device that uploads the snapshot. */
  deviceId: string;
  epoch: number;
  count: number;
}

/** The associated data of a chunk (SYNC-116.1): seven lines of ASCII joined by line feeds. */
export const associatedData = (envelope: Envelope, index: number | string) =>
  utf8(
    [
      'shared-expense/snapshot/v1',
      envelope.groupId,
      envelope.snapshotId,
      envelope.deviceId,
      String(envelope.epoch),
      String(index),
      String(envelope.count),
    ].join('\n'),
  );

/** A chunk's plaintext under `key` and these associated data; undefined when it does not open. */
export function opensWith(
  key: Uint8Array,
  data: Uint8Array,
  content: Uint8Array,
): Uint8Array | undefined {
  const result = decrypt({ key, ciphertext: content, associatedData: data });
  return result.ok ? result.plaintext : undefined;
}

/** The plaintext of the chunks, each opened with its own index, joined in order; undefined when one does not open. */
export function joined(
  key: Uint8Array,
  envelope: Envelope,
  chunks: readonly Uint8Array[],
): Uint8Array | undefined {
  const pieces: Uint8Array[] = [];
  for (const [index, chunk] of chunks.entries()) {
    const piece = opensWith(key, associatedData(envelope, index), chunk);
    if (!piece) return undefined;
    pieces.push(piece);
  }
  return new Uint8Array(Buffer.concat(pieces));
}

/** A snapshot the API stores for a phone, as that phone gets it: what the API says of it, and its chunks. */
export interface Fetched extends Envelope {
  sequence: number;
  chunks: Uint8Array[];
}

/** What the API stores for `recipient` in the group, fetched as that phone; undefined when it says there is none. */
export async function fetched(
  recipient: Phone,
  groupId = recipient.brisbane,
): Promise<Fetched | undefined> {
  const asked = await send(recipient, 'GET', snapshotPath(groupId));
  if (asked.status === 404) return undefined;
  if (asked.status !== 200) {
    throw new Error(`Asking for the snapshot got ${asked.status}`);
  }
  const said = asked.body as {
    snapshotId: string;
    deviceId: string;
    epoch: number;
    sequence: number;
    count: number;
  };
  const chunks: Uint8Array[] = [];
  for (let index = 0; index < said.count; index += 1) {
    const answer = await send(
      recipient,
      'GET',
      chunkPath(groupId, said.snapshotId, index),
    );
    if (answer.status !== 200) {
      throw new Error(`Downloading chunk ${index} got ${answer.status}`);
    }
    chunks.push(fromHex((answer.body as { content: string }).content));
  }
  return { groupId, ...said, chunks };
}

/** The content of the snapshot the API stores for `recipient`, opened with `key`. */
export async function contentFor(
  recipient: Phone,
  key: Uint8Array,
  groupId = recipient.brisbane,
): Promise<SyncSnapshot> {
  const snapshot = await fetched(recipient, groupId);
  if (!snapshot) throw new Error('The API stores no snapshot for the phone');
  const plaintext = joined(key, snapshot, snapshot.chunks);
  if (!plaintext) throw new Error('The snapshot does not open');
  return JSON.parse(Buffer.from(plaintext).toString('utf8')) as SyncSnapshot;
}

/** The snapshot's records in one order, whatever order the snapshot holds them in. */
export const sorted = (records: readonly SyncSnapshotRecord[]) =>
  [...records].sort((a, b) => {
    const [left, right] = [`${a.type}/${a.id}`, `${b.type}/${b.id}`];
    return Number(left > right) - Number(left < right);
  });

/** The record of a snapshot with this type whose unit `unit` holds `value`. */
export const recordWith = (
  snapshot: SyncSnapshot,
  type: SyncSnapshotRecord['type'],
  unit: string,
  value: unknown,
) =>
  snapshot.records.find(
    (record) =>
      record.type === type &&
      JSON.stringify(
        (record.units as Record<string, { value: unknown } | undefined>)[unit]
          ?.value,
      ) === JSON.stringify(value),
  );

export interface Planted {
  snapshotId: string;
  chunks: Uint8Array[];
}

/** The sequence number a content says it covers, when it says one the API takes. */
function coveredBy(content: unknown): number {
  const covered = Object(content) as { sequence?: unknown };
  return Number.isSafeInteger(covered.sequence) && Number(covered.sequence) >= 0
    ? Number(covered.sequence)
    : 0;
}

/** Where `withForgedStamp` puts its stamp. */
export type ForgedPlace = 'name unit' | 'creation stamp' | 'tombstone';

/**
 * `content` with one stamp another device than the maker's phone could have written: the
 * stamp of the group's name, the creation stamp of its first category that is not
 * Uncategorized, or the stamp of a tombstone that this category has in place of its units.
 */
export function withForgedStamp(
  content: SyncSnapshot,
  place: ForgedPlace,
  stamp: SyncSnapshotRecord['created'],
): SyncSnapshot {
  const category = content.records.find(
    (record) =>
      record.type === 'category' && record.id !== content.uncategorized,
  );
  if (!category) throw new Error('the snapshot holds no category');
  // Changing creation or replacing the row by a tombstone leaves no initial
  // name to attest. Keep the fixture valid apart from the stamp under test.
  const ids = (
    content as SyncSnapshot & { defaultCategoryIds?: readonly string[] }
  ).defaultCategoryIds;
  return {
    ...content,
    ...(ids && place !== 'name unit'
      ? { defaultCategoryIds: ids.filter((id) => id !== category.id) }
      : {}),
    records: content.records.map((record): SyncSnapshotRecord => {
      if (place === 'name unit' && record.type === 'group')
        return {
          ...record,
          units: { ...record.units, name: { ...record.units.name!, stamp } },
        };
      if (place === 'creation stamp' && record === category)
        return { ...record, created: stamp };
      if (place === 'tombstone' && record === category)
        return { ...record, units: {}, deleted: stamp };
      return record;
    }),
  };
}

/**
 * Uploads a snapshot a test wrote itself, signed by `by` for `recipient`: `content` as
 * JSON, or the bytes themselves, cut into pieces of `piece` bytes and sealed with `key`.
 * `spoil` may change the sealed chunks, and `seal` what a chunk is sealed with. The API is
 * told the sequence number the content says it covers, as a phone that makes a snapshot
 * tells it (SYNC-478.1), or 0 when the content says none, unless `sequence` is given.
 */
export async function plant(
  by: Phone,
  recipient: Phone,
  key: Uint8Array,
  content: unknown,
  {
    groupId = by.brisbane,
    epoch = 1,
    sequence = coveredBy(content),
    piece = PIECE,
    seal = (envelope: Envelope, index: number) =>
      associatedData(envelope, index),
    spoil = (chunks: Uint8Array[]) => chunks,
  }: {
    groupId?: string;
    epoch?: number;
    sequence?: number;
    piece?: number;
    seal?: (envelope: Envelope, index: number) => Uint8Array;
    spoil?: (chunks: Uint8Array[]) => Uint8Array[];
  } = {},
): Promise<Planted> {
  const plaintext =
    content instanceof Uint8Array ? content : utf8(JSON.stringify(content));
  const pieces: Uint8Array[] = [];
  for (let start = 0; start < plaintext.length; start += piece) {
    pieces.push(plaintext.subarray(start, start + piece));
  }
  const envelope: Envelope = {
    groupId,
    snapshotId: randomUUID(),
    deviceId: await deviceId(by),
    epoch,
    count: pieces.length,
  };
  const chunks = spoil(
    pieces.map((each, index) =>
      encrypt({
        key,
        nonce: new Uint8Array(randomBytes(24)),
        plaintext: each,
        associatedData: seal(envelope, index),
      }),
    ),
  );
  for (const [index, chunk] of chunks.entries()) {
    const answer = await send(
      by,
      'PUT',
      chunkPath(groupId, envelope.snapshotId, index),
      {
        deviceId: await deviceId(recipient),
        epoch,
        sequence,
        count: chunks.length,
        content: toHex(chunk),
      },
    );
    if (answer.status !== 200) {
      throw new Error(
        `The chunk was refused: ${answer.status} ${JSON.stringify(answer.body)}`,
      );
    }
  }
  return { snapshotId: envelope.snapshotId, chunks };
}

// Invites (ADR-0026)

export const WEEK = 604_800_000;

/** An invite as a phone holds it: its code, the string after the link's `#`, and its expiry. */
export interface HeldInvite {
  code: string;
  secret: string;
  expiresAtMs: number;
}

/** An invite with a code and a string of its own. */
export const newInvite = (expiresAtMs: number): HeldInvite => ({
  code: randomBytes(16).toString('base64url'),
  secret: randomBytes(32).toString('base64url'),
  expiresAtMs,
});

/** The first event of an invite, as another phone's code would write it (SYNC-80.2). */
export const inviteEvent = (
  { code, secret, expiresAtMs }: HeldInvite,
  stamp: { ms: number; counter: number; device: string },
) => ({
  version: 1,
  stamp,
  type: 'invite',
  id: code,
  units: { link: { value: { secret, expiresAtMs } } },
});

/** The invite records of a snapshot. */
export const invitesIn = (snapshot: SyncSnapshot) =>
  snapshot.records.filter((record) => record.type === 'invite');

/**
 * The invite the phone shows for the group without asking the API: the one it stores that
 * has not expired (sharing), or undefined when it stores none.
 */
export async function inviteHeld(
  phone: Phone,
  groupId = phone.brisbane,
): Promise<HeldInvite | undefined> {
  setClock(phone, phone.state.clockMs);
  const { activeInvite } = jest.requireActual<
    typeof import('../../src/sync/invites')
  >('../../src/sync/invites');
  const invite = await activeInvite(phone.database, groupId);
  return (
    invite && {
      code: invite.code,
      secret: invite.secret,
      expiresAtMs: invite.expiresAtMs,
    }
  );
}
