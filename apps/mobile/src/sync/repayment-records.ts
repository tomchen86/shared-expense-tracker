import type {
  SyncEvent,
  SyncRecord,
  SyncStamp,
  SyncUnits,
} from '@shared-expense/domain';
import { notifyExpensesChanged } from '../ledger/expenses';
import {
  settleStoredRepayments,
  storeReceivedRepayments,
} from '../ledger/merged-repayment';
import { repaymentMoney } from '../ledger/repayments';
import type { Database, SqlExecutor } from '../storage';
import { notifyApplied } from './apply';
import {
  CONFIRMED_EVENT_IDS,
  SyncEventTooLargeError,
  UNSENT_EVENTS,
  isOnlyAnAccount,
  writeLocalChange,
  type SharedGroup,
} from './records';
import { storedJson } from './stored-json';

// What a sync does for the repayments a shared ledger stores whose records are not whole,
// and for the records that have no stored repayment (SYNC-427.3, SYNC-487.1): the repayments recorded
// or received by a build from before repayments synced, brought in by an older export
// file, or kept through a rejoin (LEDGER-354.4).

type RepaymentRecord = Extract<SyncRecord, { type: 'repayment' }>;

/** The ledger as a sync may write to it: not once it is a read-only copy (SYNC-302.1). */
const readSyncing = (tx: SqlExecutor, groupId: string) =>
  tx.all<{ groupId: string; device: string; waitsForUpdate: number }>(
    `SELECT groupId, device, waitsForUpdate FROM sync_groups
     WHERE groupId = ? AND readOnly IS NULL`,
    [groupId],
  );

/**
 * Before a sync's first request: stores the whole repayment records that have no stored
 * repayment as the group's repayments (SYNC-487.1), and makes each stored repayment that has
 * a record what its record holds (SYNC-440.1), in one transaction, and tells the screens.
 * `guard` throws inside the transaction when the sync may no longer write.
 */
export async function storeOlderRepayments(
  database: Database,
  groupId: string,
  guard: () => void,
) {
  const stored = await database.transaction(async (tx) => {
    guard();
    let any = false;
    for (const ledger of await readSyncing(tx, groupId)) {
      const settled = await settleStoredRepayments(tx, ledger.groupId);
      any = (await storeReceivedRepayments(tx, ledger.groupId)) || settled;
    }
    return any;
  });
  if (stored) notifyApplied(database, groupId);
}

/**
 * Writes one event for each repayment the ledger stores whose record lacks units and has no
 * tombstone, in the order they were recorded: only the units the record lacks, with the
 * stored values, none with a base, under one new stamp each (SYNC-427.3). One with no record
 * at all gets its first event. One whose event would be too large gets none, and stays on this
 * phone only (SYNC-439.3). The stored repayments stay as they are, the time of their last
 * change too. Resolves with whether it wrote any.
 */
export async function writeMissingRepaymentUnits(
  tx: SqlExecutor,
  group: SharedGroup,
): Promise<boolean> {
  const rows = (
    await tx.all<{
      id: string;
      date: string;
      amountMinor: number;
      currency: string;
      payer: string;
      receiver: string;
      trashed: number;
      record: string | null;
    }>(
      `SELECT r.id, r.date, r.amountMinor, r.currency, r.payer, r.receiver,
         r.trashOrder IS NOT NULL AS trashed, s.record
       FROM repayments r LEFT JOIN sync_records s
         ON s.groupId = r.spaceId AND s.type = 'repayment' AND s.id = r.id
       WHERE r.spaceId = ? ORDER BY r.rowid`,
      [group.groupId],
    )
  ).filter(({ record }) => storedJson(record, 'deleted') == null);
  let wrote = false;
  for (const row of rows) {
    const held: Record<string, unknown> =
      row.record === null
        ? {}
        : (JSON.parse(row.record) as RepaymentRecord).units;
    const values = {
      date: row.date,
      money: repaymentMoney(row),
      trashed: row.trashed === 1,
    };
    const missing: Partial<SyncUnits['repayment']> = Object.fromEntries(
      Object.entries(values).filter(([unit]) => !(unit in held)),
    );
    // Nothing for a record that has its three units: also one the download just completed.
    if (Object.keys(missing).length === 0) continue;
    try {
      await writeLocalChange(tx, group, 'repayment', row.id, missing);
    } catch (error) {
      // Nothing of it is written, and it is tried again at every sync.
      if (error instanceof SyncEventTooLargeError) continue;
      throw error;
    }
    wrote = true;
  }
  return wrote;
}

