import { createHash, randomBytes } from 'node:crypto';
import {
  isFinishTransferResponse,
  isTransferChunkResponse,
  isTransferChunkStoredResponse,
  isTransferRefusal,
  isTransferResponse,
  type UploadedEvent,
} from '@shared-expense/domain/api';
import {
  now,
  registered,
  setTime,
  timesStored,
  T,
  type Answer,
  type Phone,
  type RequestInput,
} from './sharing-api';
import { threeInBrisbane } from './sharing-removal-api';
import {
  BRISBANE,
  GROUP_LIMIT,
  LARGEST,
  aMinuteLater,
  call,
  event,
  events,
  expectUploaded,
  hexOf,
  upload,
} from './sync-api';

// The transfer tests stand in for an old phone that parks its bundle on the API and a new
// phone that fetches it and takes the old one's place in every group (ADR-0015,
// ADR-0048), in the world of the removal tests. The paths, the bodies and the answers are
// put together here as docs/specs/sharing/spec.md words them. A token, a chunk and an
// event are whatever bytes a test picks: the API never reads them.

/** The device ID of the new phone in the scenarios. */
export const NEW_PHONE = '6ba7b810-9dad-41d1-80b4-00c04fd430c8';
/** What `x-replaced` says to a device a transfer replaced. */
export const TRANSFER = 'transfer';
/** How long a transfer lasts: an hour. */
export const HOUR = 3_600_000;
/** The most chunks a transfer has, and the fewest and the most bytes of one. */
export const MOST_CHUNKS = 256;
export const SMALLEST_CHUNK = 41;
export const LARGEST_CHUNK = 262_144;
/** How many times within an hour a device is told "no such transfer" before it is stopped. */
export const MOST_GUESSES = 10;

export const NO_TRANSFER = { error: 'no-transfer' } as const;
export const EXPIRED = { error: 'transfer-expired' } as const;
export const USED = { error: 'transfer-used' } as const;
export const STALE = { error: 'transfer-stale' } as const;
export const tooManyGuesses = (retryAfterMs: number) =>
  ({ error: 'too-many-guesses', retryAfterMs }) as const;

/** The transfer ID of a token: its SHA-256, as 64 lowercase hexadecimal characters. */
export const idOf = (token: Uint8Array) =>
  createHash('sha256').update(token).digest('hex');

/** The ID of a transfer nobody started. */
export const unknownId = () => idOf(randomBytes(32));

export const transferPath = (id: string, query = '') =>
  `/transfers/${id}${query}`;
/** The path of one chunk; `index` is written into it as it is given. */
export const chunkPath = (id: string, index: number | string, query = '') =>
  `/transfers/${id}/chunks/${index}${query}`;
export const finishPath = (id: string, query = '') =>
  `/transfers/${id}/finish${query}`;

export interface TransferGroup {
  groupId: string;
  epoch: number;
  cursor: number;
}

/** A transfer a test uploads: what every one of its chunks' requests says, and its chunks. */
export interface Transfer {
  token: Uint8Array;
  id: string;
  /** The phone that starts it. */
  by: Phone;
  count: number;
  groups: TransferGroup[];
  chunks: Uint8Array[];
}

/** Brisbane as a transfer names it: key epoch 1 and cursor 0 unless given. */
export const brisbane = (epoch = 1, cursor = 0): TransferGroup => ({
  groupId: BRISBANE,
  epoch,
  cursor,
});

/**
 * A transfer `by` starts under a new random token: Brisbane at key epoch 1 and cursor 0,
 * in chunks of 300 and of 100 random bytes, unless given.
 */
export function transferOf(
  by: Phone,
  {
    groups = [brisbane()],
    sizes = [300, 100],
    count = sizes.length,
  }: { groups?: TransferGroup[]; sizes?: number[]; count?: number } = {},
): Transfer {
  const token = new Uint8Array(randomBytes(32));
  return {
    token,
    id: idOf(token),
    by,
    count,
    groups,
    chunks: sizes.map((size) => new Uint8Array(randomBytes(size))),
  };
}

