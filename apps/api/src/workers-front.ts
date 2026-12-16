import { Hono, type ExecutionContext } from 'hono';
import type { AppLinks } from './sharing/app-links';
import { ipHashOf } from './sharing/ip';
import { appLinkRoutes, type AppLinksEnv } from './sharing/routes';
import { roomWorkOf, toTheDatabase } from './workers-between';
import {
  joinGroupRoom,
  joinRoom,
  tellGroupRoom,
  type RoomNamespace,
} from './workers-room';

// The Worker the phones reach (ADR-0064). It runs where the request arrived, next to the
// phone, and is never placed: every message of a room passes through it (ADR-0063). It
// answers the routes that ask the database nothing itself, hands every other request to
// the Worker next to the database, workers.ts, and does what that Worker's answer says of
// the rooms. It has no database.

// The Durable Object class of the binding ROOMS (ADR-0050).
export { Room } from './workers-room';

/** The bindings in wrangler.jsonc. */
interface FrontEnv {
  /** The Worker next to this environment's database, which runs the app. */
  DATABASE_API: { fetch(request: Request): Promise<Response> };
  /**
   * A secret of the Worker: the key of the keyed hash that stands for an IP in the
   * database (ADR-0022). Each environment has its own.
   */
  IP_HASH_KEY?: string;
  APP_LINKS?: AppLinks;
  /** The rooms that pass messages between open connections (ADR-0050, ADR-0052). */
  ROOMS: RoomNamespace;
}

interface FrontAppEnv {
  Bindings: AppLinksEnv['Bindings'] & {
    /** Answers the request this Worker does not answer itself. */
    throughTheDatabase: () => Promise<Response>;
  };
}

// The routes of an invite link ask the database nothing, which the type of their
// environment holds them to, and they are the app's own, so no path is written twice.
// What they do not take goes on, signed or not, as the phone sent it.
const front = new Hono<FrontAppEnv>()
  .route('/', appLinkRoutes)
  .all('*', (c) => c.env.throughTheDatabase());

async function throughTheDatabase(
  request: Request,
  env: FrontEnv,
): Promise<Response> {
  const ipHash = await ipHashOf(
    env.IP_HASH_KEY,
    // Cloudflare puts the address of whoever connected to it here, in place of anything
    // the request itself claimed (SHARING-41.1).
    request.headers.get('CF-Connecting-IP') ?? undefined,
  );
  const { work, answer } = roomWorkOf(
    await env.DATABASE_API.fetch(toTheDatabase(request, ipHash)),
  );
  if (!work) return answer;
  // As the app tells its rooms: after the request stored what it stores, before its
  // answer, and a room that cannot be told is not tried again (sync/room-news.ts).
  await Promise.all(
    work.tell.map(([groupId, orders]) =>
      tellGroupRoom(env.ROOMS, groupId, orders).catch(() => undefined),
    ),
  );
  if (!work.join) return answer;
  await answer.body?.cancel();
  // The room answers the upgrade, and the connection is this Worker's and the room's
  // from here on. A request of its own, whatever became of the one handed on.
  const upgrade = new Request(request.url, { headers: request.headers });
  return 'transfer' in work.join
    ? joinRoom(env.ROOMS, work.join.transfer, work.join.side, upgrade)
    : joinGroupRoom(env.ROOMS, work.join.group, work.join.seat, upgrade);
}

export default {
  fetch(request: Request, env: FrontEnv, context: ExecutionContext) {
    return front.fetch(
      request,
      {
        appLinks: env.APP_LINKS ?? {},
        throughTheDatabase: () => throughTheDatabase(request, env),
      },
      context,
    );
  },
};
