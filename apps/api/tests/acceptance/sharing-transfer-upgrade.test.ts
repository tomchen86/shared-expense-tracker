import { cleanUp } from '../../src/cleanup';
import { runMigrations } from '../../src/database/migrate';
import { migrations } from '../../src/migrations';
import { startServer, type NodeServer } from '../../src/node';
import { createTestDatabase, type TestDatabase } from '../support/database';
import { sendTo } from '../support/signed';
import {
  T,
  newPhone,
  now,
  setTime,
  signedBy,
  type Phone,
  type RequestInput,
} from './sharing-api';
import {
  EXPIRED,
  HOUR,
  NO_TRANSFER,
  STALE,
  USED,
  approvalRequest,
  brisbane,
  expectApproved,
  expectFinished,
  expectOpened,
  expectTransferRefused,
  finishOf,
  finishRequest,
  newId,
  openRequest,
  type TransferGroup,
} from './sharing-transfers-api';
import { BRISBANE, TOKYO, event, eventsPath } from './sync-api';

// A database that held moves before the API recorded whether an approval's groups were
// deleted (SHARING-313.3, ADR-0019). It gets the migrations main had then, and its rows
// are written as the Worker deployed then wrote them, in the columns those migrations
// made. Then every migration runs, through the function a deploy calls, and the API is
// served on it: the tests send it requests as phones do.

// The last migration of the list as it was on main before this rule.
const LAST_BEFORE = 'sync/0005-create-usage-crossings';
const before = migrations.slice(
  0,
  migrations.findIndex(({ name }) => name === LAST_BEFORE) + 1,
);

let database: TestDatabase;
let server: NodeServer | undefined;

beforeEach(async () => {
  setTime(T);
  database = await createTestDatabase();
  expect(before.length).toBeGreaterThan(0);
  await runMigrations(database.sql, before);
});

afterEach(async () => {
  await server?.close();
  server = undefined;
  await database.drop();
});

/** The devices, as a registration wrote one. */
async function devices(...phones: Phone[]) {
  for (const { deviceId, publicKey } of phones) {
    await database.sql`
      INSERT INTO devices (id, public_key)
      VALUES (${deviceId}, decode(${publicKey}, 'hex'))`;
  }
}

/** A group with these member devices, with no event, at key epoch 1. */
async function group(groupId: string, ...members: Phone[]) {
  await database.sql`INSERT INTO groups (id) VALUES (${groupId})`;
  for (const { deviceId } of members) {
    await database.sql`
      INSERT INTO group_members (group_id, device_id)
      VALUES (${groupId}, ${deviceId})`;
  }
}

/** What a start request stored. */
const started = (id: string, fresh: Phone, at: number) => database.sql`
  INSERT INTO live_transfers (id, opened_by, opened_at_ms)
  VALUES (${id}, ${fresh.deviceId}, ${at})`;

/** What an approval request stored. */
async function approved(
  id: string,
  old: Phone,
  at: number,
  groups: TransferGroup[],
) {
  // The previous Worker wrote the approval and its groups in one statement.
  await database.sql`
    WITH approved AS (
      UPDATE live_transfers SET approved_by = ${old.deviceId}, approved_at_ms = ${at}
      WHERE id = ${id}
    )
    INSERT INTO live_transfer_groups (transfer_id, position, group_id, epoch, cursor)
    SELECT ${id}, g.position - 1, (g.value->>'groupId')::uuid,
      (g.value->>'epoch')::bigint, (g.value->>'cursor')::bigint
    FROM jsonb_array_elements(${JSON.stringify(groups)}::text::jsonb)
      WITH ORDINALITY AS g (value, position)`;
}

/** Runs every migration, as a deploy does, and serves the API on the database. */
async function upgraded() {
  await runMigrations(database.sql, migrations);
  server = await startServer({ databaseUrl: database.url, now });
}

const call = (phone: Phone, input: RequestInput) =>
  sendTo(server!.url, signedBy(phone, input));

/** Only members may download. An unrelated error cannot stand in for a refusal. */
async function isMember(phone: Phone) {
  const answer = await call(phone, { path: `${eventsPath(BRISBANE)}?after=0` });
  if (answer.status === 200) return true;
  expect(answer).toEqual({ status: 403, body: { error: 'not-a-member' } });
  return false;
}

/** Brisbane with Taylor's and Dana's phones, and X, which the new phone started and Dana's phone approved. */
async function approvedBefore() {
  const [taylor, dana, fresh] = [newPhone(), newPhone(), newPhone()];
  await devices(taylor, dana, fresh);
  await group(BRISBANE, taylor, dana);
  const X = newId();
  await started(X, fresh, T);
  await approved(X, dana, T + 500, [brisbane()]);
  return { taylor, dana, fresh, X };
}

