import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  initializeDatabase,
  runMigrations,
  type Database,
} from '../../src/storage';
import { openNodeDatabase } from '../../src/storage/node';
import { ensureLocalIdentity } from '../../src/shell/identity';
import { appMigrations } from '../../src/shell/migrations';
import {
  groupArchiveMigration,
  groupMigrations,
} from '../../src/groups/migrations';
import { listGroups } from '../../src/groups';
import {
  expenseAllocationOrderMigration,
  expenseMigrations,
  expenseTrashMigration,
} from '../../src/ledger/migrations';
import { listExpenses } from '../../src/ledger';

// The columns that came after: an expense's store, which an upgrade leaves empty.
const noStore = {
  storeName: null,
  storeAddress: null,
  storeLatitude: null,
  storeLongitude: null,
  storeStamp: null,
  storeShortAddress: null,
};

const original =
  "CREATE TABLE original (value TEXT); INSERT INTO original VALUES ('keep me')";
let directory: string;
let file: string;
let database: Database;

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'startup-transactions-'));
  file = join(directory, 'app.db');
  database = openNodeDatabase(file);
});
afterEach(async () => {
  await database.close();
  rmSync(directory, { recursive: true, force: true });
});

test('appends migrations in order, retains rows, and records the SHA-256 of exact SQL', async () => {
  await runMigrations(database, [original]);
  const append =
    "ALTER TABLE original ADD COLUMN label TEXT; UPDATE original SET label = '你好'";
  await runMigrations(database, [original, append]);
  await runMigrations(database, [original, append]);
  expect(await database.all('SELECT * FROM original')).toEqual([
    { value: 'keep me', label: '你好' },
  ]);
  expect(
    await database.all('SELECT * FROM _migrations ORDER BY position'),
  ).toEqual(
    [original, append].map((sql, index) => ({
      position: index + 1,
      checksum: createHash('sha256').update(sql).digest('hex'),
    })),
  );
});

test('a later migration failure rolls back earlier migrations, their records, and partial SQL', async () => {
  await runMigrations(database, [original]);
  const before = readFileSync(file);
  await expect(
    runMigrations(database, [
      original,
      'CREATE TABLE added (id INTEGER)',
      "UPDATE original SET value = 'changed'; INSERT INTO missing_table VALUES (1)",
    ]),
  ).rejects.toThrow('no such table');
  await database.close();
  expect(readFileSync(file)).toEqual(before);
});

test('a migration record write failure rolls back its schema changes', async () => {
  await runMigrations(database, [original]);
  await database.exec(
    "CREATE TRIGGER fail_record BEFORE INSERT ON _migrations BEGIN SELECT RAISE(FAIL, 'record rejected'); END",
  );
  const before = readFileSync(file);
  await expect(
    runMigrations(database, [original, 'CREATE TABLE added (id INTEGER)']),
  ).rejects.toThrow('record rejected');
  await database.close();
  expect(readFileSync(file)).toEqual(before);
});

test('an identity failure rolls back successful pending migrations and partially written identity data', async () => {
  await runMigrations(database, [original]);
  const before = readFileSync(file);
  const identityFailure = `CREATE TABLE audit (value TEXT);
    CREATE TRIGGER reject_identity AFTER INSERT ON local_identity BEGIN
      INSERT INTO audit VALUES ('partial write');
      SELECT RAISE(FAIL, 'identity rejected');
    END`;
  await expect(
    initializeDatabase(
      database,
      [original, ...appMigrations, identityFailure],
      true,
      ensureLocalIdentity,
    ),
  ).rejects.toThrow('identity rejected');
  await database.close();
  expect(readFileSync(file)).toEqual(before);
});

test('a read-only database that needs an identity remains byte-for-byte unchanged', async () => {
  await runMigrations(database, appMigrations);
  await database.close();
  const before = readFileSync(file);
  database = openNodeDatabase(file, { readOnly: true });
  await expect(
    initializeDatabase(database, appMigrations, true, ensureLocalIdentity),
  ).rejects.toThrow('readonly');
  await database.close();
  expect(readFileSync(file)).toEqual(before);
});

