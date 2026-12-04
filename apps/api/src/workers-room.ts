import {
  ROOM_SIDE_HEADER,
  joinRefusal,
  judgeMessage,
  newSeat,
  refusedJoin,
  type RoomSeat,
  type RoomSide,
} from './sharing/transfer-room';

// The room of Cloudflare Workers (ADR-0050): a Durable Object, one for a room's name,
// that takes its connections through the Hibernation API and stores nothing. What it
// remembers about a connection is that connection's attachment, which outlasts
// hibernation; a connection it closed has none. Only workers.ts imports this file.

/** The parts of the runtime's WebSocket, state and pair that the room uses. */
interface RoomSocket {
  send(message: string | ArrayBuffer): void;
  close(code?: number, reason?: string): void;
  serializeAttachment(value: RoomSeat | null): void;
  deserializeAttachment(): RoomSeat | null;
}
interface RoomState {
  acceptWebSocket(socket: RoomSocket, tags: string[]): void;
  getWebSockets(tag?: string): RoomSocket[];
}
declare const WebSocketPair: new () => { 0: RoomSocket; 1: RoomSocket };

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

const OTHER = { receiver: 'sender', sender: 'receiver' } as const;
const utf8 = new TextEncoder();

export class Room {
  constructor(private readonly state: RoomState) {}

  /** The connections of `side` that the room has not closed, with what it remembers. */
  private open(side: RoomSide) {
    return this.state.getWebSockets(side).flatMap((socket) => {
      const seat = socket.deserializeAttachment();
      return seat ? [{ socket, seat }] : [];
    });
  }

  fetch(request: Request): Response {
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

  webSocketMessage(socket: RoomSocket, message: string | ArrayBuffer) {
    const seat = socket.deserializeAttachment();
    if (!seat) return;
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
    if (socket.deserializeAttachment()) this.closeAll();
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
