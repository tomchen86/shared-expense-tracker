import { listUnsentWays } from '../ledger/expenses';
import { keepEnteredWithoutGroup } from '../ledger/payment-marks';
import { keepRepaymentPlaces } from '../ledger/repayments';
import { deleteGroupKey, readGroupKeyEntry } from '../sharing/group-key';
import type { Database, SqlExecutor, SqlValue } from '../storage';
import { notifyApplied } from './apply';
import { UNSENT_EVENTS, isOnlyAnAccount } from './records';
import { storedJson } from './stored-json';

// A shared ledger this phone no longer syncs (docs/specs/sync/spec.md, SYNC-300.1 to
// SYNC-302.1, SYNC-306.2; ADR-0041, ADR-0042): the API said the phone is no member
// device, the user left, or the phone's authorization has lapsed. The copy keeps its
// records, its cursor and its unsent events, and nothing turns it back into a shared
// ledger.

/** Why a shared ledger is a read-only copy on this phone. */
export type ReadOnlyCopyReason = 'not-a-member' | 'left' | 'lapsed';

/** A read-only copy: why it is one, and how many of its changes were never sent. */
export interface ReadOnlyCopy {
  reason: ReadOnlyCopyReason;
  unsent: number;
  /** Whether the API said that another phone took this phone's place (SYNC-330.2). */
  takenOver?: boolean;
  /** Whether the API said that a transfer moved this phone's place to another phone (SYNC-330.2). */
  transferred?: boolean;
}

/** What replaced this phone in a group, as the API's refusal said (SYNC-330.2). */
export type Replacement = 'takeover' | 'transfer' | undefined;

/** What makes the group a read-only copy on this phone; undefined when it is none. */
export async function readOnlyCopyOf(
  database: SqlExecutor,
  groupId: string,
): Promise<ReadOnlyCopy | undefined> {
  const [copy] = await database.all<{
    reason: ReadOnlyCopyReason;
    takenOver: number | null;
    transferred: number | null;
  }>(
    `SELECT readOnly AS reason, takenOver, transferred
     FROM sync_groups WHERE groupId = ? AND readOnly IS NOT NULL`,
    [groupId],
  );
  if (!copy) return undefined;
  const { reason, takenOver, transferred } = copy;
  const events = await database.all<{ content: string }>(
    `SELECT content FROM ${UNSENT_EVENTS} WHERE groupId = ?`,
    [groupId],
  );
  return {
    reason,
    // What it never sent: its unsent events, and each expense whose way was never sent
    // (GROUPS-155.7, SYNC-437.3), which a copy that does not sync never sends either.
    unsent:
      events.filter(({ content }) => !isOnlyAnAccount(content)).length +
      (await listUnsentWays(database, groupId)).length,
    ...(takenOver === 1 && { takenOver: true }),
    ...(transferred === 1 && { transferred: true }),
  };
}

/**
 * Records in the local data that the shared ledger is a read-only copy from now on
 * (SYNC-302.1): what a sync does when the API says the phone is no member, what leaving
 * does, and what an import does on a phone whose authorization has lapsed. A copy keeps
 * the reason it has. The caller deletes the group's keys from the secure store.
 */
export async function makeReadOnlyCopy(
  database: SqlExecutor,
  groupId: string,
  reason: ReadOnlyCopyReason,
  replacedBy?: Replacement,
): Promise<void> {
  await database.run(
    `UPDATE sync_groups SET readOnly = ?, takenOver = ?, transferred = ?, transferEvent = NULL,
       transferId = NULL
     WHERE groupId = ? AND readOnly IS NULL`,
    [
      reason,
      replacedBy === 'takeover' ? 1 : null,
      replacedBy === 'transfer' ? 1 : null,
      groupId,
    ],
  );
}

/**
 * Deletes the group's keys from the secure store for a shared ledger that became a copy
 * at key epoch `epoch`: those of key epochs 1 to `epoch` (SYNC-302.1), and those above it,
 * one epoch after another while the secure store has an entry of that name (SYNC-306.2):
 * local data that went back records an older epoch than the keys the phone holds. A key
 * that cannot be deleted stays, and an entry that cannot be read ends the look upward:
 * the copy is one all the same. With `epoch` 0, no ledger became a copy, and nothing is
 * deleted.
 */
