import {
  checkSyncEvent,
  compareSyncStamps,
  MAX_SYNC_PLAINTEXT_BYTES,
  mergeSyncEvent,
  nextSyncStamp,
  sameSyncUnitValue,
  type SyncEvent,
  type SyncMoney,
  type SyncRecord,
  type SyncRecordType,
  type SyncSplit,
  type SyncStamp,
  type SyncStore,
  type SyncUnits,
} from '@shared-expense/domain';
import type { Expense } from '../ledger/expenses';
import { readCorrectedTime } from '../sharing/device-identity';
import { createUuid, type SqlExecutor } from '../storage';
import { keepOwnMoney } from './own-money';
import { keepOwnRepaymentMoney } from './own-repayment-money';
import { storedJson } from './stored-json';

export interface SharedGroup {
  groupId: string;
  device: string;
}

export class SyncEventTooLargeError extends Error {}

/** Whether `write` wrote its event: not when that is too large, and then it wrote nothing. */
export async function writesUnlessTooLarge(
  write: () => Promise<unknown>,
): Promise<boolean> {
  try {
    await write();
    return true;
  } catch (error) {
    if (error instanceof SyncEventTooLargeError) return false;
    throw error;
  }
}

export async function sharedGroup(
  tx: SqlExecutor,
  groupId: string,
): Promise<SharedGroup | undefined> {
  const [group] = await tx.all<SharedGroup>(
    'SELECT groupId, device FROM sync_groups WHERE groupId = ?',
    [groupId],
  );
  return group;
}

/** The group is a read-only copy: nothing of it is changed (SYNC-302.1). */
export class ReadOnlyCopyError extends Error {}

/**
 * The shared ledger a change to the group `groupId` is written for as an event, or undefined
 * for a group that is not shared and for the personal space. Throws ReadOnlyCopyError for a
 * read-only copy, whatever made it one: called inside the transaction that would store the
 * change, it refuses by what the local data holds at that moment, not by what a screen last
 * read (SYNC-460.1).
 */
export async function sharedGroupToChange(
  tx: SqlExecutor,
  groupId: string,
): Promise<SharedGroup | undefined> {
  const [group] = await tx.all<SharedGroup & { readOnly: string | null }>(
    'SELECT groupId, device, readOnly FROM sync_groups WHERE groupId = ?',
    [groupId],
  );
  if (!group) return undefined;
  if (group.readOnly) throw new ReadOnlyCopyError();
  return { groupId: group.groupId, device: group.device };
}

export async function latestStamp(
  tx: SqlExecutor,
): Promise<SyncStamp | undefined> {
  const [seen] = await tx.all<SyncStamp>(
    'SELECT ms, counter, device FROM sync_clock',
  );
  return seen;
}

export async function saveLatestStamp(tx: SqlExecutor, stamp: SyncStamp) {
  await tx.run(
    'INSERT OR REPLACE INTO sync_clock (singleton, ms, counter, device) VALUES (1, ?, ?, ?)',
    [stamp.ms, stamp.counter, stamp.device],
  );
}

interface RecordRow {
  created: string;
  record: string;
  seeded: number;
}

function unpackRecord(row: RecordRow) {
  return {
    record: JSON.parse(row.record) as SyncRecord,
    created: JSON.parse(row.created) as SyncStamp,
    seeded: row.seeded === 1,
  };
}

export async function snapshotRecords(tx: SqlExecutor, groupId: string) {
  const rows = await tx.all<RecordRow>(
    `SELECT created, record, seeded FROM sync_records r
     WHERE r.groupId = ? AND (r.type <> 'invite' OR EXISTS (
       SELECT 1 FROM group_invites i
       WHERE i.id = r.id AND i.groupId = r.groupId AND i.expiresAtMs > ?
     ))`,
    [groupId, await readCorrectedTime(tx)],
  );
  return rows.map((row) => {
    const { record, created, seeded } = unpackRecord(row);
    return { ...record, created, seeded };
  });
}

export async function readSyncRecord(
  tx: SqlExecutor,
  groupId: string,
  type: SyncRecordType,
  id: string,
) {
  const [row] = await tx.all<RecordRow>(
    'SELECT created, record, seeded FROM sync_records WHERE groupId = ? AND type = ? AND id = ?',
    [groupId, type, id],
  );
  if (row) return unpackRecord(row);
}

