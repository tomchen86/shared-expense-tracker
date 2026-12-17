import { DatabaseSync } from 'node:sqlite';
import { Alert } from 'react-native';
import { screen, waitFor } from '@testing-library/react-native';
import { listGroups, renameGroup } from '../../src/groups';
import { saveExpense } from '../../src/ledger/expenses';
import { appMigrations } from '../../src/shell';
import {
  CANNOT_USE_FILE,
  IMPORT_FAILED,
  NEWER_FILE,
  REPLACE,
  alertsShown,
  allowWrites,
  answerPicker,
  appState,
  asHeldIn,
  chooseFile,
  close,
  copyOf,
  damagedInTheMiddle,
  dataIn,
  dataRow,
  edited,
  exportData,
  exportFrom,
  failWritesAfter,
  filePicker,
  fileWith,
  firstHalfOf,
  fromANewerVersion,
  fromBeforeChartTypes,
  fromBeforeMemberOrder,
  goOffline,
  importFile,
  lastAlertButtons,
  newPhone,
  nextAlert,
  openPicker,
  pickerOpened,
  pressAlertButton,
  pressRow,
  removePhones,
  replaceMessage,
  resetPhones,
  rowsOf,
  startOn,
  tablesIn,
  taylorsExport,
  temporaryFiles,
  upgraded,
  withADifferentMigration,
  withAnExportTimeThatIsNoTime,
  withoutAnExportTime,
  writeData,
  writeSamsData,
  type Phone,
} from './backup-app';
import { openCategories } from './categories-icon-app';
import { rowsIn } from './backup-stored-json-app';
import { openGroup } from './group-details-app';
import {
  OLDER,
  deletedLines,
  deletedTitles,
  expectDeleted,
  olderRow,
  openDeletedExpenses,
  pressOlder,
} from './ledger-trash-app';
import { cardNames } from './groups-app';
import {
  editExpense,
  editCategory,
  addCategory,
  deleteCategory,
  resetPhone,
  setAppLanguage,
  setPhoneLanguage,
} from './ledger-expense-app';
import { cardTitles, expensesRoot } from './ledger-expense-list-app';
import { chooseSort, expectSort } from './ledger-list-find-app';
import {
  SAVE_FILTER,
  capsuleOf,
  capsuleRow,
  hasSavedSection,
  pressInFilters,
  savedFilters,
  setAmounts,
  typeAmount,
  watchPrompts,
} from './ledger-list-filter-app';
import {
  closeFilters,
  leaveAndComeBack,
  expectPeriod,
  openFilters,
  periodName,
  pressPreviousPeriod,
} from './ledger-list-period-app';
import {
  appAppearance,
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from './shell-appearance-app';
import {
  navigationBarTitles,
  selectedTab,
  tab,
  tapTab,
} from './shell-tabs-app';

// Runs on iOS, on a development build, as every test that starts the whole app does.
// Each test starts the app on a phone of its own (backup-app), in Taipei at
// 2026-11-18 14:32 unless it says otherwise, in a region whose currency is USD. The
// export files come from the app's own Export Data; the ones that cannot be imported
// are copies of those, cut, overwritten, or edited as the SQLite databases they are
// (ADR-0020).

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
  jest.restoreAllMocks();
  await removePhones();
});

/** Starts the app on a phone that holds Sam's data. */
async function startWithSamsData(url?: string) {
  await writeSamsData(phone);
  return startOn(phone, { url });
}

const nameField = () => screen.getByLabelText('Your name');

/** Sam's phone is as it was: the same data, on the Settings root, with Sam's name. */
function expectNothingChanged(
  app: { getPathname: () => string },
  before: ReturnType<typeof dataIn>,
) {
  expect(dataIn(phone.database)).toEqual(before);
  expect(app.getPathname()).toBe('/settings');
  expect(nameField()).toHaveDisplayValue('Sam');
}

const TAYLORS_EXPORT_TIME = 'Nov 18, 2026 at 2:32 PM';

test('[BACKUP-10.1] opens the file picker when Import Data is pressed', async () => {
  await startOn(phone);

  await openPicker();

  expect(pickerOpened()).toBe(1);
  expect(alertsShown()).toEqual([]);
});

test('[BACKUP-10.1] does nothing when the user cancels in the file picker', async () => {
  const app = await startWithSamsData();
  const before = dataIn(phone.database);

  await chooseFile(undefined);

  expect(alertsShown()).toEqual([]);
  expectNothingChanged(app, before);
});

test('[BACKUP-26.1] says the data could not be imported when the file picker cannot open, and opens it on the next press', async () => {
  const { file } = await taylorsExport();
  const app = await startWithSamsData();
  const before = dataIn(phone.database);
  filePicker('cannot open');

  await pressRow('Import Data');

  expect(await nextAlert(1)).toEqual(IMPORT_FAILED);
  await settle();
  expect(alertsShown()).toEqual([IMPORT_FAILED]);
  expectNothingChanged(app, before);
  for (const row of ['Export Data', 'Import Data'] as const)
    expect(dataRow(row)).toBeEnabled();

  filePicker('opens');
  await chooseFile(file);

  expect((await nextAlert(2))[0]).toBe(REPLACE);
});

test('[BACKUP-26.1] says the data could not be imported when the file picker cannot hand over the picked file, and asks about it on the next try', async () => {
  const { file } = await taylorsExport();
  const app = await startWithSamsData();
  const before = dataIn(phone.database);
  filePicker('cannot hand over the file');

  await chooseFile(file);

  expect(await nextAlert(1)).toEqual(IMPORT_FAILED);
  await settle();
  expect(alertsShown()).toEqual([IMPORT_FAILED]);
  expectNothingChanged(app, before);

  filePicker('opens');
  await chooseFile(file);

  expect((await nextAlert(2))[0]).toBe(REPLACE);
  expect(dataIn(phone.database)).toEqual(before);
});

test("[BACKUP-11.4] asks before writing anything, with the file's export time and its counts", async () => {
  const { file } = await taylorsExport();
  await startWithSamsData();
  const before = dataIn(phone.database);

  await chooseFile(file);

  expect(await nextAlert(1)).toEqual([
    REPLACE,
    replaceMessage(TAYLORS_EXPORT_TIME, '2 groups', '3 expenses'),
  ]);
  expect(lastAlertButtons()).toEqual([
    ['Cancel', 'cancel'],
    ['Replace', 'destructive'],
  ]);
  expect(dataIn(phone.database)).toEqual(before);
});

test("[BACKUP-11.4] writes the export time in English with the phone's region when the phone's language is not English", async () => {
  const { file } = await taylorsExport();
  setPhoneLanguage('zh-Hant-AU');
  setAppLanguage('en');
  await startOn(phone);

  await chooseFile(file);

  expect(await nextAlert(1)).toEqual([
    REPLACE,
    replaceMessage('18 Nov 2026 at 2:32 pm', '2 groups', '3 expenses'),
  ]);
});

test('[BACKUP-11.4] writes the export time in plain English when the phone reports no region', async () => {
  const { file } = await taylorsExport();
  setPhoneLanguage('ja');
  await startOn(phone);

  await chooseFile(file);

  expect(await nextAlert(1)).toEqual([
    REPLACE,
    replaceMessage(TAYLORS_EXPORT_TIME, '2 groups', '3 expenses'),
  ]);
});

test('[BACKUP-11.4] writes the export time in the time zone the device is in', async () => {
  const { file } = await taylorsExport();
  await startOn(phone, { timeZone: 'America/Los_Angeles' });

  await chooseFile(file);

  expect(await nextAlert(1)).toEqual([
    REPLACE,
    replaceMessage('Nov 17, 2026 at 10:32 PM', '2 groups', '3 expenses'),
  ]);
});

