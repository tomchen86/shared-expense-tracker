import * as fs from 'node:fs';
import * as path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { ActionSheetIOS, Alert } from 'react-native';
import { waitFor } from '@testing-library/react-native';
import { listCategories } from '../../src/categories';
import { listFormerMembers, listGroups, type Group } from '../../src/groups';
import {
  listExpenses,
  saveExpense,
  splitOfWay,
} from '../../src/ledger/expenses';
import {
  readRepayment,
  saveRepayment,
  updateRepayment,
} from '../../src/ledger/repayments';
import type { LocalIdentity } from '../../src/shell';
import type { Database } from '../../src/storage';
import { openNodeDatabase } from '../../src/storage/node';
import { applySyncEvents, shareGroup } from '../../src/sync';
import {
  REPLACE,
  chooseFile,
  close,
  copyOf,
  edited,
  exportFrom,
  fileWith,
  importFile,
  newPhone,
  nextAlert,
  removePhones,
  resetPhones,
  startOn,
  writeData,
  type Phone,
} from './backup-app';
import {
  alertsShown as membersAlerts,
  membersShown,
  openGroup,
  openMembers,
  tapMember,
} from './group-details-app';
import { resetPhone } from './ledger-expense-app';
import { linesIn } from './ledger-expense-list-app';
import { detailLinesOn, groupCards } from './ledger-group-expense-app';
import { openRepayment } from './ledger-repayment-app';
import {
  DELETED_EXPENSES,
  deletedCounts,
  groupMenuBadged,
  groupMenuTitles,
} from './ledger-trash-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
} from './shell-appearance-app';
import { tapTab } from './shell-tabs-app';
import {
  MINUTE,
  OTHER,
  PHONE,
  YOU,
  at,
  changed,
  created,
  relayed,
} from './sync-app';
import { changedByIn, openFromGroup, sideOf } from './sync-conflict-app';
import { DUPLICATE, duplicatesOn } from './sync-duplicate-app';
import { repaymentSides } from './sync-repayment-app';

// A record a shared ledger stores is JSON, and JSON can write a key of an object twice. The
// import judges a stored record as JSON.parse reads it, which takes the last value of such
// a key (BACKUP-48.3); SQLite's JSON functions take the first. Each test here imports an
// export file in which one stored record writes one key twice, the first value differing
// from the last, with Import Data and Replace, as backup-shared-ledgers.test.tsx does. The
// record then is what the import judged, the one with the last value: every screen shows
// it (BACKUP-14.1), and what the phone does next starts from it (BACKUP-13.3). The export
// file comes from the app's own Export Data, and the edit is read back from the file, both
// ways, before the import.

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

/** When Brisbane becomes a shared ledger: 2026-11-18 14:32 in Taipei, the backup tests' own time. */
const T = Date.parse('2026-11-18T06:32:00Z');
const iso = (ms: number) => new Date(ms).toISOString();

/** Supper and Lunch, expenses another phone adds, and its "not a duplicate" record. */
const SUPPER = 'b0000000-0000-4000-8000-000000000001';
const LUNCH = 'b0000000-0000-4000-8000-000000000002';
const PAIR = 'b0000000-0000-4000-8000-000000000003';
/** Tea, an expense another phone adds in Snacks, a category this phone has not received. */
const TEA = 'b0000000-0000-4000-8000-000000000004';
const SNACKS = {
  id: 'c0000000-0000-4000-8000-000000000001',
  name: 'Snacks',
  color: '#00ACC1',
};

/** A third phone, and what every roster record here carries beside the member (SYNC-250.2). */
const THIRD = 'phone-c';
const BOX_KEY =
  'bc908a559c76aef30842db38b5e1844f63847c087cf94b793fe477da10d44e75';
const userOf = (device: string) =>
  `a5e70000-0000-4000-8000-00000000000${device === THIRD ? 'c' : 'b'}`;

