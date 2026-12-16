import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CREATE_EXPORT_TABLE, EXPORT_TABLE } from '../../src/backup/export';
import { importData, readExportFile } from '../../src/backup/import';
import { listCategories, readOpened } from '../../src/categories/repository';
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

const FLIGHTS = 'c0000000-0000-4000-8000-000000000001';
const PLANE = '\u2708\uFE0F';

/** A category's unit as a stored record writes it. */
const unit = (value: unknown) => JSON.stringify({ value, stamp });

/**
 * An export file whose one shared ledger has the category Flights, with the plane as its
 * chosen icon, and stores `record` as the category's record.
 */
async function exportWithCategoryRecord(record: string) {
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
      `INSERT INTO categories (id, name, color, isDefault, position, spaceId, icon)
       VALUES (?, 'Flights', '#00ACC1', 0, 1, ?, ?)`,
      [FLIGHTS, GROUP, PLANE],
    );
    await file.run(
      `INSERT INTO sync_records (groupId, type, id, created, record)
       VALUES (?, 'category', ?, ?, ?)`,
      [GROUP, FLIGHTS, JSON.stringify(stamp), record],
    );
    await file.exec(
      `${CREATE_EXPORT_TABLE}; INSERT INTO ${EXPORT_TABLE} VALUES (0)`,
    );
  } finally {
    await file.close();
  }
}

/** Flights's record, with `icon` as the JSON text of its icon unit. */
const flightsRecord = (icon: string) =>
  `{"type":"category","id":"${FLIGHTS}","units":{"name":${unit('Flights')},` +
  `"color":${unit('#00ACC1')},"archived":${unit(false)},"icon":${icon}}}`;

/** More IDs than one call takes as arguments. */
/** What a form that opens on Flights reads of its icon. */
async function flightsOpenedIcon() {
  const { icon, iconStamp } = await readOpened(phone, {
    id: FLIGHTS,
    name: 'Flights',
    color: '#43A047',
  });
  return { icon, iconStamp };
}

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

// The import reads a record as JSON.parse does, which takes the last of a key written
// twice. SQLite's JSON functions take the first, so a read of the stamp with them would
// meet "bad" here.
test('lists the categories of an imported file whose category record writes the stamp of its icon unit twice, and opens a form on the stamp the import judged', async () => {
  await exportWithCategoryRecord(
    flightsRecord(
      `{"value":${JSON.stringify(PLANE)},"stamp":"bad","stamp":${JSON.stringify(stamp)}}`,
    ),
  );
  await expect(readExportFile(phone, path)).resolves.toMatchObject({
    groups: 1,
  });
  await importData(phone, path, phone.transaction);

  expect(await listCategories(phone, GROUP)).toMatchObject([
    { id: FLIGHTS, name: 'Flights', icon: PLANE },
  ]);
  expect(await listCategories(phone)).toHaveLength(1);
  expect(await flightsOpenedIcon()).toEqual({
    icon: PLANE,
    iconStamp: stamp,
  });
});

test.each([
  ['is no JSON', 'not JSON'],
  ['is JSON5', `{type:"category","id":"${FLIGHTS}"}`],
  ['is JSON before NUL and more', `${flightsRecord('null')}\u0000x`],
])('refuses a file whose category record %s', async (_, record) => {
  await exportWithCategoryRecord(record);
  await expect(readExportFile(phone, path)).rejects.toThrow(
    'The file cannot be used',
  );
});

test.each([
  ['is the JSON null', 'null'],
  ['is a JSON text', '"units"'],
  ['has no units', `{"type":"category","id":"${FLIGHTS}"}`],
  ['has null for its units', '{"units":null}'],
  ['has null for its icon unit', flightsRecord('null')],
  ['has a text for its icon unit', flightsRecord('"plane"')],
  ['has an icon unit without a stamp', flightsRecord('{"value":null}')],
])(
  'lists the categories of an imported file whose category record %s, and opens a form with no stamp for the icon',
  async (_, record) => {
    await exportWithCategoryRecord(record);
    await expect(readExportFile(phone, path)).resolves.toMatchObject({
      groups: 1,
    });
    await importData(phone, path, phone.transaction);

    const [flights, ...others] = await listCategories(phone);
    expect(others).toEqual([]);
    expect(flights).toMatchObject({ id: FLIGHTS, icon: PLANE });
    expect(await flightsOpenedIcon()).toEqual({ icon: PLANE });
  },
);
