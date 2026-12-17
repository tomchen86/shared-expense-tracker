import type { SqlExecutor } from '../storage';
import { UNSENT_EVENTS } from './records';

/** Spend the hold on the entire suffix before any prefix can leave (SYNC-481.1). */
export async function holdSuffix(
  tx: SqlExecutor,
  groupId: string,
  first: number,
) {
  await tx.run(
    `UPDATE sync_outbox SET held = 1 WHERE position IN
       (SELECT position FROM ${UNSENT_EVENTS} WHERE groupId = ? AND sendPosition >= ?)`,
    [groupId, first],
  );
}

/** Remember the attempt across interruption, returning just the IDs still eligible
 * for a clock correction on this request (SYNC-87.2). A requeued confirmation is
 * already fixed, as is a copy recovered by SYNC-96.2 or an earlier unanswered send. */
export async function beginUpload(tx: SqlExecutor, ids: readonly string[]) {
  const fresh = await tx.all<{ id: string }>(
    `UPDATE sync_outbox SET sent = 1
     WHERE id IN (SELECT value FROM json_each(?)) AND sent = 0
       AND id NOT IN (SELECT eventId FROM sync_uploaded_events)
     RETURNING id`,
    [JSON.stringify(ids)],
  );
  return fresh.map(({ id }) => id);
}

export async function refusedUpload(tx: SqlExecutor, fresh: readonly string[]) {
  await tx.run(
    'UPDATE sync_outbox SET sent = 0 WHERE id IN (SELECT value FROM json_each(?))',
    [JSON.stringify(fresh)],
  );
}
