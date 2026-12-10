import {
  compareSyncStamps,
  type SyncRecord,
  type SyncStamp,
} from '@shared-expense/domain';
import type { SqlExecutor } from '../storage';
import { NEXT_TRASH_ORDER, type RepaymentUnits } from './repayments';

// A shared ledger's repayment as its sync record has it merged, stored as the group's
// repayment (SYNC-389.3). Everything here runs inside the caller's transaction.

type RepaymentRecord = Extract<SyncRecord, { type: 'repayment' }>;

const UNITS = ['date', 'money', 'trashed'] as const;

/** Whether the record holds a repayment's three units and no tombstone. */
export const isWholeRepayment = (record: SyncRecord | undefined) =>
  record?.type === 'repayment' &&
  !record.deleted &&
  UNITS.every((unit) => record.units[unit]);

/** The latest of the stamps of the record's units, in milliseconds. */
export const lastRepaymentChangeMs = (units: RepaymentUnits) =>
  Math.max(...Object.values(units).map((unit) => unit.stamp.ms));

interface Stored {
  date: string;
  amountMinor: number;
  currency: string;
  payer: string;
  receiver: string;
  trashOrder: number | null;
}

/** What applying a merged repayment did to what the screens read. */
export interface AppliedRepayment {
  changed: boolean;
  /** It left the trash, or went for good from there: an Undo notice for it closes (SYNC-389.3). */
  leftTrash: boolean;
}

/**
 * The expense of the group that was created last before `created`, by the stamps their
 * records were created with: a repayment stored from a snapshot or from records an older
 * build kept is placed after it within its day (SYNC-389.3, SYNC-427.2).
 */
async function expenseCreatedBefore(
  tx: SqlExecutor,
  groupId: string,
  created: SyncStamp,
) {
  const stamp = (field: string) => `json_extract(s.created, '$.${field}')`;
  const [expense] = await tx.all<{ id: string }>(
    `SELECT e.id FROM expenses e JOIN sync_records s
       ON s.groupId = e.spaceId AND s.type = 'expense' AND s.id = e.id
     WHERE e.spaceId = ?1
       AND (${stamp('ms')}, ${stamp('counter')}, ${stamp('device')}) < (?2, ?3, ?4)
     ORDER BY e.rowid DESC LIMIT 1`,
    [groupId, created.ms, created.counter, created.device],
  );
  return expense?.id ?? null;
}

/**
 * Makes the group's stored repayment the merged result `record` (SYNC-389.3). `previous` is
 * the record before the merge, and `eventMs` the time of the event that was applied, or of the
 * record's last change when a snapshot brought it; null when a refused event of this phone
 * was taken back, which leaves the time of its last change alone (SYNC-426.1).
 *
 * A record with its three units is stored as it is merged; one that just became whole and is
 * not stored counts as recorded now, or with `created`, the stamp its record was created
 * with, where that stamp puts it. A tombstone removes the stored repayment. While the record
 * lacks units, nothing is stored for it; a repayment the group stores already, which only
 * this phone had recorded (SYNC-427.2), takes the units the record has and keeps the rest.
 * A record a taken-back event leaves without its three units takes its stored repayment
 * with it (SYNC-426.1).
 */
