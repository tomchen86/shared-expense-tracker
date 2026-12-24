import * as fs from 'node:fs';
import * as path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Alert } from 'react-native';
import { screen } from '@testing-library/react-native';
import { listCategories } from '../../src/categories';
import { listGroups, type Group } from '../../src/groups';
import type { LocalIdentity } from '../../src/shell';
import type { Database } from '../../src/storage';
import { applySyncEvents, makeReadOnlyCopy, shareGroup } from '../../src/sync';
import {
  CANNOT_USE_FILE,
  REPLACE,
  alertsShown,
  chooseFile,
  dataIn,
  edited,
  exportFrom,
  fileWith,
  newPhone,
  nextAlert,
  removePhones,
  resetPhones,
  startOn,
  writeData,
  writeSamsData,
  writeTaylorsData,
  type ExportFile,
  type Phone,
} from './backup-app';
import { resetPhone } from './ledger-expense-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from './shell-appearance-app';
import { MINUTE, PHONE, at, created, relayed } from './sync-app';

// Runs on iOS, on a development build, as backup-own-ids.test.tsx does: each test starts the
// app on a phone of its own (backup-app), in Taipei at 2026-11-18 14:32. The export files
// come from the app's own Export Data, and the ones that cannot be imported are copies of
// those, edited as the SQLite databases they are (ADR-0020). Each edit changes one text, or
// one stored record, so that it is the only thing in the file that breaks a rule, and each
// test first reads the edit back from the file.
//
// The texts a person types hold no control character (BACKUP-54.2), and a shared ledger's
// stored records follow what every phone asks of an event and a snapshot: a group's or a
// member's record has a UUID for its ID (SYNC-467.1), and its texts hold no control
// character (SYNC-468.1), which is BACKUP-55.1 (issues #372 and #390).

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
 * An export file of Taylor's data, as the backup spec's Purpose describes it: no shared
 * ledger; the personal expenses Coffee run and Train, and Lunch in the Trash; Brisbane
 * with Casey, the former member Blake and Dinner; archived Tokyo; the categories Gym and
 * Flights.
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

/** Lunch, an expense another phone adds. */
const LUNCH = 'b0000000-0000-4000-8000-000000000001';
/** A record ID the app could have written, for a record a test adds to the file. */
const LUNCH_AGAIN = 'b0000000-0000-4000-8000-0000000000aa';
/** A member ID the app could have written, for a member record a test adds to the file. */
const DANA = 'd4a1b2c3-0e5f-4a6b-9c7d-8e9f0a1b2c3d';

/** Does `work` on the phone's data while the app is closed, with the phone's clock at `ms`. */
async function onPhone(
  on: Phone,
  ms: number,
  work: (database: Database, identity: LocalIdentity) => Promise<void>,
) {
  jest.useFakeTimers();
  jest.setSystemTime(ms);
  await writeData(on, {}, work);
}

async function groupNamed(database: Database, name: string): Promise<Group> {
  const group = (await listGroups(database)).find(
    (candidate) => candidate.name === name,
  );
  if (group === undefined) throw new Error(`No group named ${name}`);
  return group;
}

const memberOf = (group: Group, name: string) =>
  group.members.find((member) => member.name === name)!.id;

/** Lunch for 30.00 in Brisbane as another phone adds it: Casey pays, and Taylor and Casey share it. */
async function lunchUnits(database: Database) {
  const brisbane = await groupNamed(database, 'Brisbane');
  const casey = memberOf(brisbane, 'Casey');
  const food = (await listCategories(database, brisbane.id)).find(
    (category) => category.name === 'Food & Dining',
  )!;
  return {
    title: 'Lunch',
    date: '2026-11-18',
    note: null,
    category: { id: food.id, name: food.name, color: food.color },
    money: {
      amountMinor: 3000,
      currency: 'USD',
      payments: [{ participant: casey, amountMinor: 3000 }],
      shares: [
        { participant: memberOf(brisbane, 'Taylor'), amountMinor: 1500 },
        { participant: casey, amountMinor: 1500 },
      ],
    },
    trashed: false,
  };
}

/**
 * An export file of a phone of Taylor's, device `phone-a`, on which Brisbane, with Casey,
 * Blake, the category Fuel and Dinner (100.01 USD that Casey paid), is a shared ledger
 * since T, and has Lunch, which another phone added a minute later. With `copy`, Brisbane
 * became a read-only copy a minute after that.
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
        categories: [{ name: 'Fuel', group: 'Brisbane' }],
        expenses: [
          {
            title: 'Dinner',
            amount: '100.01',
            date: '2026-11-12',
            group: 'Brisbane',
            paidBy: 'Casey',
          },
        ],
      },
      async (database) => {
        const { id } = await groupNamed(database, 'Brisbane');
        await shareGroup(database, { groupId: id, device: PHONE });
      },
    );
    await onPhone(taylors, T + MINUTE, async (database) => {
      const { id } = await groupNamed(database, 'Brisbane');
      await applySyncEvents(database, id, [
        relayed(
          created('expense', LUNCH, at(T + MINUTE), await lunchUnits(database)),
        ),
      ]);
    });
    if (!copy) return exportFrom(taylors, iso(T + 2 * MINUTE));
    await onPhone(taylors, T + 2 * MINUTE, async (database) => {
      const { id } = await groupNamed(database, 'Brisbane');
      await makeReadOnlyCopy(database, id, 'left');
    });
    return exportFrom(taylors, iso(T + 3 * MINUTE));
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

// The texts a person types (BACKUP-54.2)

const NUL = '\u0000';
const LINE_FEED = '\n';
const TAB = '\t';
const CARRIAGE_RETURN = '\r';
const ESCAPE = '\u001b';
const DEL = '\u007f';
const NEXT_LINE = '\u0085';

const BRISBANE = "(SELECT id FROM groups WHERE name = 'Brisbane')";
const DINNER = "(SELECT id FROM expenses WHERE title = 'Dinner')";

/**
 * An edit of one text of an export file: the SQL that stores `text` there, and SQL that
 * reads 1 as `edited` once the file holds exactly that text there, given in hexadecimal.
 */
interface TextEdit {
  sql: (text: string) => string;
  holds: (hex: string) => string;
}

/** Gives the expense titled `title` the title `text`. */
const titleOf = (title: string, where = '1'): TextEdit => ({
  sql: (text) =>
    `UPDATE expenses SET title = ${sqlText(text)} WHERE title = '${title}'`,
  holds: (hex) =>
    `SELECT count(*) = 1 AND (hex(title) = '${hexOf(title)}'
        OR NOT EXISTS (SELECT 1 FROM expenses WHERE hex(title) = '${hexOf(title)}')) AS edited
      FROM expenses WHERE hex(title) = '${hex}' AND ${where}`,
});

