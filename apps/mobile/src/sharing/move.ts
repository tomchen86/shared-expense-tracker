import { bytesToHex, concatBytes, hexToBytes } from '@noble/hashes/utils.js';
import {
  TRANSFER_CHUNK_COUNT_LIMIT,
  TRANSFER_REFUSAL_STATUS,
  isTransferExpiryResponse,
  isTransferRefusal,
  readTransferMessage,
  transferApprovalPath,
  transferPath,
  transferSocketPath,
  type ApproveTransferRequest,
  type TransferGroup,
  type TransferMessage,
} from '@shared-expense/domain/api';
import {
  TRANSFER_CHUNK_PLAINTEXT_LIMIT,
  decodeTransferBundle,
  decrypt,
  encodeTransferBundle,
  encrypt,
  openTransferKey,
  readTransferPairingCode,
  sealTransferKey,
  transferChunkAssociatedData,
  transferPairingCode,
  transferVerificationCode,
  type TransferGroupKey,
} from '@shared-expense/domain/crypto';
import { getRandomValues } from 'expo-crypto';
import type { Database, SqlExecutor } from '../storage';
import { syncGroup } from '../sync/loop';
import { sharedGroup, writeLocalChange } from '../sync/records';
import { countTransfer } from '../sync/replacements';
import { applyRoster } from '../sync/roster';
import { GIVE_UP_AFTER_MS, jsonIn, readGroupKey } from '../sync/transport';
import { apiUrl } from './api-address';
import { sendApiRequest } from './api-request';
import {
  ensureDevice,
  readCorrectedTime,
  readStoredDevice,
} from './device-identity';
import { deleteGroupKey, storeGroupKey } from './group-key';
import { keysOfJoinsUnderWay } from './join-keys';
import {
  cancelJoinRequest,
  connectAgain,
  renewBeforeCopyConfirmation,
} from './join-requests';
import { fromStored, stateOf, type StoredJoinRequest } from './own-requests';
import { openSignedSocket } from './signed-socket';
import { finishTransfer, type FinishOutcome } from './transfer-finish';

// Moving to a new phone from a QR code the new phone shows (docs/specs/sharing/spec.md,
// SHARING-340.2 to 385.1; ADR-0051). `receiveMove` is the new phone's side and `sendMove`
// the old phone's: the two talk through the transfer's room on the API, which passes
// their messages on and stores none (ADR-0050). Each runs from the press that starts it
// to the end of that move, and tells its screen what to show through its steps.

/** What the bundle's export file holds, for the confirmation (SHARING-351.2). */
export interface TransferSummary {
  exportedAtMs: number;
  groups: number;
  expenses: number;
}

/** What the new phone's side tells its screen, and asks of it. */
export interface ReceiveMoveSteps {
  /**
   * The pairing code to show as a QR code, once the transfer is open on the API and the
   * phone is connected to its room (SHARING-373.1).
   */
  showPairing(pairing: string): void;
  /** The six digits to show, once an old phone has connected (SHARING-378.1). */
  showCode(code: string): void;
  /** Asks the user whether the bundle's data may replace this phone's (SHARING-351.2). */
  confirm(summary: TransferSummary): Promise<boolean>;
  /** Runs the replacement in one transaction of the phone's database (SHARING-352.4). */
  replaceLocalData(
    replace: (transaction: SqlExecutor) => Promise<void>,
  ): Promise<void>;
  /**
   * How far the move is, once the box has opened: waiting for the old phone, or how many
   * of its chunks have arrived (SHARING-382.2).
   */
  progress?(
    at: 'waiting' | 'finishing' | { received: number; count: number },
  ): void;
  /** The user's Cancel (SHARING-384.1). */
  cancelled?: AbortSignal;
}

/** Why receiving a move ended with nothing written. */
export type ReceiveMoveFailure =
  /** No answer to the request that opens the transfer, no API, or no room. */
  | 'offline'
  /** The transfer could not be opened, or the phone's identity not renewed. */
  | 'error'
  /** Nobody finished pairing before the QR code ran out (SHARING-374.1). */
  | 'expired'
  | 'unusable'
  | 'too-many-codes'
  | 'newer'
  /** The old phone said stop. */
  | 'stopped'
  /** The connection closed, or the old phone did not answer in time. */
  | 'lost'
  /** No answer to the request that cancels a request to join (SHARING-518.1). */
  | 'not-cancelled'
  | 'not-written';

