import {
  categorySpelling,
  checkSyncSnapshot,
  compareSyncStamps,
  mergeSyncSnapshotRecord,
  type SyncRecord,
  type SyncSnapshot,
  type SyncSnapshotRecord,
} from '@shared-expense/domain';
import { applyMergedCategory } from '../categories/merged-category';
import { groupUncategorized } from '../categories/repository';
import { applyMergedGroup } from '../groups';
import { applyMergedExpense } from '../ledger/merged-expense';
import {
  applyMergedRepayment,
  lastRepaymentChangeMs,
  orderImportedTrash,
} from '../ledger/merged-repayment';
import { NEXT_TRASH_ORDER } from '../ledger/repayments';
import type { SqlExecutor } from '../storage';
import { canMergeInGroup } from './apply';
import { applyMergedInvite } from './invites';
import { markSnapshotMoney } from './own-money';
import { markSnapshotRepaymentMoney } from './own-repayment-money';
import { pendingMoney } from './pending-money';
import { orderSyncedRows } from './positions';
import { applyRoster } from './roster';
import {
  UNSENT_EVENTS,
  latestStamp,
  readSyncRecord,
  requeueConfirmedEvents,
  saveLatestStamp,
  snapshotRecords,
  storeSyncRecord,
  updateReceived,
  type StoredRecord,
} from './records';
import { readGroupKey } from './transport';

/**
 * Read the outbox, cursor and merged records at one point in the ledger's history.
 * `more` are records as an approval is about to leave them (SHARING-197.1): new ones, and
 * ones the local data holds that the approval changes, which they stand in for.
 */
export async function makeSnapshot(
  tx: SqlExecutor,
  groupId: string,
  more: readonly SyncSnapshotRecord[] = [],
) {
  const [ledger] = await tx.all<{
    epoch: number;
    cursor: number;
    unsent: number;
  }>(
    `SELECT epoch, cursor, EXISTS(SELECT 1 FROM ${UNSENT_EVENTS} WHERE groupId = ?) AS unsent
     FROM sync_groups WHERE groupId = ?`,
    [groupId, groupId],
  );
  if (!ledger) throw new Error('Not a shared ledger');
  if (ledger.unsent) return { outcome: 'unsent-events' } as const;
  const key = await readGroupKey(groupId, ledger.epoch);
  if (!key) return { outcome: 'no-key' } as const;
  const content: SyncSnapshot = {
    version: 1,
    eventVersion: 1,
    groupId,
    sequence: ledger.cursor,
    uncategorized: (await groupUncategorized(tx, groupId)).id,
    records: [
      ...(await snapshotRecords(tx, groupId)).filter(
        (held) =>
          !more.some(({ type, id }) => type === held.type && id === held.id),
      ),
      ...more,
    ],
  };
  if (checkSyncSnapshot(content).status !== 'valid')
    throw new Error('Invalid snapshot in local data');
  return { outcome: 'made', content, epoch: ledger.epoch, key } as const;
}

/** Only a new shared ledger needs a local device and a position. */
async function openSnapshotGroup(
  tx: SqlExecutor,
  snapshot: SyncSnapshot,
  epoch: number,
) {
  const { groupId, uncategorized, records, sequence } = snapshot;
  // Personal expenses and categories use their space ID in the same column as group rows.
  const [personal] = await tx.all(
    'SELECT 1 FROM local_identity WHERE personalSpaceId = ?',
    [groupId],
  );
  if (personal) return false;
  const [group] = await tx.all<{ shared: number }>(
    `SELECT s.groupId IS NOT NULL AS shared FROM groups g
     LEFT JOIN sync_groups s ON s.groupId = g.id WHERE g.id = ?`,
    [groupId],
  );
  if (group) {
    if (
      !group.shared ||
      (await groupUncategorized(tx, groupId)).id !== uncategorized
    )
      return false;
    await tx.run(
      // Only a jump over unread history rules out proving absence later (SYNC-485.1).
      `UPDATE sync_groups SET cursor = MAX(cursor, ?1), epoch = MAX(epoch, ?2),
       skippedThrough = CASE WHEN cursor < ?1 THEN ?1 ELSE skippedThrough END WHERE groupId = ?3`,
      [sequence, epoch, groupId],
    );
    await requeueConfirmedEvents(tx, groupId);
    return true;
  }
  // Validation established exactly one group record and a complete reserved category.
  const groupRecord = records.find((r) => r.type === 'group')!;
  const name = groupRecord.units.name!.value;
  await tx.run(
    `INSERT INTO groups (id, name, position)
    SELECT ?, ?, COALESCE(MAX(position), 0) + 1 FROM groups`,
    [groupId, name],
  );
  await tx.run(
    `INSERT INTO sync_groups (groupId, device, cursor, epoch)
    SELECT ?, deviceId, ?, ? FROM device_identity WHERE singleton = 1`,
    [groupId, sequence, epoch],
  );
  return true;
}

interface Merged<Type extends 'expense' | 'repayment'> {
  record: Extract<SyncSnapshotRecord, { type: Type }>;
  previous?: SyncRecord;
}

function byCreation(
  a: { record: SyncSnapshotRecord },
  b: { record: SyncSnapshotRecord },
) {
  return (
    compareSyncStamps(a.record.created, b.record.created) ||
    Number(a.record.id > b.record.id) - Number(a.record.id < b.record.id)
  );
}

/**
 * New rows get their creation order and their trash order from two independent stamps,
 * expenses and repayments alike (SYNC-125.4, SYNC-389.3).
 */
