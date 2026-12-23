import { randomUUID } from 'node:crypto';
import {
  compareSyncStamps,
  syncRecordValues,
  type SyncEvent,
  type SyncRecord,
  type SyncSnapshot,
  type SyncStamp,
} from '@shared-expense/domain';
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
  removeGroupMember,
  setGroupArchived,
} from '../../src/groups';
import {
  ensureLocalIdentity,
  type LocalIdentity,
} from '../../src/shell/identity';
import { appMigrations } from '../../src/shell/migrations';
import { initializeDatabase, type Database } from '../../src/storage';
import { openNodeDatabase } from '../../src/storage/node';
import {
  applySyncEvents,
  listRefusedSyncEvents,
  listUnsentSyncEvents,
  shareGroup,
} from '../../src/sync';
import { importSnapshot } from '../../src/sync/snapshot-ledger';
import {
  markExpensesDistinct,
  readDuplicateTargets,
} from '../../src/sync/duplicates';
import { latestStamp, readSyncRecord } from '../../src/sync/records';
import {
  checkUnsentStamps,
  recheckUnsentStamps,
  takeUploadedStamps,
} from '../../src/sync/stamps';
import { beginUpload } from '../../src/sync/upload-state';
import { moveExpenseToTrash } from '../../src/ledger/trash';
import {
  listExpenses,
  listExpensesForCards,
  saveExpense,
  subscribeToExpenses,
  type Expense,
  type GroupSplit,
} from '../../src/ledger/expenses';

// What the sync capability stores, beyond what the acceptance tests of
// docs/specs/sync/spec.md reach through the screens: a group of three with a saved
// Dinner, shared and changed through the capabilities' own functions.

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

const shareTrip = () =>
  shareGroup(database, { groupId: split.groupId, device: 'phone' });

function received<Content extends { stamp: SyncStamp }>(content: Content) {
  return {
    id: randomUUID(),
    device: content.stamp.device,
    receivedAtMs: content.stamp.ms,
    content,
  };
}

test('an unreadable echo of a pending creation removes the expense from Trash but keeps a later trash unit', async () => {
  await shareTrip();
  const dinner = await save();
  await moveExpenseToTrash(database, identity.personalSpaceId, dinner.id);
  const [added, trashed] = await listUnsentSyncEvents(database);
  const changed = jest.fn();
  const unsubscribe = subscribeToExpenses(database, changed);

  await applySyncEvents(database, split.groupId, [
    { ...received(added.content), id: added.id, content: null },
  ]);

  expect(await listExpenses(database)).toEqual([]);
  expect(changed).toHaveBeenCalledWith(new Set([dinner.id]), undefined);
  expect(await listUnsentSyncEvents(database)).toEqual([trashed]);
  expect(
    await readSyncRecord(database, split.groupId, 'expense', dinner.id),
  ).toEqual({
    created: trashed.content.stamp,
    seeded: false,
    record: {
      type: 'expense',
      id: dinner.id,
      units: { trashed: { value: true, stamp: trashed.content.stamp } },
    },
  });
  unsubscribe();
});

test('undoing category deletions keeps default status and local authorship as well as the synced units', async () => {
  const { groupId } = split;
  const custom = await createCategory(database, {
    name: 'Local category',
    color: '#123456',
    createdByUserId: identity.userId,
    spaceId: groupId,
  });
  await shareTrip();
  const before = await listCategories(database, groupId);
  await deleteCategory(database, before[0].id);
  await deleteCategory(database, custom.id);
  const removed = await listUnsentSyncEvents(database);
  await applySyncEvents(
    database,
    groupId,
    removed.map(({ id, content }) => ({
      ...received(content),
      id,
      receivedAtMs: 0,
    })),
  );
  expect(await listCategories(database, groupId)).toEqual(before);
});