/**
 * Once a sync's first download has run to its end and been applied, before its upload: writes
 * the events of writeMissingRepaymentUnits in one transaction (SYNC-427.3). Only then, since
 * the API may hold events of such a repayment, which the download has made its record.
 * `stopped` says that the download stopped before the last event the API has, at an event
 * the phone could not read or for a key it lacks; a ledger that waits for an update of the
 * app stopped the same way. Then nothing is written: such an event may hold these units.
 */
export async function sendMissingRepaymentUnits(
  database: Database,
  groupId: string,
  guard: () => void,
  stopped: boolean,
) {
  const wrote = await database.transaction(async (tx) => {
    guard();
    let any = false;
    for (const ledger of await readSyncing(tx, groupId))
      any =
        !stopped &&
        !ledger.waitsForUpdate &&
        (await writeMissingRepaymentUnits(tx, ledger));
    return any;
  });
  // Their rows show that they are not sent yet (LEDGER-388.1).
  if (wrote) notifyExpensesChanged(database);
}

const sameStamp = (a: SyncStamp, b: SyncStamp) =>
  a.ms === b.ms && a.counter === b.counter && a.device === b.device;

/**
 * How many of the unsent events of the read-only copy `groupId` are lost when a snapshot
 * replaces the copy (SHARING-226.6): all of them but those that carry only a member's
 * account, and those of a repayment that was never sent, which the rejoin keeps whole and
 * sends later (LEDGER-354.4). A repayment was never sent while it is still stored, every
 * unit of its record has the stamp of one of its unsent events, the record was not there
 * when the group became a shared ledger, nothing was ever received for it, and no event of
 * it waits for the page that confirms its upload.
 */
export async function countUnsentLost(
  database: SqlExecutor,
  groupId: string,
): Promise<number> {
  const unsent = (
    await database.all<{ content: string }>(
      `SELECT content FROM ${UNSENT_EVENTS} WHERE groupId = ?`,
      [groupId],
    )
  ).filter(({ content }) => !isOnlyAnAccount(content));
  // The repayments an event names that the API has while its page is still to come, each
  // event read as it was sent (storedJson), never by the statement.
  const uploaded = new Set(
    (
      await database.all<{ content: string }>(
        `SELECT content FROM sync_outbox
         WHERE groupId = ? AND id IN (${CONFIRMED_EVENT_IDS})`,
        [groupId],
      )
    )
      .filter(({ content }) => storedJson(content, 'type') === 'repayment')
      .map(({ content }) => storedJson(content, 'id')),
  );
  // What nothing of was ever received: a record this phone wrote first, with no received
  // result beside it (readReceived), and no upload of it that the API has confirmed.
  const unreceived = (
    await database.all<{ id: string; record: string }>(
      `SELECT s.id, s.record FROM sync_records s
       JOIN sync_received r ON r.groupId = s.groupId AND r.type = s.type AND r.id = s.id
       WHERE s.groupId = ? AND s.type = 'repayment' AND s.seeded = 0 AND r.state IS NULL
         AND EXISTS (SELECT 1 FROM repayments WHERE id = s.id AND spaceId = s.groupId)`,
      [groupId],
    )
  ).filter(({ id }) => !uploaded.has(id));
  const events = unsent.map(({ content }) => JSON.parse(content) as SyncEvent);
  const neverSent = new Set(
    unreceived
      .filter(({ id, record }) => {
        const { deleted, units } = JSON.parse(record) as RepaymentRecord;
        const stamps = events
          .filter((event) => event.type === 'repayment' && event.id === id)
          .map((event) => event.stamp);
        return (
          !deleted &&
          Object.values(units).every((unit) =>
            stamps.some((stamp) => sameStamp(stamp, unit.stamp)),
          )
        );
      })
      .map(({ id }) => id),
  );
  return events.filter(
    (event) => !(event.type === 'repayment' && neverSent.has(event.id)),
  ).length;
}
