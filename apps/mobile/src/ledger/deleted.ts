import type { Database, SqlExecutor } from '../storage';

/**
 * Keeps the expenses and the repayments that Deleted Expenses showed as seen by this phone,
 * those still in the trash (GROUPS-175.3). Leaving the trash forgets it again
 * (forgetSeenDeletion, and whatever takes a repayment out of the trash).
 */
export async function markDeletionsSeen(
  database: Database,
  expenseIds: readonly string[],
  repaymentIds: readonly string[],
) {
  if (expenseIds.length === 0 && repaymentIds.length === 0) return;
  await database.transaction(async (tx) => {
    await tx.run(
      `INSERT OR IGNORE INTO seen_deletions (expenseId)
       SELECT id FROM expenses
       WHERE id IN (SELECT value FROM json_each(?)) AND trashOrder IS NOT NULL`,
      [JSON.stringify(expenseIds)],
    );
    await tx.run(
      `UPDATE repayments SET deletionSeen = 1
       WHERE id IN (SELECT value FROM json_each(?)) AND trashOrder IS NOT NULL
         AND deletionSeen = 0`,
      [JSON.stringify(repaymentIds)],
    );
  });
}

/** An expense that leaves the trash is not seen when it is moved there again (GROUPS-175.3). */
export async function forgetSeenDeletion(tx: SqlExecutor, id: string) {
  await tx.run('DELETE FROM seen_deletions WHERE expenseId = ?', [id]);
}

/** What a phone joins a shared ledger with counts as seen (GROUPS-175.3, SYNC-124.2). */
export async function markGroupDeletionsSeen(tx: SqlExecutor, groupId: string) {
  await tx.run(
    `INSERT OR IGNORE INTO seen_deletions (expenseId)
     SELECT id FROM expenses WHERE spaceId = ? AND trashOrder IS NOT NULL`,
    [groupId],
  );
  await markRepaymentDeletionsSeen(tx, groupId);
}

/** The group's repayments that are in the trash now count as seen by this phone (GROUPS-175.3). */
export async function markRepaymentDeletionsSeen(
  tx: SqlExecutor,
  groupId: string,
) {
  await tx.run(
    `UPDATE repayments SET deletionSeen = 1
     WHERE spaceId = ? AND trashOrder IS NOT NULL AND deletionSeen = 0`,
    [groupId],
  );
}

/**
 * The group's expenses and repayments in the trash that another phone moved there and this
 * phone has not seen (GROUPS-175.3): the stamp of the value of their "in the trash" unit names
 * a device other than this phone's in that ledger. A group that is not shared has none.
 */
export async function countUnseenDeletions(
  database: SqlExecutor,
  groupId: string,
): Promise<number> {
  const byAnother = (table: string, type: string) =>
    `SELECT t.id FROM ${table} t
     JOIN sync_groups g ON g.groupId = t.spaceId
     JOIN sync_records r ON r.groupId = t.spaceId AND r.type = '${type}' AND r.id = t.id
     WHERE t.spaceId = ?1 AND t.trashOrder IS NOT NULL
       AND json_extract(r.record, '$.units.trashed.stamp.device') <> g.device`;
  const [row] = await database.all<{ count: number }>(
    `SELECT (SELECT COUNT(*) FROM (${byAnother('expenses', 'expense')}) e
             WHERE NOT EXISTS (SELECT 1 FROM seen_deletions s WHERE s.expenseId = e.id))
          + (SELECT COUNT(*) FROM (${byAnother('repayments', 'repayment')}) p
             JOIN repayments q ON q.id = p.id WHERE q.deletionSeen = 0) AS count`,
    [groupId],
  );
  return row.count;
}
