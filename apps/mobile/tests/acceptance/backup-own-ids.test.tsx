import * as fs from 'node:fs';
import * as path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Alert } from 'react-native';
import { screen } from '@testing-library/react-native';
import { listGroups } from '../../src/groups';
import { appMigrations } from '../../src/shell/migrations';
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
import { A_PAYMENT, WHAT_BECAME_OF_IT } from './payment-notifications-app';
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
  'personal_expense_items',
  'personal_expense_discounts',
];

/**
 * Gives the expense titled `title` the own ID `value`, an SQL value, and points at that ID
 * every row that pointed at the expense: its payments and shares, how it is split, a personal
 * expense's items and discount, when it was last edited, whether its deletion was seen and this phone's own change of its money.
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

// The IDs of categories (BACKUP-49.2), and of groups and their members (BACKUP-50.1)

const TOKYO = "(SELECT id FROM groups WHERE name = 'Tokyo')";

/** A lowercase version-4 UUID, as the app gives groups and members. */
const UUID = '9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8';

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
 * Gives the group `group`, an SQL expression for its ID, the ID `value`, an SQL value, and
 * points at it every row of `file` that pointed at the group: each column named `groupId`
 * or `spaceId`.
 */
function groupId(file: string, group: string, value: string) {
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
            `UPDATE "${table}" SET ${column} = ${value} WHERE ${column} = ${group}`,
        ),
    );
    return [
      ...updates,
      `UPDATE groups SET id = ${value} WHERE id = ${group}`,
    ].join(';\n');
  } finally {
    database.close();
  }
}

/** Gives archived Tokyo the ID `value`, an SQL value, with every row that points at it. */
const tokyoId = (file: string, value: string) => {
  // Read once, before any row of Tokyo's changes.
  const [{ id }] = rowsIn(
    file,
    `SELECT id FROM groups WHERE name = 'Tokyo'`,
  ) as {
    id: string;
  }[];
  return groupId(file, `'${id}'`, value);
};

type Edit = (file: string, value: string) => string;

/** The edits of BACKUP-49.2: what each gives the ID `value`, an SQL value, in a copy of Taylor's file. */
const EDITS_OF_CATEGORIES: [string, Edit][] = [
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
];

/** The edits of BACKUP-50.1, as EDITS_OF_CATEGORIES. */
const EDITS_OF_GROUPS: [string, Edit][] = [
  ['Brisbane a member Dana', (_file, value) => memberDana(value)],
  ['Brisbane a former member Dana', (_file, value) => memberDana(value, true)],
  ['archived Tokyo', tokyoId],
];

const edit = (what: string) =>
  [...EDITS_OF_CATEGORIES, ...EDITS_OF_GROUPS].find(
    ([name]) => name === what,
  )![1];

/** What `sql` reads from the SQLite database `file`. */
function rowsIn(file: string, sql: string) {
  const database = new DatabaseSync(file, { readOnly: true });
  try {
    return database.prepare(sql).all();
  } finally {
    database.close();
  }
}

test.each<[string, string, string]>([
  ['Brisbane a category Fuel', 'NUL and then x', NUL_X('cat-fuel')],
  [
    "archived Tokyo's Uncategorized",
    'a letter outside ASCII',
    "'cat-n' || char(246) || 'ne'",
  ],
])(
  '[BACKUP-49.2] writes nothing and says the file cannot be used when it gives %s an ID with %s',
  async (what, _holding, value) => {
    const file = await taylorsExport();

    await expectRefused(file, edit(what)(file, value));
  },
);

test.each<[string, string, string]>([
  ['Brisbane a member Dana', 'NUL and then x', NUL_X('dana')],
  ['Brisbane a former member Dana', 'a space', "'da na'"],
  ['archived Tokyo', 'DEL', DEL('tokyo')],
])(
  '[BACKUP-50.1] writes nothing and says the file cannot be used when it gives %s an ID with %s',
  async (what, _holding, value) => {
    const file = await taylorsExport();

    await expectRefused(file, edit(what)(file, value));
  },
);

