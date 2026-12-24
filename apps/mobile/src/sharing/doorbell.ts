import {
  ROOM_PING,
  ROOM_PONG,
  groupSocketPath,
  inviteSocketPath,
  readRoomNotice,
} from '@shared-expense/domain/api';
import type { Database } from '../storage';
import { subscribeToSyncEnds, syncGroup } from '../sync/loop';
import { signatureHeaders } from './api-request';
import { ensureDevice, readStoredDevice } from './device-identity';
import { listenForDoorbell } from './doorbell-signal';
import { askAgain } from './join-questions';
import { stateOf } from './own-requests';
import { listsEnded, refreshReceivedRequests } from './received-requests';

// The doorbell (ADR-0052): while the app is in front, a connection to the room of each
// shared ledger the phone holds and of each request of its own that waits for an answer.
// A room only says that something changed; the phone then syncs, lists or asks with the
// requests it has always had.

/** What keeps a phone connected to the rooms of its groups, until it is stopped. */
export interface Doorbell {
  /** Closes every connection and tries no more. */
  stop(): void;
}

/** The waits after an attempt that failed or a connection that was lost (SYNC-373.1). */
const RETRY_MS = [1_000, 5_000, 15_000, 60_000];
/** A connection that lasted this long starts the count of retries again. */
const LASTED_MS = 60_000;
/** An attempt with no answer is given up after this (SYNC-374.1). */
const GIVE_UP_MS = 10_000;
/** A ping every this long, and a connection with no pong this long after it is lost. */
const PING_MS = 30_000;
const PONG_MS = 10_000;
/** The least time between two starts that notices make of one thing (SYNC-372.1). */
const PACE_MS = 5_000;
/** How long the sync that opens the app waits for the connection (SYNC-371.1). */
const OPENING_WAIT_MS = 2_000;

/** `WebSocket` as React Native has it: a third argument carries the upgrade's headers. */
type PhoneWebSocket = new (
  url: string,
  protocols: string[] | undefined,
  options: { headers: Record<string, string> },
) => WebSocket;

type Timer = ReturnType<typeof setTimeout>;

/** A connection the doorbell keeps: to a ledger's room, or for a request. */
interface Line {
  kind: 'group' | 'invite';
  /** The group's ID, or the request's code. */
  name: string;
  socket?: WebSocket;
  state: 'connecting' | 'open' | 'waiting' | 'dormant';
  /** How many attempts in a row failed or connections were lost, for the next wait. */
  failures: number;
  /** When the connection opened, on the elapsed clock. */
  openedAt: number;
  /** A ping that has had no pong yet. */
  awaitingPong: boolean;
  timers: Set<Timer>;
  ended: boolean;
}

/** One thing that notices start, at most once every 5 seconds. */
interface Pace {
  last?: number;
  timer?: Timer;
}

const keyOf = (kind: Line['kind'], name: string) => `${kind} ${name}`;

/** Elapsed time, which a change to the phone's date or time leaves alone. */
const elapsed = () => performance.now();

/**
 * Connects this phone to the room of each shared ledger it holds and of each request of
 * its own that waits for an answer (ADR-0050), keeps those connections up, and does what
 * a room's notice says: it syncs the ledger, lists its requests, or asks what became of
 * the request (docs/specs/sync/spec.md, SYNC-370.2 to 374.1; docs/specs/sharing/spec.md,
 * SHARING-392.1 and 393.2). Starting it is the app opening: it syncs each shared ledger
 * once, as its connection opens or cannot be made, and after 2 seconds at the latest
 * (SYNC-89.4, SYNC-371.1).
 */
