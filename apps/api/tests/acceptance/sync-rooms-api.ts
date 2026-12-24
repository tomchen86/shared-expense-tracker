import { randomBytes } from 'node:crypto';
import { request as httpRequest, type IncomingHttpHeaders } from 'node:http';
import type { Duplex } from 'node:stream';
import postgres from 'postgres';
import {
  databaseContents,
  databaseUrl,
  newNonce,
  registered,
  serverUrl,
  signedBy,
  sql,
  type Phone,
} from './sharing-api';
import {
  CODE_A,
  CODE_B,
  card,
  expectRequestAnswered,
  joinRequest,
  putInvite,
  sendRequest,
} from './sharing-invites-api';
import { threeInBrisbane } from './sharing-removal-api';
import { BRISBANE } from './sync-api';

// The tests of a group's room stand in for phones that keep a connection to it (ADR-0050;
// docs/specs/sync/spec.md, SYNC-360.2 to 364.1; docs/specs/sharing/spec.md, SHARING-390.2
// and 391.1). The paths and the notices are put together here as the specs word them, not
// with the functions the API itself uses. A test waits for a message or a close for two
// seconds at most, and never for a message not to come: where a connection must get
// nothing, the test has something else sent to it afterwards and takes that as the next.

/** The path a member device connects on; `query` follows it as it is given. */
export const groupSocket = (groupId: string, query = '') =>
  `/groups/${groupId}/socket${query}`;
/** The path a device with a request under the invite connects on. */
export const inviteSocket = (code: string, query = '') =>
  `/invites/${code}/socket${query}`;

/** The two notices a room sends, as text messages. */
export const LEDGER = '{"type":"ledger"}';
export const REQUESTS = '{"type":"requests"}';

// How long a test waits for a message, a close or the answer to an upgrade before it
// fails: long enough for a busy machine, short enough that a red test fails at once.
const WAIT_MS = 2_000;

/** The answer to an upgrade: 101, or a status and a body. */
export interface Upgrade {
  status: number;
  body: unknown;
  headers: IncomingHttpHeaders;
}

const rawSockets: Duplex[] = [];
const testSockets: RoomSocket[] = [];
const nonces: string[] = [];

/** The four fields of an upgrade `phone` signs for `path`; the nonce is kept for `storingNothingElse`. */
function signature(phone: Phone, path: string) {
  const nonce = newNonce();
  nonces.push(nonce);
  return signedBy(phone, { method: 'GET', path, nonce }).headers;
}

/**
 * Sends a WebSocket upgrade for `path` as `phone` signs it, or unsigned without a phone,
 * and resolves with the answer: a WebSocket client shows neither the status nor the body
 * of a refused upgrade. With `upgrade: false` it is a plain `GET` with the same signature.
 * A connection the API opens is closed at once. No answer resolves with status 0.
 */