/** Each edit first checks that it did what it says, with SQL that reads 1 as `edited`. */
const CHECKED_EDITS: [string, string, string, string, string][] = [
  [
    'BACKUP-50.1',
    'Brisbane a member Dana',
    'visible ASCII stored as bytes',
    "CAST('dana' AS BLOB)",
    "SELECT typeof(id) = 'blob' AND CAST(id AS TEXT) = 'dana' AS edited FROM group_members WHERE name = 'Dana'",
  ],
  [
    'BACKUP-50.1',
    'Brisbane a member Dana',
    'a UUID stored as bytes',
    `CAST('${UUID}' AS BLOB)`,
    `SELECT typeof(id) = 'blob' AND CAST(id AS TEXT) = '${UUID}' AS edited FROM group_members WHERE name = 'Dana'`,
  ],
  [
    'BACKUP-50.1',
    'archived Tokyo',
    'a UUID stored as bytes',
    `CAST('${UUID}' AS BLOB)`,
    `SELECT typeof(g.id) = 'blob' AND CAST(g.id AS TEXT) = '${UUID}' AND g.archived = 1
        AND (SELECT count(*) FROM group_members WHERE groupId = g.id) = 1
        AND (SELECT count(*) FROM categories WHERE spaceId = g.id) > 0 AS edited
      FROM groups g WHERE g.name = 'Tokyo'`,
  ],
  [
    'BACKUP-50.1',
    'Brisbane a member Dana',
    'no character',
    EMPTY,
    "SELECT typeof(id) = 'text' AND id = '' AS edited FROM group_members WHERE name = 'Dana'",
  ],
  [
    'BACKUP-49.2',
    'Brisbane a category Fuel',
    'visible ASCII stored as bytes',
    "CAST('cat-fuel' AS BLOB)",
    "SELECT typeof(id) = 'blob' AND CAST(id AS TEXT) = 'cat-fuel' AS edited FROM categories WHERE name = 'Fuel'",
  ],
  [
    'BACKUP-49.2',
    'Brisbane an archived category Fuel',
    'cat-fuel with NUL and then x',
    NUL_X('cat-fuel'),
    `SELECT isArchived = 1 AND spaceId = (SELECT spaceId FROM categories WHERE name = 'Flights')
        AND hex(id) = '6361742D6675656C0078' AS edited
      FROM categories WHERE name = 'Fuel'`,
  ],
  [
    'BACKUP-49.2',
    "a personal category Fuel that Brisbane's Dinner names",
    'cat-fuel with NUL and then x',
    NUL_X('cat-fuel'),
    `SELECT c.spaceId = (SELECT spaceId FROM categories WHERE name = 'Gym')
        AND e.spaceId = (SELECT id FROM groups WHERE name = 'Brisbane')
        AND NOT EXISTS (SELECT 1 FROM sync_groups)
        AND hex(c.id) = '6361742D6675656C0078' AS edited
      FROM expenses e JOIN categories c ON c.id = e.categoryId WHERE e.title = 'Dinner'`,
  ],
];

test.each(CHECKED_EDITS)(
  '[%s] writes nothing and says the file cannot be used when it gives %s an ID of %s',
  async (_id, what, _holding, value, check) => {
    const file = await taylorsExport();
    const sql = edit(what)(file, value);
    // The edit did what it says.
    expect(rowsIn(edited(file, sql), check)).toEqual([{ edited: 1 }]);

    await expectRefused(file, sql);
  },
);

/** IDs a group or a member cannot have, though SYNC-451.1 lets most of them into events. */
const NO_UUIDS: [string, string][] = [
  ['a name in visible ASCII', "'dana'"],
  ['the first and the last visible character', "'!~'"],
  ['an uppercase UUID', `'${UUID.toUpperCase()}'`],
  ['a version-1 UUID', "'9b2f6c1e-8d47-1f3a-b1c5-2e7d90a4f6b8'"],
  ['a UUID of another variant', "'9b2f6c1e-8d47-4f3a-c1c5-2e7d90a4f6b8'"],
  ['a UUID without hyphens', `'${UUID.replaceAll('-', '')}'`],
  ['a UUID and then a line feed', `'${UUID}' || char(10)`],
  ['an x and then a UUID', `'x${UUID}'`],
];

test.each(NO_UUIDS)(
  '[BACKUP-50.1] writes nothing and says the file cannot be used when it gives Brisbane a member Dana an ID that is %s',
  async (_which, value) => {
    const file = await taylorsExport();

    await expectRefused(file, memberDana(value));
  },
);

test.each([
  ['Brisbane a former member Dana', "'!~'"],
  ['archived Tokyo', "'!~'"],
])(
  '[BACKUP-50.1] writes nothing and says the file cannot be used when it gives %s the ID !~',
  async (what, value) => {
    const file = await taylorsExport();

    await expectRefused(file, edit(what)(file, value));
  },
);

