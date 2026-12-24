import { randomBytes } from 'node:crypto';
import { request as httpRequest, type IncomingHttpHeaders } from 'node:http';
import type { Duplex } from 'node:stream';
import {
  isFinishTransferResponse,
  isTransferExpiryResponse,
  isTransferRefusal,
  transferApprovalPath,
  transferFinishPath,
  transferPath,
  transferSocketPath,
  type UploadedEvent,
} from '@shared-expense/domain/api';
import {
  now,
  registered,
  serverUrl,
  setTime,
  signedBy,
  timesStored,
  type Answer,
  type Phone,
  type RequestInput,
} from './sharing-api';
import {
  approvalOf,
  approve as approveJoin,
  expectApproved as expectJoinApproved,
} from './sharing-decisions-api';
import {
  CODE_A,
  card,
  expectRequestAnswered,
  joinRequest,
  putInvite,
  sendRequest,
} from './sharing-invites-api';
import { threeInBrisbane } from './sharing-removal-api';
import { expectTakenOver, takeOver, takeoverOf } from './sharing-takeover-api';
import {
  BRISBANE,
  GROUP_LIMIT,
  LARGEST,
  aMinuteLater,
  call,
  event,
  events,
  expectUploaded,
  upload,
} from './sync-api';
import { snapshotOf, uploadAll as uploadSnapshot } from './sync-snapshot-api';

// The transfer tests stand in for a new phone that opens a move and an old phone that
// approves it, and for both of them in the move's room (ADR-0015, ADR-0050, ADR-0051), in
// the world of the removal tests. The paths, the bodies and the answers are put together
// here as docs/specs/sharing/spec.md words them. A message and an event are whatever bytes
// a test picks: the API never reads them.

/** The device ID of the new phone in the scenarios. */
export const NEW_PHONE = '6ba7b810-9dad-41d1-80b4-00c04fd430c8';
/** What `x-replaced` says to a device a transfer replaced. */
export const TRANSFER = 'transfer';
/** How long a transfer waits for an approval, and how long an approval lasts. */
export const TEN_MINUTES = 600_000;
export const HOUR = 3_600_000;
/** The most bytes of a text message, the fewest and the most of a binary one, and the most messages one connection sends. */
export const LARGEST_TEXT = 1_024;
export const SMALLEST_CHUNK = 41;
export const LARGEST_CHUNK = 262_144;
export const MOST_MESSAGES = 300;

export const NO_TRANSFER = { error: 'no-transfer' } as const;
export const EXPIRED = { error: 'transfer-expired' } as const;
export const USED = { error: 'transfer-used' } as const;
export const STALE = { error: 'transfer-stale' } as const;
export const TAKEN = { error: 'transfer-taken' } as const;

/** A new transfer ID: 32 random bytes as 64 lowercase hexadecimal characters. */
export const newId = () => randomBytes(32).toString('hex');

export const openPath = (id: string, query = '') =>
  `${transferPath(id)}${query}`;
export const approvalPath = (id: string, query = '') =>
  `${transferApprovalPath(id)}${query}`;
export const socketPath = (id: string, query = '') =>
  `${transferSocketPath(id)}${query}`;
export const finishPath = (id: string, query = '') =>
  `${transferFinishPath(id)}${query}`;

export interface TransferGroup {
  groupId: string;
  epoch: number;
  cursor: number;
}

/** Brisbane as an approval names it: key epoch 1 and cursor 0 unless given. */
export const brisbane = (epoch = 1, cursor = 0): TransferGroup => ({
  groupId: BRISBANE,
  epoch,
  cursor,
});

const bodyOf = (body: unknown) =>
  typeof body === 'string' || body instanceof Uint8Array
    ? body
    : JSON.stringify(body);

// Requests

/** The request that opens the transfer of this ID, with no body unless one is given. */
export const openRequest = (id: string, body?: string): RequestInput => ({
  method: 'PUT',
  path: openPath(id),
  body,
});

export const open = (phone: Phone, id: string, body?: string) =>
  call(phone, openRequest(id, body));