export async function deleteGroupKeys(groupId: string, epoch: number) {
  for (let each = 1; each <= epoch; each += 1)
    await deleteGroupKey(groupId, each).catch(() => undefined);
  const held = (each: number) =>
    readGroupKeyEntry(groupId, each).then(
      (value) => value !== null,
      () => false,
    );
  for (let each = epoch + 1; epoch > 0 && (await held(each)); each += 1)
    await deleteGroupKey(groupId, each).catch(() => undefined);
}

/**
 * Makes the shared ledger a read-only copy in one transaction, deletes its group keys and
 * tells its screens. A group that is a copy already, or no shared ledger, stays as it is.
 */
export async function becomeReadOnlyCopy(
  database: Database,
  groupId: string,
  reason: ReadOnlyCopyReason,
  replacedBy?: Replacement,
  /** Throws, inside the transaction, when the copy is no longer this caller's to make. */
  guard?: () => void,
): Promise<void> {
  const epoch = await database.transaction(async (tx) => {
    guard?.();
    // 0 for a group whose keys are not this change's to delete.
    const [{ epoch }] = await tx.all<{ epoch: number }>(
      `SELECT COALESCE((SELECT epoch FROM sync_groups
         WHERE groupId = ? AND readOnly IS NULL), 0) AS epoch`,
      [groupId],
    );
    await makeReadOnlyCopy(tx, groupId, reason, replacedBy);
    return epoch;
  });
  await deleteGroupKeys(groupId, epoch);
  notifyApplied(database, groupId);
}

/**
 * Deletes a group and everything the local data holds for it (GROUPS-158.2): its members
 * and former members, its categories, its expenses with those in the trash, its list's
 * order and filters, and what the phone kept to sync it, its invites included. It is what
 * Delete Copy does, and what joining a group again does to the copy the snapshot replaces
 * (SHARING-289.6). The phone's latest stamp, its device identity and its own join
 * requests stay. So do the group's repayments, as repayments that only this phone has
 * recorded: without what the phone kept to sync them. The caller deletes them, or leaves
 * them to the snapshot that replaces a read-only copy (LEDGER-354.4).
 */
export async function deleteGroupData(tx: SqlExecutor, groupId: string) {
  const expenses = 'SELECT id FROM expenses WHERE spaceId = ?';
  // Another group's repayment keeps its place within its day (LEDGER-350.3). This group's own
  // are deleted with a copy, or find their expenses again in the snapshot that replaces it.
  await keepRepaymentPlaces(
    tx,
    'spaceId = ?1',
    [groupId],
    'repayments.spaceId <> ?1',
  );
  for (const statement of [
    `DELETE FROM sync_unapplied WHERE refusal IN
       (SELECT position FROM sync_refusals WHERE groupId = ?)`,
    'DELETE FROM sync_refusals WHERE groupId = ?',
    `DELETE FROM sync_uploaded_events WHERE eventId IN
       (SELECT id FROM sync_outbox WHERE groupId = ?)`,
    'DELETE FROM sync_outbox WHERE groupId = ?',
    'DELETE FROM sync_received WHERE groupId = ?',
    'DELETE FROM sync_records WHERE groupId = ?',
    `UPDATE repayments SET ownMoneyStamp = NULL, ownMoney = NULL, overridden = 0,
       deletionSeen = 0 WHERE spaceId = ?`,
    'DELETE FROM pending_invites WHERE groupId = ?',
    'DELETE FROM group_invites WHERE groupId = ?',
    `DELETE FROM sync_own_money WHERE expenseId IN (${expenses})`,
    `DELETE FROM expense_changes WHERE expenseId IN (${expenses})`,
    `DELETE FROM expense_split_percentages WHERE expenseId IN (${expenses})`,
    `DELETE FROM expense_splits WHERE expenseId IN (${expenses})`,
    `DELETE FROM expense_split_amounts WHERE expenseId IN (${expenses})`,
    `DELETE FROM expense_left_over_people WHERE expenseId IN (${expenses})`,
    `DELETE FROM expense_split_item_people WHERE expenseId IN (${expenses})`,
    `DELETE FROM expense_split_items WHERE expenseId IN (${expenses})`,
    `DELETE FROM expense_splits_by_amount WHERE expenseId IN (${expenses})`,
    `DELETE FROM expense_payments WHERE expenseId IN (${expenses})`,
    `DELETE FROM expense_shares WHERE expenseId IN (${expenses})`,
    'DELETE FROM expenses WHERE spaceId = ?',
    'DELETE FROM expense_list_orders WHERE spaceId = ?',
    'DELETE FROM categories WHERE spaceId = ?',
    'DELETE FROM sync_groups WHERE groupId = ?',
    'DELETE FROM group_members WHERE groupId = ?',
    'DELETE FROM groups WHERE id = ?',
  ])
    await tx.run(statement, [groupId]);
}

