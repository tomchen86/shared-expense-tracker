import {
  createCategory,
  ensureDefaultCategories,
  listCategories,
  readOpened,
  updateCategory,
} from '../../src/categories/repository';
import { createGroup, listGroups } from '../../src/groups';
import {
  ensureLocalIdentity,
  type LocalIdentity,
} from '../../src/shell/identity';
import { appMigrations } from '../../src/shell/migrations';
import { initializeDatabase, type Database } from '../../src/storage';
import { openNodeDatabase } from '../../src/storage/node';
import { listUnsentSyncEvents, shareGroup } from '../../src/sync';

// What an Edit Category that opens reads of the name and the color, and what a save writes
// against it, as the categories capability does both with no screen before it.

let database: Database;
let identity: LocalIdentity;

beforeEach(async () => {
  database = openNodeDatabase(':memory:');
  identity = await initializeDatabase(
    database,
    appMigrations,
    false,
    async (tx) => {
      const local = await ensureLocalIdentity(tx);
      await ensureDefaultCategories(tx, local.personalSpaceId);
      return local;
    },
  );
});

afterEach(async () => {
  await database.close();
});

/** Gym, a category of Brisbane, which is a shared ledger when `shared`. */
async function gymInBrisbane(shared: boolean) {
  await createGroup(database, 'Brisbane', identity);
  const [{ id: spaceId }] = await listGroups(database);
  if (shared)
    await shareGroup(database, { groupId: spaceId, device: 'phone-a' });
  return createCategory(database, {
    name: 'Gym',
    color: '#43A047',
    createdByUserId: identity.userId,
    spaceId,
  });
}

const unsent = async () =>
  (await listUnsentSyncEvents(database)).map(
    ({ content }) => content as { stamp: object; units: object },
  );

const stored = async (id: string) =>
  (await listCategories(database)).find((category) => category.id === id);

test('a form that opens reads the name and the color as they are stored, whatever the list holds, with their stamps in a shared ledger', async () => {
  const gym = await gymInBrisbane(true);
  const [added] = await unsent();
  const stale = { id: gym.id, name: 'Old name', color: '#000000' };

  expect(await readOpened(database, stale)).toEqual({
    name: 'Gym',
    color: '#43A047',
    nameStamp: added.stamp,
    colorStamp: added.stamp,
  });

  // A category that is not stored opens with what the list holds, and no stamp.
  await database.run('DELETE FROM categories WHERE id = ?', [gym.id]);
  expect(await readOpened(database, stale)).toEqual({
    name: 'Old name',
    color: '#000000',
  });
});

test('a save in a shared ledger writes only what differs from what the form opened with, and leaves the rest as stored', async () => {
  const gym = await gymInBrisbane(true);
  const opened = await readOpened(database, gym);
  // As another phone's event does while the form is open.
  await database.run('UPDATE categories SET name = ? WHERE id = ?', [
    'Fitness',
    gym.id,
  ]);

  const saved = await updateCategory(database, {
    id: gym.id,
    name: ' Gym ',
    color: '#c62828',
    opened,
  });

  expect([saved.name, saved.color]).toEqual(['Fitness', '#c62828']);
  expect((await unsent()).slice(1)).toMatchObject([
    { units: { color: { value: '#c62828', base: opened.colorStamp } } },
  ]);

  // Neither differs: nothing is written, though the row holds another name by now.
  const again = await updateCategory(database, {
    id: gym.id,
    name: 'Gym',
    color: '#43a047',
    opened,
  });
  expect(again).toEqual(saved);
  expect(await unsent()).toHaveLength(2);
});

test('a save outside a shared ledger stores the name and the color it is given', async () => {
  const gym = await gymInBrisbane(false);
  const opened = await readOpened(database, gym);
  await database.run('UPDATE categories SET name = ? WHERE id = ?', [
    'Fitness',
    gym.id,
  ]);

  await updateCategory(database, {
    id: gym.id,
    name: 'Gym',
    color: '#C62828',
    opened,
  });

  expect(await stored(gym.id)).toMatchObject({
    name: 'Gym',
    color: '#C62828',
  });
  expect(await unsent()).toEqual([]);
});

test('a save that changes nothing still rejects for a category that is no longer stored', async () => {
  const gym = await gymInBrisbane(true);
  const opened = await readOpened(database, gym);
  await database.run('DELETE FROM categories WHERE id = ?', [gym.id]);

  await expect(
    updateCategory(database, {
      id: gym.id,
      name: 'Gym',
      color: '#43A047',
      // The space the screen shows it in, which is still a shared ledger.
      spaceId: gym.spaceId,
      opened,
    }),
  ).rejects.toThrow('Category cannot be updated');
  expect(await unsent()).toHaveLength(1);
});
