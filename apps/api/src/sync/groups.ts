import {
  GROUP_CONTENT_LIMIT,
  GROUP_CREATION_LIMIT,
  GROUP_CREATION_WINDOW_MS,
  PAGE_CONTENT_LIMIT,
  PAGE_EVENT_LIMIT,
  type ContinueResponse,
  type EventsPageResponse,
  type GroupDevicesResponse,
  type GroupRefusal,
  type SnapshotNeededResponse,
  type UploadEventsRequest,
  type UploadEventsResponse,
} from '@shared-expense/domain/api';
import type { ISql, TransactionSql } from 'postgres';
import type { Sql } from '../database/connect';
import { lockKey } from '../sharing/devices';
import type { PushNews } from '../sharing/push';
import type { RoomNews } from './room-news';
import { membersWithSnapshots } from './snapshots';

/** Why the event API refuses a request that passed the checks before routing. */
export type EventApiRefusal = GroupRefusal | { error: 'request' };

export interface LockedGroup {
  epoch: string;
  last_sequence: string;
  stored_bytes: string;
  rotation_needed: boolean;
}

/** Only event uploads and downloads use the replacement mark in their response. */
export type EventMembershipRefusal = {
  error: 'not-a-member';
  /** What replaced the device in this group, when something did (SHARING-305.1, 317.1). */
  replaced: 'takeover' | 'transfer' | null;
};

async function lockGroupForDevice(
  tx: TransactionSql,
  groupId: string,
  deviceId: string,
  operation: 'member' | 'upload' | 'download',
): Promise<LockedGroup | undefined> {
  // For an event request, hold the group stable while deciding between membership
  // and a takeover refusal. Devices with neither association take no group lock.
  const [group] = await tx<LockedGroup[]>`
    SELECT g.epoch, g.last_sequence, g.stored_bytes, g.rotation_needed
    FROM groups g
    WHERE g.id = ${groupId} AND (
      EXISTS (SELECT FROM group_members WHERE group_id = g.id AND device_id = ${deviceId})
      OR (${operation !== 'member'} AND (EXISTS (
        SELECT FROM group_replaced_devices WHERE group_id = g.id AND device_id = ${deviceId}
      ) OR EXISTS (
        SELECT FROM group_transferred_devices WHERE group_id = g.id AND device_id = ${deviceId}
      )))
    )
    ${operation === 'download' ? tx`FOR SHARE OF g` : tx`FOR UPDATE OF g`}`;
  return group;
}

/**
 * A waiter sees the last writer's cursor, but its statement may have seen membership
 * before that writer removed the device. Check again once the lock is held.
 */
export async function lockMemberGroup(
  transaction: TransactionSql,
  groupId: string,
  deviceId: string,
) {
  const group = await lockGroupForDevice(
    transaction,
    groupId,
    deviceId,
    'member',
  );
  return stillMember(transaction, groupId, deviceId, group);
}

/** Judge membership and the reason for its loss in the same snapshot after any lock wait. */
async function lockEventGroup(
  tx: TransactionSql,
  groupId: string,
  deviceId: string,
  operation: 'upload' | 'download',
): Promise<LockedGroup | EventMembershipRefusal> {
  const group = await lockGroupForDevice(tx, groupId, deviceId, operation);
  if (!group) return { error: 'not-a-member', replaced: null };
  const [access] = await tx<
    { member: boolean; replaced: 'takeover' | 'transfer' | null }[]
  >`
    SELECT EXISTS (
      SELECT FROM group_members WHERE group_id = ${groupId} AND device_id = ${deviceId}
    ) AS member, CASE
      WHEN EXISTS (SELECT FROM group_replaced_devices
        WHERE group_id = ${groupId} AND device_id = ${deviceId}) THEN 'takeover'
      WHEN EXISTS (SELECT FROM group_transferred_devices
        WHERE group_id = ${groupId} AND device_id = ${deviceId}) THEN 'transfer'
    END AS replaced`;
  return access.member
    ? group
    : { error: 'not-a-member', replaced: access.replaced };
}

/**
 * `locked`, the group as a statement that waited for its lock found it, unless a statement
 * of its own finds that the device is no member device any more.
 */
export async function stillMember<Locked>(
  transaction: TransactionSql,
  groupId: string,
  deviceId: string,
  locked: Locked | undefined,
): Promise<Locked | undefined> {
  return locked !== undefined &&
    (await isMemberDevice(transaction, groupId, deviceId))
    ? locked
    : undefined;
}