test('a checked stamp stays ahead of a received title hidden by the optimistic title', async () => {
  const clock = jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
  try {
    const dinner = await save();
    await shareTrip();
    clock.mockReturnValue(4_600_000);
    input.title = 'Supper';
    await save(dinner);
    const stamp = { ms: 1_120_000, counter: 0, device: 'remote' };
    await applySyncEvents(database, split.groupId, [
      received({
        version: 1,
        type: 'expense',
        id: dinner.id,
        stamp,
        units: { title: { value: 'Brunch' } },
      }),
    ]);
    clock.mockReturnValue(1_060_000);
    await database.transaction(checkUnsentStamps);
    const [checked] = await listUnsentSyncEvents(database);
    expect(checked.content.stamp.ms).toBe(stamp.ms + 1);
    await applySyncEvents(database, split.groupId, [
      { ...received(checked.content), id: checked.id, receivedAtMs: 0 },
    ]);
    expect(await listExpensesForCards(database)).toEqual([
      expect.objectContaining({ title: 'Brunch', changedAt: 4_600_000 }),
    ]);
    expect(await latestStamp(database)).toEqual(checked.content.stamp);
  } finally {
    clock.mockRestore();
  }
});

test('the check before a move finishes takes a checked stamp back, and leaves an event that may have reached the API', async () => {
  const clock = jest.spyOn(Date, 'now').mockReturnValue(4_600_000);
  try {
    await shareTrip();
    await save();
    await save();
    const [sent, kept] = await listUnsentSyncEvents(database);
    await database.transaction(async (tx) => {
      await checkUnsentStamps(tx);
      await beginUpload(tx, [sent.id]);
    });
    clock.mockReturnValue(1_000_000);

    expect(
      await database.transaction((tx) => recheckUnsentStamps(tx, 1_000_000)),
    ).toEqual(new Set([split.groupId]));

    // The new stamp is still after every stamp left, the sent one's included.
    expect(await listUnsentSyncEvents(database)).toEqual([
      sent,
      {
        ...kept,
        content: {
          ...kept.content,
          stamp: { ms: 4_600_001, counter: 0, device: 'phone' },
        },
      },
    ]);
  } finally {
    clock.mockRestore();
  }
});

test('a stale decision cannot settle the next pair or write after archival or trashing', async () => {
  await shareTrip();
  const { groupId } = split;
  const first = await save();
  const second = await save();
  const [creation] = await listUnsentSyncEvents(database);
  const stamp = {
    ms: (await latestStamp(database))!.ms + 1,
    counter: 0,
    device: 'remote',
  };
  const id = 'remote-expense';
  await applySyncEvents(database, groupId, [
    received({ ...creation.content, id, stamp }),
  ]);
  const decide = (of: string) =>
    markExpensesDistinct(database, groupId, id, of);
  expect((await readDuplicateTargets(database)).get(id)).toBe(first.id);

  const settlement = received({
    version: 1,
    type: 'distinct',
    id: randomUUID(),
    stamp,
    units: { expenses: { value: [first.id, id] } },
  });
  // The remote decision gets the connection before the press from the old screen.
  await Promise.all([
    applySyncEvents(database, groupId, [settlement]),
    decide(first.id),
  ]);
  expect((await readDuplicateTargets(database)).get(id)).toBe(second.id);
  const outbox = await listUnsentSyncEvents(database);
  expect(outbox).toHaveLength(2);
  await setGroupArchived(database, groupId, true);
  await decide(second.id);
  expect(await listUnsentSyncEvents(database)).toEqual(outbox);
  expect((await readDuplicateTargets(database)).get(id)).toBe(second.id);

  await setGroupArchived(database, groupId, false);
  await moveExpenseToTrash(database, identity.personalSpaceId, id);
  const trashed = await listUnsentSyncEvents(database);
  await decide(second.id);
  expect(await listUnsentSyncEvents(database)).toEqual(trashed);
  expect(
    await database.all("SELECT id FROM sync_records WHERE type = 'distinct'"),
  ).toEqual([{ id: settlement.content.id }]);
});

