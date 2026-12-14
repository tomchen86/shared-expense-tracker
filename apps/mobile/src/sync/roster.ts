import {
  compareSyncStamps,
  type SyncRecord,
  type SyncStamp,
  type SyncUnits,
} from '@shared-expense/domain';
import { isGroupDevicesResponse } from '@shared-expense/domain/api';
import type { GroupMember } from '../groups';
import { sendApiRequest } from '../sharing/api-request';
import type { Database, SqlExecutor } from '../storage';
import { storedJson } from './stored-json';
import { GIVE_UP_AFTER_MS, jsonIn } from './transport';

type Entry = { value: SyncUnits['device']['member']; stamp: SyncStamp };
export type Roster = Map<string, Entry>;

/**
 * A shared ledger's roster entries by device ID: which member each device represents, or
 * null for a device that left and represents nobody (SYNC-250.2).
 */
export async function readRoster(
  tx: SqlExecutor,
  groupId: string,
): Promise<Roster> {
  const rows = await tx.all<{ id: string; record: string }>(
    "SELECT id, record FROM sync_records WHERE groupId = ? AND type = 'device'",
    [groupId],
  );
  return new Map(
    rows.map(({ id, record }) => {
      // A roster entry is never deleted, and its first event holds its one unit.
      const { units } = JSON.parse(record) as Extract<
        SyncRecord,
        { type: 'device' }
      >;
      return [id, units.member!];
    }),
  );
}

/**
 * SQL for what `moneyWriter` reads of the group whose ID the SQL `groupId` gives: the record
 * of each of its roster entries by device ID, and each of its members by ID, as JSON.
 */
export const moneyWriterSql = (groupId: string) =>
  `json_object(
     'devices', json((SELECT json_group_object(id, record) FROM sync_records
       WHERE groupId = ${groupId} AND type = 'device')),
     'members', json((SELECT json_group_object(id, json_object(
         'id', id, 'userId', userId, 'name', name))
       FROM group_members WHERE groupId = ${groupId})))`;

/**
 * The member whose phone wrote the money unit `record` holds now (LEDGER-414.1,
 * LEDGER-415.1), with `roster` as `moneyWriterSql` gives it. The phone is the device in the
 * stamp the record holds for that unit, and its roster entry is the one with that ID,
 * whatever wrote the entry. Nobody without that entry, when it represents nobody, and when
 * the group has no member with the ID it names.
 */
export function moneyWriter(record: string | null, roster: string | null) {
  const device = storedJson(record, 'units', 'money', 'stamp', 'device');
  const entry = storedJson(roster, 'devices', device);
  const memberId = storedJson(entry, 'units', 'member', 'value', 'memberId');
  return storedJson(roster, 'members', memberId) as GroupMember | undefined;
}

export interface MemberPhone {
  deviceId: string;
  memberId: string;
  userId: string;
}

/** The other phones that currently represent someone in the ledger (SYNC-251.2). */
export async function otherMemberPhones(
  database: SqlExecutor,
  groupId: string,
): Promise<MemberPhone[]> {
  const entries = await database.all<{ deviceId: string; record: string }>(
    `SELECT r.id AS deviceId, r.record
     FROM sync_records r JOIN sync_groups s ON s.groupId = r.groupId
     WHERE r.groupId = ? AND r.type = 'device' AND r.id <> s.device`,
    [groupId],
  );
  const member = (record: string, field: string) =>
    storedJson(record, 'units', 'member', 'value', field) as string;
  return entries
    .map(({ deviceId, record }) => ({
      deviceId,
      memberId: member(record, 'memberId'),
      userId: member(record, 'userId'),
    }))
    .filter(({ memberId }) => memberId != null);
}