/** Whether the device is a member device of the group as this statement finds it. */
export async function isMemberDevice(
  transaction: TransactionSql,
  groupId: string,
  deviceId: string,
): Promise<boolean> {
  const [member] = await transaction`
    SELECT 1 FROM group_members
    WHERE group_id = ${groupId} AND device_id = ${deviceId}`;
  return member !== undefined;
}

/** The group's member devices as the API lists them: the smallest device ID first. */
export async function memberDevices(
  transaction: ISql,
  groupId: string,
): Promise<string[]> {
  const rows = await transaction<{ device_id: string }[]>`
    SELECT device_id FROM group_members
    WHERE group_id = ${groupId} ORDER BY device_id`;
  return rows.map(({ device_id }) => device_id);
}

/** Read membership and progress in one statement so both see the same group members. */
export async function readGroupDevices(
  sql: Sql,
  groupId: string,
  deviceId: string,
): Promise<GroupDevicesResponse | GroupRefusal> {
  const rows = await sql<
    { device_id: string; progress_at_ms: string | null }[]
  >`
    SELECT m.device_id, m.progress_at_ms FROM group_members m
    WHERE m.group_id = ${groupId} AND EXISTS (
      SELECT 1 FROM group_members
      WHERE group_id = m.group_id AND device_id = ${deviceId}
    )
    ORDER BY m.device_id`;
  if (rows.length === 0) return { error: 'not-a-member' };
  return {
    devices: rows.map(({ device_id, progress_at_ms }) => ({
      deviceId: device_id,
      syncedAtMs: progress_at_ms === null ? null : Number(progress_at_ms),
    })),
  };
}

/**
 * What a group that needs a rotation answers an upload of new events, an approval and a
 * download from its last number (SHARING-256.1). The caller holds the group's lock.
 */
export const rotationNeeded = async (
  transaction: TransactionSql,
  groupId: string,
): Promise<GroupRefusal & { error: 'rotation-needed' }> => ({
  error: 'rotation-needed',
  devices: await memberDevices(transaction, groupId),
});

// A device's creations of groups take turns on a lock of that device (SYNC-378.1). The
// first key says what the second stands for: 1 to 3 are taken by `sharing/devices.ts` and
// `sharing/transfers.ts`.
const GROUP_CREATION_LOCKS = 4;

/**
 * Creates the group with the device as its only member device, and records that the
 * device created a group (SYNC-45.3), or finds that the device is a member device of it
 * already and changes nothing (SYNC-46.1). Resolves with nothing when the device is a
 * member device of the group now, and otherwise with why it is not: the group is another
 * device's (SYNC-47.3), the device has created too many groups (SYNC-378.1), or the API
 * creates no new group now (SYNC-461.1). `now` reads the API's time, once the device's
 * records of creating groups have been read (SYNC-379.1). `refusesNewGroups` is
 * asked only when the group would be new and nothing before it in SYNC-60.4 refuses, on
 * this creation's transaction; it measures the database's usage.
 */
