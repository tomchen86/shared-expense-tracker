import * as fs from 'node:fs';
import * as path from 'node:path';
import { Alert } from 'react-native';
import { screen, waitFor } from '@testing-library/react-native';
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
  importFile,
  newPhone,
  nextAlert,
  removePhones,
  resetPhones,
  startOn,
  taylorsExport,
  writeData,
  writeSamsData,
  writeTaylorsData,
  type ExportFile,
  type Phone,
} from './backup-app';
import {
  balanceLines,
  balancesLines,
  openBalances,
  showGroup,
} from './group-balances-app';
import { goBackFrom } from './group-details-app';
import { resetPhone } from './ledger-expense-app';
import { archiveGroup, deleteFromGroup } from './ledger-group-expense-app';
import { linesIn } from './ledger-expense-list-app';
import {
  deleteRepayment,
  editRepayment,
  expectRepaymentForm,
  expectRepaymentFormClosed,
  fillRepayment,
  pressInRepayment,
  pushNewRepayment,
  recordRepayment,
  repaymentRowNames,
  repaymentRowOn,
  restoreRepayment,
  storedRepaymentValues,
  storedRepayments,
} from './ledger-repayment-app';
import { expectDeleted, showDeletedExpenses } from './ledger-trash-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from './shell-appearance-app';
import { tapTab } from './shell-tabs-app';

// Runs on iOS, on a development build, as backup-import.test.tsx does: each test starts
// the app on a phone of its own (backup-app), in Taipei at 2026-11-18 14:32, in a region
// whose currency is USD. The repayment of the backup spec's Purpose is recorded in New
// Repayment on a phone that holds Taylor's data, and the export files come from the
// app's own Export Data. The files that cannot be imported are copies of those, edited
// as the SQLite databases they are (ADR-0020): the edits name the table the repayments
// are stored in, `repayments`, and its columns by the names of the ledger's Repayment.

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

/** Records the repayment of the backup spec's Purpose in the running app: on 2026-11-14 Taylor pays Casey 20.00 USD in Brisbane. */
const taylorRepaysCasey = () =>
  recordRepayment('Brisbane', {
    to: 'Casey',
    amount: '20',
    date: '2026-11-14',
  });

/** A phone with Taylor's data plus the repayment, after `more` in the running app; the app is closed. */
async function taylorsPhoneWithRepayment(more?: () => Promise<void>) {
  const taylors = newPhone();
  await writeTaylorsData(taylors);
  const app = await startOn(taylors);
  await taylorRepaysCasey();
  await more?.();
  await close(app);
  return taylors;
}

let exported:
  { name: string; bytes: Buffer; data: ExportFile['data'] } | undefined;

/**
 * An export file of Taylor's data plus the repayment, exported by the app itself. The
 * app exports it once for the whole test file; each test gets a copy.
 */
async function exportWithRepayment(): Promise<ExportFile> {
  if (exported === undefined) {
    const { file, data } = await exportFrom(await taylorsPhoneWithRepayment());
    exported = {
      name: path.basename(file),
      bytes: fs.readFileSync(file),
      data,
    };
  }
  return { file: fileWith(exported.name, exported.bytes), data: exported.data };
}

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

/** The lines of Brisbane's Balances for Taylor's data plus the repayment: Dinner's shares are 33.34, 33.34 and 33.33. */
const BALANCES = [
  'Taylor (You)',
  'Owes $13.34',
  'Paid $0.00 · Share $33.34',
  'Repaid $20.00 · Received $0.00',
  'Casey',
  'Is Owed $46.67',
  'Paid $100.01 · Share $33.34',
  'Repaid $0.00 · Received $20.00',
  'Blake',
  'Owes $33.33',
  'Paid $0.00 · Share $33.33',
];

// What an export file carries

test('[BACKUP-30.1] gives a new phone the repayments of the export file, with the same nets', async () => {
  const { file, data } = await exportWithRepayment();
  await startOn(phone);

  await importFile(file);

  expect(dataIn(phone.database)).toEqual(data);
  expect(await storedRepaymentValues(phone.database)).toMatchObject([
    { date: '2026-11-14', amountMinor: 2000, currency: 'USD' },
  ]);
  await showGroup('Brisbane');
  await waitFor(() =>
    expect(balanceLines('Brisbane')).toEqual(['You owe: $13.34']),
  );
  expect(repaymentRowNames('Brisbane')).toEqual([
    'You paid Casey, $20.00, Repayment, Nov 14, 2026',
  ]);
  await openBalances('Brisbane');
  expect(balancesLines()).toEqual(BALANCES);
});

