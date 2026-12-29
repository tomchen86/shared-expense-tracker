import { STATUS_CODES, type IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { ReadableStream } from 'node:stream/web';
import { serve } from '@hono/node-server';
import { app } from './app';
import { connect } from './database/connect';
import { runMigrations } from './database/migrate';
import { migrations } from './migrations';
import { NodeRooms, type AcceptUpgrade } from './node-room';
import type { AppLinks } from './sharing/app-links';
import { ipHashOf } from './sharing/ip';
import type { DatabaseUsage, OwnerNotices } from './sync/database-usage';

// The PostgreSQL in compose.yaml.
const LOCAL_DATABASE_URL =
  'postgres://postgres:postgres@127.0.0.1:55432/postgres';

// The usage configuration of local development, as at the top level of
// wrangler.database.jsonc (ADR-0065): the numbers of staging and production.
const LOCAL_DATABASE_USAGE: DatabaseUsage = {
  environment: 'local',
  planBytes: 1_000_000_000,
  tellAtPercent: 70,
  refuseAtPercent: 90,
};

/** The ways of telling the owner of a server that was given none. */
const NO_NOTICES: OwnerNotices = {
  openIssue: () =>
    Promise.reject(new Error('This server was given no way to open an issue')),
};

export interface NodeServer {
  url: string;
  close(): Promise<void>;
}

export type { DatabaseUsage, OwnerNotices };

export interface NodeServerOptions {
  databaseUrl: string;
  port?: number;
  /** The API's time, in milliseconds since the Unix epoch: the system clock unless given. */
  now?: () => number;
  /** The address a request came from: the connection's remote address unless given. */
  clientIp?: (request: Request) => string;
  /**
   * The key of the keyed hash that stands for an IP in the database (SHARING-42.3).
   * Without one the API registers no new device (SHARING-44.1).
   */
  ipHashKey?: string;
  /** What this environment's verification files and download page say (ADR-0023). */
  appLinks?: AppLinks;
  /** The usage configuration (SYNC-461.1). Without one the API creates no new group. */
  databaseUsage?: DatabaseUsage;
  /**
   * How the owner is told that the usage passed a threshold (SYNC-462.1). Without it
   * every try to tell fails, and is made again at the next measurement.
   */
  ownerNotices?: OwnerNotices;
  /**
   * The access token Expo's push service requires of every request (SHARING-405.1).
   * Without one the API sends no push.
   */
  expoAccessToken?: string;
  /**
   * The app's IDs at Google (ACCOUNTS-12.1), for the tests: without them it has none, as
   * on Workers.
   */
  googleClientIds?: readonly string[];
}

/** The request of a WebSocket upgrade, which the server hands over before any body. */
function upgradeRequest(incoming: IncomingMessage): Request {
  const headers = new Headers();
  for (const [name, value] of Object.entries(incoming.headers)) {
    for (const each of [value ?? []].flat()) headers.append(name, each);
  }
  return new Request(
    `http://${incoming.headers.host ?? 'localhost'}${incoming.url}`,
    { method: incoming.method, headers },
  );
}

/** Answers an upgrade that was not taken, on its raw socket, and closes it. */
async function refuseUpgrade(socket: Duplex, response: Response) {
  const body = Buffer.from(await response.arrayBuffer());
  const head = [
    `HTTP/1.1 ${response.status} ${STATUS_CODES[response.status] ?? ''}`,
    ...[...response.headers]
      .filter(([name]) => name !== 'content-length' && name !== 'connection')
      .map(([name, value]) => `${name}: ${value}`),
    `Content-Length: ${body.length}`,
    'Connection: close',
    '',
    '',
  ].join('\r\n');
  socket.end(Buffer.concat([Buffer.from(head), body]));
}

/** Serves the API on Node, with one client and its connections for every request. */
export function startServer(options: NodeServerOptions): Promise<NodeServer> {
  const sql = connect(options.databaseUrl);
  const appLinks = options.appLinks ?? {};
  const hostname = '127.0.0.1';
  const rooms = new NodeRooms();
  const bindings = (
    request: Request,
    incoming: { socket: { remoteAddress?: string } },
  ) => ({
    sql,
    expoAccessToken: options.expoAccessToken,
    googleClientIds: options.googleClientIds,
    now: options.now ?? Date.now,
    ipHash: () =>
      ipHashOf(
        options.ipHashKey,
        // Never an address the request itself claims in a header (SHARING-41.1).
        options.clientIp
          ? options.clientIp(request)
          : incoming.socket.remoteAddress,
      ),
    appLinks,
    usage: {
      configuration: options.databaseUsage,
      notices: options.ownerNotices ?? NO_NOTICES,
      // This process goes on after the answer, and the work with it.
      afterAnswer: () => undefined,
    },
  });
  return new Promise((resolve, reject) => {
    const server = serve(
      {
        fetch: (request, { incoming }) =>
          app.fetch(request, {
            ...bindings(request, incoming),
            // The server hands an upgrade to the listener below, never to this one.
            rooms: {
              join: async () => new Response(null, { status: 426 }),
              joinGroup: async () => new Response(null, { status: 426 }),
              tell: async (groupId, orders) => rooms.tell(groupId, orders),
            },
            get incomingBody() {
              if (
                incoming.headers['content-length'] ||
                incoming.headers['transfer-encoding']
              ) {
                // Cancelling an oversized upload must leave the socket open for the 413.
                return ReadableStream.from<Uint8Array>(
                  incoming.iterator({ destroyOnReturn: false }),
                );
              }
            },
          }),
        hostname,
        port: options.port ?? 0,
      },
      ({ port }) => {
        server.off('error', reject);
        resolve({
          url: `http://${hostname}:${port}`,
          close: async () => {
            rooms.closeAll();
            await new Promise<void>((closed, failed) =>
              server.close((error) => (error ? failed(error) : closed())),
            );
            await sql.end();
          },
        });
      },
    );
    // An upgrade is a request like any other until a route hands it to a room (ADR-0050).
    server.on(
      'upgrade',
      async (incoming: IncomingMessage, socket: Duplex, head: Buffer) => {
        socket.on('error', () => undefined);
        try {
          const request = upgradeRequest(incoming);
          let accept: AcceptUpgrade | undefined;
          const response = await app.fetch(request, {
            ...bindings(request, incoming),
            rooms: {
              join: async (name, side) => {
                const joined = rooms.join(name, side);
                if (joined instanceof Response) return joined;
                accept = joined;
                return new Response(null);
              },
              joinGroup: async (groupId, seat) => {
                accept = rooms.joinGroup(groupId, seat);
                return new Response(null);
              },
              tell: async (groupId, orders) => rooms.tell(groupId, orders),
            },
          });
          if (accept) (accept as AcceptUpgrade)(incoming, socket, head);
          else await refuseUpgrade(socket, response);
        } catch {
          socket.destroy();
        }
      },
    );
    server.once('error', reject);
  });
}

async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL ?? LOCAL_DATABASE_URL;
  if (process.argv[2] === 'migrate') {
    const sql = connect(databaseUrl);
    await runMigrations(sql, migrations);
    await sql.end();
    return;
  }
  const port = Number(process.env.PORT ?? 3000);
  const server = await startServer({
    databaseUrl,
    port,
    ipHashKey: process.env.IP_HASH_KEY,
    databaseUsage: LOCAL_DATABASE_USAGE,
  });
  console.log(`API listening on ${server.url}`);
}

// Tests import startServer instead, and pick their own database and port.
if (require.main === module) void main();
