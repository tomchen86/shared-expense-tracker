import type { SyncChange } from '@shared-expense/domain';
import {
  createCategory,
  deleteCategory,
  ensureDefaultCategories,
  listCategories,
  setCategoryArchived,
  updateCategory,
} from '../../src/categories/repository';
import {
  addGroupMember,
  createGroup,
  listGroups,
  setGroupArchived,
} from '../../src/groups';
import {
  categoryForStore,
  listExpenses,
  saveExpense,
  type Expense,
} from '../../src/ledger/expenses';
import { moveExpenseToTrash } from '../../src/ledger/trash';
import {
  ensureLocalIdentity,
  type LocalIdentity,
} from '../../src/shell/identity';
import { appMigrations } from '../../src/shell/migrations';
import { initializeDatabase, type Database } from '../../src/storage';
import { openNodeDatabase } from '../../src/storage/node';
import { applySyncEvents, makeReadOnlyCopy, shareGroup } from '../../src/sync';

// The category that the phone's expenses and the merchant list give a store's name, asked of
// the ledger with no screen. Each test starts on a phone with the personal space and the
// groups Brisbane and Tokyo, each with the nine default categories, and with no expense. Each
// time the app reads the clock, a minute has passed, so no two writes have the same moment,
// except in the test that stops the clock.

type Space = 'personal' | 'Brisbane' | 'Tokyo';

let database: Database;
let identity: LocalIdentity;
let spaces: Record<Space, string>;
let clockStep: number;

beforeEach(async () => {
  let now = Date.parse('2026-10-30T04:00:00Z');
  clockStep = 60_000;
  jest.spyOn(Date, 'now').mockImplementation(() => (now += clockStep));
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
  await createGroup(database, 'Brisbane', identity);
  await createGroup(database, 'Tokyo', identity);
  const [brisbane, tokyo] = await listGroups(database);
  spaces = {
    personal: identity.personalSpaceId,
    Brisbane: brisbane.id,
    Tokyo: tokyo.id,
  };
});

afterEach(async () => {
  jest.restoreAllMocks();
  await database.close();
});

/** The category of the space that is named `name` now. */
async function categoryNamed(space: Space, name: string) {
  const found = (await listCategories(database, spaces[space])).find(
    (category) => category.name === name,
  );
  if (!found) throw new Error(`${space} has no category ${name}`);
  return found;
}

/**
 * Adds an expense in the space, in its category named `category`. A group's is paid by its
 * member `member` for that member alone: you, unless another one is named.
 */
async function add(
  space: Space,
  title: string,
  category: string,
  {
    store,
    date = '2026-10-30',
    member,
  }: { store?: string; date?: string; member?: string } = {},
) {
  const group = (await listGroups(database)).find(
    ({ id }) => id === spaces[space],
  );
  const payer =
    group?.members.find(({ name }) => name === member) ?? group?.members[0];
  await saveExpense(
    database,
    identity,
    {
      title,
      amountMinor: 1000,
      currency: 'USD',
      date,
      categoryId: (await categoryNamed(space, category)).id,
      ...(store && {
        store: { name: store, address: null, latitude: null, longitude: null },
      }),
    },
    undefined,
    group &&
      payer && {
        groupId: group.id,
        payerId: payer.id,
        participants: [payer.id],
      },
  );
}

/** The expense titled `title`, letter for letter. */
async function expenseTitled(title: string): Promise<Expense> {
  const found = (await listExpenses(database)).find(
    (expense) => expense.title === title,
  );
  if (!found) throw new Error(`No expense ${title}`);
  return found;
}

/** Saves a personal expense again with `changes`, as Edit Expense does. */
async function edit(
  title: string,
  changes: { note?: string; categoryId?: string },
) {
  const expense = await expenseTitled(title);
  await saveExpense(
    database,
    identity,
    { ...expense, categoryId: expense.category.id, ...changes },
    expense,
  );
}

async function rename(space: Space, category: string, name: string) {
  const { id, color } = await categoryNamed(space, category);
  await updateCategory(database, { id, name, color });
}