test.each(
  EDITS_OF_CATEGORIES.flatMap(([what]) => [
    [what, 'the first and the last visible character', "'!~'"],
    [what, 'a UUID', `'${UUID}'`],
  ]),
)(
  '[BACKUP-49.2] asks to replace when the file gives %s an ID of %s',
  async (what, _which, value) => {
    const file = await taylorsExport();

    await expectAccepted(file, edit(what!)(file, value!));
  },
);

test.each(EDITS_OF_GROUPS.map(([what]) => [what]))(
  '[BACKUP-50.1] asks to replace when the file gives %s a lowercase version-4 UUID',
  async (what) => {
    const file = await taylorsExport();

    await expectAccepted(file, edit(what)(file, `'${UUID}'`));
  },
);

// A shared ledger's and a read-only copy's groups and members (BACKUP-50.1)

/** Makes the shared ledger of the file a read-only copy, as after the phone left it. */
const AS_A_COPY = "UPDATE sync_groups SET readOnly = 'left'";

test.each([
  [
    'a shared ledger has a member Dana under the ID !~',
    () => memberDana("'!~'"),
  ],
  [
    'a read-only copy has a member Dana under the ID !~',
    () => `${AS_A_COPY};\n${memberDana("'!~'")}`,
  ],
  [
    'a shared ledger has the ID !~',
    (file: string) => {
      const [{ id }] = rowsIn(
        file,
        `SELECT id FROM groups WHERE name = 'Brisbane'`,
      ) as {
        id: string;
      }[];
      return groupId(file, `'${id}'`, "'!~'");
    },
  ],
])(
  '[BACKUP-50.1] writes nothing and says the file cannot be used when %s',
  async (_what, sql) => {
    const file = await sharedExport();
    const edit = sql(file);
    // The group is still a shared ledger or a copy, and Dana has no member record.
    expect(
      rowsIn(
        edited(file, edit),
        `SELECT (SELECT count(*) FROM sync_groups WHERE groupId IN (SELECT id FROM groups)) AS ledgers,
          (SELECT count(*) FROM sync_records WHERE type = 'member' AND id = '!~') AS records`,
      ),
    ).toEqual([{ ledgers: 1, records: 0 }]);

    await expectRefused(file, edit);
  },
);

test("[BACKUP-50.1] asks to replace when a shared ledger's file gives it a member Dana under a lowercase version-4 UUID", async () => {
  await expectAccepted(await sharedExport(), memberDana(`'${UUID}'`));
});

// The local identity's user ID (BACKUP-51.1)

const USER_ID = '(SELECT userId FROM local_identity)';

/** Gives the local identity the user ID `value`, an SQL value, and every row that held the old one: Taylor's members and the categories Taylor created. */
const userId = (value: string) =>
  [
    `UPDATE group_members SET userId = ${value} WHERE userId = ${USER_ID}`,
    `UPDATE categories SET createdByUserId = ${value} WHERE createdByUserId = ${USER_ID}`,
    `UPDATE local_identity SET userId = ${value}`,
  ].join(';\n');

test.each([
  ['the first and the last visible character', "'!~'"],
  ['a name in visible ASCII', "'user-taylor'"],
  ['no character', EMPTY],
  ['an uppercase UUID', `'${UUID.toUpperCase()}'`],
  ['an x and then a UUID', `'x${UUID}'`],
  ['its own UUID stored as bytes', `CAST(${USER_ID} AS BLOB)`],
])(
  '[BACKUP-51.1] writes nothing and says the file cannot be used when the user ID is %s',
  async (_which, value) => {
    const file = await taylorsExport();
    const sql = userId(value);
    // Taylor's members and created categories follow the new user ID.
    expect(
      rowsIn(
        edited(file, sql),
        `SELECT (SELECT count(*) FROM group_members WHERE userId IS (SELECT userId FROM local_identity)) AS members,
          (SELECT count(*) FROM group_members WHERE userId IS NOT NULL) AS named`,
      ),
    ).toEqual([{ members: 2, named: 2 }]);

    await expectRefused(file, sql);
  },
);

test('[BACKUP-51.1] asks to replace when the user ID is another lowercase version-4 UUID', async () => {
  await expectAccepted(await taylorsExport(), userId(`'${UUID}'`));
});

// The IDs a shared ledger's events take from the local data (BACKUP-52.3)

