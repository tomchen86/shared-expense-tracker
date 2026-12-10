import type { SyncStamp } from '@shared-expense/domain';
import {
  ensureDefaultCategories,
  listCategories,
} from '../categories/repository';
import { addGroupMember, createGroup, listGroups } from '../groups';
import { listExpenses, saveExpense } from '../ledger/expenses';
import { ensureLocalIdentity, type LocalIdentity } from '../shell/identity';
import { appMigrations } from '../shell/migrations';
import { initializeDatabase, type Database } from '../storage';
import { openNodeDatabase } from '../storage/node';
import { listUnsentSyncEvents, shareGroup } from '.';
import { readSyncRecord, writeStoreEvent } from './records';
import { takeUploadedStamps } from './stamps';

// Two unsent events of one expense can share a stamp: the event of an old save and the
// store kept with that save's stamp. Renaming one takes only its own units along.

let database: Database;
let identity: LocalIdentity;
let groupId: string;
let expenseId: string;
const STORE = { name: 'Cafe', address: null, latitude: null, longitude: null };
const at = (ms: number): SyncStamp => ({ ms, counter: 0, device: 'phone-a' });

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
  groupId = group.id;
  await addGroupMember(database, groupId, 'Casey');
  const [{ members }] = await listGroups(database);
  const [category] = await listCategories(database, groupId);
  await shareGroup(database, { groupId, device: 'phone-a' });
  await saveExpense(
    database,
    identity,
    {
      title: 'Dinner',
      amountMinor: 1000,
      currency: 'USD',
      date: '2026-10-30',
      categoryId: category.id,
    },
    undefined,
    { groupId, payerId: members[0].id, participants: [members[0].id] },
  );
  [{ id: expenseId }] = await listExpenses(database, groupId);
  // The store's event at the stamp of the expense's first event, still unsent.
  const [first] = await listUnsentSyncEvents(database);
  await database.transaction((tx) =>
    writeStoreEvent(
      tx,
      { groupId, device: 'phone-a' },
      expenseId,
      STORE,
      first.content.stamp,
    ),
  );
});
afterEach(async () => database.close());

async function renameTo(stamps: (SyncStamp | undefined)[]) {
  const events = await listUnsentSyncEvents(database);
  await database.transaction((tx) =>
    takeUploadedStamps(
      tx,
      groupId,
      new Map(
        events.flatMap((event, index) =>
          stamps[index] ? [[event.id, stamps[index]] as const] : [],
        ),
      ),
    ),
  );
  const stored = (await database.transaction((tx) =>
    readSyncRecord(tx, groupId, 'expense', expenseId),
  ))!;
  const units = stored.record.units as Record<string, { stamp: SyncStamp }>;
  return {
    title: units.title.stamp,
    store: units.store.stamp,
    created: stored.created,
    events: (await listUnsentSyncEvents(database)).map(
      (event) => event.content.stamp,
    ),
  };
}

test('renaming only the store event moves only the store unit', async () => {
  const [first] = await listUnsentSyncEvents(database);
  const old = first.content.stamp;
  expect(await renameTo([undefined, at(9)])).toEqual({
    title: old,
    store: at(9),
    created: old,
    events: [old, at(9)],
  });
});

test('renaming both events gives each its own units and the first the creation', async () => {
  expect(await renameTo([at(7), at(9)])).toEqual({
    title: at(7),
    store: at(9),
    created: at(7),
    events: [at(7), at(9)],
  });
});
