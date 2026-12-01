import { bytesToHex, concatBytes, hexToBytes } from '@noble/hashes/utils.js';
import {
  TRANSFER_CHUNK_COUNT_LIMIT,
  TRANSFER_REFUSAL_STATUS,
  isTransferChunkResponse,
  isTransferChunkStoredResponse,
  isTransferRefusal,
  isTransferResponse,
  transferChunkPath,
  transferPath,
  type TransferGroup,
  type UploadTransferChunkRequest,
} from '@shared-expense/domain/api';
import {
  TRANSFER_CHUNK_PLAINTEXT_LIMIT,
  decodeTransferBundle,
  decrypt,
  encodeTransferBundle,
  encrypt,
  makeTransferCode,
  transferChunkAssociatedData,
  transferSecrets,
  type TransferGroupKey,
} from '@shared-expense/domain/crypto';
import { getRandomValues } from 'expo-crypto';
import type { Database, SqlExecutor } from '../storage';
import { syncGroup } from '../sync/loop';
import { sharedGroup, writeLocalChange } from '../sync/records';
import { applyRoster } from '../sync/roster';
import { GIVE_UP_AFTER_MS, jsonIn, readGroupKey } from '../sync/transport';
import { apiUrl } from './api-address';
import { sendApiRequest, type ApiResult } from './api-request';
import {
  ensureDevice,
  readStoredDevice,
  storedDeviceId,
} from './device-identity';
import { deleteGroupKey, storeGroupKey } from './group-key';
import { renewBeforeCopyConfirmation } from './join-requests';
import {
  deleteTransferSecret,
  finishTransfer,
  storeTransferSecret,
  type FinishOutcome,
} from './transfer-finish';

// Moving a phone with a transfer code (docs/specs/sharing/spec.md, SHARING-340.1 to
// 362.2; ADR-0048): the old phone packs its data and group keys and parks them on the
// API in encrypted chunks; the new phone fetches them, replaces its data and asks the API
// to finish the transfer.

/** What became of making a transfer code on the old phone (SHARING-341.1 to 344.1). */
export type CreateTransferCodeResult =
  /** Every chunk is stored: the code in its standard form, and when it expires. */
  | { outcome: 'created'; code: string; expiresAtMs: number }
  /** After the sync the phone is in no shared ledger. */
  | { outcome: 'not-in-a-group' }
  | { outcome: 'failed'; reason: 'offline' | 'unsent' | 'too-large' | 'error' };

/**
 * The phone's files and the export file's code. They bring Expo's native modules, so they
 * load when a transfer runs: what loads this capability without them, such as the sync
 * tests in Node, goes on as before.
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

/** The most bytes a bundle has: 256 chunks of 262,103 bytes (SHARING-344.1). */
const BUNDLE_LIMIT =
  TRANSFER_CHUNK_COUNT_LIMIT * TRANSFER_CHUNK_PLAINTEXT_LIMIT;

/** The shared ledgers the phone is in, oldest first. */
export const sharedLedgersIn = (database: SqlExecutor) =>
  database.all<{ groupId: string; name: string }>(
    `SELECT s.groupId, g.name FROM sync_groups s JOIN groups g ON g.id = s.groupId
     WHERE s.readOnly IS NULL ORDER BY g.position`,
  );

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

type Made =
  CreateTransferCodeResult | { bundle: Uint8Array; groups: TransferGroup[] };