const DINNER = "(SELECT id FROM expenses WHERE title = 'Dinner')";
const CASEY = "(SELECT id FROM group_members WHERE name = 'Casey')";
const TAYLOR = "(SELECT id FROM group_members WHERE name = 'Taylor')";

/** Names `value`, an SQL value, in Casey's place in Dinner's rows of `tables`. */
const caseyInDinner = (
  value: string,
  tables = ['expense_payments', 'expense_shares'],
) =>
  tables
    .map(
      (table) =>
        `UPDATE ${table} SET participant = ${value} WHERE expenseId = ${DINNER} AND participant = ${CASEY}`,
    )
    .join(';\n');

const CASEY_NUL_X = `${CASEY} || char(0) || 'x'`;

/** Stores Dinner's way as By percentage: Taylor 34, Casey 33, Blake 33. */
const DINNER_BY_PERCENTAGE = `
  INSERT OR REPLACE INTO expense_splits (expenseId, way) VALUES (${DINNER}, 'percentage');
  DELETE FROM expense_split_percentages WHERE expenseId = ${DINNER};
  INSERT INTO expense_split_percentages (expenseId, participant, percentage)
    SELECT expenseId, participant, CASE participant WHEN ${TAYLOR} THEN 34 ELSE 33 END
    FROM expense_shares WHERE expenseId = ${DINNER}`;

/** Stores Dinner's way as By amount with no amounts, what is left over In proportion, and one more person of what is left over under the ID `value`. */
const dinnerInProportionWith = (value: string) => `
  DELETE FROM expense_splits WHERE expenseId = ${DINNER};
  INSERT INTO expense_splits_by_amount (expenseId, leftOver) VALUES (${DINNER}, 'proportion');
  INSERT INTO expense_left_over_people (expenseId, participant, percentage) VALUES (${DINNER}, ${value}, NULL)`;

/**
 * Keeps an own money change of Dinner (SYNC-129.1): the money of Dinner's record, where
 * `casey`, as JSON writes it, follows Casey's member ID, and which, with `splitBetween`,
 * holds a split Equally between that one ID; or the text `money` in its place.
 */
const ownMoneyOfDinner = ({
  casey = '',
  money,
  splitBetween,
}: {
  casey?: string;
  money?: string;
  splitBetween?: string;
}) => {
  const recorded = `replace(json_extract(record, '$.units.money.value'), ${CASEY}, ${CASEY} || '${casey}')`;
  const kept =
    splitBetween === undefined
      ? recorded
      : `json_set(${recorded}, '$.split', json_object('way', 'equally',
          'participants', json_array('${splitBetween}'), 'rows', json_array(),
          'rest', json_object('kind', 'equally', 'participants', json_array())))`;
  return `
  INSERT OR REPLACE INTO sync_own_money (expenseId, stamp, money, overridden)
    SELECT id, (SELECT ownMoneyStamp FROM repayments), ${money ?? kept}, 0
    FROM sync_records WHERE type = 'expense' AND id = ${DINNER}`;
};

