// The check of the rooms on Workers (ADR-0050, ADR-0052), run by `pnpm --filter api
// check:rooms`: the acceptance tests reach the Node room only, so this sends the Durable
// Object a part of the rooms' scenarios, as two phones of its own. A transfer's room
// (SHARING-369.1 to 371.1): who may connect, passing on, one chunk at a time, one size
// limit, closing, and the largest transfer. A group's room (SYNC-360.2 to 364.1,
// SHARING-390.2 and 391.1): who may connect, ping and pong, a notice to a member device
// and to a device with a request, a second connection of one device, a message that
// closes a connection, and the connections a request closes. What becomes of each
// message and notice is decided by code both rooms share, which the acceptance tests
// cover. On the way it times a sync download, and holds a deployed API to a limit
// (ADR-0064).
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { request as httpRequest, type IncomingMessage } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  DEVICES_PATH,
  TRANSFER_CHUNK_COUNT_LIMIT,
  TRANSFER_CHUNK_MAX_BYTES,
  groupSocketPath,
  inviteSocketPath,
  roomNoticeText,
  transferPath,
  transferSocketPath,
} from '@shared-expense/domain/api';
import postgres from 'postgres';
import {
  newPhone,
  signedBy,
  type Phone,
  type RequestInput,
} from '../acceptance/sharing-api';
import { WRANGLER_DEV_API, startServerCommand } from '../support/command';

const LOCAL_DATABASE_URL =
  'postgres://postgres:postgres@127.0.0.1:55432/postgres';
// The deployed API of each environment: the Worker's name in wrangler.jsonc on the
// account's workers.dev subdomain, as apps/mobile/app.json has them.
const DEPLOYED: Record<string, string> = {
  staging: 'https://shared-expense-tracker-api-staging.tomchen86.workers.dev',
  production:
    'https://shared-expense-tracker-api-production.tomchen86.workers.dev',
};
const WAIT_MS = 30_000;
// What a deployed API may take to answer one download, as the median of that many
// (ADR-0064). Three sync requests lie between a save on one phone and the other phone's
// list, which SYNC-375.1 gives 5 seconds: above this, it cannot hold. Next to its
// database a request took well under it; far from it, 2 seconds and more (#337).
const SYNC_TIMING_LIMIT_MS = 1_500;
const SYNC_TIMING_REQUESTS = 5;
const USAGE = `Usage: pnpm --filter api check:rooms <local|staging|production>

  local                Runs this checkout's Worker in Wrangler's local runtime, against
                       DATABASE_URL's PostgreSQL or the one in compose.yaml, which has
                       run the API's migrations. It needs no Cloudflare account.
  staging, production  Sends the same scenarios to that environment's deployed API, and
                       fails when a sync download takes over ${SYNC_TIMING_LIMIT_MS} ms. It needs no
                       Cloudflare credentials.`;

type Message = string | Uint8Array<ArrayBuffer>;

/** A connection to a room that keeps what it receives until the check takes it. */
class Socket {
  private readonly received: Message[] = [];
  private waiter: (() => void) | undefined;
  private ended = false;
  readonly opened: Promise<void>;

  constructor(
    private readonly socket: WebSocket,
    readonly extensions: () => string,
  ) {
    socket.binaryType = 'arraybuffer';
    this.opened = new Promise((resolve, reject) => {
      socket.addEventListener('open', () => resolve());
      socket.addEventListener('close', () =>
        reject(new Error('The upgrade was refused')),
      );
    });
    this.opened.catch(() => undefined);
    socket.addEventListener('message', (message: MessageEvent) => {
      this.received.push(
        typeof message.data === 'string'
          ? message.data
          : new Uint8Array(message.data as ArrayBuffer),
      );
      this.waiter?.();
    });
    socket.addEventListener('close', () => {
      this.ended = true;
      this.waiter?.();
    });
  }