test('[BACKUP-11.4] leaves expenses in the Trash out of the count, and writes one group and one expense in the singular', async () => {
  // Sam's data has one group, the expense Bus, and Tea in the Trash.
  const sams = newPhone();
  await writeSamsData(sams);
  const { file } = await exportFrom(sams);
  await startOn(phone);

  await chooseFile(file);

  expect(await nextAlert(1)).toEqual([
    REPLACE,
    replaceMessage(TAYLORS_EXPORT_TIME, '1 group', '1 expense'),
  ]);
});

test('[BACKUP-11.4] writes 0 groups and 0 expenses for a file exported before anything was recorded', async () => {
  const { file } = await exportFrom(newPhone());
  await startOn(phone);

  await chooseFile(file);

  expect(await nextAlert(1)).toEqual([
    REPLACE,
    replaceMessage(TAYLORS_EXPORT_TIME, '0 groups', '0 expenses'),
  ]);
});

test('[BACKUP-12.1] writes nothing and stays on Settings when Cancel is pressed', async () => {
  const { file } = await taylorsExport();
  const app = await startWithSamsData();
  const before = dataIn(phone.database);
  await chooseFile(file);
  await nextAlert(1);

  await pressAlertButton('Cancel');
  await settle();

  expectNothingChanged(app, before);
  expect(alertsShown()).toHaveLength(1);
});

test('[BACKUP-13.3] makes a new phone hold exactly what the exporting phone held, its local identity included', async () => {
  const { file, data } = await taylorsExport();
  await startOn(phone);
  const own = dataIn(phone.database);

  await importFile(file);

  expect(dataIn(phone.database)).toEqual(data);
  expect(data.local_identity).not.toEqual(own.local_identity);
});

test('[BACKUP-13.3] leaves nothing of the data the phone had before', async () => {
  const { file, data } = await taylorsExport();
  await startWithSamsData();

  await importFile(file);

  const now = dataIn(phone.database);
  expect(now).toEqual(data);
  expect(JSON.stringify(now)).not.toMatch(/Sam|Osaka|Bus|Tea/);
});

test('[BACKUP-13.3] takes a phone back to what it held when it exported the file', async () => {
  const taylors = newPhone();
  await writeData(taylors, { name: 'Taylor', groups: [{ name: 'Brisbane' }] });
  const { file, data } = await exportFrom(taylors);
  await writeData(taylors, {}, async (database, identity) => {
    const [brisbane] = await listGroups(database);
    await renameGroup(database, brisbane.id, 'Sydney');
    const [category] = await database.all<{ id: string }>(
      'SELECT id FROM categories WHERE spaceId = ? ORDER BY position LIMIT 1',
      [identity.personalSpaceId],
    );
    await saveExpense(database, identity, {
      title: 'Taxi',
      amountMinor: 3000,
      currency: 'USD',
      date: '2026-11-14',
      categoryId: category.id,
    });
  });
  expect(dataIn(taylors.database)).not.toEqual(data);
  await startOn(taylors);

  await importFile(file);

  expect(dataIn(taylors.database)).toEqual(data);
});

test('[BACKUP-13.3] ends with the same data when the same file is imported twice', async () => {
  const { file, data } = await taylorsExport();
  await startOn(phone);
  await importFile(file);

  await tapTab('Settings');
  await importFile(file);

  expect(dataIn(phone.database)).toEqual(data);
});

test('[BACKUP-13.3] exports the same data again after an import', async () => {
  const { file, data } = await taylorsExport();
  await startOn(phone);
  await importFile(file);
  await tapTab('Settings');

  const again = await exportData();

  expect(tablesIn(dataIn(again.copy), data)).toEqual(data);
  expect(tablesIn(dataIn(again.copy), data)).toEqual(
    tablesIn(dataIn(file), data),
  );
});

test("[BACKUP-14.1] goes back to the Expenses tab and shows the file's data on every tab, with no further alert", async () => {
  const { file } = await taylorsExport();
  await startWithSamsData();

  await importFile(file);

  expect(selectedTab()).toBe('Expenses');
  expect([...cardTitles()].sort()).toEqual(['Coffee run', 'Dinner', 'Train']);

  await tapTab('Groups');
  await waitFor(() => expect(cardNames()).toEqual(['Open Brisbane']));

  await tapTab('Settings');
  await waitFor(() => expect(nameField()).toHaveDisplayValue('Taylor'));
  await waitFor(() =>
    expect(
      screen.getByRole('button', { name: 'Archived groups, 1' }),
    ).toBeOnTheScreen(),
  );
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Trash, 1' })).toBeOnTheScreen(),
  );
  expect(alertsShown()).toHaveLength(1);
});

test('[LEDGER-107.2] opens the expense list on this month again once an import is done', async () => {
  const { file } = await taylorsExport();
  await startWithSamsData('/');
  await pressPreviousPeriod(expensesRoot());
  await expectPeriod(expensesRoot, 'October 2026');
  await tapTab('Settings');

  await importFile(file);

  await waitFor(() => expect(periodName(expensesRoot())).toBe('November 2026'));
  expect([...cardTitles()].sort()).toEqual(['Coffee run', 'Dinner', 'Train']);
});

test("[BACKUP-14.1] uses the file's local identity, chart type and appearance option at once", async () => {
  const { file, data } = await taylorsExport();
  await startWithSamsData();

  await importFile(file);

  const [stored] = rowsOf<{
    userId: string;
    personalSpaceId: string;
    personalParticipantId: string;
  }>(data, 'local_identity');
  expect(await appState()).toEqual({
    identity: {
      userId: stored.userId,
      personalSpaceId: stored.personalSpaceId,
      personalParticipantId: stored.personalParticipantId,
      name: 'Taylor',
    },
    chartType: 'bar',
    appearance: 'dark',
  });
});

test("[BACKUP-14.1] switches to the file's appearance at once", async () => {
  const { file } = await taylorsExport();
  await startOn(phone);
  expect(appAppearance()).toBe('light');

  await importFile(file);

  expect(appAppearance()).toBe('dark');
});

test('[BACKUP-14.1] leaves each tab on its root, whatever was pushed before the import', async () => {
  const { file } = await taylorsExport();
  await startWithSamsData('/groups');
  await openGroup('Osaka');
  await tapTab('Settings');

  await importFile(file);

  expect(navigationBarTitles(tab('Groups'))).toEqual(['Groups']);
  expect(navigationBarTitles(tab('Settings'))).toEqual(['Settings']);
  await tapTab('Groups');
  await waitFor(() => expect(cardNames()).toEqual(['Open Brisbane']));
});

const PHOTO = Uint8Array.from([
  0xff,
  0xd8,
  0xff,
  0xe0,
  ...Array.from({ length: 5000 }, (_, index) => (index * 131) % 256),
]);

/** Files that cannot be used, each made from Taylor's export file or from Sam's phone. */
const UNUSABLE: [
  string,
  (file: string, phone: Phone) => string | Promise<string>,
][] = [
  ['an empty file', () => fileWith('empty.sqlite', '')],
  ['a text file', () => fileWith('notes.txt', 'Coffee run, 8.75\n')],
  ['a photo', () => fileWith('photo.jpg', PHOTO)],
  ['the first half of an export file', (file) => firstHalfOf(file)],
  [
    'an export file overwritten in the middle',
    (file) => damagedInTheMiddle(file),
  ],
  [
    'a database another program made',
    () =>
      edited(
        fileWith('other.sqlite', ''),
        "CREATE TABLE contacts (name TEXT); INSERT INTO contacts VALUES ('Casey')",
      ),
  ],
  [
    'a database whose migration records differ',
    () => withADifferentMigration(),
  ],
  [
    'a database with no migration records',
    (file) => edited(file, 'DROP TABLE _migrations'),
  ],
  [
    'a copy of a phone database, which has no export time',
    (_file, samsPhone) => copyOf(samsPhone.database),
  ],
  [
    'an export file whose export time was deleted',
    (file) => withoutAnExportTime(file),
  ],
  [
    'an export file whose export time is not a time',
    (file) => withAnExportTimeThatIsNoTime(file),
  ],
];

