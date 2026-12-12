import * as fs from 'node:fs';
import * as path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Alert } from 'react-native';
import { screen } from '@testing-library/react-native';
import { listGroups } from '../../src/groups';
import type { Database } from '../../src/storage';
import { makeReadOnlyCopy, shareGroup } from '../../src/sync';
import { snapshotRecords } from '../../src/sync/records';
import {
  CANNOT_USE_FILE,
  REPLACE,
  alertsShown,
  chooseFile,
  close,
  dataIn,
  edited,
  exportData,
  exportFrom,
  fileWith,
  fromBeforeCategoryIcons,
  importFile,
  newPhone,
  nextAlert,
  removePhones,
  resetPhones,
  rowsOf,
  startOn,
  writeData,
  writeSamsData,
  writeTaylorsData,
  type ExportFile,
  type Phone,
} from './backup-app';
import { addExpense, resetPhone } from './ledger-expense-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from './shell-appearance-app';
import { tapTab } from './shell-tabs-app';
import {
  AUTOMATIC,
  GAME,
  GIFT,
  HOTEL,
  NOTE,
  PLANE,
  RUNNER,
  TAG,
  TREX,
  chooseIcon,
  emojiOn,
  select,
  selectedFor,
} from './categories-icon-app';
import { MINUTE, PHONE } from './sync-app';

// Runs on iOS, on a development build, as backup-text.test.tsx does: each test starts the
// app on a phone of its own (backup-app), in Taipei at 2026-11-18 14:32. The export files
// come from the app's own Export Data, and the ones that cannot be imported are copies of
// those, edited as the SQLite databases they are (ADR-0020): a category's chosen icon is
// the column `icon` of its row in `categories`, and the icon unit of its stored record.
// Each edit changes one icon, and each test first reads the edit back from the file.

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () =>
    jest
      .requireActual<typeof import('./backup-app')>('./backup-app')
      .openPhoneDatabase(),
}));

jest.mock(
  '../../src/storage/expo-files',
  () =>
    jest.requireActual<typeof import('./backup-app')>('./backup-app')
      .phoneFiles,
);

// Not virtual, as in the expense form tests.
jest.mock('expo-localization', () => {
  const phone = () =>
    jest.requireActual<typeof import('./ledger-expense-app')>(
      './ledger-expense-app',
    );
  return {
    ...jest.requireActual<object>('expo-localization'),
    getLocales: () => phone().phoneLocales(),
    getCalendars: () => phone().phoneCalendars(),
    useLocales: () => phone().phoneLocales(),
    useCalendars: () => phone().phoneCalendars(),
  };
});

let phone: Phone;

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  resetPhones();
  resetPhone();
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
  phone = newPhone();
});

afterEach(async () => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  await removePhones();
});

// The export files

type Kept = { name: string; bytes: Buffer };
const kept = new Map<string, Kept>();

/** The export file `make` gives, exported once for the whole test file; each test gets a copy. */
async function copyOfExport(
  name: string,
  make: () => Promise<ExportFile>,
): Promise<string> {
  let held = kept.get(name);
  if (held === undefined) {
    const { file } = await make();
    held = { name: path.basename(file), bytes: fs.readFileSync(file) };
    kept.set(name, held);
  }
  return fileWith(held.name, held.bytes);
}

/**
 * An export file of Taylor's data, as the backup spec's Purpose describes it: the personal
 * categories Gym and the archived Travel, Brisbane with its category Flights, and the
 * archived group Tokyo. No category has a chosen icon, and no group is a shared ledger.
 */
const taylorsFile = () =>
  copyOfExport('taylor', async () => {
    const taylors = newPhone();
    await writeTaylorsData(taylors);
    return exportFrom(taylors);
  });

/** When Brisbane becomes a shared ledger: 2026-11-18 14:32 in Taipei, the backup tests' own time. */
const T = Date.parse('2026-11-18T06:32:00Z');
const iso = (ms: number) => new Date(ms).toISOString();