/** The request that approves the transfer of this ID with `body`: an object, or text as it is. */
export const approvalRequest = (id: string, body: unknown): RequestInput => ({
  method: 'POST',
  path: approvalPath(id),
  body: bodyOf(body),
});

/** Approves the transfer of this ID, naming `groups`: Brisbane at key epoch 1 and cursor 0 unless given. */
export const approve = (
  phone: Phone,
  id: string,
  groups: TransferGroup[] = [brisbane()],
) => call(phone, approvalRequest(id, { groups }));

/** Sends the approval with `body` as it is given. */
export const approveWith = (phone: Phone, id: string, body: unknown) =>
  call(phone, approvalRequest(id, body));

/** What the request that finishes a transfer carries. */
export interface Finish {
  groups: { groupId: string; events: UploadedEvent[] }[];
}

/** A finish with one new event for each of these groups: Brisbane unless given. */
export const finishOf = (...groupIds: string[]): Finish => ({
  groups: (groupIds.length > 0 ? groupIds : [BRISBANE]).map((groupId) => ({
    groupId,
    events: [event()],
  })),
});

/** The request that finishes the transfer of this ID, for `call` and `callOn`. */
export const finishRequest = (id: string, body: unknown): RequestInput => ({
  method: 'POST',
  path: finishPath(id),
  body: bodyOf(body),
});

/** Finishes the transfer of this ID with `body`: a finish, or text as it is given. */
export const finish = (phone: Phone, id: string, body: unknown) =>
  call(phone, finishRequest(id, body));

// Answers

/** The API opened the transfer at `openedAt`: it waits ten minutes for an approval. */
export function expectOpened(answer: Answer, openedAt: number) {
  expect(answer).toEqual({
    status: 200,
    body: { expiresAtMs: openedAt + TEN_MINUTES },
  });
  expect(isTransferExpiryResponse(answer.body)).toBe(true);
}

/** The API recorded the approval at `approvedAt`: the transfer can be finished for an hour. */
export function expectApproved(answer: Answer, approvedAt: number) {
  expect(answer).toEqual({
    status: 200,
    body: { expiresAtMs: approvedAt + HOUR },
  });
  expect(isTransferExpiryResponse(answer.body)).toBe(true);
}

/** The API finished the transfer, and gave each group's events these sequence numbers. */
export function expectFinished(
  answer: Answer,
  sent: Finish,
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
  'transfer-taken': 409,
  'already-a-member': 409,
  'group-full': 413,
} as const;

const OWN_REFUSALS: string[] = [
  'no-transfer',
  'transfer-expired',
  'transfer-used',
  'transfer-stale',
  'transfer-taken',
];

/** The answer, to a request or an upgrade, is this refusal under its status. */
export function expectTransferRefused(
  answer: Pick<Answer, 'status' | 'body'>,
  refusal: { error: keyof typeof STATUS },
) {
  expect({ status: answer.status, body: answer.body }).toEqual({
    status: STATUS[refusal.error],
    body: refusal,
  });
  if (OWN_REFUSALS.includes(refusal.error)) {
    expect(isTransferRefusal(answer.body)).toBe(true);
  }
}

// The connection to a transfer's room

// How long a test waits for a message, a close or the answer to an upgrade before it
// fails: long enough for a busy machine, short enough that a red test fails at once.
const WAIT_MS = 2_000;

/** The answer to an upgrade: 101 with the connection, or a status and a body. */
export interface Upgrade {
  status: number;
  body: unknown;
  headers: IncomingHttpHeaders;
}

const rawSockets: Duplex[] = [];
const testSockets: TransferSocket[] = [];

/**
 * Sends the upgrade to the transfer's room as `phone` signs it, or unsigned without a
 * phone, with `headers` beside the ones of a WebSocket upgrade, and resolves with the
 * answer: a WebSocket client shows neither the status nor the body of a refused upgrade.
 * A connection the API opens is closed at once. A request that gets no answer resolves
 * with status 0.
 */
