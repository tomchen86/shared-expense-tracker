import * as fs from 'node:fs';
import * as path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Alert } from 'react-native';
import { screen } from '@testing-library/react-native';
import { listGroups } from '../../src/groups';
import { shareGroup } from '../../src/sync';
import {
  CANNOT_USE_FILE,
  REPLACE,
  alertsShown,
  chooseFile,
  close,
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
  deleteRepayment,
  expectRepaymentForm,
  expectRepaymentFormClosed,
  fillRepayment,
  pressInRepayment,
  pushNewRepayment,
  recordRepayment,
  storedRepayments,
} from './ledger-repayment-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from './shell-appearance-app';

// Runs on iOS, on a development build, as backup-repayments.test.tsx does: each test
// starts the app on a phone of its own (backup-app), in Taipei at 2026-11-18 14:32. The
// export files come from the app's own Export Data, and the ones that cannot be imported
// are copies of those, edited as the SQLite databases they are (ADR-0020). An edit that
// changes an expense's own ID changes the rows that point at it too, so that the ID is the
// only thing in the file that breaks a rule (BACKUP-46.2).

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

type Kept = { name: string; bytes: Buffer; data: ExportFile['data'] };
const kept = new Map<string, Kept>();

/** The export file `make` gives, exported once for the whole test file; each test gets a copy. */
async function copyOfExport(
  name: string,
  make: () => Promise<ExportFile>,
): Promise<string> {
  let held = kept.get(name);
  if (held === undefined) {
    const { file, data } = await make();
    held = { name: path.basename(file), bytes: fs.readFileSync(file), data };
    kept.set(name, held);
  }
  return fileWith(held.name, held.bytes);
}

/**
 * An export file of Taylor's data plus the repayment of the backup spec's Purpose, recorded
 * in New Repayment: on 2026-11-14 Taylor pays Casey 20.00 USD in Brisbane, which is no
 * shared ledger. With `deleted`, the repayment is in the trash. Lunch is a personal
 * expense in the Trash.
 */
const taylorsExport = (deleted = false) =>
  copyOfExport(deleted ? 'deleted' : 'taylor', async () => {
    const taylors = newPhone();
    await writeTaylorsData(taylors);
    const app = await startOn(taylors);
    await recordRepayment('Brisbane', {
      to: 'Casey',
      amount: '20',
      date: '2026-11-14',
    });
    if (deleted) await deleteRepayment('Brisbane', 'You paid Casey');
    await close(app);
    return exportFrom(taylors);
  });

/** When Brisbane becomes a shared ledger: 2026-11-18 14:32 in Taipei, the backup tests' own time. */
const T = Date.parse('2026-11-18T06:32:00Z');

/**
 * An export file of a phone of Taylor's, device `phone-a`, on which Brisbane, with Casey
 * and Blake, is a shared ledger since T. It holds Dinner, 100.01 USD that Casey paid, from
 * before it was shared, and one repayment recorded in New Repayment after: Taylor paid
 * Casey 20.00 USD.
 */
const sharedExport = () =>
  copyOfExport('shared', async () => {
    const taylors = newPhone();
    jest.useFakeTimers();
    jest.setSystemTime(T);
    let brisbane = '';
    await writeData(
      taylors,
      {
        name: 'Taylor',
        groups: [{ name: 'Brisbane', members: ['Casey', 'Blake'] }],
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
        [{ id: brisbane }] = await listGroups(database);
        await shareGroup(database, { groupId: brisbane, device: 'phone-a' });
      },
    );
    const app = await startOn(taylors, { url: '/groups' });
    await pushNewRepayment(brisbane);
    await expectRepaymentForm();
    await fillRepayment({ to: 'Casey', amount: '20' });
    await pressInRepayment('Add');
    await expectRepaymentFormClosed();
    await close(app);
    expect(await storedRepayments(taylors.database)).toHaveLength(1);
    return exportFrom(taylors);
  });

/** Starts the app on a phone that holds Sam's data, picks `file` edited by `sql`, and expects the app to refuse it and change nothing. */
async function expectRefused(file: string, sql: string) {
  await writeSamsData(phone);
  const app = await startOn(phone);
  const before = dataIn(phone.database);

  await chooseFile(edited(file, sql));

  expect(await nextAlert(1)).toEqual(CANNOT_USE_FILE);
  await settle();
  expect(alertsShown()).toEqual([CANNOT_USE_FILE]);
  expect(dataIn(phone.database)).toEqual(before);
  expect(app.getPathname()).toBe('/settings');
  expect(screen.getByLabelText('Your name')).toHaveDisplayValue('Sam');
}