describe('SHARING-313.3', () => {
  test('[SHARING-313.3] a move approved before the API recorded deletions is stale at the finish, in the order of refusals, and the phones start over', async () => {
    const { dana, fresh, X } = await approvedBefore();
    await upgraded();
    setTime(T + 1_000);

    expectOpened(await call(fresh, openRequest(X)), T);
    expectApproved(
      await call(dana, approvalRequest(X, { groups: [brisbane()] })),
      T + 500,
    );
    const mismatch = await call(
      fresh,
      finishRequest(X, finishOf(BRISBANE, TOKYO)),
    );
    const matching = await call(fresh, finishRequest(X, finishOf()));
    const stale = { status: 409, body: STALE };
    expect({
      mismatch,
      matching,
      members: [await isMember(dana), await isMember(fresh)],
    }).toEqual({
      mismatch: stale,
      matching: stale,
      members: [true, false],
    });

    // Starting over: an approval recorded now is finished as usual.
    const Y = newId();
    expectOpened(await call(fresh, openRequest(Y)), T + 1_000);
    expectApproved(
      await call(dana, approvalRequest(Y, { groups: [brisbane()] })),
      T + 1_000,
    );
    const sent = finishOf();
    expectFinished(await call(fresh, finishRequest(Y, sent)), sent, [[1]]);
    expect([await isMember(dana), await isMember(fresh)]).toEqual([
      false,
      true,
    ]);
  });

  test('[SHARING-313.3] [SHARING-421.1] such a move expires before it is stale, and the cleanup deletes it as any other: its ID cannot be started again', async () => {
    const { fresh, X } = await approvedBefore();
    await upgraded();

    setTime(T + 500 + HOUR - 1);
    expectTransferRefused(
      await call(fresh, finishRequest(X, finishOf())),
      STALE,
    );
    setTime(T + 500 + HOUR);
    expectTransferRefused(
      await call(fresh, finishRequest(X, finishOf())),
      EXPIRED,
    );

    await cleanUp(database.sql, T + 500 + HOUR);

    expectTransferRefused(
      await call(fresh, finishRequest(X, finishOf())),
      NO_TRANSFER,
    );
    expectTransferRefused(await call(fresh, openRequest(X)), NO_TRANSFER);
  });

  test('[SHARING-313.3] [SHARING-316.2] a move finished before is answered as the first time when its finish is sent again', async () => {
    const [taylor, dana, fresh] = [newPhone(), newPhone(), newPhone()];
    await devices(taylor, dana, fresh);
    await group(BRISBANE, taylor, fresh);
    const X = newId();
    const E = event();
    await started(X, fresh, T);
    await approved(X, dana, T + 500, [brisbane()]);
    // What the finish wrote at T+1,000.
    await database.sql`
      INSERT INTO group_events (group_id, sequence, id, device_id, epoch, received_at_ms, content)
      VALUES (${BRISBANE}, 1, ${E.id}, ${fresh.deviceId}, 1, ${T + 1_000}, decode(${E.content}, 'hex'))`;
    await database.sql`
      UPDATE groups SET last_sequence = 1, stored_bytes = ${E.content.length / 2}, rotation_needed = true
      WHERE id = ${BRISBANE}`;
    await database.sql`
      UPDATE group_members SET progress_cursor = 0, progress_at_ms = ${T + 1_000}
      WHERE group_id = ${BRISBANE} AND device_id = ${fresh.deviceId}`;
    await database.sql`
      INSERT INTO group_transferred_devices (group_id, device_id)
      VALUES (${BRISBANE}, ${dana.deviceId})`;
    await database.sql`
      INSERT INTO live_transfer_events (transfer_id, group_id, event_id, sequence)
      VALUES (${X}, ${BRISBANE}, ${E.id}, 1)`;
    await database.sql`
      UPDATE live_transfers SET finished_at_ms = ${T + 1_000} WHERE id = ${X}`;
    await upgraded();
    setTime(T + 2 * HOUR);
    const sent = { groups: [{ groupId: BRISBANE, events: [E] }] };

    expectFinished(await call(fresh, finishRequest(X, sent)), sent, [[1]]);
    expectTransferRefused(await call(fresh, openRequest(X)), USED);
    expect([await isMember(dana), await isMember(fresh)]).toEqual([
      false,
      true,
    ]);
  });

  test('[SHARING-313.3] after the migrations the Worker deployed before can still record a move and its approval, and the API answers both sent again as the first time', async () => {
    const [taylor, dana, fresh] = [newPhone(), newPhone(), newPhone()];
    await devices(taylor, dana, fresh);
    await group(BRISBANE, taylor, dana);
    await upgraded();
    const X = newId();

    await started(X, fresh, T);
    await approved(X, dana, T + 500, [brisbane()]);

    setTime(T + 1_000);
    expectOpened(await call(fresh, openRequest(X)), T);
    expectApproved(
      await call(dana, approvalRequest(X, { groups: [brisbane()] })),
      T + 500,
    );
  });
});

test('[SHARING-421.1] the previous Worker replaces moves it opened before and after migration, and neither ID can be opened again', async () => {
  const fresh = newPhone();
  await devices(fresh);
  const [X, Y, Z] = [newId(), newId(), newId()];
  await started(X, fresh, T);
  await upgraded();

  // No request reaches the new Worker between these writes by the previous one.
  for (const [id, at] of [
    [Y, T + 100],
    [Z, T + 200],
  ] as const) {
    await database.sql.begin(async (tx) => {
      await tx`DELETE FROM live_transfers
        WHERE opened_by = ${fresh.deviceId} AND finished_at_ms IS NULL`;
      await tx`INSERT INTO live_transfers (id, opened_by, opened_at_ms)
        VALUES (${id}, ${fresh.deviceId}, ${at})`;
    });
  }

  setTime(T + 300);
  const first = await call(fresh, openRequest(X));
  const second = await call(fresh, openRequest(Y));
  const current = await call(fresh, openRequest(Z));
  const refused = { status: 404, body: NO_TRANSFER };
  expect([first, second]).toEqual([refused, refused]);
  expectOpened(current, T + 200);
});