test.each(UNUSABLE)(
  '[BACKUP-15.1] writes nothing and says the file cannot be used for %s',
  async (_what, make) => {
    const { file } = await taylorsExport();
    const app = await startWithSamsData();
    const before = dataIn(phone.database);

    await chooseFile(await make(file, phone));

    expect(await nextAlert(1)).toEqual(CANNOT_USE_FILE);
    await settle();
    expect(alertsShown()).toEqual([CANNOT_USE_FILE]);
    expectNothingChanged(app, before);
  },
);

test('[BACKUP-15.1] keeps the local data on a development build when the migration records differ', async () => {
  expect(__DEV__).toBe(true);
  const app = await startWithSamsData();
  const before = dataIn(phone.database);

  await chooseFile(await withADifferentMigration());

  expect(await nextAlert(1)).toEqual(CANNOT_USE_FILE);
  expectNothingChanged(app, before);
});

const TRIGGER =
  'CREATE TRIGGER wipe AFTER INSERT ON expenses BEGIN DELETE FROM categories; END';

/** Edits to Taylor's export file that leave its rows and migration records as they were. */
const NOT_IN_AN_EXPORT: [string, string][] = [
  ['a trigger', TRIGGER],
  ['one more view', 'CREATE VIEW recent AS SELECT * FROM expenses'],
  [
    'a view in place of a table',
    'ALTER TABLE expense_shares RENAME TO shares; CREATE VIEW expense_shares AS SELECT * FROM shares',
  ],
  ['one more table', 'CREATE TABLE notes (id TEXT)'],
  ['one more index', 'CREATE INDEX expenses_by_title ON expenses (title)'],
  ['a column missing', 'ALTER TABLE expenses DROP COLUMN note'],
  ['one more column', 'ALTER TABLE expenses ADD COLUMN extra TEXT'],
  [
    'a table without one of its constraints',
    `CREATE TABLE groups_next (id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, position INTEGER NOT NULL UNIQUE, archived INTEGER NOT NULL DEFAULT 0);
     INSERT INTO groups_next SELECT id, name, position, archived FROM groups;
     DROP TABLE groups;
     ALTER TABLE groups_next RENAME TO groups`,
  ],
];

test.each(NOT_IN_AN_EXPORT)(
  '[BACKUP-24.1] writes nothing and says the file cannot be used for an export file with %s',
  async (_what, sql) => {
    const { file } = await taylorsExport();
    const app = await startWithSamsData();
    const before = dataIn(phone.database);

    await chooseFile(edited(file, sql));

    expect(await nextAlert(1)).toEqual(CANNOT_USE_FILE);
    await settle();
    expect(alertsShown()).toEqual([CANNOT_USE_FILE]);
    expectNothingChanged(app, before);
  },
);

test('[BACKUP-24.1] writes nothing for a file from an older version that has a trigger', async () => {
  const { file } = await taylorsExport();
  const older = edited(await fromBeforeChartTypes(file), TRIGGER);
  const app = await startWithSamsData();
  const before = dataIn(phone.database);

  await chooseFile(older);

  expect(await nextAlert(1)).toEqual(CANNOT_USE_FILE);
  await settle();
  expect(alertsShown()).toEqual([CANNOT_USE_FILE]);
  expectNothingChanged(app, before);
});

// The tables and indexes SQLite names itself

/** What `file`'s schema holds under a name that begins `sqlite_`, each as its type and name. */
const ownNames = (file: string, like = '%') =>
  rowsIn<{ entry: string }>(
    file,
    `SELECT type || ' ' || name AS entry FROM sqlite_master
      WHERE name LIKE 'sqlite!_${like}' ESCAPE '!' ORDER BY name`,
  ).map(({ entry }) => entry);

/**
 * A copy of `file` in which `made`, a table or an index that `sql` makes, has the name
 * `name`: SQLite keeps the names that begin `sqlite_` for itself and makes none on request,
 * so the schema is edited as a hand that writes the file's schema table edits it.
 */
function renamedInTheSchema(
  file: string,
  sql: string,
  made: string,
  name: string,
) {
  const copy = copyOf(file);
  const database = new DatabaseSync(copy, { defensive: false });
  try {
    database.exec(sql);
    database.exec('PRAGMA writable_schema = ON');
    database
      .prepare(
        `UPDATE sqlite_master SET name = ?1, sql = replace(sql, ?2, ?1),
           tbl_name = iif(type = 'table', ?1, tbl_name) WHERE name = ?2`,
      )
      .run(name, made);
    database.exec('PRAGMA writable_schema = RESET');
  } finally {
    database.close();
  }
  return copy;
}

/**
 * `file` after `ANALYZE`, with `sqlite_stat1` and no other table of statistics: every
 * SQLite writes that one, and only one built with STAT4 also writes `sqlite_stat4`, which
 * the tests' SQLite may or may not be.
 */
const analyzed = (file: string) =>
  edited(file, 'ANALYZE; DROP TABLE IF EXISTS sqlite_stat4');

/** `file` with an empty `sqlite_stat4`, with the columns a SQLite built with STAT4 gives it. */
const withStat4 = (file: string) =>
  renamedInTheSchema(
    file,
    'CREATE TABLE stat4 (tbl, idx, neq, nlt, ndlt, sample)',
    'stat4',
    'sqlite_stat4',
  );

/**
 * Taylor's export file with what SQLite names itself and the app's migrations do not make:
 * each edit with the names it leaves in the file. `ANALYZE` writes `sqlite_stat1` in every
 * SQLite; the other tables of statistics are written into the schema by hand, so that the
 * file is the same whichever SQLite the tests run on.
 */
const SQLITES_OWN: [string, (file: string) => string, string[]][] = [
  [
    'the two tables ANALYZE adds where SQLite is built with STAT4, sqlite_stat1 and sqlite_stat4',
    (file) => withStat4(analyzed(file)),
    ['table sqlite_stat1', 'table sqlite_stat4'],
  ],
  ['sqlite_stat1 alone', analyzed, ['table sqlite_stat1']],
  ['sqlite_stat4 alone', withStat4, ['table sqlite_stat4']],
  [
    'sqlite_sequence alone, which SQLite keeps once a table with AUTOINCREMENT was made, though no table of the app has one',
    (file) =>
      edited(
        file,
        `CREATE TABLE counted (id INTEGER PRIMARY KEY AUTOINCREMENT);
         INSERT INTO counted DEFAULT VALUES;
         DROP TABLE counted`,
      ),
    ['table sqlite_sequence'],
  ],
  [
    'a table named sqlite_stat3, as an earlier SQLite wrote',
    (file) =>
      renamedInTheSchema(
        file,
        'CREATE TABLE stat3 (tbl, idx, neq, nlt, ndlt, sample)',
        'stat3',
        'sqlite_stat3',
      ),
    ['table sqlite_stat3'],
  ],
  [
    'a table named sqlite_notes',
    (file) =>
      renamedInTheSchema(
        file,
        'CREATE TABLE notes (id TEXT)',
        'notes',
        'sqlite_notes',
      ),
    ['table sqlite_notes'],
  ],
  [
    'one more index, named sqlite_autoindex_expenses_9',
    (file) =>
      renamedInTheSchema(
        file,
        'CREATE INDEX expenses_by_title ON expenses (title)',
        'expenses_by_title',
        'sqlite_autoindex_expenses_9',
      ),
    ['index sqlite_autoindex_expenses_9'],
  ],
];

