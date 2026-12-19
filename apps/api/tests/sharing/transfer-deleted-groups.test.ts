import { runMigrations } from '../../src/database/migrate';
import { migrations } from '../../src/migrations';
import { startServer, type NodeServer } from '../../src/node';
import {
  T,
  newPhone,
  now,
  setTime,
  signedBy,
  type Phone,
  type RequestInput,
} from '../acceptance/sharing-api';
import {
  STALE,
  approvalRequest,
  brisbane,
  expectApproved,
  expectOpened,
  expectTransferRefused,
  finishOf,
  finishRequest,
  newId,
  openRequest,
} from '../acceptance/sharing-transfers-api';
import { BRISBANE } from '../acceptance/sync-api';
import { useTestDatabase } from '../support/database';
import { sendTo } from '../support/signed';

// What the acceptance tests of a move leave: a group that the statements of the Worker
// deployed before delete and create again, which mark nothing themselves, after an
// approval that Worker recorded once the migrations had run, or that this one recorded.

let server: NodeServer | undefined;

// Declared before the database's hooks, which run after it: the server closes first.
afterEach(async () => {
  await server?.close();
  server = undefined;
});

const database = useTestDatabase();

beforeEach(async () => {
  setTime(T);
  await runMigrations(database.sql, migrations);
  server = await startServer({ databaseUrl: database.url, now });
});

const call = (phone: Phone, input: RequestInput) =>
  sendTo(server!.url, signedBy(phone, input));

/** Brisbane with Dana's phone as its only member device, with no event, at key epoch 1. */
async function created(dana: Phone) {
  await database.sql`INSERT INTO groups (id) VALUES (${BRISBANE})`;
  await database.sql`
    INSERT INTO group_members (group_id, device_id)
    VALUES (${BRISBANE}, ${dana.deviceId})`;
}

/** Dana's phone alone in Brisbane, and a new phone, as registrations and a creation wrote them. */
async function danaAlone() {
  const [dana, fresh] = [newPhone(), newPhone()];
  for (const { deviceId, publicKey } of [dana, fresh]) {
    await database.sql`
      INSERT INTO devices (id, public_key)
      VALUES (${deviceId}, decode(${publicKey}, 'hex'))`;
  }
  await created(dana);
  return { dana, fresh };
}

/** What the leave of the last member device wrote for an empty group, and a creation after it. */
async function deletedAndCreatedAgain(dana: Phone) {
  await database.sql`DELETE FROM group_members WHERE group_id = ${BRISBANE}`;
  await database.sql`DELETE FROM groups WHERE id = ${BRISBANE}`;
  await created(dana);
}

const membersOfBrisbane = async () =>
  (
    await database.sql<{ device_id: string }[]>`
      SELECT device_id FROM group_members WHERE group_id = ${BRISBANE}`
  ).map(({ device_id }) => device_id);

test('a finish is stale when the Worker deployed before recorded the approval after the migrations, then deleted the group and created it again', async () => {
  const { dana, fresh } = await danaAlone();
  const X = newId();
  await database.sql`
    INSERT INTO live_transfers (id, opened_by, opened_at_ms)
    VALUES (${X}, ${fresh.deviceId}, ${T})`;
  // That Worker names no column for what became of the group since.
  await database.sql`
    WITH approved AS (
      UPDATE live_transfers
      SET approved_by = ${dana.deviceId}, approved_at_ms = ${T + 500}
      WHERE id = ${X}
    )
    INSERT INTO live_transfer_groups (transfer_id, position, group_id, epoch, cursor)
    VALUES (${X}, 0, ${BRISBANE}, 1, 0)`;
  await deletedAndCreatedAgain(dana);
  setTime(T + 1_000);

  const answer = await call(fresh, finishRequest(X, finishOf()));

  expectTransferRefused(answer, STALE);
  expect(await membersOfBrisbane()).toEqual([dana.deviceId]);
});

test('a finish is stale when this Worker recorded the approval and the statements of the Worker deployed before deleted the group and created it again', async () => {
  const { dana, fresh } = await danaAlone();
  const X = newId();
  expectOpened(await call(fresh, openRequest(X)), T);
  setTime(T + 500);
  expectApproved(
    await call(dana, approvalRequest(X, { groups: [brisbane()] })),
    T + 500,
  );
  await deletedAndCreatedAgain(dana);
  setTime(T + 1_000);

  const answer = await call(fresh, finishRequest(X, finishOf()));

  expectTransferRefused(answer, STALE);
  expect(await membersOfBrisbane()).toEqual([dana.deviceId]);
});
