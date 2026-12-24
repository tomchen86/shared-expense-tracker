import {
  TRANSFER_APPROVED_MS,
  TRANSFER_OPEN_MS,
  type ApproveTransferRequest,
  type FinishTransferRequest,
  type FinishTransferResponse,
  type TransferExpiryResponse,
  type TransferGroup,
  type TransferRefusal,
} from '@shared-expense/domain/api';
import type { TransactionSql } from 'postgres';
import type { Sql } from '../database/connect';
import { storeLockedGroupEvents, type LockedGroup } from '../sync/groups';
import { RoomNews } from '../sync/room-news';
import { forgetDevices, stillJoining, takeOutAsLeft } from './removal';

// A transfer (ADR-0051): a new device opens it, an old device approves it, naming its
// groups, and the new device takes the old one's place in every one of them with one
// request. The bundle goes between the two through the transfer's room and never comes
// here (SHARING-329.3).

export type TransferApiRefusal =
  | TransferRefusal
  | { error: 'request' }
  | { error: 'already-a-member' }
  | { error: 'group-full' };

// A device's opening of a transfer, its approval of one, and the finish of a transfer it
// approved take turns on a lock of that device: a device has one transfer open and one
// approved, and a finish sees the approval it read (SHARING-337.5).
const TRANSFER_LOCKS = 3;
/** A lock's number for an ID written in hexadecimal: a device's, or a transfer's. */
const lockKey = (id: string) => Number.parseInt(id.slice(0, 8), 16) | 0;
const lockDevice = (tx: TransactionSql, deviceId: string) =>
  tx`SELECT pg_advisory_xact_lock(${TRANSFER_LOCKS}, ${lockKey(deviceId)})`;

interface Transfer {
  opened_by: string;
  opened_at_ms: string;
  approved_by: string | null;
  approved_at_ms: string | null;
  finished_at_ms: string | null;
}

const findTransfer = async (
  sql: Sql | TransactionSql,
  transferId: string,
  forUpdate = false,
): Promise<Transfer | undefined> =>
  (
    await sql<Transfer[]>`
      SELECT opened_by, opened_at_ms, approved_by, approved_at_ms, finished_at_ms
      FROM live_transfers WHERE id = ${transferId}
      ${forUpdate ? sql`FOR UPDATE` : sql``}`
  )[0];

/** When an unfinished transfer stops being usable (SHARING-313.3). */
const expiresAtMs = (transfer: Transfer) =>
  transfer.approved_at_ms === null
    ? Number(transfer.opened_at_ms) + TRANSFER_OPEN_MS
    : Number(transfer.approved_at_ms) + TRANSFER_APPROVED_MS;

/** "Used" before "expired", for a transfer that is stored (SHARING-313.3, SHARING-319.2). */
function unusable(
  transfer: Transfer,
  now: number,
): TransferRefusal | undefined {
  if (transfer.finished_at_ms !== null) return { error: 'transfer-used' };
  if (now >= expiresAtMs(transfer)) return { error: 'transfer-expired' };
}

/**
 * Whether transfer `t` is stale (SHARING-313.3): the groups its approver is a member
 * device of are no longer the ones it named, each at that key epoch and none needing a
 * rotation; or one of them was deleted since the approval, whatever was created under
 * its ID afterwards, or the Worker deployed before recorded the approval and nobody
 * knows (sharing/0012). A part of a statement.
 */
const stale = (sql: Sql | TransactionSql) => sql`(
  (SELECT array_agg(group_id ORDER BY group_id) FROM group_members WHERE device_id = t.approved_by)
    IS DISTINCT FROM
  (SELECT array_agg(group_id ORDER BY group_id) FROM live_transfer_groups WHERE transfer_id = t.id)
  OR EXISTS (
    SELECT FROM live_transfer_groups tg
    WHERE tg.transfer_id = t.id AND tg.deleted_or_unknown
  )
  OR EXISTS (
    SELECT FROM live_transfer_groups tg JOIN groups g ON g.id = tg.group_id
    WHERE tg.transfer_id = t.id AND (g.epoch <> tg.epoch OR g.rotation_needed)
  )
)`;

const approvedGroups = (tx: Sql | TransactionSql, transferId: string) =>
  tx<{ group_id: string; epoch: string; cursor: string }[]>`
    SELECT group_id, epoch, cursor FROM live_transfer_groups
    WHERE transfer_id = ${transferId} ORDER BY position`;

/**
 * Opens the transfer of this ID for the device, or answers its repeat (SHARING-367.2).
 * An ID whose transfer was deleted is never opened again (SHARING-421.1).
 */