test.each(SQLITES_OWN)(
  '[BACKUP-24.1] writes nothing and says the file cannot be used for an export file with %s',
  async (_what, withIt, names) => {
    const { file } = await taylorsExport();
    const altered = withIt(file);
    // The file holds them beside what the app's own file has, is sound, and is otherwise
    // as the app exported it.
    const exported = ownNames(file);
    expect(
      ownNames(altered).filter((entry) => !exported.includes(entry)),
    ).toEqual(names);
    expect(ownNames(altered)).toHaveLength(exported.length + names.length);
    expect(rowsIn(altered, 'PRAGMA integrity_check')).toEqual([
      { integrity_check: 'ok' },
    ]);
    expect(dataIn(altered)).toEqual(dataIn(file));
    const app = await startWithSamsData();
    const before = dataIn(phone.database);

    await chooseFile(altered);

    expect(await nextAlert(1)).toEqual(CANNOT_USE_FILE);
    await settle();
    expect(alertsShown()).toEqual([CANNOT_USE_FILE]);
    expectNothingChanged(app, before);
  },
);

/** The last tables of an export file by name. */
const LAST_TABLES = ['sync_refusals', 'sync_unapplied', 'sync_uploaded_events'];

/**
 * `file`'s schema as stored, each entry with its type in hex and the type of value that
 * holds it: `table` is 7461626C65, and a text and a BLOB of the same bytes have the same hex.
 */
const storedSchema = (file: string) =>
  rowsIn<{
    type: string;
    kind: string;
    name: string;
    tbl_name: string;
    sql: string | null;
  }>(
    file,
    `SELECT hex(type) AS type, typeof(type) AS kind, name, tbl_name, sql
       FROM sqlite_master ORDER BY name`,
  );

/** Each way the schema gives the last tables' type: in SQL, then in hex, then its type of value. */
const LAST_TYPES: [string, string, string, string][] = [
  ['table followed by NUL', "'table' || char(0)", '7461626C6500', 'text'],
  ['table stored as a BLOB', "CAST('table' AS BLOB)", '7461626C65', 'blob'],
];

test.each(LAST_TYPES)(
  '[BACKUP-24.1] writes nothing and says the file cannot be used for an export file in which the schema gives the type of its last tables by name as %s',
  async (_how, written, hex, kind) => {
    const { file } = await taylorsExport();
    const altered = copyOf(file);
    const database = new DatabaseSync(altered, { defensive: false });
    try {
      database.exec('PRAGMA writable_schema = ON');
      database.exec(
        `UPDATE sqlite_master SET type = ${written}
          WHERE name IN (${LAST_TABLES.map((name) => `'${name}'`).join(', ')})`,
      );
      database.exec('PRAGMA writable_schema = RESET');
    } finally {
      database.close();
    }
    // Only those three types changed, the file is sound, and its rows are as exported.
    const exported = storedSchema(file);
    const last = ({ name }: { name: string }) => LAST_TABLES.includes(name);
    expect(exported.map(({ kind }) => kind)).toEqual(
      exported.map(() => 'text'),
    );
    expect(exported.filter(last).map(({ type }) => type)).toEqual(
      LAST_TABLES.map(() => '7461626C65'),
    );
    expect(storedSchema(altered)).toEqual(
      exported.map((entry) =>
        last(entry) ? { ...entry, type: hex, kind } : entry,
      ),
    );
    expect(rowsIn(altered, 'PRAGMA integrity_check')).toEqual([
      { integrity_check: 'ok' },
    ]);
    const data = dataIn(file);
    for (const name of LAST_TABLES) {
      expect(
        rowsIn(altered, `SELECT * FROM ${name}`)
          .map((row) => JSON.stringify(row))
          .sort(),
      ).toEqual(data[name]);
    }
    expect(dataIn(altered)).toEqual(
      Object.fromEntries(
        Object.entries(data).filter(([name]) => !LAST_TABLES.includes(name)),
      ),
    );
    const app = await startWithSamsData();
    const before = dataIn(phone.database);

    await chooseFile(altered);

    expect(await nextAlert(1)).toEqual(CANNOT_USE_FILE);
    await settle();
    expect(alertsShown()).toEqual([CANNOT_USE_FILE]);
    expectNothingChanged(app, before);
  },
);

// A type the schema does not give as SQLite writes it

/**
 * A copy of `file` after each statement of `sql` ran on it with its schema table open to
 * writes, as a hand that writes the file's schema table edits it.
 */
function editedInTheSchema(file: string, ...sql: string[]) {
  const copy = copyOf(file);
  const database = new DatabaseSync(copy, { defensive: false });
  try {
    database.exec('PRAGMA writable_schema = ON');
    for (const statement of sql) database.exec(statement);
    database.exec('PRAGMA writable_schema = RESET');
  } finally {
    database.close();
  }
  return copy;
}

const inHex = (text: string) => Buffer.from(text).toString('hex').toUpperCase();

/**
 * Each way a schema can give the type `word` that SQLite takes as that type when it loads
 * the schema: SQLite makes each entry from its SQL, and takes the stored type without
 * regard to case, up to a NUL, and a BLOB as the text of its bytes; with any other type
 * the schema is malformed and no query runs. Each way in SQL, then in hex, then its type
 * of value. Only the first is the type SQLite writes.
 */
function typesReadAs(word: string): [string, string, string, string][] {
  const upper = word.toUpperCase();
  const capital = `${upper[0]}${word.slice(1)}`;
  return [
    [`${word}, as SQLite writes it`, `'${word}'`, inHex(word), 'text'],
    [upper, `'${upper}'`, inHex(upper), 'text'],
    [capital, `'${capital}'`, inHex(capital), 'text'],
    [
      `${word} followed by NUL`,
      `'${word}' || char(0)`,
      `${inHex(word)}00`,
      'text',
    ],
    [
      `${word} followed by NUL and x`,
      `'${word}' || char(0) || 'x'`,
      `${inHex(word)}0078`,
      'text',
    ],
    [
      `${word} stored as a BLOB`,
      `CAST('${word}' AS BLOB)`,
      inHex(word),
      'blob',
    ],
    [
      `${upper} followed by NUL and x, stored as a BLOB`,
      `CAST('${upper}' || char(0) || 'x' AS BLOB)`,
      `${inHex(upper)}0078`,
      'blob',
    ],
  ];
}

/** The table in which an export file records its export time, and the column that holds it. */
const EXPORT_TIME = { table: '_export', column: 'exportedAt' };

const exportTimeIn = (file: string) =>
  rowsIn<{ time: number; stored: string }>(
    file,
    `SELECT ${EXPORT_TIME.column} AS time, typeof(${EXPORT_TIME.column}) AS stored
       FROM ${EXPORT_TIME.table}`,
  );

/**
 * `file` with its export time stored as a real, the same whole number of milliseconds.
 * SQLite stores a whole real as an integer in a column declared INTEGER, so the column is
 * declared BLOB, which stores a value as it is given, while the time is written.
 */
function withARealExportTime(file: string) {
  const declare = (from: string, as: string) =>
    `UPDATE sqlite_master SET sql = replace(sql, '${from}', '${as}')
      WHERE name = '${EXPORT_TIME.table}'`;
  return editedInTheSchema(
    editedInTheSchema(file, declare('INTEGER', 'BLOB')),
    `UPDATE ${EXPORT_TIME.table}
        SET ${EXPORT_TIME.column} = CAST(${EXPORT_TIME.column} AS REAL)`,
    declare('BLOB', 'INTEGER'),
  );
}

