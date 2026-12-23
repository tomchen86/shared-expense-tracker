import {
  compareSyncStamps,
  nextSyncStamp,
  type SyncEvent,
  type SyncRecord,
  type SyncStamp,
} from '@shared-expense/domain';
import { readCorrectedTime } from '../sharing/device-identity';
import type { SqlExecutor } from '../storage';
import { applyReceivedEvents } from './apply';
import { renameOwnMoney } from './own-money';
import { renameOwnRepaymentMoney } from './own-repayment-money';
import { rejudgeMoney } from './pending-money';
import { orderSyncedRows } from './positions';
import {
  CONFIRMED_EVENT_IDS,
  RETAINED_EVENTS,
  isReceivedRecord,
  latestStamp,
  readSyncRecord,
  saveLatestStamp,
  storeSyncRecord,
  type StoredRecord,
} from './records';
import {
  MOST_AHEAD_MS,
  avoidCollisions,
  keyOf,
  planOrder,
  readOutbox,
  recordOf,
  rememberOriginals,
  settledRecords,
  unitNames,
  waitingSuffix,
  type Change,
  type Unsent,
} from './write-order';
import { storedJson } from './stored-json';

// The checks of an unsent event's stamp (ADR-0016, ADR-0027). A stamp more than 5 minutes
// ahead of the corrected time is replaced before any other phone sees it, wherever the
// local data holds it: in the event, in the record it changed, as the base of later
// unsent events, and in the phone's own money change of the expense (ADR-0029) or of the
// repayment (SYNC-424.2).
// Everything here runs inside the caller's transaction, and resolves with
// the shared ledgers whose member order, category order or duplicate marks may have changed.

const ACTIVE =
  'WHERE groupId IN (SELECT groupId FROM sync_groups WHERE readOnly IS NULL)';

const placeholders = (values: readonly unknown[]) =>
  values.map(() => '?').join(', ');

/**
 * Where an event's stamp stands in the local data, as `record/unit/stamp`: each unit it
 * changed, and the record's creation (the unit `''`). Two events of a record can share a
 * stamp, and each stands only for its own units (SYNC-411.4).
 */
function placesOf(row: Unsent): string[] {
  const record = recordOf(row);
  const old = keyOf(row.event.stamp);
  const names = unitNames(row.event);
  // An event that gives an expense only its store never created the record: it can
  // share the stamp of the event that did (SYNC-411.4).
  if (names.length !== 1 || names[0] !== 'store') names.push('');
  return names.map((name) => `${record}/${name}/${old}`);
}

/**
 * The latest of the stamps left (SYNC-85.3): those the records of every shared ledger
 * hold, and the stamps and bases of the unsent events, without the ones being replaced:
 * the `replaced` events' own stamps, and their places (`placesOf`).
 */
async function latestStampLeft(
  tx: SqlExecutor,
  unsent: readonly Unsent[],
  replaced: readonly Unsent[],
  occupied?: Set<string>,
) {
  const places = new Set(replaced.flatMap(placesOf));
  const positions = new Set(replaced.map(({ position }) => position));
  let latest: SyncStamp | undefined;
  const hold = (stamp: SyncStamp | undefined, place?: string) => {
    if (!stamp || (place && places.has(`${place}/${keyOf(stamp)}`))) return;
    occupied?.add(keyOf(stamp));
    if (!latest || compareSyncStamps(stamp, latest) > 0) latest = stamp;
  };
  const holdRecord = (
    place: string,
    created: SyncStamp | undefined,
    record: SyncRecord | undefined,
  ) => {
    hold(created, `${place}/`);
    if (!record) return;
    hold(record.deleted, `${place}/deleted`);
    Object.entries<{ stamp: SyncStamp }>(record.units).forEach(([name, unit]) =>
      hold(unit.stamp, `${place}/${name}`),
    );
  };
  // Read both results at the same place. The merged record can contain
  // the very write being replaced. A received version (including one
  // from a snapshot) is independent, even on a tie: a matching event ID
  // would already have taken the write out of the clock check.
  const records = await tx.all<{
    place: string;
    id: string;
    type: SyncRecord['type'];
    created: string;
    record: string;
    state: string | null;
  }>(
    `SELECT groupId || '/' || type || '/' || id AS place, type, id, created, record, state
     FROM sync_records JOIN sync_groups USING (groupId)
     LEFT JOIN sync_received USING (groupId, type, id)
     WHERE readOnly IS NULL`,
  );
  for (const row of records) {
    holdRecord(row.place, JSON.parse(row.created), JSON.parse(row.record));
    // Only a result identifying a record holds independent versions.
    // Bare stamps from an import are references at the row's place.
    const received = storedJson(row.state) as StoredRecord | undefined;
    holdRecord(
      isReceivedRecord(received, row) ? '' : row.place,
      received?.created,
      received?.record,
    );
  }
  for (const row of unsent) {
    const { event } = row;
    if (!positions.has(row.position)) hold(event.stamp);
    if ('units' in event)
      Object.entries<Change>(event.units).forEach(([name, change]) =>
        hold(
          change.base,
          row.sent || row.fixedBases.split(',').includes(name)
            ? undefined
            : `${recordOf(row)}/${name}`,
        ),
      );
  }
  return latest;
}

