import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CREATE_EXPORT_TABLE, EXPORT_TABLE } from '../../src/backup/export';
import { readExportFile } from '../../src/backup/import';
import { ensureLocalIdentity } from '../../src/shell/identity';
import { appMigrations } from '../../src/shell/migrations';
import { initializeDatabase, type Database } from '../../src/storage';
import { openNodeDatabase } from '../../src/storage/node';

jest.mock('../../src/storage/expo-files', () => ({
  openDatabaseFile: (path: string) =>
    jest
      .requireActual<typeof import('../../src/storage/node')>(
        '../../src/storage/node',
      )
      .openNodeDatabase(path),
}));

const GROUP = 'a0000000-0000-4000-8000-000000000001';
const stamp = { ms: 1_000, counter: 0, device: 'phone-b' };
let directory: string;
let path: string;
let phone: Database;

/** An export file whose one shared ledger stores one "not a duplicate" record. */
async function exportStoring({
  expenses,
  created = JSON.stringify(stamp),
}: {
  expenses: string[];
  created?: string;
}) {
  const file = openNodeDatabase(path);
  try {
    await initializeDatabase(file, appMigrations, false, ensureLocalIdentity);
    await file.run('INSERT INTO groups (id, name, position) VALUES (?, ?, 0)', [
      GROUP,
      'Brisbane',
    ]);
    await file.run('INSERT INTO sync_groups (groupId, device) VALUES (?, ?)', [
      GROUP,
      stamp.device,
    ]);
    await file.run(
      `INSERT INTO sync_records (groupId, type, id, created, record)
       VALUES (?, 'distinct', 'pair', ?, ?)`,
      [
        GROUP,
        created,
        JSON.stringify({
          type: 'distinct',
          id: 'pair',
          units: { expenses: { value: expenses, stamp } },
        }),
      ],
    );
    await file.exec(
      `${CREATE_EXPORT_TABLE}; INSERT INTO ${EXPORT_TABLE} VALUES (0)`,
    );
  } finally {
    await file.close();
  }
}

/** More IDs than one call takes as arguments. */
const manyIds = () => Array.from({ length: 130_000 }, (_, at) => `e${at}`);

beforeEach(async () => {
  directory = mkdtempSync(join(tmpdir(), 'import-stored-records-'));
  path = join(directory, 'export.sqlite');
  phone = openNodeDatabase(':memory:');
  await initializeDatabase(phone, appMigrations, false, ensureLocalIdentity);
});

afterEach(async () => {
  await phone.close();
  rmSync(directory, { recursive: true, force: true });
});

test('takes a file whose stored record holds a unit of 130,000 IDs', async () => {
  await exportStoring({ expenses: manyIds() });
  await expect(readExportFile(phone, path)).resolves.toMatchObject({
    groups: 1,
  });
});

test('refuses a file whose stored record holds a wrong ID after 130,000 others', async () => {
  await exportStoring({ expenses: [...manyIds(), 'bad id'] });
  await expect(readExportFile(phone, path)).rejects.toThrow(
    'The file cannot be used',
  );
});

test.each(['soon', JSON.stringify(stamp).slice(0, 10)])(
  'refuses a file whose stored record has the creation stamp %s, which is no JSON',
  async (created) => {
    await exportStoring({ expenses: ['e1', 'e2'], created });
    await expect(readExportFile(phone, path)).rejects.toThrow(
      'The file cannot be used',
    );
  },
);

test('takes the same file with a creation stamp that is one', async () => {
  await exportStoring({ expenses: ['e1', 'e2'] });
  await expect(readExportFile(phone, path)).resolves.toMatchObject({
    groups: 1,
  });
});
