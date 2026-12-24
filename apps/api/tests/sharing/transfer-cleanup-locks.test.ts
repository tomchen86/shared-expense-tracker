import { randomUUID } from 'node:crypto';
import postgres, { type TransactionSql } from 'postgres';
import {
  TRANSFER_APPROVED_MS,
  TRANSFER_OPEN_MS,
} from '@shared-expense/domain/api';
import { cleanUp } from '../../src/cleanup';
import { runMigrations } from '../../src/database/migrate';
import { migrations } from '../../src/migrations';
import { leaveGroup } from '../../src/sharing/removal';
import {
  approveTransfer,
  finishTransfer,
  openTransfer,
} from '../../src/sharing/transfers';
import { RoomNews } from '../../src/sync/room-news';
import { T, newPhone } from '../acceptance/sharing-api';
import { HOUR, newId } from '../acceptance/sharing-transfers-api';
import { BRISBANE } from '../acceptance/sync-api';
import { useTestDatabase } from '../support/database';

// What the acceptance tests of a move leave: the leave of a group's last member device
// and a cleanup that deletes a move naming that group, at once. The leave holds the
// group and marks the move's row of it (sharing/0012); the cleanup deletes that row and
// locks every group. Neither may wait for the other in a ring.

/** How long PostgreSQL gets to report a wait before the test fails: under the cleanup's own limit. */
const WAIT_MS = 2_000;

let clients: postgres.Sql[] = [];

// Declared before the database's hooks, which run after it: the clients end first.
afterEach(async () => {
  await Promise.all(clients.map((client) => client.end({ timeout: 2 })));
  clients = [];
});

const database = useTestDatabase();

beforeEach(async () => {
  await runMigrations(database.sql, migrations);
});

/** A client of one connection, with these settings, and that connection's process in PostgreSQL. */
async function client(connection: Record<string, string> = {}) {
  const sql = postgres(database.url, {
    max: 1,
    fetch_types: false,
    onnotice: () => undefined,
    connection,
  });
  clients.push(sql);
  const [{ pid }] = await sql<{ pid: number }[]>`
    SELECT pg_backend_pid() AS pid`;
  return { sql, pid };
}

/** Resolves once PostgreSQL says that `waiting` waits for one of `holders`. Each turn is a round trip: no timer. */
async function waitsFor(
  tx: TransactionSql,
  waiting: number,
  ...holders: number[]
) {
  const deadline = Date.now() + WAIT_MS;
  for (;;) {
    const [{ pids }] = await tx<{ pids: string }[]>`
      SELECT array_to_string(pg_blocking_pids(${waiting}::integer), ',') AS pids`;
    if (pids.split(',').some((pid) => holders.includes(Number(pid)))) return;
    if (Date.now() > deadline) {
      throw new Error(
        `${waiting} did not wait for ${holders.join(' or ')} in ${WAIT_MS} ms`,
      );
    }
  }
}

/** How the work ended, for a test that reads it later: it never rejects. */
const outcome = (work: Promise<unknown>) =>
  Promise.allSettled([work]).then(([ended]) => ended);

