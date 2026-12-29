import { ACCOUNT_PATH } from '@shared-expense/domain/api';
import { Hono } from 'hono';
import { accountRoutes } from './accounts/routes';
import type { Sql } from './database/connect';
import { healthRoutes } from './health/routes';
import type { AppLinks } from './sharing/app-links';
import { decisionRoutes } from './sharing/decision-routes';
import { inviteRoutes, publicInviteRoutes } from './sharing/invite-routes';
import type { IpHash } from './sharing/ip';
import { notificationRoutes } from './sharing/notification-routes';
import { pushRoutes } from './sharing/push-routes';
import { removalRoutes } from './sharing/removal-routes';
import { appLinkRoutes } from './sharing/routes';
import { signedRequests } from './sharing/signed-requests';
import type { RoomSide } from './sharing/transfer-room';
import { transferRoutes } from './sharing/transfer-routes';
import type { UsageBindings } from './sync/database-usage';
import type { GroupSeat, RoomOrder } from './sync/group-room';
import { roomRoutes } from './sync/room-routes';
import { syncRoutes } from './sync/routes';

/** The rooms of the runtime the API runs on (ADR-0050, ADR-0052). */
export interface Rooms {
  /**
   * Hands the WebSocket upgrade `request` to the room of the transfer of this ID, as the
   * connection of this side. Resolves with the runtime's answer that the connection is
   * taken, or with the room's refusal.
   */
  join(name: string, side: RoomSide, request: Request): Promise<Response>;
  /**
   * Hands the WebSocket upgrade `request` to the room of the group of this ID, as the
   * connection of `seat`. Resolves with the runtime's answer that the connection is taken.
   */
  joinGroup(
    groupId: string,
    seat: GroupSeat,
    request: Request,
  ): Promise<Response>;
  /** Tells the room of the group of this ID what to send and whom to close. */
  tell(groupId: string, orders: RoomOrder[]): Promise<void>;
}

/** What the entry file gives every request, as `c.env` (ADR-0007, ADR-0022, ADR-0023). */
export interface AppEnv {
  Bindings: {
    sql: Sql;
    /** The API's time: whole milliseconds since the Unix epoch. */
    now: () => number;
    /**
     * The keyed hash that stands for the address the request came from, made where the
     * runtime tells that address and the environment gives the key, or what was missing
     * there (SHARING-42.3, SHARING-44.1). Only a registration asks for it.
     */
    ipHash: () => Promise<IpHash>;
    /** What this environment's verification files and download page say. */
    appLinks: AppLinks;
    /** The rooms that pass messages between open connections (ADR-0050). */
    rooms: Rooms;
    /**
     * What the environment gives to measure the database's usage by, and to tell the
     * owner with (ADR-0065), for a request that would create a new group. The pushes and
     * the sign-in take only `afterAnswer` from it.
     */
    usage: UsageBindings;
    expoAccessToken?: string;
    /** The app's IDs at Google. Only tests give any: the deployed API has none (ACCOUNTS-12.1). */
    googleClientIds?: readonly string[];
    /** The Node request stream, which can be cancelled without closing the socket. */
    readonly incomingBody?: ReadableStream<Uint8Array>;
  };
  Variables: {
    /** The device whose request passed the checks, for the routes after them (ADR-0022). */
    deviceId: string;
    /** The public key that verified the request, in hexadecimal. */
    publicKey: string;
  };
}

export const app = new Hono<AppEnv>()
  // The public routes, which take requests that are not signed. A route belongs here only
  // when its requirement says so (SHARING-31.2).
  .route('/', healthRoutes)
  // These ask the database nothing: on Workers the Worker next to the phone answers them
  // itself (ADR-0064).
  .route('/', appLinkRoutes)
  .route('/', publicInviteRoutes)
  // Every other request passes the checks first, whether its path has a route or not.
  .use(signedRequests)
  // The routes that take signed requests: each runs only once its request has passed.
  .route('/', pushRoutes)
  .route('/', notificationRoutes)
  .route('/', inviteRoutes)
  .route('/', decisionRoutes)
  .route('/', removalRoutes)
  .route('/', transferRoutes)
  .route('/', roomRoutes)
  .route('/', syncRoutes)
  .route('/', accountRoutes);

// Every error is written down and answered 500, also an `HTTPException`, which Hono by
// itself would answer with the response it carries. Of an error in a request to `/account`,
// the checks before its route included, only the code is written down, or the name when it
// has none, since PostgreSQL's errors name the values of the row (ACCOUNTS-28.1).
app.onError((error, c) => {
  const code = 'code' in error ? error.code : error.name;
  console.error(
    c.req.path === ACCOUNT_PATH ? `${ACCOUNT_PATH} failed: ${code}` : error,
  );
  return c.text('Internal Server Error', 500);
});