/** The export file of this moment and the ledgers' keys, as a bundle (SHARING-342.1). */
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
    // Unsent, and confirmed but not yet in a stored page: neither may move (SHARING-341.1).
    [{ unsent }] = await file.all<{ unsent: number }>(
      `SELECT count(*) AS unsent FROM sync_outbox o JOIN sync_groups s
       ON s.groupId = o.groupId WHERE s.readOnly IS NULL`,
    );
  } finally {
    await file.close();
  }
  if (groups.length === 0) return { outcome: 'not-in-a-group' };
  if (unsent > 0) return { outcome: 'failed', reason: 'unsent' };
  const keys: TransferGroupKey[] = [];
  for (const { groupId, epoch } of groups) {
    const held = await keysOf(groupId, epoch);
    if (!held) return { outcome: 'failed', reason: 'error' };
    keys.push(...held);
  }
  // ponytail: the whole file and bundle are in memory, 128 MB at the limit; read the
  // file in pieces if phones run short.
  const bundle = encodeTransferBundle({
    file: await files.readFileBytes(path),
    keys,
  });
  if (bundle.length > BUNDLE_LIMIT)
    return { outcome: 'failed', reason: 'too-large' };
  return { bundle, groups };
}

/** Uploads the bundle's chunks in order under a new code, each after the one before is stored. */
async function uploadBundle(
  database: Database,
  url: string,
  bundle: Uint8Array,
  groups: TransferGroup[],
): Promise<CreateTransferCodeResult> {
  const code = makeTransferCode(getRandomValues(new Uint8Array(28)));
  const { bundleKey, transferId } = transferSecrets(code);
  const deviceId = await storedDeviceId(database);
  const count = Math.max(
    1,
    Math.ceil(bundle.length / TRANSFER_CHUNK_PLAINTEXT_LIMIT),
  );
  let expiresAtMs = 0;
  for (let index = 0; index < count; index += 1) {
    const content = encrypt({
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
    });
    const body: UploadTransferChunkRequest = {
      count,
      groups,
      content: bytesToHex(content),
    };
    const answer = await sendApiRequest(database, {
      apiUrl: url,
      method: 'PUT',
      path: transferChunkPath(transferId, index),
      body: JSON.stringify(body),
      deviceId,
      giveUpAfterMs: GIVE_UP_AFTER_MS,
    });
    if (answer.outcome === 'no-answer')
      return { outcome: 'failed', reason: 'offline' };
    const said = answer.outcome === 'answered' && jsonIn(answer.body);
    if (
      answer.outcome !== 'answered' ||
      answer.status !== 200 ||
      !isTransferChunkStoredResponse(said) ||
      said.index !== index
    )
      return { outcome: 'failed', reason: 'error' };
    expiresAtMs = said.expiresAtMs;
  }
  return { outcome: 'created', code, expiresAtMs };
}

/**
 * Syncs every shared ledger the phone is in, packs the export file and the group keys,
 * and uploads the bundle under a new transfer code.
 */
export async function createTransferCode(
  database: Database,
): Promise<CreateTransferCodeResult> {
  const url = apiUrl();
  if (!url) return { outcome: 'failed', reason: 'offline' };
  // One after another, each with the key fetches and rotations its sync asks for: chunk
  // 0 names each ledger's epoch as the API has it (SHARING-341.1).
  for (const { groupId } of await sharedLedgersIn(database)) {
    const end = await syncGroup(database, { apiUrl: url, groupId });
    if (end.noAnswer) return { outcome: 'failed', reason: 'offline' };
  }
  const files = loadFiles();
  const directory = await files.createTemporaryDirectory();
  try {
    const made = await makeBundle(database, directory, files);
    if ('outcome' in made) return made;
    return await uploadBundle(database, url, made.bundle, made.groups);
  } catch {
    return { outcome: 'failed', reason: 'error' };
  } finally {
    await files.removePath(directory).catch(() => undefined);
  }
}

/** What the bundle's export file holds, for the confirmation (SHARING-351.1). */
export interface TransferSummary {
  exportedAtMs: number;
  groups: number;
  expenses: number;
}

type Failure = Extract<MoveResult, { outcome: 'failed' }>['reason'];