export function upgradeOn(
  phone: Phone | undefined,
  path: string,
  {
    headers = {},
    upgrade = true,
  }: { headers?: Record<string, string>; upgrade?: boolean } = {},
): Promise<Upgrade> {
  const { hostname, port } = new URL(serverUrl());
  return new Promise((resolve) => {
    const outgoing = httpRequest({
      hostname,
      port,
      method: 'GET',
      path,
      headers: {
        ...(upgrade
          ? {
              Connection: 'Upgrade',
              Upgrade: 'websocket',
              'Sec-WebSocket-Version': '13',
              'Sec-WebSocket-Key': randomBytes(16).toString('base64'),
            }
          : {}),
        ...headers,
        ...(phone ? signature(phone, path) : {}),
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

/** The upgrade was refused with this status and this body. */
export function expectNotUpgraded(
  answer: Upgrade,
  status: number,
  body: unknown,
) {
  expect({ status: answer.status, body: answer.body }).toEqual({
    status,
    body,
  });
}

export type Message = string | Uint8Array;

/** The global WebSocket of Node, which takes the headers of the upgrade (the DOM's type does not). */
const NodeWebSocket = WebSocket as unknown as new (
  url: string,
  init: { headers: Record<string, string> },
) => WebSocket;

/**
 * A connection to a room, as a phone has it: it keeps each message it receives until the
 * test takes it, and fails a wait that lasts over two seconds.
 */
export class RoomSocket {
  /** Resolves with whether the API took the upgrade. */
  readonly opened: Promise<boolean>;
  private readonly socket: WebSocket;
  private readonly received: Message[] = [];
  private readonly waiters: (() => void)[] = [];
  private ended = false;

  constructor(phone: Phone, path: string) {
    this.socket = new NodeWebSocket(
      `${serverUrl().replace(/^http/, 'ws')}${path}`,
      { headers: signature(phone, path) },
    );
    this.socket.binaryType = 'arraybuffer';
    this.opened = new Promise((resolve) => {
      this.socket.addEventListener('open', () => resolve(true));
      this.socket.addEventListener('close', () => resolve(false));
    });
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

  private until(ready: () => boolean): Promise<boolean> {
    return new Promise((resolve) => {
      if (ready()) return resolve(true);
      let done = false;
      const timer = setTimeout(() => {
        done = true;
        resolve(false);
      }, WAIT_MS);
      const waiter = () => {
        if (done) return;
        if (ready()) {
          done = true;
          clearTimeout(timer);
          resolve(true);
        } else this.waiters.push(waiter);
      };
      this.waiters.push(waiter);
    });
  }

  /**
   * The next message received. When none arrives it resolves with words that say so, so
   * that the test's expectation of the message is what fails.
   */
  async next(): Promise<Message> {
    await this.until(() => this.received.length > 0 || this.ended);
    return (
      this.received.shift() ??
      (this.ended
        ? 'no message: the connection closed'
        : 'no message within 2 s')
    );
  }

  /** The next `count` messages. */
  async nextOf(count: number): Promise<Message[]> {
    const all: Message[] = [];
    for (let each = 0; each < count; each += 1) all.push(await this.next());
    return all;
  }

  /** Resolves with whether the connection closed within two seconds. */
  get closed(): Promise<boolean> {
    return this.until(() => this.ended);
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

/** Starts connecting `phone` on `path`; `opened` says whether the API took it. */
export const connect = (phone: Phone, path: string) =>
  new RoomSocket(phone, path);

/** Connects `phone` on `path`, which the API takes. */
export async function connected(
  phone: Phone,
  path: string,
): Promise<RoomSocket> {
  const socket = connect(phone, path);
  expect(await socket.opened).toBe(true);
  return socket;
}

/** `phone` connected to the group's room as a member device. */
export const asMember = (phone: Phone, groupId: string) =>
  connected(phone, groupSocket(groupId));

/** `phone` connected to the room of the invite's group as a device with a request. */
export const asApplicant = (phone: Phone, code: string) =>
  connected(phone, inviteSocket(code));

/** The room closed the connection, and it had sent it exactly `messages` that the test has not taken. */
export async function expectClosedAfter(
  socket: RoomSocket,
  messages: Message[],
) {
  expect(await socket.closed).toBe(true);
  expect(socket.unread).toEqual(messages);
}

/** The connection is still open, and an answer to a ping shows it. */
export async function expectStillOpen(socket: RoomSocket) {
  socket.sendText('ping');
  expect(await socket.next()).toBe('pong');
  expect(socket.isOpen).toBe(true);
}

/**
 * After each test in the calling scope: closes every connection a test opened, before the
 * server closes. Call it before `useSyncApi`, whose hooks run after.
 */
export function useRoomSockets() {
  beforeEach(() => {
    nonces.length = 0;
  });
  afterEach(async () => {
    for (const socket of rawSockets.splice(0)) socket.destroy();
    const open = testSockets.splice(0);
    for (const socket of open) socket.close();
    await Promise.all(open.map((socket) => socket.closed));
  });
}

// The database

/**
 * Runs `work` and checks that the database holds what it held before, apart from the
 * record the API keeps of each upgrade it accepted meanwhile (SHARING-36.1, 37.1), which
 * is the one row that holds the upgrade's nonce.
 */
export async function storingNothingElse<R>(
  work: () => Promise<R>,
): Promise<R> {
  const before = await databaseContents();
  const sentBefore = nonces.length;
  const result = await work();
  const sent = nonces.slice(sentBefore);
  const after = Object.fromEntries(
    Object.entries(await databaseContents()).map(([table, rows]) => [
      table,
      rows.filter(
        (row) => !sent.some((nonce) => row.includes(`bytes:${nonce}`)),
      ),
    ]),
  );
  expect(after).toEqual(before);
  return result;
}

/**
 * Watches the queries of every other connection to the test's database, the API's among
 * them, from a connection of its own. `seen()` resolves with when each of those
 * connections last started a query: PostgreSQL moves that time the moment a query starts.
 */
export async function watchQueries() {
  const observer = postgres(databaseUrl(), { max: 1, onnotice: () => {} });
  const seen = async () =>
    (
      await observer<{ pid: number; started: string | null }[]>`
        SELECT pid, query_start::text AS started FROM pg_stat_activity
        WHERE datname = current_database() AND pid <> pg_backend_pid()
          AND backend_type = 'client backend'
        ORDER BY pid`
    ).map(({ pid, started }) => `${pid} ${started}`);
  return { seen, end: () => observer.end() };
}

// Groups

/**
 * Brisbane with Taylor's, Casey's and Dana's phones as its member devices, key epoch 1, no
 * event, and its invite under code A, made at the API's time.
 */
export async function threeWithAnInvite() {
  const [taylor, casey, dana] = await threeInBrisbane();
  expect((await putInvite(taylor, BRISBANE, CODE_A, card())).status).toBe(200);
  return { taylor, casey, dana };
}

/**
 * A phone that is no member device sends a request for the invite under `code`, so the
 * member devices connected to its group's room are told that the requests changed.
 * Resolves with that phone and the request's content.
 */
export async function someoneAsks(code = CODE_A) {
  const phone = await registered();
  const content = joinRequest();
  expectRequestAnswered(await sendRequest(phone, code, content), code);
  return { phone, content };
}

/**
 * The same once a member device was removed or has left. That revoked the invite the group
 * had (SHARING-500.1), so Taylor's phone first makes another, with code B.
 */
export async function someoneAsksUnderANewInvite(taylor: Phone) {
  expect((await putInvite(taylor, BRISBANE, CODE_B, card())).status).toBe(200);
  return someoneAsks(CODE_B);
}

/**
 * From now on the database does not count `phone` among the group's member devices, and
 * no request told the group's room so: what the daily cleanup, or anything else that is
 * no request, leaves behind. The test's own SQL does it, as `addMember` adds one.
 */
export async function takenOutWithNoRequest(groupId: string, phone: Phone) {
  const taken = await sql()`
    DELETE FROM group_members
    WHERE group_id = ${groupId} AND device_id = ${phone.deviceId}
    RETURNING device_id`;
  expect(taken).toHaveLength(1);
}