  private async until(ready: () => boolean, otherwise: string) {
    const deadline = Date.now() + WAIT_MS;
    while (!ready()) {
      const left = deadline - Date.now();
      if (left <= 0) throw new Error(otherwise);
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, left);
        this.waiter = () => {
          clearTimeout(timer);
          resolve();
        };
      });
    }
  }

  async next(): Promise<Message> {
    await this.until(
      () => this.received.length > 0 || this.ended,
      'No message arrived in 30 s',
    );
    const message = this.received.shift();
    if (message === undefined) {
      throw new Error('The connection closed before a message arrived');
    }
    return message;
  }

  /** Resolves once the connection has closed; what arrived before it stays to be taken. */
  closed() {
    return this.until(() => this.ended, 'The connection is still open');
  }

  get unread() {
    return this.received.length;
  }

  send(message: Message) {
    this.socket.send(message);
  }

  close() {
    this.socket.close();
  }
}

/** The global WebSocket of Node, which takes the headers of the upgrade. */
const NodeWebSocket = WebSocket as unknown as new (
  url: string,
  init: { headers: Record<string, string> },
) => WebSocket;

const same = (a: Message, b: Message) =>
  typeof a === 'string' || typeof b === 'string'
    ? a === b
    : Buffer.from(a).equals(Buffer.from(b));

