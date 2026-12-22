import { Alert } from 'react-native';
import {
  createCategory,
  deleteCategory,
  ensureDefaultCategories,
  listCategories,
  setCategoryArchived,
  updateCategory,
} from '../../src/categories/repository';
import { createGroup, listGroups, setGroupArchived } from '../../src/groups';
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
import { setMessageLocale } from '../../src/ui/i18n/current';

// The category that the phone's expenses, the merchant list and Apple's on-device model give a
// store's name, asked of the ledger with no screen. Each test starts on a phone with the
// personal space and the groups Brisbane and Tokyo, each with the nine default categories, and
// with no expense. Each time the app reads the clock, a minute has passed, so no two writes
// have the same moment. The tests stand in for the on-device model (ADR-0059): it cannot be
// asked until a test says what it answers. ledger-store-category-android.test.ts has Android.

type Space = 'personal' | 'Brisbane' | 'Tokyo';

/** What the on-device model was asked since the test began. */
let mockQuestions: { storeName: string; choices: string[] }[];
/** What the on-device model does when it is asked. */
let mockChoose: () => Promise<string>;

jest.mock('../../src/ledger/on-device-model', () => ({
  chooseOnDevice: (storeName: string, choices: readonly string[]) => {
    mockQuestions.push({ storeName, choices: [...choices] });
    return mockChoose();
  },
}));

let database: Database;
let identity: LocalIdentity;
let spaces: Record<Space, string>;

beforeEach(async () => {
  mockQuestions = [];
  mockChoose = cannotBeAsked;
  let now = Date.parse('2026-10-30T04:00:00Z');
  jest.spyOn(Date, 'now').mockImplementation(() => (now += 60_000));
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
  jest.useRealTimers();
  jest.restoreAllMocks();
  setMessageLocale('en');
  await database.close();
});

/** As on an iPhone without Apple Intelligence. */
const cannotBeAsked = async (): Promise<string> => {
  throw new Error('This phone has no on-device model');
};

/** Gives the phone an on-device model that answers every question with `choice`. */
function modelChooses(choice: string) {
  mockChoose = async () => choice;
}

/** The store names the on-device model was asked about, in order. */
const askedAbout = () => mockQuestions.map(({ storeName }) => storeName);

/** The category of the space that is named `name` now. */
async function categoryNamed(space: Space, name: string) {
  const found = (await listCategories(database, spaces[space])).find(
    (category) => category.name === name,
  );
  if (!found) throw new Error(`${space} has no category ${name}`);
  return found;
}

