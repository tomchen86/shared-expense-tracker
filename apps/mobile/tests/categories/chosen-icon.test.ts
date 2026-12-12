import {
  createCategory,
  ensureDefaultCategories,
  listCategories,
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
import {
  CATEGORY_ICONS,
  categoryEmoji,
  nameEmoji,
} from '../../src/ui/category-emoji';

// A category's chosen icon as the categories capability stores it, with no screen before
// it: what a save leaves alone, what it writes for a shared ledger, and what a card draws.

const GAME = '\u{1F3AE}';
const NOTE = '\u{1F3B5}';
const RUNNER = '\u{1F3C3}';
const TAG = '\u{1F3F7}\uFE0F';
/** An emoji the app does not offer. */
const TREX = '\u{1F996}';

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

const gym = (spaceId: string, icon?: string | null) =>
  createCategory(database, {
    name: 'Gym',
    color: '#43A047',
    createdByUserId: identity.userId,
    spaceId,
    icon,
  });

/** The category `id` as the list reads it. */
async function listed(id: string) {
  const found = (await listCategories(database)).find(
    (category) => category.id === id,
  );
  if (found === undefined) throw new Error('No such category');
  return found;
}

/** Brisbane, a shared ledger of this phone. */
async function sharedBrisbane() {
  await createGroup(database, 'Brisbane', identity);
  const [{ id }] = await listGroups(database);
  await shareGroup(database, { groupId: id, device: 'phone-a' });
  return id;
}

const unsent = async () =>
  (await listUnsentSyncEvents(database)).map(({ content }) => content);

test('a category is added with the icon it is given, or with none', async () => {
  const without = await gym(identity.personalSpaceId);
  const none = await gym(identity.personalSpaceId, null);
  const withIcon = await gym(identity.personalSpaceId, GAME);

  expect(without.icon).toBeUndefined();
  expect(none.icon).toBeUndefined();
  expect(withIcon).toEqual({ ...(await listed(withIcon.id)), icon: GAME });
  // No record, so no stamp: the personal space is no shared ledger.
  expect(withIcon.iconStamp).toBeUndefined();
});

test('a save that gives no icon, or the one its form opened with, leaves the chosen icon as it is stored', async () => {
  const { id } = await gym(identity.personalSpaceId, GAME);
  const renamed = { id, name: 'Fitness', color: '#43A047' };

  expect((await updateCategory(database, renamed)).icon).toBe(GAME);

  // Another write gives the category an icon while a form that opened with GAME is open.
  await database.run('UPDATE categories SET icon = ? WHERE id = ?', [TREX, id]);
  const left = await updateCategory(database, {
    ...renamed,
    icon: { selected: GAME, opened: { icon: GAME } },
  });
  expect(left.icon).toBe(TREX);
  expect((await listed(id)).icon).toBe(TREX);

  // A selection that is not the one the form opened with is saved, none included.
  const chosen = await updateCategory(database, {
    ...renamed,
    icon: { selected: NOTE, opened: { icon: GAME } },
  });
  expect(chosen.icon).toBe(NOTE);
  const undone = await updateCategory(database, {
    ...renamed,
    icon: { selected: null, opened: chosen },
  });
  expect(undone.icon).toBeUndefined();
  expect((await listed(id)).icon).toBeUndefined();
});

test('in a shared ledger the icon goes in an event of its own, and the category carries the stamp the next choice is based on', async () => {
  const brisbane = await sharedBrisbane();

  const created = await gym(brisbane, GAME);

  const [first, second, ...rest] = await unsent();
  expect(rest).toEqual([]);
  expect(first).toMatchObject({
    type: 'category',
    id: created.id,
    units: {
      name: { value: 'Gym' },
      color: { value: '#43A047' },
      archived: { value: false },
    },
  });
  expect(first).not.toHaveProperty('units.icon');
  expect(second).toMatchObject({
    type: 'category',
    id: created.id,
    units: { icon: { value: GAME } },
  });
  expect(Object.keys((second as { units: object }).units)).toEqual(['icon']);
  expect(second).not.toHaveProperty('units.icon.base');
  expect(created.iconStamp).toEqual(second.stamp);
  expect((await listed(created.id)).iconStamp).toEqual(second.stamp);

  // The same selection writes nothing; another one is based on the stamp at opening.
  const same = await updateCategory(database, {
    id: created.id,
    name: 'Gym',
    color: '#43A047',
    icon: { selected: GAME, opened: created },
  });
  expect(same).toEqual(created);
  expect(await unsent()).toHaveLength(2);

  const changed = await updateCategory(database, {
    id: created.id,
    name: 'Gym',
    color: '#43A047',
    icon: { selected: null, opened: created },
  });
  const third = (await unsent())[2];
  expect(third).toMatchObject({
    units: { icon: { value: null, base: second.stamp } },
  });
  expect(changed.icon).toBeUndefined();
  // A null unit still has a stamp, which the next choice is based on.
  expect(changed.iconStamp).toEqual(third.stamp);
});

test('a category whose icon was never chosen has no icon unit after its group is shared, and one with an icon has it', async () => {
  await createGroup(database, 'Brisbane', identity);
  const [{ id: brisbane }] = await listGroups(database);
  const withIcon = await gym(brisbane, GAME);

  await shareGroup(database, { groupId: brisbane, device: 'phone-a' });

  const categories = await listCategories(database, brisbane);
  const stamped = categories.filter(
    (category) => category.iconStamp !== undefined,
  );
  expect(stamped.map((category) => category.id)).toEqual([withIcon.id]);
  expect(stamped[0].icon).toBe(GAME);
  expect(await unsent()).toEqual([]);
});

test('a stored record that is no JSON leaves the categories readable, with no stamp', async () => {
  const brisbane = await sharedBrisbane();
  const created = await gym(brisbane, GAME);
  await database.run(
    "UPDATE sync_records SET record = 'not JSON' WHERE type = 'category' AND id = ?",
    [created.id],
  );

  const read = await listed(created.id);

  expect(read.icon).toBe(GAME);
  expect(read.iconStamp).toBeUndefined();
});

test('a card draws a chosen icon only when the app offers it, and never for Uncategorized', () => {
  expect(CATEGORY_ICONS).toHaveLength(40);
  expect(new Set(CATEGORY_ICONS).size).toBe(40);
  expect(nameEmoji('Gym')).toBe(RUNNER);

  expect(categoryEmoji({ name: 'Gym' })).toBe(RUNNER);
  expect(categoryEmoji({ name: 'Gym', icon: GAME })).toBe(GAME);
  expect(categoryEmoji({ name: 'Gym', icon: TREX })).toBe(RUNNER);
  // Compared character for character: the tag without its U+FE0F is not offered.
  expect(categoryEmoji({ name: 'Gym', icon: '\u{1F3F7}' })).toBe(RUNNER);
  expect(categoryEmoji({ name: 'Gym', icon: TAG })).toBe(TAG);
  expect(
    categoryEmoji({ name: 'Uncategorized', icon: GAME, isUncategorized: true }),
  ).toBe(TAG);
  expect(
    categoryEmoji({ name: 'Gym', icon: GAME, isUncategorized: false }),
  ).toBe(GAME);
});