test('[BACKUP-30.1] leaves repayments out of the number of expenses the confirmation gives', async () => {
  const { file } = await exportWithRepayment();
  await startOn(phone);

  await chooseFile(file);

  const [title, message] = await nextAlert(1);
  expect(title).toBe(REPLACE);
  expect(message).toContain(' has 2 groups and 3 expenses. ');
});

test('[BACKUP-30.1] leaves nothing of a repayment the phone recorded after it exported the file', async () => {
  const taylors = await taylorsPhoneWithRepayment();
  const { file } = await exportFrom(taylors);
  await startOn(taylors);
  await recordRepayment('Brisbane', {
    from: 'Casey',
    to: 'Taylor (You)',
    amount: '5',
  });
  expect(await storedRepayments(taylors.database)).toHaveLength(2);
  await goBackFrom('Brisbane');
  await tapTab('Settings');

  await importFile(file);

  expect(await storedRepaymentValues(taylors.database)).toMatchObject([
    { date: '2026-11-14', amountMinor: 2000 },
  ]);
  await showGroup('Brisbane');
  await waitFor(() =>
    expect(balanceLines('Brisbane')).toEqual(['You owe: $13.34']),
  );
});

test('[BACKUP-30.1] leaves no repayment on a phone that imports a file without any', async () => {
  const { file } = await taylorsExport();
  const taylors = await taylorsPhoneWithRepayment();
  expect(await storedRepayments(taylors.database)).toHaveLength(1);
  await startOn(taylors);

  await importFile(file);

  expect(await storedRepayments(taylors.database)).toEqual([]);
  await showGroup('Brisbane');
  await waitFor(() =>
    expect(balanceLines('Brisbane')).toEqual(['You owe: $33.34']),
  );
});

// Export files whose repayments break a rule

const COFFEE_RUN = "(SELECT id FROM expenses WHERE title = 'Coffee run')";
const member = (name: string) =>
  `(SELECT id FROM group_members WHERE name = '${name}')`;

/** Edits to the export file of Taylor's data plus the repayment that break one rule each. */
const AGAINST_THE_RULES: [string, string][] = [
  ['an amount of 0', 'UPDATE repayments SET amountMinor = 0'],
  ['an amount below 0', 'UPDATE repayments SET amountMinor = -2000'],
  [
    'an amount above 999,999,999,999 minor units',
    'UPDATE repayments SET amountMinor = 1000000000000',
  ],
  [
    'an amount that is no whole number of minor units',
    'UPDATE repayments SET amountMinor = 12.5',
  ],
  [
    'a payer who is not a member of the group',
    "UPDATE repayments SET payer = 'stranger'",
  ],
  [
    // Taylor's data has Tokyo too: a member of another group is no member of Brisbane.
    'a receiver who is your member of another group',
    "UPDATE repayments SET receiver = (SELECT m.id FROM group_members m JOIN groups g ON g.id = m.groupId WHERE g.name = 'Tokyo' AND m.name = 'Taylor')",
  ],
  [
    'a payer who is also the receiver',
    'UPDATE repayments SET receiver = payer',
  ],
  [
    'a receiver who is not a member of the group',
    "UPDATE repayments SET receiver = 'stranger'",
  ],
  [
    'a receiver who is the personal participant',
    `UPDATE repayments SET receiver = (SELECT participant FROM expense_payments WHERE expenseId = ${COFFEE_RUN})`,
  ],
  [
    'the personal space as its space',
    'UPDATE repayments SET spaceId = (SELECT personalSpaceId FROM local_identity)',
  ],
  ['a space that is not a group', "UPDATE repayments SET spaceId = 'nowhere'"],
  [
    'a currency that is not supported',
    "UPDATE repayments SET currency = 'XYZ'",
  ],
  ['a date that does not exist', "UPDATE repayments SET date = '2025-02-30'"],
];