/** Each edit of the shared ledger's file, with SQL that reads 1 as `edited` once it is done. */
const IDS_OF_EVENTS: [string, string, string][] = [
  [
    "Casey in Dinner's payment and share has NUL and then x after Casey's member ID",
    caseyInDinner(CASEY_NUL_X),
    `SELECT count(*) = 2 AS edited FROM (
      SELECT participant FROM expense_payments WHERE expenseId = ${DINNER}
      UNION ALL SELECT participant FROM expense_shares WHERE expenseId = ${DINNER})
      WHERE participant = ${CASEY_NUL_X}`,
  ],
  [
    "Dinner's payer alone is empty",
    `UPDATE expense_payments SET participant = '' WHERE expenseId = ${DINNER}`,
    `SELECT participant = '' AS edited FROM expense_payments WHERE expenseId = ${DINNER}`,
  ],
  [
    "Casey's share of Dinner alone holds a letter outside ASCII",
    caseyInDinner("'c' || char(228) || 'sey'", ['expense_shares']),
    `SELECT count(*) = 1 AS edited FROM expense_shares WHERE expenseId = ${DINNER} AND participant = 'c' || char(228) || 'sey'`,
  ],
  [
    'Dinner is in the trash, with Casey as in the first edit',
    `UPDATE expenses SET trashOrder = 1 WHERE title = 'Dinner';\n${caseyInDinner(CASEY_NUL_X)}`,
    `SELECT trashOrder = 1 AS edited FROM expenses WHERE title = 'Dinner'`,
  ],
  [
    'Brisbane is a read-only copy, with Casey as in the first edit',
    `${AS_A_COPY};\n${caseyInDinner(CASEY_NUL_X)}`,
    `SELECT readOnly = 'left' AS edited FROM sync_groups`,
  ],
  [
    'Dinner is stored By percentage and Casey is casey and then a space in its payment, shares and percentages',
    `${DINNER_BY_PERCENTAGE};\n${caseyInDinner("'casey '", ['expense_payments', 'expense_shares', 'expense_split_percentages'])}`,
    `SELECT count(*) = 3 AND sum(percentage) = 100 AS edited FROM expense_split_percentages
      WHERE expenseId = ${DINNER} AND participant IN ('casey ', ${TAYLOR}, (SELECT id FROM group_members WHERE name = 'Blake'))`,
  ],
  [
    'Dinner is stored By amount, In proportion, with one more person of what is left over, da na, who does not share it',
    dinnerInProportionWith("'da na'"),
    `SELECT s.leftOver = 'proportion' AND p.participant = 'da na' AS edited
      FROM expense_splits_by_amount s JOIN expense_left_over_people p USING (expenseId)
      WHERE s.expenseId = ${DINNER}`,
  ],
  [
    "the phone's own money change of the repayment names Casey with NUL and then x",
    `UPDATE repayments SET ownMoney = replace(ownMoney, ${CASEY}, ${CASEY} || '\\u0000x')`,
    `SELECT json_extract(ownMoney, '$.receiver') = ${CASEY_NUL_X} AS edited FROM repayments`,
  ],
  [
    'the phone keeps an own money change of Dinner that names Casey with NUL and then x',
    ownMoneyOfDinner({ casey: '\\u0000x' }),
    `SELECT json_extract(money, '$.shares[1].participant') = ${CASEY_NUL_X}
        OR json_extract(money, '$.payments[0].participant') = ${CASEY_NUL_X} AS edited
      FROM sync_own_money WHERE expenseId = ${DINNER}`,
  ],
  [
    "the phone keeps an own money change of Dinner whose payments and shares are Dinner's and whose split is between da na",
    ownMoneyOfDinner({ splitBetween: 'da na' }),
    `SELECT json_extract(money, '$.split.participants[0]') = 'da na'
        AND json_extract(money, '$.payments') = json_extract(r.record, '$.units.money.value.payments')
        AND json_extract(money, '$.shares') = json_extract(r.record, '$.units.money.value.shares') AS edited
      FROM sync_own_money m JOIN sync_records r ON r.type = 'expense' AND r.id = m.expenseId`,
  ],
  [
    'the device ID the phone syncs Brisbane as is phone a',
    "UPDATE sync_groups SET device = 'phone a'",
    `SELECT device = 'phone a' AS edited FROM sync_groups`,
  ],
  [
    'the device ID the phone syncs Brisbane as is empty',
    "UPDATE sync_groups SET device = ''",
    `SELECT device = '' AS edited FROM sync_groups`,
  ],
];

test.each(IDS_OF_EVENTS)(
  '[BACKUP-52.3] writes nothing and says the file cannot be used when, in a shared ledger, %s',
  async (_what, sql, check) => {
    const file = await sharedExport();
    // The edit did what it says.
    expect(rowsIn(edited(file, sql), check)).toEqual([{ edited: 1 }]);

    await expectRefused(file, sql);
  },
);

test.each([
  [
    "Casey in Dinner's payment and share is !~, which is no member",
    caseyInDinner("'!~'"),
  ],
  [
    'the phone syncs Brisbane as the device phone-a, as the app exported it',
    "UPDATE sync_groups SET device = 'phone-a'",
  ],
  [
    'the phone keeps an own money change of Dinner that is the JSON {}',
    ownMoneyOfDinner({ money: "'{}'" }),
  ],
])(
  '[BACKUP-52.3] asks to replace when, in a shared ledger, %s',
  async (_what, sql) => {
    await expectAccepted(await sharedExport(), sql);
  },
);

// The people of a split stored in a group that is no shared ledger (BACKUP-52.3)

/** Keeps Dinner's way Equally, with a percentage under the ID `value` left over from an earlier By percentage. */
const dinnerEquallyWithAPercentageOf = (value: string) => `
  INSERT OR REPLACE INTO expense_splits (expenseId, way) VALUES (${DINNER}, 'equally');
  INSERT INTO expense_split_percentages (expenseId, participant, percentage) VALUES (${DINNER}, ${value}, 100)`;

