import {
  compareSyncStamps,
  nextSyncStamp,
  sameSyncUnitValue,
  type SyncRecord,
  type SyncEvent,
  type SyncStamp,
} from '@shared-expense/domain';
import type { SqlExecutor, SqlValue } from '../storage';
import {
  RETAINED_EVENTS,
  UNSENT_EVENTS,
  isReceivedRecord,
  mergeRecordEvent,
  readReceived,
  readSyncRecord,
  storeSyncRecord,
} from './records';

export interface Unsent {
  position: number;
  sendPosition: number;
  id: string;
  groupId: string;
  content: string;
  event: SyncEvent;
  sent: number;
  held: number;
  skipped: number;
  kept: number;
  earlierMs: number | null;
  earlierCounter: number | null;
  fixedBases: string;
}

export type Change = { base?: SyncStamp };

export const keyOf = ({ ms, counter, device }: SyncStamp) =>
  `${ms}/${counter}/${encodeURIComponent(device)}`;

export const recordOf = ({
  groupId,
  event,
}: {
  groupId: string;
  event: SyncEvent;
}) => `${groupId}/${event.type}/${event.id}`;

export const unitNames = (event: SyncEvent) =>
  'units' in event ? Object.keys(event.units) : ['deleted'];

/** Read in write order. Only reconciliation also needs confirmations ahead of the cursor. */
export async function readOutbox(
  tx: SqlExecutor,
  where: string,
  parameters: readonly SqlValue[] = [],
  source: typeof UNSENT_EVENTS | typeof RETAINED_EVENTS = UNSENT_EVENTS,
): Promise<Unsent[]> {
  const rows = await tx.all<Omit<Unsent, 'event'>>(
    `SELECT position, sendPosition, id, groupId, content, held, kept,
       (sent OR id IN (SELECT eventId FROM sync_uploaded_events)) AS sent,
       writtenAtCursor < (SELECT skippedThrough FROM sync_groups WHERE groupId = o.groupId) AS skipped,
       earlierMs, earlierCounter, fixedBases
     FROM ${source} o
     ${where} ORDER BY position`,
    parameters,
  );
  return rows.map((row) => ({
    ...row,
    event: JSON.parse(row.content) as SyncEvent,
  }));
}

const later = (a: SyncStamp | undefined, b: SyncStamp | undefined) =>
  a && b ? (compareSyncStamps(a, b) > 0 ? a : b) : (a ?? b);

function earlier(row: Unsent) {
  if (row.earlierMs !== null)
    return {
      ms: row.earlierMs,
      counter: row.earlierCounter!,
      device: row.event.stamp.device,
    };
}

/** Only a shared unit carries the order forward, never another record's high stamp. */
function overlaps() {
  const preceding = new Map<string, SyncStamp>();
  return (row: Unsent, stamp?: SyncStamp) => {
    let highest = earlier(row);
    for (const name of unitNames(row.event)) {
      const unit = `${recordOf(row)}/${name}`;
      const previous = preceding.get(unit);
      highest = later(highest, previous);
      if (stamp) preceding.set(unit, later(previous, stamp)!);
    }
    return highest;
  };
}

async function remember(tx: SqlExecutor, row: Unsent, stamp: SyncStamp) {
  await tx.run(
    'UPDATE sync_outbox SET earlierMs = ?, earlierCounter = ? WHERE position = ?',
    [stamp.ms, stamp.counter, row.position],
  );
}

/** Record the dependency on the later write. The original can be confirmed and
 * leave the queue before the download establishes absence (SYNC-479.1, SYNC-481.1). */
export async function rememberOriginals(
  tx: SqlExecutor,
  rows: readonly Unsent[],
  recovered: ReadonlyMap<string, SyncStamp>,
) {
  const visit = overlaps();
  for (const row of rows) {
    const stamp = visit(row, recovered.get(row.id));
    if (stamp && !row.sent && !row.kept && !recovered.has(row.id))
      await remember(tx, row, stamp);
  }
}

export const MOST_AHEAD_MS = 300_000;

/** The next free stamp after the overtaking versions and the bases of this save.
 * No wrapping and no shortening a stamp outside the permitted window. */
function nextFree(
  row: Unsent,
  after: SyncStamp,
  replacements: ReadonlyMap<string, SyncStamp>,
  occupied: ReadonlySet<string>,
  nowMs: number,
) {
  let seen = after;
  const { event } = row;
  if ('units' in event) {
    for (const [name, { base }] of Object.entries<Change>(event.units)) {
      if (!base) continue;
      const changed =
        !row.fixedBases.split(',').includes(name) &&
        replacements.get(`${recordOf(row)}/${name}/${keyOf(base)}`);
      seen = later(seen, changed || base)!;
    }
  }
  while (seen.ms - nowMs <= MOST_AHEAD_MS) {
    if (
      seen.counter === Number.MAX_SAFE_INTEGER &&
      seen.ms === Number.MAX_SAFE_INTEGER
    )
      return;
    seen = nextSyncStamp({ seen, nowMs: seen.ms, device: event.stamp.device });
    if (!occupied.has(keyOf(seen)) && seen.ms - nowMs <= MOST_AHEAD_MS)
      return seen;
  }
}