async function brisbaneIn(database: Database) {
  const group = (await listGroups(database)).find(
    (candidate) => candidate.name === 'Brisbane',
  );
  if (group === undefined) throw new Error('No group named Brisbane');
  return group.id;
}

/**
 * An export file of a phone on which Brisbane, with its category Flights, is a shared
 * ledger since T. With `copy`, Brisbane became a read-only copy a minute later.
 */
const ledgerFile = ({ copy = false } = {}) =>
  copyOfExport(copy ? 'copy' : 'ledger', async () => {
    const taylors = newPhone();
    jest.useFakeTimers();
    jest.setSystemTime(T);
    await writeData(
      taylors,
      {
        name: 'Taylor',
        groups: [{ name: 'Brisbane', members: ['Casey', 'Blake'] }],
        categories: [{ name: 'Flights', group: 'Brisbane' }],
      },
      async (database) => {
        await shareGroup(database, {
          groupId: await brisbaneIn(database),
          device: PHONE,
        });
      },
    );
    if (!copy) return exportFrom(taylors, iso(T + MINUTE));
    jest.setSystemTime(T + MINUTE);
    await writeData(taylors, {}, async (database) => {
      await makeReadOnlyCopy(database, await brisbaneIn(database), 'left');
    });
    return exportFrom(taylors, iso(T + 2 * MINUTE));
  });

// Reading a file, and importing it

/** What `sql` reads from the SQLite database `file`. */
function rowsIn(file: string, sql: string) {
  const database = new DatabaseSync(file, { readOnly: true });
  try {
    return database.prepare(sql).all();
  } finally {
    database.close();
  }
}

/** Picks `file` on a phone that holds Sam's data, and expects the app to refuse it and change nothing. */
async function expectCannotUse(file: string) {
  await writeSamsData(phone);
  const app = await startOn(phone);
  const before = dataIn(phone.database);

  await chooseFile(file);

  expect(await nextAlert(1)).toEqual(CANNOT_USE_FILE);
  await settle();
  expect(alertsShown()).toEqual([CANNOT_USE_FILE]);
  expect(dataIn(phone.database)).toEqual(before);
  expect(app.getPathname()).toBe('/settings');
  expect(screen.getByLabelText('Your name')).toHaveDisplayValue('Sam');
}

/** Picks `file` on a new phone, and expects the app to ask before it replaces the data. */
async function expectReplace(file: string) {
  await startOn(phone);

  await chooseFile(file);

  expect((await nextAlert(1))[0]).toBe(REPLACE);
}

/** Text as SQLite's `hex` writes it: its UTF-8 bytes in capital hexadecimal digits. */
const hexOf = (text: string) =>
  Buffer.from(text, 'utf8').toString('hex').toUpperCase();

/** `text` as an SQL value: each character by its code point, so that a NUL is kept. */
const sqlText = (text: string) =>
  text === ''
    ? "''"
    : `(${Array.from(text, (character) => `char(${character.codePointAt(0)})`).join(' || ')})`;

const NUL = '\u0000';

// A category's row

const GYM = "name = 'Gym'";
const FLIGHTS = "name = 'Flights'";
const ARCHIVED_TRAVEL = "name = 'Travel' AND isArchived = 1";
const TOKYOS_SHOPPING =
  "name = 'Shopping' AND spaceId = (SELECT id FROM groups WHERE name = 'Tokyo')";
const PERSONAL_UNCATEGORIZED =
  'isUncategorized = 1 AND spaceId = (SELECT personalSpaceId FROM local_identity)';

/** The names of a table's columns in the SQLite database `file`. */
const columnsOf = (file: string, table: string) =>
  (rowsIn(file, `PRAGMA table_info("${table}")`) as { name: string }[]).map(
    (column) => column.name,
  );

/** What the one category `which` picks holds as its chosen icon: its UTF-8 bytes, or null for none. */
const iconIn = (file: string, which: string) =>
  rowsIn(
    file,
    `SELECT CASE WHEN icon IS NULL THEN NULL ELSE hex(icon) END AS icon FROM categories WHERE ${which}`,
  );

