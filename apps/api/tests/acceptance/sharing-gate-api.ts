import {
  connect as connectTo,
  createServer,
  type AddressInfo,
  type Socket,
} from 'node:net';
import postgres from 'postgres';
import { app, type AppEnv, type Rooms } from '../../src/app';
import {
  ROOMY_USAGE,
  databaseUrl,
  type Answer,
  type SentRequest,
} from './sharing-api';

// A gate holds one request's turns on the database back while something else runs (#454).
// The request goes to the app as an entry file hands it over, with a database client of one
// connection that reaches the test's database through a listener of the test's own. The
// listener passes every byte on as it is and reads none: closed, it keeps what the
// connection writes until it is opened, also inside a transaction. A test opens it once the
// other work has ended, or once PostgreSQL says that another connection to the test's
// database waits for the gated one. Nothing waits for a time to pass.

/** How long a gate waits for the other work to end or to wait before the test fails. */
const WAIT_MS = 2_000;

export interface Gate {
  /** The client of one connection, which reaches the database through the gate. */
  readonly sql: postgres.Sql;
  /** Resolves when the gate first holds a write back. */
  readonly held: Promise<void>;
  /** How many queries the request submitted on this connection. */
  queries(): number;
  /** From now on the gate holds back what the connection writes. */
  close(): void;
  /** The gate closes by itself before the query of this number, counted from 0. */
  closeBefore(write: number): void;
  /** Lets through what the gate held back, in order, and what the connection writes next. */
  open(): void;
  /** Whether another connection to the test's database waits for the gated one. */
  blocksAnother(): Promise<boolean>;
  /** Opens the gate, and closes the client and the gate's own connections. */
  end(): Promise<void>;
}

const gates: Gate[] = [];

/**
 * After each test in the calling scope: ends every gate a test left, before the database
 * is dropped. Call it before `useSharingApi` or `useSyncApi`, whose hooks run after.
 */
export function useGates() {
  afterEach(async () => {
    for (const gate of gates.splice(0)) await gate.end();
  });
}

export async function gatedClient(): Promise<Gate> {
  const target = new URL(databaseUrl());
  const sockets = new Set<Socket>();
  let waiting: (() => void)[] | undefined;
  let closeAt = Infinity;
  let counted = 0;
  let reached!: () => void;
  const held = new Promise<void>((resolve) => {
    reached = resolve;
  });
  const listener = createServer((near) => {
    const far = connectTo(Number(target.port || 5432), target.hostname);
    for (const socket of [near, far]) {
      socket.setNoDelay(true);
      sockets.add(socket);
      socket.on('error', () => undefined);
    }
    near.on('close', () => far.destroy());
    far.on('close', () => near.destroy());
    far.on('data', (chunk: Buffer) => near.write(chunk));
    near.on('data', (chunk: Buffer) => {
      if (!waiting) {
        far.write(chunk);
        return;
      }
      waiting.push(() => far.write(chunk));
      reached();
    });
  });
  await new Promise<void>((resolve, reject) => {
    listener.once('error', reject);
    listener.listen(0, '127.0.0.1', resolve);
  });
  const through = new URL(target.href);
  through.hostname = '127.0.0.1';
  through.port = String((listener.address() as AddressInfo).port);
  const options = { max: 1, fetch_types: false, onnotice: () => undefined };
  // Count query submissions before the driver sends them. TCP can split one
  // write into several chunks or combine writes. Do not inspect SQL or values.
  const sql = postgres(through.href, {
    ...options,
    debug: () => {
      if (counted++ === closeAt) waiting ??= [];
    },
  });
  const observer = postgres(target.href, options);
  let pid = 0;
  let ended = false;
  const open = () => {
    closeAt = Infinity;
    const kept = waiting ?? [];
    waiting = undefined;
    for (const write of kept) write();
  };
  const gate: Gate = {
    sql,
    held,
    queries: () => counted,
    close: () => {
      waiting ??= [];
    },
    closeBefore: (write) => {
      closeAt = write;
    },
    open,
    blocksAnother: async () => {
      const [{ blocked }] = await observer<{ blocked: boolean }[]>`
        SELECT EXISTS (
          SELECT FROM pg_stat_activity
          WHERE datname = current_database()
            AND ${pid}::integer = ANY (pg_blocking_pids(pid))
        ) AS blocked`;
      return blocked;
    },
    end: async () => {
      if (ended) return;
      ended = true;
      open();
      try {
        await Promise.all([
          sql.end({ timeout: 2 }),
          observer.end({ timeout: 2 }),
        ]);
      } finally {
        for (const socket of sockets) socket.destroy();
        await new Promise<void>((resolve) => listener.close(() => resolve()));
      }
    },
  };
  gates.push(gate);
  // The connection is made here, so that only the request's own queries are counted.
  const [connection] = await sql<{ pid: number }[]>`
    SELECT pg_backend_pid() AS pid`;
  pid = connection.pid;
  counted = 0;
  return gate;
}

/**
 * Opens the gate once `other`, which runs on connections of its own, has ended, or waits
 * for the gated connection, and resolves with which of the two it was. It fails when
 * neither happens within two seconds, and opens the gate then too.
 */
export async function openOnce(
  gate: Gate,
  other: Promise<unknown>,
): Promise<'ended' | 'waiting'> {
  let ended = false;
  const settle = () => {
    ended = true;
  };
  void other.then(settle, settle);
  const deadline = Date.now() + WAIT_MS;
  try {
    // Each turn of this loop is a round trip of the observer's own: no timer.
    while (!ended) {
      if (await gate.blocksAnother()) return 'waiting';
      if (Date.now() > deadline) {
        throw new Error(
          `Neither ended nor waited for the gated connection within ${WAIT_MS} ms`,
        );
      }
    }
    return 'ended';
  } finally {
    gate.open();
  }
}

const unexpected = async (): Promise<never> => {
  throw new Error('Unexpected room, address or owner notification');
};

/**
 * Hands `request` to the app with the gate's client and this clock, and resolves with the
 * answer as `send` reads one. A request that asks for its address or tells a room fails
 * unless `ipHash` or `tell` is given.
 */
export async function sendThrough(
  gate: Gate,
  { path, method, headers, body }: SentRequest,
  given: {
    now: () => number;
    ipHash?: AppEnv['Bindings']['ipHash'];
    tell?: Rooms['tell'];
  },
): Promise<Answer> {
  const response = await app.fetch(
    new Request(`http://localhost${path}`, {
      method,
      headers,
      ...(body.length ? { body } : {}),
    }),
    {
      sql: gate.sql,
      now: given.now,
      appLinks: {},
      ipHash: given.ipHash ?? unexpected,
      rooms: {
        join: unexpected,
        joinGroup: unexpected,
        tell: given.tell ?? unexpected,
      },
      usage: {
        configuration: ROOMY_USAGE,
        notices: { openIssue: unexpected },
        afterAnswer: () => undefined,
      },
    },
  );
  const text = await response.text();
  try {
    return { status: response.status, body: JSON.parse(text) };
  } catch {
    return { status: response.status, body: text };
  }
}