/** What became of receiving a move (SHARING-348.2 to 356.2). */
export type ReceiveMoveResult =
  /** The data was replaced and the API finished the transfer. */
  | { outcome: 'moved' }
  /** The data was replaced, and the request that finishes the transfer has no result yet. */
  | { outcome: 'waiting' }
  /** The data was replaced, and the API refused to finish: the ledgers are read-only copies. */
  | { outcome: 'not-moved' }
  /** The user cancelled: nothing was written. */
  | { outcome: 'cancelled' }
  /**
   * Nothing was written: the phone is in these shared ledgers, oldest first, which the data
   * would remove from it (SHARING-394.1), or a member has just approved it for the one
   * named (SHARING-517.1).
   */
  | { outcome: 'member'; groups: string[] }
  /** Nothing was written. */
  | { outcome: 'failed'; reason: ReceiveMoveFailure };

/** What the old phone's side asks of its screen. */
export interface SendMoveSteps {
  /**
   * Asks the user for the six digits the new phone shows, and again after digits the new
   * phone's box did not open with (SHARING-377.1, SHARING-379.1). A Cancel comes
   * through `cancelled`.
   */
  askCode(): Promise<string>;
  /**
   * How far the move is, once the new phone is ready: before the first chunk, how many
   * chunks it has acknowledged, or all of them (SHARING-382.2).
   */
  progress?(
    at: 'starting' | 'sent' | { acknowledged: number; count: number },
  ): void;
  /** The user's Cancel (SHARING-384.1). */
  cancelled?: AbortSignal;
}

/** Why sending a move ended with nothing moved, as far as this phone knows. */
export type SendMoveFailure =
  | 'offline'
  | 'unsent'
  | 'too-large'
  | 'error'
  /** The room could not be reached. */
  | 'not-reached'
  /** The pairing code's transfer or key cannot be used. */
  | 'bad-qr'
  /** The new phone said stop. */
  | 'stopped'
  /** The connection closed, or the new phone did not answer in time, before it had every chunk. */
  | 'lost'
  /** The same once it had every chunk: only the new phone knows how the move ended. */
  | 'check';

/** What became of sending a move (SHARING-341.3 to 344.2, SHARING-383.1, SHARING-384.1). */
export type SendMoveResult =
  /** The new phone said the move is done, and this phone has synced since (SHARING-383.1). */
  | { outcome: 'moved' }
  /** After the sync the phone is in no shared ledger. */
  | { outcome: 'not-in-a-group' }
  /** The user cancelled: nothing was sent but the phone's box public key. */
  | { outcome: 'cancelled' }
  | { outcome: 'failed'; reason: SendMoveFailure };

/**
 * The phone's files and the export file's code. They bring Expo's native modules, so they
 * load when a move runs: what loads this capability without them, such as the sync tests
 * in Node, goes on as before.
 */
function loadFiles() {
  /* eslint-disable @typescript-eslint/no-require-imports */
  return {
    ...(require('../storage/expo-files') as typeof import('../storage/expo-files')),
    ...(require('../backup/export') as typeof import('../backup/export')),
    ...(require('../backup/import') as typeof import('../backup/import')),
  };
  /* eslint-enable @typescript-eslint/no-require-imports */
}
type Files = ReturnType<typeof loadFiles>;

/** The most bytes a bundle has: 256 chunks of 262,103 bytes (SHARING-342.2). */
const BUNDLE_LIMIT =
  TRANSFER_CHUNK_COUNT_LIMIT * TRANSFER_CHUNK_PLAINTEXT_LIMIT;
/** How many boxes that do not open end a move (SHARING-380.1). */
const WRONG_CODE_LIMIT = 5;

/** The shared ledgers the phone is in, oldest first. */
export const sharedLedgersIn = (database: SqlExecutor) =>
  database.all<{ groupId: string; name: string }>(
    `SELECT s.groupId, g.name FROM sync_groups s JOIN groups g ON g.id = s.groupId
     WHERE s.readOnly IS NULL ORDER BY g.position`,
  );

// The room

/** What reaches a phone through the room, or ends its wait for it. */
type Incoming =
  | { text: string; message: TransferMessage | undefined }
  | { chunk: Uint8Array }
  | { end: 'closed' | 'timeout' | 'cancelled' };

/** A phone's connection to a transfer's room: what arrives waits until the move takes it. */
class Room {
  private readonly arrived: Incoming[] = [];
  private readonly waiting = new Set<() => void>();
  private open = true;

  constructor(
    private readonly socket: WebSocket,
    private readonly cancelled: AbortSignal | undefined,
  ) {
    socket.onmessage = ({ data }: { data: unknown }) => {
      this.arrived.push(
        typeof data === 'string'
          ? { text: data, message: readTransferMessage(data) }
          : { chunk: new Uint8Array(data as ArrayBuffer) },
      );
      this.wake();
    };
    socket.onclose = () => {
      this.open = false;
      this.wake();
    };
    cancelled?.addEventListener('abort', () => this.wake());
  }

