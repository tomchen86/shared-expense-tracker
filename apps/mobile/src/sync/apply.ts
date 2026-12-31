import {
  checkSyncEvent,
  compareSyncStamps,
  syncRecordValues,
  type SyncEvent,
  type SyncRecord,
  type SyncRefusal,
  type SyncStamp,
  type SyncUnits,
} from '@shared-expense/domain';
import { applyMergedCategory } from '../categories/merged-category';
import { groupUncategorized } from '../categories/repository';
import { applyMergedGroup } from '../groups';
import { notifyExpensesChanged } from '../ledger/expenses';
import { applyMergedExpense } from '../ledger/merged-expense';
import { applyMergedRepayment } from '../ledger/merged-repayment';
import type { Database, SqlExecutor } from '../storage';
import { applyMergedInvite } from './invites';
import { isMarked, markIfOverridden } from './own-money';
import { markRepaymentIfOverridden } from './own-repayment-money';
import { pendingMoney } from './pending-money';
import { orderSyncedRows } from './positions';
import { applyRoster, readRoster } from './roster';
import {
  isOnlyAnAccount,
  latestStamp,
  mergeRecordEvent,
  readSyncRecord,
  saveLatestStamp,
  sharedGroup,
  storeSyncRecord,
  updateReceived,
  writeLocalChange,
} from './records';
import { undoRefusedEvent } from './undo-refused';

/** An event as the API relays it, decrypted and parsed. */
export interface ReceivedSyncEvent {
  id: string;
  /** The ID of the device that uploaded it. */
  device: string;
  /** When the API received it, in milliseconds since the Unix epoch. */
  receivedAtMs: number;
  content: unknown;
  /**
   * Set for an event the phone did not open because its key epoch is lower than one it
   * has stored (SYNC-304.1): it is recorded as refused for that, and not judged.
   */
  refused?: 'epoch';
}

/** A received event that was judged not to apply. */
export interface RefusedSyncEvent extends ReceivedSyncEvent {
  groupId: string;
  reason: SyncRefusal;
}

type AppliedListener = (groupId: string) => void;
const listeners = new WeakMap<Database, Set<AppliedListener>>();

/**
 * Calls `listener` with the shared ledger's ID each time events applied to one have
 * changed what the screens read. Returns the function that ends it.
 */
export function subscribeToAppliedEvents(
  database: Database,
  listener: AppliedListener,
) {
  let subscribers = listeners.get(database);
  if (!subscribers) {
    subscribers = new Set();
    listeners.set(database, subscribers);
  }
  subscribers.add(listener);
  return () => {
    subscribers.delete(listener);
  };
}

const recordOwners = {
  expense: ['expenses', 'spaceId'],
  member: ['group_members', 'groupId'],
  category: ['categories', 'spaceId'],
  invite: ['group_invites', 'groupId'],
  // A group's repayments, a shared ledger's or not (SYNC-389.3).
  repayment: ['repayments', 'spaceId'],
} as const;

export async function canMergeInGroup(
  tx: SqlExecutor,
  groupId: string,
  event: Pick<SyncEvent, 'type' | 'id'>,
) {
  if (event.type === 'group') return event.id === groupId;
  // A roster entry belongs to its ledger: one device has one in each ledger it is in.
  if (event.type === 'device') return true;
  // A distinct record lives entirely under its ledger's key in sync_records.
  if (event.type === 'distinct') return true;
  const [table, owner] = recordOwners[event.type];
  // Partial records and tombstones can belong to another group even without a visible row.
  const foreign = await tx.all(
    `SELECT 1 FROM ${table} WHERE id = ?1 AND ${owner} <> ?2
     UNION ALL SELECT 1 FROM sync_records WHERE type = ?3 AND id = ?1
       AND groupId IN (SELECT groupId FROM sync_groups WHERE groupId <> ?2)
     LIMIT 1`,
    [event.id, groupId, event.type],
  );
  return foreign.length === 0;
}

/**
 * Judges, merges and stores a shared ledger's received events in delivery order, inside
 * the transaction `tx`. Resolves with whether that changed what the screens read, and
 * adds to `leftTrash` the expenses and repayments an event took out of the trash.
 */
