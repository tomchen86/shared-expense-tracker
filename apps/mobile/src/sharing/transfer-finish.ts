import { bytesToHex } from '@noble/hashes/utils.js';
import {
  FINISH_TRANSFER_SHARED_REFUSAL_STATUS,
  REFUSAL_STATUS,
  TRANSFER_REFUSAL_STATUS,
  isFinishTransferResponse,
  isRefusal,
  isTransferRefusal,
  transferFinishPath,
  type FinishTransferRequest,
} from '@shared-expense/domain/api';
import * as SecureStore from 'expo-secure-store';
import { Alert } from 'react-native';
import type { Database } from '../storage';
import { notifyApplied } from '../sync/apply';
import { deleteGroupKeys, makeReadOnlyCopy } from '../sync/read-only-copy';
import { storeConfirmation } from '../sync/records';
import {
  GIVE_UP_AFTER_MS,
  encryptEvents,
  jsonIn,
  readGroupKey,
} from '../sync/transport';
import { sendApiRequest } from './api-request';
import { SEED_OPTIONS, readDeviceIdentity } from './device-identity';

// The request that finishes a transfer on the new phone (SHARING-354.1 to 356.1): sent
// once the local data is replaced, again whenever a ledger that waits for it syncs, and
// on Try Again. The transfer ID and the token wait in the secure store until the API has
// answered for good.

const SECRET_ENTRY = 'transfer-finish';

/** Stores the transfer ID and the token the finish request needs. */
export function storeTransferSecret(transferId: string, token: Uint8Array) {
  return SecureStore.setItemAsync(
    SECRET_ENTRY,
    `${transferId}:${bytesToHex(token)}`,
    SEED_OPTIONS,
  );
}

export function deleteTransferSecret() {
  return SecureStore.deleteItemAsync(SECRET_ENTRY, SEED_OPTIONS);
}

async function readTransferSecret() {
  const held = await SecureStore.getItemAsync(SECRET_ENTRY, SEED_OPTIONS);
  const match = held && /^([0-9a-f]{64}):([0-9a-f]{64})$/.exec(held);
  return match ? { transferId: match[1], token: match[2] } : undefined;
}

/**
 * How a finish request ended: the API finished the transfer, refused it for good, or it
 * got no answer or none the phone can use, and the ledgers still wait. `none` when no
 * ledger waits.
 */
export type FinishOutcome =
  'finished' | 'refused' | 'no-answer' | 'failed' | 'none';

interface WaitingLedger {
  groupId: string;
  epoch: number;
  id: string;
  content: string;
}

/** Whether the answer is a refusal that ends the transfer for this phone (SHARING-356.1). */
function refusedForGood(status: number, said: unknown) {
  if (isTransferRefusal(said))
    return (
      said.error !== 'too-many-guesses' &&
      TRANSFER_REFUSAL_STATUS[said.error] === status
    );
  if (isRefusal(said))
    return said.error === 'request' && REFUSAL_STATUS.request === status;
  const shared = said as { error?: unknown } | null;
  return (
    typeof shared?.error === 'string' &&
    Object.keys(shared).length === 1 &&
    Object.entries(FINISH_TRANSFER_SHARED_REFUSAL_STATUS).some(
      ([error, code]) => error === shared.error && code === status,
    )
  );
}

const refusals = new WeakSet<Database>();
const held = new WeakSet<Database>();

/**
 * Shows that the shared groups were not moved, once for each refusal (SHARING-356.1).
 * While a move holds it, it waits until the move has gone back to the loaded app.
 */
export function showTransferRefusal(database: Database) {
  if (held.has(database) || !refusals.delete(database)) return;
  Alert.alert(
    "Shared Groups Weren't Moved",
    "Your data is on this phone, but your shared groups couldn't be moved here. They are read-only copies on this phone, and your old phone still has access. To move them, create a new code on your old phone.",
  );
}

/** Holds back a refusal's alert while `work` runs, and shows it afterwards. */
export async function holdingTransferRefusal<T>(
  database: Database,
  work: () => Promise<T>,
): Promise<T> {
  held.add(database);
  try {
    return await work();
  } finally {
    held.delete(database);
    showTransferRefusal(database);
  }
}

async function finishOnce(
  database: Database,
  apiUrl: string,
): Promise<FinishOutcome> {
  const ledgers = await database.all<WaitingLedger>(
    `SELECT s.groupId, s.epoch, o.id, o.content FROM sync_groups s
     JOIN sync_outbox o ON o.id = s.transferEvent
     WHERE s.readOnly IS NULL ORDER BY s.groupId`,
  );
  if (ledgers.length === 0) return 'none';
  const secret = await readTransferSecret().catch(() => undefined);
  const identity = await readDeviceIdentity(database).catch(() => undefined);
  if (!secret || identity?.status !== 'ready') return 'failed';
  const groups: FinishTransferRequest['groups'] = [];
  for (const { groupId, epoch, id, content } of ledgers) {
    const key = await readGroupKey(groupId, epoch);
    if (!key) return 'failed';
    groups.push({
      groupId,
      events: encryptEvents(groupId, identity.deviceId, epoch, key, [
        { id, content },
      ]),
    });
  }
  const body: FinishTransferRequest = { token: secret.token, groups };
  const answer = await sendApiRequest(database, {
    apiUrl,
    method: 'POST',
    path: transferFinishPath(secret.transferId),
    body: JSON.stringify(body),
    deviceId: identity.deviceId,
    giveUpAfterMs: GIVE_UP_AFTER_MS,
  });
  if (answer.outcome === 'no-answer') return 'no-answer';
  if (answer.outcome !== 'answered') return 'failed';
  const said = jsonIn(answer.body);

  if (
    answer.status === 200 &&
    isFinishTransferResponse(said) &&
    said.groups.length === ledgers.length &&
    said.groups.every(
      (group, index) =>
        group.groupId === ledgers[index].groupId &&
        group.events.length === 1 &&
        group.events[0].id === ledgers[index].id,
    )
  ) {
    await database.transaction(async (tx) => {
      for (const [index, ledger] of ledgers.entries()) {
        await storeConfirmation(tx, ledger.groupId, [
          { ...ledger, sequence: said.groups[index].events[0].sequence },
        ]);
        await tx.run(
          'UPDATE sync_groups SET transferEvent = NULL WHERE groupId = ?',
          [ledger.groupId],
        );
      }
    });
    await deleteTransferSecret().catch(() => undefined);
    for (const { groupId } of ledgers) notifyApplied(database, groupId);
    return 'finished';
  }

  if (!refusedForGood(answer.status, said)) return 'failed';
  // The old phone keeps its access: these are copies here, and the move is made again.
  await database.transaction(async (tx) => {
    for (const { groupId } of ledgers)
      await makeReadOnlyCopy(tx, groupId, 'not-a-member');
  });
  for (const { groupId, epoch } of ledgers) {
    await deleteGroupKeys(groupId, epoch);
    notifyApplied(database, groupId);
  }
  await deleteTransferSecret().catch(() => undefined);
  refusals.add(database);
  return 'refused';
}

const finishing = new WeakMap<Database, Promise<FinishOutcome>>();

/**
 * Sends the request that finishes the transfer every waiting ledger waits for, and does
 * what its answer says. Ledgers that ask together share one request (SHARING-355.1).
 */
export function finishTransfer(
  database: Database,
  apiUrl: string,
): Promise<FinishOutcome> {
  const running = finishing.get(database);
  if (running) return running;
  const started = finishOnce(database, apiUrl).finally(() =>
    finishing.delete(database),
  );
  finishing.set(database, started);
  return started;
}