test.each([
  ['an approval that has expired', null],
  ['a finished move whose new phone is in none of its groups', T + 1_000],
])(
  'the leave of the last member device and a cleanup that deletes %s both end, whichever waits',
  async (_case, finishedAtMs) => {
    const [dana, fresh, taylor] = [newPhone(), newPhone(), newPhone()];
    for (const { deviceId, publicKey } of [dana, fresh, taylor]) {
      await database.sql`
        INSERT INTO devices (id, public_key)
        VALUES (${deviceId}, decode(${publicKey}, 'hex'))`;
    }
    // Dana's phone approved the move. Finished, it left the group to Taylor's phone,
    // and the new phone has left since.
    const last = finishedAtMs === null ? dana : taylor;
    await database.sql`INSERT INTO groups (id) VALUES (${BRISBANE})`;
    await database.sql`
      INSERT INTO group_members (group_id, device_id)
      VALUES (${BRISBANE}, ${last.deviceId})`;
    const X = newId();
    await database.sql`
      INSERT INTO live_transfers
        (id, opened_by, opened_at_ms, approved_by, approved_at_ms, finished_at_ms)
      VALUES (${X}, ${fresh.deviceId}, ${T}, ${dana.deviceId}, ${T + 500},
        ${finishedAtMs})`;
    await database.sql`
      INSERT INTO live_transfer_groups
        (transfer_id, position, group_id, epoch, cursor, deleted_or_unknown)
      VALUES (${X}, 0, ${BRISBANE}, 1, 0, false)`;
    const [leaving, sweeping] = [await client(), await client()];

    let left = outcome(Promise.resolve());
    let swept = outcome(Promise.resolve());
    await database.sql.begin(async (tx) => {
      const [{ pid }] = await tx<{ pid: number }[]>`
        SELECT pg_backend_pid() AS pid`;
      // Holds the leave back once it has its group, before it deletes anything.
      await tx`
        SELECT FROM group_members WHERE group_id = ${BRISBANE} FOR UPDATE`;
      left = outcome(
        leaveGroup(
          leaving.sql,
          BRISBANE,
          last.deviceId,
          () => T + 500 + HOUR,
          new RoomNews(),
        ),
      );
      await waitsFor(tx, leaving.pid, pid);
      swept = outcome(cleanUp(sweeping.sql, T + 500 + HOUR));
      await waitsFor(tx, sweeping.pid, leaving.pid);
    });

    expect({ left: await left, swept: await swept }).toEqual({
      left: { status: 'fulfilled', value: { deviceId: last.deviceId } },
      swept: { status: 'fulfilled', value: undefined },
    });
    const [kept] = await database.sql<{ groups: number; transfers: number }[]>`
      SELECT (SELECT count(*)::int FROM groups) AS groups,
        (SELECT count(*)::int FROM live_transfers) AS transfers`;
    expect(kept).toEqual({ groups: 0, transfers: 0 });
  },
);

// An approval that replaces the device's older approval, and a cleanup that runs at the
// new move's ten-minute boundary, at once. By the API's clock at the approval the new move
// is still open; by the cleanup's, a moment later, it has expired, as has the older one.
// The cleanup locks the moves it deletes in the order of their IDs; an approval that took
// the new move first and the older one second would wait for it in a ring when the older
// move's ID comes first.
test('an approval that replaces an older one and a cleanup at the new move’s expiry both end', async () => {
  const [dana, earlier, fresh] = [newPhone(), newPhone(), newPhone()];
  for (const { deviceId, publicKey } of [dana, earlier, fresh]) {
    await database.sql`
      INSERT INTO devices (id, public_key)
      VALUES (${deviceId}, decode(${publicKey}, 'hex'))`;
  }
  await database.sql`INSERT INTO groups (id) VALUES (${BRISBANE})`;
  await database.sql`
    INSERT INTO group_members (group_id, device_id)
    VALUES (${BRISBANE}, ${dana.deviceId})`;
  // The older move's ID first: the order in which the cleanup takes them.
  const [older, newer] = [newId(), newId()].sort();
  await database.sql`
    INSERT INTO live_transfers (id, opened_by, opened_at_ms, approved_by, approved_at_ms)
    VALUES (${older}, ${earlier.deviceId}, ${T}, ${dana.deviceId}, ${T + 500})`;
  await database.sql`
    INSERT INTO live_transfer_groups
      (transfer_id, position, group_id, epoch, cursor, deleted_or_unknown)
    VALUES (${older}, 0, ${BRISBANE}, 1, 0, false)`;
  const openedAtMs = T + 500 + HOUR;
  await database.sql`
    INSERT INTO live_transfers (id, opened_by, opened_at_ms)
    VALUES (${newer}, ${fresh.deviceId}, ${openedAtMs})`;
  const expiry = openedAtMs + TRANSFER_OPEN_MS;
  const [approving, sweeping] = [await client(), await client()];

  let approved = outcome(Promise.resolve());
  let swept = outcome(Promise.resolve());
  await database.sql.begin(async (tx) => {
    const [{ pid }] = await tx<{ pid: number }[]>`
      SELECT pg_backend_pid() AS pid`;
    // Holds the approval back at the new move's row, and the cleanup behind it.
    await tx`SELECT FROM live_transfers WHERE id = ${newer} FOR UPDATE`;
    approved = outcome(
      approveTransfer(
        approving.sql,
        newer,
        dana.deviceId,
        { groups: [{ groupId: BRISBANE, epoch: 1, cursor: 0 }] },
        () => expiry - 1,
      ),
    );
    await waitsFor(tx, approving.pid, pid);
    swept = outcome(cleanUp(sweeping.sql, expiry));
    await waitsFor(tx, sweeping.pid, approving.pid);
  });

  expect({ approved: await approved, swept: await swept }).toEqual({
    approved: {
      status: 'fulfilled',
      value: { expiresAtMs: expiry - 1 + TRANSFER_APPROVED_MS },
    },
    swept: { status: 'fulfilled', value: undefined },
  });
  const kept = await database.sql<{ id: string; approved_by: string }[]>`
    SELECT id, approved_by FROM live_transfers`;
  expect(kept).toEqual([{ id: newer, approved_by: dana.deviceId }]);
});

