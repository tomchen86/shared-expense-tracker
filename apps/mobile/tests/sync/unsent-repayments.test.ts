import { randomUUID } from 'node:crypto';
import type { SyncStamp } from '@shared-expense/domain';
import { ensureDefaultCategories } from '../../src/categories/repository';
import { addGroupMember, createGroup, listGroups } from '../../src/groups';
import {
  readRepayment,
  readStoredRepayments,
  saveRepayment,
  setRepaymentTrashed,
  updateRepayment,
  type RepaymentUnits,
} from '../../src/ledger/repayments';
import {
  ensureLocalIdentity,
  type LocalIdentity,
} from '../../src/shell/identity';
import { appMigrations } from '../../src/shell/migrations';
import { initializeDatabase, type Database } from '../../src/storage';
import { openNodeDatabase } from '../../src/storage/node';
import {
  applySyncEvents,
  listUnsentSyncEvents,
  makeReadOnlyCopy,
  shareGroup,
} from '../../src/sync';
import { listUnsentRepayments } from '../../src/sync/unsent-repayments';

// Which repayments their group does not have whole, in the states the acceptance tests of
// docs/specs/backup/spec.md do not build: a unit the phone received, one its group had when
// it became a shared ledger, and one an uploaded event carries. Trip is a group of Taylor
// and Casey on the phone `phone`, a shared ledger unless a test shares it later.

const DEVICE = 'phone';

let database: Database;
let identity: LocalIdentity;
let trip: string;
let ids: { Taylor: string; Casey: string };

async function startApp() {
  database = openNodeDatabase(':memory:');
  identity = await initializeDatabase(
    database,
    appMigrations,
    false,
    async (tx) => {
      const local = await ensureLocalIdentity(tx);
      await ensureDefaultCategories(tx, local.personalSpaceId);
      return { ...local, name: 'Taylor' };
    },
  );
  await createGroup(database, 'Trip', identity);
  const [group] = await listGroups(database);
  await addGroupMember(database, group.id, 'Casey');
  const [{ members }] = await listGroups(database);
  trip = group.id;
  ids = { Taylor: members[0].id, Casey: members[1].id };
}

const share = () => shareGroup(database, { groupId: trip, device: DEVICE });

beforeEach(startApp);
afterEach(async () => database.close());

const money = (amountMinor = 5000) => ({
  amountMinor,
  currency: 'USD',
  payer: ids.Taylor,
  receiver: ids.Casey,
});

/** Records that Taylor paid Casey 50.00 and gives its ID. */
async function repay() {
  const before = (await readStoredRepayments(database, trip)).map(
    ({ id }) => id,
  );
  await saveRepayment(database, {
    spaceId: trip,
    date: '2026-10-30',
    ...money(),
  });
  const [added] = (await readStoredRepayments(database, trip)).filter(
    ({ id }) => !before.includes(id),
  );
  return added.id;
}

/**
 * Saves another amount from an Edit Repayment that opened when the repayment's record held
 * `units`: with none, the event is based on nothing.
 */
async function changeAmount(id: string, units?: RepaymentUnits) {
  const opened = (await readRepayment(database, id))!;
  await updateRepayment(
    database,
    id,
    { ...opened, amountMinor: opened.amountMinor + 100 },
    { values: opened, units },
  );
}

const lacking = async () =>
  (await listUnsentRepayments(database)).map(({ id, inCopy, waiting }) => ({
    id,
    inCopy,
    waiting,
  }));

/** Each unit of the repayment's record, with the stamp it has there. */
async function recordedUnits(id: string) {
  const [{ record }] = await database.all<{ record: string }>(
    "SELECT record FROM sync_records WHERE type = 'repayment' AND id = ?",
    [id],
  );
  return (JSON.parse(record) as { units: RepaymentUnits }).units;
}

test('lists a repayment that was never sent, in a shared ledger and in a read-only copy, with its unsent events', async () => {
  await share();
  const id = await repay();
  await setRepaymentTrashed(database, id, true);

  expect(await lacking()).toEqual([{ id, inCopy: false, waiting: true }]);

  await makeReadOnlyCopy(database, trip, 'left');

  expect(await lacking()).toEqual([{ id, inCopy: true, waiting: true }]);
});

test('lists no repayment of a group that is not shared', async () => {
  await repay();

  expect(await lacking()).toEqual([]);
});

test('lists no repayment another phone recorded, whatever this phone changed of it since', async () => {
  await share();
  const id = randomUUID();
  const stamp: SyncStamp = { ms: Date.now() + 1000, counter: 0, device: 'b' };
  await applySyncEvents(database, trip, [
    {
      id: randomUUID(),
      device: 'b',
      receivedAtMs: stamp.ms,
      content: {
        version: 1,
        stamp,
        type: 'repayment',
        id,
        units: {
          date: { value: '2026-10-30' },
          money: { value: money() },
          trashed: { value: false },
        },
      },
    },
  ]);
  await changeAmount(id, await recordedUnits(id));
  // From a form that opened before the phone had its record: based on nothing.
  await changeAmount(id);

  expect(await listUnsentSyncEvents(database)).toHaveLength(2);
  expect(await lacking()).toEqual([]);
});

test('lists no repayment the group had when it became a shared ledger, also after a change that is based on nothing', async () => {
  const id = await repay();
  await share();
  await changeAmount(id);

  expect(await listUnsentSyncEvents(database)).toHaveLength(1);
  expect(await lacking()).toEqual([]);
});

test('lists no repayment whose events the API has while their page is still to come, and lists it again once they wait to be sent again', async () => {
  await share();
  const id = await repay();
  await database.run(
    'INSERT INTO sync_uploaded_events (eventId) SELECT id FROM sync_outbox',
  );
  // Based on nothing, as from a form that opened before the repayment had a record.
  await changeAmount(id);

  expect(await lacking()).toEqual([]);

  await database.run('UPDATE sync_uploaded_events SET resendPosition = 1');

  expect(await lacking()).toEqual([{ id, inCopy: false, waiting: true }]);
});

test('lists no repayment that has a deletion record', async () => {
  await share();
  const id = await repay();
  await database.run(
    `UPDATE sync_records SET record = json_set(record, '$.deleted', json(?))
     WHERE type = 'repayment' AND id = ?`,
    [JSON.stringify({ ms: Date.now(), counter: 9, device: DEVICE }), id],
  );

  expect(await lacking()).toEqual([]);
});

test('ends on unsent events that are based on each other in a circle, which it takes for a unit the group has', async () => {
  await share();
  const id = await repay();
  const { money: recorded } = await recordedUnits(id);
  const other: SyncStamp = { ...recorded!.stamp, counter: 99 };
  // The repayment's first event now bases its money on a second one, which bases on it.
  await database.run(
    `UPDATE sync_outbox SET content = json_set(content, '$.units.money.base', json(?))`,
    [JSON.stringify(other)],
  );
  await database.run(
    'INSERT INTO sync_outbox (id, groupId, content) VALUES (?, ?, ?)',
    [
      randomUUID(),
      trip,
      JSON.stringify({
        version: 1,
        stamp: other,
        type: 'repayment',
        id,
        units: { money: { value: money(), base: recorded!.stamp } },
      }),
    ],
  );

  // Its date and whether it is in the trash are still only this phone's.
  expect(await lacking()).toEqual([{ id, inCopy: false, waiting: true }]);
  await database.run(
    `UPDATE sync_outbox SET content = json_remove(content, '$.units.date', '$.units.trashed')`,
  );
  expect(await lacking()).toEqual([]);
});