/** Picks `file` edited by `sql` on a new phone, and expects the app to ask before it replaces the data. */
async function expectAccepted(file: string, sql: string) {
  await startOn(phone);

  await chooseFile(edited(file, sql));

  expect((await nextAlert(1))[0]).toBe(REPLACE);
}

const EMPTY = "''";
const BYTES = "x'00ff'";
const LONG = `'${'a'.repeat(70_000)}'`;

/** Gives the repayment the file holds the own ID `value`, an SQL value. */
const repaymentId = (value: string) => `UPDATE repayments SET id = ${value}`;

/** The tables whose rows point at an expense by its ID, in `expenseId`. */
const POINT_AT_AN_EXPENSE = [
  'expense_payments',
  'expense_shares',
  'expense_changes',
  'seen_deletions',
  'sync_own_money',
  'expense_splits',
  'expense_split_percentages',
  'expense_splits_by_amount',
  'expense_split_amounts',
  'expense_left_over_people',
  'expense_split_items',
  'expense_split_item_people',
];

/**
 * Gives the expense titled `title` the own ID `value`, an SQL value, and points at that ID
 * every row that pointed at the expense: its payments and shares, how it is split, when it
 * was last edited, whether its deletion was seen and this phone's own change of its money.
 */
const expenseId = (title: string, value: string) => {
  const old = `(SELECT id FROM expenses WHERE title = '${title}')`;
  return [
    ...POINT_AT_AN_EXPENSE.map(
      (table) =>
        `UPDATE ${table} SET expenseId = ${value} WHERE expenseId = ${old}`,
    ),
    `UPDATE expenses SET id = ${value} WHERE title = '${title}'`,
  ].join(';\n');
};

test.each([
  ['an empty own ID', EMPTY],
  ['an own ID that is no text', BYTES],
])(
  '[BACKUP-46.2] writes nothing and says the file cannot be used for a repayment with %s, in a group that is no shared ledger',
  async (_what, value) => {
    await expectRefused(await taylorsExport(), repaymentId(value));
  },
);

test.each([
  ['an empty own ID', EMPTY],
  ['an own ID that is no text', BYTES],
])(
  "[BACKUP-46.2] writes nothing and says the file cannot be used for a shared ledger's repayment with %s",
  async (_what, value) => {
    await expectRefused(await sharedExport(), repaymentId(value));
  },
);

test.each([
  ['a personal expense with an empty own ID', 'Coffee run', EMPTY],
  ['a personal expense with an own ID that is no text', 'Coffee run', BYTES],
  ["a group's expense with an empty own ID", 'Dinner', EMPTY],
])(
  '[BACKUP-46.2] writes nothing and says the file cannot be used for %s, whose payments and shares name that ID too',
  async (_what, title, value) => {
    await expectRefused(await taylorsExport(), expenseId(title, value));
  },
);

test.each([
  ['an empty own ID', EMPTY],
  ['an own ID that is no text', BYTES],
])(
  "[BACKUP-46.2] writes nothing and says the file cannot be used for a shared ledger's expense with %s",
  async (_what, value) => {
    await expectRefused(await sharedExport(), expenseId('Dinner', value));
  },
);

test('[BACKUP-46.2] [BACKUP-32.1] writes nothing and says the file cannot be used for a deleted repayment with an empty own ID', async () => {
  await expectRefused(await taylorsExport(true), repaymentId(EMPTY));
});

test('[BACKUP-46.2] writes nothing and says the file cannot be used for a personal expense in the Trash with an empty own ID', async () => {
  await expectRefused(await taylorsExport(true), expenseId('Lunch', EMPTY));
});

/** The own IDs these tests give, as SQL values: what SYNC-451.1 refuses in each. */
const NUL_X = (id: string) => `'${id}' || char(0) || 'x'`;
const DEL = (id: string) => `'${id}' || char(127)`;

test.each([
  ['a personal expense whose own ID holds NUL', 'Coffee run', NUL_X('coffee')],
  ["a group's expense whose own ID holds a space", 'Dinner', "'din ner'"],
  [
    'a personal expense whose own ID is visible ASCII stored as bytes',
    'Coffee run',
    "CAST('coffee' AS BLOB)",
  ],
])(
  '[BACKUP-46.2] writes nothing and says the file cannot be used for %s, whose payments and shares name that ID too',
  async (_what, title, value) => {
    await expectRefused(await taylorsExport(), expenseId(title, value));
  },
);