// An approval of a finished move, and a cleanup that deletes it, at once. The cleanup
// locks the expired moves first and the finished ones in a second statement; an approval
// that took the finished move and then the device's expired approval would wait for it
// in a ring when the finished move's ID comes first.
test('an approval of a finished move and a cleanup that deletes it both end', async () => {
  const [dana, earlier, fresh, taylor] = [
    newPhone(),
    newPhone(),
    newPhone(),
    newPhone(),
  ];
  for (const { deviceId, publicKey } of [dana, earlier, fresh, taylor]) {
    await database.sql`
      INSERT INTO devices (id, public_key)
      VALUES (${deviceId}, decode(${publicKey}, 'hex'))`;
  }
  const [finished, expired, open] = [newId(), newId(), newId()].sort();
  // Finished, and its new phone is in none of its groups: the cleanup's second statement.
  await database.sql`
    INSERT INTO live_transfers
      (id, opened_by, opened_at_ms, approved_by, approved_at_ms, finished_at_ms)
    VALUES (${finished}, ${fresh.deviceId}, ${T}, ${taylor.deviceId}, ${T + 500},
      ${T + 1_000})`;
  // Dana's approval, and a move nobody approved: both expired, the cleanup's first.
  await database.sql`
    INSERT INTO live_transfers (id, opened_by, opened_at_ms, approved_by, approved_at_ms)
    VALUES (${expired}, ${earlier.deviceId}, ${T}, ${dana.deviceId}, ${T + 500})`;
  await database.sql`
    INSERT INTO live_transfers (id, opened_by, opened_at_ms)
    VALUES (${open}, ${taylor.deviceId}, ${T})`;
  const now = T + 500 + HOUR;
  const [approving, sweeping] = [await client(), await client()];

  let approved = outcome(Promise.resolve());
  let swept = outcome(Promise.resolve());
  await database.sql.begin(async (tx) => {
    const [{ pid }] = await tx<{ pid: number }[]>`
      SELECT pg_backend_pid() AS pid`;
    // Holds the cleanup back at the last expired move, once it has Dana's approval.
    await tx`SELECT FROM live_transfers WHERE id = ${open} FOR UPDATE`;
    swept = outcome(cleanUp(sweeping.sql, now));
    await waitsFor(tx, sweeping.pid, pid);
    approved = outcome(
      approveTransfer(
        approving.sql,
        finished,
        dana.deviceId,
        { groups: [] },
        () => now,
      ),
    );
    await waitsFor(tx, approving.pid, sweeping.pid);
  });

  expect({ approved: await approved, swept: await swept }).toEqual({
    approved: { status: 'fulfilled', value: { error: 'no-transfer' } },
    swept: { status: 'fulfilled', value: undefined },
  });
  const [{ transfers }] = await database.sql<{ transfers: number }[]>`
    SELECT count(*)::int AS transfers FROM live_transfers`;
  expect(transfers).toBe(0);
});

