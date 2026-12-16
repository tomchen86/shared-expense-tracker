import {
  ROOM_PING,
  ROOM_PONG,
  roomNoticeText,
  type RoomNotice,
} from '@shared-expense/domain/api';

// The rules of a group's room (ADR-0052; SYNC-360.2 to 364.1, SHARING-390.2 and 391.1),
// for the room of either runtime: the entry file's room holds the connections, and asks
// here what becomes of a new connection, of a message and of what the API tells it. The
// room asks the database nothing: whoever tells it what to do read the database first.

// On Workers, GroupSeat and RoomOrder cross between the two Workers of an environment,
// and for the seconds between a deploy's two uploads the Worker next to the database
// writes them for the room of the Worker deployed before (ADR-0064,
// workers-between.ts): a change to either keeps that room working, as a migration keeps
// the Workers deployed before it working (ADR-0019).

/** Who a connection to a group's room is: a member device, or a device with a request. */
export type GroupSeat =
  | { kind: 'member'; deviceId: string }
  | { kind: 'applicant'; deviceId: string; code: string };

/** The connections of devices with a request that an order is about: all, or some. */
export interface ApplicantFilter {
  /** Only those that connected under this invite. */
  code?: string;
  /** Only this device's. */
  deviceId?: string;
}

/**
 * One thing the API tells a group's room, after a request has stored what it stores. The
 * room carries out a request's orders in their order.
 */
export type RoomOrder =
  /**
   * The notice to the member connection of each device of `members`, the group's member
   * devices at that moment, except `except`'s; a member connection of any other device
   * gets nothing and is closed (SYNC-362.1).
   */
  | { notify: RoomNotice; members: string[]; except?: string }
  /** The notice to the member connection of this one device. */
  | { notify: RoomNotice; device: string }
  /** The notice to these connections of devices with a request. */
  | { notify: RoomNotice; applicants: ApplicantFilter }
  /** Closes the member connection of this device. */
  | { close: 'member'; device: string }
  /** Closes these connections of devices with a request. */
  | { close: 'applicants'; applicants: ApplicantFilter };

/** Whether a new connection of `seat` takes the place of the one `held` has (SYNC-360.2). */
export function sameSeat(seat: GroupSeat, held: GroupSeat): boolean {
  if (seat.kind !== held.kind || seat.deviceId !== held.deviceId) return false;
  return seat.kind === 'member' || seat.code === (held as typeof seat).code;
}

const isApplicant = (seat: GroupSeat, { code, deviceId }: ApplicantFilter) =>
  seat.kind === 'applicant' &&
  (code === undefined || seat.code === code) &&
  (deviceId === undefined || seat.deviceId === deviceId);

/** What a room does with the connections it holds. */
export interface RoomHands<Connection> {
  send(connection: Connection, text: string): void;
  close(connection: Connection): void;
}

/**
 * Carries out `orders` on the room's open connections, each with its seat: it sends the
 * notices and closes connections, and leaves alone a connection it closed.
 */
export function carryOut<Connection>(
  connections: readonly { connection: Connection; seat: GroupSeat }[],
  orders: readonly RoomOrder[],
  hands: RoomHands<Connection>,
) {
  const closed = new Set<Connection>();
  const close = (connection: Connection) => {
    closed.add(connection);
    hands.close(connection);
  };
  for (const order of orders) {
    for (const { connection, seat } of connections) {
      if (closed.has(connection)) continue;
      if ('close' in order) {
        if (
          order.close === 'member'
            ? seat.kind === 'member' && seat.deviceId === order.device
            : isApplicant(seat, order.applicants)
        ) {
          close(connection);
        }
        continue;
      }
      const text = roomNoticeText(order.notify);
      if ('members' in order) {
        if (seat.kind !== 'member') continue;
        if (!order.members.includes(seat.deviceId)) close(connection);
        else if (seat.deviceId !== order.except) hands.send(connection, text);
      } else if ('device' in order) {
        if (seat.kind === 'member' && seat.deviceId === order.device) {
          hands.send(connection, text);
        }
      } else if (isApplicant(seat, order.applicants)) {
        hands.send(connection, text);
      }
    }
  }
}

/**
 * What the room does with a message a phone sent: answers `ping`, and closes the
 * connection for anything else (SYNC-364.1).
 */
export function answerOf(message: string | ArrayBuffer | Uint8Array) {
  return typeof message === 'string' && message === ROOM_PING
    ? ROOM_PONG
    : 'close';
}

/** What the room answers `ping` with, for a runtime that answers it by itself. */
export { ROOM_PING, ROOM_PONG };