test('a read-only database that needs no writes can restore an existing name and identity', async () => {
  const identity = await initializeDatabase(
    database,
    appMigrations,
    false,
    ensureLocalIdentity,
  );
  await database.run('UPDATE local_identity SET name = ?', ['Alice']);
  await database.close();
  const before = readFileSync(file);
  database = openNodeDatabase(file, { readOnly: true });
  await expect(
    initializeDatabase(database, appMigrations, false, ensureLocalIdentity),
  ).resolves.toEqual({ ...identity, name: 'Alice' });
  await database.close();
  expect(readFileSync(file)).toEqual(before);
});

test.each(['migration', 'identity'])(
  'a failed development reset restores the previous database after %s failure',
  async (failure) => {
    await runMigrations(database, [original]);
    const before = readFileSync(file);
    await expect(
      initializeDatabase(
        database,
        failure === 'migration'
          ? [...appMigrations, 'INSERT INTO missing VALUES (1)']
          : appMigrations,
        true,
        async (transaction) => {
          await ensureLocalIdentity(transaction);
          throw new Error('identity initialization failed');
        },
      ),
    ).rejects.toThrow();
    await database.close();
    expect(readFileSync(file)).toEqual(before);
  },
);

test('development reset clears views, triggers, quoted names, and foreign-key cycles', async () => {
  await runMigrations(database, [
    `
    CREATE TABLE parent (id INTEGER PRIMARY KEY, child INTEGER REFERENCES child(id));
    CREATE TABLE child (id INTEGER PRIMARY KEY, parent INTEGER REFERENCES parent(id));
    CREATE TABLE "quoted""table" (value TEXT);
    CREATE VIEW previous_view AS SELECT * FROM parent;
    CREATE TRIGGER previous_trigger AFTER INSERT ON parent BEGIN INSERT INTO "quoted""table" VALUES ('old'); END;
    INSERT INTO parent VALUES (1, NULL);
    INSERT INTO child VALUES (1, 1);
    UPDATE parent SET child = 1;
  `,
  ]);
  await initializeDatabase(database, appMigrations, true, ensureLocalIdentity);
  expect(
    await database.all(
      "SELECT name FROM sqlite_master WHERE type IN ('table', 'view', 'trigger') ORDER BY name",
    ),
  ).toEqual([
    { name: '_migrations' },
    { name: 'categories' },
    { name: 'device_identity' },
    { name: 'dismissed_payments' },
    { name: 'entered_payments' },
    { name: 'expense_changes' },
    { name: 'expense_left_over_people' },
    { name: 'expense_list_orders' },
    { name: 'expense_payments' },
    { name: 'expense_shares' },
    { name: 'expense_split_amounts' },
    { name: 'expense_split_item_people' },
    { name: 'expense_split_items' },
    { name: 'expense_split_percentages' },
    { name: 'expense_splits' },
    { name: 'expense_splits_by_amount' },
    { name: 'expenses' },
    { name: 'group_invites' },
    { name: 'group_members' },
    { name: 'groups' },
    { name: 'join_requests' },
    { name: 'local_identity' },
    { name: 'pending_invites' },
    { name: 'personal_expense_discounts' },
    { name: 'personal_expense_items' },
    { name: 'recorded_payments' },
    { name: 'repayments' },
    { name: 'seen_deletions' },
    { name: 'sync_clock' },
    { name: 'sync_groups' },
    { name: 'sync_money_comparisons' },
    { name: 'sync_outbox' },
    { name: 'sync_own_money' },
    { name: 'sync_received' },
    { name: 'sync_records' },
    { name: 'sync_refusals' },
    { name: 'sync_unapplied' },
    { name: 'sync_uploaded_events' },
  ]);
  expect(await database.all('PRAGMA foreign_keys')).toEqual([
    { foreign_keys: 1 },
  ]);
});

test('development mode does not treat an unreadable migration record as a reset signal', async () => {
  await database.exec(
    "CREATE TABLE _migrations (invalid TEXT); INSERT INTO _migrations VALUES ('keep me')",
  );
  const before = readFileSync(file);
  await expect(
    initializeDatabase(database, appMigrations, true, ensureLocalIdentity),
  ).rejects.toThrow('no such column');
  await database.close();
  expect(readFileSync(file)).toEqual(before);
});

test('development mode cannot reset a read-only database and leaves its old data intact', async () => {
  await runMigrations(database, [original]);
  await database.close();
  const before = readFileSync(file);
  database = openNodeDatabase(file, { readOnly: true });
  await expect(
    initializeDatabase(database, appMigrations, true, ensureLocalIdentity),
  ).rejects.toThrow('readonly');
  await database.close();
  expect(readFileSync(file)).toEqual(before);
});