test.each(AGAINST_THE_RULES)(
  '[BACKUP-31.1] writes nothing and says the file cannot be used for a repayment with %s',
  async (_what, sql) => {
    const { file } = await exportWithRepayment();

    await expectRefused(file, sql);
  },
);

test('[BACKUP-31.1] asks to replace for a repayment that names a former member of the group', async () => {
  const { file } = await exportWithRepayment();
  await startOn(phone);

  await chooseFile(
    edited(file, `UPDATE repayments SET receiver = ${member('Blake')}`),
  );

  expect((await nextAlert(1))[0]).toBe(REPLACE);
});

test('[BACKUP-31.1] imports the repayment of an archived group', async () => {
  const taylors = await taylorsPhoneWithRepayment(async () => {
    await goBackFrom('Brisbane');
    await archiveGroup('Brisbane');
  });
  const { file, data } = await exportFrom(taylors);
  await startOn(phone);

  await importFile(file);

  expect(dataIn(phone.database)).toEqual(data);
  expect(await storedRepayments(phone.database)).toHaveLength(1);
});

// Shared ledgers

/** When Brisbane becomes a shared ledger: 2026-11-18 14:32 in Taipei, the backup tests' own time. */
const T = Date.parse('2026-11-18T06:32:00Z');

/**
 * An export file of a phone of Taylor's, device `phone-a`, on which Brisbane, with
 * Casey and Blake, is a shared ledger since T and holds one repayment, recorded in
 * New Repayment: Taylor paid Casey 20.00 USD.
 */