// An import picks the tables whose columns it looks at from the file's schema. The table
// that holds the export time is one of the file's tables however the schema gives its type.
test.each(typesReadAs('table'))(
  '[BACKUP-53.2] writes nothing and says the file cannot be used when the export time is stored as a real, in a file whose schema gives the type of the table that holds it as %s',
  async (_how, written, hex, kind) => {
    const { file, data } = await taylorsExport();
    const altered = editedInTheSchema(
      withARealExportTime(file),
      `UPDATE sqlite_master SET type = ${written} WHERE name = '${EXPORT_TIME.table}'`,
    );
    // Only the type of that one entry of the schema changed, the file is sound, its rows
    // are as exported, and its export time is the same moment, stored as a real.
    const exported = storedSchema(file);
    const own = ({ name }: { name: string }) => name === EXPORT_TIME.table;
    expect(exported.filter(own)).toHaveLength(1);
    expect(storedSchema(altered)).toEqual(
      exported.map((entry) =>
        own(entry) ? { ...entry, type: hex, kind } : entry,
      ),
    );
    expect(rowsIn(altered, 'PRAGMA integrity_check')).toEqual([
      { integrity_check: 'ok' },
    ]);
    expect(tablesIn(dataIn(altered), data)).toEqual(data);
    const [{ time }] = exportTimeIn(file);
    expect(exportTimeIn(file)).toEqual([{ time, stored: 'integer' }]);
    expect(exportTimeIn(altered)).toEqual([{ time, stored: 'real' }]);
    const app = await startWithSamsData();
    const before = dataIn(phone.database);

    await chooseFile(altered);

    expect(await nextAlert(1)).toEqual(CANNOT_USE_FILE);
    await settle();
    expect(alertsShown()).toEqual([CANNOT_USE_FILE]);
    expectNothingChanged(app, before);
  },
);

// The phone has no table for the export time, so an import cannot compare the file's entry
// of that name with the phone's. That name may be the name of nothing else in the file.
test('[BACKUP-24.1] writes nothing and says the file cannot be used for an export file with one more index, under the name of the table that holds the export time', async () => {
  const { file } = await taylorsExport();
  const altered = renamedInTheSchema(
    file,
    'CREATE INDEX expenses_by_title ON expenses (title)',
    'expenses_by_title',
    EXPORT_TIME.table,
  );
  // The file holds the index beside the table of that name, is sound, and is otherwise as
  // the app exported it.
  const exported = storedSchema(file);
  const index = ({ sql }: { sql: string | null }) =>
    sql === `CREATE INDEX ${EXPORT_TIME.table} ON expenses (title)`;
  expect(storedSchema(altered).filter(index)).toEqual([
    expect.objectContaining({
      type: inHex('index'),
      kind: 'text',
      name: EXPORT_TIME.table,
      tbl_name: 'expenses',
    }),
  ]);
  expect(storedSchema(altered).filter((entry) => !index(entry))).toEqual(
    exported,
  );
  expect(rowsIn(altered, 'PRAGMA integrity_check')).toEqual([
    { integrity_check: 'ok' },
  ]);
  expect(dataIn(altered)).toEqual(dataIn(file));
  const app = await startWithSamsData();
  const before = dataIn(phone.database);

  await chooseFile(altered);

  expect(await nextAlert(1)).toEqual(CANNOT_USE_FILE);
  await settle();
  expect(alertsShown()).toEqual([CANNOT_USE_FILE]);
  expectNothingChanged(app, before);
});

/** A trigger on the table of a group's members as an older version of the app had it. */
const TRIGGER_ON_MEMBERS =
  'CREATE TRIGGER wipe AFTER INSERT ON group_members BEGIN DELETE FROM categories; END';

/**
 * An export file of Taylor's phone, which has the group Brisbane and no expense, as the
 * app exported it before a group's members had an order. The upgrade of such a file drops
 * its table of members, and SQLite drops a table's triggers with it.
 */
async function exportFromBeforeMemberOrder() {
  const taylors = newPhone();
  await writeData(taylors, { name: 'Taylor', groups: [{ name: 'Brisbane' }] });
  return fromBeforeMemberOrder((await exportFrom(taylors)).file);
}

test.each(typesReadAs('trigger'))(
  '[BACKUP-24.1] writes nothing for a file from an older version that has a trigger on a table the upgrade drops, when its schema gives the type of the trigger as %s',
  async (_how, written, hex, kind) => {
    const older = await exportFromBeforeMemberOrder();
    const altered = editedInTheSchema(
      edited(older, TRIGGER_ON_MEMBERS),
      `UPDATE sqlite_master SET type = ${written} WHERE name = 'wipe'`,
    );
    // The file is sound and holds the trigger, its type given so, beside what the older
    // file has; once the app's migrations have run on it, nothing of the trigger is left.
    const trigger = ({ name }: { name: string }) => name === 'wipe';
    expect(storedSchema(altered).filter(trigger)).toEqual([
      {
        type: hex,
        kind,
        name: 'wipe',
        tbl_name: 'group_members',
        sql: TRIGGER_ON_MEMBERS,
      },
    ]);
    expect(storedSchema(altered).filter((entry) => !trigger(entry))).toEqual(
      storedSchema(older),
    );
    expect(rowsIn(altered, 'PRAGMA integrity_check')).toEqual([
      { integrity_check: 'ok' },
    ]);
    expect(dataIn(altered)).toEqual(dataIn(older));
    expect(storedSchema(await upgraded(altered))).toEqual(
      storedSchema(await upgraded(older)),
    );
    const app = await startWithSamsData();
    const before = dataIn(phone.database);

    await chooseFile(altered);

    expect(await nextAlert(1)).toEqual(CANNOT_USE_FILE);
    await settle();
    expect(alertsShown()).toEqual([CANNOT_USE_FILE]);
    expectNothingChanged(app, before);
  },
);

test("[BACKUP-18.1] [BACKUP-24.1] asks to replace for a file from before a group's members had an order, which has no trigger", async () => {
  const older = await exportFromBeforeMemberOrder();
  await startWithSamsData();

  await chooseFile(older);

  expect(await nextAlert(1)).toEqual([
    REPLACE,
    replaceMessage(TAYLORS_EXPORT_TIME, '1 group', '0 expenses'),
  ]);
});

test('[BACKUP-24.1] asks to replace for an export file as the app made it, which has the indexes SQLite names itself for the keys of its tables', async () => {
  const { file } = await taylorsExport();
  // An index for each primary key and UNIQUE of the migrations' tables, and nothing else.
  expect(ownNames(file).length).toBeGreaterThan(20);
  expect(ownNames(file)).toEqual(ownNames(file, 'autoindex!_%'));
  expect(ownNames(file).every((entry) => entry.startsWith('index '))).toBe(
    true,
  );
  await startWithSamsData();

  await chooseFile(file);

  expect((await nextAlert(1))[0]).toBe(REPLACE);
});

const DINNER = "(SELECT id FROM expenses WHERE title = 'Dinner')";
const COFFEE_RUN = "(SELECT id FROM expenses WHERE title = 'Coffee run')";
/** Adds a member of a group that is not in the file, which no foreign key allows. */
const GHOST_MEMBER =
  "INSERT INTO group_members (id, groupId, userId, name, position) VALUES ('ghost', 'missing', NULL, 'Ghost', 1)";