const archive = async (space: Space, category: string) =>
  setCategoryArchived(
    database,
    (await categoryNamed(space, category)).id,
    true,
  );

const remove = async (space: Space, category: string) =>
  deleteCategory(database, (await categoryNamed(space, category)).id);

const create = (space: Space, name: string) =>
  createCategory(database, {
    name,
    color: '#43A047',
    createdByUserId: identity.userId,
    spaceId: spaces[space],
  });

const shareBrisbane = () =>
  shareGroup(database, { groupId: spaces.Brisbane, device: 'phone-a' });

/** Applies an event that another phone wrote in Brisbane, a shared ledger. */
async function receive(change: Pick<SyncChange, 'type' | 'id' | 'units'>) {
  const ms = Date.now();
  await applySyncEvents(database, spaces.Brisbane, [
    {
      id: '00000000-0000-4000-8000-000000000001',
      device: 'phone-b',
      receivedAtMs: ms,
      content: {
        version: 1,
        stamp: { ms, counter: 0, device: 'phone-b' },
        ...change,
      },
    },
  ]);
}

/** Makes Brisbane a shared ledger with "SHOPPING", which another phone added, after its own Shopping. */
async function shareWithSecondShopping() {
  await shareBrisbane();
  await receive({
    type: 'category',
    id: '00000000-0000-4000-8000-000000000002',
    units: {
      name: { value: 'SHOPPING' },
      color: { value: '#43A047' },
      archived: { value: false },
    },
  });
}

/**
 * What the app answers for the store's name in the space: the category whose ID it gives, as
 * `<its space>: <its name now>`, or undefined for none.
 */
async function answer(storeName: string, space: Space = 'personal') {
  const id = await categoryForStore(database, storeName, spaces[space]);
  const category = (await listCategories(database)).find(
    (listed) => listed.id === id,
  );
  if (!category) return id;
  const [owner] = Object.entries(spaces).find(
    ([, spaceId]) => spaceId === category.spaceId,
  )!;
  return `${owner}: ${category.name}`;
}

/** What the app answers for each store's name in the space, as [name, answer]. */
async function answers(storeNames: string[], space: Space = 'personal') {
  const given: [string, string | undefined][] = [];
  for (const storeName of storeNames)
    given.push([storeName, await answer(storeName, space)]);
  return given;
}

// The last expense at a store

test('[LEDGER-520.1] answers with the category of the last expense at the store, whatever its date, how many before it have another, and how many came later at other stores', async () => {
  await add('personal', 'Acme Cafe', 'Food & Dining', { date: '2026-10-30' });
  await add('personal', 'Acme Cafe', 'Food & Dining', { date: '2026-10-30' });
  await add('personal', 'Acme Cafe', 'Shopping', { date: '2026-10-01' });
  for (let other = 1; other <= 60; other += 1)
    await add('personal', `Store ${other}`, 'Travel');

  expect(await answer('ACME CAFE')).toBe('personal: Shopping');
});

test('[LEDGER-520.1] counts an expense given another category later as the last one, also when the store was looked up before', async () => {
  await add('personal', 'Acme Cafe', 'Food & Dining');
  await add('personal', 'ACME CAFE', 'Shopping');

  const before = await answer('ACME CAFE');
  await edit('Acme Cafe', {
    categoryId: (await categoryNamed('personal', 'Entertainment')).id,
  });

  expect([before, await answer('ACME CAFE')]).toEqual([
    'personal: Shopping',
    'personal: Entertainment',
  ]);
});

test("[LEDGER-520.1] takes the space's own expenses before later ones of other spaces", async () => {
  await add('Brisbane', 'Acme Cafe', 'Entertainment');
  await add('personal', 'Acme Cafe', 'Shopping');
  await add('Tokyo', 'Acme Cafe', 'Travel');

  expect([
    await answer('ACME CAFE', 'Brisbane'),
    await answer('ACME CAFE', 'personal'),
    await answer('ACME CAFE', 'Tokyo'),
  ]).toEqual([
    'Brisbane: Entertainment',
    'personal: Shopping',
    'Tokyo: Travel',
  ]);
});