// Two devices that approve a move opened while both waited in their first statement, which
// did not see it. Each must read the move under its lock, or both find it unapproved.
test('of two approvals of a move opened while they waited, the second is told it is taken', async () => {
  const [dana, erin, earlier, fresh] = [
    newPhone(),
    newPhone(),
    newPhone(),
    newPhone(),
  ];
  for (const { deviceId, publicKey } of [dana, erin, earlier, fresh]) {
    await database.sql`
      INSERT INTO devices (id, public_key)
      VALUES (${deviceId}, decode(${publicKey}, 'hex'))`;
  }
  await database.sql`INSERT INTO groups (id) VALUES (${BRISBANE})`;
  await database.sql`
    INSERT INTO group_members (group_id, device_id)
    VALUES (${BRISBANE}, ${dana.deviceId}), (${BRISBANE}, ${erin.deviceId})`;
  // Each device's own approval of an earlier move: what holds its approval back.
  const [danas, erins, move] = [newId(), newId(), newId()];
  await database.sql`
    INSERT INTO live_transfers (id, opened_by, opened_at_ms, approved_by, approved_at_ms)
    VALUES (${danas}, ${earlier.deviceId}, ${T}, ${dana.deviceId}, ${T + 500}),
      (${erins}, ${earlier.deviceId}, ${T}, ${erin.deviceId}, ${T + 500})`;
  const [first, second, group] = [
    await client(),
    await client(),
    await client(),
  ];
  const approval = { groups: [{ groupId: BRISBANE, epoch: 1, cursor: 0 }] };

  let approvals = [outcome(Promise.resolve())];
  // Holds both approvals back at the group, once they have read the move.
  await group.sql.begin(async (held) => {
    await held`SELECT FROM groups WHERE id = ${BRISBANE} FOR UPDATE`;
    await database.sql.begin(async (tx) => {
      const [{ pid }] = await tx<{ pid: number }[]>`
        SELECT pg_backend_pid() AS pid`;
      await tx`
        SELECT FROM live_transfers WHERE id IN (${danas}, ${erins}) FOR UPDATE`;
      approvals = [
        approveTransfer(
          first.sql,
          move,
          dana.deviceId,
          approval,
          () => T + 1_000,
        ),
        approveTransfer(
          second.sql,
          move,
          erin.deviceId,
          approval,
          () => T + 1_000,
        ),
      ].map(outcome);
      await waitsFor(tx, first.pid, pid);
      await waitsFor(tx, second.pid, pid);
      await tx`
        INSERT INTO live_transfers (id, opened_by, opened_at_ms)
        VALUES (${move}, ${fresh.deviceId}, ${T + 900})`;
    });
    // At the group, or behind the approval that waits there.
    await waitsFor(held, first.pid, group.pid, second.pid);
    await waitsFor(held, second.pid, group.pid, first.pid);
  });

  const ended = await Promise.all(approvals);
  expect(ended).toEqual(
    expect.arrayContaining([
      {
        status: 'fulfilled',
        value: { expiresAtMs: T + 1_000 + TRANSFER_APPROVED_MS },
      },
      { status: 'fulfilled', value: { error: 'transfer-taken' } },
    ]),
  );
  const [{ approvedBy }] = await database.sql<{ approvedBy: string }[]>`
    SELECT approved_by AS "approvedBy" FROM live_transfers WHERE id = ${move}`;
  const winner = ended.findIndex(
    (end) =>
      end.status === 'fulfilled' && 'expiresAtMs' in (end.value as object),
  );
  expect(approvedBy).toBe([dana, erin][winner].deviceId);
});