/**
 * Gives the unsent events at the positions in `renames` the stamp given there, and writes
 * that stamp wherever the local data holds the old one. All at once: a new stamp can be
 * the stamp another of these events had.
 */
async function rename(
  tx: SqlExecutor,
  unsent: readonly Unsent[],
  renames: ReadonlyMap<number, SyncStamp>,
  reason: 'clock' | 'settlement',
  originals?: ReadonlyMap<string, SyncEvent>,
): Promise<Set<string>> {
  // The new stamp of each place an event's stamp stands (`placesOf`).
  const to = new Map<string, SyncStamp>();
  const records = new Map<string, Unsent>();
  const money = new Map<string, Unsent>();
  for (const row of unsent) {
    if ('units' in row.event && 'money' in row.event.units)
      money.set(recordOf(row), row);
    const stamp = renames.get(row.position);
    if (!stamp) continue;
    for (const place of placesOf(row)) to.set(place, stamp);
    records.set(recordOf(row), row);
  }
  const renamed =
    (record: string, name: string) =>
    (stamp: SyncStamp): SyncStamp =>
      to.get(`${record}/${name}/${keyOf(stamp)}`) ?? stamp;

  const moved = new Set<string>();
  const toOrder = new Map<string, [string, 'member' | 'category']>();
  for (const [key, { groupId, event }] of records) {
    const stored = await readSyncRecord(tx, groupId, event.type, event.id);
    // An event's record is stored with it.
    if (!stored) continue;
    const { record } = stored;
    const created = renamed(key, '')(stored.created);
    const units = Object.fromEntries(
      Object.entries<{ stamp: SyncStamp }>(record.units).map(([name, unit]) => [
        name,
        { ...unit, stamp: renamed(key, name)(unit.stamp) },
      ]),
    );
    await storeSyncRecord(
      tx,
      groupId,
      {
        ...record,
        ...(record.deleted && {
          deleted: renamed(key, 'deleted')(record.deleted),
        }),
        units,
      } as SyncRecord,
      created,
    );
    // Only the last local money write can be the user's own change. An earlier
    // version may temporarily share its stamp (SYNC-484.1).
    const own = money.get(key);
    if (own && renames.has(own.position)) {
      // A clock check moves the own stamp but does not settle a comparison
      // with a recovered version (SYNC-130.2, SYNC-424.2, SYNC-484.1).
      const overridden =
        reason === 'clock'
          ? null
          : await rejudgeMoney(tx, own.position, renames.get(own.position)!);
      const update =
        event.type === 'expense' ? renameOwnMoney : renameOwnRepaymentMoney;
      await update(tx, event.id, renamed(key, 'money'), overridden);
    }
    if (event.type === 'expense' || event.type === 'repayment')
      moved.add(groupId);
    if (event.type === 'member' || event.type === 'category')
      toOrder.set(`${groupId}/${event.type}`, [groupId, event.type]);
  }

  for (const row of unsent) {
    const { event } = row;
    const original = originals?.get(row.id);
    // A request that might already be stored keeps its bases. A downloaded
    // copy supplies its own bases, even when its stamp did not change.
    if (row.sent && !renames.has(row.position)) continue;
    const fixed = new Set(row.fixedBases.split(',').filter(Boolean));
    const content = JSON.stringify(
      original ?? {
        ...event,
        stamp: renames.get(row.position) ?? event.stamp,
        ...('units' in event && {
          units: Object.fromEntries(
            Object.entries<Change>(event.units).map(([name, change]) => {
              if (!change.base || fixed.has(name)) return [name, change];
              const base = renamed(recordOf(row), name)(change.base);
              if (originals && base !== change.base) fixed.add(name);
              return [name, { ...change, base }];
            }),
          ),
        }),
      },
    );
    const fixedBases = [...fixed].join(',');
    if (content !== row.content || fixedBases !== row.fixedBases)
      await tx.run(
        'UPDATE sync_outbox SET content = ?, fixedBases = ? WHERE position = ?',
        [content, fixedBases, row.position],
      );
  }

  // A category's place follows the stamp it was created with, and a member's the stamp
  // of its last removal or return.
  for (const [groupId, type] of toOrder.values())
    if (await orderSyncedRows(tx, groupId, type)) moved.add(groupId);
  return moved;
}

