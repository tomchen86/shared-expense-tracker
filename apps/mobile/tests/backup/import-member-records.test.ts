import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type {
  SyncAccount,
  SyncEvent,
  SyncRecord,
  SyncStamp,
} from '@shared-expense/domain';
import { CREATE_EXPORT_TABLE, EXPORT_TABLE } from '../../src/backup/export';
import { importData, readExportFile } from '../../src/backup/import';
import { ensureDefaultCategories } from '../../src/categories/repository';
import {
  addGroupMember,
  createGroup,
  listGroups,
  renameGroupMember,
} from '../../src/groups';
import { ensureLocalIdentity } from '../../src/shell/identity';
import { appMigrations } from '../../src/shell/migrations';
import { initializeDatabase, type Database } from '../../src/storage';
import { openNodeDatabase } from '../../src/storage/node';
import {
  applySyncEvents,
  listUnsentSyncEvents,
  makeReadOnlyCopy,
  shareGroup,
} from '../../src/sync';
import { sharedGroup, writeLocalChange } from '../../src/sync/records';

// A file of a phone in the middle of things comes in (BACKUP-135.1): the records of its members
// and of its roster are those that the app's own code leaves, and some have only a part.

jest.mock('../../src/storage/expo-files', () => ({
  openDatabaseFile: (path: string) =>
    jest
      .requireActual<typeof import('../../src/storage/node')>(
        '../../src/storage/node',
      )
      .openNodeDatabase(path),
}));

const OWN = '1c9e6679-7425-40de-944b-e07fc1f90ae7';
const ACCOUNT: SyncAccount = { code: 'ab'.repeat(32), signedInAtMs: 1_000 };
/** A stored record while a test changes it. */
type Changed = {
  type: string;
  units: Record<string, { value: unknown; stamp?: unknown }>;
  [field: string]: unknown;
};
let directory: string;

async function newPhone() {
  const database = openNodeDatabase(':memory:');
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
  return { database, identity };
}

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'import-member-records-'));
});
afterEach(() => rmSync(directory, { recursive: true, force: true }));

/** Every record of a member or of the roster: the units it has, and those of the received result. */
async function recordsIn(database: Database) {
  const rows = await database.all<{
    name: string;
    type: string;
    id: string;
    record: string;
    received: number;
    state: string | null;
  }>(
    `SELECT g.name, r.type, r.id, r.record, v.id IS NOT NULL AS received, v.state
     FROM sync_records r JOIN groups g ON g.id = r.groupId
     LEFT JOIN sync_received v USING (groupId, type, id)
     WHERE r.type IN ('member', 'device') ORDER BY g.position, r.type, r.id`,
  );
  const units = (record: SyncRecord) =>
    Object.keys(record.units).sort().join(', ');
  return rows.map(({ name, type, id, record, received, state }) => ({
    group: name,
    type,
    id,
    has: units(JSON.parse(record) as SyncRecord),
    ...(received && {
      received:
        state === null
          ? 'nothing yet'
          : units((JSON.parse(state) as { record: SyncRecord }).record),
    }),
  }));
}