export function upgrade(
  phone: Phone | undefined,
  id: string,
  {
    query = '',
    headers = {},
  }: { query?: string; headers?: Record<string, string> } = {},
): Promise<Upgrade> {
  const path = socketPath(id, query);
  const signed = phone ? signedBy(phone, { method: 'GET', path }).headers : {};
  const { hostname, port } = new URL(serverUrl());
  return new Promise((resolve) => {
    const outgoing = httpRequest({
      hostname,
      port,
      method: 'GET',
      path,
      headers: {
        Connection: 'Upgrade',
        Upgrade: 'websocket',
        'Sec-WebSocket-Version': '13',
        'Sec-WebSocket-Key': randomBytes(16).toString('base64'),
        ...headers,
        ...signed,
      },
      agent: false,
    });
    const timer = setTimeout(() => {
      outgoing.destroy();
      resolve({ status: 0, body: 'no answer within 2 s', headers: {} });
    }, WAIT_MS);
    outgoing.on('upgrade', (response, socket) => {
      clearTimeout(timer);
      rawSockets.push(socket);
      socket.destroy();
      resolve({ status: 101, body: '', headers: response.headers });
    });
    outgoing.on('response', (response) => {
      const chunks: Buffer[] = [];
      response.on('data', (chunk: Buffer) => chunks.push(chunk));
      response.on('end', () => {
        clearTimeout(timer);
        const text = Buffer.concat(chunks).toString();
        let body: unknown = text;
        try {
          body = JSON.parse(text);
        } catch {
          // Not JSON: the text is the body.
        }
        resolve({
          status: response.statusCode ?? 0,
          body,
          headers: response.headers,
        });
      });
    });
    outgoing.on('error', (error) => {
      clearTimeout(timer);
      resolve({ status: 0, body: `no answer: ${error.message}`, headers: {} });
    });
    outgoing.end();
  });
}

/** The upgrade was taken: the API answered 101. */
export function expectUpgraded(answer: Upgrade) {
  expect({ status: answer.status, body: answer.body }).toEqual({
    status: 101,
    body: '',
  });
}

export type Message = string | Uint8Array;

/** The global WebSocket of Node, which takes the headers of the upgrade (the DOM's type does not). */
const NodeWebSocket = WebSocket as unknown as new (
  url: string,
  init: { headers: Record<string, string> },
) => WebSocket;

/**
 * A connection to a transfer's room, as a phone has it: it keeps each message it receives
 * until the test takes it, and fails a wait that lasts over two seconds.
 */
export class TransferSocket {
  /** Resolves when the API took the upgrade; rejects when it did not. */
  readonly opened: Promise<void>;
  private readonly socket: WebSocket;
  private readonly received: Message[] = [];
  private readonly waiters: (() => void)[] = [];
  private ended = false;

  constructor(phone: Phone, id: string, headers: Record<string, string> = {}) {
    const path = socketPath(id);
    this.socket = new NodeWebSocket(
      `${serverUrl().replace(/^http/, 'ws')}${path}`,
      {
        headers: {
          ...headers,
          ...signedBy(phone, { method: 'GET', path }).headers,
        },
      },
    );
    this.socket.binaryType = 'arraybuffer';
    this.opened = new Promise((resolve, reject) => {
      this.socket.addEventListener('open', () => resolve());
      this.socket.addEventListener('close', () =>
        reject(
          new Error('the upgrade was refused: the connection did not open'),
        ),
      );
    });
    // A test that never awaits it leaves no unhandled rejection.
    this.opened.catch(() => undefined);
    this.socket.addEventListener('message', (message: MessageEvent) => {
      this.received.push(
        typeof message.data === 'string'
          ? message.data
          : new Uint8Array(message.data as ArrayBuffer),
      );
      this.wake();
    });
    this.socket.addEventListener('close', () => {
      this.ended = true;
      this.wake();
    });
    testSockets.push(this);
  }

  private wake() {
    for (const waiter of this.waiters.splice(0)) waiter();
  }

  private until(ready: () => boolean, failure: string): Promise<void> {
    return new Promise((resolve, reject) => {
      if (ready()) {
        resolve();
        return;
      }
      let done = false;
      const timer = setTimeout(() => {
        done = true;
        reject(new Error(failure));
      }, WAIT_MS);
      const waiter = () => {
        if (done) return;
        if (ready()) {
          done = true;
          clearTimeout(timer);
          resolve();
        } else this.waiters.push(waiter);
      };
      this.waiters.push(waiter);
    });
  }