/** One column of the expense titled `title`, as an edit; `set` is what else the edit sets, and `and` what else must then be so. */
const ofExpense = (
  title: string,
  column: string,
  set = '',
  and = '1',
): TextEdit => ({
  sql: (text) =>
    `UPDATE expenses SET ${set}${column} = ${sqlText(text)} WHERE title = '${title}'`,
  holds: (hex) =>
    `SELECT hex(${column}) = '${hex}' AND ${and} AS edited FROM expenses WHERE title = '${title}'`,
});

/** One column of Coffee run, a personal expense, as an edit. */
const ofCoffeeRun = (column: string, set?: string, and?: string) =>
  ofExpense('Coffee run', column, set, and);

/** Gives Coffee run the note `text`. */
const NOTE_OF_COFFEE_RUN = ofCoffeeRun('note');

/** Gives Coffee run `text` as the name its category had when it was saved. */
const CATEGORY_NAME_OF_COFFEE_RUN = ofCoffeeRun('categoryName');

/** Gives Coffee run a store named `text`, with no address and no position. */
const STORE_NAME_OF_COFFEE_RUN = ofCoffeeRun(
  'storeName',
  '',
  'storeAddress IS NULL AND storeLatitude IS NULL AND storeLongitude IS NULL',
);

/** Gives Coffee run the store Starbucks at the address `text`, with no position. */
const STORE_ADDRESS_OF_COFFEE_RUN = ofCoffeeRun(
  'storeAddress',
  "storeName = 'Starbucks', ",
  "storeName = 'Starbucks' AND storeLatitude IS NULL AND storeLongitude IS NULL",
);

/**
 * Stores Brisbane's Dinner as split By item, in place of the way it was stored with: one
 * item of 20.00 for everyone in the split, named `text`, and what is left over split equally
 * between everyone (LEDGER-287.5).
 */
const FIRST_ITEM_OF_DINNER: TextEdit = {
  sql: (text) =>
    `DELETE FROM expense_splits WHERE expenseId = ${DINNER};
    INSERT INTO expense_splits_by_amount (expenseId, leftOver, way)
      VALUES (${DINNER}, 'equally', 'item');
    INSERT INTO expense_split_items (expenseId, position, name, amountMinor)
      VALUES (${DINNER}, 1, ${sqlText(text)}, 2000)`,
  holds: (hex) =>
    `SELECT count(*) = 1 AND hex(max(item.name)) = '${hex}' AS edited
      FROM expense_split_items AS item
      JOIN expense_splits_by_amount AS split ON split.expenseId = item.expenseId
      WHERE item.expenseId = ${DINNER} AND split.way = 'item' AND split.leftOver = 'equally'
        AND NOT EXISTS (SELECT 1 FROM expense_splits WHERE expenseId = ${DINNER})`,
};

/** Gives the row of `table` named `name`, which `where` is true of, the name `text`. */
const nameIn = (table: string, name: string, where = '1'): TextEdit => ({
  sql: (text) =>
    `UPDATE ${table} SET name = ${sqlText(text)} WHERE name = '${name}'`,
  holds: (hex) =>
    `SELECT count(*) = 1
        AND NOT EXISTS (SELECT 1 FROM ${table} WHERE hex(name) = '${hexOf(name)}') AS edited
      FROM ${table} WHERE hex(name) = '${hex}' AND ${where}`,
});

const NAME_OF_GYM = nameIn('categories', 'Gym');
const NAME_OF_BRISBANE = nameIn('groups', 'Brisbane', 'archived = 0');
const NAME_OF_ARCHIVED_TOKYO = nameIn('groups', 'Tokyo', 'archived = 1');
const NAME_OF_CASEY = nameIn('group_members', 'Casey', 'removed = 0');
const NAME_OF_FORMER_MEMBER_BLAKE = nameIn(
  'group_members',
  'Blake',
  'removed = 1',
);

/** Gives the local identity the name `text`. */
const YOUR_NAME: TextEdit = {
  sql: (text) => `UPDATE local_identity SET name = ${sqlText(text)}`,
  holds: (hex) =>
    `SELECT count(*) = 1 AND hex(max(name)) = '${hex}' AS edited FROM local_identity`,
};

/**
 * Adds a join request this phone sent, which the phone that got it asks to choose again
 * for (SHARING-225.1), under the name `text`: the join form opens with that name.
 */
const JOIN_REQUEST_NAME: TextEdit = {
  sql: (text) =>
    `INSERT INTO join_requests (code, secret, groupName, name, sent, outcome)
      VALUES ('3q2-7wEjRWeJq83vEjRWeA', 'AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8',
        'Brisbane', ${sqlText(text)}, 1, 'choose-again')`,
  holds: (hex) =>
    `SELECT count(*) = 1 AND hex(max(name)) = '${hex}' AS edited FROM join_requests`,
};

/** `file` with `text` stored by `edit`, once the file is seen to hold exactly that text there. */
function withText(file: string, edit: TextEdit, text: string) {
  const copy = edited(file, edit.sql(text));
  // The edit did what it says.
  expect(rowsIn(copy, edit.holds(hexOf(text)))).toEqual([{ edited: 1 }]);
  return copy;
}