const IN_A_GROUP: [
  string,
  (value: string) => string,
  (value: string) => string,
][] = [
  [
    'Dinner is stored By amount, In proportion, with one more person of what is left over, who does not share it',
    dinnerInProportionWith,
    (value) => `SELECT s.leftOver = 'proportion' AND p.participant = ${value}
        AND p.participant NOT IN (SELECT participant FROM expense_shares WHERE expenseId = ${DINNER}) AS edited
      FROM expense_splits_by_amount s JOIN expense_left_over_people p USING (expenseId)
      WHERE s.expenseId = ${DINNER}`,
  ],
  [
    'Dinner is stored Equally and keeps a percentage left over from By percentage',
    dinnerEquallyWithAPercentageOf,
    (value) => `SELECT s.way = 'equally' AND p.participant = ${value} AS edited
      FROM expense_splits s JOIN expense_split_percentages p USING (expenseId)
      WHERE s.expenseId = ${DINNER}`,
  ],
];

/** That Dinner is Brisbane's, and that the file holds no shared ledger. */
const IN_BRISBANE_UNSHARED = `SELECT e.spaceId = (SELECT id FROM groups WHERE name = 'Brisbane')
    AND NOT EXISTS (SELECT 1 FROM sync_groups) AS edited
  FROM expenses e WHERE e.title = 'Dinner'`;

test.each(IN_A_GROUP)(
  '[BACKUP-52.3] writes nothing and says the file cannot be used when, in a group that is no shared ledger, %s, under da na',
  async (_what, sql, check) => {
    const file = await taylorsExport();
    const copy = edited(file, sql("'da na'"));
    expect(rowsIn(copy, check("'da na'"))).toEqual([{ edited: 1 }]);
    expect(rowsIn(copy, IN_BRISBANE_UNSHARED)).toEqual([{ edited: 1 }]);

    await expectRefused(file, sql("'da na'"));
  },
);

test.each(IN_A_GROUP)(
  '[BACKUP-52.3] asks to replace when, in a group that is no shared ledger, %s, under !~',
  async (_what, sql, check) => {
    const file = await taylorsExport();
    expect(rowsIn(edited(file, sql("'!~'")), check("'!~'"))).toEqual([
      { edited: 1 },
    ]);

    await expectAccepted(file, sql("'!~'"));
  },
);

// Columns and the types they are declared as (BACKUP-53.2)

const COFFEE_RUN = "WHERE title = 'Coffee run'";

test.each([
  [
    "Coffee run's title",
    `UPDATE expenses SET title = CAST('Coffee run' AS BLOB) ${COFFEE_RUN}`,
    "SELECT typeof(title) = 'blob' AS edited FROM expenses WHERE CAST(title AS TEXT) = 'Coffee run'",
  ],
  [
    "Coffee run's note",
    `UPDATE expenses SET note = CAST('Oat milk' AS BLOB) ${COFFEE_RUN}`,
    `SELECT typeof(note) = 'blob' AS edited FROM expenses ${COFFEE_RUN}`,
  ],
  [
    "Brisbane's name",
    "UPDATE groups SET name = CAST(name AS BLOB) WHERE name = 'Brisbane'",
    "SELECT typeof(name) = 'blob' AS edited FROM groups WHERE CAST(name AS TEXT) = 'Brisbane'",
  ],
  [
    "Casey's name",
    "UPDATE group_members SET name = CAST(name AS BLOB) WHERE name = 'Casey'",
    "SELECT typeof(name) = 'blob' AS edited FROM group_members WHERE CAST(name AS TEXT) = 'Casey'",
  ],
  [
    "the category Gym's name",
    "UPDATE categories SET name = CAST(name AS BLOB) WHERE name = 'Gym'",
    "SELECT typeof(name) = 'blob' AS edited FROM categories WHERE CAST(name AS TEXT) = 'Gym'",
  ],
])(
  '[BACKUP-53.2] writes nothing and says the file cannot be used when %s is stored as bytes',
  async (_what, sql, check) => {
    const file = await taylorsExport();
    expect(rowsIn(edited(file, sql), check)).toEqual([{ edited: 1 }]);

    await expectRefused(file, sql);
  },
);