/**
 * Replaces the stamp of each of `rows` that is more than 5 minutes ahead of the corrected
 * time (SYNC-85.3). Each replaced event takes a stamp of its own device with counter 0, a
 * millisecond after the one before it, in the order the events were written: the first at
 * the corrected time, or a millisecond after the latest stamp left when that one is not
 * earlier. A new stamp can have more digits, for which the event and each unit based
 * on it reserve room at save (SYNC-27.3). The phone's latest stamp becomes the last one given.
 */
async function replaceStampsAhead(
  tx: SqlExecutor,
  rows: readonly Unsent[],
  nowMs: number,
): Promise<Set<string>> {
  const ahead = new Set(
    rows
      .filter(({ event }) => event.stamp.ms - nowMs > MOST_AHEAD_MS)
      .map(({ position }) => position),
  );
  if (ahead.size === 0) return new Set();

  const unsent = await readOutbox(tx, ACTIVE);
  // A definitive refusal cleared this attempt for just these writes. Their
  // bases follow one another even while the retry is marked in flight.
  const mutable = new Set(rows.map((row) => row.position));
  for (const row of unsent) if (mutable.has(row.position)) row.sent = 0;
  const replaced = unsent.filter(({ position }) => ahead.has(position));
  const left = await latestStampLeft(tx, unsent, replaced);
  const firstMs = left && left.ms >= nowMs ? left.ms + 1 : nowMs;
  const renames = new Map<number, SyncStamp>(
    replaced.map(({ position, event }, index) => [
      position,
      { ms: firstMs + index, counter: 0, device: event.stamp.device },
    ]),
  );
  await saveLatestStamp(tx, renames.get(replaced.at(-1)!.position)!);
  const moved = await rename(tx, unsent, renames, 'clock');
  // The winner can change even if it was tied at the old stamp. Replay
  // at the checked stamps before the next page, upload or snapshot can
  // see this ledger (SYNC-85.3, SYNC-87.2, SYNC-92.3).
  const changed = new Set(replaced.map(recordOf));
  for (const groupId of new Set(replaced.map((row) => row.groupId))) {
    const projected = await applyReceivedEvents(
      tx,
      groupId,
      [],
      new Set(),
      () => settledRecords(tx, groupId, changed, 'clock'),
    );
    if (projected) moved.add(groupId);
  }
  return moved;
}

/**
 * Takes `count` stamps, one after another, for events of `device` that go to the API
 * without ever being unsent events: those of an approval and of a rotation of the group
 * key (SHARING-196.2, SHARING-271.1). The phone's
 * latest stamp becomes the last of them at once, so no later change gets one of them.
 * They are checked as an unsent event's stamp is: when they are more than 5 minutes ahead
 * of the corrected time, they are replaced as SYNC-85.3 replaces those.
 */
export async function takeCheckedStamps(
  tx: SqlExecutor,
  device: string,
  count: number,
): Promise<SyncStamp[]> {
  const nowMs = await readCorrectedTime(tx);
  let stamps: SyncStamp[] = [];
  let seen = await latestStamp(tx);
  for (let taken = 0; taken < count; taken += 1) {
    seen = nextSyncStamp({ seen, nowMs, device });
    stamps.push(seen);
  }
  if (stamps.some(({ ms }) => ms - nowMs > MOST_AHEAD_MS)) {
    const left = await latestStampLeft(tx, await readOutbox(tx, ACTIVE), []);
    const firstMs = left && left.ms >= nowMs ? left.ms + 1 : nowMs;
    stamps = stamps.map((_, index) => ({
      ms: firstMs + index,
      counter: 0,
      device,
    }));
  }
  await saveLatestStamp(tx, stamps[count - 1]);
  return stamps;
}

/**
 * Checks the stamp of every unsent event of this phone that has not been checked, those
 * of its other shared ledgers too, and marks them checked (SYNC-84.2).
 */
export async function checkUnsentStamps(
  tx: SqlExecutor,
  nowMs?: number,
): Promise<Set<string>> {
  const unchecked = await readOutbox(tx, ACTIVE + ' AND checked = 0');
  if (unchecked.length === 0) return new Set();
  const moved = await replaceStampsAhead(
    tx,
    unchecked,
    nowMs ?? (await readCorrectedTime(tx)),
  );
  await tx.run(
    `UPDATE sync_outbox SET checked = 1 WHERE checked = 0 AND id NOT IN (${CONFIRMED_EVENT_IDS})
      AND groupId IN (SELECT groupId FROM sync_groups WHERE readOnly IS NULL)`,
  );
  return moved;
}