test('refreshes duplicate marks when only an expense creation stamp changes', async () => {
  await shareTrip();
  const { groupId } = split;
  const local = await save();
  const [creation] = await listUnsentSyncEvents(database);
  const { ms } = creation.content.stamp;
  const id = 'remote-expense';
  const stamp = { ms: ms + 1, device: 'remote', counter: 0 };
  const other = 'other-remote-expense';
  await applySyncEvents(database, groupId, [
    received({ ...creation.content, id, stamp }),
    received({
      ...creation.content,
      id: other,
      stamp: { ...stamp, ms: ms - 1 },
    }),
  ]);
  expect(await readDuplicateTargets(database)).toEqual(
    new Map([
      [local.id, other],
      [id, local.id],
    ]),
  );
  const remote = await readSyncRecord(database, groupId, 'expense', id);
  const expenses = await listExpenses(database);
  const changed = jest.fn();
  const unsubscribe = subscribeToExpenses(database, changed);

  // The title loses. Its stamp becomes the earliest, but no unit carries it.
  const earlier = { ...stamp, ms: ms - 2 };
  await applySyncEvents(database, groupId, [
    received({
      version: 1,
      type: 'expense',
      id,
      stamp: earlier,
      units: { title: { value: 'Earlier title' } },
    }),
  ]);
  expect(changed).toHaveBeenCalledTimes(1);
  expect(await readSyncRecord(database, groupId, 'expense', id)).toEqual({
    ...remote,
    created: earlier,
  });
  expect(await readDuplicateTargets(database)).toEqual(
    new Map([[local.id, other]]),
  );

  // Moving the local creation before both remote ones reverses only the supported pair.
  const moved = await database.transaction((tx) =>
    takeUploadedStamps(
      tx,
      groupId,
      new Map([[creation.id, { ...creation.content.stamp, ms: ms - 3 }]]),
    ),
  );
  expect(moved).toEqual(new Set([groupId]));
  expect(await readDuplicateTargets(database)).toEqual(
    new Map([[other, local.id]]),
  );
  expect(await listExpenses(database)).toEqual(expenses);
  unsubscribe();
});

test.each(['group', 'member', 'category'] as const)(
  'merges %s units out of order, retaining the creation stamp and the winning unit stamp',
  async (type) => {
    await shareTrip();
    const id = type === 'group' ? split.groupId : randomUUID();
    const seeded = await readSyncRecord(database, split.groupId, type, id);
    const stamp = {
      ms: (await latestStamp(database))!.ms + 1,
      counter: 0,
      device: 'remote',
    };
    const nameAt = (name: string, counter: number) =>
      received({
        version: 1,
        type,
        id,
        stamp: { ...stamp, counter },
        units: { name: { value: name } },
      });
    await applySyncEvents(database, split.groupId, [
      nameAt('Later', 1),
      nameAt('Earlier', 0),
    ]);

    expect(
      await readSyncRecord(database, split.groupId, type, id),
    ).toMatchObject({
      created: seeded?.created ?? stamp,
      record: {
        units: { name: { value: 'Later', stamp: { ...stamp, counter: 1 } } },
      },
    });
  },
);

test("another group's partial records and tombstones keep their IDs even without visible rows", async () => {
  await shareTrip();
  await createGroup(database, 'Other', identity);
  const [, other] = await listGroups(database);
  await shareGroup(database, { groupId: other.id, device: 'phone' });
  const stamp = {
    ms: (await latestStamp(database))!.ms + 1,
    counter: 0,
    device: 'remote',
  };
  const partial: SyncEvent = {
    version: 1,
    type: 'expense',
    id: 'partial',
    stamp,
    units: { title: { value: 'Lunch' } },
  };
  const tombstone: SyncEvent = {
    version: 1,
    type: 'category',
    id: 'deleted',
    stamp,
    deleted: true,
  };
  await applySyncEvents(database, split.groupId, [
    received(partial),
    received(tombstone),
  ]);
  const records = () =>
    database.all('SELECT * FROM sync_records ORDER BY groupId, type, id');
  const before = await records();

  const foreign: SyncEvent[] = [
    partial,
    tombstone,
    {
      version: 1,
      type: 'member',
      id: split.payerId,
      stamp,
      units: { removed: { value: true } },
    },
    {
      version: 1,
      type: 'category',
      id: input.categoryId,
      stamp,
      deleted: true,
    },
  ];
  await applySyncEvents(
    database,
    other.id,
    foreign.map((event, index) =>
      received({ ...event, stamp: { ...stamp, counter: index + 1 } }),
    ),
  );
  expect(await records()).toEqual(before);
  expect(await latestStamp(database)).toEqual(stamp);
  expect(await listRefusedSyncEvents(database)).toEqual([]);
});

