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

// The import reads the bytes of a row's texts in one value, one text after another. These
// tests are about the seam between two texts of a row, which the acceptance tests of the
// UTF-8 rule, each of which alters one text, do not reach.

let directory: string;
let path: string;
let phone: Database;

beforeEach(async () => {
  directory = mkdtempSync(join(tmpdir(), 'import-text-bytes-'));
  path = join(directory, 'export.sqlite');
  phone = openNodeDatabase(':memory:');
  await initializeDatabase(phone, appMigrations, false, ensureLocalIdentity);
});

afterEach(async () => {
  await phone.close();
  rmSync(directory, { recursive: true, force: true });
});

/**
 * An export file with one join request, whose secret and group name, two text columns
 * next to each other, are the bytes given as hexadecimal digits.
 */
async function exportWithRequest(secret: string, groupName: string) {
  const file = openNodeDatabase(path);
  try {
    await initializeDatabase(file, appMigrations, false, ensureLocalIdentity);
    await file.exec(
      `INSERT INTO join_requests (code, secret, groupName, name)
         VALUES ('code', CAST(X'${secret}' AS TEXT), CAST(X'${groupName}' AS TEXT), 'Taylor');
       ${CREATE_EXPORT_TABLE}; INSERT INTO ${EXPORT_TABLE} VALUES (0)`,
    );
    expect(
      await file.all(
        `SELECT typeof(secret) AS secret, typeof(groupName) AS groupName,
           hex(secret || groupName) AS both FROM join_requests`,
      ),
    ).toEqual([
      { secret: 'text', groupName: 'text', both: `${secret}${groupName}` },
    ]);
  } finally {
    await file.close();
  }
}

const hexOf = (text: string) =>
  Buffer.from(text, 'utf8').toString('hex').toUpperCase();

test('takes a file whose join request holds two texts that are UTF-8', async () => {
  await exportWithRequest(hexOf('k中'), hexOf('Tokyo'));

  await expect(readExportFile(phone, path)).resolves.toMatchObject({
    groups: 0,
  });
});

test('refuses a file in which one text ends inside a character and the next text of the row begins with the bytes that would end it', async () => {
  // E4 B8 AD is one character; neither E4 B8 nor AD is one.
  expect(hexOf('k中')).toBe('6BE4B8AD');
  await exportWithRequest('6BE4B8', `AD${hexOf('Tokyo')}`);

  await expect(readExportFile(phone, path)).rejects.toThrow(
    'The file cannot be used',
  );
});

test.each([
  ['the first text of the row', 'FF', hexOf('Tokyo')],
  ['the last text of the row that holds one', hexOf('k'), 'FF'],
])(
  'refuses a file in which %s is a byte that begins no character',
  async (_which, secret, groupName) => {
    await exportWithRequest(secret, groupName);

    await expect(readExportFile(phone, path)).rejects.toThrow(
      'The file cannot be used',
    );
  },
);

test('takes a file in which a text is empty and the texts around it are UTF-8', async () => {
  await exportWithRequest('', hexOf('東京'));

  await expect(readExportFile(phone, path)).resolves.toMatchObject({
    groups: 0,
  });
});