/** First sharing uses one corrected time for the check and every initial record (SYNC-20.2). */
export async function prepareFirstShare(tx: SqlExecutor, nowMs: number) {
  const moved = await checkUnsentStamps(tx, nowMs);
  let seen = await latestStamp(tx);
  // Decide before incrementing, even when the cached counter and time
  // have both reached their maximum.
  if (
    seen &&
    seen.ms - nowMs + Number(seen.counter === Number.MAX_SAFE_INTEGER) >
      MOST_AHEAD_MS
  )
    seen = await latestStampLeft(tx, await readOutbox(tx, ACTIVE), []);
  return { moved, seen };
}

/**
 * Checks again the stamps of the unsent events with these IDs, checked or not: the events
 * of an upload the API refused for its clock (SYNC-87.2).
 */
export async function recheckStamps(
  tx: SqlExecutor,
  ids: readonly string[],
): Promise<Set<string>> {
  return replaceStampsAhead(
    tx,
    await readOutbox(tx, `WHERE id IN (${placeholders(ids)})`, ids),
    await readCorrectedTime(tx),
  );
}

/**
 * Checks again the stamp of every unsent event that cannot have reached the API yet, checked
 * or not, against the corrected time `nowMs`: before each request that finishes a move
 * (SHARING-504.1). That request's own events are among them, whatever became of an earlier
 * one: it marks none as sent. The others are checked too because a new stamp follows every
 * stamp left, and one left ahead of the clock would take the new ones there.
 */
export async function recheckUnsentStamps(
  tx: SqlExecutor,
  nowMs: number,
): Promise<Set<string>> {
  const unsent = await readOutbox(tx, ACTIVE);
  return replaceStampsAhead(
    tx,
    unsent.filter(({ sent }) => !sent),
    nowMs,
  );
}

/**
 * Take the original before the page drops confirmed rows (SYNC-92.3, SYNC-96.3,
 * SYNC-161.1). A retry can be confirmed before the phone can open the original.
 */
export async function takeUploadedStamps(
  tx: SqlExecutor,
  groupId: string,
  uploaded: ReadonlyMap<string, SyncStamp>,
  originals?: ReadonlyMap<string, SyncEvent>,
  changed = new Set<string>(),
): Promise<Set<string>> {
  if (uploaded.size === 0) return new Set();
  const outbox = await readOutbox(
    tx,
    'WHERE groupId = ?',
    [groupId],
    RETAINED_EVENTS,
  );
  const rows = outbox.filter((row) => uploaded.has(row.id));
  if (rows.length === 0) return new Set();
  const positions = rows.map((row) => row.position);
  await tx.run(
    `UPDATE sync_outbox SET checked = 1, sent = 1 WHERE position IN (${placeholders(positions)})`,
    positions,
  );
  await rememberOriginals(tx, outbox, uploaded);
  const renames = new Map<number, SyncStamp>();
  for (const row of rows) {
    const stamp = uploaded.get(row.id)!;
    renames.set(row.position, stamp);
    if (compareSyncStamps(row.event.stamp, stamp) !== 0)
      changed.add(recordOf(row));
  }
  return rename(tx, outbox, renames, 'settlement', originals);
}

/** End of the download, inside the page transaction. An incomplete history
 * only determines where to stop this upload (SYNC-479.1 to SYNC-481.1). */
export async function settleOrder(
  tx: SqlExecutor,
  groupId: string,
  complete: boolean,
  changed: Set<string>,
) {
  const [affected] = await tx.all(
    'SELECT 1 FROM sync_outbox WHERE groupId = ? AND earlierMs IS NOT NULL AND sent = 0 LIMIT 1',
    [groupId],
  );
  if (!affected) return;
  const rows = await readOutbox(tx, 'WHERE groupId = ?', [groupId]);
  const nowMs = await readCorrectedTime(tx);
  let plan = planOrder(rows, new Set(), nowMs, complete);
  if (plan.renames.size > 0) {
    const unsent = await readOutbox(tx, ACTIVE);
    const occupied = new Set<string>();
    const affectedRecords = new Set(
      rows.filter((row) => row.earlierMs !== null).map(recordOf),
    );
    const candidates = rows.filter(
      (row) =>
        affectedRecords.has(recordOf(row)) &&
        !row.sent &&
        !row.kept &&
        !row.skipped,
    );
    await latestStampLeft(tx, unsent, candidates, occupied);
    plan = avoidCollisions(rows, occupied, nowMs);
    let seen = (await latestStamp(tx))!;
    for (const row of rows) {
      const stamp = plan.renames.get(row.position);
      if (!stamp) continue;
      changed.add(recordOf(row));
      if (compareSyncStamps(stamp, seen) > 0) seen = stamp;
    }
    await saveLatestStamp(tx, seen);
    await rename(tx, rows, plan.renames, 'settlement');
  }
  return waitingSuffix(tx, plan.waiting);
}