test('rolling back then retrying a received money change preserves its currency and allocation order and notifies once', async () => {
  const dinner = await save();
  await shareTrip();
  const before = await latestStamp(database);
  const stamp = { ms: before!.ms + 1000, counter: 0, device: 'remote' };
  const money = {
    amountMinor: 12,
    currency: 'JPY',
    payments: [
      { participant: split.participants[2], amountMinor: 7 },
      { participant: split.participants[0], amountMinor: 5 },
    ],
    shares: [{ participant: split.payerId, amountMinor: 12 }],
  };
  const edit = received({
    version: 1,
    type: 'expense',
    id: dinner.id,
    stamp,
    units: { money: { value: money } },
  });
  const changed = jest.fn();
  const unsubscribe = subscribeToExpenses(database, changed);
  await expect(
    applySyncEvents(database, split.groupId, [
      { ...edit, id: randomUUID(), content: null },
      edit,
      { ...edit, id: randomUUID(), content: { version: 2 } },
    ]),
  ).rejects.toThrow();
  expect(await listRefusedSyncEvents(database)).toEqual([]);
  expect(await latestStamp(database)).toEqual(before);
  expect(await stored()).toEqual(dinner);
  expect(changed).not.toHaveBeenCalled();

  await applySyncEvents(database, split.groupId, [edit]);
  await applySyncEvents(database, split.groupId, [edit]);
  expect(await stored()).toEqual({ ...dinner, ...money });
  expect(await latestStamp(database)).toEqual(stamp);
  expect(changed).toHaveBeenCalledTimes(1);
  unsubscribe();
});

test('sharing seeds the stored units of just the group, including removed members, archived categories and trash', async () => {
  const dinner = await save();
  const [trip] = await listGroups(database);
  const [you, casey, blake] = trip.members;
  await removeGroupMember(database, trip.id, blake.id);
  await removeGroupMember(database, trip.id, casey.id);
  await setCategoryArchived(database, input.categoryId, true);
  await moveExpenseToTrash(database, identity.personalSpaceId, dinner.id);
  await createGroup(database, 'Other', identity);

  const rows = () =>
    database.all<{ created: string; record: string }>(
      'SELECT created, record FROM sync_records',
    );
  await database.exec(`CREATE TRIGGER reject_clock BEFORE INSERT ON sync_clock
    BEGIN SELECT RAISE(ABORT, 'clock write failed'); END`);
  await expect(shareTrip()).rejects.toThrow('clock write failed');
  expect(await rows()).toEqual([]);
  expect(await database.all('SELECT * FROM sync_groups')).toEqual([]);
  await database.exec('DROP TRIGGER reject_clock');

  await shareTrip();
  const seeded = await rows();
  const records = seeded
    .map((row) => ({
      created: JSON.parse(row.created) as SyncStamp,
      record: JSON.parse(row.record) as SyncRecord,
    }))
    .sort((a, b) => compareSyncStamps(a.created, b.created));
  for (const { record, created } of records) {
    for (const unit of Object.values(record.units))
      expect(unit.stamp).toEqual(created);
  }
  expect(new Set(seeded.map((row) => row.created)).size).toBe(records.length);
  const ofType = (type: SyncRecord['type']) =>
    records
      .filter(({ record }) => record.type === type)
      .map(({ record }) => [record.id, syncRecordValues(record)]);
  expect(ofType('group')).toEqual([[trip.id, { name: trip.name }]]);
  expect(ofType('member')).toEqual(
    [you, blake, casey].map((member) => [
      member.id,
      { name: member.name, removed: member.id !== you.id },
    ]),
  );
  const categories = await listCategories(database, trip.id);
  expect(ofType('category')).toEqual(
    // Only the original defaults are present. Archiving one does not rename it.
    categories.map(({ id, name, color, isArchived, isUncategorized }) => [
      id,
      {
        name: isUncategorized ? name : { template: name },
        color,
        archived: isArchived,
      },
    ]),
  );
  expect(ofType('expense')).toEqual([
    [
      dinner.id,
      {
        title: dinner.title,
        date: dinner.date,
        note: null,
        category: dinner.category,
        money: {
          amountMinor: dinner.amountMinor,
          currency: dinner.currency,
          payments: dinner.payments,
          shares: dinner.shares,
        },
        trashed: true,
      },
    ],
  ]);
  await shareTrip();
  expect(await rows()).toEqual(seeded);
  expect(await listUnsentSyncEvents(database)).toEqual([]);
});

