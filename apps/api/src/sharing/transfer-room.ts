import {
  TRANSFER_CHUNK_MAX_BYTES,
  TRANSFER_CHUNK_MIN_BYTES,
  TRANSFER_REFUSAL_STATUS,
  type TransferRefusalReason,
} from '@shared-expense/domain/api';

// The rules of a transfer's room (ADR-0050, SHARING-369.1 to 371.1), for the room of
// either runtime: the entry file's room holds the connections and asks here who may
// join and what becomes of each message. Nothing here reads a message.

/**
 * The device that opened the transfer receives; any other device sends. On Workers this
 * crosses between an environment's two Workers, so a change to it keeps the room of the
 * Worker deployed before working (ADR-0064, workers-between.ts).
 */
export type RoomSide = 'receiver' | 'sender';

/** The most bytes of a text message. */
export const ROOM_TEXT_MAX_BYTES = 1_024;
/** The most messages one connection sends. */
export const ROOM_MESSAGE_LIMIT = 300;

/**
 * The header that tells a room which side an upgrade is for. Like every header the
 * Worker tells a room something in, it starts with `x-room-`, which the Worker drops
 * from what a phone sends (workers-room.ts).
 */
export const ROOM_SIDE_HEADER = 'x-room-side';

/**
 * What a room remembers about one connection: on Workers its attachment, which outlasts
 * hibernation.
 */
export interface RoomSeat {
  side: RoomSide;
  /** How many messages it has sent. */
  sent: number;
  /** For the sender: a chunk it sent waits for the receiver. */
  waiting: boolean;
}

export const newSeat = (side: RoomSide): RoomSeat => ({
  side,
  sent: 0,
  waiting: false,
});

/** Why `side` may not join a room these sides are connected to (SHARING-369.1). */
export function joinRefusal(
  connected: readonly RoomSide[],
  side: RoomSide,
): TransferRefusalReason | undefined {
  if (connected.includes(side)) return 'transfer-taken';
  if (side === 'sender' && !connected.includes('receiver')) {
    return 'no-transfer';
  }
}

/** The answer to an upgrade the room refuses. */
export const refusedJoin = (error: TransferRefusalReason) =>
  Response.json(
    { error },
    {
      status: TRANSFER_REFUSAL_STATUS[error],
      headers: { 'Cache-Control': 'no-store' },
    },
  );

/**
 * What becomes of a message of `bytes` bytes from `from`, whose other side is `peer`
 * when it is connected: the room passes it on, drops it, or closes both connections
 * (SHARING-370.1, SHARING-371.1). It updates what the seats remember.
 */
export function judgeMessage(
  from: RoomSeat,
  peer: RoomSeat | undefined,
  binary: boolean,
  bytes: number,
): 'forward' | 'drop' | 'close' {
  from.sent += 1;
  if (from.sent > ROOM_MESSAGE_LIMIT) return 'close';
  if (binary) {
    if (
      from.side === 'receiver' ||
      bytes < TRANSFER_CHUNK_MIN_BYTES ||
      bytes > TRANSFER_CHUNK_MAX_BYTES ||
      from.waiting
    ) {
      return 'close';
    }
  } else if (bytes > ROOM_TEXT_MAX_BYTES) return 'close';
  // A message of the receiver before a sender has connected is not kept for it.
  if (!peer) return 'drop';
  if (from.side === 'receiver') peer.waiting = false;
  else if (binary) from.waiting = true;
  return 'forward';
}