async function check(base: string): Promise<boolean> {
  const local = new URL(base).hostname === '127.0.0.1';
  const receiver = newPhone();
  const sender = newPhone();
  const transferId = randomBytes(32).toString('hex');
  const groupId = randomUUID();
  const code = randomBytes(16).toString('base64url');
  const socketPath = transferSocketPath(transferId);
  const sign = (phone: Phone, input: RequestInput) =>
    signedBy(phone, { ...input, timestampMs: Date.now() });

  const send = async (phone: Phone, input: RequestInput) => {
    const signed = sign(phone, input);
    const response = await fetch(new URL(signed.path, base), {
      method: signed.method,
      headers: signed.headers,
      ...(signed.body.length > 0 ? { body: signed.body } : {}),
      signal: AbortSignal.timeout(WAIT_MS),
    });
    const text = await response.text();
    if (response.status !== 200) {
      throw new Error(
        `${signed.method} ${signed.path}: HTTP ${response.status}: ${text.slice(0, 300)}`,
      );
    }
    return response.headers;
  };
  const connect = async (phone: Phone, path = socketPath) => {
    const signed = sign(phone, { path });
    const socket = new NodeWebSocket(
      new URL(path, base).href.replace(/^http/, 'ws'),
      { headers: signed.headers },
    );
    const connection = new Socket(socket, () => socket.extensions);
    await connection.opened;
    return connection;
  };
  /**
   * How the API answers an upgrade, which a WebSocket client does not show: `101`, or the
   * status and body of a refusal, and the `cf-placement` header of either (ADR-0064).
   */
  const upgradeAnswer = (
    phone: Phone,
    path = socketPath,
    extra: Record<string, string> = {},
  ) =>
    new Promise<{ answer: string; placement: string | undefined }>(
      (resolve, reject) => {
        const url = new URL(path, base);
        const outgoing = (
          url.protocol === 'https:' ? httpsRequest : httpRequest
        )(url, {
          headers: {
            Connection: 'Upgrade',
            Upgrade: 'websocket',
            'Sec-WebSocket-Version': '13',
            'Sec-WebSocket-Key': randomBytes(16).toString('base64'),
            ...extra,
            ...sign(phone, { path }).headers,
          },
          agent: false,
          timeout: WAIT_MS,
        });
        const placementOf = (response: IncomingMessage) =>
          [response.headers['cf-placement']].flat()[0];
        outgoing.on('upgrade', (response, socket) => {
          socket.destroy();
          resolve({ answer: '101', placement: placementOf(response) });
        });
        outgoing.on('response', (response) => {
          let text = '';
          response.on('data', (chunk: Buffer) => (text += chunk.toString()));
          response.on('end', () =>
            resolve({
              answer: `${response.statusCode} ${text}`,
              placement: placementOf(response),
            }),
          );
        });
        outgoing.on('timeout', () => outgoing.destroy(new Error('No answer')));
        outgoing.on('error', reject);
        outgoing.end();
      },
    );
  const expectRefusal = async (
    phone: Phone,
    expected: string,
    path = socketPath,
    extra: Record<string, string> = {},
  ) => {
    const got = (await upgradeAnswer(phone, path, extra)).answer;
    if (got !== expected) throw new Error(`Got ${got}, not ${expected}`);
  };
  const expectNext = async (
    socket: Socket,
    expected: Message,
    what: string,
  ) => {
    if (!same(await socket.next(), expected)) {
      throw new Error(`${what} did not arrive as it was sent`);
    }
  };

  let ok = true;
  let to: Socket | undefined;
  let from: Socket | undefined;
  const both = async () => {
    to = await connect(receiver);
    from = await connect(sender);
  };
  const bothClose = async () => {
    await Promise.all([to!.closed(), from!.closed()]);
  };
  const steps: [string, () => Promise<string | void>][] = [
    [
      'two phones register, and one opens a transfer',
      async () => {
        for (const phone of [receiver, sender]) {
          await send(phone, {
            method: 'POST',
            path: DEVICES_PATH,
            body: JSON.stringify({ publicKey: phone.publicKey }),
          });
        }
        await send(receiver, { method: 'PUT', path: transferPath(transferId) });
      },
    ],
    [
      'a sender is refused while no receiver is connected',
      () => expectRefusal(sender, '404 {"error":"no-transfer"}'),
    ],
    [
      'both sides connect, with no compression',
      async () => {
        await both();
        const negotiated = [to!, from!].map((socket) => socket.extensions());
        if (negotiated.every((extensions) => extensions === '')) return;
        // Wrangler's local runtime negotiates it whatever the Worker's flag says
        // (ADR-0050), so only a deployed API can show that the flag holds.
        if (!local) throw new Error(`Negotiated ${negotiated.join(', ')}`);
        return 'both sides connect (the local runtime negotiates compression despite the flag)';
      },
    ],
    [
      'a second connection of either side is refused',
      async () => {
        await expectRefusal(receiver, '409 {"error":"transfer-taken"}');
        await expectRefusal(sender, '409 {"error":"transfer-taken"}');
      },
    ],
    [
      "an upgrade that names a room's kind, seat or side in headers of its own is refused as one with none",
      async () => {
        // What the Worker tells a room in headers is the Worker's alone: a phone that sends
        // them chooses neither the kind of room nor its place in it.
        const seat = JSON.stringify({
          kind: 'member',
          deviceId: receiver.deviceId,
        });
        for (const extra of <Record<string, string>[]>[
          { 'x-room-kind': 'group', 'x-room-seat': seat },
          { 'x-room-kind': 'group' },
          { 'x-room-seat': seat },
          { 'x-room-side': 'sender' },
        ])
          await expectRefusal(
            receiver,
            '409 {"error":"transfer-taken"}',
            socketPath,
            extra,
          );
      },
    ],
    [
      'text and binary messages pass unchanged, both ways',
      async () => {
        const chunk = randomBytes(300);
        from!.send('{"type":"hello"}');
        from!.send(chunk);
        await expectNext(to!, '{"type":"hello"}', 'A text message');
        await expectNext(to!, chunk, 'A binary message');
        // After the chunk: the receiver's message is what lets the next chunk through.
        to!.send('{"type":"ready"}');
        await expectNext(from!, '{"type":"ready"}', "The receiver's message");
      },
    ],
    [
      'a second chunk before the receiver answers closes both connections',
      async () => {
        // In this order: the two connections reach the room apart from each other.
        from!.send(randomBytes(100));
        await to!.next();
        to!.send('ack');
        await from!.next();
        from!.send(randomBytes(100));
        from!.send(randomBytes(100));
        await bothClose();
        if (to!.unread !== 1) {
          throw new Error(`The receiver got ${to!.unread} more chunks, not 1`);
        }
      },
    ],
    [
      'closed connections leave both sides free, and a text over 1,024 bytes closes both',
      async () => {
        await both();
        to!.send('x'.repeat(1_025));
        await bothClose();
        if (from!.unread !== 0) throw new Error('The message was passed on');
      },
    ],
    [
      'when one side closes, the other is closed',
      async () => {
        await both();
        from!.close();
        await to!.closed();
      },
    ],
    [
      'the largest transfer',
      async () => {
        await both();
        const sent = createHash('sha256');
        const got = createHash('sha256');
        const started = Date.now();
        for (let index = 0; index < TRANSFER_CHUNK_COUNT_LIMIT; index += 1) {
          const chunk = randomBytes(TRANSFER_CHUNK_MAX_BYTES);
          sent.update(chunk);
          from!.send(chunk);
          got.update(await to!.next());
          to!.send(`{"type":"ack","index":${index}}`);
          await from!.next();
        }
        if (sent.digest('hex') !== got.digest('hex')) {
          throw new Error('The chunks did not arrive as they were sent');
        }
        to!.close();
        await from!.closed();
        const bytes = TRANSFER_CHUNK_COUNT_LIMIT * TRANSFER_CHUNK_MAX_BYTES;
        return `the largest transfer: ${TRANSFER_CHUNK_COUNT_LIMIT} chunks, ${bytes} bytes, each acknowledged, in ${Date.now() - started} ms`;
      },
    ],
  ];

  // A group's room. The receiver makes the group, as its only member device, with an
  // invite; the sender asks to join under it.
  const member = receiver;
  const applicant = sender;
  const groupPath = groupSocketPath(groupId);
  const invitePath = inviteSocketPath(code);
  const asked = randomBytes(64).toString('hex');
  let first: Socket | undefined;
  let second: Socket | undefined;
  let asking: Socket | undefined;
  const pong = async (socket: Socket, what: string) => {
    socket.send('ping');
    await expectNext(socket, 'pong', `The answer to ${what}'s ping`);
  };
  const closedAlone = async (socket: Socket, what: string) => {
    await socket.closed();
    if (socket.unread !== 0) throw new Error(`${what} got a message`);
  };
  steps.push(
    [
      "one phone makes a group with an invite, and the other is refused the group's room",
      async () => {
        await send(member, { method: 'PUT', path: `/groups/${groupId}` });
        await send(member, {
          method: 'PUT',
          path: `/groups/${groupId}/invites/${code}`,
          body: JSON.stringify({
            cursor: 0,
            card: randomBytes(64).toString('hex'),
          }),
        });
        await expectRefusal(
          applicant,
          '403 {"error":"not-a-member"}',
          groupPath,
        );
        await expectRefusal(
          applicant,
          '404 {"error":"no-request"}',
          invitePath,
        );
      },
    ],
    [
      'a sync download is answered in time',
      async () => {
        // Not a room's scenario: the one check a deploy runs as a phone also times the
        // request a sync makes most (ADR-0064), so that a deploy which made sync slow
        // fails here and not on phones. A download makes every query a sync request
        // makes, one after another, so it is slow when the Worker that asks is far from
        // its database. Only a deployed API is held to the limit: this machine's load
        // says nothing about Cloudflare.
        const times: number[] = [];
        let placement: string | null = null;
        for (let each = 0; each < SYNC_TIMING_REQUESTS; each += 1) {
          const started = performance.now();
          const headers = await send(member, {
            path: `/groups/${groupId}/events?after=0`,
          });
          times.push(Math.round(performance.now() - started));
          placement = headers.get('cf-placement');
        }
        times.sort((a, b) => a - b);
        const median = times[Math.floor(times.length / 2)];
        const measured = `${median} ms (the median of ${times.join(', ')})`;
        if (!local && median > SYNC_TIMING_LIMIT_MS) {
          throw new Error(
            `A download took ${measured}, over the limit of ${SYNC_TIMING_LIMIT_MS} ms`,
          );
        }
        // Where the Worker next to the database ran, when Cloudflare says so on an answer
        // that came through a service binding, which its documentation leaves open.
        return `a sync download is answered in ${measured}; ${local ? 'no limit holds on this machine' : `the limit is ${SYNC_TIMING_LIMIT_MS} ms`}; cf-placement: ${placement ?? 'none'}`;
      },
    ],
    [
      'an upgrade the API takes is answered where it arrived, by no placed Worker',
      async () => {
        // ADR-0063: a Worker that is placed and answers an upgrade relays every message
        // of its room through a far data center. The room's answer comes through the
        // Worker the phones reach alone (ADR-0064), so it says nothing of placement, or
        // that the Worker ran where the request arrived.
        const { answer, placement } = await upgradeAnswer(member, groupPath);
        if (answer !== '101') throw new Error(`Got ${answer}, not 101`);
        if (placement?.startsWith('remote-')) {
          throw new Error(
            `The upgrade was answered with cf-placement: ${placement}`,
          );
        }
        return `an upgrade the API takes is answered where it arrived, by no placed Worker (cf-placement: ${placement ?? 'none'})`;
      },
    ],
    [
      "a member device connects to the group's room, with no compression, and its pings are answered",
      async () => {
        first = await connect(member, groupPath);
        for (let each = 0; each < 3; each += 1) await pong(first, 'a member');
        if (first.extensions() === '') return;
        if (!local) throw new Error(`Negotiated ${first.extensions()}`);
        return "a member device connects to the group's room, and its pings are answered (the local runtime negotiates compression despite the flag)";
      },
    ],
    [
      'a request is told to the member device, and the device that asked connects',
      async () => {
        await send(applicant, {
          method: 'PUT',
          path: `/invites/${code}/request`,
          body: JSON.stringify({ request: asked }),
        });
        await expectNext(first!, roomNoticeText('requests'), 'The notice');
        asking = await connect(applicant, invitePath);
        await pong(asking, 'the device that asked');
      },
    ],
    [
      'a second connection of a device closes its first, and a message other than ping closes only its own',
      async () => {
        second = await connect(member, groupPath);
        await closedAlone(first!, 'The first connection');
        // Binary, though it says ping: the room does not answer it by itself.
        asking!.send(new TextEncoder().encode('ping'));
        await closedAlone(asking!, 'The connection that sent it');
        await pong(second, 'the second connection');
        asking = await connect(applicant, invitePath);
        asking.send('ping ');
        await closedAlone(asking, 'The connection that sent it');
        asking = await connect(applicant, invitePath);
        await pong(asking, 'the device that asked');
      },
    ],
    [
      'a rejection is told to the device that asked, whose connection it closes',
      async () => {
        const hash = createHash('sha256')
          .update(Buffer.from(asked, 'hex'))
          .digest('hex');
        await send(member, {
          method: 'DELETE',
          path: `/groups/${groupId}/requests/${applicant.deviceId}?request=${hash}`,
        });
        await expectNext(asking!, roomNoticeText('requests'), 'The notice');
        await asking!.closed();
        // The device that rejected is told nothing, and stays connected.
        await pong(second!, 'the device that rejected');
      },
    ],
    [
      'the last member device leaves, which deletes the group and closes its connection',
      async () => {
        await send(member, {
          method: 'POST',
          path: `/groups/${groupId}/leave`,
        });
        await closedAlone(second!, 'The connection of the device that left');
      },
    ],
  );
  for (const [name, action] of steps) {
    try {
      console.log(`ok    ${(await action()) ?? name}`);
    } catch (error) {
      ok = false;
      console.log(
        `FAIL  ${name}: ${error instanceof Error ? error.message : String(error)}`,
      );
      // The steps after a failure build on it.
      break;
    }
  }
  for (const socket of [to, from, first, second, asking]) socket?.close();
  await remove(base, [receiver, sender], groupId, code);
  return ok;
}