/** What the upload of a transfer's chunk carries, with whatever a test changes. */
export const chunkBody = (
  transfer: Transfer,
  index: number,
  changes: Record<string, unknown> = {},
) => ({
  count: transfer.count,
  groups: transfer.groups,
  content: hexOf(transfer.chunks[index] ?? new Uint8Array(randomBytes(200))),
  ...changes,
});

/** Uploads a body as it is given to a chunk's path, signed by `phone`. */
export const putChunk = (
  phone: Phone,
  id: string,
  index: number | string,
  body: Uint8Array | string,
  headers: Record<string, string> = {},
) => call(phone, { method: 'PUT', path: chunkPath(id, index), body }, headers);

/**
 * Uploads one chunk of a transfer, signed by the phone that starts it unless `as` gives
 * another, with whatever `changes` put in the body in place of the transfer's own.
 */
export const uploadChunk = (
  transfer: Transfer,
  index: number,
  changes: Record<string, unknown> = {},
  as: Phone = transfer.by,
) =>
  putChunk(
    as,
    transfer.id,
    index,
    JSON.stringify(chunkBody(transfer, index, changes)),
  );

/** The API stored the chunk, or had it: the transfer expires at `expiresAtMs`. */
export function expectStored(
  answer: Answer,
  index: number,
  expiresAtMs: number,
) {
  expect(answer).toEqual({ status: 200, body: { index, expiresAtMs } });
  expect(isTransferChunkStoredResponse(answer.body)).toBe(true);
}

/**
 * Uploads every chunk of a transfer in order at the API's time, which is when it starts,
 * and checks that each is answered as stored.
 */
export async function uploadAll(transfer: Transfer) {
  const expiresAtMs = now() + HOUR;
  for (let index = 0; index < transfer.chunks.length; index += 1) {
    expectStored(await uploadChunk(transfer, index), index, expiresAtMs);
  }
}

/** Asks for the transfer. */
export const askFor = (phone: Phone, id: string) =>
  call(phone, { path: transferPath(id) });

/** Downloads one chunk; `index` is written into the path as it is given. */
export const downloadChunk = (
  phone: Phone,
  id: string,
  index: number | string,
) => call(phone, { path: chunkPath(id, index) });

/** The API has the transfer, complete, in this many chunks. */
export function expectWaiting(answer: Answer, count: number) {
  expect(answer).toEqual({ status: 200, body: { count } });
  expect(isTransferResponse(answer.body)).toBe(true);
}

export function expectChunk(answer: Answer, content: Uint8Array) {
  expect(answer).toEqual({ status: 200, body: { content: hexOf(content) } });
  expect(isTransferChunkResponse(answer.body)).toBe(true);
}

/** What the request that finishes a transfer carries. */
export interface Finish {
  token: string;
  groups: { groupId: string; events: UploadedEvent[] }[];
}

/** The request body that finishes `transfer`: its token, and one new event for each of its groups, unless given. */
export const finishOf = (
  transfer: Pick<Transfer, 'token' | 'groups'>,
  changes: Partial<Finish> = {},
): Finish => ({
  token: hexOf(transfer.token),
  groups: transfer.groups.map(({ groupId }) => ({
    groupId,
    events: [event()],
  })),
  ...changes,
});

/** The request that finishes the transfer of this ID, for `call` and `callOn`. */
export const finishRequest = (id: string, body: unknown): RequestInput => ({
  method: 'POST',
  path: finishPath(id),
  body:
    typeof body === 'string' || body instanceof Uint8Array
      ? body
      : JSON.stringify(body),
});

/** Finishes the transfer of this ID with `body`: a finish, or bytes or text as they are given. */
export const finish = (phone: Phone, id: string, body: unknown) =>
  call(phone, finishRequest(id, body));

/** The API finished the transfer, and gave each group's events these sequence numbers. */
export function expectFinished(
  answer: Answer,
  sent: Pick<Finish, 'groups'>,
  sequences: number[][],
) {
  expect(answer).toEqual({
    status: 200,
    body: {
      groups: sent.groups.map(({ groupId, events: carried }, group) => ({
        groupId,
        events: carried.map(({ id }, index) => ({
          id,
          sequence: sequences[group][index],
        })),
      })),
    },
  });
  expect(isFinishTransferResponse(answer.body)).toBe(true);
}