let phone: Phone;

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  jest
    .spyOn(ActionSheetIOS, 'showActionSheetWithOptions')
    .mockImplementation(() => undefined);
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

// The phone while the app is closed

/** Does `work` on the phone's data while the app is closed, with the phone's clock at `ms`. */
async function onPhone<R>(
  on: Phone,
  ms: number,
  work: (database: Database, identity: LocalIdentity) => Promise<R>,
): Promise<R> {
  jest.useFakeTimers();
  jest.setSystemTime(ms);
  let result: R | undefined;
  await writeData(on, {}, async (database, identity) => {
    result = await work(database, identity);
  });
  return result as R;
}

/** Reads the phone's data without the app. */
async function read<R>(on: Phone, query: (database: Database) => Promise<R>) {
  const database = openNodeDatabase(on.database, { readOnly: true });
  try {
    return await query(database);
  } finally {
    await database.close();
  }
}

async function brisbaneIn(database: Database): Promise<Group> {
  const group = (await listGroups(database)).find(
    (candidate) => candidate.name === 'Brisbane',
  );
  if (group === undefined) throw new Error('No group named Brisbane');
  return group;
}

const memberOf = (group: Group, name: string) =>
  group.members.find((member) => member.name === name)!.id;

/** Brisbane's members and former members on the phone, by name, in the order the app lists them. */
const peopleOn = (on: Phone) =>
  read(on, async (database) => {
    const brisbane = await brisbaneIn(database);
    return {
      members: brisbane.members.map((member) => member.name),
      former: (await listFormerMembers(database, brisbane.id)).map(
        (member) => member.name,
      ),
    };
  });

/** Hands the phone these events of another phone for Brisbane, in this order, in one go. */
const receiveOn = (
  on: Phone,
  ms: number,
  events: (brisbane: Group, database: Database) => Promise<unknown[]>,
) =>
  onPhone(on, ms, async (database) => {
    const brisbane = await brisbaneIn(database);
    await applySyncEvents(
      database,
      brisbane.id,
      (await events(brisbane, database)).map((content) => relayed(content)),
    );
  });

// The export file

/** An amount in USD that Casey pays and Taylor and Casey share, as an expense's money unit. */
function moneyOf(brisbane: Group, amountMinor: number) {
  const casey = memberOf(brisbane, 'Casey');
  const half = Math.floor(amountMinor / 2);
  return {
    amountMinor,
    currency: 'USD',
    payments: [{ participant: casey, amountMinor }],
    shares: [
      {
        participant: memberOf(brisbane, 'Taylor'),
        amountMinor: amountMinor - half,
      },
      { participant: casey, amountMinor: half },
    ],
  };
}

/** Brisbane's Food & Dining, as an expense's category unit writes it. */
async function foodOf(database: Database, brisbane: Group) {
  const food = (await listCategories(database, brisbane.id)).find(
    (category) => category.name === 'Food & Dining',
  )!;
  return { id: food.id, name: food.name, color: food.color };
}

/** An expense of 100.01 USD on 2026-11-18 in Brisbane as another phone adds it. */
async function expenseUnits(database: Database, title: string) {
  const brisbane = await brisbaneIn(database);
  return {
    title,
    date: '2026-11-18',
    note: null,
    category: await foodOf(database, brisbane),
    money: moneyOf(brisbane, 10001),
    trashed: false,
  };
}

/** The first event of the roster record of `device`, which represents the member, stamped by `writer`. */
const represents = (
  device: string,
  memberId: string,
  stamp: ReturnType<typeof at>,
) =>
  created('device', device, stamp, {
    member: { memberId, userId: userOf(device), boxKey: BOX_KEY },
  });

let exported: { name: string; bytes: Buffer } | undefined;

