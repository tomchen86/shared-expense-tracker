import { randomUUID } from 'node:crypto';
import type { GroupRefusal } from '@shared-expense/domain/api';
import { runMigrations } from '../../src/database/migrate';
import { migrations } from '../../src/migrations';
import { lockKey } from '../../src/sharing/devices';
import { createGroup } from '../../src/sync/groups';
import { useTestDatabase } from '../support/database';

// Two creations of one group that meet, which no request can be made to show: the checks
// before routing let a device's requests through one after another, so the requests of
// the acceptance tests hardly overlap in the route. Here the first creation is a
// transaction the test holds open, with the rows a creation writes.

const BRISBANE = '9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8';
const TAYLOR = '0f8fad5b-d9cb-469f-a165-70867728950e';
const CASEY = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
/** The API's time in these creations. */
const NOW = 1_794_983_520_000;
/** The database's usage is far below the refusal threshold (SYNC-461.1). */
const ROOMY = () => Promise.resolve(false);

const database = useTestDatabase();

beforeEach(async () => {
  await runMigrations(database.sql, migrations);
  await database.sql`
    INSERT INTO devices (id, public_key)
    VALUES (${TAYLOR}, decode(${'ab'.repeat(32)}, 'hex')),
           (${CASEY}, decode(${'cd'.repeat(32)}, 'hex'))`;
});

/** How many of this database's queries wait for a lock. */
const waiting = async () =>
  (
    await database.sql`
      SELECT 1 FROM pg_locks JOIN pg_stat_activity USING (pid)
      WHERE NOT granted AND backend_type = 'client backend'
        AND datname = current_database()`
  ).length;

test('a creation that waits for another of the same group answers by what that one committed', async () => {
  let answers: Promise<(GroupRefusal | undefined)[]> | undefined;
  let answered = false;
  let waitedForTheFirst = false;

  await database.sql.begin(async (first) => {
    // Taylor's creation, which has not committed.
    await first`INSERT INTO groups (id) VALUES (${BRISBANE})`;
    await first`
      INSERT INTO group_members (group_id, device_id)
      VALUES (${BRISBANE}, ${TAYLOR})`;

    // The same device once more, and another device. Both wait for the first to end.
    answers = Promise.all([
      createGroup(database.sql, BRISBANE, TAYLOR, () => NOW, ROOMY),
      createGroup(database.sql, BRISBANE, CASEY, () => NOW, ROOMY),
    ]);
    const mark = () => {
      answered = true;
    };
    answers.then(mark, mark);
    while (!answered && (await waiting()) < 2) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    waitedForTheFirst = !answered;
  });

  // Neither was answered before the first committed, and each by what it committed.
  expect(waitedForTheFirst).toBe(true);
  expect(await answers).toEqual([undefined, { error: 'not-a-member' }]);
  expect(
    await database.sql`SELECT group_id, device_id FROM group_members`,
  ).toEqual([{ group_id: BRISBANE, device_id: TAYLOR }]);
  // Neither wrote a record of creating a group: the first creation here was the test's.
  expect(await database.sql`SELECT 1 FROM group_creations`).toEqual([]);
});

// The acceptance tests' rounds of requests that arrive together pass as well when the
// count and the insert are one statement with no lock, which can still let a sixth group
// through. So this holds the device's lock, as a creation of its own that has not
// committed would: two creations of new groups by a device with four records must both
// wait for it, and then only one of them may create.
test("a device's creations of new groups wait for one another, so two that meet at four records create one group", async () => {
  await database.sql`
    INSERT INTO group_creations (device_id, created_at_ms)
    SELECT ${TAYLOR}::uuid, ${NOW}::bigint FROM generate_series(1, 4)`;
  let answers: Promise<(GroupRefusal | undefined)[]> | undefined;
  let answered = false;
  let bothWaited = false;

  await database.sql.begin(async (holder) => {
    await holder`SELECT pg_advisory_xact_lock(4, ${lockKey(TAYLOR)})`;
    answers = Promise.all([
      createGroup(database.sql, randomUUID(), TAYLOR, () => NOW + 1_000, ROOMY),
      createGroup(database.sql, randomUUID(), TAYLOR, () => NOW + 1_000, ROOMY),
    ]);
    const mark = () => {
      answered = true;
    };
    answers.then(mark, mark);
    while (!answered && (await waiting()) < 2) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    bothWaited = !answered;
  });

  expect(bothWaited).toBe(true);
  const refused = (await answers)?.filter((answer) => answer !== undefined);
  expect(refused).toEqual([
    { error: 'too-many-groups', retryAfterMs: 86_400_000 - 1_000 },
  ]);
  expect(await database.sql`SELECT 1 FROM groups`).toHaveLength(1);
  expect(await database.sql`SELECT 1 FROM group_creations`).toHaveLength(5);
});
