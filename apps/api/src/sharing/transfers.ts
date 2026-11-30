import {
  TRANSFER_GUESS_LIMIT,
  TRANSFER_GUESS_WINDOW_MS,
  TRANSFER_LIFETIME_MS,
  type FinishTransferRequest,
  type FinishTransferResponse,
  type TransferChunkResponse,
  type TransferChunkStoredResponse,
  type TransferGroup,
  type TransferRefusal,
  type TransferResponse,
  type UploadTransferChunkRequest,
} from '@shared-expense/domain/api';
import type { TransactionSql } from 'postgres';
import type { Sql } from '../database/connect';
import { storeLockedGroupEvents, type LockedGroup } from '../sync/groups';
import { fromHex, toHex } from './hex';
import { forgetDevices } from './removal';

// A transfer (ADR-0048): the old device parks its encrypted bundle in chunks under the
// transfer ID, and a new device asks for it, downloads it and takes the old device's
// place in every group with one request. Nothing here reads more than one chunk's content
// at a time: a whole transfer is up to 64 MiB, and a Worker has 128 MB.

export type TransferApiRefusal =
  | TransferRefusal
  | { error: 'request' }
  | { error: 'already-a-member' }
  | { error: 'group-full' };

// A transfer's start and its finish take turns on a lock of the device that starts it,
// so that a device has one transfer and a finish sees the transfer it read.
const TRANSFER_LOCKS = 3;
const lockKey = (uuid: string) => Number.parseInt(uuid.slice(0, 8), 16) | 0;
const lockDevice = (tx: TransactionSql, deviceId: string) =>
  tx`SELECT pg_advisory_xact_lock(${TRANSFER_LOCKS}, ${lockKey(deviceId)})`;

/** Whether transfer `t` is stale (SHARING-313.1), as a part of a statement. */
const stale = (sql: Sql | TransactionSql) => sql`(
  (SELECT array_agg(group_id ORDER BY group_id) FROM group_members WHERE device_id = t.device_id)
    IS DISTINCT FROM
  (SELECT array_agg(group_id ORDER BY group_id) FROM transfer_groups WHERE transfer_id = t.id)
  OR EXISTS (
    SELECT FROM transfer_groups tg JOIN groups g ON g.id = tg.group_id
    WHERE tg.transfer_id = t.id AND (g.epoch <> tg.epoch OR g.rotation_needed)
  )
)`;

/** Too many guesses, while the device was told "no such transfer" 10 times this hour (SHARING-318.1). */
async function guesses(
  sql: Sql | TransactionSql,
  deviceId: string,
  now: number,
): Promise<TransferRefusal | undefined> {
  const [tenth] = await sql<{ missed_at_ms: string }[]>`
    SELECT missed_at_ms FROM transfer_misses
    WHERE device_id = ${deviceId} AND missed_at_ms > ${now - TRANSFER_GUESS_WINDOW_MS}
    ORDER BY missed_at_ms DESC
    OFFSET ${TRANSFER_GUESS_LIMIT - 1} LIMIT 1`;
  if (tenth) {
    return {
      error: 'too-many-guesses',
      retryAfterMs: Number(tenth.missed_at_ms) + TRANSFER_GUESS_WINDOW_MS - now,
    };
  }
}

/** "No such transfer", counted as one of the device's guesses. */
async function noTransfer(
  sql: Sql | TransactionSql,
  deviceId: string,
  now: number,
): Promise<TransferRefusal> {
  await sql`
    INSERT INTO transfer_misses (device_id, missed_at_ms) VALUES (${deviceId}, ${now})`;
  return { error: 'no-transfer' };
}

const expired = (startedAtMs: string, now: number) =>
  now >= Number(startedAtMs) + TRANSFER_LIFETIME_MS;

const sameGroups = (a: TransferGroup[], b: TransferGroup[]) =>
  JSON.stringify(
    a.map(({ groupId, epoch, cursor }) => [groupId, epoch, cursor]),
  ) ===
  JSON.stringify(
    b.map(({ groupId, epoch, cursor }) => [groupId, epoch, cursor]),
  );

/**
 * Stores one chunk of the device's transfer, or starts the transfer with chunk 0
 * (SHARING-309.1 to 311.1), in the order of refusals of SHARING-319.1.
 */