test.each<[Space, Space, Space]>([
  ['personal', 'Brisbane', 'Tokyo'],
  ['Tokyo', 'personal', 'Brisbane'],
])(
  '[LEDGER-520.1] takes the last expense of all the other spaces together for the space %s, whether %s or %s has it',
  async (space, one, other) => {
    await add(one, 'Acme Cafe', 'Shopping');
    await add(other, 'Acme Cafe', 'Travel');
    await add(other, "Joe's Diner", 'Shopping');
    await add(one, "Joe's Diner", 'Travel');

    expect(await answers(['ACME CAFE', "JOE'S DINER"], space)).toEqual([
      ['ACME CAFE', `${space}: Travel`],
      ["JOE'S DINER", `${space}: Travel`],
    ]);
  },
);

test('[LEDGER-520.1] answers with the same category after it is renamed and another takes its old name', async () => {
  await add('personal', 'Acme Cafe', 'Shopping');
  await rename('personal', 'Shopping', 'Groceries');
  await rename('personal', 'Travel', 'Shopping');

  expect(await answer('ACME CAFE')).toBe('personal: Groceries');
});

test("[LEDGER-520.1] leaves out an expense in the trash, the space's own and another space's", async () => {
  await add('personal', 'Acme Cafe', 'Food & Dining');
  await add('personal', 'ACME CAFE', 'Shopping');
  await add('Brisbane', "Joe's Diner", 'Travel');
  for (const [space, title] of [
    ['personal', 'ACME CAFE'],
    ['Brisbane', "Joe's Diner"],
  ] as const)
    await moveExpenseToTrash(
      database,
      spaces[space],
      (await expenseTitled(title)).id,
    );

  expect([
    await answers(['ACME CAFE', "JOE'S DINER"], 'personal'),
    await answers(['ACME CAFE', "JOE'S DINER"], 'Brisbane'),
  ]).toEqual([
    [
      ['ACME CAFE', 'personal: Food & Dining'],
      ["JOE'S DINER", undefined],
    ],
    [
      ['ACME CAFE', 'Brisbane: Food & Dining'],
      ["JOE'S DINER", undefined],
    ],
  ]);
});

test.each<[string, () => Promise<unknown>]>([
  [
    'an archived group',
    () => setGroupArchived(database, spaces.Brisbane, true),
  ],
  [
    'a read-only copy',
    async () => {
      await shareBrisbane();
      await makeReadOnlyCopy(database, spaces.Brisbane, 'left');
    },
  ],
])('[LEDGER-520.1] counts the expenses of %s', async (_group, change) => {
  await add('Tokyo', 'Acme Cafe', 'Shopping');
  await add('Brisbane', 'Acme Cafe', 'Travel');
  await change();

  expect(await answer('ACME CAFE')).toBe('personal: Travel');
});

test("[LEDGER-520.1] counts the category another member's phone gave an expense", async () => {
  await add('Brisbane', 'Acme Cafe', 'Food & Dining');
  await shareBrisbane();
  const { id, name, color } = await categoryNamed('Brisbane', 'Shopping');
  await receive({
    type: 'expense',
    id: (await expenseTitled('Acme Cafe')).id,
    units: { category: { value: { id, name, color } } },
  });

  expect(await answer('ACME CAFE', 'Brisbane')).toBe('Brisbane: Shopping');
});

test("[LEDGER-520.1] counts a group's expense that you neither pay nor share", async () => {
  await addGroupMember(database, spaces.Brisbane, 'Casey');
  await add('Brisbane', 'Acme Cafe', 'Shopping');
  await add('Brisbane', 'Acme Cafe', 'Travel', { member: 'Casey' });

  expect(await answer('ACME CAFE', 'Brisbane')).toBe('Brisbane: Travel');
});

test("[LEDGER-520.1] answers with the expense's own category when an earlier one has the same name", async () => {
  await shareWithSecondShopping();
  await add('Brisbane', 'Acme Cafe', 'SHOPPING');

  expect(await answer('ACME CAFE', 'Brisbane')).toBe('Brisbane: SHOPPING');
});

