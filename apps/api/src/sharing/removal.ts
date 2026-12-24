import {
  KEYS_PAGE_LIMIT,
  type GroupKeysResponse,
  type LeaveGroupResponse,
  type RotateKeyRequest,
  type RotateKeyResponse,
  type RotationRefusal,
} from '@shared-expense/domain/api';
import type { Fragment, TransactionSql } from 'postgres';
import type { Sql } from '../database/connect';
import {
  lockMemberGroup,
  memberDevices,
  stillMember,
  storeLockedGroupEvents,
  type EventApiRefusal,
  type LockedGroup,
} from '../sync/groups';
import type { RoomNews } from '../sync/room-news';
import { revokeValidInvite } from './invites';

// Taking a device out of a group (ADR-0041): a member device rotates the group's key and
// removes others with the same request, leaves, or fetches the boxes of the rotations it
// missed. Each write is one transaction under the group's lock, so a rotation, an
// approval and a leave that arrive together end as if one followed the other
// (SHARING-265.1).

type RemovalRefusal = EventApiRefusal | RotationRefusal;

/**
 * Whether the member device `m`, a row of `group_members`, was approved and has not finished
 * joining: the handover of its approval is still kept (SHARING-185.1). A part of a statement.
 */
export const stillJoining = (tx: TransactionSql) => tx`EXISTS (
  SELECT FROM invite_handovers h JOIN group_invites i ON i.code = h.code
  WHERE i.group_id = m.group_id AND h.device_id = m.device_id)`;

/**
 * Deletes what the API keeps for these devices in the group: that they are member
 * devices, with their progress and whether they wait for a snapshot, the snapshots made
 * for them, their boxes and their handovers (SHARING-250.2, SHARING-254.1).
 */
export async function forgetDevices(
  tx: TransactionSql,
  groupId: string,
  deviceIds: readonly string[],
  reason: 'rotation' | 'takeover' | 'transfer' | 'leave',
) {
  // The IDs go as one JSON text, as an upload's event IDs do.
  await forgetMembers(
    tx,
    tx`SELECT ${groupId}::uuid AS group_id, id::uuid AS device_id
      FROM jsonb_array_elements_text(${JSON.stringify(deviceIds)}::text::jsonb) AS ids (id)`,
    reason,
  );
}

/**
 * `forgetDevices` for each row of `gone`, a query of `group_id` and `device_id`, in one
 * statement. Resolves with the groups it took a device out of.
 */
async function forgetMembers(
  tx: TransactionSql,
  gone: Fragment,
  reason: 'rotation' | 'takeover' | 'transfer' | 'leave',
): Promise<string[]> {
  const groups = await tx<{ group_id: string }[]>`
    WITH gone AS MATERIALIZED (${gone}), members AS (
      DELETE FROM group_members m USING gone
      WHERE m.group_id = gone.group_id AND m.device_id = gone.device_id
      RETURNING m.group_id, m.device_id
    ), replaced AS (
      -- A member device has no replacement on record: admission forgot it (sharing/0007).
      INSERT INTO group_replaced_devices (group_id, device_id)
      SELECT group_id, device_id FROM members WHERE ${reason === 'takeover'}
    ), transferred AS (
      INSERT INTO group_transferred_devices (group_id, device_id)
      SELECT group_id, device_id FROM members WHERE ${reason === 'transfer'}
    ), snapshots AS (
      DELETE FROM group_snapshots s USING gone
      WHERE s.group_id = gone.group_id AND s.recipient = gone.device_id
    ), boxes AS (
      DELETE FROM group_key_boxes b USING gone
      WHERE b.group_id = gone.group_id AND b.device_id = gone.device_id
    ), handovers AS (
      DELETE FROM invite_handovers h USING group_invites i, gone
      WHERE h.code = i.code AND i.group_id = gone.group_id
        AND h.device_id = gone.device_id
    )
    SELECT DISTINCT group_id FROM members`;
  return groups.map(({ group_id }) => group_id);
}

/**
 * Takes each device of `gone`, a query of `group_id` and `device_id`, out of its group as
 * its own leave does (SHARING-254.1): a group that keeps member devices needs a rotation
 * from then on; one that keeps none is deleted with everything the API stores for it,
 * except that the codes of its invites stay used (SHARING-255.1). Resolves with the IDs
 * of the groups it deleted.
 */
