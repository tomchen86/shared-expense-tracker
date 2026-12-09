import type { Database } from '../storage';
import { sharedGroup, writeLocalChange } from '../sync/records';
import { forgetSeenDeletion } from './deleted';
import { revealPlacedExpense } from './list-filter-storage';
import { NEXT_TRASH_ORDER, keepRepaymentPlaces } from './repayments';
import {
  notifyExpensesChanged,
  readExpense,
  recordExpenseChanges,
} from './expenses';

/** Where an expense moved to the trash is: the name its group had then, for a group expense (LEDGER-73.3). */
export interface TrashedPlace {
  groupName: string | undefined;
}

/** Moves the expense to the trash; undefined when nothing changed. */
export function moveExpenseToTrash(
  database: Database,
  spaceId: string,
  id: string,
): Promise<TrashedPlace | undefined> {
  return setTrashed(database, spaceId, id, true);
}

export async function restoreExpense(
  database: Database,
  spaceId: string,
  id: string,
): Promise<boolean> {
  return (await setTrashed(database, spaceId, id, false)) !== undefined;
}

/** An expense of a read-only copy stays where it is, in the trash or out of it (LEDGER-220.1, LEDGER-222.2). */
const NO_COPY = `NOT EXISTS (SELECT 1 FROM sync_groups
  WHERE groupId = expenses.spaceId AND readOnly IS NOT NULL)`;

async function setTrashed(
  database: Database,
  spaceId: string,
  id: string,
  trashed: boolean,
): Promise<TrashedPlace | undefined> {
  const changed = await database.transaction(async (tx) => {
    const { changes } = await tx.run(
      trashed
        ? `UPDATE expenses SET trashOrder = ${NEXT_TRASH_ORDER}
       WHERE id = ? AND (spaceId = ? OR spaceId IN (SELECT id FROM groups))
       AND NOT EXISTS (SELECT 1 FROM groups WHERE id = expenses.spaceId AND archived = 1)
       AND ${NO_COPY} AND trashOrder IS NULL`
        : `UPDATE expenses SET trashOrder = NULL WHERE id = ?
       AND (spaceId = ? OR spaceId IN (SELECT id FROM groups))
       AND ${NO_COPY} AND trashOrder IS NOT NULL`,
      [id, spaceId],
    );
    if (!changes) return undefined;
    if (!trashed) await forgetSeenDeletion(tx, id);
    await recordExpenseChanges(tx, [id]);
    const expense = (await readExpense(tx, id))!;
    if (!trashed) await revealPlacedExpense(tx, expense);
    const group = await sharedGroup(tx, expense.spaceId);
    if (group) await writeLocalChange(tx, group, 'expense', id, { trashed });
    const [named] = await tx.all<{ name: string }>(
      'SELECT name FROM groups WHERE id = ?',
      [expense.spaceId],
    );
    return { groupName: named?.name };
  });
  if (changed)
    notifyExpensesChanged(database, undefined, trashed ? undefined : id);
  return changed;
}

/** Omitting id empties the personal trash. Foreign keys remove allocations. */
export async function deleteTrashedExpenses(
  database: Database,
  spaceId: string,
  id?: string,
): Promise<boolean> {
  // A group's expense is never deleted for good, whichever space is asked for (LEDGER-80.2).
  const doomed = `spaceId = ?1 AND spaceId NOT IN (SELECT id FROM groups)
    AND trashOrder IS NOT NULL${id === undefined ? '' : ' AND id = ?2'}`;
  const parameters = id === undefined ? [spaceId] : [spaceId, id];
  const { changes } = await database.transaction(async (tx) => {
    await keepRepaymentPlaces(tx, doomed, parameters);
    return tx.run(`DELETE FROM expenses WHERE ${doomed}`, parameters);
  });
  if (changes) notifyExpensesChanged(database);
  return changes !== 0;
}
