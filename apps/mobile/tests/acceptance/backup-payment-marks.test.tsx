import { Alert } from 'react-native';
import { fireEvent } from '@testing-library/react-native';
import { listGroups } from '../../src/groups';
import { makeReadOnlyCopy, shareGroup } from '../../src/sync';
import {
  CANNOT_USE_FILE,
  alertsShown,
  chooseFile,
  close,
  dataIn,
  edited,
  exportData,
  fromBeforePaymentMarks,
  importFile,
  newPhone,
  nextAlert,
  pressAlertButton,
  removePhones,
  resetPhones,
  type Phone,
} from './backup-app';
import { contentButton } from './group-archive-app';
import { openGroup } from './group-details-app';
import {
  beanBar,
  dismissByAction,
  greenGrocer,
  openFrom,
  startWith,
} from './ledger-enter-payment-app';
import {
  expectFormClosed,
  fillForm,
  press,
  resetPhone,
} from './ledger-expense-app';
import { chooseGroup } from './ledger-group-expense-app';
import {
  at,
  expectListed,
  expectRows,
  expense,
  open,
  pending,
  record,
  resetPaymentReads,
  wallet,
  write,
} from './ledger-pending-payments-app';
import {
  chooseExpenseAction,
  deleteByAction,
  openTrash,
  openTrashed,
} from './ledger-trash-app';
import { resetNotifications } from './payment-notifications-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from './shell-appearance-app';
import { tapTab } from './shell-tabs-app';

// What an export file has of the payments that were entered or dismissed, and what an import does
// with it. A move does the same: see sharing-transfer-payment-marks.test.tsx. Runs on iOS. The
// phones are those of ledger-pending-payments-app, on which the payments are entered and dismissed
// on the screens; only a file that no app would write is made with SQL. Every notification, card
// and shop here is made up.

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () =>
    jest
      .requireActual<typeof import('./ledger-pending-payments-app')>(
        './ledger-pending-payments-app',
      )
      .openPhoneDatabaseWithPayments(),
}));

jest.mock(
  '../../src/storage/expo-files',
  () =>
    jest.requireActual<typeof import('./backup-app')>('./backup-app')
      .phoneFiles,
);

jest.mock(
  '../../src/ledger/recorded-notifications',
  () =>
    jest.requireActual<typeof import('./payment-notifications-app')>(
      './payment-notifications-app',
    ).notificationFiles,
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
  resetNotifications();
  resetPaymentReads();
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
  phone = newPhone();
});

afterEach(async () => {
  jest.restoreAllMocks();
  await removePhones();
});

const TODAY = 'Nov 18, 2026';
const nightMarket = () =>
  wallet('Night Market', { amount: '$6.20', arrivedAt: at('14:00') });

/** Taps the row of `payment`, and adds the expense as `title`, to `group` if one is given. */
async function enterAs(title: string, payment: string, group?: string) {
  await openFrom(payment);
  await fillForm({ title });
  if (group !== undefined) await chooseGroup(group);
  await press('Add');
  await expectFormClosed();
}

/** Exports the data of the app that is running, and gives the file. */
async function exported() {
  await tapTab('Settings');
  const { copy } = await exportData();
  await tapTab('Expenses');
  return copy;
}

/**
 * Taylor's payments on `phone`, whose app is running: Bean Bar's dismissed, Green Grocer's entered
 * by Fruit, and Night Market's pending.
 */
async function taylorsPayments() {
  const app = await startWith(
    phone,
    ['Night Market', 'Green Grocer', 'Bean Bar'],
    [beanBar(), greenGrocer(), nightMarket()],
  );
  await dismissByAction('Bean Bar');
  await enterAs('Fruit', 'Green Grocer');
  await expectListed([TODAY, pending('Night Market'), 'Fruit']);
  return app;
}

/** The file that Taylor's phone exports, whose app is then closed. */
async function taylorsFile() {
  const app = await taylorsPayments();
  const file = await exported();
  await close(app);
  return file;
}

/** Imports `file` on the phone whose app is running. */
async function imports(file: string) {
  await tapTab('Settings');
  await importFile(file);
}

describe('BACKUP-128.1', () => {
  test('[BACKUP-128.1] [BACKUP-13.5] gives another phone the payments that are pending, and those that were entered and dismissed as such', async () => {
    const file = await taylorsFile();
    const sams = newPhone();
    await startWith(
      sams,
      ['Toy Shop'],
      [wallet('Toy Shop', { amount: '$9.00' })],
    );

    await imports(file);
    await expectListed([TODAY, pending('Night Market'), 'Fruit']);

    // Which expense entered the payment has come along too.
    await deleteByAction('Fruit');
    await expectListed([
      TODAY,
      pending('Night Market'),
      pending('Green Grocer'),
    ]);
  });

  test('[BACKUP-128.1] brings back on the same phone what was so at the export', async () => {
    await taylorsPayments();
    const file = await exported();
    await dismissByAction('Night Market');
    await expectListed([TODAY, 'Fruit']);

    await imports(file);

    await expectListed([TODAY, pending('Night Market'), 'Fruit']);
  });
});