/**
 * A copy of `file` in which the one category that `which`, an SQL condition, picks has
 * the chosen icon `icon`, or none for null; the edit is read back from the copy.
 */
function withIcon(file: string, which: string, icon: string | null) {
  expect(columnsOf(file, 'categories')).toContain('icon');
  const changed = edited(
    file,
    `UPDATE categories SET icon = ${icon === null ? 'NULL' : sqlText(icon)} WHERE ${which}`,
  );
  expect(iconIn(changed, which)).toEqual([
    { icon: icon === null ? null : hexOf(icon) },
  ]);
  return changed;
}

// A category's stored record

const IS_FLIGHTS = "id = (SELECT id FROM categories WHERE name = 'Flights')";

/** `text` as JSON writes a string, every character by its code unit, inside an SQL string. */
const jsonLiteral = (text: string) =>
  `"${Array.from(
    { length: text.length },
    (_unused, index) =>
      `\\u${text.charCodeAt(index).toString(16).padStart(4, '0')}`,
  ).join('')}"`;

/** An icon as JSON writes it: a string, null, or a number. */
const asJson = (icon: string | number | null) =>
  typeof icon === 'string' ? jsonLiteral(icon) : JSON.stringify(icon);

/**
 * SQL that gives the stored record of Flights the icon unit `icon`, with the stamp of its
 * name, in the record itself or, with `received`, in the received result beside it.
 */
function recordedIcon(icon: string | number | null, received = false) {
  const column = received ? 'state' : 'record';
  const at = received ? '$.record' : '$';
  return `UPDATE ${received ? 'sync_received' : 'sync_records'} SET ${column} = json_set(
      ${column}, '${at}.units.icon', json_object(
        'value', json('${asJson(icon)}'),
        'stamp', json(json_extract(${column}, '${at}.units.name.stamp'))))
    WHERE type = 'category' AND ${IS_FLIGHTS}`;
}

/** SQL that keeps a received result beside Flights's record (SYNC-351.1): its record as it is. */
const RECEIVED_BESIDE_FLIGHTS = `INSERT OR REPLACE INTO sync_received (groupId, type, id, state)
  SELECT groupId, type, id, json_object(
    'record', json(record),
    'created', json(created),
    'seeded', json(CASE seeded WHEN 1 THEN 'true' ELSE 'false' END))
  FROM sync_records WHERE type = 'category' AND ${IS_FLIGHTS}`;

type Units = { icon?: { value: unknown; stamp: unknown }; name?: object };

/** The ID of a category record that no category has. */
const EXTRA = 'c0000000-0000-4000-8000-0000000000aa';
const FLIGHTS_ID = "(SELECT id FROM categories WHERE name = 'Flights')";

/**
 * SQL that adds to the file a copy of Flights's record under the ID EXTRA, with the icon
 * unit `icon`. `type`, an SQL expression, is the record type the row gives beside the ID.
 */
const extraCategoryRecord = (icon: string, type = "'category'") =>
  `INSERT INTO sync_records (groupId, type, id, created, record, seeded)
    SELECT groupId, ${type}, '${EXTRA}', created,
      json_set(replace(record, ${FLIGHTS_ID}, '${EXTRA}'), '$.units.icon', json_object(
        'value', json('${asJson(icon)}'),
        'stamp', json(json_extract(record, '$.units.name.stamp')))),
      seeded
    FROM sync_records WHERE type = 'category' AND ${IS_FLIGHTS}`;

/** The file's records under the ID EXTRA: the row's type, the type and ID the JSON writes, and the icon. */
const extraRecordsIn = (file: string) =>
  (
    rowsIn(
      file,
      `SELECT type, record FROM sync_records WHERE id = '${EXTRA}'`,
    ) as { type: string; record: string }[]
  ).map(({ type, record }) => {
    const json = JSON.parse(record) as {
      type?: string;
      id?: string;
      units: Units;
    };
    return [type, json.type, json.id, json.units.icon?.value];
  });