export function uploadTransferChunk(
  sql: Sql,
  transferId: string,
  index: number,
  deviceId: string,
  upload: UploadTransferChunkRequest,
  now: () => number,
): Promise<TransferChunkStoredResponse | TransferApiRefusal> {
  return sql.begin<TransferChunkStoredResponse | TransferApiRefusal>(
    'isolation level read committed',
    async (tx) => {
      await lockDevice(tx, deviceId);
      const time = now();
      // A share lock, so a new transfer of its device cannot delete it under this chunk.
      const [transfer] = await tx<
        {
          device_id: string;
          chunk_count: number;
          started_at_ms: string;
          finished_by: string | null;
          groups: string;
          stored: boolean;
        }[]
      >`
        SELECT t.device_id, t.chunk_count, t.started_at_ms, t.finished_by,
          (SELECT json_agg(json_build_object('groupId', group_id, 'epoch', epoch,
            'cursor', cursor) ORDER BY position) FROM transfer_groups
           WHERE transfer_id = t.id)::text AS groups,
          EXISTS (SELECT FROM transfer_chunks
            WHERE transfer_id = t.id AND chunk_index = ${index}) AS stored
        FROM transfers t WHERE t.id = ${transferId}
        FOR SHARE OF t`;

      if (transfer) {
        if (transfer.device_id !== deviceId) return { error: 'no-transfer' };
        if (transfer.finished_by !== null) return { error: 'transfer-used' };
        if (expired(transfer.started_at_ms, time)) {
          return { error: 'transfer-expired' };
        }
        if (
          upload.count !== transfer.chunk_count ||
          !sameGroups(upload.groups, JSON.parse(transfer.groups)) ||
          index >= transfer.chunk_count
        ) {
          return { error: 'request' };
        }
        if (!transfer.stored) {
          await tx`
            INSERT INTO transfer_chunks (transfer_id, chunk_index, content)
            VALUES (${transferId}, ${index}, decode(${upload.content}, 'hex'))
            ON CONFLICT DO NOTHING`;
        }
        return {
          index,
          expiresAtMs: Number(transfer.started_at_ms) + TRANSFER_LIFETIME_MS,
        };
      }

      if (index !== 0) return { error: 'no-transfer' };
      const groups = JSON.stringify(upload.groups);
      // Exactly the groups the device is a member device of, each at its epoch, none
      // past its last number and none that needs a rotation (SHARING-311.1).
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
          ) AS fresh`;
      if (!check.fresh) return { error: 'transfer-stale' };

      // Deleting a transfer deletes its groups and its chunks.
      await tx`
        DELETE FROM transfers WHERE device_id = ${deviceId} AND finished_by IS NULL`;
      await tx`
        WITH started AS (
          INSERT INTO transfers (id, device_id, chunk_count, started_at_ms)
          VALUES (${transferId}, ${deviceId}, ${upload.count}, ${time})
          RETURNING id
        ), named AS (
          INSERT INTO transfer_groups (transfer_id, position, group_id, epoch, cursor)
          SELECT started.id, g.position - 1, (g.value->>'groupId')::uuid,
            (g.value->>'epoch')::bigint, (g.value->>'cursor')::bigint
          FROM started, jsonb_array_elements(${groups}::text::jsonb)
            WITH ORDINALITY AS g (value, position)
        )
        INSERT INTO transfer_chunks (transfer_id, chunk_index, content)
        SELECT id, 0, decode(${upload.content}, 'hex') FROM started`;
      return { index: 0, expiresAtMs: time + TRANSFER_LIFETIME_MS };
    },
  ) as Promise<TransferChunkStoredResponse | TransferApiRefusal>;
}

/**
 * Answers a question for a transfer, with its chunk count, or the download of one of its
 * chunks (SHARING-312.1, 313.1), in the order of refusals of SHARING-319.1.
 */
export async function readTransfer(
  sql: Sql,
  transferId: string,
  deviceId: string,
  /** The chunk to download; undefined for the question. */
  index: number | undefined,
  now: number,
): Promise<TransferResponse | TransferChunkResponse | TransferApiRefusal> {
  const refused = await guesses(sql, deviceId, now);
  if (refused) return refused;
  // One statement, so the transfer, its staleness and its chunk are of one moment.
  const [transfer] = await sql<
    {
      chunk_count: number;
      started_at_ms: string;
      finished_by: string | null;
      chunks: number;
      stale: boolean;
      content: string | null;
    }[]
  >`
    SELECT t.chunk_count, t.started_at_ms, t.finished_by,
      (SELECT count(*) FROM transfer_chunks WHERE transfer_id = t.id)::int AS chunks,
      ${stale(sql)} AS stale,
      (SELECT encode(content, 'hex') FROM transfer_chunks
       WHERE transfer_id = t.id AND chunk_index = ${index ?? -1}) AS content
    FROM transfers t WHERE t.id = ${transferId}`;
  if (
    !transfer ||
    (transfer.finished_by === null && transfer.chunks < transfer.chunk_count)
  ) {
    return noTransfer(sql, deviceId, now);
  }
  if (transfer.finished_by !== null) return { error: 'transfer-used' };
  if (expired(transfer.started_at_ms, now)) {
    return { error: 'transfer-expired' };
  }
  if (transfer.stale) return { error: 'transfer-stale' };
  if (index === undefined) return { count: transfer.chunk_count };
  if (transfer.content === null) return { error: 'request' };
  return { content: transfer.content };
}

/** A refusal that undoes what the finish's transaction wrote before it. */
class Undone {
  constructor(readonly refusal: TransferApiRefusal) {}
}

type FinishResult = FinishTransferResponse | TransferApiRefusal;

/**
 * Finishes a transfer in one transaction (SHARING-314.1 to 316.1): for each of its
 * groups it stores the request's events, replaces the device that started it with the
 * one that sends this, and marks the group as needing a rotation; it deletes the chunks
 * and keeps what a repeat of the request is answered with.
 */
export async function finishTransfer(
  sql: Sql,
  transferId: string,
  deviceId: string,
  finish: FinishTransferRequest,
  now: () => number,
): Promise<FinishResult> {
  // Only a digest of the token is compared, and the token is kept nowhere (SHARING-329.1).
  const tokenId = toHex(
    new Uint8Array(
      await crypto.subtle.digest('SHA-256', fromHex(finish.token)),
    ),
  );
  try {
    return (await sql.begin<FinishResult>(
      'isolation level read committed',
      async (tx) => {
        const [found] = await tx<{ device_id: string }[]>`
          SELECT device_id FROM transfers WHERE id = ${transferId}`;
        if (found) await lockDevice(tx, found.device_id);
        const time = now();
        const refused = await guesses(tx, deviceId, time);
        if (refused) return refused;

        const [transfer] = await tx<
          {
            device_id: string;
            chunk_count: number;
            started_at_ms: string;
            finished_by: string | null;
            chunks: number;
          }[]
        >`
          SELECT t.device_id, t.chunk_count, t.started_at_ms, t.finished_by,
            (SELECT count(*) FROM transfer_chunks WHERE transfer_id = t.id)::int AS chunks
          FROM transfers t WHERE t.id = ${transferId}
          FOR UPDATE OF t`;
        if (
          !transfer ||
          tokenId !== transferId ||
          (transfer.finished_by === null &&
            transfer.chunks < transfer.chunk_count)
        ) {
          return noTransfer(tx, deviceId, time);
        }
        if (transfer.finished_by !== null) {
          return transfer.finished_by === deviceId
            ? repeatedFinish(tx, transferId, finish)
            : { error: 'transfer-used' };
        }
        if (expired(transfer.started_at_ms, time)) {
          return { error: 'transfer-expired' };
        }

        const named = await tx<{ group_id: string; cursor: string }[]>`
          SELECT group_id, cursor FROM transfer_groups WHERE transfer_id = ${transferId}`;
        const cursors = new Map(named.map((g) => [g.group_id, g.cursor]));
        // Every group of the transfer, locked in one order, so that two finishes and
        // any other request of one group take turns without waiting on each other.
        const groups = await tx<(LockedGroup & { id: string })[]>`
          SELECT id, epoch, last_sequence, stored_bytes, rotation_needed FROM groups
          WHERE id IN (SELECT jsonb_array_elements_text(
            ${JSON.stringify([...cursors.keys()])}::text::jsonb)::uuid)
          ORDER BY id FOR UPDATE`;
        const [state] = await tx<{ stale: boolean; member: boolean }[]>`
          SELECT ${stale(tx)} AS stale,
            EXISTS (SELECT FROM group_members m JOIN transfer_groups tg
              ON tg.group_id = m.group_id AND tg.transfer_id = t.id
              WHERE m.device_id = ${deviceId}) AS member
          FROM transfers t WHERE t.id = ${transferId}`;
        if (state.stale) return { error: 'transfer-stale' };
        if (
          finish.groups.length !== cursors.size ||
          !finish.groups.every(({ groupId }) => cursors.has(groupId))
        ) {
          return { error: 'request' };
        }
        if (deviceId === transfer.device_id || state.member) {
          return { error: 'already-a-member' };
        }

        const locked = new Map(groups.map((group) => [group.id, group]));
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
          await forgetDevices(tx, groupId, [transfer.device_id], 'transfer');
          // Admission also forgets that this device was replaced here (sharing/0006).
          await tx`
            WITH admitted AS (
              INSERT INTO group_members (group_id, device_id, progress_cursor, progress_at_ms)
              VALUES (${groupId}, ${deviceId}, ${cursors.get(groupId)!}, ${time})
            )
            UPDATE groups SET rotation_needed = true WHERE id = ${groupId}`;
        }
        await tx`
          WITH chunks AS (
            DELETE FROM transfer_chunks WHERE transfer_id = ${transferId}
          ), kept AS (
            INSERT INTO transfer_events (transfer_id, group_id, event_id, sequence)
            SELECT ${transferId}, (g->>'groupId')::uuid, (e->>'id')::uuid,
              (e->>'sequence')::bigint
            FROM jsonb_array_elements(${JSON.stringify(answer.groups)}::text::jsonb) AS g,
              jsonb_array_elements(g->'events') AS e
          )
          UPDATE transfers SET finished_by = ${deviceId}, finished_at_ms = ${time}
          WHERE id = ${transferId}`;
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
 * and events again (SHARING-316.1).
 */
async function repeatedFinish(
  tx: TransactionSql,
  transferId: string,
  finish: FinishTransferRequest,
): Promise<FinishResult> {
  const rows = await tx<
    { group_id: string; event_id: string; sequence: string }[]
  >`
    SELECT group_id, event_id, sequence FROM transfer_events
    WHERE transfer_id = ${transferId}`;
  const kept = new Map<string, Map<string, number>>();
  for (const row of rows) {
    if (!kept.has(row.group_id)) kept.set(row.group_id, new Map());
    kept.get(row.group_id)!.set(row.event_id, Number(row.sequence));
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