/** What became of moving another phone's data here (SHARING-348.1 to 356.1). */
export type MoveResult =
  /** The data was replaced and the API finished the transfer. */
  | { outcome: 'moved' }
  /** The data was replaced, and the request that finishes the transfer has no result yet. */
  | { outcome: 'waiting' }
  /** The data was replaced, and the API refused to finish: the ledgers are read-only copies. */
  | { outcome: 'not-moved' }
  /** `confirm` said no: nothing was written. */
  | { outcome: 'cancelled' }
  /** Nothing was written. */
  | {
      outcome: 'failed';
      reason:
        | 'offline'
        | 'no-transfer'
        | 'expired'
        | 'used'
        | 'stale'
        | 'too-many-guesses'
        | 'unusable'
        | 'newer'
        | 'in-a-group'
        | 'not-written';
    };

const REFUSED: Record<string, Failure> = {
  'no-transfer': 'no-transfer',
  'transfer-expired': 'expired',
  'transfer-used': 'used',
  'transfer-stale': 'stale',
  'too-many-guesses': 'too-many-guesses',
};

/** The body of a transfer request's answer, or why it cannot be used (SHARING-349.1). */
function answered<T>(
  answer: ApiResult,
  is: (value: unknown) => value is T,
): T | Failure {
  if (answer.outcome === 'no-answer') return 'offline';
  if (answer.outcome !== 'answered') return 'unusable';
  const said = jsonIn(answer.body);
  if (answer.status === 200 && is(said)) return said;
  if (
    isTransferRefusal(said) &&
    TRANSFER_REFUSAL_STATUS[said.error] === answer.status
  )
    return REFUSED[said.error];
  return 'unusable';
}

/** Asks for the transfer and downloads its chunks, one after another (SHARING-348.1). */
async function downloadBundle(
  database: Database,
  url: string,
  code: string,
): Promise<Uint8Array | Failure> {
  const { bundleKey, transferId } = transferSecrets(code);
  const ask = (path: string) =>
    sendApiRequest(database, {
      apiUrl: url,
      method: 'GET',
      path,
      giveUpAfterMs: GIVE_UP_AFTER_MS,
    });
  const transfer = answered(
    await ask(transferPath(transferId)),
    isTransferResponse,
  );
  if (typeof transfer === 'string') return transfer;
  const pieces: Uint8Array[] = [];
  for (let index = 0; index < transfer.count; index += 1) {
    const chunk = answered(
      await ask(transferChunkPath(transferId, index)),
      isTransferChunkResponse,
    );
    if (typeof chunk === 'string') return chunk;
    const opened = decrypt({
      key: bundleKey,
      ciphertext: hexToBytes(chunk.content),
      associatedData: transferChunkAssociatedData({
        transferId,
        index,
        count: transfer.count,
      }),
    });
    if (!opened.ok) return 'unusable';
    pieces.push(opened.plaintext);
  }
  return concatBytes(...pieces);
}

/**
 * In the transaction that replaces the local data (SHARING-352.1, SHARING-353.1): keeps
 * this phone's device identity, drops the old phone's join requests, and makes each
 * shared ledger this device's, waiting to finish the transfer with the roster event that
 * says this phone stands for you.
 */
async function takeOver(
  tx: SqlExecutor,
  own: { deviceId: string; registered: number; clockOffsetMs: number },
  boxKey: string,
) {
  await tx.run('DELETE FROM device_identity');
  await tx.run(
    `INSERT INTO device_identity (singleton, deviceId, registered, clockOffsetMs)
     VALUES (1, ?, ?, ?)`,
    [own.deviceId, own.registered, own.clockOffsetMs],
  );
  await tx.run('DELETE FROM join_requests');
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
      `UPDATE sync_groups SET transferEvent = (
         SELECT id FROM sync_outbox WHERE groupId = ? ORDER BY position DESC LIMIT 1)
       WHERE groupId = ?`,
      [groupId, groupId],
    );
    await applyRoster(tx, groupId);
  }
}

/** Starts a sync of each ledger once the transfer is finished (SHARING-354.1). */
async function syncMoved(database: Database, url: string) {
  for (const { groupId } of await sharedLedgersIn(database))
    void syncGroup(database, { apiUrl: url, groupId }).catch(() => undefined);
}