/** One stamp per save. Plan before writing so that a displaced later write can
 * give up its counter in the very same pass (SYNC-479.1). */
export function planOrder(
  rows: readonly Unsent[],
  occupied: Set<string>,
  nowMs: number,
  complete: boolean,
) {
  const visit = overlaps();
  const renames = new Map<number, SyncStamp>();
  const replacements = new Map<string, SyncStamp>();
  const waiting = new Map<Unsent, SyncStamp>();
  for (const row of rows) {
    if (row.sent || row.kept) continue;
    const after = visit(row);
    if (!after || compareSyncStamps(after, row.event.stamp) < 0) continue;
    if (row.skipped && complete) continue;
    const stamp =
      complete && nextFree(row, after, replacements, occupied, nowMs);
    if (!stamp) {
      waiting.set(row, after);
      continue;
    }
    visit(row, stamp);
    renames.set(row.position, stamp);
    occupied.add(keyOf(stamp));
    for (const name of unitNames(row.event))
      replacements.set(
        `${recordOf(row)}/${name}/${keyOf(row.event.stamp)}`,
        stamp,
      );
  }
  return { renames, waiting };
}

/**
 * Assign in write order, but resolve clashes from the lowest stamp up.
 * Skipping a lower counter can push a different save past the holder of
 * a higher counter, freeing that counter even for the first save.
 *
 * At the clock limit a write may have to wait and keep its old stamp.
 * If this exposes a lower clash, reconsider all higher reservations. Each
 * pass adds the first differing reservation in ascending stamp order, so
 * no set of reservations can recur. Only outbox stamps can clash.
 */
export function avoidCollisions(
  rows: readonly Unsent[],
  occupied: ReadonlySet<string>,
  nowMs: number,
) {
  let reserved: SyncStamp[] = [];
  for (;;) {
    const taken = new Set(occupied);
    for (const stamp of reserved) taken.add(keyOf(stamp));
    const plan = planOrder(rows, taken, nowMs, true);
    const staying = new Set(
      rows
        .filter((row) => !plan.renames.has(row.position))
        .map((row) => keyOf(row.event.stamp)),
    );
    const clash = [...plan.renames.values()]
      .filter((stamp) => staying.has(keyOf(stamp)))
      .sort(compareSyncStamps)[0];
    if (!clash) return plan;
    reserved = reserved.filter((stamp) => compareSyncStamps(stamp, clash) < 0);
    reserved.push(clash);
  }
}

export async function waitingSuffix(
  tx: SqlExecutor,
  waiting: ReadonlyMap<Unsent, SyncStamp>,
) {
  let first: number | undefined;
  for (const [row, stamp] of waiting) {
    if (row.earlierMs !== stamp.ms || row.earlierCounter !== stamp.counter)
      await remember(tx, row, stamp);
    if (!row.held) first ??= row.sendPosition;
  }
  return first;
}

// The event that won can be from an earlier page. A later unrelated edit
// still waiting in the queue does not give the change its time.
function changedAt(previous: SyncRecord, record: SyncRecord) {
  const before: Record<string, { value: unknown }> = previous.units;
  let ms = record.deleted?.ms ?? 0;
  for (const [name, unit] of Object.entries<{
    stamp: SyncStamp;
    value: unknown;
  }>(record.units)) {
    if (
      !before[name] ||
      !sameSyncUnitValue(name, before[name].value, unit.value)
    )
      ms = Math.max(ms, unit.stamp.ms);
  }
  return ms;
}

/**
 * The result of received changes survives a page boundary in sync_received.
 * Merge the outbox into it again at the final stamps, including confirmed
 * writes still ahead of the cursor. A stamp substitution on the current
 * winner alone could lose an earlier page's winner or deletion (SYNC-92.3).
 */
export async function settledRecords(
  tx: SqlExecutor,
  groupId: string,
  changed: ReadonlySet<string>,
  reason: 'clock' | 'page' = 'page',
) {
  const results = [];
  if (changed.size > 0) {
    const pending = await tx.all<{ content: string }>(
      'SELECT content FROM sync_outbox WHERE groupId = ? ORDER BY position',
      [groupId],
    );
    const events = new Map<string, SyncEvent[]>();
    for (const { content } of pending) {
      const event = JSON.parse(content) as SyncEvent;
      const key = recordOf({ groupId, event });
      if (!changed.has(key)) continue;
      const writes = events.get(key) ?? [];
      writes.push(event);
      events.set(key, writes);
    }
    for (const writes of events.values()) {
      const { type, id } = writes[0];
      const received = await readReceived(tx, groupId, { type, id });
      if (
        !received ||
        (received.state && !isReceivedRecord(received.state, writes[0]))
      )
        continue;
      let settled = received.state;
      for (const event of writes) settled = mergeRecordEvent(settled, event);
      const { record, created } = settled!;
      const previous = (await readSyncRecord(tx, groupId, type, id))!.record;
      const { changes } = await storeSyncRecord(tx, groupId, record, created);
      // A plain clock rename has already handled stamp-only changes and
      // their notifications. Project only the records replay changed.
      if (reason === 'clock' && !changes) continue;
      results.push({ record, previous, ms: changedAt(previous, record) });
    }
  }
  return results;
}