export async function leaveGroups(
  tx: TransactionSql,
  gone: Fragment,
): Promise<string[]> {
  const left = JSON.stringify(await forgetMembers(tx, gone, 'leave'));
  const vacated = tx`SELECT jsonb_array_elements_text(${left}::text::jsonb)::uuid`;
  const emptied = await tx<{ id: string }[]>`
    WITH marked AS (
      UPDATE groups g SET rotation_needed = true
      WHERE id = ANY (ARRAY(${vacated}))
        AND EXISTS (SELECT FROM group_members WHERE group_id = g.id)
    )
    SELECT id FROM groups g
    WHERE id = ANY (ARRAY(${vacated}))
      AND NOT EXISTS (SELECT FROM group_members WHERE group_id = g.id)`;
  if (emptied.length === 0) return [];
  const ids = tx`SELECT jsonb_array_elements_text(
    ${JSON.stringify(emptied.map(({ id }) => id))}::text::jsonb)::uuid`;
  // Revoking an invite deletes its requests (sharing/0003). Deleting a snapshot
  // deletes its chunks.
  await tx`
    WITH handovers AS (
      DELETE FROM invite_handovers h USING group_invites i
      WHERE h.code = i.code AND i.group_id = ANY (ARRAY(${ids}))
    ), requests AS (
      DELETE FROM invite_join_requests r USING group_invites i
      WHERE r.code = i.code AND i.group_id = ANY (ARRAY(${ids}))
    ), invites AS (
      UPDATE group_invites
      SET group_id = NULL, revoked = true, card = NULL, cursor = NULL
      WHERE group_id = ANY (ARRAY(${ids}))
    ), boxes AS (
      DELETE FROM group_key_boxes WHERE group_id = ANY (ARRAY(${ids}))
    ), snapshots AS (
      DELETE FROM group_snapshots WHERE group_id = ANY (ARRAY(${ids}))
    )
    DELETE FROM group_events WHERE group_id = ANY (ARRAY(${ids}))`;
  // Deleting a group marks the transfers' rows of it (sharing/0012), group by group.
  // They are locked first, in the order the opening of a transfer that deletes them
  // takes them (`openTransfer`), or the two would wait for each other in a ring.
  await tx`
    SELECT FROM live_transfer_groups
    WHERE group_id = ANY (ARRAY(${ids})) AND NOT deleted_or_unknown
    ORDER BY transfer_id, group_id FOR NO KEY UPDATE`;
  await tx`DELETE FROM groups WHERE id = ANY (ARRAY(${ids}))`;
  return emptied.map(({ id }) => id);
}

/**
 * Takes the device out of these groups, which the transaction has locked, as its own leave
 * does, and collects what their rooms are told of it (SYNC-362.1, SYNC-363.1).
 */
export async function takeOutAsLeft(
  tx: TransactionSql,
  groupIds: readonly string[],
  deviceId: string,
  news: RoomNews,
): Promise<void> {
  const deleted = await leaveGroups(
    tx,
    tx`SELECT id::uuid AS group_id, ${deviceId}::uuid AS device_id
      FROM jsonb_array_elements_text(${JSON.stringify(groupIds)}::text::jsonb) AS ids (id)`,
  );
  for (const groupId of groupIds) {
    news.closeMember(groupId, deviceId);
    if (deleted.includes(groupId)) {
      // The devices that asked learn that the invite is no longer valid.
      news.toApplicants(groupId, {});
      news.closeApplicants(groupId, {});
    } else {
      // The others sync, and learn that the group needs a new key.
      await news.toMembers(tx, groupId, 'ledger', deviceId);
    }
  }
}

/** Both rotations and takeovers must name exactly the current devices and the next epoch. */
export async function checkRotation(
  tx: TransactionSql,
  groupId: string,
  deviceId: string,
  group: LockedGroup,
  { remove, boxes, epoch }: RotateKeyRequest,
): Promise<
  Extract<RemovalRefusal, { error: 'devices' | 'epoch' }> | undefined
> {
  const devices = await memberDevices(tx, groupId);
  const staying = devices.filter((device) => !remove.includes(device));
  if (
    remove.includes(deviceId) ||
    staying.length !== devices.length - remove.length ||
    staying.length !== boxes.length ||
    !boxes.every((box) => staying.includes(box.deviceId))
  ) {
    return { error: 'devices', devices };
  }
  if (epoch !== Number(group.epoch) + 1) {
    return { error: 'epoch', epoch: Number(group.epoch) };
  }
}

/** Store events first so a full group refuses the entire rotation before any write. */
export async function storeRotation(
  tx: TransactionSql,
  groupId: string,
  deviceId: string,
  group: LockedGroup,
  { epoch, events, remove, senderKey, boxes }: RotateKeyRequest,
  now: number,
  reason: 'rotation' | 'takeover',
): Promise<RotateKeyResponse | EventApiRefusal> {
  const stored = await storeLockedGroupEvents(
    tx,
    { ...group, epoch: String(epoch), rotation_needed: false },
    { groupId, deviceId, epoch, events, now },
  );
  if ('error' in stored) return stored;

  await forgetDevices(tx, groupId, remove, reason);
  await tx`
    WITH rotated AS (
      UPDATE groups SET epoch = ${epoch}, rotation_needed = false
      WHERE id = ${groupId}
    )
    INSERT INTO group_key_boxes (group_id, device_id, epoch, sender_key, box)
    SELECT ${groupId}::uuid, (sent.box->>'deviceId')::uuid, ${epoch}::bigint,
      decode(${senderKey}, 'hex'), decode(sent.box->>'box', 'hex')
    FROM jsonb_array_elements(${JSON.stringify(boxes)}::text::jsonb) AS sent (box)`;
  return { epoch, events: stored.events };
}