  /** The next message received, or a rejection when none arrives. */
  async next(): Promise<Message> {
    await this.until(
      () => this.received.length > 0 || this.ended,
      'no message arrived within 2 s',
    );
    const message = this.received.shift();
    if (message === undefined) {
      throw new Error('no message arrived: the connection closed');
    }
    return message;
  }

  /** The next `count` messages. */
  async nextOf(count: number): Promise<Message[]> {
    const all: Message[] = [];
    for (let each = 0; each < count; each += 1) all.push(await this.next());
    return all;
  }

  /** Resolves once the connection has closed, and rejects when it is still open after two seconds. */
  get closed(): Promise<void> {
    return this.until(
      () => this.ended,
      'the connection is still open after 2 s',
    );
  }

  get isOpen(): boolean {
    return !this.ended && this.socket.readyState === WebSocket.OPEN;
  }

  /** The messages received that the test has not taken. */
  get unread(): Message[] {
    return [...this.received];
  }

  sendText(text: string) {
    this.socket.send(text);
  }

  sendBinary(bytes: Uint8Array) {
    this.socket.send(new Uint8Array(bytes));
  }

  close() {
    this.socket.close();
  }
}

/** Connects `phone` to the room of the transfer of this ID, signed as other requests are. */
export const connect = (
  phone: Phone,
  id: string,
  headers: Record<string, string> = {},
) => new TransferSocket(phone, id, headers);

/** Connects `phone` and waits until the connection is open. */
export async function connected(
  phone: Phone,
  id: string,
  headers: Record<string, string> = {},
): Promise<TransferSocket> {
  const socket = connect(phone, id, headers);
  await socket.opened;
  return socket;
}

/** `size` random bytes. */
export const bytes = (size: number) => new Uint8Array(randomBytes(size));

/** As text, as the binary message it is, or a mismatch a test shows. */
export const asBytes = (message: Message) =>
  typeof message === 'string' ? `text: ${message}` : Buffer.from(message);

/**
 * After each test in the calling scope: closes every connection to a room that a test
 * opened, before the server closes. Call it before `useSyncApi`, whose hooks run after.
 */
export function useTransferSockets() {
  afterEach(async () => {
    for (const socket of rawSockets.splice(0)) socket.destroy();
    const open = testSockets.splice(0);
    for (const socket of open) socket.close();
    await Promise.all(
      open.map((socket) => socket.closed.catch(() => undefined)),
    );
  });
}

// The database

export const bytesOf = (hex: string) => new Uint8Array(Buffer.from(hex, 'hex'));

/** How many stored values hold the transfer's ID, as text or as its 32 bytes. */
export const timesIdStored = (id: string) => timesStored(bytesOf(id));

// Groups

export interface TransferWorld {
  taylor: Phone;
  casey: Phone;
  dana: Phone;
  /** The new phone: registered, and no member device of any group. */
  fresh: Phone;
  /** The transfer ID X. */
  X: string;
  /** The API's time when the new phone opened X, or will. */
  opened: number;
}

/**
 * The scenarios' start: Brisbane with Taylor's, Casey's and Dana's phones as its member
 * devices, no event, key epoch 1; the new phone, registered; and the ID X, which nobody
 * has sent yet.
 */
export async function transferWorld(): Promise<TransferWorld> {
  const [taylor, casey, dana] = await threeInBrisbane();
  const fresh = await registered(NEW_PHONE);
  return { taylor, casey, dana, fresh, X: newId(), opened: now() };
}

/** 「新手機開始 X」, at the API's time: on top of `world`, or of a new one. */
export async function freshOpened(
  world?: TransferWorld,
): Promise<TransferWorld> {
  const start = world ?? (await transferWorld());
  const opened = now();
  expectOpened(await open(start.fresh, start.X), opened);
  return { ...start, opened };
}