/**
 * An export file of Taylor's phone, device `phone-a`, exported once for the whole test file;
 * each test gets a copy. Brisbane has Casey, Blake and Dana, Taylor's Dinner of 100.01 USD on
 * 2026-11-18 and Brunch of 60.00 USD the day before, and two repayments from Taylor to
 * Casey, of 10.00 USD and of 20.00 USD, and is a shared ledger since T. A minute later
 * Taylor changed Brunch to 80.00 and the second repayment to 30.00. A minute after that the
 * phone applied what `phone-b` wrote: Supper, alike Dinner; the "not a duplicate" record
 * that names the two; Lunch, which that phone then moved to the trash; Brunch at 90.00 and
 * the second repayment at 40.00, each based on the amount Taylor's change was based on, so
 * both need review (LEDGER-152.5, LEDGER-385.2); and Tea, in a category the phone has not
 * received, so Tea stores Uncategorized (SYNC-41.1). Its roster has `phone-b` for Casey and
 * `phone-c` for Blake, and no phone for Dana.
 */
async function taylorsFile(): Promise<string> {
  if (exported === undefined) {
    const taylors = newPhone();
    jest.useFakeTimers();
    jest.setSystemTime(T);
    let dinner = '';
    let brunch = '';
    let seeded: ReturnType<typeof at> | undefined;
    let twenty = '';
    let seededTwenty: ReturnType<typeof at> | undefined;
    await writeData(
      taylors,
      {
        name: 'Taylor',
        groups: [{ name: 'Brisbane', members: ['Casey', 'Blake', 'Dana'] }],
        expenses: [
          {
            title: 'Dinner',
            amount: '100.01',
            date: '2026-11-18',
            group: 'Brisbane',
          },
          {
            title: 'Brunch',
            amount: '60',
            date: '2026-11-17',
            group: 'Brisbane',
          },
        ],
      },
      async (database) => {
        const brisbane = await brisbaneIn(database);
        for (const amountMinor of [1000, 2000])
          await saveRepayment(database, {
            spaceId: brisbane.id,
            date: '2026-11-18',
            amountMinor,
            currency: 'USD',
            payer: memberOf(brisbane, 'Taylor'),
            receiver: memberOf(brisbane, 'Casey'),
          });
        await shareGroup(database, { groupId: brisbane.id, device: PHONE });
        const stamped = async (type: string, id: string) => {
          const [{ record }] = await database.all<{ record: string }>(
            'SELECT record FROM sync_records WHERE type = ? AND id = ?',
            [type, id],
          );
          return (
            JSON.parse(record) as {
              units: { money: { stamp: ReturnType<typeof at> } };
            }
          ).units.money.stamp;
        };
        [{ id: twenty }] = await database.all<{ id: string }>(
          'SELECT id FROM repayments WHERE amountMinor = 2000',
        );
        seededTwenty = await stamped('repayment', twenty);
        const stored = await listExpenses(database, brisbane.id);
        dinner = stored.find((expense) => expense.title === 'Dinner')!.id;
        brunch = stored.find((expense) => expense.title === 'Brunch')!.id;
        seeded = await stamped('expense', brunch);
      },
    );
    await onPhone(taylors, T + MINUTE, async (database, identity) => {
      const brisbane = await brisbaneIn(database);
      const original = (await listExpenses(database, brisbane.id)).find(
        (expense) => expense.id === brunch,
      )!;
      await saveExpense(
        database,
        identity,
        {
          title: original.title,
          amountMinor: 8000,
          currency: original.currency,
          date: original.date,
          note: original.note,
          categoryId: original.category.id,
        },
        original,
        {
          groupId: brisbane.id,
          payerId: original.payments[0].participant,
          participants: original.shares.map((share) => share.participant),
        },
      );
      const opened = (await readRepayment(database, twenty))!;
      await updateRepayment(
        database,
        twenty,
        { ...opened, amountMinor: 3000 },
        { values: opened, units: opened.units },
      );
    });
    const then = T + 2 * MINUTE;
    await receiveOn(taylors, then, async (brisbane, database) => [
      created('expense', SUPPER, at(then), {
        ...(await expenseUnits(database, 'Supper')),
      }),
      created('distinct', PAIR, at(then, 1), { expenses: [dinner, SUPPER] }),
      created('expense', LUNCH, at(then, 2), {
        ...(await expenseUnits(database, 'Lunch')),
      }),
      changed('expense', LUNCH, at(then, 3), { trashed: true }),
      changed(
        'expense',
        brunch,
        at(then, 4),
        { money: moneyOf(brisbane, 9000) },
        { money: seeded! },
      ),
      represents(OTHER, memberOf(brisbane, 'Casey'), at(then, 5, THIRD)),
      represents(THIRD, memberOf(brisbane, 'Blake'), at(then, 6)),
      changed(
        'repayment',
        twenty,
        at(then, 7),
        {
          money: {
            amountMinor: 4000,
            currency: 'USD',
            payer: memberOf(brisbane, 'Taylor'),
            receiver: memberOf(brisbane, 'Casey'),
          },
        },
        { money: seededTwenty! },
      ),
      created('expense', TEA, at(then, 8), {
        title: 'Tea',
        date: '2026-11-16',
        note: null,
        category: SNACKS,
        money: moneyOf(brisbane, 1200),
        trashed: false,
      }),
    ]);
    const { file } = await exportFrom(taylors, iso(T + 3 * MINUTE));
    exported = { name: path.basename(file), bytes: fs.readFileSync(file) };
  }
  return fileWith(exported.name, exported.bytes);
}

