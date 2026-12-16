import { DatabaseSync } from 'node:sqlite';
import { Alert } from 'react-native';
import { appMigrations } from '../../src/shell';
import {
  edited,
  newPhone,
  removePhones,
  resetPhones,
  type Phone,
} from './backup-app';
import {
  readings,
  rewriteBytes,
  rowsIn,
  type Stored,
} from './backup-stored-json-app';
import {
  DINNERS_CREATION,
  OWN_REPAYMENT_STAMP,
  OWN_STAMP,
  TEXTS,
  TEXT_COLUMNS_WITH_NO_TEXT,
  UNSENT_EVENT,
  expectCannotUse,
  expectReplace,
  taylorsFile,
  withARowInEachTable,
} from './backup-stored-json-file-app';
import { resetPhone } from './ledger-expense-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
} from './shell-appearance-app';

// Every text of an export file is UTF-8, or the file is not imported (BACKUP-63.1): the
// bytes the file stores are looked at, not the text a phone reads from them, which holds
// other characters where the bytes are wrong. Each test writes bytes into one text of the
// export file of backup-stored-json-file-app, which has a row in each table
// (withARowInEachTable), reads them back from the file as SQLite's hex writes them, picks
// the file with Import Data, and reads the alert.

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

/** The export file, with a row in each table. */
const theFile = async () => withARowInEachTable(await taylorsFile());

/** Bytes that are not UTF-8, each as hexadecimal digits. */
const NOT_UTF8: [name: string, hex: string][] = [
  ['ED A0 80, an encoded surrogate', 'EDA080'],
  ['C0 80, an overlong form', 'C080'],
  ['FF, which begins no character', 'FF'],
  ['F4 90 80 80, a code point above U+10FFFF', 'F4908080'],
  ['E4 B8, a character cut short', 'E4B8'],
];

/** The UTF-8 bytes of `text` as SQLite's hex writes them. */
const hexOf = (text: string) =>
  Buffer.from(text, 'utf8').toString('hex').toUpperCase();

/**
 * `file` with the bytes `hex` after the text `column` of `table` holds in the one row
 * `where` picks, which held `before`: still a text, and the bytes the file stores are those
 * of `before` and then `hex`.
 */
function writtenAfter(
  file: string,
  table: string,
  column: string,
  where: string,
  before: string,
  hex: string,
) {
  const stored = () =>
    rowsIn<{ hex: string; type: string }>(
      file,
      `SELECT hex("${column}") AS hex, typeof("${column}") AS type FROM "${table}" WHERE ${where}`,
    );
  expect(stored()).toEqual([{ hex: hexOf(before), type: 'text' }]);
  const written = edited(
    file,
    `UPDATE "${table}" SET "${column}" = CAST(CAST("${column}" AS BLOB) || X'${hex}' AS TEXT)
      WHERE ${where}`,
  );
  expect(
    rowsIn(
      written,
      `SELECT hex("${column}") AS hex, typeof("${column}") AS type FROM "${table}"
        WHERE CAST("${column}" AS BLOB) = X'${hexOf(before)}${hex}'`,
    ),
  ).toEqual([{ hex: `${hexOf(before)}${hex}`, type: 'text' }]);
  return written;
}

/**
 * The other ways of not being UTF-8 that BACKUP-63.1 names, which a reader of bytes that
 * looks only at how each character begins takes for characters.
 */
const ALSO_NOT_UTF8: [name: string, hex: string][] = [
  ['E0 80 80, an overlong form of three bytes', 'E08080'],
  ['F0 80 80 80, an overlong form of four bytes', 'F0808080'],
  ['80, which continues no character', '80'],
  ['ED A0 BD ED B8 80, the two encoded surrogates of U+1F600', 'EDA0BDEDB880'],
];

// Names, titles and notes

const TYPED: [
  name: string,
  table: string,
  column: string,
  where: string,
  held: string,
][] = [
  ["Dinner's title", 'expenses', 'title', "title = 'Dinner'", 'Dinner'],
  ["Dinner's note", 'expenses', 'note', "title = 'Dinner'", 'Oat milk'],
  ["Brisbane's name", 'groups', 'name', "name = 'Brisbane'", 'Brisbane'],
  ["Casey's name", 'group_members', 'name', "name = 'Casey'", 'Casey'],
  ["the local identity's name", 'local_identity', 'name', '1', 'Taylor'],
];

test.each(
  TYPED.flatMap(([name, table, column, where, held]) =>
    NOT_UTF8.map(
      ([bytes, hex]) => [name, bytes, table, column, where, held, hex] as const,
    ),
  ),
)(
  '[BACKUP-63.1] writes nothing and says the file cannot be used when %s is followed by the bytes %s',
  async (_name, _bytes, table, column, where, held, hex) => {
    const file = writtenAfter(await theFile(), table, column, where, held, hex);

    await expectCannotUse(phone, file);
  },
);

