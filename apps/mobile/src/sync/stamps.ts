import {
  compareSyncStamps,
  nextSyncStamp,
  type SyncEvent,
  type SyncRecord,
  type SyncStamp,
} from '@shared-expense/domain';
import { readCorrectedTime } from '../sharing/device-identity';
import type { SqlExecutor, SqlValue } from '../storage';
import { renameOwnMoney } from './own-money';
import { renameOwnRepaymentMoney } from './own-repayment-money';
import { orderSyncedRows } from './positions';
import {
  CONFIRMED_EVENT_IDS,
  UNSENT_EVENTS,
  latestStamp,
  readSyncRecord,
  saveLatestStamp,
  storeSyncRecord,
} from './records';
import { storedJson } from './stored-json';

// The checks of an unsent event's stamp (ADR-0016, ADR-0027). A stamp more than 5 minutes
// ahead of the corrected time is replaced before any other phone sees it, wherever the
// local data holds it: in the event, in the record it changed, as the base of later
// unsent events, and in the phone's own money change of the expense (ADR-0029) or of the
// repayment (SYNC-424.1).
// Everything here runs inside the caller's transaction, and resolves with
// the shared ledgers whose member order, category order or duplicate marks may have changed.

/** How far ahead of the corrected time a checked stamp may be, in milliseconds (SYNC-84.1). */
const MOST_AHEAD_MS = 300_000;

interface Unsent {
  position: number;
  id: string;
  groupId: string;
  content: string;
  event: SyncEvent;
}

type Change = { base?: SyncStamp };

const keyOf = ({ ms, counter, device }: SyncStamp) =>
  `${ms}/${counter}/${device}`;

const placeholders = (values: readonly unknown[]) =>
  values.map(() => '?').join(', ');

const recordOf = ({ groupId, event }: { groupId: string; event: SyncEvent }) =>
  `${groupId}/${event.type}/${event.id}`;

/**
 * Where an event's stamp stands in the local data, as `record/unit/stamp`: each unit it
 * changed, and the record's creation (the unit `''`). Two events of a record can share a
 * stamp, and each stands only for its own units (SYNC-411.2).
 */
function placesOf(row: Unsent): string[] {
  const record = recordOf(row);
  const old = keyOf(row.event.stamp);
  const names =
    'units' in row.event ? Object.keys(row.event.units) : ['deleted'];
  // An event that gives an expense only its store never created the record: it can
  // share the stamp of the event that did (SYNC-411.2).
  if (names.length !== 1 || names[0] !== 'store') names.push('');
  return names.map((name) => `${record}/${name}/${old}`);
}

/** The phone's unsent events that `where` selects, in the order it wrote them. */
async function readUnsent(
  tx: SqlExecutor,
  where = '',
  parameters: readonly SqlValue[] = [],
): Promise<Unsent[]> {
  const rows = await tx.all<Omit<Unsent, 'event'>>(
    `SELECT position, id, groupId, content FROM ${UNSENT_EVENTS} ${where} ORDER BY position`,
    parameters,
  );
  return rows.map((row) => ({
    ...row,
    event: JSON.parse(row.content) as SyncEvent,
  }));
}

/**
 * The latest of the stamps left (SYNC-85.2): those the records of every shared ledger
 * hold, and the stamps and bases of the unsent events, without the ones being replaced:
 * the `replaced` events' own stamps, and their places (`placesOf`).
 */
