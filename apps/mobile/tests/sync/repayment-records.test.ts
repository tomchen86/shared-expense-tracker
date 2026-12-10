import { randomUUID } from 'node:crypto';
import type { SyncEvent, SyncStamp } from '@shared-expense/domain';
import {
  ensureDefaultCategories,
  listCategories,
} from '../../src/categories/repository';
import { addGroupMember, createGroup, listGroups } from '../../src/groups';
import { saveExpense } from '../../src/ledger/expenses';
import { dropPartRecordedRepayments } from '../../src/ledger/merged-repayment';
import {
  readRepayment,
  readStoredRepayments,
  saveRepayment,
  setRepaymentTrashed,
  updateRepayment,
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
  shareGroup,
} from '../../src/sync';
import { snapshotRecords } from '../../src/sync/records';
import {
  countUnsentLost,
  sendMissingRepaymentUnits,
  storeOlderRepayments,
  writeMissingRepaymentUnits,
} from '../../src/sync/repayment-records';

// What a phone does with a shared ledger's repayments beyond what the acceptance tests of
// docs/specs/sync/spec.md reach: Trip is a shared ledger of Taylor, Casey and Blake on the
// phone `phone`, and `remote` is another phone's device ID.

const HOUR = 3_600_000;
const DEVICE = 'phone';

let database: Database;
let identity: LocalIdentity;
let trip: string;
let ids: { Taylor: string; Casey: string; Blake: string };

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
  await addGroupMember(database, group.id, 'Blake');
  const [{ members }] = await listGroups(database);
  trip = group.id;
  ids = { Taylor: members[0].id, Casey: members[1].id, Blake: members[2].id };
}

const share = () => shareGroup(database, { groupId: trip, device: DEVICE });

beforeEach(async () => {
  await startApp();
  await share();
});
afterEach(async () => database.close());

const money = (amountMinor = 5000) => ({
  amountMinor,
  currency: 'USD',
  payer: ids.Taylor,
  receiver: ids.Casey,
});

/** Records that Taylor paid Casey 50.00 and gives its ID. */
async function repay(amountMinor = 5000) {
  const before = (await readStoredRepayments(database, trip)).map(
    ({ id }) => id,
  );
  await saveRepayment(database, {
    spaceId: trip,
    date: '2026-10-30',
    ...money(amountMinor),
  });
  const [added] = (await readStoredRepayments(database, trip)).filter(
    ({ id }) => !before.includes(id),
  );
  return added.id;
}

const stored = () => readStoredRepayments(database, trip);

/** Edit Repayment opened on the repayment as it is now, and saved with `values`. */
async function edit(id: string, values: Parameters<typeof updateRepayment>[2]) {
  const opened = (await readRepayment(database, id))!;
  await updateRepayment(database, id, values, {
    values: opened,
    units: opened.units,
  });
}

/** The record of the repayment `id` as a snapshot of Trip would hold it now. */
const recordOf = async (id: string) =>
  (await snapshotRecords(database, trip)).find((record) => record.id === id);

const unsent = () => listUnsentSyncEvents(database);

/** Leaves the repayment as a build from before repayments synced kept it: no record, no event. */
async function asRecordedBeforeSync(id: string) {
  await database.run(
    "DELETE FROM sync_outbox WHERE json_extract(content, '$.id') = ?",
    [id],
  );
  await database.run(
    "DELETE FROM sync_records WHERE type = 'repayment' AND id = ?",
    [id],
  );
}

/** Hands the phone an event as a download does, uploaded by `device` and received at its stamp unless given. */
const receive = (
  content: unknown,
  device: string,
  receivedAtMs = (content as SyncEvent).stamp.ms,
  id: string = randomUUID(),
) => applySyncEvents(database, trip, [{ id, device, receivedAtMs, content }]);

/** The phone's own unsent event at `index` comes back: applied and gone from the unsent ones, or refused for its clock. */
async function comesBack(index: number, refused = false) {
  const event = (await unsent())[index];
  await receive(
    event.content,
    DEVICE,
    event.content.stamp.ms - (refused ? 2 * HOUR : 0),
    event.id,
  );
  await database.run('DELETE FROM sync_outbox WHERE id = ?', [event.id]);
}

let later = 0;
const remoteStamp = (): SyncStamp => {
  later += 1000;
  return { ms: Date.now() + later, counter: 0, device: 'remote' };
};