test('takes a file with records that have come in part, were taken back, or were left behind', async () => {
  const { database, identity } = await newPhone();
  for (const name of ['Brisbane', 'Tokyo', 'Perth']) {
    await createGroup(database, name, identity);
    const { id } = (await listGroups(database)).at(-1)!;
    await addGroupMember(database, id, 'Casey');
    await shareGroup(database, { groupId: id, device: OWN });
  }
  const [brisbane, tokyo, perth] = await listGroups(database);
  const [me, casey] = brisbane.members.map(({ id }) => id);

  let ms = Date.now();
  const event = (
    type: 'member' | 'device',
    id: string,
    values: Record<string, unknown>,
    device = 'phone-b',
  ) => ({
    version: 1,
    stamp: { ms: (ms += 1), counter: 0, device } satisfies SyncStamp,
    type,
    id,
    units: Object.fromEntries(
      Object.entries(values).map(([name, value]) => [name, { value }]),
    ),
  });
  const arrive = (
    content: { stamp: SyncStamp },
    late = 0,
    id: string = randomUUID(),
  ) =>
    applySyncEvents(database, brisbane.id, [
      {
        id,
        device: content.stamp.device,
        receivedAtMs: content.stamp.ms - late,
        content,
      },
    ]);
  const memberNamed = async (name: string) =>
    (await listGroups(database))[0].members.find(
      (member) => member.name === name,
    )!.id;
  const waitingFor = async (id: string) =>
    (await listUnsentSyncEvents(database)).filter(
      ({ content }) => content.id === id,
    ) as { id: string; content: SyncEvent }[];

  // Events of members whose first event has not come: no group shows them yet.
  const [onlyName, onlyRemoved, onlyAccount] = [1, 2, 3].map(() =>
    randomUUID(),
  );
  await arrive(event('member', onlyName, { name: 'Ann' }));
  await arrive(event('member', onlyRemoved, { removed: true }));
  await arrive(event('member', onlyAccount, { account: ACCOUNT }));
  // One whose parts have come the other way round.
  const whole = randomUUID();
  await arrive(event('member', whole, { account: null }));
  await arrive(event('member', whole, { name: 'Bo', removed: false }));
  // Phones: one of a member who is here, one of a member who is not, and one that has left.
  const boxKey = '5a'.repeat(32);
  const as = (memberId: string) => ({
    member: { memberId, userId: randomUUID(), boxKey },
  });
  await arrive(event('device', 'phone-b', as(casey)));
  await arrive(event('device', 'phone-c', as(onlyAccount), 'phone-c'));
  await arrive(event('device', 'phone-d', as(whole), 'phone-d'));
  await arrive(event('device', 'phone-d', { member: null }, 'phone-d'));

  // The phone's own changes that wait, one with another phone's change of that member.
  await addGroupMember(database, brisbane.id, 'Dee');
  const dee = await memberNamed('Dee');
  await addGroupMember(database, brisbane.id, 'Eve');
  const eve = await memberNamed('Eve');
  await arrive(event('member', eve, { name: 'Evan' }));
  await renameGroupMember(database, brisbane.id, casey, 'Cass');
  await database.transaction(async (tx) =>
    writeLocalChange(tx, (await sharedGroup(tx, brisbane.id))!, 'member', me, {
      account: ACCOUNT,
    }),
  );
  // One whose first event no phone applies, while a second one waits.
  await addGroupMember(database, brisbane.id, 'Flo');
  const flo = await memberNamed('Flo');
  await renameGroupMember(database, brisbane.id, flo, 'Florence');
  const [first] = await waitingFor(flo);
  await arrive(first.content, 700_000, first.id);

  // A read-only copy, and a ledger that waits for a snapshot.
  await renameGroupMember(database, tokyo.id, tokyo.members[1].id, 'Kay');
  await database.transaction((tx) => makeReadOnlyCopy(tx, tokyo.id, 'left'));
  await database.run(
    'UPDATE sync_groups SET waitsForSnapshot = 1 WHERE groupId = ?',
    [perth.id],
  );

  const records = await recordsIn(database);
  const inBrisbane = (id: string) => records.find((one) => one.id === id);
  const both = 'name, removed';
  expect(inBrisbane(onlyName)).toMatchObject({ has: 'name' });
  expect(inBrisbane(onlyRemoved)).toMatchObject({ has: 'removed' });
  expect(inBrisbane(onlyAccount)).toMatchObject({ has: 'account' });
  expect(inBrisbane(whole)).toMatchObject({ has: `account, ${both}` });
  expect(inBrisbane('phone-d')).toMatchObject({ has: 'member' });
  expect(inBrisbane(dee)).toMatchObject({ has: both, received: 'nothing yet' });
  expect(inBrisbane(eve)).toMatchObject({ has: both, received: 'name' });
  expect(inBrisbane(casey)).toMatchObject({ has: both, received: both });
  expect(inBrisbane(me)).toMatchObject({
    has: `account, ${both}`,
    received: both,
  });
  expect(inBrisbane(flo)).toMatchObject({
    has: 'name',
    received: 'nothing yet',
  });

  const path = join(directory, 'export.sqlite');
  await database.run('VACUUM INTO ?', [path]);
  await database.close();
  const file = openNodeDatabase(path);
  await file.exec(
    `${CREATE_EXPORT_TABLE}; INSERT INTO ${EXPORT_TABLE} VALUES (0)`,
  );
  await file.close();
  const { database: other } = await newPhone();
  await expect(readExportFile(other, path)).resolves.toMatchObject({
    groups: 3,
  });
  await importData(other, path, other.transaction);
  expect(await recordsIn(other)).toEqual(records);
  await other.close();
});

test.each<[string, (record: Changed) => void]>([
  [
    'another kind, and what that one holds',
    (record) => {
      record.type = 'device';
      record.units = {
        member: { value: null, stamp: record.units.name.stamp },
      };
    },
  ],
  ['a field that no record has', (record) => (record.seeded = false)],
])("does not take a file whose member's record has %s", async (_, change) => {
  const { database, identity } = await newPhone();
  await createGroup(database, 'Brisbane', identity);
  const [{ id, members }] = await listGroups(database);
  await shareGroup(database, { groupId: id, device: OWN });
  const path = join(directory, 'export.sqlite');
  await database.exec(
    `${CREATE_EXPORT_TABLE}; INSERT INTO ${EXPORT_TABLE} VALUES (0)`,
  );
  const key = "WHERE type = 'member' AND id = ?";
  const [row] = await database.all<{ record: string }>(
    `SELECT record FROM sync_records ${key}`,
    [members[0].id],
  );
  const record = JSON.parse(row.record) as Changed;
  change(record);
  await database.run(`UPDATE sync_records SET record = ? ${key}`, [
    JSON.stringify(record),
    members[0].id,
  ]);
  await database.run('VACUUM INTO ?', [path]);
  await database.close();

  const { database: other } = await newPhone();
  await expect(readExportFile(other, path)).rejects.toThrow(
    'The file cannot be used',
  );
  await other.close();
});

test('looks at the account of a record that only calls itself a member', async () => {
  const id = randomUUID();
  const stamp: SyncStamp = { ms: 1_000, counter: 0, device: OWN };
  const read = async (account: object) => {
    const { database, identity } = await newPhone();
    await createGroup(database, 'Brisbane', identity);
    const [{ id: groupId }] = await listGroups(database);
    await shareGroup(database, { groupId, device: OWN });
    await database.run(
      `INSERT INTO sync_records (groupId, type, id, created, record)
       VALUES (?, 'distinct', ?, ?, ?)`,
      [
        groupId,
        id,
        JSON.stringify(stamp),
        JSON.stringify({ type: 'member', id, units: { account } }),
      ],
    );
    await database.exec(
      `${CREATE_EXPORT_TABLE}; INSERT INTO ${EXPORT_TABLE} VALUES (0)`,
    );
    const path = join(directory, `${randomUUID()}.sqlite`);
    await database.run('VACUUM INTO ?', [path]);
    await database.close();
    const { database: other } = await newPhone();
    try {
      return await readExportFile(other, path);
    } finally {
      await other.close();
    }
  };

  await expect(read({ value: ACCOUNT, stamp })).resolves.toMatchObject({
    groups: 1,
  });
  await expect(read({ value: ACCOUNT })).rejects.toThrow(
    'The file cannot be used',
  );
});