test('adding group storage preserves existing identity, appearance, categories and migration records', async () => {
  const previous = appMigrations.slice(
    0,
    appMigrations.indexOf(groupMigrations[0]),
  );
  const localIdentity = await initializeDatabase(
    database,
    previous,
    false,
    ensureLocalIdentity,
  );
  await database.run(
    "UPDATE local_identity SET name = 'Taylor', appearance = 'dark'",
  );
  await database.run(
    "INSERT INTO categories (id, name, color, isDefault, position, createdByUserId, spaceId) VALUES ('category', 'Travel', '#123456', 0, 1, ?, ?)",
    [localIdentity.userId, localIdentity.personalSpaceId],
  );
  // Later migrations may add identity columns; the ones before must stay as they were.
  const identityColumns =
    'SELECT singleton, userId, personalSpaceId, personalParticipantId, name, appearance FROM local_identity';
  const identity = await database.all(identityColumns);
  const categories = await database.all('SELECT * FROM categories');
  const records = await database.all(
    'SELECT * FROM _migrations ORDER BY position',
  );

  await initializeDatabase(database, appMigrations, false, ensureLocalIdentity);

  expect(await database.all(identityColumns)).toEqual(identity);
  expect(
    await database.all(
      'SELECT id, name, color, isDefault, position, createdByUserId, spaceId, isUncategorized FROM categories',
    ),
  ).toEqual(categories);
  expect(
    await database.all('SELECT * FROM _migrations ORDER BY position LIMIT ?', [
      previous.length,
    ]),
  ).toEqual(records);
  expect(await listGroups(database)).toEqual([]);
});

test('adding expense storage preserves groups, identity and existing migration records', async () => {
  const previous = appMigrations.slice(
    0,
    appMigrations.indexOf(expenseMigrations[0]),
  );
  const identity = await initializeDatabase(
    database,
    previous,
    false,
    ensureLocalIdentity,
  );
  await database.run(
    "INSERT INTO groups (id, name, position) VALUES ('trip', 'Trip', 0)",
  );
  await database.run(
    "INSERT INTO group_members (id, groupId, userId, name) VALUES ('member', 'trip', ?, 'Taylor')",
    [identity.userId],
  );
  const groups = await database.all('SELECT * FROM groups');
  const members = await database.all(
    'SELECT id, groupId, userId, name FROM group_members',
  );
  const records = await database.all(
    'SELECT * FROM _migrations ORDER BY position',
  );

  await expect(
    initializeDatabase(database, appMigrations, false, ensureLocalIdentity),
  ).resolves.toEqual(identity);

  expect(await database.all('SELECT id, name, position FROM groups')).toEqual(
    groups,
  );
  expect(
    await database.all('SELECT id, groupId, userId, name FROM group_members'),
  ).toEqual(members);
  expect(
    await database.all('SELECT * FROM _migrations ORDER BY position LIMIT ?', [
      previous.length,
    ]),
  ).toEqual(records);
  expect(await listExpenses(database)).toEqual([]);
});

test('adding the archive flag preserves existing groups and migration records', async () => {
  const previous = appMigrations.slice(
    0,
    appMigrations.indexOf(groupArchiveMigration),
  );
  const identity = await initializeDatabase(
    database,
    previous,
    false,
    ensureLocalIdentity,
  );
  await database.exec(
    "INSERT INTO groups (id, name, position) VALUES ('trip', 'Trip', 1), ('home', 'Home', 2)",
  );
  const records = await database.all(
    'SELECT * FROM _migrations ORDER BY position',
  );

  await expect(
    initializeDatabase(database, appMigrations, false, ensureLocalIdentity),
  ).resolves.toEqual(identity);

  expect(await database.all('SELECT * FROM groups ORDER BY position')).toEqual([
    { id: 'trip', name: 'Trip', position: 1, archived: 0 },
    { id: 'home', name: 'Home', position: 2, archived: 0 },
  ]);
  expect(
    await database.all('SELECT * FROM _migrations ORDER BY position LIMIT ?', [
      previous.length,
    ]),
  ).toEqual(records);
});