export function startDoorbell(
  database: Database,
  { apiUrl }: { apiUrl: string },
): Doorbell {
  let stopped = false;
  /**
   * The connections the data asked for when all of it was last replaced, by key: they wait
   * for the next opening of the app (SYNC-370.2, SHARING-393.2). What becomes a shared
   * ledger or a waiting request afterwards connects as at any other time.
   */
  let heldBack = new Set<string>();
  /** A replacement whose data has not been read yet: nothing connects meanwhile. */
  let replacing = false;
  const lines = new Map<string, Line>();
  const paces = new Map<string, Pace>();
  /** The ledgers whose sync of the opening waits for their first attempt. */
  const opening = new Map<string, Timer>();

  // What a connection or a notice starts.

  const sync = (groupId: string) =>
    void syncGroup(database, { apiUrl, groupId }).catch(() => undefined);

  const list = async (groupId: string) => {
    // A notice tells of what happened after the lists on their way were sent.
    await listsEnded(database, groupId);
    if (!stopped) await refreshReceivedRequests(database, groupId);
  };

  const ask = async (code: string) => {
    await stateOf(database, code).asking?.catch(() => undefined);
    const [waits] = await database.all(
      `SELECT 1 FROM join_requests WHERE code = ? AND sent = 1
       AND (outcome IS NULL OR outcome = 'choose-again')`,
      [code],
    );
    if (!stopped && waits) await askAgain(database, code);
  };

  /** The sync of the opening, now, unless it has started already. */
  function syncOpening(groupId: string) {
    const timer = opening.get(groupId);
    if (timer === undefined) return;
    clearTimeout(timer);
    opening.delete(groupId);
    sync(groupId);
  }

  /** Runs `run` now, or once 5 seconds have passed since it last ran for a notice. */
  function paced(key: string, run: () => unknown) {
    const pace = paces.get(key) ?? {};
    paces.set(key, pace);
    if (pace.timer !== undefined) return;
    const go = () => {
      pace.timer = undefined;
      pace.last = elapsed();
      void Promise.resolve(run()).catch(() => undefined);
    };
    const wait = pace.last === undefined ? 0 : pace.last + PACE_MS - elapsed();
    if (wait <= 0) go();
    else pace.timer = setTimeout(go, wait);
  }

  /** Drops what notices wait to start, and the syncs of the opening that wait. */
  function dropWaiting() {
    for (const pace of paces.values()) clearTimeout(pace.timer);
    paces.clear();
    for (const timer of opening.values()) clearTimeout(timer);
    opening.clear();
  }

  // One connection.

  function later(line: Line, ms: number, run: () => void) {
    const timer = setTimeout(() => {
      line.timers.delete(timer);
      run();
    }, ms);
    line.timers.add(timer);
  }

  function clearTimers(line: Line) {
    for (const timer of line.timers) clearTimeout(timer);
    line.timers.clear();
  }

  /** Lets go of the line's socket, which says nothing more, and closes it. */
  function letGo(line: Line) {
    const socket = line.socket;
    line.socket = undefined;
    line.awaitingPong = false;
    clearTimers(line);
    if (!socket) return;
    socket.onopen = socket.onclose = socket.onerror = socket.onmessage = null;
    socket.close();
  }

  function end(line: Line) {
    line.ended = true;
    letGo(line);
    lines.delete(keyOf(line.kind, line.name));
  }

  // Only a line that has not ended fails, is lost or tries again: its socket's handlers
  // and its timers go when it ends, and an attempt looks at `ended` after its awaits.
  function retry(line: Line) {
    const wait = RETRY_MS[Math.min(line.failures, RETRY_MS.length - 1)];
    line.failures += 1;
    line.state = 'waiting';
    later(line, wait, () => void attempt(line));
  }

  /** The attempt did not connect: it was refused, had no answer, or sent nothing. */
  function failed(line: Line) {
    letGo(line);
    if (line.kind === 'group') syncOpening(line.name);
    retry(line);
  }

  /** The connection that was open is lost, or taken for lost. */
  function lost(line: Line) {
    letGo(line);
    if (elapsed() - line.openedAt >= LASTED_MS) line.failures = 0;
    retry(line);
  }

  function ping(line: Line) {
    line.socket!.send(ROOM_PING);
    line.awaitingPong = true;
    later(line, PONG_MS, () => {
      if (line.awaitingPong) lost(line);
    });
    later(line, PING_MS, () => ping(line));
  }

  function opened(line: Line) {
    line.state = 'open';
    line.openedAt = elapsed();
    later(line, PING_MS, () => ping(line));
    if (line.kind === 'group') {
      // This sync is the one of the opening, when that one still waited for it.
      clearTimeout(opening.get(line.name));
      opening.delete(line.name);
      sync(line.name);
    } else void ask(line.name).catch(() => undefined);
  }

  /** What a notice starts, by the kind of connection and of notice. */
  const onNotice: Record<string, (name: string) => unknown> = {
    'group ledger': sync,
    'group requests': list,
    'invite requests': ask,
  };

  function heard(line: Line, data: unknown) {
    if (data === ROOM_PONG) {
      line.awaitingPong = false;
      return;
    }
    // Anything else that is no notice, or one this connection is not told, does nothing.
    const what = `${line.kind} ${readRoomNotice(String(data))}`;
    const act = onNotice[what];
    if (act) paced(`${what} ${line.name}`, () => act(line.name));
  }

  /**
   * The signed headers of an upgrade to `path`, or why none is sent: the authorization
   * lapsed, or the attempt fails. A phone with no device identity, or one not registered
   * yet, has nothing to connect with: its sync makes and registers one, and a later try
   * connects. The identity is read as it is now, without waiting for the turn of
   * whatever is making or replacing one: what lapsed sends nothing and waits for nothing.
   */
  async function signUpgrade(
    path: string,
  ): Promise<Record<string, string> | 'lapsed' | 'failed'> {
    try {
      const stored = await readStoredDevice(database);
      const device = stored && (await ensureDevice(database));
      if (device === 'lost') return 'lapsed';
      if (!device?.registered) return 'failed';
      return await signatureHeaders(
        database,
        device,
        'GET',
        path,
        new Uint8Array(0),
      );
    } catch {
      // A secure store that cannot be read for the moment is an attempt that failed.
      return 'failed';
    }
  }

  async function attempt(line: Line) {
    line.state = 'connecting';
    const path =
      line.kind === 'group'
        ? groupSocketPath(line.name)
        : inviteSocketPath(line.name);
    const headers = await signUpgrade(path);
    // Stopped, or no longer wanted, while it read and signed: nothing more for it.
    if (line.ended) return;
    if (headers === 'lapsed') {
      // Nothing is sent, and nothing waits (SYNC-370.2).
      line.state = 'dormant';
      if (line.kind === 'group') syncOpening(line.name);
      return;
    }
    if (headers === 'failed') return failed(line);
    const socket = new (WebSocket as unknown as PhoneWebSocket)(
      `${apiUrl.replace(/^http/, 'ws')}${path}`,
      undefined,
      { headers },
    );
    line.socket = socket;
    later(line, GIVE_UP_MS, () => failed(line));
    socket.onopen = () => {
      clearTimers(line);
      opened(line);
    };
    socket.onerror = socket.onclose = () => {
      if (line.state === 'connecting') failed(line);
      else lost(line);
    };
    socket.onmessage = ({ data }) => heard(line, data);
  }

  // Which connections to keep.

  /**
   * Every shared ledger the phone holds, and the connections its data asks for, by key:
   * each shared ledger that is no read-only copy and waits for no move, and each request
   * that waits for approval or has to be chosen again.
   */
  async function readTargets() {
    const ledgers = await database.all<{ groupId: string; live: number }>(
      `SELECT groupId, (readOnly IS NULL AND transferId IS NULL) AS live
       FROM sync_groups ORDER BY rowid`,
    );
    const requests = await database.all<{ code: string }>(
      `SELECT code FROM join_requests WHERE code IS NOT NULL AND sent = 1
       AND (outcome IS NULL OR outcome = 'choose-again') ORDER BY position`,
    );
    const targets = new Map(
      [
        ...ledgers
          .filter(({ live }) => live)
          .map(({ groupId }) => ({ kind: 'group' as const, name: groupId })),
        ...requests.map(({ code }) => ({
          kind: 'invite' as const,
          name: code,
        })),
      ].map((target) => [keyOf(target.kind, target.name), target]),
    );
    return { ledgers, targets };
  }

  async function lookAgain(opens: boolean) {
    const { ledgers, targets } = await readTargets();
    if (stopped) return;
    const wanted = new Map(
      [...targets].filter(([key]) => !replacing && !heldBack.has(key)),
    );
    for (const [key, line] of lines) if (!wanted.has(key)) end(line);
    for (const [key, { kind, name }] of wanted) {
      if (lines.has(key)) continue;
      const line: Line = {
        kind,
        name,
        state: 'connecting',
        failures: 0,
        openedAt: 0,
        awaitingPong: false,
        timers: new Set(),
        ended: false,
      };
      lines.set(key, line);
      if (opens && kind === 'group')
        opening.set(
          name,
          setTimeout(() => syncOpening(name), OPENING_WAIT_MS),
        );
      void attempt(line);
    }
    // A ledger with no connection to wait for syncs at once: a read-only copy, or one
    // that waits to finish a move, whose sync sends the finish (SHARING-355.2).
    if (opens)
      for (const { groupId } of ledgers)
        if (!wanted.has(keyOf('group', groupId))) sync(groupId);
  }

  let looking = Promise.resolve();
  const look = (opens = false) => {
    looking = looking.then(() => lookAgain(opens)).catch(() => undefined);
  };

  const unlisten = listenForDoorbell(database, (signal) => {
    if (signal.kind === 'replaced') {
      replacing = true;
      for (const line of [...lines.values()]) end(line);
      dropWaiting();
      // What the new data asks for waits for the next opening. Until it is read nothing
      // connects, and if it cannot be read nothing does until then either.
      looking = looking
        .then(async () => {
          heldBack = new Set((await readTargets()).targets.keys());
          replacing = false;
        })
        .catch(() => undefined);
      return;
    }
    // A request the user sends waits for approval from then on, as at any other time.
    if (signal.kind === 'sent') heldBack.delete(keyOf('invite', signal.code));
    look();
  });
  // A sync can make a ledger a read-only copy, or finish a move.
  const unsubscribe = subscribeToSyncEnds(database, () => look());
  look(true);

  return {
    stop() {
      stopped = true;
      unlisten();
      unsubscribe();
      for (const line of [...lines.values()]) end(line);
      dropWaiting();
    },
  };
}
