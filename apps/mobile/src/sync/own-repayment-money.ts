import {
  compareSyncStamps,
  overridesSyncRepaymentMoney,
  sameSyncUnitValue,
  type SyncEvent,
  type SyncRepaymentMoney,
  type SyncStamp,
} from '@shared-expense/domain';
import type { SqlExecutor } from '../storage';

// This phone's own change of a repayment's money and the mark that an event or a snapshot
// has overridden it (SYNC-424.1), as own-money.ts keeps them for an expense. The
// repayment's own row keeps both, so they go with it when it is deleted for good.
// Everything here runs inside the caller's transaction.

async function readOwnRepaymentMoney(
  tx: SqlExecutor,
  repaymentId: string,
  where = '',
): Promise<{ stamp: SyncStamp; money: SyncRepaymentMoney } | undefined> {
  const [own] = await tx.all<{ stamp: string; money: string }>(
    `SELECT ownMoneyStamp AS stamp, ownMoney AS money FROM repayments
     WHERE id = ? AND ownMoney IS NOT NULL ${where}`,
    [repaymentId],
  );
  return (
    own && {
      stamp: JSON.parse(own.stamp) as SyncStamp,
      money: JSON.parse(own.money) as SyncRepaymentMoney,
    }
  );
}

/**
 * Keeps the money of an event this phone wrote, stamped `stamp`, as its own money change
 * of the repayment, in place of the one it kept, and takes the repayment's mark off
 * (SYNC-424.1).
 */
export async function keepOwnRepaymentMoney(
  tx: SqlExecutor,
  repaymentId: string,
  stamp: SyncStamp,
  money: SyncRepaymentMoney,
) {
  await tx.run(
    'UPDATE repayments SET ownMoneyStamp = ?, ownMoney = ?, overridden = 0 WHERE id = ?',
    [JSON.stringify(stamp), JSON.stringify(money), repaymentId],
  );
}

async function markOwnRepaymentMoney(
  tx: SqlExecutor,
  repaymentId: string,
  overridden: (own: { stamp: SyncStamp; money: SyncRepaymentMoney }) => boolean,
): Promise<boolean> {
  const own = await readOwnRepaymentMoney(
    tx,
    repaymentId,
    'AND overridden = 0',
  );
  if (!own || !overridden(own)) return false;
  await tx.run('UPDATE repayments SET overridden = 1 WHERE id = ?', [
    repaymentId,
  ]);
  return true;
}

/** Whether an applied repayment event newly marked this phone's money as overridden (SYNC-424.1). */
export function markRepaymentIfOverridden(tx: SqlExecutor, event: SyncEvent) {
  return markOwnRepaymentMoney(tx, event.id, (own) =>
    overridesSyncRepaymentMoney(event, { id: event.id, ...own }),
  );
}

/** As markSnapshotMoney, for the money a snapshot holds of a repayment (SYNC-424.1). */
export function markSnapshotRepaymentMoney(
  tx: SqlExecutor,
  repaymentId: string,
  incoming: { stamp: SyncStamp; value: SyncRepaymentMoney },
) {
  return markOwnRepaymentMoney(
    tx,
    repaymentId,
    (own) =>
      compareSyncStamps(incoming.stamp, own.stamp) > 0 &&
      !sameSyncUnitValue('money', incoming.value, own.money),
  );
}

/** As renameOwnMoney, for the own money change of a repayment (SYNC-424.1). */
export async function renameOwnRepaymentMoney(
  tx: SqlExecutor,
  repaymentId: string,
  renamed: (stamp: SyncStamp) => SyncStamp,
) {
  const own = await readOwnRepaymentMoney(tx, repaymentId);
  if (!own) return;
  const stamp = JSON.stringify(renamed(own.stamp));
  await tx.run(
    'UPDATE repayments SET ownMoneyStamp = ? WHERE id = ? AND ownMoneyStamp <> ?',
    [stamp, repaymentId, stamp],
  );
}

/** The repayment's own money change came from the refused event stamped `stamp`: it goes, and the mark with it (SYNC-426.1). */
export async function forgetRefusedRepaymentMoney(
  tx: SqlExecutor,
  id: string,
  stamp: SyncStamp,
) {
  const own = await readOwnRepaymentMoney(tx, id);
  if (own && !compareSyncStamps(own.stamp, stamp))
    await forgetOwnRepaymentMoney(tx, id);
}

/** Forgets the repayment's own money change, and the mark with it. */
export async function forgetOwnRepaymentMoney(
  tx: SqlExecutor,
  id: string,
  where = '',
) {
  await tx.run(
    `UPDATE repayments SET ownMoneyStamp = NULL, ownMoney = NULL, overridden = 0
     WHERE id = ? AND ownMoney IS NOT NULL ${where}`,
    [id],
  );
}

/** The user's own money of a repayment marked as overridden: what Use Mine sets it back to (SYNC-425.1). */
export const readOverriddenRepaymentMoney = async (
  tx: SqlExecutor,
  repaymentId: string,
) =>
  (await readOwnRepaymentMoney(tx, repaymentId, 'AND overridden = 1'))?.money;

/**
 * Forgets this phone's own money change of a repayment marked as overridden, and the mark
 * with it: what Keep Current does, and all it does (SYNC-425.1).
 */
export const forgetOverriddenRepaymentMoney = (
  tx: SqlExecutor,
  repaymentId: string,
) => forgetOwnRepaymentMoney(tx, repaymentId, 'AND overridden = 1');
