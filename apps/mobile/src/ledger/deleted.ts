import type { Database, SqlExecutor } from '../storage';

/**
 * Keeps the expenses that Deleted Expenses showed as seen by this phone, those still in the
 * trash (GROUPS-175.1). Leaving the trash forgets it again (forgetSeenDeletion).
 */
export async function markDeletionsSeen(
  database: Database,
  ids: readonly string[],
) {
  if (ids.length === 0) return;
  await database.transaction((tx) =>
    tx.run(
      `INSERT OR IGNORE INTO seen_deletions (expenseId)
       SELECT id FROM expenses
       WHERE id IN (SELECT value FROM json_each(?)) AND trashOrder IS NOT NULL`,
      [JSON.stringify(ids)],
    ),
  );
}

/** An expense that leaves the trash is not seen when it is moved there again (GROUPS-175.1). */
export async function forgetSeenDeletion(tx: SqlExecutor, id: string) {
  await tx.run('DELETE FROM seen_deletions WHERE expenseId = ?', [id]);
}

/** What a phone joins a shared ledger with counts as seen (GROUPS-175.1, SYNC-124.2). */
export async function markGroupDeletionsSeen(tx: SqlExecutor, groupId: string) {
  await tx.run(
    `INSERT OR IGNORE INTO seen_deletions (expenseId)
     SELECT id FROM expenses WHERE spaceId = ? AND trashOrder IS NOT NULL`,
    [groupId],
  );
}

/**
 * The group's expenses in the trash that another phone moved there and this phone has not
 * seen (GROUPS-175.1): the stamp of the value of their "in the trash" unit names a device
 * other than this phone's in that ledger. A group that is not shared has none.
 */
export async function countUnseenDeletions(
  database: SqlExecutor,
  groupId: string,
): Promise<number> {
  const [row] = await database.all<{ count: number }>(
    `SELECT COUNT(*) AS count FROM expenses e
     JOIN sync_groups g ON g.groupId = e.spaceId
     JOIN sync_records r ON r.groupId = e.spaceId AND r.type = 'expense' AND r.id = e.id
     WHERE e.spaceId = ? AND e.trashOrder IS NOT NULL
       AND json_extract(r.record, '$.units.trashed.stamp.device') <> g.device
       AND NOT EXISTS (SELECT 1 FROM seen_deletions s WHERE s.expenseId = e.id)`,
    [groupId],
  );
  return row?.count ?? 0;
}