// A cleanup whose stale device leaves groups it was the last member device of, and the
// opening of a move by a device whose older move named them, at once. The leave deletes
// the groups and marks the older move's row of each (sharing/0012); the opening deletes
// the older move, which deletes those rows. Neither may wait for the other in a ring.

/**
 * Groups of these IDs, each left with no member device once the cleanup at the returned
 * time takes out a device that joined through an invite and has not downloaded since, and
 * the opener's older move, approved, unexpired, with a row of each group of `rows`, stored
 * in that order. Another device's move `other`, if given, has a row of `rows`' first group.
 */
async function staleGroups(groups: string[], rows: string[], other?: string) {
  const [stale, opener, sender] = [newPhone(), newPhone(), newPhone()];
  for (const { deviceId, publicKey } of [stale, opener, sender]) {
    await database.sql`
      INSERT INTO devices (id, public_key)
      VALUES (${deviceId}, decode(${publicKey}, 'hex'))`;
  }
  const now = T + 31 * 24 * HOUR;
  for (const group of groups) {
    const code = newId();
    await database.sql`INSERT INTO groups (id) VALUES (${group})`;
    await database.sql`
      INSERT INTO group_members (group_id, device_id, progress_cursor, progress_at_ms)
      VALUES (${group}, ${stale.deviceId}, 0, ${T})`;
    await database.sql`
      INSERT INTO group_invites (code, group_id, created_at_ms, expires_at_ms)
      VALUES (${code}, ${group}, ${T}, ${T + HOUR})`;
    await database.sql`
      INSERT INTO invite_handovers (code, device_id, approver, sender_key, epoch, box)
      VALUES (${code}, ${stale.deviceId}, ${sender.deviceId},
        decode(repeat('00', 32), 'hex'), 1, decode('00', 'hex'))`;
  }
  const older = newId();
  for (const [id, by, groupIds] of [
    ...(other ? [[other, sender.deviceId, rows.slice(0, 1)] as const] : []),
    [older, opener.deviceId, rows] as const,
  ]) {
    await database.sql`
      INSERT INTO live_transfers (id, opened_by, opened_at_ms, approved_by, approved_at_ms)
      VALUES (${id}, ${by}, ${now - 2_000}, ${stale.deviceId}, ${now - 1_000})`;
    for (const [position, group] of groupIds.entries()) {
      await database.sql`
        INSERT INTO live_transfer_groups
          (transfer_id, position, group_id, epoch, cursor, deleted_or_unknown)
        VALUES (${id}, ${position}, ${group}, 1, 0, false)`;
    }
  }
  return { stale, opener, older, now };
}

/**
 * Runs the cleanup at `now` until it waits at `blocked`, a move's row of a group, then
 * the opening by `opener` until it waits for the cleanup, then lets both go, and checks
 * that both ended and the older move's rows are gone with its groups.
 */
async function cleanUpWhileOpening(
  { opener, older, now }: Awaited<ReturnType<typeof staleGroups>>,
  blocked: { transfer: string; group: string },
) {
  // The opening reads the rows in the order they were stored, as a sequential scan does.
  const [opening, sweeping] = [
    await client({ enable_indexscan: 'off', enable_bitmapscan: 'off' }),
    await client(),
  ];
  let opened = outcome(Promise.resolve());
  let swept = outcome(Promise.resolve());
  await database.sql.begin(async (tx) => {
    const [{ pid }] = await tx<{ pid: number }[]>`
      SELECT pg_backend_pid() AS pid`;
    await tx`
      SELECT FROM live_transfer_groups
      WHERE transfer_id = ${blocked.transfer} AND group_id = ${blocked.group}
      FOR UPDATE`;
    swept = outcome(cleanUp(sweeping.sql, now));
    await waitsFor(tx, sweeping.pid, pid);
    opened = outcome(
      openTransfer(opening.sql, newId(), opener.deviceId, () => now),
    );
    await waitsFor(tx, opening.pid, sweeping.pid);
  });

  expect({ opened: await opened, swept: await swept }).toEqual({
    opened: {
      status: 'fulfilled',
      value: { expiresAtMs: now + TRANSFER_OPEN_MS },
    },
    swept: { status: 'fulfilled', value: undefined },
  });
  const [kept] = await database.sql<{ groups: number; rows: number }[]>`
    SELECT (SELECT count(*)::int FROM groups) AS groups,
      (SELECT count(*)::int FROM live_transfer_groups WHERE transfer_id = ${older}) AS rows`;
  expect(kept).toEqual({ groups: 0, rows: 0 });
}

