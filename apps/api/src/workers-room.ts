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
// group's room is answers `ping` without waking up. Only workers.ts imports this file.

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

/** The header that tells a room it is a group's, and the tag of a group's connections. */
const GROUP = 'group';
const ROOM_KIND_HEADER = 'x-room-kind';
/** The header of an upgrade to a group's room: the connection's seat, as JSON. */
const GROUP_SEAT_HEADER = 'x-room-seat';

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
  const headers = new Headers(request.headers);
  headers.set(ROOM_SIDE_HEADER, side);
  return rooms
    .get(rooms.idFromName(name))
    .fetch(new Request(request, { headers }));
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
  const headers = new Headers(request.headers);
  headers.set(ROOM_KIND_HEADER, GROUP);
  headers.set(GROUP_SEAT_HEADER, JSON.stringify(seat));
  return groupRoom(rooms, groupId).fetch(new Request(request, { headers }));
}

/** Tells the room of the group of this ID what the API says. */
export async function tellGroupRoom(
  rooms: RoomNamespace,
  groupId: string,
  orders: RoomOrder[],
): Promise<void> {
  const answer = await groupRoom(rooms, groupId).fetch(
    new Request('https://room/', {
      method: 'POST',
      headers: { [ROOM_KIND_HEADER]: GROUP },
      body: JSON.stringify(orders),
    }),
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
    if (request.headers.get(ROOM_KIND_HEADER) === GROUP) {
      return this.group(request);
    }
    const side = request.headers.get(ROOM_SIDE_HEADER) as RoomSide;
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