const STORE_COLUMNS = [
  'storeName',
  'storeAddress',
  'storeLatitude',
  'storeLongitude',
  'storeShortAddress',
  'storeStamp',
] as const;

type KeptStore = Record<(typeof STORE_COLUMNS)[number] | 'id', SqlValue>;

/**
 * The stores of the group's expenses that the copy never sent (SYNC-411.4): those that keep
 * a stamp, also where the store was removed and only the stamp is left, and stores the
 * copy's record has no store unit for, which is every store of the phone's own copy.
 * Joining the group again reads them before it deletes the copy (SHARING-289.6).
 */
export async function readKeptStores(
  tx: SqlExecutor,
  groupId: string,
): Promise<KeptStore[]> {
  const rows = await tx.all<KeptStore & { record: string | null }>(
    `SELECT e.id, ${STORE_COLUMNS.map((column) => `e.${column}`).join(', ')}, s.record
     FROM expenses e LEFT JOIN sync_records s
       ON s.groupId = e.spaceId AND s.type = 'expense' AND s.id = e.id
     WHERE e.spaceId = ? AND (e.storeStamp IS NOT NULL OR e.storeName IS NOT NULL)`,
    [groupId],
  );
  return rows.filter(
    (row) =>
      row.storeStamp !== null ||
      storedJson(row.record, 'units', 'store') === undefined,
  );
}

/**
 * Puts `stores` back on the expenses the snapshot brought with the same IDs (SHARING-289.6),
 * each with the short address it had in the copy, or none (SHARING-480.1).
 */
export async function restoreKeptStores(
  tx: SqlExecutor,
  groupId: string,
  stores: readonly KeptStore[],
) {
  for (const store of stores)
    await tx.run(
      `UPDATE expenses SET ${STORE_COLUMNS.map((column) => `${column} = ?`).join(', ')}
       WHERE id = ? AND spaceId = ?`,
      [...STORE_COLUMNS.map((column) => store[column]), store.id, groupId],
    );
}

/**
 * Deletes a read-only copy from this phone in one transaction, as pressing Delete in the
 * confirmation does (GROUPS-158.2). It sends nothing and writes no event. Rejects when the
 * group is no read-only copy, or when the local data cannot be written.
 */
export async function deleteReadOnlyCopy(
  database: Database,
  groupId: string,
): Promise<void> {
  await database.transaction(async (tx) => {
    if (!(await readOnlyCopyOf(tx, groupId)))
      throw new Error('Not a read-only copy');
    // Not in deleteGroupData: when a snapshot replaces the copy, the group's own expenses go on
    // saying what they entered (LEDGER-740.1).
    await keepEnteredWithoutGroup(tx, groupId);
    await deleteGroupData(tx, groupId);
    // A read-only copy that a snapshot replaces keeps its repayments instead (GROUPS-180.1,
    // LEDGER-354.4).
    await deleteGroupRepayments(tx, groupId);
  });
  notifyApplied(database, groupId);
}

/**
 * Deletes the group's repayments, those in the trash too: with a copy that is deleted, and
 * with the phone's own copy of a group, one that is not shared, when a snapshot replaces
 * it (LEDGER-354.4).
 */
export const deleteGroupRepayments = (tx: SqlExecutor, groupId: string) =>
  tx.run('DELETE FROM repayments WHERE spaceId = ?', [groupId]);
