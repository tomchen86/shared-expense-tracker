import postgres, { type TransactionSql } from 'postgres';
import { cleanUp } from '../../src/cleanup';
import { runMigrations } from '../../src/database/migrate';
import { migrations } from '../../src/migrations';
import { leaveGroup } from '../../src/sharing/removal';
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

/** Resolves once PostgreSQL says that `waiting` waits for `holder`. Each turn is a round trip: no timer. */
async function waitsFor(tx: TransactionSql, waiting: number, holder: number) {
  const deadline = Date.now() + WAIT_MS;
  for (;;) {
    const [{ blocked }] = await tx<{ blocked: boolean }[]>`
      SELECT ${holder}::integer = ANY (pg_blocking_pids(${waiting}::integer))
        AS blocked`;
    if (blocked) return;
    if (Date.now() > deadline) {
      throw new Error(`${waiting} did not wait for ${holder} in ${WAIT_MS} ms`);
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
