import { compareSyncStamps, type SyncStamp } from '@shared-expense/domain';
import type { SqlExecutor } from '../storage';
import { storedJson } from './stored-json';

// The repayments a shared ledger or a read-only copy stores that its group does not have
// whole (docs/specs/backup/spec.md, BACKUP-11.4). A sync writes the units the group lacks
// as events and sends them (SYNC-427.2), and a rejoin keeps such a repayment and sends them
// later (LEDGER-354.4); an import that replaces the phone's data loses them instead.

/** A repayment's units (SYNC-380.1). */
const UNITS = ['date', 'money', 'trashed'] as const;

/**
 * A repayment `r` as its row stores it: its group and ID, who paid and received, the amount,
 * the currency, the date, and whether it is in the trash, as one text that is the same in
 * every database that stores the same repayment. Each value is written as SQL writes it, so
 * a value of an export file that is no text makes no query fail.
 */
export const STORED_REPAYMENT = `(${[
  'r.spaceId',
  'r.id',
  'r.payer',
  'r.receiver',
  'r.amountMinor',
  'r.currency',
  'r.date',
  'r.trashOrder IS NOT NULL',
]
  .map((value) => `quote(${value})`)
  .join(" || ',' || ")})`;

/** A stored repayment that its group does not have whole. */
export interface UnsentRepayment {
  id: string;
  groupId: string;
  /** What the phone stores of it (STORED_REPAYMENT). */
  stored: string;
  /** Whether its group is a read-only copy on this phone, not a shared ledger the phone is in. */
  inCopy: boolean;
  /** Whether an event of this phone that is not sent yet points at it. */
  waiting: boolean;
}

/** An event of this phone that changes a repayment, as its outbox row holds it. */
interface OwnEvent {
  groupId: string;
  id: string;
  stamp: SyncStamp;
  units: Record<string, { base?: SyncStamp }>;
  /** Whether the API has it and the page that carries it is still to come (SYNC-161.1). */
  uploaded: boolean;
}

/**
 * Whether only events that still wait to be sent ever wrote the unit that has `stamp` in the
 * record. The waiting event that gave it that stamp is then based on nothing, or on the
 * stamp another waiting event gave it, and so on back to one that is based on nothing: an
 * event bases a unit on the stamp it replaces (SYNC-23.5). A stamp no waiting event gave is
 * one the group has: of an event that was sent or received, of a snapshot, or of the moment
 * the group became a shared ledger (SYNC-420.1).
 */
function onlyWaitingWrote(
  unit: string,
  stamp: SyncStamp,
  waiting: readonly OwnEvent[],
): boolean {
  const event = waiting.find(
    (candidate) =>
      unit in candidate.units &&
      compareSyncStamps(candidate.stamp, stamp) === 0,
  );
  if (!event) return false;
  const { base } = event.units[unit];
  // Each event is followed once, so events that base on each other in a circle end too.
  return (
    !base ||
    onlyWaitingWrote(
      unit,
      base,
      waiting.filter((candidate) => candidate !== event),
    )
  );
}

/**
 * The repayments of the phone's shared ledgers and read-only copies that their group does
 * not have whole (BACKUP-11.4), those in the trash too, in the order they were recorded.
 * Such a repayment is stored, has no deletion record, and its group lacks at least one of
 * its units: one the phone's data records nothing for (SYNC-427.2; with no record, all
 * three), or one that only events still waiting to be sent ever wrote. A unit is the
 * group's as well when the result of what the phone received holds it, or when an event of
 * this phone that the API already has carries it.
 */
export async function listUnsentRepayments(
  database: SqlExecutor,
): Promise<UnsentRepayment[]> {
  // Each event as it is sent: the code reads into its text (storedJson), never the
  // statement. A repayment's own event is one of that type whose units are an object.
  const events: OwnEvent[] = (
    await database.all<{ groupId: string; content: string; uploaded: number }>(
      `SELECT o.groupId, o.content,
         u.eventId IS NOT NULL AND u.resendPosition IS NULL AS uploaded
       FROM sync_outbox o LEFT JOIN sync_uploaded_events u ON u.eventId = o.id`,
    )
  ).flatMap(({ groupId, content, uploaded }) => {
    const units = storedJson(content, 'units');
    return storedJson(content, 'type') === 'repayment' &&
      typeof units === 'object' &&
      units !== null &&
      !Array.isArray(units)
      ? [
          {
            groupId,
            id: storedJson(content, 'id') as string,
            stamp: storedJson(content, 'stamp') as SyncStamp,
            units: units as OwnEvent['units'],
            uploaded: uploaded === 1,
          },
        ]
      : [];
  });
  // With no row of what was received, nothing the phone wrote separates the record from
  // it (readReceived), and then no event of the phone gave the record a stamp.
  // The record and the result of what was received as stored: the code reads into them
  // (storedJson), never the statement. One that is no JSON holds no unit and no deletion.
  const rows = (
    await database.all<{
      id: string;
      groupId: string;
      stored: string;
      inCopy: number;
      record: string | null;
      state: string | null;
    }>(
      `SELECT r.id, r.spaceId AS groupId, ${STORED_REPAYMENT} AS stored,
         g.readOnly IS NOT NULL AS inCopy, s.record, v.state
       FROM repayments r JOIN sync_groups g ON g.groupId = r.spaceId
       LEFT JOIN sync_records s
         ON s.groupId = r.spaceId AND s.type = 'repayment' AND s.id = r.id
       LEFT JOIN sync_received v
         ON v.groupId = r.spaceId AND v.type = 'repayment' AND v.id = r.id
       ORDER BY r.rowid`,
    )
  ).filter(({ record }) => storedJson(record, 'deleted') == null);
  return rows.flatMap(({ record, state, inCopy, ...repayment }) => {
    const own = events.filter(
      (event) =>
        event.groupId === repayment.groupId && event.id === repayment.id,
    );
    const waiting = own.filter((event) => !event.uploaded);
    const units: Record<string, { stamp: SyncStamp }> = {
      ...(storedJson(record, 'units') as object),
    };
    const theirs = { ...(storedJson(state, 'record', 'units') as object) };
    const lacksOne = UNITS.some((unit) => {
      if (!(unit in units)) return true;
      if (
        unit in theirs ||
        own.some((event) => event.uploaded && unit in event.units)
      )
        return false;
      return onlyWaitingWrote(unit, units[unit].stamp, waiting);
    });
    return lacksOne
      ? [{ ...repayment, inCopy: inCopy === 1, waiting: waiting.length > 0 }]
      : [];
  });
}