describe('BACKUP-54.2', () => {
  test.each<[string, string]>([
    ['NUL in the middle', `Coffee${NUL} run`],
    ['a line feed at its end', `Coffee run${LINE_FEED}`],
    ['a tab at its end', `Coffee run${TAB}`],
    ['a carriage return at its end', `Coffee run${CARRIAGE_RETURN}`],
    ['DEL at its end', `Coffee run${DEL}`],
    ['U+0085 at its end', `Coffee run${NEXT_LINE}`],
  ])(
    "[BACKUP-54.2] writes nothing and says the file cannot be used when a personal expense's title holds %s",
    async (_what, title) => {
      await expectCannotUse(
        withText(await taylorsFile(), titleOf('Coffee run'), title),
      );
    },
  );

  test.each<[string, string]>([
    [
      'a carriage return before its line feed',
      `Oat milk${CARRIAGE_RETURN}${LINE_FEED}No sugar`,
    ],
    ['NUL', `Oat${NUL} milk`],
    ['U+001B', `Oat milk${ESCAPE}`],
  ])(
    "[BACKUP-54.2] writes nothing and says the file cannot be used when an expense's note holds %s",
    async (_what, note) => {
      await expectCannotUse(
        withText(await taylorsFile(), NOTE_OF_COFFEE_RUN, note),
      );
    },
  );

  test.each<[string, TextEdit, string]>([
    [
      'the category name saved with an expense holds NUL',
      CATEGORY_NAME_OF_COFFEE_RUN,
      `Food${NUL}`,
    ],
    [
      "an expense's store name holds a tab",
      STORE_NAME_OF_COFFEE_RUN,
      `Star${TAB}bucks`,
    ],
    [
      "an expense's store address is two lines with a line feed between them",
      STORE_ADDRESS_OF_COFFEE_RUN,
      `No. 7, Section 5${LINE_FEED}Xinyi Road`,
    ],
    [
      'the first item of an expense split By item is named Wine with NUL',
      FIRST_ITEM_OF_DINNER,
      `Wine${NUL}`,
    ],
  ])(
    '[BACKUP-54.2] writes nothing and says the file cannot be used when %s',
    async (_what, edit, text) => {
      await expectCannotUse(withText(await taylorsFile(), edit, text));
    },
  );

  test.each<[string, TextEdit, string]>([
    ["a category's name holds a line feed", NAME_OF_GYM, `Gy${LINE_FEED}m`],
    ["a group's name holds NUL", NAME_OF_BRISBANE, `Bris${NUL}bane`],
    [
      "an archived group's name holds a tab",
      NAME_OF_ARCHIVED_TOKYO,
      `To${TAB}kyo`,
    ],
    ["a member's name ends with DEL", NAME_OF_CASEY, `Casey${DEL}`],
    [
      "a former member's name holds NUL",
      NAME_OF_FORMER_MEMBER_BLAKE,
      `Bla${NUL}ke`,
    ],
    ['your name ends with U+0085', YOUR_NAME, `Taylor${NEXT_LINE}`],
    [
      'the name of a join request this phone sent ends with NUL',
      JOIN_REQUEST_NAME,
      `Taylor${NUL}`,
    ],
    [
      'the name of a join request this phone sent ends with a line feed',
      JOIN_REQUEST_NAME,
      `Taylor${LINE_FEED}`,
    ],
  ])(
    '[BACKUP-54.2] writes nothing and says the file cannot be used when %s',
    async (_what, edit, text) => {
      await expectCannotUse(withText(await taylorsFile(), edit, text));
    },
  );

  test('[BACKUP-54.2] writes nothing and says the file cannot be used when the title of an expense in the Trash holds NUL', async () => {
    await expectCannotUse(
      withText(
        await taylorsFile(),
        titleOf('Lunch', 'trashOrder IS NOT NULL'),
        `Lun${NUL}ch`,
      ),
    );
  });

  test("[BACKUP-54.2] writes nothing and says the file cannot be used when the stored title of a shared ledger's expense holds NUL and its record does not", async () => {
    const file = await ledgerFile();
    const copy = edited(
      file,
      `UPDATE expenses SET title = ${sqlText(`Din${NUL}ner`)} WHERE title = 'Dinner'`,
    );
    // The edit did what it says: the stored expense alone, in a ledger that syncs.
    expect(
      rowsIn(
        copy,
        `SELECT hex(e.title) AS held, json_extract(r.record, '$.units.title.value') AS recorded,
            (SELECT readOnly FROM sync_groups WHERE groupId = e.spaceId) AS readOnly
          FROM expenses e JOIN sync_records r ON r.type = 'expense' AND r.id = e.id
          WHERE e.id <> '${LUNCH}'`,
      ),
    ).toEqual([
      { held: hexOf(`Din${NUL}ner`), recorded: 'Dinner', readOnly: null },
    ]);

    await expectCannotUse(copy);
  });

  test("[BACKUP-54.2] writes nothing and says the file cannot be used when the stored name of a read-only copy's member holds a line feed and its record does not", async () => {
    const file = await ledgerFile({ copy: true });
    const copy = edited(
      file,
      `UPDATE group_members SET name = ${sqlText(`Casey${LINE_FEED}`)} WHERE name = 'Casey'`,
    );
    expect(
      rowsIn(
        copy,
        `SELECT hex(m.name) AS held, json_extract(r.record, '$.units.name.value') AS recorded,
            (SELECT readOnly FROM sync_groups WHERE groupId = m.groupId) AS readOnly
          FROM group_members m JOIN sync_records r ON r.type = 'member' AND r.id = m.id
          WHERE hex(m.name) LIKE '${hexOf('Casey')}%'`,
      ),
    ).toEqual([
      { held: hexOf(`Casey${LINE_FEED}`), recorded: 'Casey', readOnly: 'left' },
    ]);

    await expectCannotUse(copy);
  });

  test("[BACKUP-54.2] asks to replace when an expense's note is two lines with a line feed between them and a tab in the second", async () => {
    await expectReplace(
      withText(
        await taylorsFile(),
        NOTE_OF_COFFEE_RUN,
        `Oat milk${LINE_FEED}No sugar${TAB}please`,
      ),
    );
  });

  test.each<[string, TextEdit, string]>([
    [
      "an expense's title is 晚餐 and an emoji",
      titleOf('Coffee run'),
      '晚餐 🍜',
    ],
    [
      "an expense's title holds a line separator",
      titleOf('Coffee run'),
      'Coffee\u2028run',
    ],
    [
      "a member's name holds a letter outside ASCII and a no-break space",
      NAME_OF_CASEY,
      'Zoë\u00a0K.',
    ],
    // What the refusals above start from, with a text of letters only.
    [
      "an expense's store name is Starbucks",
      STORE_NAME_OF_COFFEE_RUN,
      'Starbucks',
    ],
    [
      "an expense's store address is one line",
      STORE_ADDRESS_OF_COFFEE_RUN,
      'No. 7, Section 5, Xinyi Road',
    ],
    [
      'the first item of an expense split By item is named Wine',
      FIRST_ITEM_OF_DINNER,
      'Wine',
    ],
    [
      'the category name saved with an expense is Food',
      CATEGORY_NAME_OF_COFFEE_RUN,
      'Food',
    ],
    [
      'a join request this phone sent is named Taylor',
      JOIN_REQUEST_NAME,
      'Taylor',
    ],
  ])('[BACKUP-54.2] asks to replace when %s', async (_what, edit, text) => {
    await expectReplace(withText(await taylorsFile(), edit, text));
  });
});

// A shared ledger's stored records (BACKUP-55.1)

const CASEY = "(SELECT id FROM group_members WHERE name = 'Casey')";

/**
 * SQL that adds to the file a copy of Casey's member record of the shared ledger: `column`,
 * an SQL expression, is its ID column, and its JSON writes the ID `json`. `type`, an SQL
 * expression, is the record type the row gives beside the ID.
 */