/** 「Dana 同意 X」: 500 ms after the new phone opened X, naming `groups`: Brisbane unless given. */
export async function danaApproved(
  groups: TransferGroup[] = [brisbane()],
  world?: TransferWorld,
): Promise<TransferWorld> {
  const opened = await freshOpened(world);
  setTime(opened.opened + 500);
  expectApproved(
    await approve(opened.dana, opened.X, groups),
    opened.opened + 500,
  );
  return opened;
}

/**
 * 「新手機完成 X」: a second after the new phone opened X, with one event E for each group
 * Dana's phone named, which got the numbers of `sequences`.
 */
export async function freshFinished(
  groups: TransferGroup[] = [brisbane()],
  world?: TransferWorld,
  sequences: number[][] = groups.map(() => [1]),
): Promise<TransferWorld & { sent: Finish }> {
  const approved = await danaApproved(groups, world);
  const sent = finishOf(...groups.map(({ groupId }) => groupId));
  setTime(approved.opened + 1_000);
  expectFinished(
    await finish(approved.fresh, approved.X, sent),
    sent,
    sequences,
  );
  return { ...approved, sent };
}

/** A group the new phone asks to join, and the invite's code it asks under. */
export interface Asking {
  groupId?: string;
  code?: string;
  /** The group's last sequence number; none unless given. */
  last?: number;
  /** The group's key epoch, which is 1 unless given. */
  epoch?: number;
  /** Taylor's phone makes the invite first unless this is false. */
  invites?: boolean;
}

/**
 * The new phone asks to join `groupId` under `code`. Resolves with the content of the
 * request, and the card of the invite when Taylor's phone made it.
 */
export async function freshAsks(
  { taylor, fresh }: Pick<TransferWorld, 'taylor' | 'fresh'>,
  { groupId = BRISBANE, code = CODE_A, invites = true }: Asking = {},
) {
  const shown = card();
  if (invites) {
    expect((await putInvite(taylor, groupId, code, shown)).status).toBe(200);
  }
  const P = joinRequest();
  expectRequestAnswered(await sendRequest(fresh, code, P), code);
  return { P, shown };
}

/**
 * The new phone asks to join a group, and Taylor's phone approves it with one event.
 * Resolves with the approval, the snapshot that went with it and the invite's card.
 */
export async function approvedToJoin(
  world: Pick<TransferWorld, 'taylor' | 'fresh'>,
  asking: Asking = {},
) {
  const { taylor, fresh } = world;
  const { groupId = BRISBANE, last = 0, epoch = 1 } = asking;
  const { P, shown } = await freshAsks(world, asking);
  const snapshot = snapshotOf(taylor, fresh, { epoch, sequence: last });
  await uploadSnapshot(groupId, snapshot);
  const approval = approvalOf(P, snapshot, { cursor: last, epoch });
  expectJoinApproved(
    await approveJoin(taylor, groupId, fresh, approval),
    fresh,
    approval,
    [last + 1],
  );
  return { approval, snapshot, shown };
}

/**
 * The new phone asks to take over a member, and Taylor's phone approves it with one event:
 * the phones of `remove` go out, and the group moves on to the epoch after `epoch`.
 */
export async function approvedToTakeOver(
  world: Pick<TransferWorld, 'taylor' | 'fresh'>,
  phones: { remove: Phone[]; staying: Phone[] },
  asking: Asking = {},
) {
  const { taylor, fresh } = world;
  const { groupId = BRISBANE, last = 0, epoch = 1 } = asking;
  const { P, shown } = await freshAsks(world, asking);
  const snapshot = snapshotOf(taylor, fresh, { epoch, sequence: last });
  await uploadSnapshot(groupId, snapshot);
  const takeover = takeoverOf(P, snapshot, phones, {
    cursor: last,
    epoch: epoch + 1,
  });
  expectTakenOver(
    await takeOver(taylor, groupId, fresh, takeover),
    fresh,
    takeover,
    [last + 1],
  );
  return { takeover, snapshot, shown };
}

/** The new phone and Dana's phone connected to X's room, the new phone first. */
export async function bothConnected({ fresh, dana, X }: TransferWorld) {
  const receiver = await connected(fresh, X);
  const sender = await connected(dana, X);
  return { receiver, sender };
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
