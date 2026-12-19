import type { Sql } from './database/connect';
import {
  GROUP_CREATION_WINDOW_MS,
  TRANSFER_APPROVED_MS,
  TRANSFER_OPEN_MS,
} from '@shared-expense/domain/api';
import { CLOCK_TOLERANCE_MS, REGISTRATION_WINDOW_MS } from './sharing/devices';
import { leaveGroups } from './sharing/removal';

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1_000;

/**
 * Clears event prefixes, old request and registration records, the records of creating a
 * group that are 24 hours old, and the cards and join requests of expired invites
 * (ADR-0033, SYNC-134.3 to SYNC-144.1, SYNC-151.1, SYNC-379.1).
 * A snapshot goes when the group is cleared past it or it began over 30 days ago
 * (SYNC-147.1, SYNC-148.1). An unfinished transfer goes once it expires, and a finished
 * one's record once the device that finished it is in none of its groups (SYNC-321.2,
 * SYNC-322.2). A device that was approved and has not downloaded a page for over 30 days
 * leaves its group (SYNC-152.1); no other device does (SYNC-141.6). `now` is the API's
 * time in milliseconds since the Unix epoch.
 *
 * It runs on Node as on Workers, on whatever client it is given. Only the Workers entry
 * file knows that a Cron trigger starts it (SYNC-145.2).
 */
export async function cleanUp(sql: Sql, now: number): Promise<void> {
  const retainFromMs = now - THIRTY_DAYS_MS;
  await sql.begin('isolation level read committed', async (tx) => {
    // A waiting EXCLUSIVE lock queues other groups' uploads and downloads behind it.
    await tx`SET LOCAL lock_timeout = '3s'`;
    await tx`DELETE FROM device_requests
      WHERE accepted_at_ms < ${now - 2 * CLOCK_TOLERANCE_MS}`;
    await tx`DELETE FROM device_registrations
      WHERE registered_at_ms <= ${now - REGISTRATION_WINDOW_MS}`;
    // These count for the limit only while they are newer than this (SYNC-378.1).
    await tx`DELETE FROM group_creations
      WHERE created_at_ms <= ${now - GROUP_CREATION_WINDOW_MS}`;
    const expired = tx`t.finished_at_ms IS NULL AND (
      t.approved_at_ms <= ${now - TRANSFER_APPROVED_MS}
      OR (t.approved_at_ms IS NULL AND t.opened_at_ms <= ${now - TRANSFER_OPEN_MS}))`;
    const left = tx`t.finished_at_ms IS NOT NULL AND NOT EXISTS (
      SELECT FROM live_transfer_groups tg JOIN group_members m
        ON m.group_id = tg.group_id AND m.device_id = t.opened_by
      WHERE tg.transfer_id = t.id)`;
    // The transfers to delete are locked before the groups' lock, and deleted only
    // under it. Locked before: a finish holds its transfer's lock while it waits for
    // its groups. Deleted under it: deleting a transfer deletes its groups' rows, and a
    // leave that deletes a group marks those rows while it holds the group
    // (sharing/0012), so a run that deleted them first and the leave would wait for
    // each other. A lock on the transfer holds no mark back. Two statements: a finish
    // that commits while the first waits for its row is not judged again with the
    // members the first one read before it.
    await tx`SELECT FROM live_transfers t WHERE ${expired}
      ORDER BY t.id FOR UPDATE OF t`;
    await tx`SELECT FROM live_transfers t WHERE ${left}
      ORDER BY t.id FOR UPDATE OF t`;

    // Uploads lock their group FOR UPDATE and downloads lock it FOR SHARE. The daily
    // sweep covers all groups, including any created while it waited for this lock.
    // Read the cutoffs in a fresh statement so they include progress committed during the wait.
    await tx`LOCK TABLE groups IN EXCLUSIVE MODE`;
    // Judged again, now that no finish, approval or leave goes on: deleting a transfer
    // deletes its groups and events. Under this lock the run waits for no transfer. One
    // that another request holds is one the statements above did not find, and it is
    // left to a later run, as it was when those statements deleted.
    await tx`
      WITH gone AS MATERIALIZED (
        SELECT t.id FROM live_transfers t WHERE ${expired}
        FOR UPDATE OF t SKIP LOCKED
      )
      DELETE FROM live_transfers t USING gone WHERE t.id = gone.id`;
    await tx`
      WITH gone AS MATERIALIZED (
        SELECT t.id FROM live_transfers t WHERE ${left}
        FOR UPDATE OF t SKIP LOCKED
      )
      DELETE FROM live_transfers t USING gone WHERE t.id = gone.id`;
    // A device approved over 30 days ago that has not downloaded a page since leaves,
    // before the cutoffs, so that its progress holds no event back (SYNC-152.1).
    await leaveGroups(
      tx,
      tx`SELECT m.group_id, m.device_id FROM group_members m
        WHERE m.progress_at_ms < ${retainFromMs} AND EXISTS (
          SELECT FROM invite_handovers h JOIN group_invites i ON i.code = h.code
          WHERE i.group_id = m.group_id AND h.device_id = m.device_id)`,
    );
    await tx`
      WITH cutoffs AS MATERIALIZED (
        SELECT g.id, greatest(
          -- An approved transfer that is not finished and has not expired counts as a
          -- member device's progress (SYNC-134.3).
          least(
            (SELECT min(coalesce(progress_cursor, 0)) FROM group_members WHERE group_id = g.id),
            (SELECT min(tg.cursor) FROM live_transfer_groups tg
             JOIN live_transfers t ON t.id = tg.transfer_id
             WHERE tg.group_id = g.id AND t.finished_at_ms IS NULL
               AND t.approved_at_ms > ${now - TRANSFER_APPROVED_MS})
          ),
          (SELECT max(sequence) FROM group_events
           WHERE group_id = g.id AND received_at_ms < ${retainFromMs})
        ) AS through
        FROM groups g WHERE g.stored_bytes > 0
      ), removed AS (
        DELETE FROM group_events e USING cutoffs c
        WHERE e.group_id = c.id AND e.sequence <= c.through
        RETURNING e.group_id, e.size
      )
      UPDATE groups g SET stored_bytes = g.stored_bytes - totals.bytes
      FROM (SELECT group_id, sum(size) AS bytes FROM removed GROUP BY group_id) totals
      WHERE g.id = totals.group_id`;
    // Read the cleared prefix from the events left by this run. Deleting the
    // envelope cascades to its chunks, including those of an incomplete snapshot.
    await tx`DELETE FROM group_snapshots s USING groups g
      WHERE s.group_id = g.id AND (
        s.started_at_ms < ${retainFromMs} OR s.sequence < coalesce(
          (SELECT min(sequence) - 1 FROM group_events WHERE group_id = g.id),
          g.last_sequence
        )
      )`;
    await tx`UPDATE group_invites SET card = NULL, cursor = NULL
      WHERE card IS NOT NULL AND expires_at_ms <= ${now}`;
    // Clearing the card waits for any applicant holding the invite row. A new
    // statement sees its committed request, even if putInvite cleared the card earlier.
    await tx`DELETE FROM invite_join_requests r USING group_invites i
      WHERE r.code = i.code AND i.expires_at_ms <= ${now}`;
  });
}