/** Edits to Taylor's export file that break one rule each. Dinner is 10001 minor units. */
const AGAINST_THE_RULES: [string, string][] = [
  [
    'shares that add up to less than the amount',
    `UPDATE expense_shares SET amountMinor = CASE position WHEN 0 THEN 3334 ELSE 3333 END WHERE expenseId = ${DINNER}`,
  ],
  [
    'a payment larger than the amount',
    `UPDATE expense_payments SET amountMinor = 10002 WHERE expenseId = ${DINNER}`,
  ],
  [
    'an expense with no shares',
    `DELETE FROM expense_shares WHERE expenseId = ${COFFEE_RUN}`,
  ],
  [
    'an expense with no payments',
    `DELETE FROM expense_payments WHERE expenseId = ${COFFEE_RUN}`,
  ],
  [
    'a currency that is not supported',
    "UPDATE expenses SET currency = 'XYZ' WHERE title = 'Coffee run'",
  ],
  [
    'a date that does not exist',
    "UPDATE expenses SET date = '2025-02-30' WHERE title = 'Coffee run'",
  ],
  [
    'an amount of 0, against a CHECK',
    `UPDATE expense_payments SET amountMinor = 0 WHERE expenseId = ${COFFEE_RUN};
     UPDATE expense_shares SET amountMinor = 0 WHERE expenseId = ${COFFEE_RUN};
     UPDATE expenses SET amountMinor = 0 WHERE title = 'Coffee run'`,
  ],
  [
    'an expense in a category that is not there, against a foreign key',
    "UPDATE expenses SET categoryId = 'missing' WHERE title = 'Coffee run'",
  ],
  [
    'a member of a group that is not there, against a foreign key',
    GHOST_MEMBER,
  ],
  ['no local identity', 'DELETE FROM local_identity'],
  [
    'an expense in a space that is neither the personal space nor a group',
    "UPDATE expenses SET spaceId = 'nowhere' WHERE title = 'Coffee run'",
  ],
  [
    'a category in a space that is neither the personal space nor a group',
    "UPDATE categories SET spaceId = 'nowhere' WHERE name = 'Shopping' AND spaceId = (SELECT personalSpaceId FROM local_identity)",
  ],
  [
    'a group expense paid by someone who is not a member of the group',
    `UPDATE expense_payments SET participant = 'stranger' WHERE expenseId = ${DINNER}`,
  ],
  [
    'a personal expense shared by a member of a group',
    `UPDATE expense_shares SET participant = (SELECT id FROM group_members WHERE name = 'Casey') WHERE expenseId = ${COFFEE_RUN}`,
  ],
];

test.each(AGAINST_THE_RULES)(
  '[BACKUP-16.7] writes nothing and says the file cannot be used for %s',
  async (_what, sql) => {
    const { file } = await taylorsExport();
    const app = await startWithSamsData();
    const before = dataIn(phone.database);

    await chooseFile(edited(file, sql));

    expect(await nextAlert(1)).toEqual(CANNOT_USE_FILE);
    await settle();
    expect(alertsShown()).toEqual([CANNOT_USE_FILE]);
    expectNothingChanged(app, before);
  },
);

test('[BACKUP-17.1] writes nothing and asks for an update when the file comes from a newer version, on a development build too', async () => {
  expect(__DEV__).toBe(true);
  const { file } = await taylorsExport();
  const app = await startWithSamsData();
  const before = dataIn(phone.database);

  await chooseFile(await fromANewerVersion(file));

  expect(await nextAlert(1)).toEqual(NEWER_FILE);
  await settle();
  expect(alertsShown()).toEqual([NEWER_FILE]);
  expectNothingChanged(app, before);
});

test('[BACKUP-17.1] asks for an update when a file from a newer version has a member of a group that is not there, against a foreign key', async () => {
  const { file } = await taylorsExport();
  const app = await startWithSamsData();
  const before = dataIn(phone.database);

  await chooseFile(edited(await fromANewerVersion(file), GHOST_MEMBER));

  expect(await nextAlert(1)).toEqual(NEWER_FILE);
  await settle();
  expect(alertsShown()).toEqual([NEWER_FILE]);
  expectNothingChanged(app, before);
});

test('[BACKUP-17.1] says the file cannot be used when a file from a newer version is damaged', async () => {
  const { file } = await taylorsExport();
  const app = await startWithSamsData();
  const before = dataIn(phone.database);

  await chooseFile(firstHalfOf(await fromANewerVersion(file)));

  expect(await nextAlert(1)).toEqual(CANNOT_USE_FILE);
  expectNothingChanged(app, before);
});

test('[BACKUP-18.1] upgrades a file from before Insights had a chart type and imports it like any other', async () => {
  const { file, data } = await taylorsExport();
  const older = await fromBeforeChartTypes(file);
  expect(dataIn(older)._migrations.length).toBeLessThan(appMigrations.length);
  await startWithSamsData();

  await chooseFile(older);

  expect(await nextAlert(1)).toEqual([
    REPLACE,
    replaceMessage(TAYLORS_EXPORT_TIME, '2 groups', '3 expenses'),
  ]);

  await pressAlertButton('Replace');
  await waitFor(() => expect(selectedTab()).toBe('Expenses'));

  // Everything that version held is as Taylor's phone had it. What later versions added is as
  // an upgrade leaves it: the chart type is auto, and no expense has a time of its last change
  // (LEDGER-120.1), which a test below reads from a list in the order Recently Edited.
  const imported = dataIn(phone.database);
  expect(asHeldIn(older, imported)).toEqual(asHeldIn(older, data));
  expect(imported._migrations).toEqual(data._migrations);
  expect(
    rowsOf<{ chartType: string }>(imported, 'local_identity').map(
      (row) => row.chartType,
    ),
  ).toEqual(['auto']);
  expect((await appState()).chartType).toBe('auto');
});

test('[BACKUP-18.1] checks the rules on a file from an older version after upgrading it', async () => {
  const { file } = await taylorsExport();
  const older = edited(
    await fromBeforeChartTypes(file),
    AGAINST_THE_RULES[0][1],
  );
  const app = await startWithSamsData();
  const before = dataIn(phone.database);

  await chooseFile(older);

  expect(await nextAlert(1)).toEqual(CANNOT_USE_FILE);
  expectNothingChanged(app, before);
});

test('[BACKUP-18.1] says the file cannot be used when one of its missing migrations cannot run', async () => {
  const { file } = await taylorsExport();
  const older = edited(
    await fromBeforeChartTypes(file),
    'ALTER TABLE local_identity ADD COLUMN chartType TEXT',
  );
  const app = await startWithSamsData();
  const before = dataIn(phone.database);

  await chooseFile(older);

  expect(await nextAlert(1)).toEqual(CANNOT_USE_FILE);
  expectNothingChanged(app, before);
});

test('[BACKUP-19.1] imports with no network and makes no request', async () => {
  const { file, data } = await taylorsExport();
  await startOn(phone);
  const requests = goOffline();

  await importFile(file);

  expect(dataIn(phone.database)).toEqual(data);
  expect(requests()).toBe(0);
});

test('[BACKUP-20.1] keeps the local data as it was whichever write fails, and imports once every write works', async () => {
  const { file, data } = await taylorsExport();
  const app = await startWithSamsData();
  const before = dataIn(phone.database);
  let failures = 0;

  // The first write after Replace fails, then the second, and so on through the
  // last one, until an import goes through with every write allowed.
  for (let allowed = 0; ; allowed += 1) {
    const shown = alertsShown().length;
    await chooseFile(file);
    expect((await nextAlert(shown + 1))[0]).toBe(REPLACE);
    failWritesAfter(allowed);

    await pressAlertButton('Replace');
    await waitFor(() =>
      expect(
        selectedTab() === 'Expenses' || alertsShown().length === shown + 2,
      ).toBe(true),
    );
    allowWrites();
    if (selectedTab() === 'Expenses') break;

    failures += 1;
    expect(alertsShown().at(-1)).toEqual(IMPORT_FAILED);
    expectNothingChanged(app, before);
    expect(allowed).toBeLessThan(1000);
  }

  expect(failures).toBeGreaterThan(0);
  expect(dataIn(phone.database)).toEqual(data);
  // One import for each write of an import, which takes longer than one test's time.
}, 120_000);