test('a shared expense keeps its category snapshot until a different category is saved', async () => {
  const dinner = await save();
  await shareTrip();
  const meals = { id: input.categoryId, name: 'Meals', color: '#43A047' };
  await updateCategory(database, meals);
  input.title = 'Supper';
  const supper = await save(dinner);
  expect(supper.category).toEqual(dinner.category);
  const [, next] = await listCategories(database, split.groupId);
  input.categoryId = next.id;
  await save(supper);
  input.categoryId = meals.id;
  expect((await save(supper)).category).toEqual(meals);
  const events = (await listUnsentSyncEvents(database))
    .map(({ content }) => content)
    .filter((event) => event.type === 'expense' && 'units' in event);
  expect(events.map((event) => Object.keys(event.units))).toEqual([
    ['title'],
    ['category'],
    ['category'],
  ]);
});

test('restores each waiting expense’s saved category even when another default has the reserved name', async () => {
  const dinner = await save();
  input.title = 'Lunch';
  const lunch = await save();
  await shareTrip();
  const groupId = split.groupId;
  const categories = await listCategories(database, groupId);
  const fallback = categories.find((item) => item.isUncategorized)!;
  const ms = (await latestStamp(database))!.ms + 1;
  const stamp = { ms, counter: 0, device: 'remote' };
  const id = 'late-category';
  const assignments = [
    { id, name: 'Before rename', color: '#102030' },
    { id, name: 'After rename', color: '#abcdef' },
  ];
  await applySyncEvents(database, groupId, [
    received({
      version: 1,
      type: 'category',
      id: input.categoryId,
      stamp,
      units: { name: { value: 'Uncategorized' } },
    }),
    ...[dinner, lunch].map((expense, index) =>
      received({
        version: 1,
        type: 'expense',
        id: expense.id,
        stamp,
        units: { category: { value: assignments[index] } },
      }),
    ),
  ]);
  const savedCategories = async () =>
    (await listExpenses(database)).map((item) => item.category);
  expect((await savedCategories()).map((item) => item.id)).toEqual([
    fallback.id,
    fallback.id,
  ]);
  await applySyncEvents(database, groupId, [
    received({
      version: 1,
      type: 'category',
      id: input.categoryId,
      stamp,
      deleted: true,
    }),
    received({
      version: 1,
      type: 'category',
      id,
      stamp,
      units: {
        name: { value: 'Current name' },
        color: { value: '#999999' },
        archived: { value: true },
      },
    }),
  ]);
  expect(await savedCategories()).toEqual([assignments[1], assignments[0]]);
  const storedCategories = await listCategories(database, groupId);
  expect(storedCategories).toContainEqual(fallback);
  expect(storedCategories.map((item) => item.id)).not.toContain(
    input.categoryId,
  );
  expect(storedCategories.find((item) => item.id === id)).toMatchObject({
    isDefault: false,
    isArchived: true,
    createdByUserId: undefined,
  });
});