/** The icon unit of Flights's stored record, and of the received result beside it. */
function recordedIconsIn(file: string) {
  const [stored] = rowsIn(
    file,
    `SELECT record FROM sync_records WHERE type = 'category' AND ${IS_FLIGHTS}`,
  ) as { record: string }[];
  const [received] = rowsIn(
    file,
    `SELECT state FROM sync_received WHERE type = 'category' AND ${IS_FLIGHTS}`,
  ) as { state: string }[];
  const unitsOf = (record: { units: Units } | undefined) => record?.units.icon;
  return {
    recorded: unitsOf(JSON.parse(stored.record) as { units: Units })?.value,
    received:
      received === undefined
        ? undefined
        : unitsOf(
            (JSON.parse(received.state) as { record: { units: Units } }).record,
          )?.value,
  };
}

// BACKUP-56.1: a chosen icon against the rules

test.each([
  ['followed by NUL', `${GAME}${NUL}`],
  ['followed by a line feed', `${GAME}\n`],
  ['followed by a tab', `${GAME}\t`],
  ['followed by DEL', `${GAME}\u007f`],
  ['followed by U+0085', `${GAME}\u0085`],
  ['after NUL', `${NUL}${GAME}`],
  ['that is an empty text', ''],
])(
  '[BACKUP-56.1] writes nothing and says the file cannot be used for a chosen icon %s',
  async (_what, icon) => {
    const file = withIcon(await taylorsFile(), GYM, icon);

    await expectCannotUse(file);
  },
);

test.each([
  ['a group’s category', FLIGHTS],
  ['an archived category', ARCHIVED_TRAVEL],
  ['a category of an archived group', TOKYOS_SHOPPING],
])(
  '[BACKUP-56.1] writes nothing and says the file cannot be used for such an icon on %s',
  async (_whose, which) => {
    const file = withIcon(await taylorsFile(), which, `${PLANE}${NUL}`);

    await expectCannotUse(file);
  },
);

test.each([
  ['a shared ledger', false],
  ['a read-only copy', true],
])(
  '[BACKUP-56.1] writes nothing and says the file cannot be used for such an icon on a category of %s, whose record holds no icon',
  async (_whose, copy) => {
    const file = withIcon(
      await ledgerFile({ copy }),
      FLIGHTS,
      `${PLANE}${NUL}`,
    );
    expect(recordedIconsIn(file).recorded).toBeUndefined();

    await expectCannotUse(file);
  },
);

test.each<[string, string | null]>([
  ['no chosen icon', null],
  ['an icon the app offers', GAME],
  ['an emoji the app does not offer', TREX],
  ['a text that is no emoji', 'abc'],
])('[BACKUP-56.1] asks to replace for a file with %s', async (_what, icon) => {
  const file = withIcon(await taylorsFile(), GYM, icon);

  await expectReplace(file);
});

test.each([
  ['followed by NUL', `${PLANE}${NUL}`],
  ['that is an empty text', ''],
  ['followed by an unpaired surrogate', `${PLANE}\uD83C`],
])(
  '[BACKUP-56.1] writes nothing and says the file cannot be used for a stored record whose icon is one %s',
  async (_what, icon) => {
    const file = edited(await ledgerFile(), recordedIcon(icon));
    expect(recordedIconsIn(file).recorded).toBe(icon);

    await expectCannotUse(file);
  },
);

test('[BACKUP-56.1] writes nothing and says the file cannot be used for such an icon in the received result beside a record', async () => {
  const file = edited(
    await ledgerFile(),
    `${recordedIcon(PLANE)};
     ${RECEIVED_BESIDE_FLIGHTS};
     ${recordedIcon(`${PLANE}${NUL}`, true)}`,
  );
  expect(recordedIconsIn(file)).toEqual({
    recorded: PLANE,
    received: `${PLANE}${NUL}`,
  });

  await expectCannotUse(file);
});