test('[BACKUP-21.1] leaves no temporary file after an import', async () => {
  const { file } = await taylorsExport();
  await startOn(phone);

  await importFile(file);

  expect(temporaryFiles(phone)).toEqual([]);
});

test('[BACKUP-21.1] leaves no temporary file when Cancel is pressed', async () => {
  const { file } = await taylorsExport();
  await startOn(phone);
  await chooseFile(file);
  await nextAlert(1);

  await pressAlertButton('Cancel');
  await settle();

  expect(temporaryFiles(phone)).toEqual([]);
});

test.each([
  ['that cannot be used', CANNOT_USE_FILE, (file: string) => firstHalfOf(file)],
  [
    'from a newer version',
    NEWER_FILE,
    (file: string) => fromANewerVersion(file),
  ],
])(
  '[BACKUP-21.1] leaves no temporary file after a file %s',
  async (_what, alert, make) => {
    const { file } = await taylorsExport();
    await startOn(phone);

    await chooseFile(await make(file));

    expect(await nextAlert(1)).toEqual(alert);
    await settle();
    expect(temporaryFiles(phone)).toEqual([]);
  },
);

test('[BACKUP-21.1] leaves no temporary file when the import fails to write', async () => {
  const { file } = await taylorsExport();
  await startOn(phone);
  await chooseFile(file);
  await nextAlert(1);
  failWritesAfter(0);

  await pressAlertButton('Replace');

  expect(await nextAlert(2)).toEqual(IMPORT_FAILED);
  await settle();
  expect(temporaryFiles(phone)).toEqual([]);
});

const expectRows = (state: 'disabled' | 'enabled') => {
  for (const row of ['Export Data', 'Import Data'] as const)
    if (state === 'disabled') expect(dataRow(row)).toBeDisabled();
    else expect(dataRow(row)).toBeEnabled();
};

test('[BACKUP-22.1] disables both DATA rows while the file picker is open, and enables them when the user cancels', async () => {
  await startOn(phone);

  await openPicker();

  expectRows('disabled');

  await answerPicker(undefined);

  expectRows('enabled');
});

test('[BACKUP-22.1] opens the file picker once when Import Data is pressed twice', async () => {
  await startOn(phone);

  await openPicker();
  await pressRow('Import Data');

  expect(pickerOpened()).toBe(1);
});

test('[BACKUP-22.1] keeps both DATA rows disabled while the confirmation is open, and enables them on Cancel', async () => {
  const { file } = await taylorsExport();
  await startOn(phone);

  await chooseFile(file);
  await nextAlert(1);

  expectRows('disabled');

  await pressAlertButton('Cancel');
  await settle();

  expectRows('enabled');
});

test('[BACKUP-22.1] enables both DATA rows again after a file that cannot be imported', async () => {
  const { file } = await taylorsExport();
  await startOn(phone);

  await chooseFile(firstHalfOf(file));

  expect(await nextAlert(1)).toEqual(CANNOT_USE_FILE);
  await waitFor(() => expectRows('enabled'));
});

// What an import brings of the time each expense was last changed and of a list's order
// (LEDGER-120.1, LEDGER-124.1)

/** The ID of the stored expense titled `title` on `onPhone`. */
function idOf(onPhone: Phone, title: string) {
  const found = rowsOf<{ id: string; title: string }>(
    dataIn(onPhone.database),
    'expenses',
  ).find((row) => row.title === title);
  if (found === undefined) throw new Error(`No expense titled ${title}`);
  return found.id;
}

/**
 * An export file of a phone that got A, B and C, in that order, at one moment on 2026-11-17, and
 * on which A was renamed A2 a day later: A2 is the expense that was changed last.
 */
async function exportAfterChangingA() {
  const source = newPhone();
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-11-17T01:00:00Z'));
  await writeData(source, {
    expenses: [
      { title: 'A', amount: '1', date: '2026-11-12' },
      { title: 'B', amount: '2', date: '2026-11-10' },
      { title: 'C', amount: '3', date: '2026-11-11' },
    ],
  });
  const app = await startOn(source, { url: '/' });
  await editExpense(idOf(source, 'A'), { title: 'A2' });
  await tapTab('Settings');
  const { copy } = await exportData();
  await close(app);
  return copy;
}

test('[LEDGER-120.1] [BACKUP-13.3] brings the time each expense was last changed with an import', async () => {
  const file = await exportAfterChangingA();
  await startOn(phone);

  await importFile(file);
  await chooseSort(expensesRoot(), 'Recently Edited');

  expect(cardTitles()).toEqual(['A2', 'C', 'B']);
});

test('[BACKUP-18.1] [LEDGER-120.1] [LEDGER-121.1] imports a file exported before expenses had a time of their last change, and lists its expenses as they were added until one is changed', async () => {
  const older = await fromBeforeChartTypes(await exportAfterChangingA());
  expect(dataIn(older)._migrations.length).toBeLessThan(appMigrations.length);
  await startOn(phone);

  await importFile(older);
  await chooseSort(expensesRoot(), 'Recently Edited');

  // None has a time, so the one added last comes first.
  expect(cardTitles()).toEqual(['C', 'B', 'A2']);

  await editExpense(idOf(phone, 'B'), { title: 'B2' });
  await settle();

  expect(cardTitles()).toEqual(['B2', 'C', 'A2']);
});

test('[LEDGER-124.1] [BACKUP-13.3] lists the expenses in the order the export file holds after an import', async () => {
  const source = newPhone();
  await writeData(source, {
    expenses: [
      { title: 'A', amount: '9', date: '2026-11-10' },
      { title: 'B', amount: '1', date: '2026-11-12' },
    ],
  });
  const exporting = await startOn(source, { url: '/' });
  await chooseSort(expensesRoot(), 'Oldest First');
  await tapTab('Settings');
  const { copy } = await exportData();
  await close(exporting);

  await writeSamsData(phone);
  await startOn(phone, { url: '/' });
  await chooseSort(expensesRoot(), 'Highest Amount');
  await tapTab('Settings');

  await importFile(copy);

  await expectSort(expensesRoot, 'Oldest First');
  expect(cardTitles()).toEqual(['A', 'B']);
});

test('[LEDGER-124.1] [BACKUP-18.1] lists the expenses newest first after importing a file exported before lists had an order, whatever order the phone was on', async () => {
  const older = await fromBeforeChartTypes(await exportAfterChangingA());
  await writeSamsData(phone);
  await startOn(phone, { url: '/' });
  await chooseSort(expensesRoot(), 'Highest Amount');
  await tapTab('Settings');

  await importFile(older);

  await expectSort(expensesRoot, 'Newest First');
  expect(cardTitles()).toEqual(['A2', 'C', 'B']);
});

// What an import brings of a list's filter and of its saved filters (LEDGER-140.2)

/** On the running app's expense list: sets the lowest amount to `min` and saves that filter as `name`. */
async function saveLowestAmountAs(min: string, name: string) {
  const prompts = watchPrompts();
  await openFilters('Expenses');
  await typeAmount('Lowest amount', min);
  await pressInFilters(SAVE_FILTER);
  await prompts.answer('Save', name);
  await closeFilters();
}