test('stamps remote category changes only when the stored expense changes', async () => {
  const dinner = await save();
  await shareTrip();
  const { groupId } = split;
  const start = (await latestStamp(database))!.ms;
  const stamp = (after: number) => ({
    ms: start + after,
    counter: 0,
    device: 'remote',
  });
  const assign = (categoryId: string, after: number) =>
    received({
      version: 1,
      type: 'expense',
      id: dinner.id,
      stamp: stamp(after),
      units: {
        category: {
          value: { id: categoryId, name: 'Meals', color: '#123456' },
        },
      },
    });
  const card = async () => (await listExpensesForCards(database))[0];

  await applySyncEvents(database, groupId, [assign('missing', 1)]);
  expect(await card()).toMatchObject({
    category: { name: 'Uncategorized' },
    changedAt: start + 1,
  });
  await applySyncEvents(database, groupId, [assign('meals', 2)]);
  expect((await card()).changedAt).toBe(start + 1);

  await applySyncEvents(database, groupId, [
    received({
      version: 1,
      type: 'category',
      id: 'meals',
      stamp: stamp(3),
      units: {
        name: { value: 'Meals' },
        color: { value: '#123456' },
        archived: { value: false },
      },
    }),
  ]);
  expect(await card()).toMatchObject({
    category: { id: 'meals' },
    changedAt: start + 3,
  });
  await applySyncEvents(database, groupId, [
    received({
      version: 1,
      type: 'category',
      id: 'meals',
      stamp: stamp(4),
      deleted: true,
    }),
  ]);
  expect(await card()).toMatchObject({
    category: { name: 'Uncategorized' },
    changedAt: start + 4,
  });
});

test('rolls back a failed position swap and orders equal creation stamps by ID on retry', async () => {
  await shareTrip();
  const groupId = split.groupId;
  const stamp = {
    ms: (await latestStamp(database))!.ms + 1,
    counter: 0,
    device: 'remote',
  };
  const category = (id: string) =>
    received({
      version: 1,
      type: 'category',
      id,
      stamp,
      units: {
        name: { value: id },
        color: { value: '#123456' },
        archived: { value: false },
      },
    });
  await applySyncEvents(database, groupId, [category('z')]);
  const slots = () =>
    database.all('SELECT id, position FROM categories ORDER BY position');
  const before = await slots();
  const earlier = category('a');
  await database.exec(`CREATE TRIGGER reject_position BEFORE UPDATE OF position ON categories
    WHEN OLD.position < 0 BEGIN SELECT RAISE(ABORT, 'position write failed'); END`);
  await expect(applySyncEvents(database, groupId, [earlier])).rejects.toThrow(
    'position write failed',
  );
  expect(await slots()).toEqual(before);
  expect(
    await readSyncRecord(database, groupId, 'category', 'a'),
  ).toBeUndefined();
  await database.exec('DROP TRIGGER reject_position');
  await applySyncEvents(database, groupId, [earlier]);
  expect(
    (await listCategories(database, groupId)).slice(-2).map((item) => item.id),
  ).toEqual(['a', 'z']);
});

test('an event predating sharing cannot move a seeded category', async () => {
  await shareTrip();
  const groupId = split.groupId;
  const before = await listCategories(database, groupId);
  const { id } = before[3];
  const seeded = await readSyncRecord(database, groupId, 'category', id);
  await applySyncEvents(database, groupId, [
    received({
      version: 1,
      type: 'category',
      id,
      stamp: { ms: 0, counter: 0, device: 'remote' },
      units: { name: { value: 'Earlier' } },
    }),
  ]);
  expect(await listCategories(database, groupId)).toEqual(before);
  expect(await readSyncRecord(database, groupId, 'category', id)).toEqual(
    seeded,
  );
});