test('[LEDGER-520.1] takes the one added later of two expenses with the same last modified time', async () => {
  clockStep = 0;
  await add('personal', 'Acme Cafe', 'Food & Dining', { date: '2026-10-30' });
  await add('personal', 'ACME CAFE', 'Shopping', { date: '2026-10-01' });

  expect(await answer('ACME CAFE')).toBe('personal: Shopping');
});

test('[LEDGER-520.1] counts expenses with no last modified time, after those that have one, and takes the one added later of two', async () => {
  await add('personal', 'Acme Cafe', 'Food & Dining');
  await add('personal', 'ACME CAFE', 'Shopping');
  await add('personal', "Joe's Diner", 'Shopping', { date: '2026-10-30' });
  await add('personal', "JOE'S DINER", 'Travel', { date: '2026-10-01' });
  // As the upgrade that added the time leaves the expenses stored before it (LEDGER-120.1).
  await database.run('DELETE FROM expense_changes');
  await edit('Acme Cafe', { note: 'Window seat' });

  expect(await answers(['ACME CAFE', "JOE'S DINER"])).toEqual([
    ['ACME CAFE', 'personal: Food & Dining'],
    ["JOE'S DINER", 'personal: Travel'],
  ]);
});

// Which expenses are at a store

test('[LEDGER-521.1] takes a name that differs only in case, width, spaces or the form of its apostrophe as the same, and one with an accent as another', async () => {
  await add('personal', 'Acme Cafe', 'Shopping');
  await add('personal', "Joe's Diner", 'Travel');
  await add('personal', '阿明麵店', 'Health');
  await add('personal', 'Acme Café', 'Entertainment');

  const expected = [
    ['ACME CAFE', 'personal: Shopping'],
    ['ＡＣＭＥ　ＣＡＦＥ', 'personal: Shopping'],
    ['AcmeCafe', 'personal: Shopping'],
    [' Acme Cafe ', 'personal: Shopping'],
    ['JOE’S DINER', 'personal: Travel'],
    ['阿明 麵店', 'personal: Health'],
    ['ACME CAFÉ', 'personal: Entertainment'],
  ];
  expect(await answers(expected.map(([name]) => name))).toEqual(expected);
});

test("[LEDGER-521.1] takes an expense's title or store name that differs only in width, spaces or the form of its apostrophe as the same", async () => {
  await add('personal', 'ＡＣＭＥ　ＣＡＦＥ', 'Shopping');
  await add('personal', 'Lunch', 'Travel', { store: 'Joe’s  Diner' });
  await add('personal', 'ＵＢＥＲ　ＥＡＴＳ', 'Health');
  await add('personal', 'Dinner', 'Entertainment', {
    store: 'Ｎｉｇｈｔ　Ｍａｒｋｅｔ　Ｓｔａｌｌ',
  });
  await add('personal', 'Coffee', 'Travel', {
    store: 'Ｓｔａｒｂｕｃｋｓ　信義門市',
  });

  expect(
    await answers([
      'Acme Cafe',
      "JOE'S DINER",
      'UBER EATS SYDNEY',
      'NIGHT MARKET STALL',
      '星巴克 忠孝門市',
    ]),
  ).toEqual([
    ['Acme Cafe', 'personal: Shopping'],
    ["JOE'S DINER", 'personal: Travel'],
    ['UBER EATS SYDNEY', 'personal: Health'],
    ['NIGHT MARKET STALL', 'personal: Entertainment'],
    ['星巴克 忠孝門市', 'personal: Travel'],
  ]);
});

