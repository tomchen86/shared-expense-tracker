import type { Rooms } from './app';
import type { IpHash } from './sharing/ip';
import type { RoomSide } from './sharing/transfer-room';
import type { GroupSeat, RoomOrder } from './sync/group-room';

// What the two Workers of an environment say to each other (ADR-0064). The Worker in
// front runs next to the phone and has the rooms; the Worker behind it runs next to the
// database and has the app. The one in front hands every request it does not answer
// itself to the one behind, with what stands for the address the request came from, and
// the one behind answers with what the rooms are to do, which the one in front then does:
// no request for a room and no message of one passes through the Worker that is placed.
// Both say it in headers that start with `x-api-`, and the Worker in front takes them off
// whatever comes from a phone or goes to one. A deploy uploads the Worker behind first,
// so a change here keeps the Worker in front that was deployed before it working, as a
// migration does (ADR-0019). Only workers.ts and workers-front.ts import this file.

/** The start of every header that only the two Workers set. */
const HEADER_PREFIX = 'x-api-';
/** On a request: the keyed hash of the address it came from, or what was missing. */
const IP_HASH_HEADER = `${HEADER_PREFIX}ip-hash`;
/** On an answer: what the rooms are to do, as JSON in ASCII. */
const ROOMS_HEADER = `${HEADER_PREFIX}rooms`;

const KEYED_HASH = /^[0-9a-f]{64}$/;

/** What an answer of the Worker behind asks of the rooms. */
export interface RoomWork {
  /** The room that takes the request's WebSocket upgrade, whose answer is the answer. */
  join?:
    { transfer: string; side: RoomSide } | { group: string; seat: GroupSeat };
  /** The orders for the rooms of these groups, to carry out before the answer is sent. */
  tell: [groupId: string, orders: RoomOrder[]][];
}

/** The headers without any that only the two Workers set. */
function withoutOurs(headers: Headers): Headers {
  const kept = new Headers();
  for (const [name, value] of headers) {
    if (!name.toLowerCase().startsWith(HEADER_PREFIX)) kept.append(name, value);
  }
  return kept;
}

/**
 * `request` as the Worker in front hands it on: as the phone sent it, but for the headers
 * only the two Workers set, of which it carries this one.
 */
export function toTheDatabase(request: Request, ipHash: IpHash): Request {
  const headers = withoutOurs(request.headers);
  headers.set(IP_HASH_HEADER, ipHash.hash ?? `no-${ipHash.lacks}`);
  return new Request(request, { headers });
}

/**
 * What the Worker in front said of the address a request came from. A request that did
 * not come through it has no address to count.
 */
export function ipHashFrom(request: Request): IpHash {
  const said = request.headers.get(IP_HASH_HEADER) ?? '';
  if (KEYED_HASH.test(said)) return { hash: said };
  return { lacks: said === 'no-key' ? 'key' : 'address' };
}

/**
 * JSON that a header can carry: JSON.stringify writes no line break and no control
 * character, and this writes every character past ASCII as its escape.
 */
const asciiJson = (value: unknown) =>
  JSON.stringify(value).replace(
    /[\u007f-￿]/g,
    (character) =>
      `\\u${character.charCodeAt(0).toString(16).padStart(4, '0')}`,
  );

/**
 * The rooms of the Worker that has none: they note what the app asks of them, and
 * `answer` puts the notes on the app's answer for the Worker that has the rooms.
 */
export function notedRooms(): {
  rooms: Rooms;
  answer(response: Response): Response;
} {
  const work: RoomWork = { tell: [] };
  // A room answers an upgrade itself. This stands in until the Worker in front asks it.
  const join = (room: RoomWork['join']) => {
    work.join = room;
    return Promise.resolve(new Response(null, { status: 200 }));
  };
  return {
    rooms: {
      join: (name, side) => join({ transfer: name, side }),
      joinGroup: (groupId, seat) => join({ group: groupId, seat }),
      tell: (groupId, orders) => {
        work.tell.push([groupId, orders]);
        return Promise.resolve();
      },
    },
    answer(response) {
      if (!work.join && work.tell.length === 0) return response;
      const headers = new Headers(response.headers);
      headers.set(ROOMS_HEADER, asciiJson(work));
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
    },
  };
}

/**
 * What an answer of the Worker behind asks of the rooms, and the answer for the phone,
 * which does not say it. An answer that asks nothing is passed on as it is.
 */
export function roomWorkOf(response: Response): {
  work: RoomWork | undefined;
  answer: Response;
} {
  const said = response.headers.get(ROOMS_HEADER);
  if (said === null) return { work: undefined, answer: response };
  return {
    work: JSON.parse(said) as RoomWork,
    answer: new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: withoutOurs(response.headers),
    }),
  };
}
