import * as fs from 'node:fs';
import * as path from 'node:path';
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
// only thing in the file that breaks a rule (BACKUP-46.1).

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
  '[BACKUP-46.1] writes nothing and says the file cannot be used for a repayment with %s, in a group that is no shared ledger',
  async (_what, value) => {
    await expectRefused(await taylorsExport(), repaymentId(value));
  },
);

test.each([
  ['an empty own ID', EMPTY],
  ['an own ID that is no text', BYTES],
])(
  "[BACKUP-46.1] writes nothing and says the file cannot be used for a shared ledger's repayment with %s",
  async (_what, value) => {
    await expectRefused(await sharedExport(), repaymentId(value));
  },
);

test.each([
  ['a personal expense with an empty own ID', 'Coffee run', EMPTY],
  ['a personal expense with an own ID that is no text', 'Coffee run', BYTES],
  ["a group's expense with an empty own ID", 'Dinner', EMPTY],
])(
  '[BACKUP-46.1] writes nothing and says the file cannot be used for %s, whose payments and shares name that ID too',
  async (_what, title, value) => {
    await expectRefused(await taylorsExport(), expenseId(title, value));
  },
);

test.each([
  ['an empty own ID', EMPTY],
  ['an own ID that is no text', BYTES],
])(
  "[BACKUP-46.1] writes nothing and says the file cannot be used for a shared ledger's expense with %s",
  async (_what, value) => {
    await expectRefused(await sharedExport(), expenseId('Dinner', value));
  },
);

test('[BACKUP-46.1] [BACKUP-32.1] writes nothing and says the file cannot be used for a deleted repayment with an empty own ID', async () => {
  await expectRefused(await taylorsExport(true), repaymentId(EMPTY));
});

test('[BACKUP-46.1] writes nothing and says the file cannot be used for a personal expense in the Trash with an empty own ID', async () => {
  await expectRefused(await taylorsExport(true), expenseId('Lunch', EMPTY));
});

test.each([
  ['repayment', repaymentId(LONG)],
  ['expense', expenseId('Dinner', LONG)],
])(
  "[BACKUP-46.1] asks to replace for a shared ledger's %s whose own ID is very long",
  async (_what, sql) => {
    await expectAccepted(await sharedExport(), sql);
  },
);

test('[BACKUP-46.1] asks to replace for the files these tests edit, as the app exported them', async () => {
  // What the edits above start from is a file the app takes.
  await startOn(phone);

  await chooseFile(await sharedExport());

  expect((await nextAlert(1))[0]).toBe(REPLACE);
});