export async function applyReceivedEvents(
  tx: SqlExecutor,
  groupId: string,
  events: readonly ReceivedSyncEvent[],
  leftTrash: Set<string>,
  settle?: () => Promise<
    readonly {
      record: SyncRecord;
      previous: SyncRecord;
      ms: number;
    }[]
  >,
): Promise<boolean> {
  const group = await sharedGroup(tx, groupId);
  if (!group) throw new Error('Not a shared ledger');
  // Sharing seeds at least the group's own stamp in the same transaction.
  const initial = (await latestStamp(tx))!;
  const compareMoney = pendingMoney(tx, groupId);
  const uncategorized = await groupUncategorized(tx, groupId);
  let seen = initial;
  let visibleChange = false;
  const toOrder = new Set<'member' | 'category'>();
  let rosterChanged = false;
  /**
   * Whom this phone's own event about its roster entry says that it represents, and the stamp
   * of the entry once that event is merged.
   */
  let own: { member: SyncUnits['device']['member']; by: SyncStamp } | undefined;
  async function project(
    record: SyncRecord,
    previous: SyncRecord | undefined,
    eventMs: number | null,
  ) {
    switch (record.type) {
      case 'device':
        rosterChanged = true;
        return false;
      case 'distinct':
        return false; // Its sync record itself is what the duplicate check reads.
      case 'repayment': {
        const applied = await applyMergedRepayment(
          tx,
          groupId,
          record,
          previous,
          eventMs,
        );
        if (applied.leftTrash) leftTrash.add(record.id);
        return applied.changed;
      }
      case 'invite':
        return applyMergedInvite(tx, groupId, record);
      case 'member':
        toOrder.add('member');
        return applyMergedGroup(tx, groupId, record);
      case 'group':
        return applyMergedGroup(tx, groupId, record);
      case 'category':
        toOrder.add('category');
        return applyMergedCategory(tx, groupId, record, uncategorized, eventMs);
      case 'expense': {
        const changed = await applyMergedExpense(
          tx,
          groupId,
          record,
          previous,
          eventMs,
        );
        if (
          changed &&
          previous?.type === 'expense' &&
          previous.units.trashed?.value &&
          !syncRecordValues(record)?.trashed
        )
          leftTrash.add(record.id);
        return changed;
      }
    }
  }
  for (const received of events) {
    if (received.refused) {
      // Not judged, so it is no change of this phone that was not applied either, and
      // nothing is taken back (SYNC-304.1).
      await tx.run(
        `INSERT INTO sync_refusals (groupId, id, device, receivedAtMs, content, reason)
         VALUES (?, ?, ?, ?, 'null', ?) ON CONFLICT (groupId, id) DO NOTHING`,
        [
          groupId,
          received.id,
          received.device,
          received.receivedAtMs,
          received.refused,
        ],
      );
      continue;
    }
    const verdict = checkSyncEvent(received.content, received);
    if (verdict.status === 'unsupported')
      throw new Error('Unknown sync event format version');
    if (verdict.status === 'refused') {
      const content = JSON.stringify(received.content);
      const refusal = await tx.run(
        `INSERT INTO sync_refusals (groupId, id, device, receivedAtMs, content, reason)
         VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (groupId, id) DO NOTHING`,
        [
          groupId,
          received.id,
          received.device,
          received.receivedAtMs,
          content,
          verdict.reason,
        ],
      );
      if (received.device === group.device) {
        // Not the user's change, so they are not told that it was not applied (SYNC-350.2).
        const notice = isOnlyAnAccount(content)
          ? refusal
          : await tx.run(
              `INSERT INTO sync_unapplied (refusal) SELECT position FROM sync_refusals
               WHERE groupId = ? AND id = ? ON CONFLICT (refusal) DO NOTHING`,
              [groupId, received.id],
            );
        if (notice.changes) visibleChange = true;
        const undone = await undoRefusedEvent(
          tx,
          groupId,
          received,
          !notice.changes,
        );
        if (undone) {
          await project(undone.record, undone.previous, null);
          visibleChange = true;
        }
      }
      continue;
    }
    const { event } = verdict;
    if (!(await canMergeInGroup(tx, groupId, event))) continue;
    const previous = await readSyncRecord(tx, groupId, event.type, event.id);
    if (compareSyncStamps(event.stamp, seen) > 0) seen = event.stamp;
    const { record, created } = mergeRecordEvent(previous, event);
    // The stamp has been seen, but no event replaces the reserved category's seeded record.
    if (record.type === 'category' && record.id === uncategorized.id) continue;
    await updateReceived(tx, groupId, event, (held) =>
      mergeRecordEvent(held, event),
    );
    const { changes } = await storeSyncRecord(tx, groupId, record, created);
    if (
      event.type === 'device' &&
      record.type === 'device' &&
      event.id === group.device &&
      received.device === group.device
    )
      own = {
        member: event.units.member!.value,
        by: record.units.member!.stamp,
      };
    if (
      (event.type === 'expense' || event.type === 'repayment') &&
      'units' in event &&
      event.units.money
    )
      await compareMoney(event.type, event.id, event.stamp, event.units.money);
    if (record.type === 'expense') {
      // Even a change of stamp alone can give or take away evidence (SYNC-483.1).
      if (changes > 0) visibleChange = true;
      // Newly marked, or marked already: the screens read the review again, which an
      // event can end or change without changing the stored expense (LEDGER-152.6).
      await markIfOverridden(tx, event);
      if (await isMarked(tx, event.id)) visibleChange = true;
    }
    // As for an expense: newly marked, or marked already (LEDGER-415.2).
    if (
      record.type === 'repayment' &&
      (await markRepaymentIfOverridden(tx, event))
    )
      visibleChange = true;
    // Invite cards and Members also read the roster itself, even when the member's
    // stored user ID did not change (SHARING-109.3).
    if ((record.type === 'distinct' || record.type === 'device') && changes > 0)
      visibleChange = true;
    if (await project(record, previous?.record, event.stamp.ms))
      visibleChange = true;
  }
  // The page's stamps participate in the choice of a new counter. Project
  // any changed winners before ordering the rows, even on an empty last page.
  if (compareSyncStamps(seen, initial) > 0) await saveLatestStamp(tx, seen);
  if (settle) {
    for (const { record, previous, ms } of await settle()) {
      await project(record, previous, ms);
      visibleChange = true;
    }
  }
  if (own) {
    const { member, by } = own;
    const now = (await readRoster(tx, groupId)).get(group.device)!;
    // The event of a move's finish, when an event before it has a later stamp: an approval of
    // the request to join that the phone had sent before the move (SHARING-502.1). An event
    // after it, such as a removal, has the last word: the stamp is another one by then.
    if (
      member &&
      now.value &&
      now.value.memberId !== member.memberId &&
      compareSyncStamps(now.stamp, by) === 0
    ) {
      await writeLocalChange(tx, group, 'device', group.device, { member });
      visibleChange = true;
    }
  }
  // Whichever arrived first, a member or the roster entry that names it (SYNC-251.2).
  if (
    (rosterChanged || toOrder.has('member')) &&
    (await applyRoster(tx, groupId))
  )
    visibleChange = true;
  for (const type of toOrder)
    if (await orderSyncedRows(tx, groupId, type)) visibleChange = true;
  return visibleChange;
}