// The leave's side: it marks the rows group by group, in the order it deletes the groups.
// Another move's row of the second group, found before the older move's, holds it back
// between the two marks while the opening deletes the older move's rows.
test.each([
  ['the first group’s ID first', false],
  ['the second group’s ID first', true],
])(
  'a cleanup that deletes two groups and the opening of a move that deletes an older one naming both end, %s',
  async (_case, secondFirst) => {
    const ids = [randomUUID(), randomUUID()].sort();
    const [first, second] = secondFirst ? ids.reverse() : ids;
    // The other move's ID last: a leave that takes the rows in the order of their moves'
    // IDs holds the older move's rows when it waits for the other's.
    const other = 'f'.repeat(64);
    const setUp = await staleGroups([first, second], [second, first], other);
    await cleanUpWhileOpening(setUp, { transfer: other, group: second });
  },
);

// The opening's side: the delete of the older move takes its rows in the order they were
// stored. The leave, holding the first group's row, is held back at the middle one's.
test('a cleanup that deletes three groups and the opening of a move that deletes an older one naming them end', async () => {
  const [first, middle, last] = [
    randomUUID(),
    randomUUID(),
    randomUUID(),
  ].sort();
  const setUp = await staleGroups([first, middle, last], [last, first, middle]);
  await cleanUpWhileOpening(setUp, { transfer: setUp.older, group: middle });
});

// The opening's lock of the older move itself: a cleanup locks an expired move first and
// deletes it, rows included, under the groups' lock. An opening that took the older
// move's rows before the move would hold them while it waits for the move.
test('a cleanup that deletes the opener’s expired approval and the opening of a move both end', async () => {
  const [dana, opener] = [newPhone(), newPhone()];
  for (const { deviceId, publicKey } of [dana, opener]) {
    await database.sql`
      INSERT INTO devices (id, public_key)
      VALUES (${deviceId}, decode(${publicKey}, 'hex'))`;
  }
  await database.sql`INSERT INTO groups (id) VALUES (${BRISBANE})`;
  await database.sql`
    INSERT INTO group_members (group_id, device_id)
    VALUES (${BRISBANE}, ${dana.deviceId})`;
  const older = newId();
  await database.sql`
    INSERT INTO live_transfers (id, opened_by, opened_at_ms, approved_by, approved_at_ms)
    VALUES (${older}, ${opener.deviceId}, ${T}, ${dana.deviceId}, ${T + 500})`;
  await database.sql`
    INSERT INTO live_transfer_groups
      (transfer_id, position, group_id, epoch, cursor, deleted_or_unknown)
    VALUES (${older}, 0, ${BRISBANE}, 1, 0, false)`;
  const now = T + 500 + HOUR;
  const openedId = newId();
  const [opening, sweeping] = [await client(), await client()];

  let opened = outcome(Promise.resolve());
  let swept = outcome(Promise.resolve());
  await database.sql.begin(async (tx) => {
    const [{ pid }] = await tx<{ pid: number }[]>`
      SELECT pg_backend_pid() AS pid`;
    // Holds the cleanup back at the groups' lock, once it has the expired move.
    await tx`SELECT FROM groups WHERE id = ${BRISBANE} FOR SHARE`;
    swept = outcome(cleanUp(sweeping.sql, now));
    await waitsFor(tx, sweeping.pid, pid);
    opened = outcome(
      openTransfer(opening.sql, openedId, opener.deviceId, () => now),
    );
    await waitsFor(tx, opening.pid, sweeping.pid);
  });

  expect({ opened: await opened, swept: await swept }).toEqual({
    opened: {
      status: 'fulfilled',
      value: { expiresAtMs: now + TRANSFER_OPEN_MS },
    },
    swept: { status: 'fulfilled', value: undefined },
  });
  const kept = await database.sql<{ id: string; rows: number }[]>`
    SELECT id, (SELECT count(*)::int FROM live_transfer_groups) AS rows
    FROM live_transfers`;
  expect(kept).toEqual([{ id: openedId, rows: 0 }]);
});