/** What `sql` reads from the SQLite database `file`. */
function rowsIn<Row>(file: string, sql: string, ...values: string[]): Row[] {
  const database = new DatabaseSync(file, { readOnly: true });
  try {
    return database.prepare(sql).all(...values) as Row[];
  } finally {
    database.close();
  }
}

/** The ID of the one row of `table` in `file` that `where`, an SQL condition, picks. */
function idIn(file: string, table: string, where: string): string {
  const rows = rowsIn<{ id: string }>(
    file,
    `SELECT id FROM ${table} WHERE ${where}`,
  );
  expect(rows).toHaveLength(1);
  return rows[0].id;
}

/** A key of a stored text, as the keys that lead to it, and the value it is first written with. */
type Twice = [keys: string[], first: unknown];

/**
 * `value` as JSON, with each key of `twice` written twice: first with the value given for
 * it, then with the value it has.
 */
function writtenTwice(value: unknown, twice: Twice[]): string {
  const held = value as Record<string, unknown>;
  for (const [[key]] of twice)
    if (!(key in held)) throw new Error(`Nothing is written under ${key}`);
  return `{${Object.entries(held)
    .map(([name, under]) => {
      const written = (of: unknown) =>
        `${JSON.stringify(name)}:${JSON.stringify(of)}`;
      const here = twice.filter(([[key]]) => key === name);
      if (here.length === 0) return written(under);
      const whole = here.find(([keys]) => keys.length === 1);
      return whole
        ? `${written(whole[1])},${written(under)}`
        : `${JSON.stringify(name)}:${writtenTwice(
            under,
            here.map(([[, ...rest], first]) => [rest, first]),
          )}`;
    })
    .join(',')}}`;
}

/** Where a stored text is: the column of the table, in the one row `where` picks. */
interface Stored {
  table: string;
  column: string;
  where: string;
}
const RECORD: Stored = {
  table: 'sync_records',
  column: 'record',
  where: 'type = ? AND id = ?',
};

/**
 * A copy of `file` in which the stored text that `values` pick writes each key of `twice`
 * twice: first with the value given for it, then with the value it has. The edit is read
 * back from the copy: JSON.parse reads the text as it was, and SQLite's JSON functions read
 * the first value of each key.
 */
