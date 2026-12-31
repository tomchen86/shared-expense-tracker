import type { SyncAccount } from '@shared-expense/domain';
import { ensureDefaultCategories } from '../../src/categories/repository';
import { createGroup, listGroups } from '../../src/groups';
import { ensureLocalIdentity } from '../../src/shell/identity';
import { appMigrations } from '../../src/shell/migrations';
import { initializeDatabase, type Database } from '../../src/storage';
import { openNodeDatabase } from '../../src/storage/node';
import {
  applySyncEvents,
  listUnsentSyncEvents,
  shareGroup,
} from '../../src/sync';
import { sendOwnAccount } from '../../src/sync/own-account';
import * as records from '../../src/sync/records';

// What can come between the parts of a sync's look at who is signed in, beyond the acceptance
// tests of docs/specs/sync/spec.md, whose phones cannot be stopped there: an import just before
// the transaction, and a group joined again as another device while the secure store is slow. And
// a record of another kind under the member's own ID, an error that is no matter of size, and what
// an import lets in beside the member's record (BACKUP-48.5).

const DEVICE = 'phone';
const NOTE = {
  provider: 'apple',
  subject: 'sub',
  signedInAtMs: 1_000,
  taken: true,
};
/** What happens while the secure store is asked. */
let mockMeanwhile: () => Promise<unknown>;

jest.mock('expo-secure-store', () => ({
  getItemAsync: async (name: string) => {
    await mockMeanwhile();
    return name === `signed-in.${DEVICE}` ? JSON.stringify(NOTE) : null;
  },
}));

let database: Database;
let trip: string;
let me: string;

beforeEach(async () => {
  mockMeanwhile = async () => undefined;
  database = openNodeDatabase(':memory:');
  const identity = await initializeDatabase(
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
  trip = group.id;
  me = group.members[0].id;
  await shareGroup(database, { groupId: trip, device: DEVICE });
});
afterEach(async () => {
  jest.restoreAllMocks();
  await database.close();
});

/** The accounts that wait to upload: whose they are, and what they say. */
const accounts = async () =>
  (await listUnsentSyncEvents(database)).map(({ content }) => [
    content.id,
    'units' in content &&
      (content.units as { account?: { value: SyncAccount } }).account?.value,
  ]);
const MINE = [
  expect.any(String),
  { code: expect.any(String) as string, signedInAtMs: 1_000 },
];

test('writes nothing into data that replaced the old just before it would write', async () => {
  let replaced = false;
  const guard = () => {
    if (replaced) throw new Error('Replaced');
  };
  const slow: Database = {
    ...database,
    all: (sql, parameters) => database.all(sql, parameters),
    transaction: (work) => {
      replaced = true;
      return database.transaction(work);
    },
  };

  await expect(sendOwnAccount(slow, trip, guard)).rejects.toThrow('Replaced');
  expect(await accounts()).toEqual([]);

  replaced = false;
  await sendOwnAccount(database, trip, guard);
  expect(await accounts()).toEqual([MINE]);
});

test('writes nothing for the device that the phone joined the group as while the secure store was asked about the one before', async () => {
  mockMeanwhile = () =>
    database.run("UPDATE sync_groups SET device = 'another'");

  await sendOwnAccount(database, trip, () => undefined);

  expect(await accounts()).toEqual([]);
});

test('reads its own account from the record of the member, not from another with that ID', async () => {
  await sendOwnAccount(database, trip, () => undefined);
  expect(await accounts()).toEqual([MINE]);
  const entry = {
    value: null,
    stamp: { ms: 1, counter: 0, device: 'other' },
  };
  await database.run(
    `INSERT INTO sync_records (groupId, type, id, created, record)
     VALUES (?, 'device', ?, ?, ?)`,
    [
      trip,
      me,
      JSON.stringify(entry.stamp),
      JSON.stringify({ type: 'device', id: me, units: { member: entry } }),
    ],
  );

  await sendOwnAccount(database, trip, () => undefined);

  expect(await accounts()).toEqual([MINE]);
});

test('ends the sync with any other error than that the event is too large', async () => {
  const fails = jest
    .spyOn(records, 'writeLocalChange')
    .mockRejectedValue(new Error('The disk is full'));

  await expect(sendOwnAccount(database, trip, () => undefined)).rejects.toThrow(
    'The disk is full',
  );
  expect(fails).toHaveBeenCalledTimes(1);
});

test.each([
  ['applied', 0],
  ['refused', 700_000],
])(
  'takes its own event back, %s, beside a received result without a creation stamp',
  async (_, late) => {
    const created = async () =>
      (
        await database.all<{ created: string }>(
          "SELECT created FROM sync_records WHERE type = 'member' AND id = ?",
          [me],
        )
      )[0].created;
    const before = await created();
    await sendOwnAccount(database, trip, () => undefined);
    const [{ state }] = await database.all<{ state: string }>(
      "SELECT state FROM sync_received WHERE type = 'member' AND id = ?",
      [me],
    );
    const { record } = JSON.parse(state) as { record: unknown };
    await database.run('UPDATE sync_received SET state = ?', [
      JSON.stringify({ record, seeded: false }),
    ]);
    const received = await records.readReceived(database, trip, {
      type: 'member',
      id: me,
    });
    expect(received?.state?.created).toEqual(JSON.parse(before));
    const [{ id, content }] = await listUnsentSyncEvents(database);

    await applySyncEvents(database, trip, [
      { id, device: DEVICE, receivedAtMs: content.stamp.ms - late, content },
    ]);

    expect(await created()).toBe(before);
    const [member] = (await listGroups(database))[0].members;
    expect(member).toMatchObject({ id: me, name: 'Taylor' });
  },
);