/**
 * Removes what the check's phones stored. Only a local database can be reached: on a
 * deployed API the unapproved transfer goes with the daily cleanup once it is ten minutes
 * old (SYNC-321.2), the group went when its last member device left, the code of its
 * invite stays used, as every deleted group's does (SHARING-255.1), and the two
 * registered devices stay, as any phone's does.
 */
async function remove(
  base: string,
  phones: Phone[],
  groupId: string,
  code: string,
) {
  if (new URL(base).hostname !== '127.0.0.1') {
    console.log(
      "left  two registered devices, an unapproved transfer that the daily cleanup deletes, and the used code of the deleted group's invite",
    );
    return;
  }
  const sql = postgres(process.env.DATABASE_URL ?? LOCAL_DATABASE_URL, {
    max: 1,
    onnotice: () => {},
  });
  try {
    const ids = phones.map(({ deviceId }) => deviceId);
    await sql`DELETE FROM live_transfers WHERE opened_by = ANY (${ids}::uuid[])`;
    // What a step that failed may have left of the group, which leaving deletes.
    await sql`DELETE FROM invite_join_requests WHERE code = ${code}`;
    await sql`DELETE FROM group_invites WHERE code = ${code}`;
    await sql`DELETE FROM group_members WHERE group_id = ${groupId}`;
    await sql`DELETE FROM groups WHERE id = ${groupId}`;
    await sql`DELETE FROM device_requests WHERE device_id = ANY (${ids}::uuid[])`;
    await sql`DELETE FROM device_registrations WHERE device_id = ANY (${ids}::uuid[])`;
    await sql`DELETE FROM devices WHERE id = ANY (${ids}::uuid[])`;
    console.log(
      'ok    remove the phones, the transfer and the group the check made',
    );
  } catch (error) {
    console.log(
      `FAIL  remove the phones, the transfer and the group the check made: ${String(error)}`,
    );
    process.exitCode = 1;
  } finally {
    await sql.end();
  }
}