function withKeysTwice(
  file: string,
  { table, column, where }: Stored,
  values: string[],
  twice: Twice[],
): string {
  const copy = copyOf(file);
  const database = new DatabaseSync(copy);
  try {
    const read = () =>
      database
        .prepare(`SELECT ${column} AS text FROM ${table} WHERE ${where}`)
        .all(...values) as { text: string }[];
    const [{ text }] = read();
    database
      .prepare(`UPDATE ${table} SET ${column} = ? WHERE ${where}`)
      .run(writtenTwice(JSON.parse(text), twice), ...values);
    const [after] = read();
    expect(after.text).not.toBe(text);
    expect(JSON.parse(after.text)).toEqual(JSON.parse(text));
    for (const [keys, first] of twice) {
      const [{ taken }] = database
        .prepare(`SELECT ? -> ? AS taken`)
        .all(after.text, `$.${keys.join('.')}`) as { taken: string }[];
      expect(JSON.parse(taken)).toEqual(first);
      expect(JSON.parse(taken)).not.toEqual(
        keys.reduce<unknown>(
          (under, key) => (under as Record<string, unknown>)[key],
          JSON.parse(text),
        ),
      );
    }
  } finally {
    database.close();
  }
  return copy;
}

/** As withKeysTwice, for one key of the record of the type and ID. */
const withKeyTwice = (
  file: string,
  type: string,
  id: string,
  keys: string[],
  first: unknown,
) => withKeysTwice(file, RECORD, [type, id], [[keys, first]]);

/**
 * Starts the app on the test's phone, which never ran it, and imports `file` with Import
 * Data: the app asks "Replace All Data?", and Replace is pressed (importFile).
 */
async function importOnNewPhone(file: string) {
  const app = await startOn(phone, { now: iso(T + 4 * MINUTE) });
  await importFile(file);
  return app;
}

/** The lines of the details open on the tab that name a way an expense is split (LEDGER-287.4). */
const waysOn = (tabName: string) =>
  detailLinesOn(tabName).filter((line) =>
    ['Equally', 'By percentage', 'By amount', 'By item'].includes(line),
  );

/** Opens Brisbane on the Groups tab and waits for its expenses. */
async function openBrisbane() {
  await tapTab('Groups');
  await openGroup('Brisbane');
  await waitFor(() =>
    expect(groupCards('Brisbane').map((shown) => linesIn(shown)[0])).toContain(
      'Supper',
    ),
  );
}

// What the screens show right after the import

test('[BACKUP-14.1] [SYNC-202.1] marks no possible duplicate after an import whose "not a duplicate" record writes the value of its pair twice, the last naming the two expenses', async () => {
  const file = withKeyTwice(
    await taylorsFile(),
    'distinct',
    PAIR,
    ['units', 'expenses', 'value'],
    [LUNCH, SUPPER],
  );

  await importOnNewPhone(file);
  await openBrisbane();

  expect(duplicatesOn('Brisbane')).toEqual([]);
  expect(
    groupCards('Brisbane').flatMap((shown) => linesIn(shown)),
  ).not.toContain(DUPLICATE);
});

test('[BACKUP-14.1] [GROUPS-175.3] counts an expense another phone deleted after an import whose record writes the stamp of its "in the trash" unit twice, the last of another phone', async () => {
  const file = withKeyTwice(
    await taylorsFile(),
    'expense',
    LUNCH,
    ['units', 'trashed', 'stamp'],
    { ms: T + MINUTE, counter: 3, device: PHONE },
  );

  await importOnNewPhone(file);
  await openBrisbane();
  await waitFor(() =>
    expect(groupMenuTitles('Brisbane')).toContain(DELETED_EXPENSES),
  );

  expect(deletedCounts('Brisbane')).toEqual(['1']);
  expect(groupMenuBadged('Brisbane')).toBe(true);
});