test("[LEDGER-521.1] takes a name that is only part of the other, or lacks its apostrophe, as another store, also when the part is a merchant's name", async () => {
  await add('personal', 'Acme Cafe', 'Shopping');
  await add('personal', '阿明麵店', 'Travel');
  await add('personal', 'Lunch', 'Health', { store: "Joe's Diner" });
  await add('personal', 'Dinner', 'Health', { store: 'Uber Eats' });
  await add('personal', 'Snack', 'Health', { store: 'Steamed Buns House' });

  expect(
    await answers([
      'Acme',
      'Acme Cafe 2',
      'The Acme Cafe',
      '阿明麵',
      '阿明麵店 二店',
      "Joe's",
      "Joe's Diner 2",
      'Joes Diner',
      'UBER TRIP',
      'STEAM PURCHASE',
    ]),
  ).toEqual([
    ['Acme', undefined],
    ['Acme Cafe 2', undefined],
    ['The Acme Cafe', undefined],
    ['阿明麵', undefined],
    ['阿明麵店 二店', undefined],
    ["Joe's", undefined],
    ["Joe's Diner 2", undefined],
    ['Joes Diner', undefined],
    // The merchant list's own (LEDGER-524.1).
    ['UBER TRIP', 'personal: Transportation'],
    ['STEAM PURCHASE', 'personal: Entertainment'],
  ]);
});

test('[LEDGER-521.1] finds an expense by its store name, and by its title when it has another store', async () => {
  await add('personal', 'Lunch', 'Shopping', { store: 'Acme Cafe' });
  await add('personal', "Joe's Diner", 'Travel', {
    store: 'Night market stall',
  });
  await add('personal', 'Dinner', 'Health', { store: 'McDonald’s Queen St' });
  await add('personal', 'Starbucks', 'Entertainment', { store: 'Zara Taipei' });

  expect(
    await answers([
      'ACME CAFE',
      "JOE'S DINER",
      'NIGHT MARKET STALL',
      'MCDONALDS 0123',
      'STARBUCKS 45678',
      'ZARA 0456',
    ]),
  ).toEqual([
    ['ACME CAFE', 'personal: Shopping'],
    ["JOE'S DINER", 'personal: Travel'],
    ['NIGHT MARKET STALL', 'personal: Travel'],
    ['MCDONALDS 0123', 'personal: Health'],
    ['STARBUCKS 45678', 'personal: Entertainment'],
    ['ZARA 0456', 'personal: Entertainment'],
  ]);
});

test("[LEDGER-521.1] takes a listed merchant's names as one store: an alias, its name on the list, the same longer name, and a store name that names it", async () => {
  await add('personal', '麥當勞', 'Shopping');
  // The name on the list, which is no alias, with the apostrophe the iOS keyboard types.
  await add('personal', 'Dunkin’', 'Travel');
  await add('personal', 'Uniqlo 台北店', 'Health');
  await add('personal', 'Coffee', 'Entertainment', {
    store: '星巴克 信義門市',
  });
  await add('personal', 'Burger King', 'Travel');
  await add('personal', '7Eleven', 'Health');
  await add('personal', 'Disney+', 'Shopping');
  // Of the two merchants in it, it names the one with the longer name (CATEGORIES-62.4).
  await add('personal', 'Lunch', 'Entertainment', { store: 'KFC Pizza Hut' });

  expect(
    await answers([
      'MCDONALD’S 0123',
      'DUNKIN DONUTS',
      'UNIQLO 台北店',
      'ＳＴＡＲＢＵＣＫＳ 45678',
      'BURGER KING 1234',
      '7-ELEVEN 2241',
      'DISNEY PLUS',
      'PIZZA HUT 0456',
    ]),
  ).toEqual([
    ['MCDONALD’S 0123', 'personal: Shopping'],
    ['DUNKIN DONUTS', 'personal: Travel'],
    ['UNIQLO 台北店', 'personal: Health'],
    ['ＳＴＡＲＢＵＣＫＳ 45678', 'personal: Entertainment'],
    ['BURGER KING 1234', 'personal: Travel'],
    ['7-ELEVEN 2241', 'personal: Health'],
    ['DISNEY PLUS', 'personal: Shopping'],
    ['PIZZA HUT 0456', 'personal: Entertainment'],
  ]);
});