const copyOfCaseysRecord = (column: string, json: string, type = 'type') =>
  `INSERT INTO sync_records (groupId, type, id, created, record, seeded)
    SELECT groupId, ${type}, ${column}, created, replace(record, ${CASEY}, '${json}'), seeded
    FROM sync_records WHERE type = 'member' AND id = ${CASEY}`;

/** A record the file holds: its row's type and ID, and its JSON, parsed. */
interface Stored {
  type: string;
  id: string;
  record: {
    type?: string;
    id?: string;
    units: Record<string, { value: unknown } | null>;
  };
}

/** The file's stored records that `where`, an SQL condition, picks, in the order of their IDs. */
function recordsIn(file: string, where: string): Stored[] {
  return (
    rowsIn(
      file,
      `SELECT type, id, record FROM sync_records WHERE ${where} ORDER BY type, id`,
    ) as { type: string; id: string; record: string }[]
  ).map(({ type, id, record }) => ({
    type,
    id,
    record: JSON.parse(record) as Stored['record'],
  }));
}

/** The value a stored record's unit holds. */
const valueOf = (stored: Stored | undefined, unit: string) =>
  stored?.record.units[unit]?.value;

/** The file's member records beside the three of Taylor, Casey and Blake. */
const addedMembers = (file: string) =>
  recordsIn(
    file,
    "type = 'member' AND id NOT IN (SELECT id FROM group_members) OR type <> 'member' AND json_extract(record, '$.type') = 'member'",
  ).map(({ type, id, record }) => ({
    type,
    id,
    json: record.id,
    jsonType: record.type,
    name: valueOf({ type, id, record }, 'name'),
  }));

/**
 * SQL that gives the unit `unit` of the stored record of `type` that `which`, an SQL
 * condition, picks the value `text`, written into the record's JSON as JSON writes a string.
 */
const recordedText = (
  type: string,
  which: string,
  unit: string,
  text: string,
  table = 'sync_records',
  path = '$',
) =>
  `UPDATE ${table} SET ${table === 'sync_records' ? 'record' : 'state'} = json_set(
      ${table === 'sync_records' ? 'record' : 'state'},
      '${path}.units.${unit}.value', json('${jsonLiteral(text)}'))
    WHERE type = '${type}' AND ${which}`;

/** `text` as JSON writes a string, every character by its code unit, inside an SQL string. */
const jsonLiteral = (text: string) =>
  `"${Array.from(
    { length: text.length },
    (_unused, index) =>
      `\\u${text.charCodeAt(index).toString(16).padStart(4, '0')}`,
  ).join('')}"`;

const THE_GROUP = '1';
const IS_LUNCH = `id = '${LUNCH}'`;
const IS_CASEY = `id = ${CASEY}`;
const IS_FUEL = "id = (SELECT id FROM categories WHERE name = 'Fuel')";

/**
 * SQL that keeps a received result beside Lunch's record (SYNC-351.1): Lunch's record as it
 * is. Its ID column is Lunch's record's, which its foreign key asks for.
 */
const RECEIVED_BESIDE_LUNCH = `INSERT OR REPLACE INTO sync_received (groupId, type, id, state)
  SELECT groupId, type, id, json_object(
    'record', json(record),
    'created', json(created),
    'seeded', json(CASE seeded WHEN 1 THEN 'true' ELSE 'false' END))
  FROM sync_records WHERE type = 'expense' AND id = '${LUNCH}'`;

/** The title the received result beside Lunch's record holds, and the one Lunch's record holds. */
function lunchTitlesIn(file: string) {
  const [received] = rowsIn(
    file,
    `SELECT state FROM sync_received WHERE type = 'expense' AND id = '${LUNCH}'`,
  ) as { state: string }[];
  const state =
    received === undefined
      ? undefined
      : (JSON.parse(received.state) as { record: Stored['record'] });
  const [lunch] = recordsIn(file, `type = 'expense' AND ${IS_LUNCH}`);
  return {
    received: state?.record.units.title?.value,
    recorded: valueOf(lunch, 'title'),
  };
}

/**
 * An SQL expression, over a row of `sync_records`, for the money of its record with a
 * split By item between the people who share it, whose one row, 20.00 for everyone, is
 * named `name`; what is left over is split equally between everyone.
 */
const moneyByItem = (name: string) =>
  `json_set(json_extract(record, '$.units.money.value'), '$.split', json_object(
      'way', 'item',
      'participants', json((SELECT json_group_array(json_extract(share.value, '$.participant'))
        FROM json_each(record, '$.units.money.value.shares') AS share)),
      'rows', json_array(json_object(
        'amountMinor', 2000, 'participants', json_array(), 'name', json('${jsonLiteral(name)}'))),
      'rest', json_object('kind', 'equally', 'participants', json_array())))`;

/** SQL that keeps an own money change of Dinner (SYNC-14.2): the money of Dinner's record with {@link moneyByItem}'s split. */
const ownMoneyOfDinnerByItem = (name: string) =>
  `INSERT OR REPLACE INTO sync_own_money (expenseId, stamp, money, overridden)
    SELECT id, json_extract(record, '$.units.money.stamp'), ${moneyByItem(name)}, 0
    FROM sync_records WHERE type = 'expense' AND id = ${DINNER}`;

/** The own money change of Dinner the file keeps: the name of its split's first row, and whether the rest is a split By item of Dinner's own money. */
function ownMoneyIn(file: string) {
  const rows = rowsIn(
    file,
    `SELECT own.stamp, own.money, r.record FROM sync_own_money AS own
      JOIN sync_records r ON r.type = 'expense' AND r.id = own.expenseId
      WHERE own.expenseId = ${DINNER}`,
  ) as { stamp: string; money: string; record: string }[];
  return rows.map(({ stamp, money, record }) => {
    const own = JSON.parse(money) as {
      shares: { participant: string }[];
      split: {
        way: string;
        participants: string[];
        rows: { name: string }[];
      };
    };
    const recorded = (
      JSON.parse(record) as {
        units: { money: { value: object; stamp: object } };
      }
    ).units.money;
    return {
      name: own.split.rows[0]?.name,
      way: own.split.way,
      betweenTheSharers:
        JSON.stringify(own.split.participants) ===
        JSON.stringify(own.shares.map(({ participant }) => participant)),
      moneyOfTheRecord:
        JSON.stringify({ ...own, split: undefined }) ===
        JSON.stringify(recorded.value),
      stampOfTheRecord: stamp === JSON.stringify(recorded.stamp),
    };
  });
}

