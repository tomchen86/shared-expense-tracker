import postgres, { type TransactionSql } from 'postgres';
import type { AddedKind } from '@shared-expense/domain/api';
import type { AppEnv } from '../../src/app';
import { cleanUp } from '../../src/cleanup';
import { runMigrations } from '../../src/database/migrate';
import { migrations } from '../../src/migrations';
import { saveNotificationSettings } from '../../src/sharing/notification-routes';
import { PushNews } from '../../src/sharing/push';
import { leaveGroup } from '../../src/sharing/removal';
import { finishTransfer } from '../../src/sharing/transfers';
import { storeEvents } from '../../src/sync/groups';
import { RoomNews } from '../../src/sync/room-news';
import { T, newPhone, type Phone } from '../acceptance/sharing-api';
import { newId } from '../acceptance/sharing-transfers-api';
import { BRISBANE, event } from '../acceptance/sync-api';
import { useTestDatabase } from '../support/database';

// An upload that pushes writes the rows of other member phones, which no upload did before
// (sharing/0014), and a phone changes its settings in its own row without the group's
// lock. Each test holds one of them back at a row, lets the others arrive, and lets go:
// all must end, and none may lose what another wrote.

/** How long PostgreSQL gets to report a wait before the test fails: under the cleanup's own limit. */
const WAIT_MS = 2_000;

let clients: postgres.Sql[] = [];

// Declared before the database's hooks, which run after it: the clients end first.
afterEach(async () => {
  await Promise.all(clients.map((client) => client.end({ timeout: 2 })));
  clients = [];
});

const database = useTestDatabase();

/** Taylor uploads. Casey's phone is told, and moves to `fresh`. Dana's phone uploads too. */
let taylor: Phone, casey: Phone, dana: Phone, fresh: Phone;
/** Casey's move, approved. */
let X: string;