test('[BACKUP-56.1] writes nothing and says the file cannot be used for such an icon in a record a read-only copy stores', async () => {
  const file = edited(
    await ledgerFile({ copy: true }),
    recordedIcon(`${PLANE}${NUL}`),
  );
  expect(recordedIconsIn(file).recorded).toBe(`${PLANE}${NUL}`);

  await expectCannotUse(file);
});

test('[BACKUP-56.1] writes nothing and says the file cannot be used for such an icon in a category record that no category matches', async () => {
  const file = edited(
    await ledgerFile(),
    extraCategoryRecord(`${PLANE}${NUL}`),
  );
  expect(extraRecordsIn(file)).toEqual([
    ['category', 'category', EXTRA, `${PLANE}${NUL}`],
  ]);

  await expectCannotUse(file);
});

test("[BACKUP-56.1] writes nothing and says the file cannot be used for such an icon in a record whose row says member and whose JSON is a category's", async () => {
  const file = edited(
    await ledgerFile(),
    extraCategoryRecord(`${PLANE}${NUL}`, "'member'"),
  );
  expect(extraRecordsIn(file)).toEqual([
    ['member', 'category', EXTRA, `${PLANE}${NUL}`],
  ]);

  await expectCannotUse(file);
});

test('[BACKUP-56.1] writes nothing and says the file cannot be used for such an icon in a record whose row says category and whose JSON says member', async () => {
  const file = edited(
    await ledgerFile(),
    `${recordedIcon(`${PLANE}${NUL}`)};
     UPDATE sync_records SET record = json_set(record, '$.type', 'member')
       WHERE type = 'category' AND ${IS_FLIGHTS}`,
  );
  expect(recordedIconsIn(file).recorded).toBe(`${PLANE}${NUL}`);
  expect(
    rowsIn(
      file,
      `SELECT type, json_extract(record, '$.type') AS json FROM sync_records WHERE ${IS_FLIGHTS}`,
    ),
  ).toEqual([{ type: 'category', json: 'member' }]);

  await expectCannotUse(file);
});

test('[BACKUP-56.1] asks to replace for a file with a category record that no category matches, whose icon is one the app offers', async () => {
  const file = edited(await ledgerFile(), extraCategoryRecord(PLANE));
  expect(extraRecordsIn(file)).toEqual([
    ['category', 'category', EXTRA, PLANE],
  ]);

  await expectReplace(file);
});

test.each<[string, string | number | null]>([
  ['an icon the app offers', PLANE],
  ['an emoji the app does not offer', TREX],
  ['none', null],
  ['the number 7, which is no text', 7],
])(
  '[BACKUP-56.1] asks to replace for a file whose stored record has an icon that is %s',
  async (_what, icon) => {
    const file = edited(await ledgerFile(), recordedIcon(icon));
    expect(recordedIconsIn(file).recorded).toBe(icon);

    await expectReplace(file);
  },
);

// BACKUP-57.1: the icons an export carries

/** The ID of the group named `name` on `on`. */
const groupOn = (on: Phone, name: string) =>
  rowsOf<{ id: string; name: string }>(dataIn(on.database), 'groups').find(
    (group) => group.name === name,
  )!.id;

test('[BACKUP-57.1] brings each category’s chosen icon to the phone an export file is imported on', async () => {
  const source = newPhone();
  await writeTaylorsData(source);
  const brisbane = groupOn(source, 'Brisbane');
  const app = await startOn(source, { url: '/' });
  await chooseIcon('Gym', select(GAME));
  await chooseIcon('Flights', select(PLANE), brisbane);
  await tapTab('Settings');
  const { copy } = await exportData();
  await close(app);
  await startOn(phone);

  await importFile(copy);

  expect(await selectedFor('Gym')).toEqual([select(GAME)]);
  expect(await selectedFor('Flights', brisbane)).toEqual([select(PLANE)]);
  expect(await selectedFor('Shopping')).toEqual([AUTOMATIC]);
});

