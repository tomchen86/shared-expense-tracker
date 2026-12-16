import {
  ROOM_SIDE_HEADER,
  joinRefusal,
  judgeMessage,
  newSeat,
  refusedJoin,
  type RoomSeat,
  type RoomSide,
} from './sharing/transfer-room';
import {
  ROOM_PING,
  ROOM_PONG,
  answerOf,
  carryOut,
  sameSeat,
  type GroupSeat,
  type RoomOrder,
} from './sync/group-room';

// The room of Cloudflare Workers (ADR-0050, ADR-0052): a Durable Object, one for a room's
// name, that takes its connections through the Hibernation API and stores nothing. What
// it remembers about a connection is that connection's attachment, which outlasts
// hibernation; a connection it closed has none. A transfer's room and a group's room are
// objects of the same class, found by names that cannot be the same, and the object a
// group's room is answers `ping` without waking up. Only workers-front.ts
// imports this file (ADR-0064).

/** What a connection of a group's room remembers. */
interface GroupAttachment {
  group: GroupSeat;
}
type Attachment = RoomSeat | GroupAttachment;

/** The parts of the runtime's WebSocket, state and pair that the room uses. */
interface RoomSocket {
  send(message: string | ArrayBuffer): void;
  close(code?: number, reason?: string): void;
  serializeAttachment(value: Attachment | null): void;
  deserializeAttachment(): Attachment | null;
}
interface RoomState {
  acceptWebSocket(socket: RoomSocket, tags: string[]): void;
  getWebSockets(tag?: string): RoomSocket[];
  setWebSocketAutoResponse(pair: unknown): void;
}
declare const WebSocketPair: new () => { 0: RoomSocket; 1: RoomSocket };
declare const WebSocketRequestResponsePair: new (
  request: string,
  response: string,
) => unknown;

/**
 * What the Worker tells a room is in headers that start with this: the kind of room, a
 * transfer connection's side (`ROOM_SIDE_HEADER`) and a group connection's seat. Only the
 * Worker sets them: every request to a room drops the ones the phone sent (`toRoom`).
 */
const ROOM_HEADER_PREFIX = 'x-room-';
/** The header that says which kind of room a request is for. */
const ROOM_KIND_HEADER = `${ROOM_HEADER_PREFIX}kind`;
/** The kinds of room, and the tag of a group's connections. */
const GROUP = 'group';
const TRANSFER = 'transfer';
/** The header of an upgrade to a group's room: the connection's seat, as JSON. */
const GROUP_SEAT_HEADER = `${ROOM_HEADER_PREFIX}seat`;

/**
 * `request` as the Worker hands it to a room: without any `x-room-` header the phone sent,
 * which would otherwise choose the room's kind, a seat or a side, and with the Worker's.
 */
function toRoom(request: Request, said: Record<string, string>): Request {
  const headers = new Headers();
  for (const [name, value] of request.headers) {
    if (!name.toLowerCase().startsWith(ROOM_HEADER_PREFIX))
      headers.append(name, value);
  }
  for (const [name, value] of Object.entries(said)) headers.set(name, value);
  return new Request(request, { headers });
}

const isGroup = (
  attachment: Attachment | null,
): attachment is GroupAttachment =>
  attachment !== null && 'group' in attachment;

/** The namespace binding of the rooms in wrangler.jsonc. */
export interface RoomNamespace {
  idFromName(name: string): unknown;
  get(id: unknown): { fetch(request: Request): Promise<Response> };
}

/** Hands an upgrade to the room of this name, which answers it. */
export function joinRoom(
  rooms: RoomNamespace,
  name: string,
  side: RoomSide,
  request: Request,
): Promise<Response> {
  return rooms.get(rooms.idFromName(name)).fetch(
    toRoom(request, {
      [ROOM_KIND_HEADER]: TRANSFER,
      [ROOM_SIDE_HEADER]: side,
    }),
  );
}

/**
 * The object of the group's room. A transfer ID is hexadecimal, so no transfer's room
 * has this name.
 */
const groupRoom = (rooms: RoomNamespace, groupId: string) =>
  rooms.get(rooms.idFromName(`${GROUP}:${groupId}`));

/** Hands an upgrade to the room of the group of this ID, which answers it. */
export function joinGroupRoom(
  rooms: RoomNamespace,
  groupId: string,
  seat: GroupSeat,
  request: Request,
): Promise<Response> {
  return groupRoom(rooms, groupId).fetch(
    toRoom(request, {
      [ROOM_KIND_HEADER]: GROUP,
      [GROUP_SEAT_HEADER]: JSON.stringify(seat),
    }),
  );
}

/** Tells the room of the group of this ID what the API says. */
export async function tellGroupRoom(
  rooms: RoomNamespace,
  groupId: string,
  orders: RoomOrder[],
): Promise<void> {
  const answer = await groupRoom(rooms, groupId).fetch(
    toRoom(
      new Request('https://room/', {
        method: 'POST',
        body: JSON.stringify(orders),
      }),
      { [ROOM_KIND_HEADER]: GROUP },
    ),
  );
  await answer.body?.cancel();
}

