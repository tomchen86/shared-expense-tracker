import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocketServer, type RawData, type WebSocket } from 'ws';
import {
  joinRefusal,
  judgeMessage,
  newSeat,
  refusedJoin,
  type RoomSeat,
  type RoomSide,
} from './sharing/transfer-room';
import {
  answerOf,
  carryOut,
  sameSeat,
  type GroupSeat,
  type RoomOrder,
} from './sync/group-room';

// The rooms of a Node process (ADR-0050, ADR-0052): each is an object in memory that holds
// its connections, and passes messages between them or tells them what the API says, by
// the rules the Durable Object of workers-room.ts follows. Only node.ts imports this file.

interface Connection {
  seat: RoomSeat;
  /** Undefined until the upgrade is done. */
  socket?: WebSocket;
}

type Room = Map<RoomSide, Connection>;

/** A connection to a group's room (ADR-0052). */
interface GroupConnection {
  seat: GroupSeat;
  socket: WebSocket;
}

/** Finishes the upgrade of a request the room took, on its raw socket. */
export type AcceptUpgrade = (
  incoming: IncomingMessage,
  socket: Duplex,
  head: Buffer,
) => void;

export class NodeRooms {
  private readonly rooms = new Map<string, Room>();
  /** The rooms of groups, by group ID: each holds the connections that are open. */
  private readonly groups = new Map<string, Set<GroupConnection>>();
  private readonly server = new WebSocketServer({
    noServer: true,
    // What a room carries is ciphertext (ADR-0050).
    perMessageDeflate: false,
    // The room's own rules refuse a message long before this: it bounds memory.
    maxPayload: 1_048_576,
  });

  /**
   * Keeps `side` of the room of this name for one upgrade and resolves with what
   * finishes it, or with the room's refusal.
   */
  join(name: string, side: RoomSide): AcceptUpgrade | Response {
    const room: Room = this.rooms.get(name) ?? new Map();
    const refusal = joinRefusal([...room.keys()], side);
    if (refusal) return refusedJoin(refusal);
    const connection: Connection = { seat: newSeat(side) };
    room.set(side, connection);
    this.rooms.set(name, room);
    return (incoming, socket, head) => {
      // The room closed meanwhile: this side's place is no longer this upgrade's.
      if (room.get(side) !== connection) return void socket.destroy();
      if (socket.destroyed) return this.close(name, room);
      const closed = () => {
        if (room.get(side) === connection) this.close(name, room);
      };
      // Also when the handshake is one `ws` refuses: it answers and ends the socket
      // itself, and the side it held is free again.
      socket.once('close', closed);
      this.server.handleUpgrade(incoming, socket, head, (opened) => {
        connection.socket = opened;
        opened.on('message', (data, binary) =>
          this.pass(name, room, connection, data, binary),
        );
        opened.on('close', closed);
        opened.on('error', closed);
        if (room.get(side) !== connection) opened.close();
      });
    };
  }

  private pass(
    name: string,
    room: Room,
    from: Connection,
    data: RawData,
    binary: boolean,
  ) {
    if (room.get(from.seat.side) !== from) return;
    const peer = room.get(from.seat.side === 'sender' ? 'receiver' : 'sender');
    const bytes = Array.isArray(data) ? Buffer.concat(data) : data;
    const verdict = judgeMessage(
      from.seat,
      peer?.seat,
      binary,
      bytes.byteLength,
    );
    if (verdict === 'close') this.close(name, room);
    // The bytes as they came, text as text.
    else if (verdict === 'forward') peer?.socket?.send(bytes, { binary });
  }

  /** Closes every connection of the room. Its sides are free at once (SHARING-370.1). */
  private close(name: string, room: Room) {
    if (this.rooms.get(name) === room) this.rooms.delete(name);
    const connections = [...room.values()];
    room.clear();
    for (const { socket } of connections) socket?.close();
  }

  /**
   * Takes one upgrade into the room of the group of this ID, as the connection of `seat`,
   * and resolves with what finishes it. Once it is open, it takes the place of the
   * connection that seat had (SYNC-360.2).
   */
  joinGroup(groupId: string, seat: GroupSeat): AcceptUpgrade {
    return (incoming, socket, head) => {
      if (socket.destroyed) return;
      this.server.handleUpgrade(incoming, socket, head, (opened) => {
        for (const held of [...(this.groups.get(groupId) ?? [])]) {
          if (sameSeat(seat, held.seat)) this.leave(groupId, held, true);
        }
        const room = this.groups.get(groupId) ?? new Set<GroupConnection>();
        this.groups.set(groupId, room);
        const connection: GroupConnection = { seat, socket: opened };
        room.add(connection);
        opened.on('message', (data, binary) => {
          if (!this.groups.get(groupId)?.has(connection)) return;
          const bytes = Array.isArray(data) ? Buffer.concat(data) : data;
          const answer = answerOf(
            binary ? new Uint8Array(bytes as Buffer) : bytes.toString(),
          );
          if (answer === 'close') this.leave(groupId, connection, true);
          else opened.send(answer);
        });
        const gone = () => this.leave(groupId, connection, false);
        opened.on('close', gone);
        opened.on('error', gone);
      });
    };
  }

  /** Carries out what the API tells the room of the group of this ID. */
  tell(groupId: string, orders: RoomOrder[]) {
    const room = this.groups.get(groupId);
    if (!room) return;
    carryOut(
      [...room].map((connection) => ({ connection, seat: connection.seat })),
      orders,
      {
        send: (connection, text) => connection.socket.send(text),
        close: (connection) => this.leave(groupId, connection, true),
      },
    );
  }

  /** Takes a connection out of its group's room, and closes it when `close` says so. */
  private leave(groupId: string, connection: GroupConnection, close: boolean) {
    const room = this.groups.get(groupId);
    if (!room?.delete(connection)) return;
    if (room.size === 0) this.groups.delete(groupId);
    if (close) connection.socket.close();
  }

  /** Ends every connection, without waiting for the other end: the server closes. */
  closeAll() {
    for (const [name, room] of [...this.rooms]) this.close(name, room);
    for (const [groupId, room] of [...this.groups]) {
      for (const connection of [...room]) this.leave(groupId, connection, true);
    }
    for (const socket of this.server.clients) socket.terminate();
  }
}
