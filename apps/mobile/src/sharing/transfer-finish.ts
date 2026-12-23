import { message as currentMessage } from '../ui/i18n/current';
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
import { Alert } from 'react-native';
import type { Database } from '../storage';
import { notifyApplied } from '../sync/apply';
import { deleteGroupKeys, makeReadOnlyCopy } from '../sync/read-only-copy';
import { storeConfirmation } from '../sync/records';
import { recheckUnsentStamps } from '../sync/stamps';
import {
  GIVE_UP_AFTER_MS,
  encryptEvents,
  jsonIn,
  readGroupKey,
} from '../sync/transport';
import { sendApiRequest } from './api-request';
import { readDeviceIdentity } from './device-identity';
import { tellDoorbell } from './doorbell-signal';
import { offerNotifications } from './push-token';

// The request that finishes a transfer on the new phone (SHARING-354.2 to 356.2): sent
// once the local data is replaced, again whenever a ledger that waits for it syncs, and
// on Try Again. The transfer's ID waits in the local data, with the ledgers, until the
// API has answered for good.

/**
 * How a finish request ended: the API finished the transfer, refused it for good, or it
 * got no answer or none the phone can use, and the ledgers still wait. `lapsed` when the
 * phone can no longer sign it, and `none` when no ledger waits.
 */
export type FinishOutcome =
  'finished' | 'refused' | 'lapsed' | 'no-answer' | 'failed' | 'none';

interface WaitingLedger {
  transferId: string;
  groupId: string;
  epoch: number;
  id: string;
  content: string;
}

/** Whether the answer is a refusal that ends the transfer for this phone (SHARING-356.2). */
function refusedForGood(status: number, said: unknown) {
  if (isTransferRefusal(said))
    return TRANSFER_REFUSAL_STATUS[said.error] === status;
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
 * Shows that the shared groups were not moved, once for each refusal (SHARING-356.2).
 * While a move holds it, it waits until the move has gone back to the loaded app.
 */
export function showTransferRefusal(database: Database) {
  if (held.has(database) || !refusals.delete(database)) return;
  Alert.alert(
    currentMessage('move.groupsFailed'),
    currentMessage('move.groupsFailedBody'),
    [{ text: currentMessage('common.ok') }],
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

/** Makes every ledger that waits a read-only copy for `reason`, and forgets its keys. */
async function stopWaiting(
  database: Database,
  ledgers: WaitingLedger[],
  reason: 'not-a-member' | 'lapsed',
) {
  await database.transaction(async (tx) => {
    for (const { groupId } of ledgers)
      await makeReadOnlyCopy(tx, groupId, reason);
  });
  for (const { groupId, epoch } of ledgers) {
    await deleteGroupKeys(groupId, epoch);
    notifyApplied(database, groupId);
  }
}

async function finishOnce(
  database: Database,
  apiUrl: string,
): Promise<FinishOutcome> {
  const ledgers = await database.all<WaitingLedger>(
    `SELECT s.transferId, s.groupId, s.epoch, o.id, o.content FROM sync_groups s
     JOIN sync_outbox o ON o.id = s.transferEvent
     WHERE s.readOnly IS NULL ORDER BY s.groupId`,
  );
  if (ledgers.length === 0) return 'none';
  const identity = await readDeviceIdentity(database).catch(() => undefined);
  // A phone that cannot sign never finishes: its ledgers are copies of a phone whose
  // authorization has lapsed, and nothing is sent (SHARING-355.2).
  if (identity?.status === 'lost') {
    await stopWaiting(database, ledgers, 'lapsed');
    return 'lapsed';
  }
  if (identity?.status !== 'ready') return 'failed';
  const { deviceId } = identity;
  const keys = new Map<string, Uint8Array>();
  for (const { groupId, epoch } of ledgers) {
    const key = await readGroupKey(groupId, epoch);
    if (!key) return 'failed';
    keys.set(groupId, key);
  }
  /** The body, with the events as they are once their stamps are checked now (SHARING-504.1). */
  const body = async () => {
    const moved = await database.transaction(async (tx) => {
      const changed = await recheckUnsentStamps(tx);
      for (const ledger of ledgers) {
        const [event] = await tx.all<{ content: string }>(
          'SELECT content FROM sync_outbox WHERE id = ?',
          [ledger.id],
        );
        ledger.content = event.content;
      }
      return changed;
    });
    for (const groupId of moved) notifyApplied(database, groupId);
    const request: FinishTransferRequest = {
      groups: ledgers.map(({ groupId, epoch, id, content }) => ({
        groupId,
        events: encryptEvents(groupId, deviceId, epoch, keys.get(groupId)!, [
          { id, content },
        ]),
      })),
    };
    return JSON.stringify(request);
  };
  const answer = await sendApiRequest(database, {
    apiUrl,
    method: 'POST',
    path: transferFinishPath(ledgers[0].transferId),
    body: await body(),
    bodyAfterClockCorrection: body,
    deviceId,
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
          'UPDATE sync_groups SET transferEvent = NULL, transferId = NULL WHERE groupId = ?',
          [ledger.groupId],
        );
      }
    });
    for (const { groupId } of ledgers) notifyApplied(database, groupId);
    // The API counts this phone among their member devices now (SYNC-370.2).
    tellDoorbell(database);
    offerNotifications(database);
    return 'finished';
  }

  if (!refusedForGood(answer.status, said)) return 'failed';
  // The old phone keeps its access: these are copies here, and the move is made again.
  await stopWaiting(database, ledgers, 'not-a-member');
  refusals.add(database);
  return 'refused';
}

const finishing = new WeakMap<Database, Promise<FinishOutcome>>();

/**
 * Sends the request that finishes the transfer every waiting ledger waits for, and does
 * what its answer says. Ledgers that ask together share one request (SHARING-355.2).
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
