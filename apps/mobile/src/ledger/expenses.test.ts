import {
  ensureDefaultCategories,
  listCategories,
} from '../categories/repository';
import {
  addGroupMember,
  createGroup,
  listGroups,
  removeGroupMember,
  setGroupArchived,
} from '../groups';
import { ensureLocalIdentity, type LocalIdentity } from '../shell/identity';
import { appMigrations } from '../shell/migrations';
import { initializeDatabase, type Database } from '../storage';
import { openNodeDatabase } from '../storage/node';
import { applySyncEvents, shareGroup } from '../sync';
import {
  ArchivedExpenseError,
  categoriesForStores,
  categoryForStore,
  listExpenses,
  saveExpense,
  type Expense,
  type GroupSplit,
} from './expenses';

let database: Database;
let identity: LocalIdentity;
let split: GroupSplit;
let input: Parameters<typeof saveExpense>[2];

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
  const [group] = await listGroups(database);
  await addGroupMember(database, group.id, 'Casey');
  await addGroupMember(database, group.id, 'Blake');
  const [{ members }] = await listGroups(database);
  const [category] = await listCategories(database, group.id);
  split = {
    groupId: group.id,
    payerId: members[1].id,
    participants: [members[2].id, members[0].id, members[1].id],
  };
  input = {
    title: 'Dinner',
    amountMinor: 10001,
    currency: 'USD',
    date: '2026-10-30',
    categoryId: category.id,
  };
});
afterEach(async () => database.close());

async function stored() {
  const [expense] = await listExpenses(database);
  return expense;
}

async function save(existing?: Expense) {
  await saveExpense(database, identity, input, existing, split);
  return stored();
}

test.each([
  'empty split',
  'duplicate member',
  'foreign payer',
  'foreign sharer',
  'missing group',
  'zero amount',
  'fractional minor units',
  'overflow',
])('rejects %s without storing any expense or allocation', async (invalid) => {
  if (invalid === 'empty split') split.participants = [];
  if (invalid === 'duplicate member')
    split.participants.push(split.participants[0]);
  if (invalid === 'foreign payer')
    split.payerId = identity.personalParticipantId;
  if (invalid === 'foreign sharer')
    split.participants.push(identity.personalParticipantId);
  if (invalid === 'missing group') split.groupId = 'missing';
  if (invalid === 'zero amount') input.amountMinor = 0;
  if (invalid === 'fractional minor units') input.amountMinor = 1.5;
  if (invalid === 'overflow') input.amountMinor = 1000000000000;
  await expect(save()).rejects.toThrow();
  expect(await listExpenses(database)).toEqual([]);
  expect(await database.all('SELECT * FROM expense_payments')).toEqual([]);
  expect(await database.all('SELECT * FROM expense_shares')).toEqual([]);
});

test.each([
  ['amounts that fall short of the amount', [6000, 4000]],
  ['amounts that go over the amount', [6000, 4002]],
  ['a payment of 0', [10001, 0]],
  ['a negative payment', [10002, -1]],
  ['a payment that is no whole minor unit', [5000.5, 5000.5]],
])(
  'rejects several payers with %s without storing any expense or allocation',
  async (_case, amounts) => {
    const { payerId, ...rest } = split;
    const payments = [payerId, split.participants[0]].map(
      (participant, index) => ({ participant, amountMinor: amounts[index] }),
    );
    await expect(
      saveExpense(database, identity, input, undefined, { ...rest, payments }),
    ).rejects.toThrow('Invalid split');
    expect(await listExpenses(database)).toEqual([]);
    expect(await database.all('SELECT * FROM expense_payments')).toEqual([]);
  },
);

test('rejects the same payer twice, a payer outside the group and nobody paying', async () => {
  const { payerId, ...rest } = split;
  for (const payments of [
    [
      { participant: payerId, amountMinor: 5001 },
      { participant: payerId, amountMinor: 5000 },
    ],
    [
      { participant: payerId, amountMinor: 5001 },
      { participant: identity.personalParticipantId, amountMinor: 5000 },
    ],
    [],
  ])
    await expect(
      saveExpense(database, identity, input, undefined, { ...rest, payments }),
    ).rejects.toThrow();
  expect(await listExpenses(database)).toEqual([]);
  expect(await database.all('SELECT * FROM expense_payments')).toEqual([]);
});

test('stores what each of several payers pays in the order given', async () => {
  const { payerId, ...rest } = split;
  const payments = [
    { participant: split.participants[0], amountMinor: 4001 },
    { participant: payerId, amountMinor: 6000 },
  ];
  await saveExpense(database, identity, input, undefined, {
    ...rest,
    payments,
  });
  expect((await stored()).payments).toEqual(payments);
});

test('rejects a category from another space and a missing category without changing the expense', async () => {
  const before = await save();
  const [personalCategory] = await listCategories(
    database,
    identity.personalSpaceId,
  );
  for (const categoryId of [personalCategory.id, 'missing']) {
    input.categoryId = categoryId;
    await expect(save(before)).rejects.toThrow('Category not found');
    expect(await stored()).toEqual(before);
  }
});

test('checks archival inside the transaction even if the form opened before archival', async () => {
  const before = await save();
  await setGroupArchived(database, split.groupId, true);
  input.title = 'Changed';
  await expect(save(before)).rejects.toBeInstanceOf(ArchivedExpenseError);
  expect(await stored()).toEqual(before);
});

test('rejects editing an expense that no longer exists without leaving new allocations', async () => {
  const before = await save();
  await database.run('DELETE FROM expenses WHERE id = ?', [before.id]);
  await expect(save(before)).rejects.toThrow('Expense not found');
  expect(await listExpenses(database)).toEqual([]);
  expect(await database.all('SELECT * FROM expense_payments')).toEqual([]);
  expect(await database.all('SELECT * FROM expense_shares')).toEqual([]);
});