test('[BACKUP-57.1] replaces the phone’s own chosen icons with the file’s, which may be none', async () => {
  const file = await taylorsFile();
  await writeTaylorsData(phone);
  await startOn(phone, { url: '/' });
  await chooseIcon('Gym', select(NOTE));
  await chooseIcon('Shopping', select(HOTEL));
  expect(await selectedFor('Gym')).toEqual([select(NOTE)]);
  await tapTab('Settings');

  await importFile(file);

  expect(await selectedFor('Gym')).toEqual([AUTOMATIC]);
  expect(await selectedFor('Shopping')).toEqual([AUTOMATIC]);
});

// BACKUP-18.1: a file from before categories had a chosen icon

test('[BACKUP-18.1] [CATEGORIES-68.2] imports a file exported before categories had a chosen icon, with no chosen icon on its categories', async () => {
  const file = await taylorsFile();
  await startOn(phone);

  await importFile(await fromBeforeCategoryIcons(file));

  expect(await selectedFor('Gym')).toEqual([AUTOMATIC]);
  expect(await selectedFor('Flights', groupOn(phone, 'Brisbane'))).toEqual([
    AUTOMATIC,
  ]);
  await addExpense({ title: 'Squat rack', category: 'Gym' });
  expect(emojiOn('Squat rack')).toEqual([RUNNER]);
});

// CATEGORIES-64.1 and CATEGORIES-65.1: icons only a file can give

test('[CATEGORIES-64.1] draws the emoji of its name for Uncategorized, whatever icon an imported file gives it', async () => {
  const file = withIcon(
    withIcon(await taylorsFile(), PERSONAL_UNCATEGORIZED, GIFT),
    GYM,
    GAME,
  );
  await startOn(phone);

  await importFile(file);
  await addExpense({ title: 'Squat rack', category: 'Gym' });
  await addExpense({ title: 'Snack', category: 'Uncategorized' });

  // The file's icons are the phone's: Gym's is drawn.
  expect(emojiOn('Squat rack')).toEqual([GAME]);
  expect(emojiOn('Snack')).toEqual([TAG]);
});

test('[CATEGORIES-65.1] [BACKUP-57.1] keeps an imported icon the app does not offer, draws the emoji of the name, and exports the icon again', async () => {
  const file = withIcon(await taylorsFile(), GYM, TREX);
  await startOn(phone);

  await importFile(file);
  await addExpense({ title: 'Squat rack', category: 'Gym' });

  expect(emojiOn('Squat rack')).toEqual([RUNNER]);
  expect(await selectedFor('Gym')).toEqual([]);
  await tapTab('Settings');
  const { copy } = await exportData();
  expect(iconIn(copy, GYM)).toEqual([{ icon: hexOf(TREX) }]);
});

// SYNC-473.1: an icon the app does not offer, when its group becomes a shared ledger

test('[SYNC-473.1] gives the icon unit to a category whose chosen icon the app does not offer, when its group becomes a shared ledger', async () => {
  const file = withIcon(await taylorsFile(), FLIGHTS, TREX);
  const app = await startOn(phone);
  await importFile(file);
  await close(app);

  let flights: Record<string, { value: unknown; stamp: unknown }> = {};
  jest.setSystemTime(T);
  await writeData(phone, {}, async (database) => {
    const brisbane = await brisbaneIn(database);
    await shareGroup(database, { groupId: brisbane, device: PHONE });
    const records = await snapshotRecords(database, brisbane);
    const found = records.find(
      (record) =>
        record.type === 'category' && record.units.name?.value === 'Flights',
    );
    flights = { ...found?.units } as typeof flights;
  });

  expect(Object.keys(flights).sort()).toEqual([
    'archived',
    'color',
    'icon',
    'name',
  ]);
  expect(flights.icon).toEqual({ value: TREX, stamp: flights.name.stamp });
});