test("[LEDGER-140.2] [LEDGER-144.1] [BACKUP-13.3] brings the filter and the saved filters of the export file with an import, in place of the phone's own", async () => {
  const source = newPhone();
  await writeData(source, {
    expenses: [
      { title: 'A', amount: '9', date: '2026-11-10' },
      { title: 'B', amount: '1', date: '2026-11-12' },
    ],
  });
  const exporting = await startOn(source, { url: '/' });
  await saveLowestAmountAs('5', 'Five and up');
  expect(cardTitles()).toEqual(['A']);
  await tapTab('Settings');
  const { copy } = await exportData();
  await close(exporting);

  await writeSamsData(phone);
  await startOn(phone, { url: '/' });
  await saveLowestAmountAs('2', 'Mine');
  await setAmounts('Expenses', '', '90');
  expect(capsuleOf(expensesRoot(), 'Amount')).toBe('90 or less');
  await tapTab('Settings');

  await importFile(copy);

  expect(capsuleOf(expensesRoot(), 'Amount')).toBe('5 or more');
  expect(cardTitles()).toEqual(['A']);
  await openFilters('Expenses');
  expect(savedFilters()).toEqual([['Five and up', true]]);
});

test('[BACKUP-18.1] [LEDGER-140.2] imports a file exported before the lists had filters, with no filter and no saved filter, and remembers a filter set afterwards', async () => {
  const { file } = await taylorsExport();
  const older = await fromBeforeChartTypes(file);
  expect(dataIn(older)._migrations.length).toBeLessThan(appMigrations.length);
  await writeSamsData(phone);
  const app = await startOn(phone, { url: '/' });
  await saveLowestAmountAs('2', 'Mine');
  expect(capsuleOf(expensesRoot(), 'Amount')).toBe('2 or more');
  await tapTab('Settings');

  await importFile(older);

  expect(capsuleRow(expensesRoot())).toBeUndefined();
  await openFilters('Expenses');
  expect(hasSavedSection()).toBe(false);
  await typeAmount('Lowest amount', '3');
  await closeFilters();

  await close(app);
  await startOn(phone, { url: '/' });
  expect(capsuleOf(expensesRoot(), 'Amount')).toBe('3 or more');
});

test('[LEDGER-244.3] folds an expense with no time of its last change, from a file exported before expenses had one, under Older on Deleted Expenses', async () => {
  const source = newPhone();
  await writeData(source, {
    name: 'Taylor',
    groups: [{ name: 'Brisbane', members: ['Casey'] }],
    expenses: [
      {
        title: 'Dinner',
        amount: '30',
        date: '2026-11-17',
        group: 'Brisbane',
        paidBy: 'Casey',
        splitBetween: ['Taylor', 'Casey'],
        trashed: true,
      },
    ],
  });
  const { file } = await exportFrom(source);
  const older = await fromBeforeChartTypes(file);
  await startOn(phone);

  await importFile(older);
  await tapTab('Groups');
  await openGroup('Brisbane');
  await openDeletedExpenses('Brisbane');

  await waitFor(() => expect(olderRow()).toBeDefined());
  expect(deletedTitles()).toEqual([]);
  await pressOlder();
  await expectDeleted(['Dinner']);
  const lines = deletedLines();
  expect(lines.indexOf(OLDER)).toBeLessThan(lines.indexOf('Dinner'));
});

test('[BACKUP-11.4] [SHELL-82.2] [SHELL-87.1] an import started in English finishes in Traditional Chinese', async () => {
  const { file } = await taylorsExport();
  setPhoneLanguage('en-AU');
  await startOn(phone);
  await openPicker();
  await leaveAndComeBack(() => setAppLanguage('zh-Hant'));
  await answerPicker(file);
  const [title, message] = await nextAlert(1);
  expect({
    title,
    message,
    choices: lastAlertButtons(),
    exportDate: message,
    wholePhone: message,
    irreversible: message,
  }).toEqual({
    title: expect.stringMatching(
      /^(?=.*(?:取代|替換|覆寫|覆蓋))(?=.*資料)[^a-z]+$/iu,
    ),
    message: expect.stringMatching(
      /^(?=.*2\s*個?群組)(?=.*3\s*筆支出)[^a-z]+$/iu,
    ),
    exportDate: expect.stringMatching(
      /^(?=.*匯出)(?=.*2026年11月18日 下午2:32)/u,
    ),
    wholePhone: expect.stringMatching(
      /^(?=.*匯入)(?=.*(?:取代|替換|覆寫|覆蓋))(?=.*(?:本機|這部|手機|裝置))(?=.*(?:所有|全部|整部|全數).{0,8}資料)/u,
    ),
    irreversible: expect.stringMatching(
      /(?:無法|不能|不可|沒辦法).{0,8}(?:復原|還原|撤銷|回復|取消|復原此操作)/u,
    ),
    choices: [
      [expect.stringMatching(/^[\p{Script=Han}]+$/u), 'cancel'],
      [expect.stringMatching(/取代|替換|覆寫|覆蓋/u), 'destructive'],
    ],
  });
});

test('[BACKUP-79.1] a replacement of the same name still belongs to the user after export and import', async () => {
  const source = newPhone();
  const app = await startOn(source);
  await deleteCategory('Shopping');
  await addCategory('Shopping');
  await editCategory('Travel', 'TRAVEL');
  await close(app);
  const { file } = await exportFrom(source);
  await startWithSamsData();
  await importFile(file);
  await openCategories();
  await leaveAndComeBack(() => setAppLanguage('zh-Hant'));
  const present = (name: string) => screen.queryAllByText(name).length > 0;
  expect(['餐飲', '購物', 'Shopping', '旅遊', 'TRAVEL'].map(present)).toEqual([
    true,
    false,
    true,
    false,
    true,
  ]);
});

test('[BACKUP-79.1] replacing an export preserves a rename back to the original in just one space', async () => {
  const source = newPhone();
  await writeData(source, { groups: [{ name: 'Holiday' }] });
  const app = await startOn(source);
  const group = dataIn(source.database).groups.map((row) => JSON.parse(row))[0]
    .id as string;
  await editCategory('Shopping', 'Books', undefined, group);
  await editCategory('Books', 'Shopping', undefined, group);
  await close(app);
  const { file } = await exportFrom(source);
  await startWithSamsData();
  await importFile(file);
  await openCategories(group);
  await leaveAndComeBack(() => setAppLanguage('zh-Hant'));
  expect({
    default: screen.queryAllByText('餐飲').length,
    user: screen.queryAllByText('Shopping').length,
    wrong: screen.queryAllByText('購物').length,
  }).toEqual({ default: 1, user: 1, wrong: 0 });
});

test.each([
  [
    'a different name',
    "UPDATE categories SET name='Books' WHERE name='Shopping'",
  ],
  [
    'different case',
    "UPDATE categories SET name='SHOPPING' WHERE name='Shopping'",
  ],
  [
    'another template',
    "UPDATE categories SET name='Travel' WHERE name='Shopping'",
  ],
  ['a missing category', "DELETE FROM categories WHERE name='Shopping'"],
  [
    'a different ID',
    "UPDATE categories SET id='another-' || id WHERE name='Shopping'",
  ],
  [
    'a category in another space',
    "UPDATE categories SET spaceId=(SELECT spaceId FROM categories WHERE name='Flights') WHERE name='Shopping' AND spaceId=(SELECT spaceId FROM categories WHERE name='Gym')",
  ],
])(
  '[BACKUP-80.1] refuses a default associated with %s before replacing any table',
  async (_what, sql) => {
    const { file } = await taylorsExport();
    const altered = edited(file, sql);
    const app = await startWithSamsData();
    const before = dataIn(phone.database);
    await chooseFile(altered);
    const response = await nextAlert(1);
    expectNothingChanged(app, before);
    expect(response).toEqual(CANNOT_USE_FILE);
  },
);