export type StoredRecord = ReturnType<typeof unpackRecord>;

/** The creation stamp follows the earliest event, except for a record seeded at sharing. */
export function mergeRecordEvent(
  previous: StoredRecord | undefined,
  event: SyncEvent,
): StoredRecord {
  return {
    record: mergeSyncEvent({ record: previous?.record, event }).record,
    created:
      previous &&
      (previous.seeded || compareSyncStamps(previous.created, event.stamp) <= 0)
        ? previous.created
        : event.stamp,
    seeded: previous?.seeded ?? false,
  };
}

/** A received version belongs to this record. A partial result in an
 * imported file can hold stamp references without a record of its own. */
export function isReceivedRecord(
  state: StoredRecord | undefined,
  key: Pick<SyncRecord, 'type' | 'id'>,
): state is StoredRecord {
  return state?.record?.id === key.id && state.record.type === key.type;
}

/** With no row here the merged record itself is the received result (including old backups
 * and records seeded at sharing). A row with NULL means nothing has been received yet. One of
 * an imported file can lack its creation stamp (BACKUP-48.5): the stored record's stands in. */
export async function readReceived(
  tx: SqlExecutor,
  groupId: string,
  key: Pick<SyncRecord, 'type' | 'id'>,
) {
  const [row] = await tx.all<{ state: string | null; created: string }>(
    `SELECT state, created FROM sync_received JOIN sync_records USING (groupId, type, id)
     WHERE groupId = ? AND type = ? AND id = ?`,
    [groupId, key.type, key.id],
  );
  if (row)
    return {
      state:
        row.state === null
          ? undefined
          : Object.assign(
              { created: JSON.parse(row.created) as SyncStamp },
              JSON.parse(row.state) as StoredRecord,
            ),
    };
}

/** Once a local write has separated the two results, merge each delivery into both. */
export async function updateReceived(
  tx: SqlExecutor,
  groupId: string,
  key: Pick<SyncRecord, 'type' | 'id'>,
  merge: (held: StoredRecord | undefined) => StoredRecord,
) {
  const received = await readReceived(tx, groupId, key);
  if (received) {
    const state = JSON.stringify(merge(received.state));
    await tx.run(
      'UPDATE sync_received SET state = ? WHERE groupId = ? AND type = ? AND id = ? AND state IS NOT ?',
      [state, groupId, key.type, key.id, state],
    );
  }
}

export async function storeSyncRecord(
  tx: SqlExecutor,
  groupId: string,
  record: SyncRecord,
  created: SyncStamp,
  seeded = false,
) {
  return tx.run(
    `INSERT INTO sync_records (groupId, type, id, created, record, seeded) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (groupId, type, id) DO UPDATE SET created = excluded.created, record = excluded.record,
       seeded = MAX(seeded, excluded.seeded)
     WHERE created <> excluded.created OR record <> excluded.record OR seeded < excluded.seeded`,
    [
      groupId,
      record.type,
      record.id,
      JSON.stringify(created),
      JSON.stringify(record),
      Number(seeded),
    ],
  );
}

/** A money unit's value as the stored expense's row holds it: without the split it carries. */
export function moneyWithoutSplit(money: Omit<SyncMoney, 'split'>): SyncMoney {
  const { amountMinor, currency, payments, shares } = money;
  return { amountMinor, currency, payments, shares };
}

/** The same money carrying `split`, or no split (SYNC-435.2). */
export const moneyWithSplit = (
  money: Omit<SyncMoney, 'split'>,
  split: SyncSplit | undefined,
): SyncMoney => ({ ...moneyWithoutSplit(money), ...(split && { split }) });

/** The six units of an expense, its money carrying `split` when its way is written as one (SYNC-435.2). */
export function expenseSyncValues(
  expense: Expense,
  split?: SyncSplit,
): SyncUnits['expense'] {
  const { title, date, category } = expense;
  return {
    title,
    date,
    note: expense.note ?? null,
    category,
    money: moneyWithSplit(expense, split),
    trashed: expense.trashOrder !== undefined,
  };
}

/** Values to compare a change with. An expense opened before sharing has no stamps yet. */
export type UnitBaseline<Values = Record<string, unknown>> = {
  [Name in keyof Values]?: { value: Values[Name]; stamp?: SyncStamp };
};