  private wake() {
    for (const waiter of [...this.waiting]) waiter();
  }

  /** Whether `next` would resolve at once. */
  private get ready() {
    return (
      this.cancelled?.aborted === true || this.arrived.length > 0 || !this.open
    );
  }

  /**
   * Resolves once something has arrived, the connection has closed or the user has
   * cancelled, or `ms` have passed, and takes nothing.
   */
  arrival(ms?: number): Promise<void> {
    if (this.ready) return Promise.resolve();
    return new Promise<void>((resolve) => {
      const done = () => {
        clearTimeout(timer);
        this.waiting.delete(done);
        resolve();
      };
      const timer = ms === undefined ? undefined : setTimeout(done, ms);
      this.waiting.add(done);
    });
  }

  /** Sends a message while the connection is open. */
  send(message: TransferMessage | Uint8Array) {
    if (!this.open) return;
    try {
      this.socket.send(
        message instanceof Uint8Array ? message : JSON.stringify(message),
      );
    } catch {
      // The connection closed meanwhile: its close ends the wait that follows.
    }
  }

  /**
   * What arrives next, the user's Cancel, the close of the connection, or `timeout`
   * once `ms` have passed with none of them.
   */
  async next(ms?: number): Promise<Incoming> {
    if (ms === undefined || ms > 0) await this.arrival(ms);
    if (this.cancelled?.aborted) return { end: 'cancelled' };
    return this.arrived.shift() ?? { end: this.open ? 'timeout' : 'closed' };
  }

  /** Closes the connection. What arrives afterwards is not looked at. */
  close() {
    if (!this.open) return;
    this.open = false;
    this.socket.onmessage = this.socket.onclose = null;
    this.socket.close();
  }
}

const connect = async (
  database: Database,
  url: string,
  transferId: string,
  cancelled: AbortSignal | undefined,
) => {
  const socket = await openSignedSocket(database, {
    apiUrl: url,
    path: transferSocketPath(transferId),
    giveUpAfterMs: GIVE_UP_AFTER_MS,
  });
  return socket && new Room(socket, cancelled);
};

const CANCELLED = Symbol('cancelled');

/**
 * What `start` resolves with, or `CANCELLED` at once when the user cancels first, or has
 * already: then `start` is not called, and what a request that was under way resolves
 * with later goes to `late`, and to nobody else (SHARING-386.1).
 */
function unlessCancelled<T>(
  cancelled: AbortSignal | undefined,
  start: () => Promise<T>,
  late?: (value: T) => void,
): Promise<T | typeof CANCELLED> {
  if (cancelled?.aborted) return Promise.resolve(CANCELLED);
  const work = start();
  return new Promise((resolve, reject) => {
    const abandon = () => {
      resolve(CANCELLED);
      work.then(late, () => undefined);
    };
    // Once the work has its result, a later Cancel is no longer about it.
    const done = () => cancelled?.removeEventListener('abort', abandon);
    cancelled?.addEventListener('abort', abandon);
    work.then(done, done);
    work.then(resolve, reject);
  });
}

/** How long until the phone's corrected time reaches `atMs`. */
const msUntil = async (database: Database, atMs: number) =>
  atMs - (await readCorrectedTime(database));

// The old phone's side

/** Every group key the secure store holds for the ledger up to its epoch, which it must hold. */
async function keysOf(groupId: string, epoch: number) {
  const keys: TransferGroupKey[] = [];
  for (let each = 1; each <= epoch; each += 1) {
    const key = await readGroupKey(groupId, each);
    if (key) keys.push({ groupId, epoch: each, key });
    else if (each === epoch) return undefined;
  }
  return keys;
}

interface Bundle {
  bundle: Uint8Array;
  groups: TransferGroup[];
}
type Made = Bundle | Exclude<SendMoveResult, { outcome: 'moved' }>;

const failed = <Reason extends string>(reason: Reason) =>
  ({ outcome: 'failed', reason }) as const;