export function createGroup(
  sql: Sql,
  groupId: string,
  deviceId: string,
  now: () => number,
  refusesNewGroups: (transaction: TransactionSql) => Promise<boolean>,
): Promise<GroupRefusal | undefined> {
  return sql.begin<GroupRefusal | undefined>(
    'isolation level read committed',
    async (transaction) => {
      // Held until the transaction ends, so one device's creations run one after another:
      // each counts the records that the ones before it committed, and no two count the
      // same four and both add a fifth. It is this transaction's first lock and nothing
      // else takes it, so no creation that waits for it holds what another waits for.
      await transaction`
        SELECT pg_advisory_xact_lock(${GROUP_CREATION_LOCKS}, ${lockKey(deviceId)})`;
      // After the lock, so it sees the group that this device's request for the same ID
      // committed meanwhile. A group that is there is never refused for the limit
      // (SYNC-60.4).
      const [group] = await transaction`
        SELECT 1 FROM groups WHERE id = ${groupId}`;
      if (!group) {
        // The fifth newest record, whatever its time, and then the API's time. The
        // cleanup deletes a record once it no longer counts at the cleanup's own time,
        // so a creation either reads the record or is recorded at a time when it no
        // longer counts, and no place frees early (SYNC-379.1). While that record still
        // counts, the device waits until it is 24 hours old.
        const [fifth] = await transaction<{ created_at_ms: string }[]>`
          SELECT created_at_ms FROM group_creations
          WHERE device_id = ${deviceId}
          ORDER BY created_at_ms DESC
          OFFSET ${GROUP_CREATION_LIMIT - 1} LIMIT 1`;
        const time = now();
        if (
          fifth &&
          Number(fifth.created_at_ms) > time - GROUP_CREATION_WINDOW_MS
        ) {
          return {
            error: 'too-many-groups',
            // Never more than the phone takes for a wait (SYNC-62.4), also when a
            // record is ahead of this request's time.
            retryAfterMs: Math.min(
              Number(fifth.created_at_ms) + GROUP_CREATION_WINDOW_MS - time,
              GROUP_CREATION_WINDOW_MS,
            ),
          };
        }
        if (await refusesNewGroups(transaction))
          return { error: 'no-new-groups' };
        // One statement, so a group is never there without its member device and its
        // record. Two devices that create one group together take turns on it: the
        // second waits until the first has committed, and then adds nothing.
        await transaction`
          WITH created AS (
            INSERT INTO groups (id) VALUES (${groupId})
            ON CONFLICT (id) DO NOTHING
            RETURNING id
          ), member AS (
            INSERT INTO group_members (group_id, device_id)
            SELECT id, ${deviceId}::uuid FROM created
          )
          INSERT INTO group_creations (device_id, created_at_ms)
          SELECT ${deviceId}::uuid, ${time}::bigint FROM created`;
      }
      // A statement of its own, so that it sees what was committed while the last waited.
      return (await isMemberDevice(transaction, groupId, deviceId))
        ? undefined
        : { error: 'not-a-member' };
    },
  ) as Promise<GroupRefusal | undefined>;
}

/**
 * Stores the events of an upload that the group does not have yet, under the group's
 * next sequence numbers in the order of the request, and resolves with the number of
 * every event of the request (SYNC-50.1, 51.1), or with why none was stored
 * (SYNC-49.3, 55.1, 56.1, SHARING-256.1).
 *
 * It is one transaction that holds the lock on the group's row from its first statement
 * to its commit, so the uploads of a group commit in the order of their sequence
 * numbers: whoever reads an event finds every event before it (SYNC-52.1, ADR-0016).
 */
export function storeEvents(
  sql: Sql,
  upload: UploadEventsRequest & {
    groupId: string;
    deviceId: string;
    /** The API's time, which is the receive time of every event stored. */
    now: number;
  },
  /** Gets the notice to the group's other member devices when it stores a new event. */
  news: RoomNews,
  /** Gets what the upload says it adds when it stores a new event (SHARING-450.1). */
  push: PushNews,
): Promise<UploadEventsResponse | GroupRefusal | EventMembershipRefusal> {
  return sql.begin<
    UploadEventsResponse | GroupRefusal | EventMembershipRefusal
  >('isolation level read committed', async (transaction) => {
    const group = await lockEventGroup(
      transaction,
      upload.groupId,
      upload.deviceId,
      'upload',
    );
    if ('error' in group) return group;
    const stored = await storeLockedGroupEvents(transaction, group, upload);
    if (!('error' in stored)) {
      await news.ledgerIfNew(
        transaction,
        upload.groupId,
        group,
        stored,
        upload.deviceId,
      );
      if (upload.added && storedNew(group, stored)) {
        await push.toOtherMembers(transaction, upload, upload.added);
      }
    }
    return stored;
  }) as Promise<UploadEventsResponse | GroupRefusal | EventMembershipRefusal>;
}

/**
 * Whether `stored`, what storing an upload in `group` answered, holds an event the group
 * did not have: the new ones are numbered after the last number the locked group had.
 */
export const storedNew = (group: LockedGroup, stored: UploadEventsResponse) =>
  stored.events.some(({ sequence }) => sequence > Number(group.last_sequence));

/**
 * What `storeEvents` does once its transaction holds the group's lock, for an approval
 * and a rotation to store their events in a transaction of their own (SHARING-173.2,
 * SHARING-250.1).
 */