test.each([
  [
    "the expense's record writes the stamp of its money unit twice, the last of that member's phone",
    (taylors: string) =>
      withKeyTwice(
        taylors,
        'expense',
        idIn(taylors, 'expenses', "title = 'Brunch'"),
        ['units', 'money', 'stamp'],
        { ms: T + 2 * MINUTE, counter: 4, device: THIRD },
      ),
  ],
  [
    'the roster record of that phone writes the value of its unit twice, the last naming that member',
    (taylors: string) =>
      withKeyTwice(taylors, 'device', OTHER, ['units', 'member', 'value'], {
        memberId: idIn(taylors, 'group_members', "name = 'Blake'"),
        userId: userOf(OTHER),
        boxKey: BOX_KEY,
      }),
  ],
])(
  '[BACKUP-14.1] [LEDGER-414.1] names the member whose phone changed the current amount after an import in which %s',
  async (_, twice) => {
    await importOnNewPhone(twice(await taylorsFile()));

    await openFromGroup('Brisbane', 'Brunch');

    await waitFor(() =>
      expect(changedByIn(detailLinesOn('Groups'))).toHaveLength(1),
    );
    expect(changedByIn(detailLinesOn('Groups'))).toEqual(['Changed by Casey']);
  },
);

test('[BACKUP-14.1] [LEDGER-287.4] shows the way the money of an expense gives after an import whose expense record writes the value of its money unit twice, the last with no split', async () => {
  const taylors = await taylorsFile();
  const [taylor, casey] = ['Taylor', 'Casey'].map((name) =>
    idIn(taylors, 'group_members', `name = '${name}'`),
  );
  // 100.01 by percentage, 70 and 30, as this app writes it into an expense's money.
  const shares = [
    { participant: taylor, amountMinor: 7001 },
    { participant: casey, amountMinor: 3000 },
  ];
  const byPercentage = {
    amountMinor: 10001,
    currency: 'USD',
    payments: [{ participant: casey, amountMinor: 10001 }],
    shares,
    split: splitOfWay(
      { amountMinor: 10001, shares },
      { way: 'percentage', percentages: [70, 30] },
    ),
  };
  expect(byPercentage.split).toBeDefined();
  const file = withKeyTwice(
    taylors,
    'expense',
    SUPPER,
    ['units', 'money', 'value'],
    byPercentage,
  );

  await importOnNewPhone(file);
  await openFromGroup('Brisbane', 'Supper');

  await waitFor(() => expect(waysOn('Groups')).toHaveLength(1));
  expect(waysOn('Groups')).toEqual(['Equally']);
});

test('[BACKUP-11.3] counts no change as lost for a repayment the group has whole, after an import whose repayment record writes its units twice, the last with all three', async () => {
  const taylors = await taylorsFile();
  const file = withKeyTwice(
    taylors,
    'repayment',
    idIn(taylors, 'repayments', 'amountMinor = 1000'),
    ['units'],
    {},
  );
  // A file that no longer holds the repayment: an import of it would lose what the group
  // lacks of the repayment, and nothing else.
  const without = edited(taylors, 'DELETE FROM repayments');
  await importOnNewPhone(file);
  await tapTab('Settings');

  await chooseFile(without);

  const [title, message] = await nextAlert(2);
  expect(title).toBe(REPLACE);
  expect(message).toMatch(/^This file was exported on /);
  expect(message).not.toMatch(/sent yet/);
});

test("[BACKUP-11.3] counts no change as lost for a repayment the local data has a tombstone for, after an import whose repayment record writes whether it is deleted twice, the last the tombstone's stamp", async () => {
  const taylors = await taylorsFile();
  const id = idIn(taylors, 'repayments', 'amountMinor = 1000');
  const stamp = at(T + 2 * MINUTE, 9);
  const WHICH = `type = 'repayment' AND id = '${id}'`;
  const file = edited(
    taylors,
    `UPDATE sync_records
     SET record = '{"deleted":null,"deleted":${JSON.stringify(stamp)},"units":{}}'
     WHERE ${WHICH}`,
  );
  const [stored] = rowsIn<{ record: string; first: string }>(
    file,
    `SELECT record, record -> '$.deleted' AS first FROM sync_records WHERE ${WHICH}`,
  );
  expect(JSON.parse(stored.record)).toEqual({ deleted: stamp, units: {} });
  expect(stored.first).toBe('null');
  const without = edited(taylors, 'DELETE FROM repayments');
  await importOnNewPhone(file);
  await tapTab('Settings');

  await chooseFile(without);

  const [title, message] = await nextAlert(2);
  expect(title).toBe(REPLACE);
  expect(message).toMatch(/^This file was exported on /);
  expect(message).not.toMatch(/sent yet/);
});