/** The export file of this moment and the ledgers' keys, as a bundle (SHARING-342.2). */
async function makeBundle(
  database: Database,
  directory: string,
  files: Files,
): Promise<Made> {
  const path = await files.writeExportFile(database, directory);
  const file = await files.openDatabaseFile(path);
  let groups: TransferGroup[];
  let unsent: number;
  try {
    groups = await file.all<TransferGroup>(
      `SELECT groupId, epoch, cursor FROM sync_groups WHERE readOnly IS NULL
       ORDER BY groupId`,
    );
    // Unsent, and confirmed but not yet in a stored page: neither may move (SHARING-341.3).
    [{ unsent }] = await file.all<{ unsent: number }>(
      `SELECT count(*) AS unsent FROM sync_outbox o JOIN sync_groups s
       ON s.groupId = o.groupId WHERE s.readOnly IS NULL`,
    );
  } finally {
    await file.close();
  }
  if (groups.length === 0) return { outcome: 'not-in-a-group' };
  if (unsent > 0) return failed('unsent');
  const keys: TransferGroupKey[] = [];
  for (const { groupId, epoch } of groups) {
    const held = await keysOf(groupId, epoch);
    if (!held) return failed('error');
    keys.push(...held);
  }
  // ponytail: the whole file and bundle are in memory, 128 MB at the limit; read the
  // file in pieces if phones run short.
  const bundle = encodeTransferBundle({
    file: await files.readFileBytes(path),
    keys,
  });
  if (bundle.length > BUNDLE_LIMIT) return failed('too-large');
  return { bundle, groups };
}

/**
 * Syncs every shared ledger the phone is in, one after another, each with the key
 * fetches and rotations its sync asks for, and packs the data of that moment
 * (SHARING-341.3, SHARING-342.2). A sync can itself write an event, so when the bundle
 * would hold one that is not uploaded, it does both once more.
 */
async function prepare(
  database: Database,
  url: string,
  files: Files,
  cancelled: AbortSignal | undefined,
): Promise<Made> {
  for (let attempt = 1; ; attempt += 1) {
    for (const { groupId } of await sharedLedgersIn(database)) {
      const end = await syncGroup(database, {
        apiUrl: url,
        groupId,
        lastSync: true,
      });
      // After a Cancel the sync under way ends as any sync, and nothing follows it.
      if (cancelled?.aborted) return { outcome: 'cancelled' };
      if (end.unanswered) return failed('offline');
    }
    const directory = await files.createTemporaryDirectory();
    try {
      const made = await makeBundle(database, directory, files);
      if (
        !('outcome' in made) ||
        made.outcome !== 'failed' ||
        made.reason !== 'unsent' ||
        attempt === 2
      )
        return made;
    } catch {
      return failed('error');
    } finally {
      await files.removePath(directory).catch(() => undefined);
    }
  }
}

/** Why an approval the API refused ends the move, or `stale` when it is worth one more try. */
function approvalRefused(
  status: number,
  said: unknown,
): SendMoveFailure | 'stale' {
  if (
    !isTransferRefusal(said) ||
    TRANSFER_REFUSAL_STATUS[said.error] !== status
  )
    return 'error';
  return said.error === 'transfer-stale' ? 'stale' : 'bad-qr';
}

/**
 * The old phone's side of a move to the phone whose pairing code this is: syncs, packs,
 * connects, and once the user's digits open the new phone's box approves the transfer
 * and sends the bundle.
 */
export function sendMove(
  database: Database,
  pairing: string,
  steps: SendMoveSteps,
): Promise<SendMoveResult> {
  const held: { room?: Room } = {};
  // Whatever fails, the move ends as one that cannot go on does (SHARING-344.2): the
  // new phone is told, and the connection does not stay open behind a screen that left.
  return sendThrough(database, pairing, steps, held).catch(() => {
    held.room?.send({ type: 'stop' });
    held.room?.close();
    return failed('error');
  });
}