export function openTransfer(
  sql: Sql,
  transferId: string,
  deviceId: string,
  now: () => number,
): Promise<TransferExpiryResponse | TransferApiRefusal> {
  return sql.begin<TransferExpiryResponse | TransferApiRefusal>(
    'isolation level read committed',
    async (tx) => {
      await lockDevice(tx, deviceId);
      // Two devices that open one ID together take turns: the second reads the first's.
      await tx`SELECT pg_advisory_xact_lock(${TRANSFER_LOCKS}, ${lockKey(transferId)})`;
      const time = now();
      const transfer = await findTransfer(tx, transferId);
      if (transfer) {
        const refused = unusable(transfer, time);
        if (refused) return refused;
        if (transfer.opened_by !== deviceId) return { error: 'transfer-taken' };
        return {
          expiresAtMs: Number(transfer.opened_at_ms) + TRANSFER_OPEN_MS,
        };
      }
      // The digest of an ID outlives its transfer (sharing/0012): this ID was opened
      // before, and its transfer deleted since. Nothing is deleted for it.
      const [opened] = await tx`
        SELECT 1 FROM live_transfer_digests
        WHERE digest = sha256(decode(${transferId}, 'hex'))`;
      if (opened) return { error: 'no-transfer' };
      // Deleting a transfer deletes its approval and its groups. The insert stores the
      // ID's digest with the transfer, in a trigger. The transfers, then their groups'
      // rows, are locked first, in the order a leave that deletes those groups takes the
      // rows (`leaveGroups`): the delete takes them in an order of its own, and a leave
      // of two of the groups would wait for it in a ring. The transfer comes before its
      // rows because the cleanup locks an expired transfer first and deletes it, rows
      // included, under the groups' lock.
      await tx`
        SELECT FROM live_transfers
        WHERE opened_by = ${deviceId} AND finished_at_ms IS NULL
        ORDER BY id FOR UPDATE`;
      await tx`
        SELECT FROM live_transfer_groups tg JOIN live_transfers t ON t.id = tg.transfer_id
        WHERE t.opened_by = ${deviceId} AND t.finished_at_ms IS NULL
        ORDER BY tg.transfer_id, tg.group_id FOR UPDATE OF tg`;
      await tx`
        DELETE FROM live_transfers
        WHERE opened_by = ${deviceId} AND finished_at_ms IS NULL`;
      await tx`
        INSERT INTO live_transfers (id, opened_by, opened_at_ms)
        VALUES (${transferId}, ${deviceId}, ${time})`;
      return { expiresAtMs: time + TRANSFER_OPEN_MS };
    },
  ) as Promise<TransferExpiryResponse | TransferApiRefusal>;
}

const sameGroups = (
  sent: TransferGroup[],
  kept: { group_id: string; epoch: string; cursor: string }[],
) =>
  sent.length === kept.length &&
  sent.every(
    (group, index) =>
      group.groupId === kept[index].group_id &&
      group.epoch === Number(kept[index].epoch) &&
      group.cursor === Number(kept[index].cursor),
  );

/**
 * Records the device's approval of a transfer another device opened, or answers its
 * repeat (SHARING-368.1, SHARING-311.2), in the order of refusals of SHARING-319.2.
 */