test("[LEDGER-521.1] takes neither a longer title with the merchant's name nor another merchant as the store, one of the same default category included", async () => {
  await add('personal', 'Dinner with Zara', 'Entertainment');
  await add('personal', 'Zara jeans', 'Entertainment');
  await add('personal', 'Uber', 'Travel');
  await add('personal', 'Ride', 'Travel', { store: 'Uber' });
  await add('personal', 'KFC', 'Health');
  await add('personal', 'Lunch', 'Health', { store: 'KFC' });

  // The merchant list's own (LEDGER-524.1).
  expect(await answers(['ZARA TAIPEI', 'UBER EATS', 'MCDONALDS 0123'])).toEqual(
    [
      ['ZARA TAIPEI', 'personal: Shopping'],
      ['UBER EATS', 'personal: Food & Dining'],
      ['MCDONALDS 0123', 'personal: Food & Dining'],
    ],
  );
});

test('[LEDGER-521.1] takes the last expense at the store, whichever of its names or titles says so', async () => {
  // Each pair is at one store, in two ways: the first expense is the earlier one.
  await add('personal', 'MCDONALDS 0123', 'Health');
  await add('personal', '麥當勞', 'Travel');
  await add('personal', 'Zara', 'Health');
  await add('personal', 'ZARA TAIPEI', 'Travel');
  await add('personal', 'Starbucks', 'Health');
  await add('personal', 'Coffee', 'Travel', { store: '星巴克 信義門市' });
  await add('personal', 'Snack', 'Health', { store: 'DUNKIN DONUTS' });
  await add('personal', 'Dunkin', 'Travel');
  await add('personal', 'Acme Cafe', 'Health');
  await add('personal', 'Lunch', 'Travel', { store: 'Acme Cafe' });
  await add('personal', 'Dinner', 'Health', { store: "Joe's Diner" });
  await add('personal', "Joe's Diner", 'Travel');

  expect(
    await answers([
      'MCDONALDS 0123',
      'ZARA TAIPEI',
      'STARBUCKS 45678',
      'DUNKIN 0456',
      'ACME CAFE',
      "JOE'S DINER",
    ]),
  ).toEqual([
    ['MCDONALDS 0123', 'personal: Travel'],
    ['ZARA TAIPEI', 'personal: Travel'],
    ['STARBUCKS 45678', 'personal: Travel'],
    ['DUNKIN 0456', 'personal: Travel'],
    ['ACME CAFE', 'personal: Travel'],
    ["JOE'S DINER", 'personal: Travel'],
  ]);
});

// An expense of another space

test("[LEDGER-522.1] answers with the category of the same name in the space looked up, not the other space's", async () => {
  await add('Brisbane', 'Acme Cafe', 'Shopping');
  await archive('Brisbane', 'Shopping');
  await rename('Tokyo', 'Shopping', 'SHOPPING');

  expect([
    await answer('ACME CAFE', 'personal'),
    await answer('ACME CAFE', 'Tokyo'),
  ]).toEqual(['personal: Shopping', 'Tokyo: SHOPPING']);
});

test('[LEDGER-522.1] goes by the name the other category has now, not the one saved with the expense', async () => {
  await add('Brisbane', 'Acme Cafe', 'Shopping');
  await rename('Brisbane', 'Shopping', 'Groceries');
  await create('personal', 'Groceries');

  expect(await answer('ACME CAFE')).toBe('personal: Groceries');
});

test('[LEDGER-522.1] compares the names without regard to case in letters other than English ones too', async () => {
  await create('Brisbane', 'Café');
  await create('Tokyo', 'CAFÉ');
  await add('Brisbane', 'Acme Cafe', 'Café');

  expect(await answer('ACME CAFE', 'Tokyo')).toBe('Tokyo: CAFÉ');
});

test('[LEDGER-522.1] answers with the first unarchived one of two categories of the name', async () => {
  await shareWithSecondShopping();
  await add('personal', 'Acme Cafe', 'Shopping');

  const both = await answer('ACME CAFE', 'Brisbane');
  await archive('Brisbane', 'Shopping');

  expect([both, await answer('ACME CAFE', 'Brisbane')]).toEqual([
    'Brisbane: Shopping',
    'Brisbane: SHOPPING',
  ]);
});