/** SQL that gives Lunch's record `name` as the name of the category saved with it. */
const categoryNameOfLunch = (name: string) =>
  `UPDATE sync_records SET record = json_set(record,
      '$.units.category.value.name', json('${jsonLiteral(name)}'))
    WHERE type = 'expense' AND ${IS_LUNCH}`;

/**
 * SQL that gives Lunch's record a store named `name` at the address `address`, with no
 * position, at its title's stamp; with `shortAddress` as its short address when it is given.
 */
const storeOfLunch = (
  name: string,
  address: string | null = null,
  shortAddress?: string,
) =>
  `UPDATE sync_records SET record = json_set(record, '$.units.store', json_object(
      'value', json_object('name', json('${jsonLiteral(name)}'),
        'address', ${address === null ? 'NULL' : `json('${jsonLiteral(address)}')`},
        ${shortAddress === undefined ? '' : `'shortAddress', json('${jsonLiteral(shortAddress)}'),`}
        'latitude', NULL, 'longitude', NULL),
      'stamp', json_extract(record, '$.units.title.stamp')))
    WHERE type = 'expense' AND ${IS_LUNCH}`;

/** SQL that gives the money of Lunch's record {@link moneyByItem}'s split, whose one row is named `name`. */
const moneyOfLunchByItem = (name: string) =>
  `UPDATE sync_records SET record = json_set(record, '$.units.money.value', json(${moneyByItem(name)}))
    WHERE type = 'expense' AND ${IS_LUNCH}`;

/** The category name, the store's name, address, latitude and any short address, and the names of the split's rows that Lunch's record holds. */
function textsInsideLunch(file: string) {
  const [lunch] = recordsIn(file, `type = 'expense' AND ${IS_LUNCH}`);
  const category = valueOf(lunch, 'category') as { name: string };
  const store = valueOf(lunch, 'store') as {
    name: string;
    address: string | null;
    latitude: number | null;
    shortAddress?: string;
  } | null;
  const money = valueOf(lunch, 'money') as {
    split?: { rows?: { name: string }[] } | null;
  };
  return [
    category.name,
    ...(store
      ? [store.name, String(store.address), String(store.latitude)]
      : []),
    ...(store?.shortAddress === undefined ? [] : [store.shortAddress]),
    ...(money.split?.rows ?? []).map(({ name }) => name),
  ];
}

/** A user ID the app could have written, for a roster entry a test adds. */
const USER_ID = 'a5e70000-0000-4000-8000-00000000000b';
const BOX_KEY =
  'bc908a559c76aef30842db38b5e1844f63847c087cf94b793fe477da10d44e75';

/**
 * SQL that adds to the shared ledger the roster entry of a phone `phone-b`: it represents
 * the member `memberId`, an SQL expression, for the user `userId`, at Lunch's stamp.
 */
const rosterEntry = (memberId: string, userId: string) =>
  `INSERT INTO sync_records (groupId, type, id, created, record, seeded)
    SELECT groupId, 'device', 'phone-b', created, json_object(
      'type', 'device', 'id', 'phone-b', 'units', json_object('member', json_object(
        'value', json_object('memberId', ${memberId}, 'userId', '${userId}', 'boxKey', '${BOX_KEY}'),
        'stamp', json(created)))), 0
    FROM sync_records WHERE type = 'expense' AND ${IS_LUNCH}`;

/** SQL that keeps a received result beside phone-b's roster entry, in which it represents the user `userId`. */
const receivedBesideRosterEntry = (userId: string) =>
  `INSERT INTO sync_received (groupId, type, id, state)
    SELECT groupId, type, id, json_object(
      'record', json_set(json(record), '$.units.member.value.userId', '${userId}'),
      'created', json(created),
      'seeded', json('false'))
    FROM sync_records WHERE type = 'device' AND id = 'phone-b'`;

/** Whom phone-b's roster entry represents, in its record and in the received result beside it. */
function rosterIn(file: string) {
  const [entry] = recordsIn(file, "type = 'device' AND id = 'phone-b'");
  const [received] = rowsIn(
    file,
    "SELECT state FROM sync_received WHERE type = 'device' AND id = 'phone-b'",
  ) as { state: string }[];
  const caseyId = (rowsIn(file, `SELECT ${CASEY} AS id`) as { id: string }[])[0]
    .id;
  const whom = (member: unknown) => {
    const { memberId, userId } = member as {
      memberId: string;
      userId: string;
    };
    return { memberId: memberId === caseyId ? 'Casey' : memberId, userId };
  };
  return {
    recorded: whom(valueOf(entry, 'member')),
    received:
      received === undefined
        ? undefined
        : whom(
            (JSON.parse(received.state) as { record: Stored['record'] }).record
              .units.member?.value,
          ),
  };
}