// A finish whose new phone has not finished joining other groups, the last member device
// of each, and an approval by a device whose older one named them, at once. The finish
// deletes those groups and marks the older move's rows; the approval deletes that move,
// rows included. It names none of the groups, which its device has left since, so it waits
// for the finish at those rows only.
test('a finish that deletes three groups and an approval that replaces an older one naming them both end', async () => {
  const [first, middle, last] = [
    randomUUID(),
    randomUUID(),
    randomUUID(),
  ].sort();
  const {
    stale: joining,
    opener,
    older,
    now,
  } = await staleGroups([first, middle, last], [last, first, middle]);
  const [approver, sender] = [newPhone(), newPhone()];
  for (const { deviceId, publicKey } of [approver, sender]) {
    await database.sql`
      INSERT INTO devices (id, public_key)
      VALUES (${deviceId}, decode(${publicKey}, 'hex'))`;
  }
  await database.sql`
    UPDATE live_transfers SET approved_by = ${approver.deviceId}
    WHERE id = ${older}`;
  // The move to the phone that still joins, of an old phone with no shared ledger, and the
  // one that is approved now.
  const [moving, newer] = [newId(), newId()];
  await database.sql`
    INSERT INTO live_transfers (id, opened_by, opened_at_ms, approved_by, approved_at_ms)
    VALUES (${moving}, ${joining.deviceId}, ${now - 2_000}, ${sender.deviceId},
      ${now - 1_000})`;
  await database.sql`
    INSERT INTO live_transfers (id, opened_by, opened_at_ms)
    VALUES (${newer}, ${opener.deviceId}, ${now})`;
  // The approval reads the rows in the order they were stored, as a sequential scan does.
  const [approving, finishing] = [
    await client({ enable_indexscan: 'off', enable_bitmapscan: 'off' }),
    await client(),
  ];

  let approved = outcome(Promise.resolve());
  let finished = outcome(Promise.resolve());
  await database.sql.begin(async (tx) => {
    const [{ pid }] = await tx<{ pid: number }[]>`
      SELECT pg_backend_pid() AS pid`;
    // Holds the finish back once it has the first group's row.
    await tx`
      SELECT FROM live_transfer_groups
      WHERE transfer_id = ${older} AND group_id = ${middle} FOR UPDATE`;
    finished = outcome(
      finishTransfer(
        finishing.sql,
        moving,
        joining.deviceId,
        { groups: [] },
        () => now,
        new RoomNews(),
      ),
    );
    await waitsFor(tx, finishing.pid, pid);
    approved = outcome(
      approveTransfer(
        approving.sql,
        newer,
        approver.deviceId,
        { groups: [] },
        () => now,
      ),
    );
    await waitsFor(tx, approving.pid, finishing.pid);
  });

  expect({ approved: await approved, finished: await finished }).toEqual({
    approved: {
      status: 'fulfilled',
      value: { expiresAtMs: now + TRANSFER_APPROVED_MS },
    },
    finished: { status: 'fulfilled', value: { groups: [] } },
  });
  const [kept] = await database.sql<{ groups: number; rows: number }[]>`
    SELECT (SELECT count(*)::int FROM groups) AS groups,
      (SELECT count(*)::int FROM live_transfer_groups) AS rows`;
  expect(kept).toEqual({ groups: 0, rows: 0 });
});
