import {
  createCategory,
  deleteCategory,
  ensureDefaultCategories,
  listCategories,
  moveAndArchiveCategory,
  setCategoryArchived,
  updateCategory,
} from '../../src/categories/repository';
import {
  addGroupMember,
  createGroup,
  listGroups,
  removeGroupMember,
  renameGroup,
  renameGroupMember,
} from '../../src/groups';
import { saveExpense } from '../../src/ledger/expenses';
import {
  ensureLocalIdentity,
  type LocalIdentity,
} from '../../src/shell/identity';
import { appMigrations } from '../../src/shell/migrations';
import { initializeDatabase, type Database } from '../../src/storage';
import { openNodeDatabase } from '../../src/storage/node';
import { makeReadOnlyCopy, shareGroup } from '../../src/sync';
import { ReadOnlyCopyError } from '../../src/sync/records';
import type { ReadOnlyCopyReason } from '../../src/sync/read-only-copy';

// Each write of a group's name, its members and its categories, called on a group that is a
// read-only copy, with no screen before it: it stores nothing and writes no event. Trip is
// a shared ledger of Taylor, Casey, Blake and the former member Dana on the phone `phone`,
// with Lunch under Food & Dining and an archived category, and then a read-only copy.

let database: Database;
let identity: LocalIdentity;
let trip: string;
let members: Record<'Casey' | 'Blake' | 'Dana', string>;
let categories: Record<'food' | 'shopping' | 'other' | 'archived', string>;

beforeEach(async () => {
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
  const [{ id }] = await listGroups(database);
  trip = id;
  for (const name of ['Casey', 'Blake', 'Dana'])
    await addGroupMember(database, trip, name);
  const [group] = await listGroups(database);
  const member = (name: string) =>
    group.members.find((candidate) => candidate.name === name)!.id;
  members = {
    Casey: member('Casey'),
    Blake: member('Blake'),
    Dana: member('Dana'),
  };
  await removeGroupMember(database, trip, members.Dana);
  const category = async (name: string) =>
    (await listCategories(database, trip)).find(
      (candidate) => candidate.name === name,
    )!.id;
  categories = {
    food: await category('Food & Dining'),
    shopping: await category('Shopping'),
    other: await category('Other'),
    archived: await category('Transportation'),
  };
  await setCategoryArchived(database, categories.archived, true);
  await saveExpense(
    database,
    identity,
    {
      title: 'Lunch',
      amountMinor: 3000,
      currency: 'USD',
      date: '2026-10-30',
      categoryId: categories.food,
    },
    undefined,
    {
      groupId: trip,
      payerId: members.Casey,
      participants: [members.Casey, members.Blake],
    },
  );
  await shareGroup(database, { groupId: trip, device: 'phone' });
});

afterEach(async () => database.close());

/** Everything a refused write would have changed. */
const stored = async () => ({
  groups: await database.all('SELECT * FROM groups'),
  members: await database.all('SELECT * FROM group_members ORDER BY id'),
  categories: await database.all('SELECT * FROM categories ORDER BY id'),
  expenses: await database.all(
    'SELECT id, categoryId, categoryName, categoryColor FROM expenses',
  ),
  records: await database.all('SELECT * FROM sync_records ORDER BY type, id'),
  unsent: await database.all('SELECT * FROM sync_outbox'),
});

const WRITES: [string, () => Promise<unknown>][] = [
  ['renaming the group', () => renameGroup(database, trip, 'Journey')],
  [
    'renaming a member',
    () => renameGroupMember(database, trip, members.Casey, 'Kasey'),
  ],
  ['adding a member', () => addGroupMember(database, trip, 'Erin')],
  [
    'adding a former member back',
    () => addGroupMember(database, trip, 'Dana', members.Dana),
  ],
  ['removing a member', () => removeGroupMember(database, trip, members.Blake)],
  [
    'adding a category',
    () =>
      createCategory(database, {
        name: 'Flights',
        color: '#123456',
        createdByUserId: identity.userId,
        spaceId: trip,
      }),
  ],
  [
    'changing a category',
    () =>
      updateCategory(database, {
        id: categories.other,
        name: 'Misc',
        color: '#123456',
      }),
  ],
  [
    'archiving a category',
    () => setCategoryArchived(database, categories.food, true),
  ],
  [
    'restoring a category',
    () => setCategoryArchived(database, categories.archived, false),
  ],
  ['deleting a category', () => deleteCategory(database, categories.other)],
  [
    "moving a category's expenses",
    () =>
      moveAndArchiveCategory(
        database,
        categories.food,
        categories.shopping,
        trip,
      ),
  ],
];

describe.each<ReadOnlyCopyReason>(['not-a-member', 'left', 'lapsed'])(
  'on a read-only copy whose reason is %s',
  (reason) => {
    test.each(WRITES)('%s is refused and stores nothing', async (_, write) => {
      await makeReadOnlyCopy(database, trip, reason);
      const before = await stored();

      await expect(write()).rejects.toBeInstanceOf(ReadOnlyCopyError);

      expect(await stored()).toEqual(before);
    });
  },
);

test.each(WRITES)(
  '%s is stored, with its event, while the group is a shared ledger',
  async (_, write) => {
    const before = await stored();

    await write();

    const after = await stored();
    expect(after.unsent.length).toBeGreaterThan(before.unsent.length);
    expect(after).not.toEqual({ ...before, unsent: after.unsent });
  },
);