describe('BACKUP-55.1', () => {
  test.each<[string, string]>([
    ['dana', 'dana'],
    ['the first and the last visible character', '!~'],
    ['a UUID in capitals', DANA.toUpperCase()],
    ['a version-1 UUID', 'd4a1b2c3-0e5f-1a6b-9c7d-8e9f0a1b2c3d'],
  ])(
    "[BACKUP-55.1] writes nothing and says the file cannot be used when a shared ledger has a member record like Casey's whose ID, in its column and in its JSON, is %s",
    async (_what, id) => {
      const copy = edited(
        await ledgerFile(),
        copyOfCaseysRecord(`'${id}'`, id),
      );
      // The edit did what it says: one more member record, with no member beside it.
      expect(addedMembers(copy)).toEqual([
        { type: 'member', id, json: id, jsonType: 'member', name: 'Casey' },
      ]);
      expect(rowsIn(copy, 'SELECT readOnly FROM sync_groups')).toEqual([
        { readOnly: null },
      ]);

      await expectCannotUse(copy);
    },
  );

  test.each<[string, string, string]>([
    ['whose ID column alone is dana', 'dana', DANA],
    ['whose JSON alone writes the ID dana', DANA, 'dana'],
  ])(
    "[BACKUP-55.1] writes nothing and says the file cannot be used when a shared ledger has a member record like Casey's %s, the other being a UUID",
    async (_what, column, json) => {
      const copy = edited(
        await ledgerFile(),
        copyOfCaseysRecord(`'${column}'`, json),
      );
      expect(addedMembers(copy)).toEqual([
        { type: 'member', id: column, json, jsonType: 'member', name: 'Casey' },
      ]);

      await expectCannotUse(copy);
    },
  );

  test('[BACKUP-55.1] writes nothing and says the file cannot be used when a shared ledger has a second group record, named Tokyo, whose ID is tokyo', async () => {
    const copy = edited(
      await ledgerFile(),
      `INSERT INTO sync_records (groupId, type, id, created, record, seeded)
        SELECT groupId, type, 'tokyo', created,
          json_set(replace(record, ${BRISBANE}, 'tokyo'), '$.units.name.value', 'Tokyo'), seeded
        FROM sync_records WHERE type = 'group'`,
    );
    expect(
      recordsIn(copy, "type = 'group'").map((stored) => [
        stored.id === stored.record.id,
        stored.id.length,
        valueOf(stored, 'name'),
      ]),
    ).toEqual([
      [true, 36, 'Brisbane'],
      [true, 5, 'Tokyo'],
    ]);

    await expectCannotUse(copy);
  });

  test("[BACKUP-55.1] writes nothing and says the file cannot be used when a shared ledger has a record whose row says category and whose JSON is a member's, under the ID dana", async () => {
    const copy = edited(
      await ledgerFile(),
      copyOfCaseysRecord("'dana'", 'dana', "'category'"),
    );
    expect(addedMembers(copy)).toEqual([
      {
        type: 'category',
        id: 'dana',
        json: 'dana',
        jsonType: 'member',
        name: 'Casey',
      },
    ]);

    await expectCannotUse(copy);
  });

  test("[BACKUP-55.1] writes nothing and says the file cannot be used when a shared ledger has a record whose row says member and whose JSON is a category's, under the ID dana", async () => {
    const fuel = "(SELECT id FROM categories WHERE name = 'Fuel')";
    const copy = edited(
      await ledgerFile(),
      `INSERT INTO sync_records (groupId, type, id, created, record, seeded)
        SELECT groupId, 'member', 'dana', created, replace(record, ${fuel}, 'dana'), seeded
        FROM sync_records WHERE type = 'category' AND id = ${fuel}`,
    );
    expect(
      recordsIn(copy, "id = 'dana'").map((stored) => [
        stored.type,
        stored.record.type,
        stored.record.id,
        valueOf(stored, 'name'),
      ]),
    ).toEqual([['member', 'category', 'dana', 'Fuel']]);

    await expectCannotUse(copy);
  });

  test.each<[string, string, string, string, string]>([
    [
      "Lunch's record holds a title with NUL, the stored expense as it was",
      'expense',
      IS_LUNCH,
      'title',
      `Lun${NUL}ch`,
    ],
    [
      "Lunch's record holds a note with a carriage return",
      'expense',
      IS_LUNCH,
      'note',
      `late${CARRIAGE_RETURN}`,
    ],
    [
      "Casey's record holds a name that ends with a line feed",
      'member',
      IS_CASEY,
      'name',
      `Casey${LINE_FEED}`,
    ],
    [
      "the group's record holds a name with U+0085",
      'group',
      THE_GROUP,
      'name',
      `Bris${NEXT_LINE}bane`,
    ],
    [
      "the category Fuel's record holds a name with a tab",
      'category',
      IS_FUEL,
      'name',
      `Fu${TAB}el`,
    ],
    [
      "Lunch's record holds a title that ends with an unpaired U+D800",
      'expense',
      IS_LUNCH,
      'title',
      'Lunch\ud800',
    ],
  ])(
    '[BACKUP-55.1] writes nothing and says the file cannot be used when, in a shared ledger, %s',
    async (_what, type, which, unit, text) => {
      const file = await ledgerFile();
      const copy = edited(file, recordedText(type, which, unit, text));
      // The edit did what it says: that one record's unit, and nothing the tables hold.
      const [changed, ...others] = recordsIn(
        copy,
        `type = '${type}' AND ${which}`,
      );
      expect(others).toEqual([]);
      expect(valueOf(changed, unit)).toBe(text);
      expect(
        rowsIn(
          copy,
          `SELECT (SELECT group_concat(hex(title)) FROM expenses) AS titles,
            (SELECT group_concat(hex(coalesce(note, ''))) FROM expenses) AS notes,
            (SELECT group_concat(hex(name)) FROM group_members) AS members,
            (SELECT group_concat(hex(name)) FROM groups) AS groups,
            (SELECT group_concat(hex(name)) FROM categories) AS categories`,
        ),
      ).toEqual(
        rowsIn(
          file,
          `SELECT (SELECT group_concat(hex(title)) FROM expenses) AS titles,
            (SELECT group_concat(hex(coalesce(note, ''))) FROM expenses) AS notes,
            (SELECT group_concat(hex(name)) FROM group_members) AS members,
            (SELECT group_concat(hex(name)) FROM groups) AS groups,
            (SELECT group_concat(hex(name)) FROM categories) AS categories`,
        ),
      );

      await expectCannotUse(copy);
    },
  );

  test.each<[string, string, string]>([
    [
      'the category name saved with it is Food with NUL',
      categoryNameOfLunch(`Food${NUL}`),
      `Food${NUL}`,
    ],
    [
      'its store has only a name, Star and bucks with a tab between them',
      storeOfLunch(`Star${TAB}bucks`),
      `Star${TAB}bucks`,
    ],
    [
      'its store Starbucks is at No. 7 and Xinyi Road with a line feed between them',
      storeOfLunch('Starbucks', `No. 7${LINE_FEED}Xinyi Road`),
      `No. 7${LINE_FEED}Xinyi Road`,
    ],
    [
      'its money is split By item, and the first row is named Wine with NUL',
      moneyOfLunchByItem(`Wine${NUL}`),
      `Wine${NUL}`,
    ],
  ])(
    "[BACKUP-55.1] writes nothing and says the file cannot be used when, in a shared ledger, Lunch's record holds a text inside a unit's value: %s",
    async (_what, sql, text) => {
      const copy = edited(await ledgerFile(), sql);
      expect(textsInsideLunch(copy)).toContain(text);

      await expectCannotUse(copy);
    },
  );

  test("[BACKUP-55.1] writes nothing and says the file cannot be used when the received result beside a shared ledger's record holds a title with NUL and the record does not", async () => {
    const copy = edited(
      await ledgerFile(),
      `${RECEIVED_BESIDE_LUNCH};
      ${recordedText('expense', IS_LUNCH, 'title', `Lun${NUL}ch`, 'sync_received', '$.record')}`,
    );
    expect(lunchTitlesIn(copy)).toEqual({
      received: `Lun${NUL}ch`,
      recorded: 'Lunch',
    });

    await expectCannotUse(copy);
  });

  test("[BACKUP-55.1] writes nothing and says the file cannot be used when a read-only copy's record holds a title with NUL", async () => {
    const copy = edited(
      await ledgerFile({ copy: true }),
      recordedText('expense', IS_LUNCH, 'title', `Lun${NUL}ch`),
    );
    expect(rowsIn(copy, 'SELECT readOnly FROM sync_groups')).toEqual([
      { readOnly: 'left' },
    ]);
    expect(lunchTitlesIn(copy)).toEqual({
      received: undefined,
      recorded: `Lun${NUL}ch`,
    });

    await expectCannotUse(copy);
  });

  test("[BACKUP-55.1] writes nothing and says the file cannot be used when a read-only copy has a member record like Casey's whose ID is dana", async () => {
    const copy = edited(
      await ledgerFile({ copy: true }),
      copyOfCaseysRecord("'dana'", 'dana'),
    );
    expect(rowsIn(copy, 'SELECT readOnly FROM sync_groups')).toEqual([
      { readOnly: 'left' },
    ]);
    expect(addedMembers(copy)).toEqual([
      {
        type: 'member',
        id: 'dana',
        json: 'dana',
        jsonType: 'member',
        name: 'Casey',
      },
    ]);

    await expectCannotUse(copy);
  });

  test("[BACKUP-55.1] writes nothing and says the file cannot be used when the phone keeps an own money change of a shared ledger's expense, split By item, whose first row is named Wine with NUL", async () => {
    const copy = edited(
      await ledgerFile(),
      ownMoneyOfDinnerByItem(`Wine${NUL}`),
    );
    expect(ownMoneyIn(copy)).toEqual([
      {
        name: `Wine${NUL}`,
        way: 'item',
        betweenTheSharers: true,
        moneyOfTheRecord: true,
        stampOfTheRecord: true,
      },
    ]);

    await expectCannotUse(copy);
  });

  test.each<[string, string, string, object]>([
    [
      "Casey's member ID and the user ID user-b",
      CASEY,
      'user-b',
      { memberId: 'Casey', userId: 'user-b' },
    ],
    [
      'the member ID casey and a user ID that is a UUID',
      "'casey'",
      USER_ID,
      { memberId: 'casey', userId: USER_ID },
    ],
  ])(
    '[BACKUP-55.1] writes nothing and says the file cannot be used when a shared ledger has a roster entry that represents %s',
    async (_what, memberId, userId, whom) => {
      const copy = edited(await ledgerFile(), rosterEntry(memberId, userId));
      expect(rosterIn(copy)).toEqual({ recorded: whom, received: undefined });

      await expectCannotUse(copy);
    },
  );

  test("[BACKUP-55.1] writes nothing and says the file cannot be used when the received result beside a shared ledger's roster entry represents the user ID user-b and the entry does not", async () => {
    const copy = edited(
      await ledgerFile(),
      `${rosterEntry(CASEY, USER_ID)};
      ${receivedBesideRosterEntry('user-b')}`,
    );
    expect(rosterIn(copy)).toEqual({
      recorded: { memberId: 'Casey', userId: USER_ID },
      received: { memberId: 'Casey', userId: 'user-b' },
    });

    await expectCannotUse(copy);
  });

  test("[BACKUP-55.1] asks to replace for a file whose shared ledger has a roster entry that represents Casey's member ID and a user ID that is a UUID, with a received result beside it", async () => {
    // What the refusals above start from.
    const copy = edited(
      await ledgerFile(),
      `${rosterEntry(CASEY, USER_ID)};
      ${receivedBesideRosterEntry(USER_ID)}`,
    );
    expect(rosterIn(copy)).toEqual({
      recorded: { memberId: 'Casey', userId: USER_ID },
      received: { memberId: 'Casey', userId: USER_ID },
    });

    await expectReplace(copy);
  });

  test.each<[string, string, string[]]>([
    ['the category name Food', categoryNameOfLunch('Food'), ['Food']],
    [
      'a store named Starbucks',
      storeOfLunch('Starbucks'),
      ['Food & Dining', 'Starbucks', 'null', 'null'],
    ],
    [
      'a store Starbucks at No. 7, Xinyi Road',
      storeOfLunch('Starbucks', 'No. 7, Xinyi Road'),
      ['Food & Dining', 'Starbucks', 'No. 7, Xinyi Road', 'null'],
    ],
    [
      'money split By item whose first row is named Wine',
      moneyOfLunchByItem('Wine'),
      ['Food & Dining', 'Wine'],
    ],
  ])(
    "[BACKUP-55.1] asks to replace for a file whose shared ledger's record of Lunch holds %s",
    async (_what, sql, texts) => {
      const copy = edited(await ledgerFile(), sql);
      expect(textsInsideLunch(copy)).toEqual(texts);

      await expectReplace(copy);
    },
  );

  test("[BACKUP-55.1] asks to replace for a file whose shared ledger has a member record like Casey's whose ID, in its column and in its JSON, is a UUID", async () => {
    const copy = edited(
      await ledgerFile(),
      copyOfCaseysRecord(`'${DANA}'`, DANA),
    );
    expect(addedMembers(copy)).toEqual([
      {
        type: 'member',
        id: DANA,
        json: DANA,
        jsonType: 'member',
        name: 'Casey',
      },
    ]);

    await expectReplace(copy);
  });

  test.each<[string, string, string]>([
    [
      'a note of two lines with a line feed between them',
      'note',
      `Window seat${LINE_FEED}Row 12`,
    ],
    ['the title 晚餐 and an emoji', 'title', '晚餐 🍜'],
  ])(
    "[BACKUP-55.1] asks to replace for a file whose shared ledger's record of Lunch holds %s",
    async (_what, unit, text) => {
      const copy = edited(
        await ledgerFile(),
        recordedText('expense', IS_LUNCH, unit, text),
      );
      const [lunch] = recordsIn(copy, `type = 'expense' AND ${IS_LUNCH}`);
      expect(valueOf(lunch, unit)).toBe(text);

      await expectReplace(copy);
    },
  );

  test('[BACKUP-55.1] asks to replace for a file whose shared ledger has a second record like Lunch under the ID of the first and the last visible character', async () => {
    const copy = edited(
      await ledgerFile(),
      `INSERT INTO sync_records (groupId, type, id, created, record, seeded)
        SELECT groupId, type, '!~', created, replace(record, '${LUNCH}', '!~'), seeded
        FROM sync_records WHERE type = 'expense' AND id = '${LUNCH}'`,
    );
    expect(
      recordsIn(copy, "type = 'expense' AND id = '!~'").map((stored) => [
        stored.record.id,
        valueOf(stored, 'title'),
      ]),
    ).toEqual([['!~', 'Lunch']]);

    await expectReplace(copy);
  });

  test('[BACKUP-55.1] asks to replace for a file whose shared ledger keeps a received result like Lunch beside its record, and an own money change split By item whose first row is named Wine', async () => {
    // What the refusals above start from, with texts of letters only.
    const copy = edited(
      await ledgerFile(),
      `${RECEIVED_BESIDE_LUNCH};
      ${ownMoneyOfDinnerByItem('Wine')}`,
    );
    expect(lunchTitlesIn(copy)).toEqual({
      received: 'Lunch',
      recorded: 'Lunch',
    });
    expect(ownMoneyIn(copy).map(({ name, way }) => [name, way])).toEqual([
      ['Wine', 'item'],
    ]);

    await expectReplace(copy);
  });

  test('[BACKUP-55.1] asks to replace for a file whose shared ledger has a second record like Lunch, under an ID the app could have written, whose title is the number 7', async () => {
    const copy = edited(
      await ledgerFile(),
      `INSERT INTO sync_records (groupId, type, id, created, record, seeded)
        SELECT groupId, type, '${LUNCH_AGAIN}', created,
          json_set(replace(record, '${LUNCH}', '${LUNCH_AGAIN}'), '$.units.title.value', 7), seeded
        FROM sync_records WHERE type = 'expense' AND id = '${LUNCH}'`,
    );
    expect(
      recordsIn(copy, `type = 'expense' AND id = '${LUNCH_AGAIN}'`).map(
        (stored) => [stored.record.id, valueOf(stored, 'title')],
      ),
    ).toEqual([[LUNCH_AGAIN, 7]]);

    await expectReplace(copy);
  });
});

