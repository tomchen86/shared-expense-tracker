import { act } from '@testing-library/react-native';
import {
  received,
  roomConnections,
  roomsAre,
  type RoomConnection,
} from './sharing-app';
import { settle } from './shell-appearance-app';

// The tests of the doorbell start the whole app on a phone whose API has rooms
// (sharing-app's stand-in for `WebSocket`, ADR-0050): the app connects by itself, and the
// test plays the room's end of each connection. It tells the app that something changed,
// closes a connection, or lets the phone's clock run and reads when the app tried again.
// A connection is named by what its path names: a group's ID, or an invite's code.
//
// Times are read from the phone's clock at each attempt (`request.at`), so a test checks
// an interval to the millisecond however far a wait of its own moved the clock.

/** The two notices a room sends (docs/specs/sync/spec.md, SYNC-365.1). */
export const LEDGER = '{"type":"ledger"}';
export const REQUESTS = '{"type":"requests"}';

/** From now on the API has rooms: a signed upgrade for a room's path opens. */
export function startRooms() {
  roomsAre('open');
}

/** How many connections the app has opened or tried to open so far: a mark to read later ones from. */
export const attemptsSoFar = () => roomConnections().length;

/** The connections to `name`'s room the app opened or tried to open since `from`, in order. */
export const attemptsOn = (name: string, from = 0) =>
  roomConnections()
    .slice(from)
    .filter((connection) => connection.name === name);

/** The last connection to `name`'s room the app opened that is still open; undefined when none is. */
export const openConnectionOn = (name: string) =>
  roomConnections().findLast(
    (connection) => connection.name === name && connection.state === 'open',
  );

/** The names of the rooms the app has connected to since `from` and is still connected to, sorted. */
export const roomsConnected = (from = 0) =>
  roomConnections()
    .slice(from)
    .filter(({ state }) => state === 'open')
    .map(({ name }) => name)
    .sort();

function theOpenConnectionOn(name: string): RoomConnection {
  const connection = openConnectionOn(name);
  if (!connection) throw new Error(`The app has no open connection to ${name}`);
  return connection;
}

/** The room tells the app's connection to `name`'s room `text`, and the app comes to rest. */
export async function roomTells(name: string, text: string) {
  await act(async () => theOpenConnectionOn(name).room.tells(text));
  await settle();
}

/**
 * The API, which had given the app's last upgrade for `name`'s room no answer, takes it
 * now, and the app comes to rest.
 */
export async function roomTakes(name: string) {
  const attempt = attemptsOn(name).at(-1);
  if (attempt?.state !== 'connecting') {
    throw new Error(`No upgrade for ${name} waits for an answer`);
  }
  await act(async () => attempt.room.takes());
  await settle();
}

/** The room closes the app's connection to `name`'s room, or the network drops it. */
export async function roomCloses(name: string) {
  await act(async () => theOpenConnectionOn(name).room.closes());
  await settle();
}

/**
 * Lets the app work, without moving the phone's clock, until it has sent no request and
 * begun no connection for a few turns: whatever it was doing has ended.
 */
export async function comesToRest() {
  let seen = -1;
  for (let same = 0; same < 5;) {
    await settle();
    const now = received().length + roomConnections().length;
    same = now === seen ? same + 1 : 0;
    seen = now;
  }
}

/** Lets this many milliseconds pass on the phone's clock with the app open. */
export const msPass = (ms: number) =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });

/**
 * Lets time pass until the phone's clock is `ms` milliseconds after `attempt` began, which
 * is also when the room answered it; it must not be later than that already.
 */
export async function untilMsAfter(attempt: RoomConnection, ms: number) {
  const left = attempt.request.at + ms - Date.now();
  if (left < 0) {
    throw new Error(`The attempt began ${ms - left} ms ago already`);
  }
  await msPass(left);
}

/** How many milliseconds lie between each attempt of `attempts` and the next. */
export const gaps = (attempts: RoomConnection[]) =>
  attempts
    .slice(1)
    .map(({ request }, index) => request.at - attempts[index].request.at);

/** How many pings the app has sent on `connection`. */
export const pingsOn = (connection: RoomConnection) =>
  connection.fromApp.filter((message) => message === 'ping').length;