export async function applyMergedRepayment(
  tx: SqlExecutor,
  groupId: string,
  record: RepaymentRecord,
  previous: SyncRecord | undefined,
  eventMs: number | null,
  created?: SyncStamp,
): Promise<AppliedRepayment> {
  const { id, units } = record;
  const [stored] = await tx.all<Stored>(
    `SELECT date, amountMinor, currency, payer, receiver, trashOrder FROM repayments
     WHERE id = ? AND spaceId = ?`,
    [id, groupId],
  );
  const whole = isWholeRepayment(record);
  if (!stored) {
    if (!whole) return { changed: false, leftTrash: false };
    const { amountMinor, currency, payer, receiver } = units.money!.value;
    const at = eventMs ?? Date.now();
    await tx.run(
      `INSERT INTO repayments (id, spaceId, date, amountMinor, currency, payer, receiver,
         recordedAt, changedAt, addedAfter, trashOrder, deletionSeen)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?8,
         COALESCE(?9, (SELECT id FROM expenses WHERE ?10 ORDER BY rowid DESC LIMIT 1)),
         ${units.trashed!.value ? NEXT_TRASH_ORDER : 'NULL'}, 0)`,
      [
        id,
        groupId,
        units.date!.value,
        amountMinor,
        currency,
        payer,
        receiver,
        at,
        created ? await expenseCreatedBefore(tx, groupId, created) : null,
        // With `created`, only the expense that stamp names, or none.
        created ? 0 : 1,
      ],
    );
    return { changed: true, leftTrash: false };
  }

  const inTrash = stored.trashOrder !== null;
  if (record.deleted || (isWholeRepayment(previous) && !whole)) {
    await tx.run('DELETE FROM repayments WHERE id = ? AND spaceId = ?', [
      id,
      groupId,
    ]);
    return { changed: true, leftTrash: inTrash };
  }

  const date = units.date?.value ?? stored.date;
  const money = units.money?.value ?? stored;
  const trashed = units.trashed?.value ?? inTrash;
  const sameValues =
    date === stored.date &&
    money.amountMinor === stored.amountMinor &&
    money.currency === stored.currency &&
    money.payer === stored.payer &&
    money.receiver === stored.receiver &&
    trashed === inTrash;
  // An event that completes its units counts as a write to it, whatever it changed.
  const completed = whole && !isWholeRepayment(previous);
  if (sameValues && !(completed && eventMs !== null))
    return { changed: false, leftTrash: false };
  await tx.run(
    `UPDATE repayments SET date = ?1, amountMinor = ?2, currency = ?3, payer = ?4, receiver = ?5,
       trashOrder = ${
         trashed === inTrash
           ? 'trashOrder'
           : trashed
             ? NEXT_TRASH_ORDER
             : 'NULL'
       },
       deletionSeen = ${trashed === inTrash ? 'deletionSeen' : '0'},
       changedAt = CASE WHEN ?6 IS NULL THEN changedAt
         ELSE MAX(COALESCE(changedAt, recordedAt), ?6) END
     WHERE id = ?7 AND spaceId = ?8`,
    [
      date,
      money.amountMinor,
      money.currency,
      money.payer,
      money.receiver,
      eventMs,
      id,
      groupId,
    ],
  );
  return { changed: true, leftTrash: inTrash && !trashed };
}

/**
 * Gives the repayments this import moved to the trash, with the expenses it moved there,
 * their places by the stamps of their "in the trash" units: the later one was moved there
 * later (SYNC-389.3). `after` is the last place taken before the import; older entries, other
 * ledgers' included, keep theirs.
 */
export async function orderImportedTrash(
  tx: SqlExecutor,
  groupId: string,
  after: number,
) {
  const moved = (table: string, type: string) =>
    `SELECT '${type}' AS type, t.id,
       json_extract(s.record, '$.units.trashed.stamp.ms') AS ms,
       json_extract(s.record, '$.units.trashed.stamp.counter') AS counter,
       json_extract(s.record, '$.units.trashed.stamp.device') AS device
     FROM ${table} t JOIN sync_records s
       ON s.groupId = t.spaceId AND s.type = '${type}' AND s.id = t.id
     WHERE t.spaceId = ?2 AND t.trashOrder > ?1`;
  // One statement for each table. The places are a permutation of the ones the import took,
  // so the first statement leaves the second the same rows in the same order.
  for (const [table, type] of [
    ['expenses', 'expense'],
    ['repayments', 'repayment'],
  ])
    await tx.run(
      `WITH ordered AS MATERIALIZED (
         SELECT type, id, ?1 + ROW_NUMBER() OVER (ORDER BY ms, counter, device, id) AS place
         FROM (${moved('expenses', 'expense')} UNION ALL ${moved('repayments', 'repayment')})
       ) UPDATE ${table} SET trashOrder = ordered.place FROM ordered
       WHERE ordered.type = '${type}' AND ${table}.id = ordered.id
         AND ${table}.trashOrder <> ordered.place`,
      [after, groupId],
    );
}

