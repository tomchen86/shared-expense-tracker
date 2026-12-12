import {
  NOW,
  addCategory,
  refusals,
  renameCategory,
  stampOf,
  sync,
  twoPhones,
  unsent,
  uploadAs,
  type Phone,
} from './sync-loop-app';
import {
  endSnapshotWorld,
  newcomer,
  sentSnapshot,
  startSnapshotWorld,
  takeSnapshot,
} from './sync-snapshot-app';

// Runs in Node against the real API (sync-loop-app): Taylor's and Casey's phones are member
// devices of Brisbane and sync with the app's own sync. A choice of icon reaches the API as
// the event a phone writes for it (SYNC-472.2), uploaded here as that phone's own; the
// rename is made on the other phone as its screens make it. What a phone holds is read from
// its own data: a category's name, and its chosen icon, the column `icon` of its row.

jest.mock(
  'expo-secure-store',
  () =>
    jest
      .requireActual<typeof import('./sync-loop-app')>('./sync-loop-app')
      .secureStoreOfStartingPhone(),
  { virtual: true },
);

jest.mock(
  'expo-crypto',
  () =>
    jest.requireActual<typeof import('./sync-loop-app')>('./sync-loop-app')
      .randomSource,
  { virtual: true },
);

jest.mock('../../src/storage/expo', () => ({}));
jest.mock('../../src/storage/expo-files', () => ({}));

beforeEach(startSnapshotWorld);
afterEach(endSnapshotWorld);

const GIFT = '\u{1F381}';
const GAME = '\u{1F3AE}';
const IMPORTED = { outcome: 'imported' };

/** Syncs the phones in turn, twice each: enough for both to hold every event of the two. */
async function syncBoth(first: Phone, second: Phone) {
  await sync(first);
  await sync(second);
  await sync(first);
  await sync(second);
}

/** The ID of Brisbane's category named `name` on `phone`. */
async function categoryId(phone: Phone, name: string) {
  const found = (
    await phone.categories.listCategories(phone.database, phone.brisbane)
  ).find((category) => category.name === name);
  if (found === undefined) throw new Error(`No category named ${name}`);
  return found.id;
}

/** An event that sets the icon of a category and nothing else, as `phone` writes it at `ms`. */
const iconChosen = async (
  phone: Phone,
  id: string,
  icon: string | null,
  ms: number,
) => ({
  version: 1,
  stamp: await stampOf(phone, ms),
  type: 'category',
  id,
  units: { icon: { value: icon } },
});

/** What `phone` holds of Brisbane's categories with these IDs: each one's name and chosen icon. */
async function held(phone: Phone, ...ids: string[]) {
  const columns = (
    await phone.database.all<{ name: string }>(
      "SELECT name FROM pragma_table_info('categories')",
    )
  ).map((column) => column.name);
  expect(columns).toContain('icon');
  const rows = await phone.database.all<{
    id: string;
    name: string;
    icon: string | null;
  }>('SELECT id, name, icon FROM categories WHERE spaceId = ?', [
    phone.brisbane,
  ]);
  return ids.map((id) => {
    const row = rows.find((candidate) => candidate.id === id);
    return row === undefined ? undefined : { name: row.name, icon: row.icon };
  });
}

test('[SYNC-475.1] an icon chosen on one phone is the category’s icon on both once both have synced, and a rename made offline on the other keeps it', async () => {
  const { a, b, key } = await twoPhones();
  await syncBoth(a, b);
  const shopping = await categoryId(a, 'Shopping');
  const health = await categoryId(a, 'Health');

  await uploadAs(a, key, [await iconChosen(a, shopping, GIFT, NOW)]);
  // A new category's first event holds no icon; the icon follows in an event of its own.
  await addCategory(a, 'Gym');
  const gym = await categoryId(a, 'Gym');
  await uploadAs(a, key, [await iconChosen(a, gym, GAME, NOW + 1000)]);
  await renameCategory(b, 'Shopping', 'Groceries');
  await syncBoth(a, b);

  const both = [
    { name: 'Groceries', icon: GIFT },
    { name: 'Gym', icon: GAME },
    { name: 'Health', icon: null },
  ];
  expect(await held(a, shopping, gym, health)).toEqual(both);
  expect(await held(b, shopping, gym, health)).toEqual(both);
  expect(await refusals(a)).toEqual([]);
  expect(await refusals(b)).toEqual([]);
  expect(await unsent(b)).toEqual([]);
});

test('[SYNC-475.1] a later choice, and going back to none, reach both phones', async () => {
  const { a, b, key } = await twoPhones();
  await syncBoth(a, b);
  const shopping = await categoryId(a, 'Shopping');
  await uploadAs(a, key, [await iconChosen(a, shopping, GIFT, NOW)]);
  await syncBoth(a, b);
  expect(await held(b, shopping)).toEqual([{ name: 'Shopping', icon: GIFT }]);

  await uploadAs(b, key, [await iconChosen(b, shopping, GAME, NOW + 1000)]);
  await syncBoth(a, b);
  const changed = [await held(a, shopping), await held(b, shopping)];
  await uploadAs(a, key, [await iconChosen(a, shopping, null, NOW + 2000)]);
  await syncBoth(a, b);

  expect(changed).toEqual([
    [{ name: 'Shopping', icon: GAME }],
    [{ name: 'Shopping', icon: GAME }],
  ]);
  expect(await held(a, shopping)).toEqual([{ name: 'Shopping', icon: null }]);
  expect(await held(b, shopping)).toEqual([{ name: 'Shopping', icon: null }]);
});

test('[SYNC-475.1] [SYNC-474.2] a phone that joins later takes the chosen icons in with the snapshot', async () => {
  const setup = await twoPhones();
  const { a, b, key } = setup;
  await syncBoth(a, b);
  const shopping = await categoryId(a, 'Shopping');
  const health = await categoryId(a, 'Health');
  await uploadAs(b, key, [await iconChosen(b, shopping, GIFT, NOW)]);
  await syncBoth(a, b);
  const c = await newcomer(setup);

  await sentSnapshot(a, c);
  expect(await takeSnapshot(c)).toEqual(IMPORTED);

  expect(await held(c, shopping, health)).toEqual([
    { name: 'Shopping', icon: GIFT },
    { name: 'Health', icon: null },
  ]);
});

test('[SYNC-474.2] a phone that already holds the categories takes a later icon, and a later none, from a snapshot', async () => {
  const { a, b, key } = await twoPhones();
  await syncBoth(a, b);
  const shopping = await categoryId(a, 'Shopping');
  const health = await categoryId(a, 'Health');
  await uploadAs(a, key, [
    await iconChosen(a, shopping, GIFT, NOW),
    await iconChosen(a, health, GIFT, NOW + 1000),
  ]);
  await syncBoth(a, b);
  expect(await held(b, shopping, health)).toEqual([
    { name: 'Shopping', icon: GIFT },
    { name: 'Health', icon: GIFT },
  ]);
  // Taylor's phone changes both, and Casey's phone does not sync again.
  await uploadAs(a, key, [
    await iconChosen(a, shopping, GAME, NOW + 2000),
    await iconChosen(a, health, null, NOW + 3000),
  ]);
  await sync(a);
  await sync(a);
  await sentSnapshot(a, b);

  expect(await takeSnapshot(b)).toEqual(IMPORTED);

  expect(await held(b, shopping, health)).toEqual([
    { name: 'Shopping', icon: GAME },
    { name: 'Health', icon: null },
  ]);
});