test("[BACKUP-46.2] writes nothing and says the file cannot be used for a shared ledger's expense whose own ID holds a letter outside ASCII", async () => {
  await expectRefused(
    await sharedExport(),
    expenseId('Dinner', "'d' || char(238) || 'nner'"),
  );
});

test.each([
  [
    'a repayment whose own ID holds DEL, in a group that is no shared ledger',
    () => taylorsExport(),
    DEL('payback'),
  ],
  [
    "a shared ledger's repayment whose own ID holds NUL",
    sharedExport,
    NUL_X('payback'),
  ],
  [
    'a deleted repayment whose own ID holds a space',
    () => taylorsExport(true),
    "'pay back'",
  ],
])(
  '[BACKUP-46.2] writes nothing and says the file cannot be used for %s',
  async (_what, file, value) => {
    await expectRefused(await file(), repaymentId(value));
  },
);

test.each([
  ['repayment', repaymentId(LONG)],
  ['expense', expenseId('Dinner', LONG)],
])(
  "[BACKUP-46.2] asks to replace for a shared ledger's %s whose own ID is very long",
  async (_what, sql) => {
    await expectAccepted(await sharedExport(), sql);
  },
);

test('[BACKUP-46.2] asks to replace for a personal expense whose own ID is the first and the last visible character', async () => {
  await expectAccepted(await taylorsExport(), expenseId('Coffee run', "'!~'"));
});

test('[BACKUP-46.2] asks to replace for the files these tests edit, as the app exported them', async () => {
  // What the edits above start from is a file the app takes.
  await startOn(phone);

  await chooseFile(await sharedExport());

  expect((await nextAlert(1))[0]).toBe(REPLACE);
});

// The IDs of a group that is no shared ledger, and of its members and categories (BACKUP-49.1)

const TOKYO = "(SELECT id FROM groups WHERE name = 'Tokyo')";

/** Adds to Brisbane a member Dana under the ID `value`, an SQL value; `removed` makes her a former member. */
const memberDana = (value: string, removed = false) =>
  `INSERT INTO group_members (id, groupId, userId, name, position, removed)
    SELECT ${value}, groupId, NULL, 'Dana', (SELECT max(position) + 1 FROM group_members), ${removed ? 1 : 0}
    FROM group_members WHERE name = 'Casey'`;

/**
 * Adds a category Fuel under the ID `value`, an SQL value, like the category `like`: by
 * default Brisbane's Flights. `archived` archives it.
 */
const categoryFuel = (
  value: string,
  { like = 'Flights', archived = false } = {},
) =>
  `INSERT INTO categories (id, name, color, isDefault, position, createdByUserId, spaceId, isUncategorized, isArchived)
    SELECT ${value}, 'Fuel', color, 0, (SELECT max(position) + 1 FROM categories), createdByUserId, spaceId, 0, ${archived ? 1 : 0}
    FROM categories WHERE name = '${like}'`;

/** Adds a personal category Fuel, like Gym, under the ID `value`, an SQL value, and makes it Brisbane's Dinner's category. */
const personalFuelForDinner = (value: string) =>
  `${categoryFuel(value, { like: 'Gym' })};
  UPDATE expenses SET categoryId = ${value} WHERE title = 'Dinner'`;

/** Gives archived Tokyo's Uncategorized the ID `value`, an SQL value. */
const tokyosUncategorized = (value: string) =>
  `UPDATE categories SET id = ${value} WHERE isUncategorized = 1 AND spaceId = ${TOKYO}`;

/**
 * Gives archived Tokyo the ID `value`, an SQL value, and points at it every row of `file`
 * that pointed at Tokyo: each column named `groupId` or `spaceId`.
 */
function tokyoId(file: string, value: string) {
  const database = new DatabaseSync(file, { readOnly: true });
  try {
    const tables = database
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
      .all() as { name: string }[];
    const updates = tables.flatMap(({ name: table }) =>
      (
        database.prepare(`PRAGMA table_info("${table}")`).all() as {
          name: string;
        }[]
      )
        .filter(({ name }) => name === 'groupId' || name === 'spaceId')
        .map(
          ({ name: column }) =>
            `UPDATE "${table}" SET ${column} = ${value} WHERE ${column} = ${TOKYO}`,
        ),
    );
    return [
      ...updates,
      `UPDATE groups SET id = ${value} WHERE name = 'Tokyo'`,
    ].join(';\n');
  } finally {
    database.close();
  }
}