export async function storeLockedGroupEvents(
  transaction: TransactionSql,
  group: LockedGroup,
  upload: UploadEventsRequest & {
    groupId: string;
    deviceId: string;
    now: number;
  },
): Promise<UploadEventsResponse | GroupRefusal> {
  const { groupId, deviceId, now, epoch, events } = upload;
  // The events the group has are answered with their numbers and otherwise ignored.
  // The IDs go as one JSON text, and as an array they are looked up in the index of
  // the group's event IDs, however many events the group has.
  const sequences = new Map<string, number>();
  const known = await transaction<{ id: string; sequence: string }[]>`
    SELECT id, sequence FROM group_events
    WHERE group_id = ${groupId}
      AND id = ANY (ARRAY(
        SELECT jsonb_array_elements_text(${JSON.stringify(
          events.map(({ id }) => id),
        )}::text::jsonb)::uuid
      ))`;
  for (const { id, sequence } of known) {
    sequences.set(id, Number(sequence));
  }

  const fresh = events.filter(({ id }) => !sequences.has(id));
  if (fresh.length > 0) {
    // Nothing new is stored under the key a device that left knows (SYNC-60.4).
    if (group.rotation_needed) return rotationNeeded(transaction, groupId);
    if (epoch !== Number(group.epoch)) {
      return { error: 'epoch', epoch: Number(group.epoch) };
    }
    // Two hexadecimal characters write one byte.
    const bytes = fresh.reduce(
      (sum, { content }) => sum + content.length / 2,
      0,
    );
    if (Number(group.stored_bytes) + bytes > GROUP_CONTENT_LIMIT) {
      return { error: 'group-full' };
    }
    // PostgreSQL takes the new events as one JSON text and decodes each content
    // itself. What the group's row counts is what this statement stored.
    await transaction`
      WITH stored AS (
        INSERT INTO group_events
          (group_id, sequence, id, device_id, epoch, received_at_ms, content)
        SELECT
          ${groupId}::uuid,
          ${group.last_sequence}::bigint + sent.position,
          (sent.event->>'id')::uuid,
          ${deviceId}::uuid,
          ${epoch}::bigint,
          ${now}::bigint,
          decode(sent.event->>'content', 'hex')
        FROM jsonb_array_elements(${JSON.stringify(fresh)}::text::jsonb)
          WITH ORDINALITY AS sent (event, position)
        RETURNING size
      )
      UPDATE groups
      SET last_sequence = last_sequence + (SELECT count(*) FROM stored),
          stored_bytes = stored_bytes + (SELECT sum(size) FROM stored)
      WHERE id = ${groupId}`;
    fresh.forEach(({ id }, index) =>
      sequences.set(id, Number(group.last_sequence) + index + 1),
    );
  }
  return {
    events: events.map(({ id }) => ({ id, sequence: sequences.get(id)! })),
  };
}

type DownloadResult =
  | { page: EventsPageResponse; snapshotNeededBy: string[] }
  | SnapshotNeededResponse
  | ContinueResponse
  | EventMembershipRefusal
  | EventApiRefusal;

const SNAPSHOT_REQUEST_WINDOW_MS = 30 * 24 * 60 * 60 * 1_000;

/**
 * Whether a device that is marked as waiting for a snapshot at `now` starts to wait then
 * (SYNC-363.1): it was not marked before, or so long ago that the others are no longer
 * told that it waits (SYNC-162.1).
 */
export const startsToWait = (markedAtMs: string | null, now: number) =>
  markedAtMs === null || Number(markedAtMs) < now - SNAPSHOT_REQUEST_WINDOW_MS;

/**
 * Records the requested cursor and whether the device is waiting for a snapshot.
 * A page discards the recipient's snapshot when the cursor reaches its sequence, and the
 * handover the device was approved with: it has its snapshot in by now (SHARING-185.1).
 */
