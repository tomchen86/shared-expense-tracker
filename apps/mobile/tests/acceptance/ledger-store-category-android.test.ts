import {
  ensureDefaultCategories,
  listCategories,
} from '../../src/categories/repository';
import { categoryForStore, saveExpense } from '../../src/ledger/expenses';
import { ensureLocalIdentity } from '../../src/shell/identity';
import { appMigrations } from '../../src/shell/migrations';
import { initializeDatabase, type Database } from '../../src/storage';
import { openNodeDatabase } from '../../src/storage/node';

// Runs on Android only: what ledger-store-category.test.ts says of the phone's expenses and the
// merchant list holds there too, and no model is asked. The stand-in for Apple's on-device model
// would choose a category, so that a lookup that reaches it shows.

const mockAsked: string[] = [];

jest.mock('../../src/ledger/on-device-model', () => ({
  chooseOnDevice: async (storeName: string) => {
    mockAsked.push(storeName);
    return 'Health';
  },
}));

let database: Database;

afterEach(() => database.close());

test("[LEDGER-520.1] [LEDGER-524.1] [LEDGER-526.1] on Android, answers with the last expense's category or the merchant's, and with none for any other store, asking no model", async () => {
  database = openNodeDatabase(':memory:');
  const identity = await initializeDatabase(
    database,
    appMigrations,
    false,
    async (tx) => {
      const local = await ensureLocalIdentity(tx);
      await ensureDefaultCategories(tx, local.personalSpaceId);
      return local;
    },
  );
  const space = identity.personalSpaceId;
  const categories = await listCategories(database, space);
  await saveExpense(database, identity, {
    title: 'Acme Cafe',
    amountMinor: 1000,
    currency: 'USD',
    date: '2026-10-30',
    categoryId: categories.find(({ name }) => name === 'Shopping')!.id,
  });

  const given: [string, string | undefined][] = [];
  for (const storeName of ['ACME CAFE', 'NETFLIX.COM', '阿明麵店']) {
    const id = await categoryForStore(database, storeName, space);
    const category = categories.find((listed) => listed.id === id);
    given.push([storeName, category ? category.name : id]);
  }

  expect({ given, asked: mockAsked }).toEqual({
    given: [
      ['ACME CAFE', 'Shopping'],
      ['NETFLIX.COM', 'Entertainment'],
      ['阿明麵店', undefined],
    ],
    asked: [],
  });
});
