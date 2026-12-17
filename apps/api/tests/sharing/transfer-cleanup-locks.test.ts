import postgres, { type TransactionSql } from 'postgres';
import {
  TRANSFER_APPROVED_MS,
  TRANSFER_OPEN_MS,
} from '@shared-expense/domain/api';
import { cleanUp } from '../../src/cleanup';
import { runMigrations } from '../../src/database/migrate';
import { migrations } from '../../src/migrations';
import { leaveGroup } from '../../src/sharing/removal';
import { approveTransfer } from '../../src/sharing/transfers';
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

/** A client of one connection, and that connection's process in PostgreSQL. */
async function client() {
  const sql = postgres(database.url, {
    max: 1,
    fetch_types: false,
    onnotice: () => undefined,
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
        leaveGroup(leaving.sql, BRISBANE, last.deviceId, new RoomNews()),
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