export function approveTransfer(
  sql: Sql,
  transferId: string,
  deviceId: string,
  approval: ApproveTransferRequest,
  now: () => number,
): Promise<TransferExpiryResponse | TransferApiRefusal> {
  return sql.begin<TransferExpiryResponse | TransferApiRefusal>(
    'isolation level read committed',
    async (tx) => {
      await lockDevice(tx, deviceId);
      // The unfinished transfers this approval locks, before any group: the one asked
      // about and the ones it replaces. The cleanup locks in the order of their IDs
      // within each of its two statements, the expired unfinished transfers first and
      // the finished ones after, and the groups last; this takes the first statement's
      // kind of row in the same order, so neither waits for the other in a ring. A
      // finished transfer is left out: the cleanup may hold it while this holds an
      // expired one, and it is answered `transfer-used` without a lock. The device's
      // lock keeps any other approval of it from adding one meanwhile.
      await tx`
        SELECT FROM live_transfers
        WHERE finished_at_ms IS NULL
          AND (id = ${transferId} OR approved_by = ${deviceId})
        ORDER BY id FOR UPDATE`;
      // Read under its lock: of two devices that approve together, the second sees the
      // first, even for a transfer opened while the statement above waited, which it
      // did not lock. A cleanup that holds a finished transfer has already locked every
      // expired one it found, so this waits in no ring.
      const transfer = await findTransfer(tx, transferId, true);
      const time = now();
      if (!transfer || transfer.opened_by === deviceId) {
        return { error: 'no-transfer' };
      }
      const refused = unusable(transfer, time);
      if (refused) return refused;
      if (transfer.approved_by !== null) {
        if (transfer.approved_by !== deviceId) {
          return { error: 'transfer-taken' };
        }
        return sameGroups(approval.groups, await approvedGroups(tx, transferId))
          ? { expiresAtMs: expiresAtMs(transfer) }
          : { error: 'request' };
      }

      const groups = JSON.stringify(approval.groups);
      // The named groups, shared as a download shares them, until the commit. One that
      // is deleted after this waits, and then finds this approval's row to mark
      // (sharing/0012, SHARING-313.3). One that is not there, or was deleted while this
      // waited for it, is not among the rows: the check below wants a row for every
      // named group, so a group created under that ID before the check, which nothing
      // here holds, does not pass for it.
      const held = await tx`
        SELECT id FROM groups
        WHERE id IN (
          SELECT (g->>'groupId')::uuid
          FROM jsonb_array_elements(${groups}::text::jsonb) AS g
        )
        ORDER BY id FOR SHARE`;
      // Exactly the groups the device is a member device of, each at its epoch, none
      // past its last number and none that needs a rotation (SHARING-311.2).
      const [check] = await tx<{ fresh: boolean }[]>`
        WITH sent AS (
          SELECT (g->>'groupId')::uuid AS group_id, (g->>'epoch')::bigint AS epoch,
            (g->>'cursor')::bigint AS cursor
          FROM jsonb_array_elements(${groups}::text::jsonb) AS g
        )
        SELECT
          (SELECT array_agg(group_id ORDER BY group_id) FROM group_members
           WHERE device_id = ${deviceId})
            IS NOT DISTINCT FROM (SELECT array_agg(group_id ORDER BY group_id) FROM sent)
          AND NOT EXISTS (
            SELECT FROM sent JOIN groups g ON g.id = sent.group_id
            WHERE g.epoch <> sent.epoch OR g.rotation_needed
              OR sent.cursor > g.last_sequence
          )
          AND (SELECT count(*) FROM sent) = ${held.length}::bigint AS fresh`;
      if (!check.fresh) return { error: 'transfer-stale' };

      // The rows of the approval it replaces go with it: locked first, as in `openTransfer`.
      await tx`
        SELECT FROM live_transfer_groups tg JOIN live_transfers t ON t.id = tg.transfer_id
        WHERE t.approved_by = ${deviceId} AND t.finished_at_ms IS NULL
        ORDER BY tg.transfer_id, tg.group_id FOR UPDATE OF tg`;
      await tx`
        DELETE FROM live_transfers
        WHERE approved_by = ${deviceId} AND finished_at_ms IS NULL`;
      await tx`
        WITH approved AS (
          UPDATE live_transfers SET approved_by = ${deviceId}, approved_at_ms = ${time}
          WHERE id = ${transferId}
        )
        INSERT INTO live_transfer_groups
          (transfer_id, position, group_id, epoch, cursor, deleted_or_unknown)
        SELECT ${transferId}, g.position - 1, (g.value->>'groupId')::uuid,
          (g.value->>'epoch')::bigint, (g.value->>'cursor')::bigint, false
        FROM jsonb_array_elements(${groups}::text::jsonb)
          WITH ORDINALITY AS g (value, position)`;
      return { expiresAtMs: time + TRANSFER_APPROVED_MS };
    },
  ) as Promise<TransferExpiryResponse | TransferApiRefusal>;
}

/**
 * Whether the device may connect to the transfer's room, and as which side: the device
 * that opened it receives, any other sends (SHARING-369.1, SHARING-313.3).
 */
export async function transferRoomSide(
  sql: Sql,
  transferId: string,
  deviceId: string,
  now: number,
): Promise<'receiver' | 'sender' | TransferRefusal> {
  const transfer = await findTransfer(sql, transferId);
  if (!transfer) return { error: 'no-transfer' };
  return (
    unusable(transfer, now) ??
    (transfer.opened_by === deviceId ? 'receiver' : 'sender')
  );
}

/** A refusal that undoes what the finish's transaction wrote before it. */
class Undone {
  constructor(readonly refusal: TransferApiRefusal) {}
}

type FinishResult = FinishTransferResponse | TransferApiRefusal;