/** Sends the request that finishes the transfer, and syncs once it is finished (SHARING-354.1, SHARING-357.1). */
export async function finishWaitingTransfer(
  database: Database,
): Promise<FinishOutcome> {
  const url = apiUrl();
  if (!url) return 'no-answer';
  const finished = await finishTransfer(database, url);
  if (finished === 'finished') await syncMoved(database, url);
  return finished;
}

/** The finish request, and what its answer makes of the move (SHARING-354.1 to 356.1). */
async function finishMove(database: Database): Promise<MoveResult> {
  // The data is replaced whatever happens now: an error leaves the ledgers waiting.
  const finished = await finishWaitingTransfer(database).catch(
    () => 'failed' as const,
  );
  if (finished === 'finished' || finished === 'none')
    return { outcome: 'moved' };
  return { outcome: finished === 'refused' ? 'not-moved' : 'waiting' };
}

/**
 * Asks for the transfer of `code`, downloads and checks its bundle, and once `confirm`
 * agrees replaces the local data through `replaceLocalData`, as an import does, and asks
 * the API to finish the transfer.
 */
export async function moveWithTransferCode(
  database: Database,
  code: string,
  replaceLocalData: (
    replace: (transaction: SqlExecutor) => Promise<void>,
  ) => Promise<void>,
  confirm: (summary: TransferSummary) => Promise<boolean>,
): Promise<MoveResult> {
  const fail = (reason: Failure): MoveResult => ({ outcome: 'failed', reason });
  // A lapsed identity is renewed first, which makes its ledgers copies (SHARING-362.2).
  if (
    !(await renewBeforeCopyConfirmation(database).then(
      () => true,
      () => false,
    ))
  )
    return fail('not-written');
  if ((await sharedLedgersIn(database)).length > 0) return fail('in-a-group');
  const url = apiUrl();
  if (!url) return fail('offline');

  const bytes = await downloadBundle(database, url, code);
  if (typeof bytes === 'string') return fail(bytes);
  const bundle = decodeTransferBundle(bytes);
  if (!bundle) return fail('unusable');

  const files = loadFiles();
  const directory = await files.createTemporaryDirectory();
  try {
    const path = `${directory}/transfer.sqlite`;
    await files.writeFileBytes(path, bundle.file);
    let summary;
    try {
      summary = await files.readExportFile(database, path);
    } catch (error) {
      return fail(
        error instanceof files.NewerExportFile ? 'newer' : 'unusable',
      );
    }
    // Every ledger the file is in needs the key of the epoch it records (SHARING-349.1).
    if (
      !summary.ledgers.every(({ groupId, epoch }) =>
        bundle.keys.some(
          (key) => key.groupId === groupId && key.epoch === epoch,
        ),
      )
    )
      return fail('unusable');
    const agreed = await confirm({
      exportedAtMs: summary.exportedAt.getTime(),
      groups: summary.groups,
      expenses: summary.expenses,
    });
    if (!agreed) return { outcome: 'cancelled' };

    const own = await readStoredDevice(database);
    const device = await ensureDevice(database).catch(() => 'lost' as const);
    if (!own || device === 'lost') return fail('not-written');
    const { token, transferId } = transferSecrets(code);
    // The keys and the token come first: replaced data never lacks them (SHARING-352.1).
    try {
      for (const { groupId, epoch, key } of bundle.keys)
        await storeGroupKey(groupId, epoch, key);
      await storeTransferSecret(transferId, token);
      await files.replaceWithExportFile(
        database,
        path,
        replaceLocalData,
        (tx) => takeOver(tx, own, device.boxKey),
      );
    } catch {
      for (const { groupId, epoch } of bundle.keys)
        await deleteGroupKey(groupId, epoch).catch(() => undefined);
      await deleteTransferSecret().catch(() => undefined);
      return fail('not-written');
    }
  } finally {
    await files.removePath(directory).catch(() => undefined);
  }
  return finishMove(database);
}