test('[BACKUP-14.1] [LEDGER-152.5] names no way under the current amount of an expense that needs review, after an import whose expense record writes the value of its money unit twice, the last with no split', async () => {
  const taylors = await taylorsFile();
  const [taylor, casey] = ['Taylor', 'Casey'].map((name) =>
    idIn(taylors, 'group_members', `name = '${name}'`),
  );
  // 90.00 by percentage, 50 and 50: the amounts of the money the record holds.
  const shares = [
    { participant: taylor, amountMinor: 4500 },
    { participant: casey, amountMinor: 4500 },
  ];
  const byPercentage = {
    amountMinor: 9000,
    currency: 'USD',
    payments: [{ participant: casey, amountMinor: 9000 }],
    shares,
    split: splitOfWay(
      { amountMinor: 9000, shares },
      { way: 'percentage', percentages: [50, 50] },
    ),
  };
  expect(byPercentage.split).toBeDefined();
  const file = withKeyTwice(
    taylors,
    'expense',
    idIn(taylors, 'expenses', "title = 'Brunch'"),
    ['units', 'money', 'value'],
    byPercentage,
  );

  await importOnNewPhone(file);
  await openFromGroup('Brisbane', 'Brunch');

  await waitFor(() =>
    expect(changedByIn(detailLinesOn('Groups'))).toHaveLength(1),
  );
  const lines = detailLinesOn('Groups');
  expect(
    lines.slice(lines.indexOf('CURRENT') + 1, lines.indexOf('YOURS')),
  ).toEqual([...sideOf('$90.00', 'Casey', [YOU, 'Casey']), 'Changed by Casey']);
});

test('[BACKUP-14.1] [LEDGER-385.2] names who paid and who received in your change of a repayment that needs review, after an import whose own money of the repayment writes each of the two twice', async () => {
  const taylors = await taylorsFile();
  const file = withKeysTwice(
    taylors,
    { table: 'repayments', column: 'ownMoney', where: 'amountMinor = 4000' },
    [],
    [
      [['payer'], idIn(taylors, 'group_members', "name = 'Blake'")],
      [['receiver'], idIn(taylors, 'group_members', "name = 'Dana'")],
    ],
  );

  await importOnNewPhone(file);
  await tapTab('Groups');
  await openGroup('Brisbane');
  await openRepayment('Brisbane', 'You paid Casey');

  await waitFor(() => expect(repaymentSides().yours).toBeDefined());
  expect(repaymentSides()).toEqual({
    current: ['$40.00', 'You paid Casey'],
    yours: ['$30.00', 'You paid Casey'],
  });
});

test('[BACKUP-14.1] [GROUPS-150.1] confirms before removing a member another phone represents, after an import in which the roster record of that phone writes the value of its unit twice, the first naming nobody', async () => {
  const taylors = await taylorsFile();
  const file = withKeyTwice(
    taylors,
    'device',
    OTHER,
    ['units', 'member', 'value'],
    null,
  );
  await importOnNewPhone(file);
  await tapTab('Groups');
  await openGroup('Brisbane');
  await openMembers('Brisbane');
  expect(membersShown()).toContain('Casey, Joined');
  const shown = membersAlerts().length;

  const menu = await tapMember('Casey, Joined');
  await menu!.choose('Remove from Group');

  expect(membersAlerts().slice(shown)).toEqual([
    [
      'Remove Casey?',
      "Casey's phone will lose access to this group right away. Their past payments and shares will be kept.",
    ],
  ]);
});

// What the phone does with the next events it receives