async function applyExpensesAndRepayments(
  tx: SqlExecutor,
  groupId: string,
  expenses: Merged<'expense'>[],
  repayments: Merged<'repayment'>[],
  /** Whether the phone did not have the group: its repayments are then placed as they were created (SYNC-389.3). */
  newGroup: boolean,
) {
  const [before] = await tx.all<{ last: number }>(
    // After the repayments in the trash too, which keep their places (LEDGER-354.4).
    `SELECT ${NEXT_TRASH_ORDER} - 1 AS last`,
  );
  for (const { record, previous } of expenses.sort(byCreation)) {
    // An expense the phone already stores takes the stamps of the units that change it,
    // and one that is new the latest of its stamps (SYNC-127.4, SYNC-125.4).
    await applyMergedExpense(
      tx,
      groupId,
      record,
      previous,
      lastChangeMs(record),
      true,
    );
  }
  // After the expenses, so that one that is new is placed among them by its creation stamp.
  for (const { record, previous } of repayments.sort(byCreation)) {
    const { created, seeded, ...merged } = record;
    void seeded;
    await applyMergedRepayment(
      tx,
      groupId,
      merged,
      previous,
      record.deleted?.ms ?? lastRepaymentChangeMs(record.units),
      // On a phone that has the ledger, one that is new counts as recorded now.
      newGroup ? created : undefined,
    );
  }
  // Reorder only the slots this import allocated. Older entries, including other ledgers',
  // keep their positions. Ordering the new entries is independent of their insertion order.
  await orderImportedTrash(tx, groupId, before.last);
}

/** The latest of the record's stamps, an expense's store unit's too (SYNC-125.4). */
function lastChangeMs(record: SyncRecord) {
  return (
    record.deleted?.ms ??
    Math.max(
      ...Object.values<{ stamp: { ms: number } }>(record.units).map(
        (unit) => unit.stamp.ms,
      ),
    )
  );
}

/** Store sync state and project it into the same ledger tables an event updates, all in tx. */
export async function importSnapshot(
  tx: SqlExecutor,
  snapshot: SyncSnapshot,
  epoch: number,
) {
  const { groupId, uncategorized } = snapshot;
  const reservedRecord = snapshot.records.find(
    (record): record is Extract<SyncSnapshotRecord, { type: 'category' }> =>
      record.type === 'category' && record.id === uncategorized,
  )!;
  // Decide ownership against the phone's data before creating or updating any rows.
  const foreign = new Set<SyncSnapshotRecord>();
  for (const record of snapshot.records) {
    if (!(await canMergeInGroup(tx, groupId, record))) foreign.add(record);
  }
  const held = await tx.all('SELECT 1 FROM groups WHERE id = ?', [groupId]);
  if (
    foreign.has(reservedRecord) ||
    !(await openSnapshotGroup(tx, snapshot, epoch))
  )
    return false;
  const reserved = {
    id: uncategorized,
    name: categorySpelling(reservedRecord.units.name!.value),
    color: reservedRecord.units.color!.value,
  };
  const expenses: Merged<'expense'>[] = [];
  const repayments: Merged<'repayment'>[] = [];
  const invites: Extract<SyncRecord, { type: 'invite' }>[] = [];
  const compareMoney = pendingMoney(tx, groupId);
  let seen = await latestStamp(tx);
  for (const incoming of snapshot.records) {
    const previous = await readSyncRecord(
      tx,
      groupId,
      incoming.type,
      incoming.id,
    );
    const merge = (held: StoredRecord | undefined) =>
      mergeSyncSnapshotRecord({
        incoming,
        held: held && {
          ...held.record,
          created: held.created,
          seeded: held.seeded,
        },
        seen,
      });
    const merged = merge(previous);
    seen = merged.seen;
    if (foreign.has(incoming)) continue;
    if (
      (incoming.type === 'expense' || incoming.type === 'repayment') &&
      incoming.units.money
    )
      await compareMoney(
        incoming.type,
        incoming.id,
        incoming.units.money.stamp,
        incoming.units.money,
      );
    if (incoming.type === 'expense' && incoming.units.money)
      await markSnapshotMoney(tx, incoming.id, incoming.units.money);
    if (incoming.type === 'repayment' && incoming.units.money)
      await markSnapshotRepaymentMoney(tx, incoming.id, incoming.units.money);
    const { created, seeded, ...record } = merged.record;
    await storeSyncRecord(tx, groupId, record, created, seeded);
    await updateReceived(tx, groupId, incoming, (held) => {
      const { created, seeded, ...record } = merge(held).record;
      return { record, created, seeded };
    });
    switch (record.type) {
      case 'device':
        break;
      case 'invite':
        invites.push(record);
        break;
      case 'group':
      case 'member':
        await applyMergedGroup(tx, groupId, record);
        break;
      case 'category':
        await applyMergedCategory(
          tx,
          groupId,
          record,
          reserved,
          lastChangeMs(record),
        );
        break;
      case 'expense':
        expenses.push({
          record: { ...record, created, seeded },
          previous: previous?.record,
        });
        break;
      case 'repayment':
        repayments.push({
          record: { ...record, created, seeded },
          previous: previous?.record,
        });
        break;
    }
  }
  await tx.run(
    'UPDATE categories SET isUncategorized = 1 WHERE spaceId = ? AND id = ?',
    [groupId, uncategorized],
  );
  await applyExpensesAndRepayments(
    tx,
    groupId,
    expenses,
    repayments,
    held.length === 0,
  );
  await orderSyncedRows(tx, groupId, 'category');
  await orderSyncedRows(tx, groupId, 'member');
  await applyRoster(tx, groupId);
  // An invite's card uses the merged group name, the ordered members and who has a phone.
  for (const invite of invites) await applyMergedInvite(tx, groupId, invite);
  await saveLatestStamp(tx, seen!); // A valid snapshot always includes the group itself.
  return true;
}