/**
 * An expense's units as its stored row holds them: the six without the store, which goes on
 * its own (SYNC-23.6, SYNC-390.4), the money carrying `split`, which stands for the way the
 * expense has (SYNC-391.2), or none.
 */
export function storedExpenseUnits(
  units: UnitBaseline<SyncUnits['expense']>,
  split?: SyncSplit,
): UnitBaseline {
  const { store, money, ...rest } = units;
  void store;
  return money
    ? {
        ...rest,
        money: { ...money, value: moneyWithSplit(money.value, split) },
      }
    : rest;
}

export function unstampedExpenseUnits(
  expense: Expense,
): UnitBaseline<SyncUnits['expense']> {
  return Object.fromEntries(
    Object.entries(expenseSyncValues(expense)).map(([name, value]) => [
      name,
      { value },
    ]),
  );
}

/**
 * The units among `values` whose value differs from the one in `stored`, each with the
 * stamp it has there as its base, and with no base where `stored` has none. `stored` is
 * what the record holds, or what it held when the form that made the change opened
 * (SYNC-23.6). With `again`, the units whose value is the same are among them.
 */
export function changedUnits(
  values: object,
  stored: UnitBaseline,
  again = false,
) {
  const changes: Record<string, { value: unknown; base?: SyncStamp }> = {};
  for (const [name, value] of Object.entries(values)) {
    const unit = stored[name];
    if (again || !unit || !sameSyncUnitValue(name, value, unit.value))
      changes[name] = unit?.stamp ? { value, base: unit.stamp } : { value };
  }
  return changes;
}

type UnsentListener = (
  groupId: string,
  position: number,
  type: SyncRecordType,
) => void;
const unsentListeners = new Set<UnsentListener>();

/**
 * Calls `listener` each time this phone writes an unsent event, with the shared ledger's
 * ID and the event's place among the unsent ones. The call comes inside the transaction
 * that writes the event, which may still fail. Returns the function that ends it.
 */
export function subscribeToUnsentEvents(listener: UnsentListener) {
  unsentListeners.add(listener);
  return () => {
    unsentListeners.delete(listener);
  };
}

/** Uploads still waiting for a page that carries them (SYNC-161.1). */
export const CONFIRMED_EVENT_IDS =
  'SELECT eventId FROM sync_uploaded_events WHERE resendPosition IS NULL';

/** The original write position breaks ties on a resend (SYNC-161.1). */
const outbox = `SELECT o.*, COALESCE(u.resendPosition, o.position) AS sendPosition
  FROM sync_outbox o LEFT JOIN sync_uploaded_events u ON u.eventId = o.id`;
export const RETAINED_EVENTS = `(${outbox})`;
export const UNSENT_EVENTS = `(${outbox} WHERE u.eventId IS NULL OR u.resendPosition IS NOT NULL)`;

/**
 * Which records of `type` an unsent event names, in the ledgers the phone syncs, not in a
 * read-only copy: asked with a record's group and ID. Each event is read as it is sent
 * (storedJson), never by the statement: one that writes a key twice names the last value.
 */
export async function readUnsentRecords(
  database: SqlExecutor,
  type: SyncRecordType,
) {
  const rows = await database.all<{ groupId: string; content: string }>(
    `SELECT o.groupId, o.content FROM ${UNSENT_EVENTS} o
     JOIN sync_groups g ON g.groupId = o.groupId WHERE g.readOnly IS NULL`,
  );
  const named = new Set(
    rows
      .filter(({ content }) => storedJson(content, 'type') === type)
      .map(({ groupId, content }) =>
        JSON.stringify([groupId, storedJson(content, 'id')]),
      ),
  );
  return (groupId: string, id: string) =>
    named.has(JSON.stringify([groupId, id]));
}

/**
 * Whether an event, its content as it is stored, carries only a member's account. A sync
 * wrote it and not the user, so it is no change of theirs that waits, is lost or was not
 * applied: the next sync that can writes what is still needed (SYNC-588.1).
 */
export const isOnlyAnAccount = (content: string) =>
  storedJson(content, 'type') === 'member' &&
  Object.keys(Object(storedJson(content, 'units'))).join() === 'account';