async function main(): Promise<void> {
  const [target] = process.argv.slice(2);
  if (target !== 'local' && !(target in DEPLOYED)) {
    console.error(USAGE);
    process.exitCode = 2;
    return;
  }
  if (target !== 'local') {
    console.log(`Rooms check on ${target} (${DEPLOYED[target]})`);
    if (!(await check(DEPLOYED[target]))) process.exitCode = 1;
    return;
  }
  console.log("Rooms check on local (wrangler dev: Wrangler's local runtime)");
  // Wranglers started together collide on their default ports and state directory.
  const state = mkdtempSync(path.join(tmpdir(), 'api-rooms-check-'));
  try {
    const worker = await startServerCommand(
      'wrangler',
      [
        ...WRANGLER_DEV_API,
        ...['--ip', '127.0.0.1', '--port', '0', '--inspector-port', '0'],
        ...['--persist-to', state],
      ],
      {
        CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE:
          process.env.DATABASE_URL ?? LOCAL_DATABASE_URL,
        // The secret wrangler.jsonc requires, which `wrangler dev` reads from here.
        IP_HASH_KEY: process.env.IP_HASH_KEY ?? 'a key for the rooms check',
      },
    );
    try {
      if (!(await check(worker.url))) process.exitCode = 1;
    } finally {
      await worker.stop();
    }
  } finally {
    rmSync(state, { recursive: true, force: true });
  }
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode ||= 1;
});