async function sendThrough(
  database: Database,
  pairing: string,
  steps: SendMoveSteps,
  held: { room?: Room },
): Promise<SendMoveResult> {
  const read = readTransferPairingCode(pairing);
  if (!read) return failed('bad-qr');
  const { transferId } = read;
  const url = apiUrl();
  if (!url) return failed('offline');
  const files = loadFiles();
  const { cancelled } = steps;

  let made = await unlessCancelled(cancelled, () =>
    prepare(database, url, files, cancelled),
  );
  if (made === CANCELLED) return { outcome: 'cancelled' };
  if ('outcome' in made) return made;
  const device = await ensureDevice(database).catch(() => 'lost' as const);
  if (device === 'lost') return failed('error');
  // A connection that opens after a Cancel is closed at once.
  const room = await unlessCancelled(
    cancelled,
    () => connect(database, url, transferId, cancelled),
    (late) => late?.close(),
  );
  if (room === CANCELLED) return { outcome: 'cancelled' };
  if (!room) return failed('not-reached');
  held.room = room;

  /** Ends the move here: the new phone is told unless it is the one that ended it. */
  const end = (result: SendMoveResult, tell = true): SendMoveResult => {
    if (tell) room.send({ type: 'stop' });
    room.close();
    return result;
  };
  /** What a message that is not the one awaited makes of the move. */
  const unexpected = (
    got: Incoming,
    acknowledgedAll = false,
  ): SendMoveResult => {
    if ('end' in got) {
      if (got.end === 'cancelled') return end({ outcome: 'cancelled' });
      return end(failed(acknowledgedAll ? 'check' : 'lost'), false);
    }
    if ('message' in got && got.message?.type === 'stop')
      return end(failed('stopped'), false);
    return end(failed('error'));
  };

  room.send({ type: 'hello', boxKey: device.boxKey });

  // The digits, until the new phone's box opens with them (SHARING-379.1).
  let bundleKey: Uint8Array | undefined;
  for (;;) {
    // A message, the close of the connection or Cancel ends the wait for the user.
    const code = await Promise.race([
      steps.askCode(),
      room.arrival().then(() => null),
    ]);
    if (code === null) return unexpected(await room.next(0));
    bundleKey ??= getRandomValues(new Uint8Array(32));
    let box: Uint8Array;
    try {
      box = sealTransferKey({
        senderSecretKey: device.boxSecretKey,
        recipientPublicKey: read.boxPublicKey,
        transferId,
        code,
        nonce: getRandomValues(new Uint8Array(24)),
        bundleKey,
      });
    } catch {
      return end(failed('bad-qr'));
    }
    room.send({ type: 'key', box: bytesToHex(box) });
    const answer = await room.next(GIVE_UP_AFTER_MS);
    if ('message' in answer && answer.message?.type === 'ready') break;
    if (!('message' in answer) || answer.message?.type !== 'wrong-code')
      return unexpected(answer);
  }

  // The approval, and once more after a sync when the API calls it stale (SHARING-381.1).
  steps.progress?.('starting');
  let expiresAtMs: number;
  for (let attempt = 1; ; attempt += 1) {
    const body: ApproveTransferRequest = { groups: made.groups };
    const answer = await unlessCancelled(cancelled, () =>
      sendApiRequest(database, {
        apiUrl: url,
        method: 'POST',
        path: transferApprovalPath(transferId),
        body: JSON.stringify(body),
        deviceId: device.deviceId,
        giveUpAfterMs: GIVE_UP_AFTER_MS,
      }),
    );
    if (answer === CANCELLED) return end({ outcome: 'cancelled' });
    if (answer.outcome === 'no-answer') return end(failed('offline'));
    if (answer.outcome !== 'answered') return end(failed('error'));
    const said = jsonIn(answer.body);
    if (answer.status === 200 && isTransferExpiryResponse(said)) {
      expiresAtMs = said.expiresAtMs;
      break;
    }
    const why = approvalRefused(answer.status, said);
    if (why !== 'stale' || attempt === 2)
      return end(failed(why === 'stale' ? 'error' : why));
    const again = await unlessCancelled(cancelled, () =>
      prepare(database, url, files, cancelled),
    );
    if (again === CANCELLED) return end({ outcome: 'cancelled' });
    if ('outcome' in again) return end(again);
    made = again;
  }

  const { bundle } = made;
  const count = Math.max(
    1,
    Math.ceil(bundle.length / TRANSFER_CHUNK_PLAINTEXT_LIMIT),
  );
  room.send({ type: 'start', count });
  for (let index = 0; index < count; index += 1) {
    steps.progress?.({ acknowledged: index, count });
    room.send(
      encrypt({
        key: bundleKey,
        nonce: getRandomValues(new Uint8Array(24)),
        plaintext: bundle.subarray(
          index * TRANSFER_CHUNK_PLAINTEXT_LIMIT,
          (index + 1) * TRANSFER_CHUNK_PLAINTEXT_LIMIT,
        ),
        associatedData: transferChunkAssociatedData({
          transferId,
          index,
          count,
        }),
      }),
    );
    const answer = await room.next(GIVE_UP_AFTER_MS);
    if (
      !('message' in answer) ||
      answer.message?.type !== 'ack' ||
      answer.message.index !== index
    )
      return unexpected(answer);
  }

  // The data is on the new phone: what happens next is its user's (SHARING-383.1).
  steps.progress?.('sent');
  const last = await room.next(await msUntil(database, expiresAtMs));
  if (!('message' in last) || last.message?.type !== 'done')
    return unexpected(last, true);
  room.close();
  for (const { groupId } of await sharedLedgersIn(database))
    await syncGroup(database, { apiUrl: url, groupId }).catch(() => undefined);
  return { outcome: 'moved' };
}

// The new phone's side

/**
 * The first of this phone's requests whose approval could take over a member, or would by
 * what the API may have of it (SHARING-516.1).
 */
async function requestToCancel(db: SqlExecutor) {
  const [request] = await db.all<StoredJoinRequest>(
    `SELECT * FROM join_requests WHERE takeover = 1 OR outcome = 'choose-again'
     ORDER BY position LIMIT 1`,
  );
  return request && fromStored(request);
}