/** Adds an expense in the space, in its category named `category`. */
async function add(
  space: Space,
  title: string,
  category: string,
  { store, date = '2026-10-30' }: { store?: string; date?: string } = {},
) {
  const group = (await listGroups(database)).find(
    ({ id }) => id === spaces[space],
  );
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
    group && {
      groupId: group.id,
      payerId: group.members[0].id,
      participants: [group.members[0].id],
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

/** What the app answers for each store's name in the personal space, as [name, answer]. */
async function answers(storeNames: string[]) {
  const given: [string, string | undefined][] = [];
  for (const storeName of storeNames)
    given.push([storeName, await answer(storeName)]);
  return given;
}

// The last expense at a store

test('[LEDGER-520.1] answers with the category of the last expense at the store, whatever its date and however many came later at other stores', async () => {
  await add('personal', 'Acme Cafe', 'Food & Dining', { date: '2026-10-30' });
  await add('personal', 'Acme Cafe', 'Shopping', { date: '2026-10-01' });
  for (let other = 1; other <= 60; other += 1)
    await add('personal', `Store ${other}`, 'Travel');

  expect(await answer('ACME CAFE')).toBe('personal: Shopping');
});

test('[LEDGER-520.1] counts an expense given another category later as the last one', async () => {
  await add('personal', 'Acme Cafe', 'Food & Dining');
  await add('personal', 'ACME CAFE', 'Shopping');
  await edit('Acme Cafe', {
    categoryId: (await categoryNamed('personal', 'Entertainment')).id,
  });

  expect(await answer('ACME CAFE')).toBe('personal: Entertainment');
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

test('[LEDGER-520.1] takes the last expense of all the other spaces together, whichever space has it', async () => {
  await add('Brisbane', 'Acme Cafe', 'Shopping');
  await add('Tokyo', 'Acme Cafe', 'Travel');
  await add('Tokyo', "Joe's Diner", 'Shopping');
  await add('Brisbane', "Joe's Diner", 'Travel');

  expect(await answers(['ACME CAFE', "JOE'S DINER"])).toEqual([
    ['ACME CAFE', 'personal: Travel'],
    ["JOE'S DINER", 'personal: Travel'],
  ]);
});

test('[LEDGER-520.1] answers with the same category after it is renamed and another takes its old name', async () => {
  await add('personal', 'Acme Cafe', 'Shopping');
  await rename('personal', 'Shopping', 'Groceries');
  await rename('personal', 'Travel', 'Shopping');

  expect(await answer('ACME CAFE')).toBe('personal: Groceries');
});

test('[LEDGER-520.1] leaves out an expense in the trash', async () => {
  await add('personal', 'Acme Cafe', 'Food & Dining');
  await add('personal', 'ACME CAFE', 'Shopping');
  const { id } = await expenseTitled('ACME CAFE');
  await moveExpenseToTrash(database, spaces.personal, id);

  expect(await answer('ACME CAFE')).toBe('personal: Food & Dining');
});

test.each<[string, () => Promise<unknown>]>([
  [
    'an archived group',
    () => setGroupArchived(database, spaces.Brisbane, true),
  ],
  [
    'a read-only copy',
    async () => {
      await shareGroup(database, {
        groupId: spaces.Brisbane,
        device: 'phone-a',
      });
      await makeReadOnlyCopy(database, spaces.Brisbane, 'left');
    },
  ],
])('[LEDGER-520.1] counts the expenses of %s', async (_group, change) => {
  await add('Brisbane', 'Acme Cafe', 'Travel');
  await change();

  expect(await answer('ACME CAFE')).toBe('personal: Travel');
});

test("[LEDGER-520.1] counts the category another member's phone gave an expense", async () => {
  await add('Brisbane', 'Acme Cafe', 'Food & Dining');
  await shareGroup(database, { groupId: spaces.Brisbane, device: 'phone-a' });
  const { id, name, color } = await categoryNamed('Brisbane', 'Shopping');
  const ms = Date.now();
  await applySyncEvents(database, spaces.Brisbane, [
    {
      id: '00000000-0000-4000-8000-000000000001',
      device: 'phone-b',
      receivedAtMs: ms,
      content: {
        version: 1,
        stamp: { ms, counter: 0, device: 'phone-b' },
        type: 'expense',
        id: (await expenseTitled('Acme Cafe')).id,
        units: { category: { value: { id, name, color } } },
      },
    },
  ]);

  expect(await answer('ACME CAFE', 'Brisbane')).toBe('Brisbane: Shopping');
});

test('[LEDGER-520.1] counts expenses with no last modified time, after those that have one', async () => {
  await add('personal', 'Acme Cafe', 'Food & Dining');
  await add('personal', 'ACME CAFE', 'Shopping');
  await add('personal', "Joe's Diner", 'Travel');
  // As the upgrade that added the time leaves the expenses stored before it (LEDGER-120.1).
  await database.run('DELETE FROM expense_changes');
  await edit('Acme Cafe', { note: 'Window seat' });

  expect(await answers(['ACME CAFE', "JOE'S DINER"])).toEqual([
    ['ACME CAFE', 'personal: Food & Dining'],
    ["JOE'S DINER", 'personal: Travel'],
  ]);
});

// Which expenses are at a store

test('[LEDGER-521.1] takes a name that differs only in case, width, spaces or the form of its apostrophe as the same', async () => {
  await add('personal', 'Acme Cafe', 'Shopping');
  await add('personal', "Joe's Diner", 'Travel');
  await add('personal', '阿明麵店', 'Health');

  const expected = [
    ['ACME CAFE', 'personal: Shopping'],
    ['ＡＣＭＥ　ＣＡＦＥ', 'personal: Shopping'],
    ['AcmeCafe', 'personal: Shopping'],
    [' Acme Cafe ', 'personal: Shopping'],
    ['JOE’S DINER', 'personal: Travel'],
    ['阿明 麵店', 'personal: Health'],
  ];
  expect(await answers(expected.map(([name]) => name))).toEqual(expected);
});

test('[LEDGER-521.1] takes a name that is only part of the other as another store', async () => {
  await add('personal', 'Acme Cafe', 'Shopping');
  await add('personal', '阿明麵店', 'Travel');

  expect(
    await answers([
      'Acme',
      'Acme Cafe 2',
      'The Acme Cafe',
      '阿明麵',
      '阿明麵店 二店',
    ]),
  ).toEqual([
    ['Acme', undefined],
    ['Acme Cafe 2', undefined],
    ['The Acme Cafe', undefined],
    ['阿明麵', undefined],
    ['阿明麵店 二店', undefined],
  ]);
});

test('[LEDGER-521.1] finds an expense by its store name, and by its title when it has another store', async () => {
  await add('personal', 'Lunch', 'Shopping', { store: 'Acme Cafe' });
  await add('personal', "Joe's Diner", 'Travel', {
    store: 'Night market stall',
  });

  expect(
    await answers(['ACME CAFE', "JOE'S DINER", 'NIGHT MARKET STALL']),
  ).toEqual([
    ['ACME CAFE', 'personal: Shopping'],
    ["JOE'S DINER", 'personal: Travel'],
    ['NIGHT MARKET STALL', 'personal: Travel'],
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

  expect(
    await answers([
      'MCDONALDS 0123',
      'DUNKIN DONUTS',
      'UNIQLO 台北店',
      'STARBUCKS 45678',
    ]),
  ).toEqual([
    ['MCDONALDS 0123', 'personal: Shopping'],
    ['DUNKIN DONUTS', 'personal: Travel'],
    ['UNIQLO 台北店', 'personal: Health'],
    ['STARBUCKS 45678', 'personal: Entertainment'],
  ]);
});

test("[LEDGER-521.1] takes neither a longer title with the merchant's name nor another merchant of the same default category as the store", async () => {
  await add('personal', 'Dinner with Zara', 'Entertainment');
  await add('personal', 'Uber', 'Travel');
  await add('personal', 'KFC', 'Health');

  // The merchant list's own (LEDGER-524.1).
  expect(await answers(['ZARA TAIPEI', 'UBER EATS', 'MCDONALDS 0123'])).toEqual(
    [
      ['ZARA TAIPEI', 'personal: Shopping'],
      ['UBER EATS', 'personal: Food & Dining'],
      ['MCDONALDS 0123', 'personal: Food & Dining'],
    ],
  );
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
  await createCategory(database, {
    name: 'Groceries',
    color: '#43A047',
    createdByUserId: identity.userId,
    spaceId: spaces.personal,
  });

  expect(await answer('ACME CAFE')).toBe('personal: Groceries');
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

test('[LEDGER-525.1] answers none for an empty name and for one of only spaces, without asking the on-device model', async () => {
  await add('personal', 'Lunch', 'Shopping');
  modelChooses('Travel');

  const given = await answers(['', '   ']);

  expect({ given, asked: askedAbout() }).toEqual({
    given: [
      ['', undefined],
      ['   ', undefined],
    ],
    asked: [],
  });
});

// Apple's on-device model

test('[LEDGER-526.1] asks the on-device model once about a store nothing else knows, and answers with the category of the space it chooses', async () => {
  modelChooses('Health');

  const given = await answer(' 阿明麵店 ', 'Tokyo');

  expect({ given, asked: askedAbout() }).toEqual({
    given: 'Tokyo: Health',
    asked: ['阿明麵店'],
  });
});

test('[LEDGER-526.1] asks about a merchant whose category the space no longer has, by the name as it came', async () => {
  await rename('personal', 'Entertainment', 'Fun');
  modelChooses('Fun');

  const given = await answer('NETFLIX.COM');

  expect({ given, asked: askedAbout() }).toEqual({
    given: 'personal: Fun',
    asked: ['NETFLIX.COM'],
  });
});

test('[LEDGER-526.1] asks about a store whose only expense is in Uncategorized', async () => {
  await add('personal', 'Acme Cafe', 'Uncategorized');
  modelChooses('Shopping');

  expect(await answer('ACME CAFE')).toBe('personal: Shopping');
});

test('[LEDGER-526.1] does not ask when an expense gives a category, Other among them, or the merchant list does', async () => {
  await add('personal', 'Acme Cafe', 'Other');
  await add('personal', 'Acme Cafe', 'Uncategorized');
  await add('personal', 'Netflix', 'Uncategorized');
  modelChooses('Travel');

  const given = await answers(['ACME CAFE', 'NETFLIX.COM']);

  expect({ given, asked: askedAbout() }).toEqual({
    given: [
      ['ACME CAFE', 'personal: Other'],
      ['NETFLIX.COM', 'personal: Entertainment'],
    ],
    asked: [],
  });
});

test("[LEDGER-527.1] offers the space's unarchived categories in order, the defaults by their English names in a Chinese interface too, then its own two choices", async () => {
  setMessageLocale('zh-Hant-TW');
  await archive('personal', 'Transportation');
  await remove('personal', 'Travel');
  await rename('personal', 'Shopping', 'Groceries');
  await createCategory(database, {
    name: '寵物',
    color: '#43A047',
    createdByUserId: identity.userId,
    spaceId: spaces.personal,
  });

  await answer('阿明麵店');

  expect(mockQuestions.map(({ choices }) => choices)).toEqual([
    [
      'Food & Dining',
      'Groceries',
      'Entertainment',
      'Bills & Utilities',
      'Health',
      '寵物',
      'Other',
      "Can't tell",
    ],
  ]);
});

test("[LEDGER-527.1] does not offer a category named like one of the app's own choices, and offers Other under another name", async () => {
  await rename('Brisbane', 'Other', 'OTHER');
  await rename('Brisbane', 'Travel', "can't tell");
  await rename('Tokyo', 'Other', 'Gifts');

  await answer('阿明麵店', 'Brisbane');
  await answer('阿明麵店', 'Tokyo');

  const inBoth = [
    'Food & Dining',
    'Transportation',
    'Shopping',
    'Entertainment',
    'Bills & Utilities',
    'Health',
  ];
  expect(mockQuestions.map(({ choices }) => choices)).toEqual([
    [...inBoth, 'Other', "Can't tell"],
    [...inBoth, 'Travel', 'Gifts', 'Other', "Can't tell"],
  ]);
});

test.each<[string, () => Promise<string>]>([
  ['cannot be asked', cannotBeAsked],
  ['answers Other', async () => 'Other'],
  ["answers Can't tell", async () => "Can't tell"],
  ['answers with a name it was not offered', async () => 'Groceries'],
  ['answers Uncategorized', async () => 'Uncategorized'],
  ['answers with an archived category', async () => 'Travel'],
])(
  '[LEDGER-528.1] answers none, with no message and no second question, when the on-device model %s',
  async (_case, choose) => {
    await archive('personal', 'Travel');
    const alert = jest.spyOn(Alert, 'alert').mockReturnValue();
    mockChoose = choose;

    const given = await answer('阿明麵店');

    expect({
      given,
      asked: askedAbout(),
      messages: alert.mock.calls,
    }).toEqual({ given: undefined, asked: ['阿明麵店'], messages: [] });
  },
);

test.each([
  ['archived', archive],
  ['deleted', remove],
])(
  '[LEDGER-528.1] answers none when the category the on-device model chooses was %s after it was asked',
  async (_case, change) => {
    // The change is saved while the model is asked, so the lookup holds up no other write.
    let changed = false;
    mockChoose = async () => {
      await change('personal', 'Health');
      changed = true;
      return 'Health';
    };

    const given = await answer('阿明麵店');

    expect({ given, changed }).toEqual({ given: undefined, changed: true });
  },
);

/**
 * Looks 阿明麵店 up while the on-device model takes `ms` to choose Health, with the clock
 * stopped. The list it gives has the answer once there is one.
 */
function lookUpWithModelTaking(ms: number) {
  jest.useFakeTimers();
  mockChoose = () =>
    new Promise((resolve) => setTimeout(() => resolve('Health'), ms));
  const given: string[] = [];
  void answer('阿明麵店').then((category) => given.push(category ?? 'none'));
  return given;
}

test('[LEDGER-529.1] takes what the on-device model answers 9.9 seconds after it was asked', async () => {
  const given = lookUpWithModelTaking(9_900);
  await jest.advanceTimersByTimeAsync(9_900);

  expect(given).toEqual(['personal: Health']);
});

test('[LEDGER-529.1] answers none 10 seconds after the on-device model was asked, and nothing else once it answers', async () => {
  const given = lookUpWithModelTaking(12_000);
  const seen: string[][] = [];
  for (const ms of [9_900, 100, 2_000]) {
    await jest.advanceTimersByTimeAsync(ms);
    seen.push([...given]);
  }

  expect(seen).toEqual([[], ['none'], ['none']]);
});

/** Every row of every table of the local data, by table. */
async function everythingStored() {
  const tables = await database.all<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
  );
  const rows: [string, unknown[]][] = [];
  for (const { name } of tables)
    rows.push([name, await database.all(`SELECT * FROM "${name}"`)]);
  return rows;
}

test('[LEDGER-530.1] stores nothing and sends no request when the on-device model answers', async () => {
  const request = jest
    .spyOn(globalThis, 'fetch')
    .mockRejectedValue(new Error('No network'));
  modelChooses('Health');
  const before = await everythingStored();

  const given = await answer('阿明麵店');

  expect({
    given,
    stored: await everythingStored(),
    requests: request.mock.calls,
  }).toEqual({ given: 'personal: Health', stored: before, requests: [] });
});