test("[BACKUP-53.2] writes nothing and says the file cannot be used when a shared ledger's record of Dinner is stored as bytes", async () => {
  const file = await sharedExport();
  const sql = `UPDATE sync_records SET record = CAST(record AS BLOB) WHERE type = 'expense' AND id = ${DINNER}`;
  expect(
    rowsIn(
      edited(file, sql),
      `SELECT typeof(record) = 'blob' AS edited FROM sync_records WHERE type = 'expense' AND id = ${DINNER}`,
    ),
  ).toEqual([{ edited: 1 }]);

  await expectRefused(file, sql);
});

test.each([
  [
    "Coffee run's title is the number 123, which SQLite stores as text",
    `UPDATE expenses SET title = 123 ${COFFEE_RUN}`,
    "SELECT typeof(title) = 'text' AS edited FROM expenses WHERE title = '123'",
  ],
  [
    "Coffee run's note is the text Oat milk",
    `UPDATE expenses SET note = 'Oat milk' ${COFFEE_RUN}`,
    `SELECT typeof(note) = 'text' AS edited FROM expenses ${COFFEE_RUN}`,
  ],
])('[BACKUP-53.2] asks to replace when %s', async (_what, sql, check) => {
  const file = await taylorsExport();
  expect(rowsIn(edited(file, sql), check)).toEqual([{ edited: 1 }]);

  await expectAccepted(file, sql);
});

test.each([
  [
    "the sync clock's milliseconds are the text soon",
    "UPDATE sync_clock SET ms = 'soon'",
    "SELECT typeof(ms) = 'text' AS edited FROM sync_clock",
  ],
  [
    "Brisbane's key epoch is 1.5",
    'UPDATE sync_groups SET epoch = 1.5',
    "SELECT typeof(epoch) = 'real' AS edited FROM sync_groups",
  ],
])(
  '[BACKUP-53.2] writes nothing and says the file cannot be used when, in a shared ledger, %s',
  async (_what, sql, check) => {
    const file = await sharedExport();
    expect(rowsIn(edited(file, sql), check)).toEqual([{ edited: 1 }]);

    await expectRefused(file, sql);
  },
);

test("[BACKUP-53.2] writes nothing and says the file cannot be used when Lunch's place in the Trash is bytes", async () => {
  const file = await taylorsExport();
  const sql = "UPDATE expenses SET trashOrder = x'01' WHERE title = 'Lunch'";
  expect(
    rowsIn(
      edited(file, sql),
      "SELECT typeof(trashOrder) = 'blob' AS edited FROM expenses WHERE title = 'Lunch'",
    ),
  ).toEqual([{ edited: 1 }]);

  await expectRefused(file, sql);
});

test("[BACKUP-53.2] asks to replace when, in a shared ledger, the sync clock's counter is written as the text of its number, which SQLite stores as an integer", async () => {
  const file = await sharedExport();
  const sql = 'UPDATE sync_clock SET counter = CAST(counter AS TEXT)';
  expect(
    rowsIn(
      edited(file, sql),
      "SELECT typeof(counter) = 'integer' AS edited FROM sync_clock",
    ),
  ).toEqual([{ edited: 1 }]);

  await expectAccepted(file, sql);
});

type Declared = 'TEXT' | 'INTEGER' | 'REAL';

/**
 * Every column of the app's tables declared TEXT, INTEGER or REAL, as its migrations make
 * them. A rowid's alias is left out: SQLite stores nothing but integers there.
 */
function declaredColumns() {
  const database = new DatabaseSync(':memory:');
  try {
    for (const migration of appMigrations) database.exec(migration);
    const tables = database
      .prepare(
        "SELECT name, sql FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite%' ORDER BY name",
      )
      .all() as { name: string; sql: string }[];
    return tables.flatMap(({ name: table, sql }) => {
      const columns = database
        .prepare(`PRAGMA table_info("${table}")`)
        .all() as { name: string; type: string; pk: number }[];
      const keys = columns.filter(({ pk }) => pk > 0);
      const rowid =
        !/WITHOUT ROWID/i.test(sql) &&
        keys.length === 1 &&
        keys[0]!.type === 'INTEGER'
          ? keys[0]!.name
          : undefined;
      return columns
        .filter(
          ({ name, type }) =>
            ['TEXT', 'INTEGER', 'REAL'].includes(type) && name !== rowid,
        )
        .map(({ name, type }) => ({
          table,
          column: name,
          type: type as Declared,
        }));
    });
  } finally {
    database.close();
  }
}