/**
 * Cancels them one after another, each once what is on its way about it has a result,
 * however long that takes (SHARING-525.1). Resolves with how the move ends when one is
 * not cancelled.
 */
async function cancelRequests(
  database: Database,
): Promise<ReceiveMoveResult | undefined> {
  for (
    let request = await requestToCancel(database);
    request;
    request = await requestToCancel(database)
  ) {
    const { sending } = stateOf(database, request.code);
    if (sending) {
      await sending;
      continue;
    }
    const cancelled = await cancelJoinRequest(database, request);
    // A member has approved it (SHARING-517.1).
    if (cancelled.kind === 'member')
      return { outcome: 'member', groups: [request.groupName] };
    if (cancelled.kind === 'failed')
      return failed(
        cancelled.message === connectAgain ? 'not-cancelled' : 'not-written',
      );
  }
}

/**
 * In the transaction that replaces the local data (SHARING-352.4, SHARING-353.1): keeps
 * this phone's device identity, drops the old phone's join requests, and makes each
 * shared ledger this device's, waiting to finish the transfer with the roster event that
 * says this phone stands for you.
 */
async function takeOver(
  tx: SqlExecutor,
  own: { deviceId: string; registered: number; clockOffsetMs: number },
  boxKey: string,
  transferId: string,
) {
  await tx.run('DELETE FROM device_identity');
  await tx.run(
    `INSERT INTO device_identity (singleton, deviceId, registered, clockOffsetMs)
     VALUES (1, ?, ?, ?)`,
    [own.deviceId, own.registered, own.clockOffsetMs],
  );
  await tx.run('DELETE FROM join_requests');
  // A ledger that waited for another transfer waits for this one from here on.
  await tx.run(
    'UPDATE sync_groups SET transferEvent = NULL, transferId = NULL',
  );
  const ledgers = await tx.all<{
    groupId: string;
    memberId: string;
    userId: string;
  }>(
    `SELECT s.groupId, m.id AS memberId, i.userId
     FROM sync_groups s, local_identity i
     JOIN group_members m ON m.groupId = s.groupId AND m.userId = i.userId
     WHERE s.readOnly IS NULL ORDER BY s.groupId`,
  );
  for (const { groupId, memberId, userId } of ledgers) {
    await tx.run('UPDATE sync_groups SET device = ? WHERE groupId = ?', [
      own.deviceId,
      groupId,
    ]);
    await writeLocalChange(
      tx,
      (await sharedGroup(tx, groupId))!,
      'device',
      own.deviceId,
      { member: { memberId, userId, boxKey } },
    );
    await tx.run(
      `UPDATE sync_groups SET transferId = ?, transferEvent = (
         SELECT id FROM sync_outbox WHERE groupId = ? ORDER BY position DESC LIMIT 1)
       WHERE groupId = ?`,
      [transferId, groupId, groupId],
    );
    await applyRoster(tx, groupId);
  }
}

/** Starts a sync of each ledger once the transfer is finished (SHARING-354.2). */
async function syncMoved(database: Database, url: string) {
  for (const { groupId } of await sharedLedgersIn(database))
    void syncGroup(database, { apiUrl: url, groupId }).catch(() => undefined);
}

/** Sends the request that finishes the transfer, and syncs once it is finished (SHARING-354.2, SHARING-357.2). */
export async function finishWaitingTransfer(
  database: Database,
): Promise<FinishOutcome> {
  const url = apiUrl();
  if (!url) return 'no-answer';
  const finished = await finishTransfer(database, url);
  if (finished === 'finished') await syncMoved(database, url);
  return finished;
}

/**
 * The new phone's side of a move: opens a transfer, shows its pairing code and then its
 * digits, receives the bundle, and once `confirm` agrees replaces the local data and asks
 * the API to finish the transfer.
 */
export function receiveMove(
  database: Database,
  steps: ReceiveMoveSteps,
): Promise<ReceiveMoveResult> {
  const held: ReceiveHeld = { failure: 'error' };
  // Whatever fails before the data is replaced, the move ends as one that cannot go on
  // does (SHARING-349.3): the old phone is told, and its screen does not wait for nothing.
  return receiveThrough(database, steps, held).catch(() => {
    held.room?.send({ type: 'stop' });
    held.room?.close();
    return failed(held.failure);
  });
}

/** The room of a move under way, and what the user is told when something fails in it. */
interface ReceiveHeld {
  room?: Room;
  failure: ReceiveMoveFailure;
}