test('keeps this phone’s linked member present while retaining a remote removal stamp', async () => {
  await shareTrip();
  const [group] = await listGroups(database);
  const own = group.members.find(
    (member) => member.userId === identity.userId,
  )!;
  const stamp = {
    ms: (await latestStamp(database))!.ms + 1,
    counter: 0,
    device: 'remote',
  };
  await applySyncEvents(database, group.id, [
    received({
      version: 1,
      type: 'member',
      id: own.id,
      stamp,
      units: { removed: { value: true } },
    }),
  ]);
  expect((await listGroups(database))[0].members.at(-1)).toEqual(own);
  expect(
    await readSyncRecord(database, group.id, 'member', own.id),
  ).toMatchObject({
    record: { units: { removed: { value: true, stamp } } },
  });
});

test('writes in either shared group follow the same clock when the wall clock goes back', async () => {
  const clock = jest.spyOn(Date, 'now').mockReturnValue(1_000);
  try {
    await shareTrip();
    clock.mockReturnValue(2_000);
    const dinner = await save();
    clock.mockReturnValue(900);
    await createGroup(database, 'Other', identity);
    const [, other] = await listGroups(database);
    await shareGroup(database, { groupId: other.id, device: 'phone' });
    const [category] = await listCategories(database, other.id);
    const payer = other.members[0].id;
    await saveExpense(
      database,
      identity,
      { ...input, categoryId: category.id },
      undefined,
      {
        groupId: other.id,
        payerId: payer,
        participants: [payer],
      },
    );
    input.title = 'Supper';
    await save(dinner);
    const events = await listUnsentSyncEvents(database);
    expect(events.map(({ groupId }) => groupId)).toEqual([
      split.groupId,
      other.id,
      split.groupId,
    ]);
    const stamps = events.map(({ content }) => content.stamp);
    expect(stamps.map(({ ms }) => ms)).toEqual([2_000, 2_000, 2_000]);
    expect(stamps[1].counter).toBeGreaterThan(stamps[0].counter);
    expect(stamps[2].counter).toBe(stamps[1].counter + 1);
  } finally {
    clock.mockRestore();
  }
});

test('rejects a local event with unsupported money in the expense transaction', async () => {
  await shareTrip();
  input.currency = 'XYZ';
  await expect(save()).rejects.toThrow('Invalid local sync event');
  expect(await listExpenses(database)).toEqual([]);
  expect(await listUnsentSyncEvents(database)).toEqual([]);
});

test('importing a ledger cannot claim the personal space or its rows', async () => {
  // A successful signed lookup has already established the receiving device's identity.
  await database.run(
    'INSERT INTO device_identity (singleton, deviceId, registered) VALUES (1, ?, 1)',
    [randomUUID()],
  );
  const groupId = identity.personalSpaceId;
  const categories = await listCategories(database, groupId);
  const groups = await listGroups(database);
  const reserved = categories.find((category) => category.isUncategorized)!;
  const stamp = { ms: 1, counter: 0, device: 'phone' };
  const content: SyncSnapshot = {
    version: 1,
    eventVersion: 1,
    groupId,
    sequence: 0,
    uncategorized: reserved.id,
    records: [
      {
        type: 'group',
        id: groupId,
        created: stamp,
        seeded: true,
        units: { name: { value: 'Trip', stamp } },
      },
      {
        type: 'category',
        id: reserved.id,
        created: stamp,
        seeded: true,
        units: {
          name: { value: reserved.name, stamp },
          color: { value: reserved.color, stamp },
          archived: { value: false, stamp },
        },
      },
    ],
  };
  const imported = await database.transaction((tx) =>
    importSnapshot(tx, content, 1),
  );
  expect(imported).toBe(false);
  expect(await listGroups(database)).toEqual(groups);
  expect(await listCategories(database, groupId)).toEqual(categories);
});