test.each(ALSO_NOT_UTF8)(
  "[BACKUP-63.1] writes nothing and says the file cannot be used when Dinner's title is followed by the bytes %s",
  async (_bytes, hex) => {
    const [, table, column, where, held] = TYPED[0];
    const file = writtenAfter(await theFile(), table, column, where, held, hex);

    await expectCannotUse(phone, file);
  },
);

// Inside a string of a text stored as JSON

/** The text inside a string of each of the seven texts, after which the bytes are written. */
const INSIDE: Record<string, string> = {
  [TEXTS[0][0]]: '"Dinner',
  [TEXTS[1][0]]: '"USD',
  [TEXTS[2][0]]: '"USD',
  [TEXTS[3][0]]: '"USD',
  [TEXTS[4][0]]: '"USD',
  [TEXTS[5][0]]: '"Supper',
  [TEXTS[6][0]]: '"Lunch',
};

/**
 * Writes the bytes `hex` after the first `find` of the stored text, inside a string of its
 * JSON, and expects the text a phone reads from the bytes, here Node's, to be JSON all the
 * same, with the replacement character where the bytes are wrong.
 */
function writeInside(file: string, stored: Stored, find: string, hex: string) {
  const written = rewriteBytes(file, stored, [], (bytes) => {
    const at = bytes.indexOf(Buffer.from(find, 'utf8'));
    expect(at).toBeGreaterThan(0);
    const end = at + Buffer.byteLength(find, 'utf8');
    return Buffer.concat([
      bytes.subarray(0, end),
      Buffer.from(hex, 'hex'),
      bytes.subarray(end),
    ]);
  });
  expect(written.toString('hex').toUpperCase()).toContain(
    `${hexOf(find)}${hex}`,
  );
  const read = written.toString('utf8');
  expect(read).toContain(`${find}\ufffd`);
  expect(readings(read).json).toBe(true);
}

test.each(TEXTS.map(([name, stored]) => [name, INSIDE[name], stored] as const))(
  '[BACKUP-63.1] writes nothing and says the file cannot be used when %s has the bytes ED A0 80 inside a string, after %s',
  async (_name, find, stored) => {
    const file = await theFile();
    writeInside(file, stored, find, 'EDA080');

    await expectCannotUse(phone, file);
  },
);

test.each(NOT_UTF8.slice(1))(
  '[BACKUP-63.1] writes nothing and says the file cannot be used when the content of an event waiting to upload has the bytes %s inside a string',
  async (_bytes, hex) => {
    const file = await theFile();
    writeInside(file, UNSENT_EVENT, '"USD', hex);

    await expectCannotUse(phone, file);
  },
);

// A stamp recorded as a text of its own

test.each<[string, Stored]>([
  ["the creation stamp recorded beside Dinner's record", DINNERS_CREATION],
  ['the stamp of the own money change recorded for Brunch', OWN_STAMP],
  [
    'the stamp of the own money change recorded for the repayment',
    OWN_REPAYMENT_STAMP,
  ],
])(
  '[BACKUP-63.1] writes nothing and says the file cannot be used when %s writes its device ID twice, first as the bytes ED A0 80 and then as phone-a',
  async (_name, stored) => {
    const file = await theFile();
    let before = '';
    const written = rewriteBytes(file, stored, [], (bytes) => {
      before = bytes.toString('utf8');
      return Buffer.concat([
        Buffer.from('{"device":"', 'utf8'),
        Buffer.from('EDA080', 'hex'),
        Buffer.from('",', 'utf8'),
        bytes.subarray(1),
      ]);
    });
    // JSON.parse reads the last device ID: the stamp is the one the app wrote.
    expect(JSON.parse(written.toString('utf8'))).toEqual(JSON.parse(before));
    expect(JSON.parse(before)).toMatchObject({ device: 'phone-a' });

    await expectCannotUse(phone, file);
  },
);

// Text another phone gave, and bytes after a NUL

const TOKYOS_REQUEST = "groupName = 'Tokyo'";

test.each([
  ['ED A0 80', 'EDA080'],
  ['NUL and then FF', '00FF'],
])(
  '[BACKUP-63.1] writes nothing and says the file cannot be used when the group name a join request stores is Tokyo followed by the bytes %s',
  async (_bytes, hex) => {
    const file = writtenAfter(
      await theFile(),
      'join_requests',
      'groupName',
      TOKYOS_REQUEST,
      'Tokyo',
      hex,
    );

    await expectCannotUse(phone, file);
  },
);

// Every text column

/** Every column of the app's tables declared TEXT, as its migrations make them. */
function textColumns() {
  const database = new DatabaseSync(':memory:');
  try {
    for (const migration of appMigrations) database.exec(migration);
    return (
      database
        .prepare(
          `SELECT tables.name AS "table", columns.name AS "column"
            FROM sqlite_master AS tables JOIN pragma_table_info(tables.name) AS columns
            WHERE tables.type = 'table' AND tables.name NOT LIKE 'sqlite%'
              AND columns.type = 'TEXT'
            ORDER BY tables.name, columns.cid`,
        )
        .all() as { table: string; column: string }[]
    ).map(({ table, column }) => [table, column] as const);
  } finally {
    database.close();
  }
}