async function receiveThrough(
  database: Database,
  steps: ReceiveMoveSteps,
  held: ReceiveHeld,
): Promise<ReceiveMoveResult> {
  // A lapsed identity is renewed first, which makes its ledgers copies (SHARING-362.3).
  if (
    !(await renewBeforeCopyConfirmation(database).then(
      () => true,
      () => false,
    ))
  )
    return failed('error');
  if ((await sharedLedgersIn(database)).length > 0) return failed('error');
  const url = apiUrl();
  if (!url) return failed('offline');

  const transferId = bytesToHex(getRandomValues(new Uint8Array(32)));
  const opened = await unlessCancelled(steps.cancelled, () =>
    sendApiRequest(database, {
      apiUrl: url,
      method: 'PUT',
      path: transferPath(transferId),
      giveUpAfterMs: GIVE_UP_AFTER_MS,
    }).catch(() => undefined),
  );
  if (opened === CANCELLED) return { outcome: 'cancelled' };
  if (opened?.outcome === 'no-answer') return failed('offline');
  const opening =
    opened?.outcome === 'answered' && opened.status === 200
      ? jsonIn(opened.body)
      : undefined;
  if (!isTransferExpiryResponse(opening)) return failed('error');
  const device = await ensureDevice(database).catch(() => 'lost' as const);
  if (device === 'lost') return failed('error');
  // A connection that opens after a Cancel is closed at once.
  const room = await unlessCancelled(
    steps.cancelled,
    () => connect(database, url, transferId, steps.cancelled),
    (late) => late?.close(),
  );
  if (room === CANCELLED) return { outcome: 'cancelled' };
  if (!room) return failed('offline');
  held.room = room;
  // From here a QR code is shown: a failure is about the data, not about showing it.
  held.failure = 'not-written';
  steps.showPairing(
    transferPairingCode({
      transferId,
      boxPublicKey: hexToBytes(device.boxKey),
    }),
  );

  /** Whether an old phone has sent anything: before that, nobody is there to tell. */
  let paired = false;
  /** Ends the move here: the old phone is told unless it is the one that ended it. */
  const end = (result: ReceiveMoveResult, tell = true): ReceiveMoveResult => {
    if (tell && paired) room.send({ type: 'stop' });
    room.close();
    return result;
  };
  /** What a message that is not the one awaited makes of the move. */
  const unexpected = (got: Incoming, late: ReceiveMoveFailure = 'lost') => {
    if ('end' in got) {
      if (got.end === 'cancelled') return end({ outcome: 'cancelled' });
      return end(
        failed(got.end === 'timeout' ? late : 'lost'),
        late !== 'lost',
      );
    }
    if ('message' in got && got.message?.type === 'stop')
      return end(failed('stopped'), false);
    return end(failed('unusable'));
  };

  // Until an old phone's box opens, the QR code's time runs (SHARING-374.1).
  const untilExpiry = () => msUntil(database, opening.expiresAtMs);
  const hello = await room.next(await untilExpiry());
  paired = !('end' in hello);
  if (!('message' in hello) || hello.message?.type !== 'hello')
    return unexpected(hello, 'expired');
  const senderKey = hexToBytes(hello.message.boxKey);
  let code: string | undefined;
  while (code === undefined)
    code = transferVerificationCode(getRandomValues(new Uint8Array(4)));
  steps.showCode(code);

  let bundleKey: Uint8Array | undefined;
  for (let wrong = 0; !bundleKey;) {
    const got = await room.next(await untilExpiry());
    if (!('message' in got) || got.message?.type !== 'key')
      return unexpected(got, 'expired');
    bundleKey = openTransferKey({
      recipientSecretKey: device.boxSecretKey,
      senderPublicKey: senderKey,
      transferId,
      code,
      box: hexToBytes(got.message.box),
    });
    if (bundleKey) break;
    wrong += 1;
    if (wrong === WRONG_CODE_LIMIT) return end(failed('too-many-codes'));
    room.send({ type: 'wrong-code' });
  }
  room.send({ type: 'ready' });
  steps.progress?.('waiting');

  // The old phone approves, which it may do twice, before it starts (SHARING-359.2).
  const start = await room.next((await untilExpiry()) + GIVE_UP_AFTER_MS);
  if (!('message' in start) || start.message?.type !== 'start')
    return unexpected(start);
  const { count } = start.message;
  const pieces: Uint8Array[] = [];
  for (let index = 0; index < count; index += 1) {
    steps.progress?.({ received: index, count });
    const got = await room.next(GIVE_UP_AFTER_MS);
    if (!('chunk' in got)) return unexpected(got);
    const piece = decrypt({
      key: bundleKey,
      ciphertext: got.chunk,
      associatedData: transferChunkAssociatedData({
        transferId,
        index,
        count,
      }),
    });
    if (!piece.ok) return end(failed('unusable'));
    pieces.push(piece.plaintext);
    room.send({ type: 'ack', index });
  }

  // Every chunk is here: the old phone is needed no more, and what it sends or whether
  // its connection lasts changes nothing (SHARING-348.2). From here the user cancels in
  // the confirmation (SHARING-382.2).
  steps.progress?.({ received: count, count });
  const bundle = decodeTransferBundle(concatBytes(...pieces));
  if (!bundle) return end(failed('unusable'));
  const files = loadFiles();
  // A phone with no room for the file fails here first (SHARING-387.1).
  let directory: string | undefined;
  const path = await (async () => {
    directory = await files.createTemporaryDirectory();
    await files.writeFileBytes(`${directory}/transfer.sqlite`, bundle.file);
    return `${directory}/transfer.sqlite`;
  })().catch(() => undefined);
  try {
    if (path === undefined) return end(failed('not-written'));
    let summary;
    try {
      summary = await files.readExportFile(database, path);
    } catch (error) {
      return end(
        failed(error instanceof files.NewerExportFile ? 'newer' : 'unusable'),
      );
    }
    // Every ledger the file is in needs the key of the epoch it records (SHARING-349.3).
    if (
      !summary.ledgers.every(({ groupId, epoch }) =>
        bundle.keys.some(
          (key) => key.groupId === groupId && key.epoch === epoch,
        ),
      )
    )
      return end(failed('unusable'));
    // A phone that joined a shared ledger since its QR code showed, by a request that was
    // approved meanwhile, is not replaced: the API would go on counting it in that group
    // (SHARING-394.1). It is asked again once Replace is pressed.
    const memberOf = async () =>
      (await sharedLedgersIn(database)).map(({ name }) => name);
    let groups = await memberOf();
    if (groups.length > 0) return end({ outcome: 'member', groups });
    const agreed = await steps.confirm({
      exportedAtMs: summary.exportedAt.getTime(),
      groups: summary.groups,
      expenses: summary.expenses,
    });
    if (!agreed) return end({ outcome: 'cancelled' });
    groups = await memberOf();
    if (groups.length > 0) return end({ outcome: 'member', groups });
    steps.progress?.('finishing');
    const stopped = await cancelRequests(database);
    if (stopped) return end(stopped);

    // The keys come first: replaced data never lacks them (SHARING-352.4).
    try {
      for (const { groupId, epoch, key } of bundle.keys)
        await storeGroupKey(groupId, epoch, key);
      let own: Awaited<ReturnType<typeof readStoredDevice>>;
      await files.replaceWithExportFile(
        database,
        path,
        // Asked once more where nothing can come between the answer and the replacement:
        // no join (SHARING-503.1), no request (SHARING-518.1), and none of what ends a
        // join and deletes its keys.
        (replace) =>
          steps.replaceLocalData(async (tx) => {
            own = await readStoredDevice(tx);
            if (
              own?.deviceId !== device.deviceId ||
              (await sharedLedgersIn(tx)).length > 0 ||
              (await requestToCancel(tx))
            )
              throw new Error('Not as it was when Replace was pressed');
            for (const { groupId, epoch } of bundle.keys)
              if (!(await readGroupKey(groupId, epoch)))
                throw new Error('A join has deleted a key of the move');
            await replace(tx);
          }),
        async (tx) => {
          await takeOver(tx, own!, device.boxKey, transferId);
          countTransfer(database, 'replaced');
        },
      );
    } catch {
      // Whatever stopped it, a ledger the phone has joined since keeps its keys, and a join
      // under way the ones it saved. The joins are read first: one that ends in between is
      // in the ledgers read next.
      const joining = await keysOfJoinsUnderWay(database);
      const joined = await sharedLedgersIn(database);
      for (const { groupId, epoch } of bundle.keys)
        if (
          !joined.some((ledger) => ledger.groupId === groupId) &&
          !joining
            .filter((join) => join.groupId === groupId)
            .some((join) => epoch <= join.epoch)
        )
          await deleteGroupKey(groupId, epoch).catch(() => undefined);
      return end(
        joined.length > 0
          ? { outcome: 'member', groups: joined.map(({ name }) => name) }
          : failed('not-written'),
      );
    }
  } finally {
    if (directory !== undefined)
      await files.removePath(directory).catch(() => undefined);
  }

  // The data is replaced whatever happens now: an error leaves the ledgers waiting.
  const finished = await finishTransfer(database, url).catch(
    () => 'failed' as const,
  );
  if (finished === 'finished' || finished === 'none') {
    // The old phone learns at once, while its connection lasts (SHARING-354.2).
    room.send({ type: 'done' });
    room.close();
    await syncMoved(database, url);
    return { outcome: 'moved' };
  }
  room.close();
  return { outcome: finished === 'refused' ? 'not-moved' : 'waiting' };
}