export function readPage(
  sql: Sql,
  download: { groupId: string; deviceId: string; after: number; now: number },
  /** Gets the notice to the group's other member devices when the device starts to wait. */
  news: RoomNews,
): Promise<DownloadResult> {
  const { groupId, deviceId, after, now } = download;
  return sql.begin<DownloadResult>(
    'isolation level read committed',
    async (tx) => {
      // Downloads share the lock. Uploads and cleanup wait until the page, progress
      // and any deletion of the recipient's snapshot have committed.
      const member = await lockEventGroup(tx, groupId, deviceId, 'download');
      if ('error' in member) return member;
      if (after > Number(member.last_sequence)) return { error: 'request' };
      // A phone that has caught up is told to rotate, and no progress is recorded
      // (SYNC-57.3). One that is behind gets its page first.
      if (member.rotation_needed && after === Number(member.last_sequence)) {
        return rotationNeeded(tx, groupId);
      }

      // The cleared prefix ends just before the first retained event, or at the last
      // assigned number when none remain. Read it after acquiring the group lock.
      // What it was marked with before is read in the statement's own snapshot.
      const [progress] = await tx<
        { cleared_to: string; marked_at_ms: string | null }[]
      >`
        WITH cleared AS (
          SELECT coalesce(min(sequence) - 1, ${member.last_sequence}::bigint) AS cleared_to
          FROM group_events WHERE group_id = ${groupId}
        ), before AS (
          SELECT snapshot_needed_at_ms AS marked_at_ms FROM group_members
          WHERE group_id = ${groupId} AND device_id = ${deviceId}
        )
        UPDATE group_members SET progress_cursor = ${after}, progress_at_ms = ${now},
          snapshot_needed_at_ms = CASE WHEN ${after}::bigint < cleared_to THEN ${now}::bigint END
        FROM cleared, before
        WHERE group_id = ${groupId} AND device_id = ${deviceId}
        RETURNING cleared_to, before.marked_at_ms`;
      const clearedTo = Number(progress.cleared_to);
      const members = membersWithSnapshots(tx, groupId);
      if (after < clearedTo) {
        if (startsToWait(progress.marked_at_ms, now)) {
          await news.toMembers(tx, groupId, 'ledger', deviceId);
        }
        // Other downloads share the group lock. Check their marks, cursors and
        // complete snapshots in one statement so all three see the same commits.
        const [group] = await tx<{ can_continue: boolean }[]>`
          SELECT NOT EXISTS (
            SELECT FROM (${members}) m
            WHERE m.sequence > ${after} OR (m.device_id <> ${deviceId}
              AND (m.snapshot_needed_at_ms IS NULL OR m.progress_cursor > ${after}))
          ) AS can_continue`;
        return group.can_continue
          ? { error: 'continue', after: clearedTo }
          : { error: 'snapshot-needed' };
      }

      // Read one event past a full page to tell whether more follow, and decode only
      // the contents the page returns (SYNC-57.3).
      const events = await tx<
        {
          id: string;
          sequence: string;
          device_id: string;
          epoch: string;
          received_at_ms: string;
          content: string;
          following: number;
        }[]
      >`
        WITH discarded AS (
          DELETE FROM group_snapshots
          WHERE group_id = ${groupId} AND recipient = ${deviceId} AND sequence <= ${after}
        ), fetched AS (
          DELETE FROM invite_handovers h USING group_invites i
          WHERE h.code = i.code AND i.group_id = ${groupId} AND h.device_id = ${deviceId}
        )
        SELECT id, sequence, device_id, epoch, received_at_ms,
          encode(content, 'hex') AS content, following
        FROM (
          SELECT *,
            sum(size) OVER (ORDER BY sequence) AS bytes,
            (count(*) OVER ())::int AS following
          FROM (
            SELECT * FROM group_events
            WHERE group_id = ${groupId} AND sequence > ${after}::bigint
            ORDER BY sequence
            LIMIT ${PAGE_EVENT_LIMIT + 1}
          ) AS next
        ) AS counted
        WHERE bytes <= ${PAGE_CONTENT_LIMIT}
        ORDER BY sequence
        LIMIT ${PAGE_EVENT_LIMIT}`;

      const waiting = await tx<{ device_id: string }[]>`
        SELECT m.device_id FROM (${members}) m
        WHERE m.device_id <> ${deviceId}
          AND m.snapshot_needed_at_ms >= ${now - SNAPSHOT_REQUEST_WINDOW_MS}
          AND (m.sequence IS NULL OR m.sequence < ${clearedTo})
        ORDER BY m.snapshot_needed_at_ms, m.device_id`;
      const page: EventsPageResponse = {
        events: events.map((event) => ({
          id: event.id,
          sequence: Number(event.sequence),
          deviceId: event.device_id,
          epoch: Number(event.epoch),
          receivedAtMs: Number(event.received_at_ms),
          content: event.content,
        })),
        // The largest event fits a page several times, so a page with no event has none
        // after it either.
        more: events.length > 0 && events[0].following > events.length,
      };
      return { page, snapshotNeededBy: waiting.map((m) => m.device_id) };
    },
  ) as Promise<DownloadResult>;
}