/** Another phone's first event of a repayment; gives its ID and its stamp. */
async function remoteRepays(trashed = false) {
  const id = randomUUID();
  const stamp = remoteStamp();
  await receive(
    {
      version: 1,
      stamp,
      type: 'repayment',
      id,
      units: {
        date: { value: '2026-10-30' },
        money: { value: money() },
        trashed: { value: trashed },
      },
    },
    'remote',
  );
  return { id, stamp };
}

async function addExpense(title: string) {
  const [category] = await listCategories(database, trip);
  await saveExpense(
    database,
    identity,
    {
      title,
      amountMinor: 3000,
      currency: 'USD',
      date: '2026-10-30',
      categoryId: category.id,
    },
    undefined,
    {
      groupId: trip,
      payerId: ids.Casey,
      participants: [ids.Taylor, ids.Casey, ids.Blake],
    },
  );
}

describe('the unsent events a snapshot that replaces a read-only copy loses', () => {
  test('are none of those of a repayment that was never sent, however often it was changed', async () => {
    const id = await repay();
    await edit(id, { date: '2026-10-29', ...money(6000) });
    await setRepaymentTrashed(database, id, true);

    expect(await unsent()).toHaveLength(3);
    expect(await countUnsentLost(database, trip)).toBe(0);
  });

  test('are those of a repayment whose first event came back, also once later changes have rewritten every unit', async () => {
    const id = await repay();
    await comesBack(0);
    await edit(id, { date: '2026-10-29', ...money(6000) });
    await setRepaymentTrashed(database, id, true);

    // Every unit of the record now has the stamp of an unsent event, and the group has it.
    expect(await unsent()).toHaveLength(2);
    expect(await countUnsentLost(database, trip)).toBe(2);
  });

  test('are those of a repayment the group had when it became a shared ledger', async () => {
    await database.close();
    await startApp();
    const id = await repay();
    await share();
    await edit(id, { date: '2026-10-29', ...money(6000) });
    await setRepaymentTrashed(database, id, true);

    expect(await countUnsentLost(database, trip)).toBe(2);
  });

  test('are those of a repayment another phone recorded, and of other records, beside a repayment that was never sent', async () => {
    const { id } = await remoteRepays();
    await setRepaymentTrashed(database, id, true);
    await addExpense('Lunch');
    await repay();

    expect(await unsent()).toHaveLength(3);
    expect(await countUnsentLost(database, trip)).toBe(2);
  });
});

describe('a refused event of a repayment whose record lacked units', () => {
  test('leaves the stored repayment when it was its only event: it is still one that only this phone has, and is sent whole later', async () => {
    const id = await repay();
    await asRecordedBeforeSync(id);
    await edit(id, { date: '2026-10-30', ...money(6000) });

    await comesBack(0, true);

    expect(await recordOf(id)).toBeUndefined();
    expect(await stored()).toEqual([
      expect.objectContaining({ id, amountMinor: 6000, trashOrder: null }),
    ]);

    await database.transaction((tx) =>
      writeMissingRepaymentUnits(tx, { groupId: trip, device: DEVICE }),
    );

    expect((await unsent()).map(({ content }) => content)).toEqual([
      expect.objectContaining({
        id,
        units: {
          date: { value: '2026-10-30' },
          money: { value: money(6000) },
          trashed: { value: false },
        },
      }),
    ]);
  });

  test('takes the stored repayment with it when the record was whole and no longer is', async () => {
    const id = await repay();
    await asRecordedBeforeSync(id);
    await setRepaymentTrashed(database, id, true);
    await database.transaction((tx) =>
      writeMissingRepaymentUnits(tx, { groupId: trip, device: DEVICE }),
    );
    expect(Object.keys((await recordOf(id))!.units).sort()).toEqual([
      'date',
      'money',
      'trashed',
    ]);

    // The delete is refused: the other phones hold its date and money alone, and show nothing.
    await comesBack(0, true);

    expect(await stored()).toEqual([]);
    expect(Object.keys((await recordOf(id))!.units).sort()).toEqual([
      'date',
      'money',
    ]);
    // And no later sync writes anything for it.
    await storeOlderRepayments(database, trip, () => undefined);
    expect(await stored()).toEqual([]);
    expect(
      await database.transaction((tx) =>
        writeMissingRepaymentUnits(tx, { groupId: trip, device: DEVICE }),
      ),
    ).toBe(false);
  });
});

