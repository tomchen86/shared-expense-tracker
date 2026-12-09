import { Hono } from 'hono';
import type { Sql } from './database/connect';
import { healthRoutes } from './health/routes';
import type { AppLinks } from './sharing/app-links';
import { decisionRoutes } from './sharing/decision-routes';
import { inviteRoutes, publicInviteRoutes } from './sharing/invite-routes';
import { removalRoutes } from './sharing/removal-routes';
import { appLinkRoutes } from './sharing/routes';
import { signedRequests } from './sharing/signed-requests';
import type { RoomSide } from './sharing/transfer-room';
import { transferRoutes } from './sharing/transfer-routes';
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
    /** The address the request came from, as the runtime tells it; undefined when it does not. */
    clientIp: string | undefined;
    /**
     * The key of the keyed hash that stands for an IP in the database (SHARING-42.2);
     * undefined when the environment gives none.
     */
    ipHashKey: string | undefined;
    /** What this environment's verification files and download page say. */
    appLinks: AppLinks;
    /** The rooms that pass messages between open connections (ADR-0050). */
    rooms: Rooms;
    /** The Node request stream, which can be cancelled without closing the socket. */
    readonly incomingBody?: ReadableStream<Uint8Array>;
  };
  Variables: {
    /** The device whose request passed the checks, for the routes after them (ADR-0022). */
    deviceId: string;
  };
}

export const app = new Hono<AppEnv>()
  // The public routes, which take requests that are not signed. A route belongs here only
  // when its requirement says so (SHARING-31.2).
  .route('/', healthRoutes)
  .route('/', appLinkRoutes)
  .route('/', publicInviteRoutes)
  // Every other request passes the checks first, whether its path has a route or not.
  .use(signedRequests)
  // The routes that take signed requests: each runs only once its request has passed.
  .route('/', inviteRoutes)
  .route('/', decisionRoutes)
  .route('/', removalRoutes)
  .route('/', transferRoutes)
  .route('/', roomRoutes)
  .route('/', syncRoutes);