describe('BACKUP-129.1', () => {
  test('[BACKUP-129.1] [BACKUP-18.1] imports a file from before payments could be entered or dismissed, with none of them so', async () => {
    await write(phone, {
      expenses: [expense('Fruit', { amount: '20.00' })],
    });
    record(phone, beanBar(), greenGrocer());
    const app = await open(phone);
    await expectRows(['Bean Bar']);
    const file = await fromBeforePaymentMarks(await exported());
    await close(app);
    // The phone that imports it has used what the file knows nothing of.
    const sams = newPhone();
    await startWith(sams, ['Toy Shop'], [wallet('Toy Shop')]);
    await dismissByAction('Toy Shop');

    await imports(file);
    await expectListed([TODAY, pending('Bean Bar'), 'Fruit']);

    await dismissByAction('Bean Bar');
    await expectListed([TODAY, 'Fruit']);
  });
});

describe('BACKUP-130.1', () => {
  const GROUP = '6f1d2c3b-4a59-4e68-8c7d-9e0f1a2b3c4d';

  test.each([
    [
      'the ID of the expense is no UUID',
      "UPDATE entered_payments SET expenseId = 'fruit'",
    ],
    [
      'the ID of the expense is in capitals',
      'UPDATE entered_payments SET expenseId = upper(expenseId)',
    ],
    [
      'the ID of the expense is empty',
      "UPDATE entered_payments SET expenseId = ''",
    ],
    [
      'the ID of the expense is a blob',
      'UPDATE entered_payments SET expenseId = CAST(expenseId AS BLOB)',
    ],
    [
      'the ID of the group is no UUID',
      "UPDATE entered_payments SET leftWithGroup = 'brisbane'",
    ],
    [
      'the ID of the group is in capitals',
      `UPDATE entered_payments SET leftWithGroup = '${GROUP.toUpperCase()}'`,
    ],
    [
      'the dismissed payment is not in the file',
      "DELETE FROM recorded_payments WHERE subtitle LIKE 'Bean Bar%'",
    ],
    [
      'the entered payment is not in the file',
      "DELETE FROM recorded_payments WHERE subtitle = 'Green Grocer'",
    ],
  ])('[BACKUP-130.1] refuses a file in which %s', async (_, sql) => {
    const file = edited(await taylorsFile(), sql);
    const sams = newPhone();
    await startWith(sams, ['Toy Shop'], [wallet('Toy Shop')]);
    await dismissByAction('Toy Shop');
    const before = dataIn(sams.database);

    await tapTab('Settings');
    await chooseFile(file);

    expect(await nextAlert(1)).toEqual(CANNOT_USE_FILE);
    expect(dataIn(sams.database)).toEqual(before);
    await tapTab('Expenses');
    await expectRows([]);
  });

  test('[BACKUP-130.1] takes the same file with an ID of a group that keeps the rules', async () => {
    const file = edited(
      await taylorsFile(),
      `UPDATE entered_payments SET leftWithGroup = '${GROUP}'`,
    );
    await startWith(newPhone(), ['Toy Shop'], [wallet('Toy Shop')]);

    await imports(file);

    await expectListed([TODAY, pending('Night Market'), 'Fruit']);
  });
});

describe('BACKUP-131.1', () => {
  test('[BACKUP-131.1] [LEDGER-740.1] imports a file without the expenses that entered its payments, and shows the payments that the phone it is from shows', async () => {
    let app = await startWith(
      phone,
      ['Green Grocer', 'Bean Bar'],
      [beanBar(), greenGrocer()],
      { name: 'Taylor', groups: [{ name: 'Brisbane', members: ['Casey'] }] },
    );
    await enterAs('Fruit', 'Green Grocer');
    await enterAs('Coffee', 'Bean Bar', 'Brisbane');
    await expectListed([TODAY, 'Coffee', 'Fruit']);
    await deleteByAction('Fruit');
    await openTrash();
    await openTrashed('Fruit');
    await chooseExpenseAction('Settings', 'Delete Permanently');
    await pressAlertButton('Delete');
    await close(app);
    // Brisbane was a shared ledger, which the phone has left.
    await write(phone, {}, undefined, async (database) => {
      const [{ id: groupId }] = await listGroups(database);
      await shareGroup(database, { groupId, device: 'phone-a' });
      await makeReadOnlyCopy(database, groupId, 'left');
    });
    app = await open(phone);
    await expectListed([TODAY, pending('Green Grocer'), 'Coffee']);
    await tapTab('Groups');
    await openGroup('Brisbane');
    await fireEvent.press(contentButton('Brisbane', 'Delete Copy'));
    await settle();
    await pressAlertButton('Delete');
    await tapTab('Expenses');
    await expectListed([TODAY, pending('Green Grocer')]);
    const file = await exported();
    await close(app);

    await startWith(newPhone(), ['Toy Shop'], [wallet('Toy Shop')]);
    await imports(file);

    await expectListed([TODAY, pending('Green Grocer')]);
    expect(alertsShown().map(([title]) => title)).toContain(
      'Delete This Copy?',
    );
  });
});