/**
 * Makes each repayment the shared ledger stores whose record the local data holds what that
 * record holds (SYNC-440.1): a build from before repayments synced kept a received record
 * beside a stored repayment of the same ID. Units the record lacks keep their stored values, a
 * tombstone deletes the repayment, and one this moves into the trash counts as seen
 * (GROUPS-175.3). It is no change of this phone's: no event, no own money change, no mark.
 * Resolves with whether it changed any.
 * ponytail: reads every repayment record of the ledger at each sync's start; keep a column of
 * settled repayments if that ever shows up in a profile.
 */
export async function settleStoredRepayments(
  tx: SqlExecutor,
  groupId: string,
): Promise<boolean> {
  const rows = await tx.all<{ record: string; outOfTrash: number }>(
    `SELECT s.record, r.trashOrder IS NULL AS outOfTrash
     FROM sync_records s JOIN repayments r ON r.id = s.id AND r.spaceId = s.groupId
     WHERE s.groupId = ? AND s.type = 'repayment'`,
    [groupId],
  );
  let changed = false;
  for (const row of rows) {
    const record = JSON.parse(row.record) as RepaymentRecord;
    // The record as its own previous one: nothing completes it, and a partial one stays.
    const applied = await applyMergedRepayment(
      tx,
      groupId,
      record,
      record,
      lastRepaymentChangeMs(record.units),
    );
    changed = applied.changed || changed;
    if (row.outOfTrash && record.units.trashed?.value)
      await tx.run('UPDATE repayments SET deletionSeen = 1 WHERE id = ?', [
        record.id,
      ]);
  }
  return changed;
}

/**
 * Stores, as the group's repayments, the whole repayment records of the shared ledger that
 * have no stored repayment: those a build from before repayments synced received
 * (SYNC-427.2). Each is stored as a new phone stores a snapshot's (SYNC-389.3): placed within
 * its day by the stamp its record was created with, in the trash by the stamp of that unit,
 * last changed at its latest unit stamp, and seen where it is in the trash (GROUPS-175.3).
 * No event is written and no record changes. Resolves with whether it stored any.
 */
export async function storeReceivedRepayments(
  tx: SqlExecutor,
  groupId: string,
): Promise<boolean> {
  const rows = await tx.all<{ record: string; created: string }>(
    `SELECT s.record, s.created FROM sync_records s
     WHERE s.groupId = ?1 AND s.type = 'repayment'
       AND NOT EXISTS (SELECT 1 FROM repayments r WHERE r.id = s.id)`,
    [groupId],
  );
  const whole = rows
    .map(({ record, created }) => ({
      record: JSON.parse(record) as RepaymentRecord,
      created: JSON.parse(created) as SyncStamp,
    }))
    .filter(({ record }) => isWholeRepayment(record));
  if (whole.length === 0) return false;
  const [before] = await tx.all<{ last: number }>(
    `SELECT ${NEXT_TRASH_ORDER} - 1 AS last`,
  );
  // In the order they were created, as the stamps have it.
  whole.sort((a, b) => compareSyncStamps(a.created, b.created));
  for (const { record, created } of whole)
    await applyMergedRepayment(
      tx,
      groupId,
      record,
      undefined,
      lastRepaymentChangeMs(record.units),
      created,
    );
  await orderImportedTrash(tx, groupId, before.last);
  await tx.run(
    `UPDATE repayments SET deletionSeen = 1
     WHERE id IN (SELECT value FROM json_each(?)) AND trashOrder IS NOT NULL`,
    [JSON.stringify(whole.map(({ record }) => record.id))],
  );
  return true;
}