// A category that cannot be given

test.each<[string, string, () => Promise<unknown>]>([
  ['in Uncategorized', 'Uncategorized', async () => undefined],
  ['in an archived category', 'Travel', () => archive('personal', 'Travel')],
])(
  '[LEDGER-523.1] passes over an expense %s for the one before it',
  async (_case, category, change) => {
    await add('personal', 'Acme Cafe', 'Food & Dining');
    await add('personal', 'Acme Cafe', category);
    await add('Brisbane', 'Acme Cafe', 'Shopping');
    await change();

    expect(await answer('ACME CAFE')).toBe('personal: Food & Dining');
  },
);

test("[LEDGER-523.1] passes over another space's expenses whose category the space looked up does not have, has archived, or has as Uncategorized", async () => {
  await add('Brisbane', 'Acme Cafe', 'Food & Dining');
  await add('Brisbane', 'Acme Cafe', 'Shopping');
  await add('Brisbane', 'Acme Cafe', 'Travel');
  await add('Brisbane', 'Acme Cafe', 'Uncategorized');
  await remove('personal', 'Shopping');
  await archive('personal', 'Travel');

  expect(await answer('ACME CAFE')).toBe('personal: Food & Dining');
});

test("[LEDGER-523.1] goes on to other spaces' expenses when it passes over all the space's own", async () => {
  await add('Brisbane', 'Acme Cafe', 'Travel');
  await add('personal', 'Acme Cafe', 'Uncategorized');

  expect(await answer('ACME CAFE')).toBe('personal: Travel');
});

// The merchant list

test("[LEDGER-524.1] answers with the space's category of the merchant when no expense is at the store", async () => {
  await rename('Brisbane', 'Entertainment', 'ENTERTAINMENT');

  expect([
    await answer('NETFLIX.COM', 'personal'),
    await answer('NETFLIX.COM', 'Brisbane'),
  ]).toEqual(['personal: Entertainment', 'Brisbane: ENTERTAINMENT']);
});

test("[LEDGER-524.1] answers with a category the user added in place of the merchant's default one", async () => {
  await remove('personal', 'Entertainment');
  await create('personal', 'entertainment');

  expect(await answer('NETFLIX.COM')).toBe('personal: entertainment');
});

test("[LEDGER-524.1] answers with the first unarchived one of two categories of the merchant's", async () => {
  await shareWithSecondShopping();

  const both = await answer('ZARA TAIPEI', 'Brisbane');
  await archive('Brisbane', 'Shopping');

  expect([both, await answer('ZARA TAIPEI', 'Brisbane')]).toEqual([
    'Brisbane: Shopping',
    'Brisbane: SHOPPING',
  ]);
});

test("[LEDGER-524.1] answers with the merchant's category when every expense there is passed over, and not when one gives a category, in another space too", async () => {
  await add('personal', 'Netflix', 'Uncategorized');
  await add('Brisbane', 'Spotify', 'Bills & Utilities');

  expect(await answers(['NETFLIX.COM', 'SPOTIFY AB'])).toEqual([
    ['NETFLIX.COM', 'personal: Entertainment'],
    ['SPOTIFY AB', 'personal: Bills & Utilities'],
  ]);
});

// No category

test('[LEDGER-525.1] answers none for a store with no expense, and for one whose only expense is in Uncategorized', async () => {
  await add('personal', 'Acme Cafe', 'Shopping');
  await add('personal', "Joe's Diner", 'Uncategorized');

  expect(await answers(['阿明麵店', "JOE'S DINER"])).toEqual([
    ['阿明麵店', undefined],
    ["JOE'S DINER", undefined],
  ]);
});

test.each<[string, () => Promise<unknown>]>([
  ['renamed', () => rename('personal', 'Entertainment', 'Fun')],
  ['archived', () => archive('personal', 'Entertainment')],
  ['deleted', () => remove('personal', 'Entertainment')],
])(
  "[LEDGER-525.1] answers none when the merchant's category is %s",
  async (_case, change) => {
    await change();

    expect(await answer('NETFLIX.COM')).toBeUndefined();
  },
);