const OTHER = { receiver: 'sender', sender: 'receiver' } as const;
const utf8 = new TextEncoder();

export class Room {
  constructor(private readonly state: RoomState) {
    // What a group's room answers by itself, which outlasts hibernation: set again when
    // the object wakes up with connections of a group.
    if (state.getWebSockets(GROUP).length > 0) this.answerPings();
  }

  private answerPings() {
    this.state.setWebSocketAutoResponse(
      new WebSocketRequestResponsePair(ROOM_PING, ROOM_PONG),
    );
  }

  /** The connections of `side` that the room has not closed, with what it remembers. */
  private open(side: RoomSide) {
    return this.state.getWebSockets(side).flatMap((socket) => {
      const seat = socket.deserializeAttachment();
      return seat && !isGroup(seat) ? [{ socket, seat }] : [];
    });
  }

  /** The connections of a group's room that it has not closed, with their seats. */
  private groupConnections() {
    return this.state.getWebSockets(GROUP).flatMap((connection) => {
      const attachment = connection.deserializeAttachment();
      return isGroup(attachment)
        ? [{ connection, seat: attachment.group }]
        : [];
    });
  }

  async fetch(request: Request): Promise<Response> {
    // Only the Worker reaches a room, and it always says the kind and, for a transfer,
    // the side: anything else is no request of its.
    const kind = request.headers.get(ROOM_KIND_HEADER);
    if (kind === GROUP) return this.group(request);
    const side = request.headers.get(ROOM_SIDE_HEADER);
    if (kind !== TRANSFER || (side !== 'receiver' && side !== 'sender')) {
      return new Response(null, { status: 400 });
    }
    const refusal = joinRefusal(
      (['receiver', 'sender'] as const).filter(
        (each) => this.open(each).length > 0,
      ),
      side,
    );
    if (refusal) return refusedJoin(refusal);
    const { 0: client, 1: server } = new WebSocketPair();
    this.state.acceptWebSocket(server, [side]);
    server.serializeAttachment(newSeat(side));
    return new Response(null, {
      status: 101,
      webSocket: client,
    } as ResponseInit);
  }

  /** An upgrade to a group's room, or what the API tells it (ADR-0052). */
  private async group(request: Request): Promise<Response> {
    const seatHeader = request.headers.get(GROUP_SEAT_HEADER);
    if (seatHeader === null) {
      const orders = (await request.json()) as RoomOrder[];
      carryOut(this.groupConnections(), orders, {
        send: (connection, text) => connection.send(text),
        close: (connection) => this.drop(connection),
      });
      return new Response(null, { status: 204 });
    }
    const seat = JSON.parse(seatHeader) as GroupSeat;
    for (const held of this.groupConnections()) {
      if (sameSeat(seat, held.seat)) this.drop(held.connection);
    }
    const { 0: client, 1: server } = new WebSocketPair();
    this.state.acceptWebSocket(server, [GROUP]);
    server.serializeAttachment({ group: seat });
    this.answerPings();
    return new Response(null, {
      status: 101,
      webSocket: client,
    } as ResponseInit);
  }

  /** Closes one connection of a group's room, which forgets it at once. */
  private drop(socket: RoomSocket) {
    socket.serializeAttachment(null);
    try {
      socket.close(1000);
    } catch {
      // Already closed.
    }
  }

  webSocketMessage(socket: RoomSocket, message: string | ArrayBuffer) {
    const seat = socket.deserializeAttachment();
    if (!seat) return;
    if (isGroup(seat)) {
      // A `ping` the runtime did not answer by itself, or anything else.
      const answer = answerOf(message);
      if (answer === 'close') this.drop(socket);
      else socket.send(answer);
      return;
    }
    const peer = this.open(OTHER[seat.side]).at(0);
    const verdict = judgeMessage(
      seat,
      peer?.seat,
      typeof message !== 'string',
      typeof message === 'string'
        ? utf8.encode(message).byteLength
        : message.byteLength,
    );
    if (verdict === 'close') return this.closeAll();
    socket.serializeAttachment(seat);
    peer?.socket.serializeAttachment(peer.seat);
    if (verdict === 'forward') peer?.socket.send(message);
  }

  webSocketClose(socket: RoomSocket) {
    this.left(socket);
  }

  webSocketError(socket: RoomSocket) {
    this.left(socket);
  }

  /**
   * A connection ended. One the room closed itself has no attachment: its end, which
   * can arrive after new connections took the sides, closes nothing.
   */
  private left(socket: RoomSocket) {
    const attachment = socket.deserializeAttachment();
    // A connection of a group's room ends on its own.
    if (isGroup(attachment)) this.drop(socket);
    else if (attachment) this.closeAll();
  }

  /** Closes every connection. Its sides are free at once (SHARING-370.1). */
  private closeAll() {
    for (const socket of this.state.getWebSockets()) {
      socket.serializeAttachment(null);
      try {
        socket.close(1000);
      } catch {
        // Already closed.
      }
    }
  }
}