/** Put retained uploads ahead of the ledger's unsent events in their original write order (SYNC-161.1). */
export async function requeueConfirmedEvents(tx: SqlExecutor, groupId: string) {
  await tx.run(
    `UPDATE sync_outbox SET checked = 1 WHERE groupId = ? AND checked = 0 AND id IN (${CONFIRMED_EVENT_IDS})`,
    [groupId],
  );
  // A backup imported during an upload can leave an older unsent row. Cap the resend
  // positions just before the current queue. The original positions break any ties.
  return tx.run(
    `WITH head AS MATERIALIZED (
       SELECT MIN(sendPosition) - 1 AS beforeFirst FROM ${UNSENT_EVENTS} WHERE groupId = ?
     )
     UPDATE sync_uploaded_events SET resendPosition = MIN(o.position, COALESCE(head.beforeFirst, o.position))
     FROM sync_outbox o, head
     WHERE eventId = o.id AND o.groupId = ? AND resendPosition IS NULL`,
    [groupId, groupId],
  );
}

/** The stamp this phone's next change to `group` has. */
async function nextStamp(tx: SqlExecutor, group: SharedGroup) {
  return nextSyncStamp({
    seen: await latestStamp(tx),
    nowMs: await readCorrectedTime(tx),
    device: group.device,
  });
}

/** Extra bytes a replacement can need for this stamp's two numbers (SYNC-27.3). */
export function stampRoom({ ms, counter }: SyncStamp) {
  return 16 - String(ms).length + (16 - String(counter).length);
}

/**
 * Stamps, checks, measures and stores one event of this phone, with the record it changes.
 * Resolves with the event's stamp.
 */
async function writeEvent(
  tx: SqlExecutor,
  group: SharedGroup,
  previous: StoredRecord | undefined,
  change: { type: SyncRecordType; id: string } & (
    { units: object } | { deleted: true }
  ),
  /** The stamp the event keeps, when it is not the phone's next one (SYNC-411.4). */
  at?: SyncStamp,
  fixedBases = '',
) {
  const stamp = at ?? (await nextStamp(tx, group));
  const verdict = checkSyncEvent({ version: 1, stamp, ...change }, null);
  if (verdict.status !== 'valid') throw new Error('Invalid local sync event');
  const { event } = verdict;
  const content = JSON.stringify(event);
  let bytes = new TextEncoder().encode(content).byteLength + stampRoom(stamp);
  if ('units' in event) {
    for (const { base } of Object.values<{ base?: SyncStamp }>(event.units))
      if (base) bytes += stampRoom(base);
  }
  if (bytes > MAX_SYNC_PLAINTEXT_BYTES) throw new SyncEventTooLargeError();

  const { record } = mergeSyncEvent({ record: previous?.record, event });
  await storeSyncRecord(tx, group.groupId, record, previous?.created ?? stamp);
  // Preserve the received result before this phone's first optimistic write to the record.
  await tx.run(
    `INSERT INTO sync_received (groupId, type, id, state) VALUES (?, ?, ?, ?)
     ON CONFLICT (groupId, type, id) DO NOTHING`,
    [
      group.groupId,
      event.type,
      event.id,
      previous ? JSON.stringify(previous) : null,
    ],
  );
  // The last event of this phone that held the expense's money (SYNC-129.1), or the
  // repayment's (SYNC-424.2).
  if (event.type === 'expense' && 'units' in event && event.units.money)
    await keepOwnMoney(tx, event.id, stamp, event.units.money.value);
  if (event.type === 'repayment' && 'units' in event && event.units.money)
    await keepOwnRepaymentMoney(tx, event.id, stamp, event.units.money.value);
  // A later cursor jump can skip evidence for this write (SYNC-485.1).
  // Queuing an existing version is not a later write (SYNC-479.1).
  const { lastInsertRowId } = await tx.run(
    `INSERT INTO sync_outbox (id, groupId, content, writtenAtCursor, kept, fixedBases)
     SELECT ?, groupId, ?, cursor, ?, ? FROM sync_groups WHERE groupId = ?`,
    [
      await createUuid(tx),
      content,
      Number(at !== undefined),
      fixedBases,
      group.groupId,
    ],
  );
  // A kept stamp can be earlier than the latest the phone has seen (SYNC-15.1).
  const seen = at && (await latestStamp(tx));
  if (!seen || compareSyncStamps(stamp, seen) > 0)
    await saveLatestStamp(tx, stamp);
  for (const listener of unsentListeners) {
    try {
      listener(group.groupId, lastInsertRowId, change.type);
    } catch {
      // The event is written whether or not a sync can start.
    }
  }
  return stamp;
}