test('[LEDGER-532.1] answers none for an empty name and for one of only spaces, tabs and line breaks, also when an expense has such a store or title', async () => {
  await add('Brisbane', 'Lunch', 'Shopping');
  await add('Brisbane', 'Dinner', 'Travel', { store: ' ' });
  await add('Brisbane', 'Coffee', 'Health');
  await shareBrisbane();
  await receive({
    type: 'expense',
    id: (await expenseTitled('Coffee')).id,
    units: { title: { value: ' ' } },
  });

  expect(await answers(['', ' ', '   ', '\t\n'], 'Brisbane')).toEqual([
    ['', undefined],
    [' ', undefined],
    ['   ', undefined],
    ['\t\n', undefined],
  ]);
});

// A store's name with a tab or a line break

test("[CATEGORIES-86.1] takes a tab or a line break in the store's name as a space", async () => {
  await add('personal', 'Acme Cafe', 'Travel');

  expect(
    await answers([
      'ACME\nCAFE',
      'ACME\tCAFE',
      'UBER\nEATS',
      'BURGER\nKING',
      'PIZZA\tHUT',
    ]),
  ).toEqual([
    ['ACME\nCAFE', 'personal: Travel'],
    ['ACME\tCAFE', 'personal: Travel'],
    // Uber Eats's, not Uber's (LEDGER-524.1).
    ['UBER\nEATS', 'personal: Food & Dining'],
    ['BURGER\nKING', 'personal: Food & Dining'],
    ['PIZZA\tHUT', 'personal: Food & Dining'],
  ]);
});

// A store's name as a bill prints it, and one that has a merchant's name in it

test('[CATEGORIES-90.1] takes "UBER *EATS" and "UBER *TRIP" as two stores', async () => {
  await add('personal', 'Ride', 'Travel', { store: 'UBER *TRIP' });
  const before = await answer('UBER *EATS');
  await add('personal', 'Dinner', 'Health', { store: 'UBER *EATS SYDNEY' });

  expect([
    before,
    await answer('UBER *EATS'),
    await answer('UBER *TRIP HELP.UBER.COM'),
  ]).toEqual([
    // The merchant list's own (LEDGER-524.1).
    'personal: Food & Dining',
    'personal: Health',
    'personal: Travel',
  ]);
});

test('[CATEGORIES-90.1] takes two stores that are not on the list as two when only one has an asterisk in its name', async () => {
  await add('personal', 'Lunch', 'Travel', { store: 'SQ *ACME CAFE' });

  expect(await answers(['SQ *ACME CAFE', 'SQ ACME CAFE'])).toEqual([
    ['SQ *ACME CAFE', 'personal: Travel'],
    ['SQ ACME CAFE', undefined],
  ]);
});

test('[CATEGORIES-91.1] takes "STEAM DUMPLING HOUSE" as another store than Steam', async () => {
  await add('personal', 'Game', 'Travel', { store: 'STEAM PURCHASE' });
  const before = await answer('STEAM DUMPLING HOUSE');
  await add('personal', 'Dinner', 'Health', { store: 'Steam Dumpling House' });

  expect([
    before,
    await answer('STEAM DUMPLING HOUSE'),
    await answer('STEAM PURCHASE'),
  ]).toEqual([undefined, 'personal: Health', 'personal: Travel']);
});

test('[CATEGORIES-92.1] takes "CAFE AMAZON" as another store than Amazon', async () => {
  await add('personal', 'Books', 'Travel', { store: 'AMAZON.COM' });
  const before = await answer('CAFE AMAZON');
  await add('personal', 'Coffee', 'Health', { store: 'Cafe Amazon' });

  expect([
    before,
    await answer('CAFE AMAZON'),
    await answer('AMAZON.COM'),
  ]).toEqual([undefined, 'personal: Health', 'personal: Travel']);
});