/**
 * Finishes a transfer in one transaction (SHARING-314.3 to 316.2): for each of its
 * groups it stores the request's events, replaces the device that approved it with the
 * one that opened it and sends this, and marks the group as needing a rotation; it keeps
 * what a repeat of the request is answered with. An approval to join that the device has
 * not finished joining by gives way to the transfer in those groups (SHARING-501.1), and
 * in any other group the device is out as if it had left (SHARING-515.1): it has replaced
 * its data, so it would never finish joining. It deletes the device's requests to join,
 * in every group, and has the connections kept for them closed (SHARING-420.2,
 * SHARING-422.2).
 */
export async function finishTransfer(
  sql: Sql,
  transferId: string,
  deviceId: string,
  finish: FinishTransferRequest,
  now: () => number,
  /** Gets the notices of each group it changes, and what it closes there (SYNC-361.1, SYNC-362.1, SYNC-363.1, SHARING-422.2). */
  news: RoomNews,
): Promise<FinishResult> {
  // Kept apart until the transaction is done: a refusal that undoes it tells nobody.
  const finished = new RoomNews();
  try {
    return (await sql.begin<FinishResult>(
      'isolation level read committed',
      async (tx) => {
        // The approver's lock before the row's, as its next approval takes them. An
        // approval of this transfer never changes; a transfer deleted and opened again
        // under this ID meanwhile is read once more.
        let transfer = await findTransfer(tx, transferId);
        for (let locked = ''; transfer?.approved_by;) {
          if (transfer.approved_by === locked) break;
          locked = transfer.approved_by;
          await lockDevice(tx, locked);
          transfer = await findTransfer(tx, transferId, true);
        }
        const time = now();
        if (
          !transfer ||
          transfer.opened_by !== deviceId ||
          transfer.approved_by === null
        ) {
          return { error: 'no-transfer' };
        }
        if (transfer.finished_at_ms !== null) {
          return repeatedFinish(tx, transferId, finish);
        }
        const refused = unusable(transfer, time);
        if (refused) return refused;

        const named = await approvedGroups(tx, transferId);
        const cursors = new Map(named.map((g) => [g.group_id, g.cursor]));
        // Every group of the transfer, and every other one where the device has a request
        // or an approval it may not have finished joining by, locked in one statement and
        // one order, so that two finishes and any other request of one group take turns
        // without waiting on each other. What the device has in the others is read again
        // below: the requests this waited for may have changed it.
        // ponytail: reads both tables whole, as their keys start with the code; index them
        // by device if there are ever enough rows for a finish to notice.
        const groups = await tx<(LockedGroup & { id: string })[]>`
          SELECT id, epoch, last_sequence, stored_bytes, rotation_needed FROM groups
          WHERE id IN (
            SELECT jsonb_array_elements_text(
              ${JSON.stringify([...cursors.keys()])}::text::jsonb)::uuid
            UNION ALL
            SELECT group_id FROM group_invites WHERE code IN (
              SELECT code FROM invite_join_requests WHERE device_id = ${deviceId}
              UNION ALL
              SELECT code FROM invite_handovers WHERE device_id = ${deviceId}))
          ORDER BY id FOR UPDATE`;
        const [state] = await tx<{ stale: boolean; member: boolean }[]>`
          SELECT ${stale(tx)} AS stale,
            EXISTS (SELECT FROM group_members m JOIN live_transfer_groups tg
              ON tg.group_id = m.group_id AND tg.transfer_id = t.id
              WHERE m.device_id = ${deviceId} AND NOT ${stillJoining(tx)}) AS member
          FROM live_transfers t WHERE t.id = ${transferId}`;
        if (state.stale) return { error: 'transfer-stale' };
        if (
          finish.groups.length !== cursors.size ||
          !finish.groups.every(({ groupId }) => cursors.has(groupId))
        ) {
          return { error: 'request' };
        }
        if (state.member) return { error: 'already-a-member' };

        // The device's own request to join one of these groups holds its invite's row
        // from its first statement to its commit. The finish takes that row too, after
        // its groups as an approval to join does: the request is stored before the
        // delete below reads, or it waits and, in a group of the transfer, finds the
        // device a member device (SHARING-337.5).
        const locked = new Map(groups.map((group) => [group.id, group]));
        const held = tx`SELECT jsonb_array_elements_text(
          ${JSON.stringify([...locked.keys()])}::text::jsonb)::uuid`;
        await tx`
          SELECT FROM group_invites
          WHERE group_id = ANY (ARRAY(${held})) AND card IS NOT NULL
          ORDER BY code FOR UPDATE`;

        const answer: FinishTransferResponse = { groups: [] };
        for (const { groupId, events } of finish.groups) {
          const group = locked.get(groupId)!;
          const stored = await storeLockedGroupEvents(tx, group, {
            groupId,
            deviceId,
            epoch: Number(group.epoch),
            events,
            now: time,
          });
          if ('error' in stored) throw new Undone({ error: 'group-full' });
          answer.groups.push({ groupId, events: stored.events });
          // Nothing of an approval the new device has not finished joining by stays, its
          // settings and the times of its last pushes included (SHARING-501.1).
          await forgetDevices(tx, groupId, [deviceId], 'leave');
          // The new device takes over the old one's notification settings, and not the
          // times of its last pushes (SHARING-458.1). The old one's row is locked, so a
          // change of its settings is in it by now, or finds it gone. Admission also
          // forgets that this device was replaced here (sharing/0006).
          await tx`
            WITH admitted AS (
              INSERT INTO group_members (group_id, device_id, progress_cursor, progress_at_ms,
                notify_join_requests, notify_expenses, notify_repayments)
              SELECT group_id, ${deviceId}, ${cursors.get(groupId)!}, ${time},
                notify_join_requests, notify_expenses, notify_repayments
              FROM group_members
              WHERE group_id = ${groupId} AND device_id = ${transfer.approved_by}
              FOR UPDATE
            )
            UPDATE groups SET rotation_needed = true WHERE id = ${groupId}`;
          await forgetDevices(tx, groupId, [transfer.approved_by], 'transfer');
          finished.outOfGroup(groupId, transfer.approved_by);
          await finished.ledgerIfNew(tx, groupId, group, stored, deviceId);
        }
        // The device has no request left in any group (SHARING-420.2). The connection it
        // kept for one is closed once this has committed, and nobody is told of a request
        // (SHARING-422.2).
        const asked = await tx<{ group_id: string }[]>`
          WITH gone AS (
            DELETE FROM invite_join_requests r USING group_invites i
            WHERE r.code = i.code AND i.group_id = ANY (ARRAY(${held}))
              AND r.device_id = ${deviceId}
            RETURNING i.group_id
          )
          SELECT DISTINCT group_id FROM gone`;
        for (const { group_id } of asked) {
          finished.closeApplicants(group_id, { deviceId });
        }
        // The loop above has ended every approval in the groups of the transfer, so what
        // the device still joins by is in the others (SHARING-515.1).
        const unjoined = await tx<{ group_id: string }[]>`
          SELECT m.group_id FROM group_members m
          WHERE m.device_id = ${deviceId} AND m.group_id = ANY (ARRAY(${held}))
            AND ${stillJoining(tx)}`;
        await takeOutAsLeft(
          tx,
          unjoined.map(({ group_id }) => group_id),
          deviceId,
          finished,
        );
        await tx`
          WITH removed AS (
            DELETE FROM push_tokens WHERE device_id = ${transfer.approved_by}
          ), kept AS (
            INSERT INTO live_transfer_events (transfer_id, group_id, event_id, sequence)
            SELECT ${transferId}, (g->>'groupId')::uuid, (e->>'id')::uuid,
              (e->>'sequence')::bigint
            FROM jsonb_array_elements(${JSON.stringify(answer.groups)}::text::jsonb) AS g,
              jsonb_array_elements(g->'events') AS e
          )
          UPDATE live_transfers SET finished_at_ms = ${time} WHERE id = ${transferId}`;
        news.take(finished);
        return answer;
      },
    )) as FinishResult;
  } catch (error) {
    if (error instanceof Undone) return error.refusal;
    throw error;
  }
}

/**
 * The answer the device that finished the transfer got, when it names the same groups
 * and events again (SHARING-316.2).
 */
async function repeatedFinish(
  tx: TransactionSql,
  transferId: string,
  finish: FinishTransferRequest,
): Promise<FinishResult> {
  const rows = await tx<
    { group_id: string; event_id: string; sequence: string }[]
  >`
    SELECT group_id, event_id, sequence FROM live_transfer_events
    WHERE transfer_id = ${transferId}`;
  const kept = new Map<string, Map<string, number>>();
  for (const row of rows) {
    const sequences = kept.get(row.group_id) ?? new Map<string, number>();
    kept.set(row.group_id, sequences.set(row.event_id, Number(row.sequence)));
  }
  const same =
    finish.groups.length === kept.size &&
    finish.groups.every(({ groupId, events }) => {
      const sequences = kept.get(groupId);
      return (
        sequences !== undefined &&
        events.length === sequences.size &&
        events.every(({ id }) => sequences.has(id))
      );
    });
  if (!same) return { error: 'request' };
  return {
    groups: finish.groups.map(({ groupId, events }) => ({
      groupId,
      events: events.map(({ id }) => ({
        id,
        sequence: kept.get(groupId)!.get(id)!,
      })),
    })),
  };
}