// A store's short address (BACKUP-105.1)

const TAIPEI_101 =
  'No. 7, Section 5, Xinyi Road, Xinyi District, Taipei City, Taiwan 110';
const SHORT = 'No. 7 Xinyi Rd Sec 5, Xinyi District';

/**
 * Gives the expense titled `title`, of which `where` is true, the store Starbucks at
 * `address`, or at none, with no position and the short address `text`.
 */
const shortAddressOf = (
  title: string,
  where = '1',
  address: string | null = TAIPEI_101,
) => {
  const at = address === null ? 'NULL' : `'${address}'`;
  return ofExpense(
    title,
    'storeShortAddress',
    `storeName = 'Starbucks', storeAddress = ${at}, `,
    `storeName = 'Starbucks' AND storeAddress IS ${at} AND storeLatitude IS NULL AND storeLongitude IS NULL AND ${where}`,
  );
};

/** `file`, once its expenses are seen to have a place for a store's short address. */
function withShortAddresses(file: string) {
  const columns = rowsIn(
    file,
    "SELECT name FROM pragma_table_info('expenses')",
  );
  expect(columns).toContainEqual({ name: 'storeShortAddress' });
  return file;
}

describe('BACKUP-105.1', () => {
  test.each<[string, string]>([
    ['is empty', ''],
    ['ends with NUL', `No. 7${NUL}`],
    ['ends with a line feed', `No. 7${LINE_FEED}`],
    ['ends with a tab', `No. 7${TAB}`],
    ['ends with DEL', `No. 7${DEL}`],
    ['ends with U+0085', `No. 7${NEXT_LINE}`],
  ])(
    "[BACKUP-105.1] writes nothing and says the file cannot be used when the short address of a personal expense's store %s",
    async (_what, text) => {
      const file = withShortAddresses(await taylorsFile());
      await expectCannotUse(withText(file, shortAddressOf('Coffee run'), text));
    },
  );

  test("[BACKUP-105.1] writes nothing and says the file cannot be used when a personal expense's store has a short address and no address", async () => {
    const file = withShortAddresses(await taylorsFile());
    await expectCannotUse(
      withText(file, shortAddressOf('Coffee run', '1', null), SHORT),
    );
  });

  // Not NUL, which BACKUP-64.1 refuses in every column.
  test.each<[string, () => Promise<string>, TextEdit]>([
    [
      'an expense in the Trash',
      taylorsFile,
      shortAddressOf('Lunch', 'trashOrder IS NOT NULL'),
    ],
    [
      "a shared ledger's expense whose record has no store",
      ledgerFile,
      shortAddressOf(
        'Dinner',
        `(SELECT json_type(record, '$.units.store') IS NULL FROM sync_records
          WHERE type = 'expense' AND id = expenses.id)`,
      ),
    ],
  ])(
    '[BACKUP-105.1] writes nothing and says the file cannot be used when the short address of the store of %s ends with a line feed',
    async (_what, make, edit) => {
      const file = withShortAddresses(await make());
      await expectCannotUse(withText(file, edit, `No. 7${LINE_FEED}`));
    },
  );

  test.each<[string, string]>([
    ['in English', SHORT],
    ['in Chinese', '信義區 信義路五段7號'],
  ])(
    "[BACKUP-105.1] asks to replace for a file in which a personal expense's store has a short address %s",
    async (_what, text) => {
      const file = withShortAddresses(await taylorsFile());
      await expectReplace(withText(file, shortAddressOf('Coffee run'), text));
    },
  );

  test('[BACKUP-105.1] asks to replace for a file in which a store has an address and no short address', async () => {
    const file = withShortAddresses(await taylorsFile());
    const copy = edited(
      file,
      `UPDATE expenses SET storeName = 'Starbucks', storeAddress = '${TAIPEI_101}' WHERE title = 'Coffee run'`,
    );
    expect(
      rowsIn(
        copy,
        "SELECT storeAddress, storeShortAddress FROM expenses WHERE title = 'Coffee run'",
      ),
    ).toEqual([{ storeAddress: TAIPEI_101, storeShortAddress: null }]);

    await expectReplace(copy);
  });

  test.each<[string, string]>([
    ['ends with NUL', `No. 7${NUL}`],
    ['ends with an unpaired U+D83C', 'No. 7\ud83c'],
  ])(
    "[BACKUP-105.1] writes nothing and says the file cannot be used when, in a shared ledger, the short address in the store of Lunch's record %s, the stored expense as it was",
    async (_what, text) => {
      const file = withShortAddresses(await ledgerFile());
      const copy = edited(file, storeOfLunch('Starbucks', TAIPEI_101, text));
      expect(textsInsideLunch(copy).includes(text)).toBe(true);

      await expectCannotUse(copy);
    },
  );

  test("[BACKUP-105.1] asks to replace for a file whose shared ledger's record of Lunch holds a store with a short address", async () => {
    const file = withShortAddresses(await ledgerFile());
    const copy = edited(file, storeOfLunch('Starbucks', TAIPEI_101, SHORT));
    expect(textsInsideLunch(copy)).toEqual([
      'Food & Dining',
      'Starbucks',
      TAIPEI_101,
      'null',
      SHORT,
    ]);

    await expectReplace(copy);
  });
});
