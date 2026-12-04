// The check of a transfer's room on Workers (ADR-0050), run by `pnpm --filter api
// check:rooms`: the acceptance tests reach the Node room only, so this sends the Durable
// Object a part of the room's scenarios (SHARING-369.1 to 371.1), as two phones of its
// own: who may connect, passing on, one chunk at a time, one size limit, closing, and the
// largest transfer. What becomes of each message is decided by code both rooms share,
// which the acceptance tests cover.
import { createHash, randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  DEVICES_PATH,
  TRANSFER_CHUNK_COUNT_LIMIT,
  TRANSFER_CHUNK_MAX_BYTES,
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
import { startServerCommand } from '../support/command';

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
const USAGE = `Usage: pnpm --filter api check:rooms <local|staging|production>

  local                Runs this checkout's Worker in Wrangler's local runtime, against
                       DATABASE_URL's PostgreSQL or the one in compose.yaml, which has
                       run the API's migrations. It needs no Cloudflare account.
  staging, production  Sends the same scenarios to that environment's deployed API. It
                       needs no Cloudflare credentials.`;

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
  };
  const connect = async (phone: Phone) => {
    const signed = sign(phone, { path: socketPath });
    const socket = new NodeWebSocket(
      new URL(socketPath, base).href.replace(/^http/, 'ws'),
      { headers: signed.headers },
    );
    const connection = new Socket(socket, () => socket.extensions);
    await connection.opened;
    return connection;
  };
  /** The status and body of an upgrade the API refuses: a WebSocket client shows neither. */
  const refusal = (phone: Phone) =>
    new Promise<string>((resolve, reject) => {
      const url = new URL(socketPath, base);
      const outgoing = (url.protocol === 'https:' ? httpsRequest : httpRequest)(
        url,
        {
          headers: {
            Connection: 'Upgrade',
            Upgrade: 'websocket',
            'Sec-WebSocket-Version': '13',
            'Sec-WebSocket-Key': randomBytes(16).toString('base64'),
            ...sign(phone, { path: socketPath }).headers,
          },
          agent: false,
          timeout: WAIT_MS,
        },
      );
      outgoing.on('upgrade', (_, socket) => {
        socket.destroy();
        resolve('101');
      });
      outgoing.on('response', (response) => {
        let text = '';
        response.on('data', (chunk: Buffer) => (text += chunk.toString()));
        response.on('end', () => resolve(`${response.statusCode} ${text}`));
      });
      outgoing.on('timeout', () => outgoing.destroy(new Error('No answer')));
      outgoing.on('error', reject);
      outgoing.end();
    });
  const expectRefusal = async (phone: Phone, expected: string) => {
    const got = await refusal(phone);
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
  to?.close();
  from?.close();
  await remove(base, [receiver, sender]);
  return ok;
}

/**
 * Removes what the check's phones stored. Only a local database can be reached: on a
 * deployed API the unapproved transfer goes with the daily cleanup once it is ten minutes
 * old (SYNC-321.2), and the two registered devices stay, as any phone's does.
 */
async function remove(base: string, phones: Phone[]) {
  if (new URL(base).hostname !== '127.0.0.1') {
    console.log(
      'left  two registered devices, and an unapproved transfer that the daily cleanup deletes',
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
    await sql`DELETE FROM device_requests WHERE device_id = ANY (${ids}::uuid[])`;
    await sql`DELETE FROM device_registrations WHERE device_id = ANY (${ids}::uuid[])`;
    await sql`DELETE FROM devices WHERE id = ANY (${ids}::uuid[])`;
    console.log('ok    remove the phones and the transfer the check made');
  } catch (error) {
    console.log(
      `FAIL  remove the phones and the transfer the check made: ${String(error)}`,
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
        'dev',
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