const STATUS = {
  request: 400,
  'no-transfer': 404,
  'transfer-expired': 410,
  'transfer-used': 409,
  'transfer-stale': 409,
  'too-many-guesses': 429,
  'already-a-member': 409,
  'group-full': 413,
} as const;

const OWN_REFUSALS: string[] = [
  'no-transfer',
  'transfer-expired',
  'transfer-used',
  'transfer-stale',
  'too-many-guesses',
];

/** The answer is this refusal, under its status. */
export function expectTransferRefused(
  answer: Answer,
  refusal: { error: keyof typeof STATUS },
) {
  expect(answer).toEqual({ status: STATUS[refusal.error], body: refusal });
  if (OWN_REFUSALS.includes(refusal.error)) {
    expect(isTransferRefusal(answer.body)).toBe(true);
  }
}

// The database

export const bytesOf = (hex: string) => new Uint8Array(Buffer.from(hex, 'hex'));

/** How many of the transfer's chunks the database holds, in any writing of their bytes. */
export async function chunksStored(transfer: Transfer): Promise<number> {
  let stored = 0;
  for (const chunk of transfer.chunks) stored += await timesStored(chunk);
  return stored;
}

/** How many stored values hold the transfer's ID, as text or as its 32 bytes. */
export const timesIdStored = (id: string) => timesStored(bytesOf(id));

// Groups

export interface TransferWorld {
  taylor: Phone;
  casey: Phone;
  dana: Phone;
  /** The new phone: registered, and no member device of any group. */
  fresh: Phone;
  /** The transfer X of Dana's phone, which nobody has sent yet. */
  X: Transfer;
}

/**
 * The scenarios' start: Brisbane with Taylor's, Casey's and Dana's phones as its member
 * devices, no event, key epoch 1; the new phone, registered; and the transfer X that
 * Dana's phone is about to start.
 */
export async function danaAboutToMove(
  transfer: Parameters<typeof transferOf>[1] = {},
): Promise<TransferWorld> {
  const [taylor, casey, dana] = await threeInBrisbane();
  const fresh = await registered(NEW_PHONE);
  return { taylor, casey, dana, fresh, X: transferOf(dana, transfer) };
}

/** The same once Dana's phone has uploaded X, at the API's time. */
export async function danaUploaded(
  transfer: Parameters<typeof transferOf>[1] = {},
): Promise<TransferWorld> {
  const world = await danaAboutToMove(transfer);
  await uploadAll(world.X);
  return world;
}

/**
 * The same once the new phone has finished X a second after T, with one event E for
 * Brisbane, which got the number after `last`.
 */
export async function freshFinished(
  transfer: Parameters<typeof transferOf>[1] = {},
  last = 0,
): Promise<TransferWorld & { sent: Finish }> {
  const world = await danaUploaded(transfer);
  const sent = finishOf(world.X);
  setTime(T + 1_000);
  expectFinished(await finish(world.fresh, world.X.id, sent), sent, [
    [last + 1],
  ]);
  return { ...world, sent };
}

/**
 * Fills a group's events to `room` bytes short of its limit with events of `phone`, in a
 * group that has none yet: 159 of 65,536 bytes and one more. Resolves with the group's
 * last sequence number. The API's time is two minutes later afterwards.
 */
export async function fillGroup(
  phone: Phone,
  groupId: string,
  room = 0,
): Promise<number> {
  let stored = 0;
  for (const count of [...Array.from({ length: 22 }, () => 7), 5]) {
    const sent = events(count, LARGEST);
    expectUploaded(
      await upload(phone, groupId, sent),
      sent,
      sent.map((_, index) => stored + index + 1),
    );
    stored += count;
  }
  aMinuteLater();
  const last = [event(GROUP_LIMIT - stored * LARGEST - room)];
  expectUploaded(await upload(phone, groupId, last), last, [stored + 1]);
  aMinuteLater();
  return stored + 1;
}