/**
 * Rotates the group's key in one transaction under its lock (SHARING-250.2): it stores
 * the rotation's events under the new epoch, takes the devices of `remove` out of the
 * group, moves the group to the new epoch and keeps one box for each device that stays,
 * or does none of it and resolves with the first reason of SHARING-262.1. When it takes a
 * device out, it revokes the group's invite too (SHARING-500.1).
 */
export function rotateKey(
  sql: Sql,
  groupId: string,
  deviceId: string,
  rotation: RotateKeyRequest,
  now: () => number,
  /** Gets the notices of the devices it removes, of its events and of the invite it revokes (SYNC-361.1, 362.1, SHARING-391.1). */
  news: RoomNews,
): Promise<RotateKeyResponse | RemovalRefusal> {
  return sql.begin<RotateKeyResponse | RemovalRefusal>(
    'isolation level read committed',
    async (tx) => {
      const group = await lockMemberGroup(tx, groupId, deviceId);
      if (!group) return { error: 'not-a-member' };

      const refusal = await checkRotation(
        tx,
        groupId,
        deviceId,
        group,
        rotation,
      );
      if (refusal) return refusal;
      if (rotation.remove.length === 0 && !group.rotation_needed) {
        return { error: 'rotation-not-needed' };
      }

      const time = now();
      const stored = await storeRotation(
        tx,
        groupId,
        deviceId,
        group,
        rotation,
        time,
        'rotation',
      );
      if ('error' in stored) return stored;
      for (const removed of rotation.remove) news.outOfGroup(groupId, removed);
      await news.ledgerIfNew(tx, groupId, group, stored, deviceId);
      if (rotation.remove.length > 0) {
        await revokeValidInvite(tx, groupId, time, news);
      }
      return stored;
    },
  ) as Promise<RotateKeyResponse | RemovalRefusal>;
}

/**
 * Takes the device out of the group in one transaction under its lock (SHARING-254.1).
 * While other member devices stay, the group needs a rotation from then on, and its
 * invite is revoked (SHARING-500.1); when none does, the group and everything the API
 * stores for it are deleted, except that the codes of its invites stay used
 * (SHARING-255.1).
 */
export function leaveGroup(
  sql: Sql,
  groupId: string,
  deviceId: string,
  now: () => number,
  /** Gets what the group's room is told of the leave (SYNC-362.1, 363.1, SHARING-391.1). */
  news: RoomNews,
): Promise<LeaveGroupResponse | RemovalRefusal> {
  return sql.begin<LeaveGroupResponse | RemovalRefusal>(
    'isolation level read committed',
    async (tx) => {
      if (!(await lockMemberGroup(tx, groupId, deviceId))) {
        return { error: 'not-a-member' };
      }
      await takeOutAsLeft(tx, [groupId], deviceId, news);
      // A group that was deleted has no invite left to revoke.
      await revokeValidInvite(tx, groupId, now(), news);
      return { deviceId };
    },
  ) as Promise<LeaveGroupResponse | RemovalRefusal>;
}

/**
 * The boxes the group keeps for the device after the epoch it names, the lowest epoch
 * first, and no longer those up to it: the phone has saved their keys (SHARING-259.1).
 */
export function readKeys(
  sql: Sql,
  groupId: string,
  deviceId: string,
  after: number,
): Promise<GroupKeysResponse | RemovalRefusal> {
  return sql.begin<GroupKeysResponse | RemovalRefusal>(
    'isolation level read committed',
    async (tx) => {
      // Like a download, it shares the group's lock: a rotation and a leave wait, so a
      // device that is being taken out gets no box of the rotation that removes it.
      const [locked] = await tx`
        SELECT 1 FROM groups g
        JOIN group_members m ON m.group_id = g.id
        WHERE g.id = ${groupId} AND m.device_id = ${deviceId}
        FOR SHARE OF g`;
      if (!(await stillMember(tx, groupId, deviceId, locked))) {
        return { error: 'not-a-member' };
      }
      // Read one box past what a page holds to tell whether more follow.
      const rows = await tx<
        { epoch: string; sender_key: string; box: string }[]
      >`
        WITH saved AS (
          DELETE FROM group_key_boxes
          WHERE group_id = ${groupId} AND device_id = ${deviceId}
            AND epoch <= ${after}
        )
        SELECT epoch, encode(sender_key, 'hex') AS sender_key,
          encode(box, 'hex') AS box
        FROM group_key_boxes
        WHERE group_id = ${groupId} AND device_id = ${deviceId}
          AND epoch > ${after}
        ORDER BY epoch
        LIMIT ${KEYS_PAGE_LIMIT + 1}`;
      return {
        keys: rows.slice(0, KEYS_PAGE_LIMIT).map((row) => ({
          epoch: Number(row.epoch),
          senderKey: row.sender_key,
          box: row.box,
        })),
        more: rows.length > KEYS_PAGE_LIMIT,
      };
    },
  ) as Promise<GroupKeysResponse | RemovalRefusal>;
}
