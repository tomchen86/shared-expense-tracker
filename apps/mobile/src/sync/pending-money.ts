import {
  checkSyncEvent,
  compareSyncStamps,
  sameSyncUnitValue,
  type SyncMoney,
  type SyncRepaymentMoney,
  type SyncStamp,
} from '@shared-expense/domain';
import type { SqlExecutor } from '../storage';
import { UNSENT_EVENTS } from './records';
import { storedJson } from './stored-json';

type Money = SyncMoney | SyncRepaymentMoney;

interface Pending {
  position: number;
  device: string;
  value: Money;
}

/** Only the latest waiting money write can still be the user's own change. */
async function readPending(tx: SqlExecutor, groupId: string) {
  const pending = new Map<string, Pending>();
  const rows = await tx.all<{ position: number; content: string }>(
    `SELECT position, content FROM ${UNSENT_EVENTS} WHERE groupId = ? ORDER BY position`,
    [groupId],
  );
  for (const { position, content } of rows) {
    const verdict = checkSyncEvent(storedJson(content), null);
    if (verdict.status !== 'valid') continue;
    const { event } = verdict;
    if (
      (event.type === 'expense' || event.type === 'repayment') &&
      'units' in event &&
      event.units.money
    )
      pending.set(event.type + '/' + event.id, {
        position,
        device: event.stamp.device,
        value: event.units.money.value,
      });
  }
  return pending;
}

/** Only a tie on both numbers uses the device order. The waiting event keeps
 * its device on a clock correction, recovery and reordering (SYNC-85.3, SYNC-96.2, SYNC-479.1). */
function bound(stamp: SyncStamp, device: string) {
  return [
    stamp.ms,
    stamp.counter,
    compareSyncStamps(stamp, { ...stamp, device }),
  ];
}

/**
 * Keep comparisons with other amounts, even losing ones (SYNC-484.1).
 * A refusal earlier in this page may already have removed the waiting write.
 */
export function pendingMoney(tx: SqlExecutor, groupId: string) {
  let pending: Map<string, Pending> | undefined;
  return async (
    type: 'expense' | 'repayment',
    id: string,
    stamp: SyncStamp,
    { value, base }: { value: Money; base?: SyncStamp },
  ) => {
    pending ??= await readPending(tx, groupId);
    const own = pending.get(type + '/' + id);
    if (!own || sameSyncUnitValue('money', own.value, value)) return;
    await tx.run(
      `INSERT INTO sync_money_comparisons
         (position, incomingMs, incomingCounter, incomingDeviceOrder, baseMs, baseCounter, baseDeviceOrder)
       SELECT position, ?, ?, ?, ?, ?, ? FROM sync_outbox WHERE position = ?
       ON CONFLICT DO NOTHING`,
      [
        ...bound(stamp, own.device),
        ...(base ? bound(base, own.device) : [-1, 0, 0]),
        own.position,
      ],
    );
  };
}

/** An overwrite still holds when the final stamp lies strictly between the
 * base and the incoming stamp (SYNC-14.2, SYNC-384.1). MAX over no comparisons
 * yields null, leaving an unrelated mark alone. */
export async function rejudgeMoney(
  tx: SqlExecutor,
  position: number,
  stamp: SyncStamp,
) {
  const [result] = await tx.all<{ overridden: number | null }>(
    `SELECT MAX((incomingMs, incomingCounter, incomingDeviceOrder) > (?1, ?2, 0)
            AND (baseMs, baseCounter, baseDeviceOrder) < (?1, ?2, 0)) AS overridden
     FROM sync_money_comparisons WHERE position = ?3`,
    [stamp.ms, stamp.counter, position],
  );
  return result.overridden;
}