type Edit = (file: string, value: string) => string;

/** The edits of BACKUP-49.1: what each gives the ID `value`, an SQL value, in a copy of Taylor's file. */
const EDITS_OF_GROUPS: [string, Edit][] = [
  ['Brisbane a member Dana', (_file, value) => memberDana(value)],
  ['Brisbane a former member Dana', (_file, value) => memberDana(value, true)],
  ['Brisbane a category Fuel', (_file, value) => categoryFuel(value)],
  [
    'Brisbane an archived category Fuel',
    (_file, value) => categoryFuel(value, { archived: true }),
  ],
  [
    "a personal category Fuel that Brisbane's Dinner names",
    (_file, value) => personalFuelForDinner(value),
  ],
  [
    "archived Tokyo's Uncategorized",
    (_file, value) => tokyosUncategorized(value),
  ],
  ['archived Tokyo', tokyoId],
];

const edit = (what: string) =>
  EDITS_OF_GROUPS.find(([name]) => name === what)![1];

test.each<[string, string, string]>([
  ['Brisbane a member Dana', 'NUL and then x', NUL_X('dana')],
  ['Brisbane a former member Dana', 'a space', "'da na'"],
  ['Brisbane a category Fuel', 'NUL and then x', NUL_X('cat-fuel')],
  [
    "archived Tokyo's Uncategorized",
    'a letter outside ASCII',
    "'cat-n' || char(246) || 'ne'",
  ],
  ['archived Tokyo', 'DEL', DEL('tokyo')],
])(
  '[BACKUP-49.1] writes nothing and says the file cannot be used when it gives %s an ID with %s',
  async (what, _holding, value) => {
    const file = await taylorsExport();

    await expectRefused(file, edit(what)(file, value));
  },
);

/** What `sql` reads from the SQLite database `file`. */
function rowsIn(file: string, sql: string) {
  const database = new DatabaseSync(file, { readOnly: true });
  try {
    return database.prepare(sql).all();
  } finally {
    database.close();
  }
}

test.each<[string, string, string, string]>([
  [
    'Brisbane a member Dana',
    'visible ASCII stored as bytes',
    "CAST('dana' AS BLOB)",
    "SELECT typeof(id) = 'blob' AND CAST(id AS TEXT) = 'dana' AS edited FROM group_members WHERE name = 'Dana'",
  ],
  [
    'Brisbane a member Dana',
    'no character',
    EMPTY,
    "SELECT typeof(id) = 'text' AND id = '' AS edited FROM group_members WHERE name = 'Dana'",
  ],
  [
    'Brisbane an archived category Fuel',
    'cat-fuel with NUL and then x',
    NUL_X('cat-fuel'),
    `SELECT isArchived = 1 AND spaceId = (SELECT spaceId FROM categories WHERE name = 'Flights')
        AND hex(id) = '6361742D6675656C0078' AS edited
      FROM categories WHERE name = 'Fuel'`,
  ],
  [
    "a personal category Fuel that Brisbane's Dinner names",
    'cat-fuel with NUL and then x',
    NUL_X('cat-fuel'),
    `SELECT c.spaceId = (SELECT spaceId FROM categories WHERE name = 'Gym')
        AND e.spaceId = (SELECT id FROM groups WHERE name = 'Brisbane')
        AND NOT EXISTS (SELECT 1 FROM sync_groups)
        AND hex(c.id) = '6361742D6675656C0078' AS edited
      FROM expenses e JOIN categories c ON c.id = e.categoryId WHERE e.title = 'Dinner'`,
  ],
])(
  '[BACKUP-49.1] writes nothing and says the file cannot be used when it gives %s an ID of %s',
  async (what, _holding, value, check) => {
    const file = await taylorsExport();
    const sql = edit(what)(file, value);
    // The edit did what it says.
    expect(rowsIn(edited(file, sql), check)).toEqual([{ edited: 1 }]);

    await expectRefused(file, sql);
  },
);

test.each(
  EDITS_OF_GROUPS.flatMap(([what]) => [
    [what, 'the first and the last visible character', "'!~'"],
    [what, 'a UUID', "'9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8'"],
  ]),
)(
  '[BACKUP-49.1] asks to replace when the file gives %s an ID of %s',
  async (what, _which, value) => {
    const file = await taylorsExport();

    await expectAccepted(file, edit(what!)(file, value!));
  },
);