test('keeps the stored amount and allocations when the form says its money is locked', async () => {
  const before = await save();
  await removeGroupMember(database, split.groupId, split.participants[0]);
  input.amountMinor = 9000;
  input.title = 'Supper';
  await saveExpense(database, identity, input, before, {
    groupId: split.groupId,
    locked: true,
  });
  expect(await stored()).toEqual({ ...before, title: 'Supper' });
});

test('saves the money of a form that is not locked, with a sharer removed from the group since', async () => {
  const before = await save();
  await removeGroupMember(database, split.groupId, split.participants[0]);
  input.amountMinor = 9000;
  await save(before);
  const after = await stored();
  expect(after.amountMinor).toBe(9000);
  expect(after.payments).toEqual([
    { participant: split.payerId, amountMinor: 9000 },
  ]);
  expect(after.shares).toEqual(
    split.participants.map((participant) => ({
      participant,
      amountMinor: 3000,
    })),
  );
});

test('stores a new expense that a member removed from the group pays and shares', async () => {
  await removeGroupMember(database, split.groupId, split.payerId);
  const { payments, shares } = await save();
  expect(payments).toEqual([
    { participant: split.payerId, amountMinor: 10001 },
  ]);
  expect(shares.map((share) => share.participant)).toEqual(split.participants);
});

test('rejects moving an existing group expense to a different group or to personal space', async () => {
  const before = await save();
  await expect(saveExpense(database, identity, input, before)).rejects.toThrow(
    'cannot change spaces',
  );
  split.groupId = 'different';
  await expect(save(before)).rejects.toThrow('cannot change spaces');
  expect(await stored()).toEqual(before);
});

test('rolls back an edit after every possible partial write, retaining allocations and their order', async () => {
  const before = await save();
  input.amountMinor = 10000;
  input.title = 'Supper';
  input.currency = 'JPY';
  for (let failAfter = 1; failAfter <= 7; failAfter += 1) {
    let writes = 0;
    const failing: Database = {
      ...database,
      transaction: (body) =>
        database.transaction((tx) =>
          body({
            ...tx,
            run: async (sql, parameters) => {
              const result = await tx.run(sql, parameters);
              if (++writes === failAfter) throw new Error('write failed');
              return result;
            },
          }),
        ),
    };
    await expect(
      saveExpense(failing, identity, input, before, split),
    ).rejects.toThrow('write failed');
    expect(await stored()).toEqual(before);
  }
  await save(before);
  const after = await stored();
  expect(after.id).toBe(before.id);
  expect(after.currency).toBe('USD');
  expect(after.payments).toEqual([
    { participant: split.payerId, amountMinor: 10000 },
  ]);
  expect(after.shares).toEqual(
    split.participants.map((participant, index) => ({
      participant,
      amountMinor: index === 0 ? 3334 : 3333,
    })),
  );
});

test("gives a merchant's category by the order of the category list, not the order the phone stored them", async () => {
  const { groupId } = split;
  await shareGroup(database, { groupId, device: 'phone-a' });
  // Another phone added it the day before, and it arrives now: it goes before Shopping.
  const ms = Date.now() - 86_400_000;
  const id = '00000000-0000-4000-8000-000000000002';
  await applySyncEvents(database, groupId, [
    {
      id: '00000000-0000-4000-8000-000000000001',
      device: 'phone-b',
      receivedAtMs: Date.now(),
      content: {
        version: 1,
        stamp: { ms, counter: 0, device: 'phone-b' },
        type: 'category',
        id,
        units: {
          name: { value: 'SHOPPING' },
          color: { value: '#43A047' },
          archived: { value: false },
        },
      },
    },
  ]);
  expect(await categoryForStore(database, 'ZARA TAIPEI', groupId)).toBe(id);
});

test("reads for a store's category at one moment, before a write that comes after the call", async () => {
  await save();
  const during = categoryForStore(database, 'DINNER', split.groupId);
  await database.run('UPDATE categories SET isArchived = 1 WHERE id = ?', [
    input.categoryId,
  ]);
  expect(await during).toBe(input.categoryId);
  expect(
    await categoryForStore(database, 'DINNER', split.groupId),
  ).toBeUndefined();
});

test('gives many names the category that each of them gets alone', async () => {
  const [other, third] = (await listCategories(database, split.groupId)).filter(
    ({ id, isUncategorized }) => !isUncategorized && id !== input.categoryId,
  );
  for (const [title, store, categoryId] of [
    ['Dinner', 'Bean Bar', input.categoryId],
    ['Bean Bar', null, other.id],
    ['Coffee', 'Starbucks Reserve', third.id],
    ['Lunch', 'Green Grocer', third.id],
    ['Uber Eats', 'Green Grocer', other.id],
  ] as const)
    await saveExpense(
      database,
      identity,
      {
        ...input,
        title,
        categoryId,
        store: store && {
          name: store,
          address: null,
          latitude: null,
          longitude: null,
        },
      },
      undefined,
      split,
    );
  const names = [
    ...['DINNER', 'bean bar', 'BEAN BAR', 'STARBUCKS 123', '星巴克', 'Lunch'],
    ...['Green Grocer', 'UBER EATS SYDNEY', 'ZARA TAIPEI', 'Nowhere', ' '],
  ];
  const alone = new Map<string, string>();
  for (const name of names) {
    const category = await categoryForStore(database, name, split.groupId);
    if (category) alone.set(name, category);
  }

  expect(new Set(alone.values()).size).toBeGreaterThan(2);
  expect(await categoriesForStores(database, names, split.groupId)).toEqual(
    alone,
  );
});