/** Another phone renames Blake to Blakey, two minutes after the import. */
const blakeRenamed = (on: Phone) =>
  receiveOn(on, T + 6 * MINUTE, async (brisbane) => [
    changed('member', memberOf(brisbane, 'Blake'), at(T + 6 * MINUTE), {
      name: 'Blakey',
    }),
  ]);

test('[BACKUP-13.3] [SYNC-37.1] applies a member\'s event, and keeps the members in their order, after an import whose member record writes the stamp of its "removed" unit twice, the first no stamp', async () => {
  const taylors = await taylorsFile();
  const file = withKeyTwice(
    taylors,
    'member',
    idIn(taylors, 'group_members', "name = 'Casey'"),
    ['units', 'removed', 'stamp'],
    'bad',
  );
  await close(await importOnNewPhone(file));

  await expect(blakeRenamed(phone)).resolves.toBeUndefined();

  expect(await peopleOn(phone)).toEqual({
    members: ['Taylor', 'Casey', 'Blakey', 'Dana'],
    former: [],
  });
});

test('[BACKUP-13.3] [SYNC-36.4] keeps a member no phone represents in the group when a member\'s event is applied after an import whose member record writes the value of its "removed" unit twice, the last "no"', async () => {
  const taylors = await taylorsFile();
  const file = withKeyTwice(
    taylors,
    'member',
    idIn(taylors, 'group_members', "name = 'Dana'"),
    ['units', 'removed', 'value'],
    true,
  );
  await close(await importOnNewPhone(file));

  await blakeRenamed(phone);

  expect(await peopleOn(phone)).toEqual({
    members: ['Taylor', 'Casey', 'Blakey', 'Dana'],
    former: [],
  });
});

/** Another phone's first event of Snacks arrives, two minutes after the import. */
const snacksArrive = (on: Phone) =>
  receiveOn(on, T + 6 * MINUTE, async () => [
    created('category', SNACKS.id, at(T + 6 * MINUTE), {
      name: SNACKS.name,
      color: SNACKS.color,
      archived: false,
    }),
  ]);

/** The category the phone stores for the expense: its ID, and the name and color kept with it. */
const categoryOf = (on: Phone, expenseId: string) =>
  read(
    on,
    async (database) =>
      (await listExpenses(database)).find((expense) => expense.id === expenseId)
        ?.category,
  );

test('[BACKUP-13.3] [SYNC-41.1] leaves an expense in its category when another category arrives, after an import whose expense record writes the value of its category unit twice, the first naming that category', async () => {
  const taylors = await taylorsFile();
  const file = withKeyTwice(
    taylors,
    'expense',
    SUPPER,
    ['units', 'category', 'value'],
    { id: SNACKS.id, name: 'Bogus', color: '#000000' },
  );
  await close(await importOnNewPhone(file));

  await snacksArrive(phone);

  expect(await categoryOf(phone, SUPPER)).toEqual(
    await read(phone, async (database) =>
      foodOf(database, await brisbaneIn(database)),
    ),
  );
  expect(
    await read(phone, async (database) =>
      (await listCategories(database, (await brisbaneIn(database)).id)).map(
        (category) => category.name,
      ),
    ),
  ).toContain('Snacks');
});

test('[BACKUP-13.3] [SYNC-41.1] gives a waiting expense its category when that category arrives, with the name and the color its record holds, after an import whose expense record writes each of the two twice in the value of its category unit', async () => {
  const file = withKeysTwice(
    await taylorsFile(),
    RECORD,
    ['expense', TEA],
    [
      [['units', 'category', 'value', 'name'], 'Bogus'],
      [['units', 'category', 'value', 'color'], '#000000'],
    ],
  );
  await close(await importOnNewPhone(file));
  expect(await categoryOf(phone, TEA)).toMatchObject({ name: 'Uncategorized' });

  await snacksArrive(phone);

  expect(await categoryOf(phone, TEA)).toEqual(SNACKS);
});
