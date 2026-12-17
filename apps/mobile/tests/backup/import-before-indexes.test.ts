import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CREATE_EXPORT_TABLE, EXPORT_TABLE } from '../../src/backup/export';
import { importData, readExportFile } from '../../src/backup/import';
import { listCategories } from '../../src/categories/repository';
import { listExpenses, saveExpense } from '../../src/ledger/expenses';
import { expenseIndexMigration } from '../../src/ledger/migrations';
import { ensureLocalIdentity } from '../../src/shell/identity';
import { appMigrations } from '../../src/shell/migrations';
import {
  initializeDatabase,
  type Database,
  type SqlExecutor,
} from '../../src/storage';
import { openNodeDatabase } from '../../src/storage/node';
import { seedCategoriesBeforeTemplates } from '../categories/seed-before-templates';

// An export file of the version before the expenses had their indexes (ADR-0053), which the
// import checks against the tables and indexes the migrations make (BACKUP-18.1, BACKUP-24.1).

jest.mock('../../src/storage/expo-files', () => ({
  openDatabaseFile: (path: string) =>
    jest
      .requireActual<typeof import('../../src/storage/node')>(
        '../../src/storage/node',
      )
      .openNodeDatabase(path),
}));

let directory: string;
let path: string;
let phone: Database;

beforeEach(async () => {
  directory = mkdtempSync(join(tmpdir(), 'import-before-indexes-'));
  path = join(directory, 'export.sqlite');
  phone = openNodeDatabase(':memory:');
  await initializeDatabase(phone, appMigrations, false, ensureLocalIdentity);
});

afterEach(async () => {
  await phone.close();
  rmSync(directory, { recursive: true, force: true });
});

const indexesOfExpenses = async (database: SqlExecutor) =>
  (
    await database.all<{ name: string }>(
      `SELECT name FROM sqlite_master
       WHERE type = 'index' AND tbl_name = 'expenses' AND sql IS NOT NULL ORDER BY name`,
    )
  ).map(({ name }) => name);

const INDEXES = ['expenses_by_date', 'expenses_by_space', 'expenses_in_trash'];

test('upgrades an export file from before the indexes of expenses, gives it them, and imports its expenses', async () => {
  const file = openNodeDatabase(path);
  try {
    const identity = await initializeDatabase(
      file,
      // The migrations an app before the indexes had: those that came before them.
      appMigrations.slice(0, appMigrations.indexOf(expenseIndexMigration)),
      false,
      async (transaction) => {
        const you = await ensureLocalIdentity(transaction);
        await seedCategoriesBeforeTemplates(transaction, you.personalSpaceId);
        return you;
      },
    );
    const [category] = await listCategories(file, identity.personalSpaceId);
    await saveExpense(file, identity, {
      title: 'Lunch',
      amountMinor: 1250,
      currency: 'USD',
      date: '2026-11-18',
      categoryId: category.id,
    });
    await file.exec(
      `${CREATE_EXPORT_TABLE}; INSERT INTO ${EXPORT_TABLE} VALUES (0)`,
    );
    expect(await indexesOfExpenses(file)).toEqual([]);
  } finally {
    await file.close();
  }

  await expect(readExportFile(phone, path)).resolves.toMatchObject({
    expenses: 1,
  });
  const upgraded = openNodeDatabase(path, { readOnly: true });
  try {
    expect(await indexesOfExpenses(upgraded)).toEqual(INDEXES);
  } finally {
    await upgraded.close();
  }

  await importData(phone, path, phone.transaction);
  expect((await listExpenses(phone)).map(({ title }) => title)).toEqual([
    'Lunch',
  ]);
  expect(await indexesOfExpenses(phone)).toEqual(INDEXES);
});