test('adding member lifecycle storage preserves existing members, their order and migration records', async () => {
  const previous = appMigrations.slice(
    0,
    appMigrations.indexOf(groupMigrations[1]),
  );
  const identity = await initializeDatabase(
    database,
    previous,
    false,
    ensureLocalIdentity,
  );
  await database.exec(`
    INSERT INTO groups VALUES ('trip', 'Trip', 1), ('home', 'Home', 2);
    INSERT INTO group_members (id, groupId, userId, name) VALUES
      ('taylor', 'trip', 'user-taylor', 'Taylor'),
      ('casey', 'trip', 'user-casey', 'Casey'),
      ('blake', 'trip', 'user-blake', 'Blake'),
      ('sam', 'home', 'user-sam', 'Sam');
  `);
  const members = await database.all(
    'SELECT id, groupId, userId, name FROM group_members ORDER BY rowid',
  );
  const records = await database.all(
    'SELECT * FROM _migrations ORDER BY position',
  );

  await expect(
    initializeDatabase(database, appMigrations, false, ensureLocalIdentity),
  ).resolves.toEqual(identity);
  expect(
    await database.all(
      'SELECT id, groupId, userId, name FROM group_members ORDER BY position',
    ),
  ).toEqual(members);
  expect(
    (await listGroups(database)).map((group) => [
      group.name,
      group.members.map((member) => member.name),
    ]),
  ).toEqual([
    ['Trip', ['Taylor', 'Casey', 'Blake']],
    ['Home', ['Sam']],
  ]);
  expect(
    await database.all('SELECT * FROM _migrations ORDER BY position LIMIT ?', [
      previous.length,
    ]),
  ).toEqual(records);
});

test('adding allocation positions preserves stored amounts and insertion order within each expense', async () => {
  const previous = appMigrations.slice(
    0,
    appMigrations.indexOf(expenseAllocationOrderMigration),
  );
  expect(previous.at(-1)).toBe(expenseTrashMigration);
  const identity = await initializeDatabase(
    database,
    previous,
    false,
    ensureLocalIdentity,
  );
  await database.run(
    "INSERT INTO categories (id, name, color, isDefault, position, spaceId) VALUES ('food', 'Food', '#123456', 1, 0, ?)",
    [identity.personalSpaceId],
  );
  await database.exec(`
    INSERT INTO expenses (id, title, amountMinor, currency, date, categoryId, categoryName, categoryColor, spaceId) VALUES
      ('dinner', 'Dinner', 10001, 'USD', '2026-10-30', 'food', 'Food', '#123456', 'trip'),
      ('taxi', 'Taxi', 1, 'USD', '2026-10-29', 'food', 'Food', '#123456', 'trip');
    UPDATE expenses SET trashOrder = 1 WHERE id = 'taxi';
    INSERT INTO expense_payments VALUES ('dinner', 'z', 5001), ('taxi', 'm', 1), ('dinner', 'a', 5000);
    INSERT INTO expense_shares VALUES ('dinner', 'z', 3334), ('taxi', 'a', 1), ('dinner', 'm', 3334), ('dinner', 'a', 3333);
  `);
  const before = await database.all('SELECT * FROM expenses ORDER BY id');
  const records = await database.all(
    'SELECT * FROM _migrations ORDER BY position',
  );

  await initializeDatabase(database, appMigrations, false, ensureLocalIdentity);

  expect(await database.all('SELECT * FROM expenses ORDER BY id')).toEqual(
    before.map((row) => ({ ...(row as object), ...noStore })),
  );
  expect(
    await database.all('SELECT * FROM _migrations ORDER BY position LIMIT ?', [
      previous.length,
    ]),
  ).toEqual(records);
  const [dinner, taxi] = await listExpenses(database);
  expect(dinner.trashOrder).toBeUndefined();
  expect(taxi.trashOrder).toBe(1);
  expect(dinner.payments).toEqual([
    { participant: 'z', amountMinor: 5001 },
    { participant: 'a', amountMinor: 5000 },
  ]);
  expect(dinner.shares).toEqual([
    { participant: 'z', amountMinor: 3334 },
    { participant: 'm', amountMinor: 3334 },
    { participant: 'a', amountMinor: 3333 },
  ]);
  expect(taxi.shares).toEqual([{ participant: 'a', amountMinor: 1 }]);
  expect(
    await database.all(
      'SELECT position FROM expense_shares WHERE expenseId = ? ORDER BY position',
      ['dinner'],
    ),
  ).toEqual([{ position: 0 }, { position: 1 }, { position: 2 }]);
});