beforeEach(async () => {
  await runMigrations(database.sql, migrations);
  [taylor, casey, dana, fresh] = [
    newPhone(),
    newPhone(),
    newPhone(),
    newPhone(),
  ];
  X = newId();
  await database.sql`INSERT INTO groups (id) VALUES (${BRISBANE})`;
  for (const { deviceId, publicKey } of [taylor, casey, dana, fresh]) {
    await database.sql`
      INSERT INTO devices (id, public_key)
      VALUES (${deviceId}, decode(${publicKey}, 'hex'))`;
    await database.sql`
      INSERT INTO push_tokens (device_id, token) VALUES (${deviceId}, ${deviceId})`;
  }
  for (const { deviceId } of [taylor, casey, dana]) {
    await database.sql`
      INSERT INTO group_members (group_id, device_id) VALUES (${BRISBANE}, ${deviceId})`;
  }
  await database.sql`
    INSERT INTO live_transfers (id, opened_by, opened_at_ms, approved_by, approved_at_ms)
    VALUES (${X}, ${fresh.deviceId}, ${T}, ${casey.deviceId}, ${T + 500})`;
  await database.sql`
    INSERT INTO live_transfer_groups
      (transfer_id, position, group_id, epoch, cursor, deleted_or_unknown)
    VALUES (${X}, 0, ${BRISBANE}, 1, 0, false)`;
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
const ended = (value: unknown) => ({ status: 'fulfilled', value });

const push = () =>
  new PushNews({ expoAccessToken: 'a token' } as AppEnv['Bindings']);

/** The phones a request would push to, by their tokens, and the kind of each push. */
const pushed = (news: PushNews) =>
  news['messages'].map(({ recipient, data }) => [recipient.token, data.kind]);

function upload(
  sql: postgres.Sql,
  phone: Phone,
  now: number,
  added: AddedKind[],
  news: PushNews,
) {
  return storeEvents(
    sql,
    {
      groupId: BRISBANE,
      deviceId: phone.deviceId,
      now,
      epoch: 1,
      events: [event()],
      added,
    },
    new RoomNews(),
    news,
  );
}

const finish = (sql: postgres.Sql) =>
  finishTransfer(
    sql,
    X,
    fresh.deviceId,
    { groups: [{ groupId: BRISBANE, events: [event()] }] },
    () => T + 3_000,
    new RoomNews(),
  );

/** A member phone's settings, in the order of the section, and the times of its last pushes. */
async function rowOf({ deviceId }: Phone) {
  const [row] = await database.sql<
    { settings: string; expense: string | null; repayment: string | null }[]
  >`
    SELECT concat_ws(' ', notify_join_requests, notify_expenses, notify_repayments) AS settings,
      expense_pushed_at_ms AS expense, repayment_pushed_at_ms AS repayment
    FROM group_members WHERE group_id = ${BRISBANE} AND device_id = ${deviceId}`;
  return (
    row && [
      row.settings,
      row.expense && Number(row.expense) - T,
      row.repayment && Number(row.repayment) - T,
    ]
  );
}

// The upload has the group, and waits at Casey's row while Casey turns new expenses off.
// What waits for the upload next is each other request that writes member rows.
test.each<
  [
    string,
    (sql: postgres.Sql) => Promise<unknown>,
    unknown,
    caseysRow: unknown[] | undefined,
  ]
>([
  [
    'a cleanup',
    (sql) => cleanUp(sql, T + 3_000),
    undefined,
    ['t f t', null, 1_000],
  ],
  [
    'Casey’s phone leaving',
    (sql) =>
      leaveGroup(
        sql,
        BRISBANE,
        casey.deviceId,
        () => T + 3_000,
        new RoomNews(),
      ),
    { deviceId: expect.any(String) },
    undefined,
  ],
  [
    'the finish of Casey’s move',
    finish,
    { groups: [expect.objectContaining({ groupId: BRISBANE })] },
    undefined,
  ],
  [
    'another upload that pushes to Casey’s phone',
    (sql) => upload(sql, dana, T + 2_000, ['expense', 'repayment'], push()),
    { events: [expect.objectContaining({ sequence: 2 })] },
    ['t f t', null, 1_000],
  ],
])(
  'a change of settings, an upload that pushes to that phone and %s all end',
  async (_case, next, answer, caseysRow) => {
    const [uploading, following] = [await client(), await client()];
    const news = push();
    await saveNotificationSettings(database.sql, BRISBANE, casey.deviceId, {
      joinRequests: true,
      newExpenses: true,
      repayments: true,
    });

    let uploaded = outcome(Promise.resolve());
    let followed = outcome(Promise.resolve());
    await database.sql.begin(async (tx) => {
      const [{ pid }] = await tx<{ pid: number }[]>`
        SELECT pg_backend_pid() AS pid`;
      await saveNotificationSettings(tx, BRISBANE, casey.deviceId, {
        joinRequests: true,
        newExpenses: false,
        repayments: true,
      });
      uploaded = outcome(
        upload(
          uploading.sql,
          taylor,
          T + 1_000,
          ['expense', 'repayment'],
          news,
        ),
      );
      await waitsFor(tx, uploading.pid, pid);
      followed = outcome(next(following.sql));
      await waitsFor(tx, following.pid, uploading.pid);
    });

    expect({ uploaded: await uploaded, followed: await followed }).toEqual({
      uploaded: ended({ events: [expect.objectContaining({ sequence: 1 })] }),
      followed: ended(answer),
    });
    // The upload judged Casey's phone by the settings it waited for: no new expense.
    expect(pushed(news).sort()).toEqual(
      [
        [casey.deviceId, 'new-repayment'],
        [dana.deviceId, 'new-repayment'],
      ].sort(),
    );
    expect(await rowOf(casey)).toEqual(caseysRow);
  },
);

test('a finish waits for a change of the old phone’s settings and hands it over; one that comes later finds no member phone', async () => {
  const [finishing, changing] = [await client(), await client()];

  let finished = outcome(Promise.resolve());
  let changed = outcome(Promise.resolve());
  await database.sql.begin(async (tx) => {
    const [{ pid }] = await tx<{ pid: number }[]>`
      SELECT pg_backend_pid() AS pid`;
    await saveNotificationSettings(tx, BRISBANE, casey.deviceId, {
      joinRequests: false,
      newExpenses: true,
      repayments: false,
    });
    finished = outcome(finish(finishing.sql));
    await waitsFor(tx, finishing.pid, pid);
    changed = outcome(
      saveNotificationSettings(changing.sql, BRISBANE, casey.deviceId, {
        joinRequests: true,
        newExpenses: true,
        repayments: true,
      }),
    );
    await waitsFor(tx, changing.pid, finishing.pid);
  });

  expect({ finished: await finished, changed: await changed }).toEqual({
    finished: ended({
      groups: [expect.objectContaining({ groupId: BRISBANE })],
    }),
    changed: ended(undefined),
  });
  expect(await rowOf(casey)).toBeUndefined();
  expect(await rowOf(fresh)).toEqual(['f t f', null, null]);
});

test('of two uploads that wait for the group, only the first pushes a kind within the minute', async () => {
  const uploading = [await client(), await client()];
  const news = [push(), push()];

  let uploads = [outcome(Promise.resolve())];
  await database.sql.begin(async (tx) => {
    const [{ pid }] = await tx<{ pid: number }[]>`
      SELECT pg_backend_pid() AS pid`;
    await tx`SELECT FROM groups WHERE id = ${BRISBANE} FOR UPDATE`;
    uploads = [taylor, dana].map((phone, index) =>
      outcome(
        upload(
          uploading[index].sql,
          phone,
          T + 1_000,
          ['repayment'],
          news[index],
        ),
      ),
    );
    await waitsFor(tx, uploading[0].pid, pid, uploading[1].pid);
    await waitsFor(tx, uploading[1].pid, pid, uploading[0].pid);
  });

  expect(await Promise.all(uploads)).toEqual([
    ended({ events: [expect.any(Object)] }),
    ended({ events: [expect.any(Object)] }),
  ]);
  const toCasey = news.flatMap(pushed).filter(([to]) => to === casey.deviceId);
  expect(toCasey).toEqual([[casey.deviceId, 'new-repayment']]);
});