/** Gives the personal expense Coffee run an item and a discount (LEDGER-635.1). */
const COFFEE_RUN_WITH_ITEMS = `
  INSERT INTO personal_expense_items (expenseId, position, name, amountMinor)
    SELECT id, 1, 'Latte', 975 FROM expenses WHERE title = 'Coffee run';
  INSERT INTO personal_expense_discounts (expenseId, discountMinor)
    SELECT id, 100 FROM expenses WHERE title = 'Coffee run'`;

/**
 * The file each table has rows in, and the SQL that gives it rows first, if any. The app's
 * other tables have no rows in these files: device_identity, expense_list_orders,
 * expense_split_amounts, expense_split_items, expense_split_item_people, group_invites,
 * join_requests, pending_invites, seen_deletions, sync_refusals, sync_unapplied and
 * sync_uploaded_events.
 */
const WITH_ROWS: Record<string, [string, () => Promise<string>, string]> = {
  ...Object.fromEntries(
    [
      'categories',
      'expense_changes',
      'expense_payments',
      'expense_shares',
      'expense_splits',
      'expenses',
      'group_members',
      'groups',
      'local_identity',
      'repayments',
    ].map((table) => [table, ["Taylor's file", taylorsExport, '']]),
  ),
  ...Object.fromEntries(
    [
      'sync_clock',
      'sync_groups',
      'sync_outbox',
      'sync_received',
      'sync_records',
    ].map((table) => [table, ['the shared file', sharedExport, '']]),
  ),
  expense_split_percentages: [
    'the shared file, Dinner By percentage',
    sharedExport,
    DINNER_BY_PERCENTAGE,
  ],
  expense_splits_by_amount: [
    'the shared file, Dinner By amount, In proportion',
    sharedExport,
    dinnerInProportionWith(TAYLOR),
  ],
  expense_left_over_people: [
    'the shared file, Dinner By amount, In proportion',
    sharedExport,
    dinnerInProportionWith(TAYLOR),
  ],
  ...Object.fromEntries(
    ['personal_expense_discounts', 'personal_expense_items'].map((table) => [
      table,
      [
        "Taylor's file, with an item and a discount of Coffee run",
        taylorsExport,
        COFFEE_RUN_WITH_ITEMS,
      ],
    ]),
  ),
  recorded_payments: [
    "Taylor's file, with a recorded payment",
    taylorsExport,
    A_PAYMENT,
  ],
  ...Object.fromEntries(
    ['dismissed_payments', 'entered_payments'].map((table) => [
      table,
      [
        "Taylor's file, with a payment that was dismissed and entered",
        taylorsExport,
        `${A_PAYMENT};${WHAT_BECAME_OF_IT}`,
      ],
    ]),
  ),
  sync_own_money: [
    'the shared file, with an own money change of Dinner',
    sharedExport,
    ownMoneyOfDinner({}),
  ],
};

/** A value of another type for a column declared `type`, from its own value, and the type SQLite stores it as. */
const OTHER_TYPE: Record<Declared, [(column: string) => string, string]> = {
  TEXT: [(column) => `CAST(coalesce("${column}", 'x') AS BLOB)`, 'blob'],
  INTEGER: [(column) => `coalesce("${column}", 0) || ' soon'`, 'text'],
  REAL: [(column) => `coalesce("${column}", 0) || ' soon'`, 'text'],
};

test.each(
  declaredColumns()
    .filter(({ table }) => Object.hasOwn(WITH_ROWS, table))
    .map(({ table, column, type }) => [table, column, type] as const),
)(
  '[BACKUP-53.2] writes nothing and says the file cannot be used when every row of %s holds in %s, declared %s, a value of another type',
  async (table, column, type) => {
    const [, file, setUp] = WITH_ROWS[table]!;
    const [value, stored] = OTHER_TYPE[type];
    const exported = await file();
    const sql = `${setUp};\nUPDATE "${table}" SET "${column}" = ${value(column)}`;
    // Every row of the table holds the other type.
    expect(
      rowsIn(
        edited(exported, sql),
        `SELECT count(*) > 0 AND count(*) = sum(typeof("${column}") = '${stored}') AS edited FROM "${table}"`,
      ),
    ).toEqual([{ edited: 1 }]);

    await expectRefused(exported, sql);
  },
);

/** The files the column tests edit, each once. */
const SET_UPS = [
  ...new Map(
    Object.values(WITH_ROWS).map((setUp) => [setUp[0], setUp]),
  ).values(),
];

test.each(SET_UPS)(
  '[BACKUP-53.2] asks to replace for %s, as the column tests edit it before they change a column',
  async (_name, file, setUp) => {
    await expectAccepted(await file(), setUp);
  },
);