describe('writing what the records of the stored repayments lack', () => {
  const guard = () => undefined;

  test('waits while the download stopped before the last event, for a key or for an update of the app', async () => {
    const id = await repay();
    await asRecordedBeforeSync(id);

    await sendMissingRepaymentUnits(database, trip, guard, true);
    expect(await unsent()).toEqual([]);

    await database.run(
      'UPDATE sync_groups SET waitsForUpdate = 1 WHERE groupId = ?',
      [trip],
    );
    await sendMissingRepaymentUnits(database, trip, guard, false);
    expect(await unsent()).toEqual([]);

    await database.run(
      'UPDATE sync_groups SET waitsForUpdate = 0 WHERE groupId = ?',
      [trip],
    );
    await sendMissingRepaymentUnits(database, trip, guard, false);
    expect(await unsent()).toHaveLength(1);
    expect(Object.keys((await recordOf(id))!.units).sort()).toEqual([
      'date',
      'money',
      'trashed',
    ]);
  });

  test('writes nothing for a read-only copy', async () => {
    const id = await repay();
    await asRecordedBeforeSync(id);
    await database.run(
      "UPDATE sync_groups SET readOnly = 'left' WHERE groupId = ?",
      [trip],
    );

    await sendMissingRepaymentUnits(database, trip, guard, false);
    await storeOlderRepayments(database, trip, guard);

    expect(await unsent()).toEqual([]);
    expect(await recordOf(id)).toBeUndefined();
  });
});

describe('storing the repayments an older build received', () => {
  test('places each after the expense created last before it, orders the trash by when each was moved there, and counts those as seen', async () => {
    await addExpense('Breakfast');
    const first = await remoteRepays();
    await addExpense('Lunch');
    const second = await remoteRepays();
    const third = await remoteRepays();
    // The third is moved to the trash before the second, which was created before it.
    const bin = (id: string) =>
      receive(
        {
          version: 1,
          stamp: remoteStamp(),
          type: 'repayment',
          id,
          units: { trashed: { value: true } },
        },
        'remote',
      );
    await bin(third.id);
    await bin(second.id);
    const expenses = await database.all<{ title: string; place: number }>(
      'SELECT title, rowid AS place FROM expenses ORDER BY rowid',
    );
    await database.run('DELETE FROM repayments WHERE spaceId = ?', [trip]);
    const records = await snapshotRecords(database, trip);

    await storeOlderRepayments(database, trip, () => undefined);

    const rows = await stored();
    const row = (id: string) => rows.find((each) => each.id === id)!;
    expect(rows).toHaveLength(3);
    expect(row(first.id).addedAfter).toBe(expenses[0].place);
    expect(row(second.id).addedAfter).toBe(expenses[1].place);
    expect(row(third.id).addedAfter).toBe(expenses[1].place);
    expect(row(first.id).changedAt).toBe(first.stamp.ms);
    expect(row(first.id).trashOrder).toBeNull();
    expect(row(third.id).trashOrder).not.toBeNull();
    expect(row(second.id).trashOrder).toBeGreaterThan(
      row(third.id).trashOrder!,
    );
    expect(
      await database.all(
        'SELECT id FROM repayments WHERE trashOrder IS NOT NULL AND deletionSeen = 0',
      ),
    ).toEqual([]);
    // No event, no change of a record, and nothing more the next time.
    expect(await unsent()).toHaveLength(2);
    expect(await snapshotRecords(database, trip)).toEqual(records);
    await storeOlderRepayments(database, trip, () => undefined);
    expect(await stored()).toEqual(rows);
  });
});

test('a rejoin drops a kept repayment whose record the snapshot holds without its three units, and keeps the others', async () => {
  const whole = await remoteRepays();
  const partial = await repay();
  const unrecorded = await repay();
  await asRecordedBeforeSync(unrecorded);
  // As after the copy's own records went and the snapshot brought only the money of one.
  await asRecordedBeforeSync(partial);
  await receive(
    {
      version: 1,
      stamp: remoteStamp(),
      type: 'repayment',
      id: partial,
      units: { money: { value: money(7000) } },
    },
    'remote',
  );
  expect((await stored()).map(({ id }) => id).sort()).toEqual(
    [whole.id, partial, unrecorded].sort(),
  );

  await database.transaction((tx) => dropPartRecordedRepayments(tx, trip));

  expect((await stored()).map(({ id }) => id).sort()).toEqual(
    [whole.id, unrecorded].sort(),
  );
});