/**
 * Those that hold text in the file, and the text column of the table that records the
 * migrations a file has run, which an import copies too.
 */
const withText = [
  ['_migrations', 'checksum'] as const,
  ...textColumns().filter(
    ([table, column]) =>
      !TEXT_COLUMNS_WITH_NO_TEXT.includes(`${table}.${column}`),
  ),
];

/**
 * What follows every text of a column: bytes that are not UTF-8 wherever they are read, and
 * bytes that are not UTF-8 after a NUL, which an iPhone does not read, so that no other
 * requirement refuses the text for what the phone reads of it.
 */
const AFTER_EVERY_TEXT: [name: string, hex: string][] = [
  ['ED A0 80', 'EDA080'],
  ['NUL and then FF', '00FF'],
];

test.each(
  withText.flatMap(([table, column]) =>
    AFTER_EVERY_TEXT.map(
      ([bytes, hex]) => [table, column, bytes, hex] as const,
    ),
  ),
)(
  '[BACKUP-63.1] writes nothing and says the file cannot be used when every text of %s holds in %s is followed by the bytes %s',
  async (table, column, _bytes, hex) => {
    const file = edited(
      await theFile(),
      `UPDATE "${table}" SET "${column}" = CAST(CAST("${column}" AS BLOB) || X'${hex}' AS TEXT)
        WHERE "${column}" IS NOT NULL`,
    );
    // Every text of the column ends with those bytes, and is still a text.
    expect(
      rowsIn(
        file,
        `SELECT count(*) > 0 AND count(*) = sum(
            typeof("${column}") = 'text' AND hex("${column}") LIKE '%${hex}') AS edited
          FROM "${table}" WHERE "${column}" IS NOT NULL`,
      ),
    ).toEqual([{ edited: 1 }]);

    await expectCannotUse(phone, file);
  },
);

// Text that is UTF-8

test('[BACKUP-63.1] asks to replace for the file with a row in each table, which holds text in every text column but those named as holding none', async () => {
  const file = await theFile();
  const held = (table: string, column: string) =>
    rowsIn<{ texts: number }>(
      file,
      `SELECT count(*) AS texts FROM "${table}" WHERE typeof("${column}") = 'text'`,
    )[0].texts;
  // A text column a later migration adds is named here until the file holds text in it.
  expect(
    textColumns()
      .filter(([table, column]) => held(table, column) === 0)
      .map(([table, column]) => `${table}.${column}`),
  ).toEqual(TEXT_COLUMNS_WITH_NO_TEXT);
  expect(withText.length).toBeGreaterThan(100);
  // One event of this phone waits to upload, and another is confirmed and still kept.
  expect(
    rowsIn(
      file,
      `SELECT id IN (SELECT eventId FROM sync_uploaded_events) AS confirmed, count(*) AS events
        FROM sync_outbox GROUP BY confirmed ORDER BY confirmed`,
    ),
  ).toEqual([
    { confirmed: 0, events: 1 },
    { confirmed: 1, events: 1 },
  ]);
  expect(
    rowsIn(
      file,
      `SELECT count(*) AS waiting FROM sync_outbox
        WHERE id NOT IN (SELECT eventId FROM sync_uploaded_events) AND ${UNSENT_EVENT.where}`,
    ),
  ).toEqual([{ waiting: 1 }]);

  await expectReplace(phone, file);
});

test.each<[string, string, string]>([
  [
    'two Chinese characters, a four-byte emoji, the line separator and x',
    '晚餐 🍜\u2028x',
    'E6999AE9A49020F09F8D9CE280A878',
  ],
  [
    'Dinner followed by the replacement character itself, written EF BF BD',
    'Dinner\ufffd',
    '44696E6E6572EFBFBD',
  ],
  [
    'the bytes of U+D7FF, U+E000 and U+10FFFF',
    '\ud7ff\ue000\u{10ffff}',
    'ED9FBFEE8080F48FBFBF',
  ],
])(
  "[BACKUP-63.1] asks to replace when Dinner's title is %s",
  async (_what, title, hex) => {
    expect(hexOf(title)).toBe(hex);
    const file = edited(
      await theFile(),
      `UPDATE expenses SET title = CAST(X'${hex}' AS TEXT) WHERE title = 'Dinner'`,
    );
    expect(
      rowsIn(
        file,
        `SELECT title, typeof(title) AS type FROM expenses WHERE hex(title) = '${hex}'`,
      ),
    ).toEqual([{ title, type: 'text' }]);

    await expectReplace(phone, file);
  },
);

test('[BACKUP-63.1] asks to replace when the group name a join request stores is Tokyo followed by NUL and then x', async () => {
  const file = writtenAfter(
    await theFile(),
    'join_requests',
    'groupName',
    TOKYOS_REQUEST,
    'Tokyo',
    '0078',
  );

  await expectReplace(phone, file);
});