/**
 * Writes the event for a change to a shared ledger's record, holding the units among
 * `values` that changed, or nothing when none did. Called inside the transaction that
 * writes the capability's own rows (SYNC-21.1). A change made in a form gives `opened`,
 * the units the record held when the form opened: the event then holds what differs from
 * those, based on their stamps, whatever the record holds now (SYNC-23.6). With `again`,
 * it holds all of `values`, also what the record says already (SYNC-588.1). Resolves with
 * the stamp of the event it wrote, if it wrote one.
 */
export async function writeLocalChange<T extends SyncRecordType>(
  tx: SqlExecutor,
  group: SharedGroup,
  type: T,
  id: string,
  values: Partial<SyncUnits[T]>,
  opened?: UnitBaseline,
  again = false,
) {
  const previous = await readSyncRecord(tx, group.groupId, type, id);
  const baseline: UnitBaseline = opened ?? previous?.record.units ?? {};
  const units = changedUnits(values, baseline, again);
  const names = Object.keys(units);
  if (names.length === 0) return undefined;

  // A page can tie a received unit with a still movable write. Remember
  // which version the form saw, even if it opened before that page
  // (SYNC-23.6, SYNC-479.1). Only a base on the movable write follows it.
  const key = { type, id };
  const received = await readReceived(tx, group.groupId, key);
  const fixed: UnitBaseline = isReceivedRecord(received?.state, key)
    ? received.state.record.units
    : {};
  const fixedBases = names.filter((name) => {
    const { base } = units[name];
    const unit = fixed[name];
    return (
      base &&
      unit?.stamp &&
      compareSyncStamps(base, unit.stamp) === 0 &&
      sameSyncUnitValue(name, baseline[name]!.value, unit.value)
    );
  });
  return writeEvent(
    tx,
    group,
    previous,
    { type, id, units },
    undefined,
    fixedBases.join(','),
  );
}

/**
 * Writes the event that gives the expense `store`, or no store, with no base: at `at`, or
 * at the phone's next stamp (SYNC-411.4). Rejects with `SyncEventTooLargeError`, having
 * written nothing, when the event is too large.
 */
export async function writeStoreEvent(
  tx: SqlExecutor,
  group: SharedGroup,
  id: string,
  store: SyncStore,
  at?: SyncStamp,
) {
  const previous = await readSyncRecord(tx, group.groupId, 'expense', id);
  await writeEvent(
    tx,
    group,
    previous,
    { type: 'expense', id, units: { store: { value: store } } },
    at,
  );
}

/**
 * Writes the event that deletes a shared ledger's category or invite for good, and keeps its
 * tombstone. The app writes none for an expense (ADR-0021).
 */
export async function writeLocalDeletion(
  tx: SqlExecutor,
  group: SharedGroup,
  type: 'category' | 'invite',
  id: string,
) {
  const previous = await readSyncRecord(tx, group.groupId, type, id);
  await writeEvent(tx, group, previous, {
    type,
    id,
    deleted: true,
  });
}

/** Keep each confirmed event whose sequence is ahead of the cursor (SYNC-161.1). */
export async function storeConfirmation(
  tx: SqlExecutor,
  groupId: string,
  events: readonly { id: string; content: string; sequence: number }[],
) {
  // Match the sent content too. A backup restored in flight can hold an earlier stamp.
  const retained = await tx.run(
    `WITH sent(id, content, sequence) AS (VALUES ${events.map(() => '(?, ?, ?)').join(', ')})
     INSERT INTO sync_uploaded_events (eventId)
     SELECT o.id FROM sent JOIN ${UNSENT_EVENTS} o ON o.id = sent.id AND o.content = sent.content
     JOIN sync_groups g ON g.groupId = o.groupId
     WHERE o.groupId = ? AND sent.sequence > g.cursor
     ON CONFLICT (eventId) DO UPDATE SET resendPosition = NULL`,
    [
      ...events.flatMap(({ id, content, sequence }) => [id, content, sequence]),
      groupId,
    ],
  );
  const covered = await tx.run(
    `DELETE FROM sync_outbox WHERE groupId = ? AND id NOT IN (${CONFIRMED_EVENT_IDS})
     AND (id, content) IN (VALUES ${events.map(() => '(?, ?)').join(', ')})`,
    [groupId, ...events.flatMap(({ id, content }) => [id, content])],
  );
  return retained.changes + covered.changes;
}
