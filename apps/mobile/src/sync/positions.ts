import { compareSyncStamps, type SyncStamp } from '@shared-expense/domain';
import type { SqlExecutor } from '../storage';
import { storedJson } from './stored-json';

type Row = { id: string; position: number; record: string; created: string };

/** Reuse just this group's position slots, including any allocated during this batch. */
export async function orderSyncedRows(
  tx: SqlExecutor,
  groupId: string,
  type: 'member' | 'category',
) {
  // A member is ordered by the stamp of its `removed` unit, a category by the stamp its
  // record was created with.
  const [table, owner, stampOf] =
    type === 'member'
      ? ([
          'group_members',
          'groupId',
          (row: Row) => storedJson(row.record, 'units', 'removed', 'stamp'),
        ] as const)
      : ([
          'categories',
          'spaceId',
          (row: Row) => storedJson(row.created),
        ] as const);
  const rows = await tx.all<Row>(
    `SELECT item.id, item.position, s.record, s.created FROM ${table} item
     JOIN sync_records s ON s.groupId = item.${owner} AND s.type = ? AND s.id = item.id
     WHERE item.${owner} = ?`,
    [type, groupId],
  );
  const slots = rows.map((row) => row.position).sort((a, b) => a - b);
  const ordered = rows
    .map((row) => ({ ...row, stamp: stampOf(row) as SyncStamp }))
    // Two records share a stamp only when an event was forged; their IDs, compared by
    // code unit as the domain compares strings, then keep one order on every phone.
    .sort(
      (a, b) =>
        compareSyncStamps(a.stamp, b.stamp) ||
        Number(a.id > b.id) - Number(a.id < b.id),
    );
  const moves = ordered
    .map((row, index) => ({ ...row, target: slots[index] }))
    .filter((row) => row.position !== row.target);
  // Positions assigned by the app are nonnegative. Vacate the occupied slots
  // first because SQLite checks the unique position after each row update.
  for (const row of moves)
    await tx.run(`UPDATE ${table} SET position = ? WHERE id = ?`, [
      -row.position - 1,
      row.id,
    ]);
  for (const row of moves)
    await tx.run(`UPDATE ${table} SET position = ? WHERE id = ?`, [
      row.target,
      row.id,
    ]);
  return moves.length > 0;
}