/** The API's answer for this opening of Members. Asking never changes the ledger. */
export async function fetchDeviceSyncTimes(
  database: Database,
  groupId: string,
  apiUrl: string,
) {
  // Members read the ledger as shared, perhaps before a new identity replaced the one
  // that held it: only the identity that holds the ledger now asks (SHARING-321.1). A
  // copy has none, and '' is no stored identity, so nothing is sent for it.
  const [{ signer }] = await database.all<{ signer: string }>(
    `SELECT COALESCE((SELECT d.deviceId FROM device_identity d, sync_groups s
       WHERE s.groupId = ? AND s.readOnly IS NULL), '') AS signer`,
    [groupId],
  );
  const answer = await sendApiRequest(database, {
    apiUrl,
    method: 'GET',
    path: `/groups/${groupId}/devices`,
    deviceId: signer,
    giveUpAfterMs: GIVE_UP_AFTER_MS,
  });
  if (answer.outcome !== 'answered' || answer.status !== 200) return;
  const body = jsonIn(answer.body);
  if (isGroupDevicesResponse(body))
    return new Map(
      body.devices.map(({ deviceId, syncedAtMs }) => [deviceId, syncedAtMs]),
    );
}

/**
 * Gives every member and former member of a shared ledger the user ID that its roster and
 * which phone this is decide (SYNC-251.2), in whatever order the events came. You are
 * the member this phone's own entry names, and the member it created the group as or
 * joined as while that entry names none. Every other member has the user ID of the latest
 * entry of another device that names it, unless that is your user ID. You, and a member
 * that another device's entry names, whatever user ID that entry carries, are members of
 * the group whatever their `removed` unit says (SYNC-36.4); once every entry that named a
 * member represents nobody, the unit decides again.
 * Resolves with whether that changed a member.
 */
export async function applyRoster(
  tx: SqlExecutor,
  groupId: string,
): Promise<boolean> {
  const [ledger] = await tx.all<{
    device: string;
    ownMemberId: string | null;
    userId: string;
  }>(
    `SELECT s.device, s.ownMemberId, i.userId FROM sync_groups s, local_identity i
     WHERE s.groupId = ?`,
    [groupId],
  );
  const members = (
    await tx.all<{
      id: string;
      userId: string | null;
      removed: number;
      record: string;
    }>(
      `SELECT m.id, m.userId, m.removed, r.record
       FROM group_members m
       JOIN sync_records r ON r.groupId = m.groupId AND r.type = 'member' AND r.id = m.id
       WHERE m.groupId = ?`,
      [groupId],
    )
  ).map(({ record, ...member }) => {
    const left = storedJson(record, 'units', 'removed', 'value');
    // 1 or 0, as the column stores it. A record with no such unit, or one whose value is
    // no boolean, gives no number, and the column takes none: the write fails. When the
    // statement read the unit, it failed the same way for no unit and for a null, and
    // wrote a value that was the number 0 or 1.
    return {
      ...member,
      left: Number([true, false].find((value) => value === left)),
    };
  });
  const roster = await readRoster(tx, groupId);
  const own = roster.get(ledger.device)?.value?.memberId;
  const you =
    own !== undefined && members.some(({ id }) => id === own)
      ? own
      : ledger.ownMemberId;
  // A phone that joined is the member its entry named then, whatever becomes of the entry.
  if (you !== null && ledger.ownMemberId === null)
    await tx.run('UPDATE sync_groups SET ownMemberId = ? WHERE groupId = ?', [
      you,
      groupId,
    ]);

  /** The user ID the member stores: yours for you, else that of the latest entry that names it. */
  const userIdOf = (memberId: string) => {
    if (memberId === you) return ledger.userId;
    let latest: Entry | undefined;
    for (const [device, entry] of roster)
      if (
        device !== ledger.device &&
        entry.value?.memberId === memberId &&
        entry.value.userId !== ledger.userId &&
        (!latest || compareSyncStamps(entry.stamp, latest.stamp) > 0)
      )
        latest = entry;
    return latest?.value?.userId ?? null;
  };
  /** The members another device represents, whatever user ID its entry carries. */
  const represented = new Set<string>();
  for (const [device, entry] of roster)
    if (device !== ledger.device && entry.value)
      represented.add(entry.value.memberId);

  let changed = false;
  for (const member of members) {
    const userId = userIdOf(member.id);
    const removed =
      member.id === you || represented.has(member.id) ? 0 : member.left;
    if (userId === member.userId && removed === member.removed) continue;
    await tx.run(
      'UPDATE group_members SET userId = ?, removed = ? WHERE id = ?',
      [userId, removed, member.id],
    );
    changed = true;
  }
  return changed;
}