/** Tells the screens that what they read of the shared ledger `groupId` has changed. */
export function notifyApplied(
  database: Database,
  groupId: string,
  leftTrash?: ReadonlySet<string>,
) {
  // An expense's card names its group, its members and its category.
  notifyExpensesChanged(database, leftTrash);
  listeners.get(database)?.forEach((listener) => listener(groupId));
}

/** Judge, merge and apply a shared ledger's received events in delivery order, in one transaction. */
export async function applySyncEvents(
  database: Database,
  groupId: string,
  events: readonly ReceivedSyncEvent[],
): Promise<void> {
  const leftTrash = new Set<string>();
  const changed = await database.transaction((tx) =>
    applyReceivedEvents(tx, groupId, events, leftTrash),
  );
  if (changed) notifyApplied(database, groupId, leftTrash);
}

/** Refusals retain their original envelope and receipt order across restarts. */
export async function listRefusedSyncEvents(
  database: SqlExecutor,
): Promise<RefusedSyncEvent[]> {
  const rows = await database.all<RefusedSyncEvent & { content: string }>(
    'SELECT groupId, id, device, receivedAtMs, content, reason FROM sync_refusals ORDER BY position',
  );
  return rows.map(({ content, ...envelope }) => ({
    ...envelope,
    content: JSON.parse(content) as unknown,
  }));
}