async function latestStampLeft(
  tx: SqlExecutor,
  unsent: readonly Unsent[],
  replaced: readonly Unsent[],
) {
  const places = new Set(replaced.flatMap(placesOf));
  const positions = new Set(replaced.map(({ position }) => position));
  let latest: SyncStamp | undefined;
  const hold = (stamp: SyncStamp | undefined, place?: string) => {
    if (
      stamp &&
      !(place && places.has(`${place}/${keyOf(stamp)}`)) &&
      (!latest || compareSyncStamps(stamp, latest) > 0)
    )
      latest = stamp;
  };
  // ponytail: reads every record of every shared ledger. Only a stamp more than 5 minutes
  // ahead gets here; keep the latest stamp held in a column if that is ever common.
  const place = "groupId || '/' || type || '/' || id AS place";
  const records = [
    ...(
      await tx.all<{ place: string; created: string; record: string }>(
        `SELECT ${place}, created, record FROM sync_records`,
      )
    ).map((row) => ({
      place: row.place,
      created: JSON.parse(row.created) as SyncStamp,
      record: JSON.parse(row.record) as SyncRecord,
    })),
    // The result of what was received holds a record and the stamp it was created with. The
    // code reads into it (storedJson), never the statement; one that is no JSON holds no
    // stamp. Only those two of its keys are read: the place is the row's.
    ...(
      await tx.all<{ place: string; state: string }>(
        `SELECT ${place}, state FROM sync_received WHERE state IS NOT NULL`,
      )
    ).map((row) => {
      const state = {
        created: undefined as SyncStamp | undefined,
        record: { units: {} } as SyncRecord,
        ...(storedJson(row.state) as object),
      };
      return { place: row.place, created: state.created, record: state.record };
    }),
  ];
  for (const row of records) {
    const { record } = row;
    hold(row.created, `${row.place}/`);
    hold(record.deleted, `${row.place}/deleted`);
    Object.entries<{ stamp: SyncStamp }>(record.units).forEach(([name, unit]) =>
      hold(unit.stamp, `${row.place}/${name}`),
    );
  }
  for (const row of unsent) {
    const { event } = row;
    if (!positions.has(row.position)) hold(event.stamp);
    if ('units' in event)
      Object.entries<Change>(event.units).forEach(([name, change]) =>
        hold(change.base, `${recordOf(row)}/${name}`),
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
): Promise<Set<string>> {
  // The new stamp of each place an event's stamp stands (`placesOf`).
  const to = new Map<string, SyncStamp>();
  const records = new Map<string, Unsent>();
  for (const row of unsent) {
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
    if (event.type === 'expense') {
      await renameOwnMoney(tx, event.id, renamed(key, 'money'));
      // Duplicate marks depend on creation order, even if every expense value stayed the same.
      if (compareSyncStamps(created, stored.created) !== 0) moved.add(groupId);
    }
    if (event.type === 'repayment')
      await renameOwnRepaymentMoney(tx, event.id, renamed(key, 'money'));
    if (event.type === 'member' || event.type === 'category')
      toOrder.set(`${groupId}/${event.type}`, [groupId, event.type]);
  }

  for (const row of unsent) {
    const { event } = row;
    const content = JSON.stringify({
      ...event,
      stamp: renames.get(row.position) ?? event.stamp,
      ...('units' in event && {
        units: Object.fromEntries(
          Object.entries<Change>(event.units).map(([name, change]) => [
            name,
            change.base
              ? { ...change, base: renamed(recordOf(row), name)(change.base) }
              : change,
          ]),
        ),
      }),
    });
    if (content !== row.content)
      await tx.run('UPDATE sync_outbox SET content = ? WHERE position = ?', [
        content,
        row.position,
      ]);
  }

  // A category's place follows the stamp it was created with, and a member's the stamp
  // of its last removal or return.
  for (const [groupId, type] of toOrder.values())
    if (await orderSyncedRows(tx, groupId, type)) moved.add(groupId);
  return moved;
}

/**
 * Replaces the stamp of each of `rows` that is more than 5 minutes ahead of the corrected
 * time (SYNC-85.2). Each replaced event takes a stamp of its own device with counter 0, a
 * millisecond after the one before it, in the order the events were written: the first at
 * the corrected time, or a millisecond after the latest stamp left when that one is not
 * earlier. A new stamp can have more digits, for which the event and each unit based
 * on it reserve room at save (SYNC-27.3). The phone's latest stamp becomes the last one given.
 */
async function replaceStampsAhead(
  tx: SqlExecutor,
  rows: readonly Unsent[],
): Promise<Set<string>> {
  const nowMs = await readCorrectedTime(tx);
  const ahead = new Set(
    rows
      .filter(({ event }) => event.stamp.ms - nowMs > MOST_AHEAD_MS)
      .map(({ position }) => position),
  );
  if (ahead.size === 0) return new Set();

  const unsent = await readUnsent(tx);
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
  return rename(tx, unsent, renames);
}

/**
 * Takes `count` stamps, one after another, for events of `device` that go to the API
 * without ever being unsent events: those of an approval and of a rotation of the group
 * key (SHARING-196.2, SHARING-271.1). The phone's
 * latest stamp becomes the last of them at once, so no later change gets one of them.
 * They are checked as an unsent event's stamp is: when they are more than 5 minutes ahead
 * of the corrected time, they are replaced as SYNC-85.2 replaces those.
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
    const left = await latestStampLeft(tx, await readUnsent(tx), []);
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
 * of its other shared ledgers too, and marks them checked (SYNC-84.1).
 */
export async function checkUnsentStamps(tx: SqlExecutor): Promise<Set<string>> {
  const unchecked = await readUnsent(tx, 'WHERE checked = 0');
  if (unchecked.length === 0) return new Set();
  const moved = await replaceStampsAhead(tx, unchecked);
  await tx.run(
    `UPDATE sync_outbox SET checked = 1 WHERE checked = 0 AND id NOT IN (${CONFIRMED_EVENT_IDS})`,
  );
  return moved;
}

/**
 * Checks again the stamps of the unsent events with these IDs, checked or not: the events
 * of an upload the API refused for its clock (SYNC-87.1).
 */
export async function recheckStamps(
  tx: SqlExecutor,
  ids: readonly string[],
): Promise<Set<string>> {
  return replaceStampsAhead(
    tx,
    await readUnsent(tx, `WHERE id IN (${placeholders(ids)})`, ids),
  );
}

/**
 * Gives each unsent event of the shared ledger that `uploaded` names, by its event ID, the
 * stamp the API holds for it, and marks it checked (SYNC-96.1).
 */
export async function takeUploadedStamps(
  tx: SqlExecutor,
  groupId: string,
  uploaded: ReadonlyMap<string, SyncStamp>,
): Promise<Set<string>> {
  if (uploaded.size === 0) return new Set();
  const these = `WHERE groupId = ? AND id IN (${placeholders([...uploaded.keys()])})`;
  const parameters = [groupId, ...uploaded.keys()];
  const rows = await readUnsent(tx, these, parameters);
  if (rows.length === 0) return new Set();
  // Checked whether or not the stamp differs: no later check may give it another.
  await tx.run(
    `UPDATE sync_outbox SET checked = 1 ${these} AND id NOT IN (${CONFIRMED_EVENT_IDS})`,
    parameters,
  );
  const renames = new Map(
    rows.map((row) => [row.position, uploaded.get(row.id)!]),
  );
  // Most often the phone uploaded the event as it still holds it.
  return rows.some(
    (row) => keyOf(row.event.stamp) !== keyOf(renames.get(row.position)!),
  )
    ? rename(tx, await readUnsent(tx), renames)
    : new Set();
}