async function exportOfSharedBrisbane() {
  const taylors = newPhone();
  jest.useFakeTimers();
  jest.setSystemTime(T);
  let brisbane = '';
  await writeData(
    taylors,
    {
      name: 'Taylor',
      groups: [{ name: 'Brisbane', members: ['Casey', 'Blake'] }],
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
}

test("[BACKUP-31.1] asks to replace for a shared ledger's repayment that names someone who is no member", async () => {
  const { file } = await exportOfSharedBrisbane();
  await startOn(phone);

  await chooseFile(edited(file, "UPDATE repayments SET receiver = 'stranger'"));

  expect((await nextAlert(1))[0]).toBe(REPLACE);
});

test.each([
  [
    'a payer who is also the receiver',
    'UPDATE repayments SET receiver = payer',
  ],
  ['an amount of 0', 'UPDATE repayments SET amountMinor = 0'],
])(
  "[BACKUP-31.1] writes nothing and says the file cannot be used for a shared ledger's repayment with %s",
  async (_what, sql) => {
    const { file } = await exportOfSharedBrisbane();

    await expectRefused(file, sql);
  },
);

test.each([
  ['an empty payer', "UPDATE repayments SET payer = ''"],
  ['an empty receiver', "UPDATE repayments SET receiver = ''"],
  ['a receiver that is no text', "UPDATE repayments SET receiver = x'00ff'"],
  ['a payer that is no text', "UPDATE repayments SET payer = x'00ff'"],
  [
    "a receiver of Casey's member ID with NUL and then x",
    "UPDATE repayments SET receiver = receiver || char(0) || 'x'",
  ],
  [
    "a receiver of Casey's member ID with DEL",
    'UPDATE repayments SET receiver = receiver || char(127)',
  ],
  [
    "a payer of Taylor's member ID with a space",
    "UPDATE repayments SET payer = payer || ' '",
  ],
  [
    'a receiver with a letter outside ASCII',
    "UPDATE repayments SET receiver = 'c' || char(228) || 'sey'",
  ],
  [
    "a receiver of Casey's member ID stored as bytes, each a visible ASCII character",
    'UPDATE repayments SET receiver = CAST(receiver AS BLOB)',
  ],
])(
  "[BACKUP-45.2] writes nothing and says the file cannot be used for a shared ledger's repayment with %s",
  async (_what, sql) => {
    const { file } = await exportOfSharedBrisbane();

    await expectRefused(file, sql);
  },
);

test.each([
  ['a very long ID', `'${'a'.repeat(70_000)}'`],
  ['the first and the last visible character', "'!~'"],
])(
  "[BACKUP-45.2] [BACKUP-31.1] asks to replace for a shared ledger's repayment whose receiver is %s",
  async (_what, value) => {
    const { file } = await exportOfSharedBrisbane();
    await startOn(phone);

    await chooseFile(edited(file, `UPDATE repayments SET receiver = ${value}`));

    expect((await nextAlert(1))[0]).toBe(REPLACE);
  },
);

// Repayments in the trash, and edited ones

const ROW = 'You paid Casey';
const ROW_NAME = 'You paid Casey, $20.00, Repayment, Nov 14, 2026';

let exportedDeleted: typeof exported;

/**
 * An export file of Taylor's data plus the repayment, deleted: in the trash of Brisbane.
 * The app exports it once for the whole test file; each test gets a copy.
 */
async function exportWithDeletedRepayment(): Promise<ExportFile> {
  if (exportedDeleted === undefined) {
    const { file, data } = await exportFrom(
      await taylorsPhoneWithRepayment(() => deleteRepayment('Brisbane', ROW)),
    );
    exportedDeleted = {
      name: path.basename(file),
      bytes: fs.readFileSync(file),
      data,
    };
  }
  return {
    file: fileWith(exportedDeleted.name, exportedDeleted.bytes),
    data: exportedDeleted.data,
  };
}

test("[BACKUP-32.1] gives a new phone a deleted repayment in its group's Deleted Expenses, and out of the nets", async () => {
  const { file, data } = await exportWithDeletedRepayment();
  await startOn(phone);

  await importFile(file);

  expect(dataIn(phone.database)).toEqual(data);
  await showGroup('Brisbane');
  await waitFor(() =>
    expect(balanceLines('Brisbane')).toEqual(['You owe: $33.34']),
  );
  expect(repaymentRowNames('Brisbane')).toEqual([]);
  await showDeletedExpenses('Brisbane');
  await expectDeleted([ROW]);
});

test('[BACKUP-32.1] restores an imported deleted repayment on the new phone', async () => {
  const { file } = await exportWithDeletedRepayment();
  await startOn(phone);
  await importFile(file);

  await restoreRepayment('Brisbane', ROW);

  await waitFor(() =>
    expect(repaymentRowNames('Brisbane')).toEqual([ROW_NAME]),
  );
  expect(balanceLines('Brisbane')).toEqual(['You owe: $13.34']);
});

test('[BACKUP-32.1] keeps the place of a deleted repayment among the deleted expenses', async () => {
  const { file } = await exportFrom(
    await taylorsPhoneWithRepayment(async () => {
      await deleteRepayment('Brisbane', ROW);
      await deleteFromGroup('Brisbane', 'Dinner');
    }),
  );
  await startOn(phone);

  await importFile(file);

  await showDeletedExpenses('Brisbane');
  await expectDeleted(['Dinner', ROW]);
});

test('[BACKUP-32.1] gives a new phone an edited repayment as it was after the edit', async () => {
  const { file, data } = await exportFrom(
    await taylorsPhoneWithRepayment(() =>
      editRepayment('Brisbane', ROW, { amount: '10' }),
    ),
  );
  await startOn(phone);

  await importFile(file);

  expect(dataIn(phone.database)).toEqual(data);
  await showGroup('Brisbane');
  await waitFor(() =>
    expect(linesIn(repaymentRowOn('Brisbane', ROW))).toEqual([
      ROW,
      '$10.00',
      'Repayment',
    ]),
  );
  expect(balanceLines('Brisbane')).toEqual(['You owe: $23.34']);
});

test.each([
  ['an amount of 0', 'UPDATE repayments SET amountMinor = 0'],
  // The two below break no constraint of the table: only the import's own rules refuse them.
  [
    'a payer who is no member of its group',
    "UPDATE repayments SET payer = 'stranger'",
  ],
  [
    'a currency the app does not support',
    "UPDATE repayments SET currency = 'XYZ'",
  ],
])(
  '[BACKUP-32.1] [BACKUP-31.1] writes nothing and says the file cannot be used for a deleted repayment with %s',
  async (_what, sql) => {
    const { file } = await exportWithDeletedRepayment();

    await expectRefused(file, sql);
  },
);
