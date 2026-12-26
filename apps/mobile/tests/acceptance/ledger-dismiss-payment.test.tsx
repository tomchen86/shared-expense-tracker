import { screen, waitFor } from '@testing-library/react-native';
import {
  allowWrites,
  close,
  exportFrom,
  failWrites,
  failWritesAfter,
  holdWrites,
  importFile,
  newPhone,
  removePhones,
  resetPhones,
  type Phone,
} from './backup-app';
import {
  BOTH,
  UPDATE_FAILED,
  beanBar,
  dismissByAction,
  greenGrocer,
  openFrom,
  pressUndoDismissal,
  startWith,
  storedNow,
  undoDismissal,
} from './ledger-enter-payment-app';
import {
  addExpense,
  doAction,
  expectFormClosed,
  fillForm,
  nameOf,
  press,
  resetPhone,
  setPhoneLanguage,
  watchAlerts,
} from './ledger-expense-app';
import {
  EMPTY_LIST,
  expensesRoot,
  linesIn,
  listTotal,
} from './ledger-expense-list-app';
import {
  chooseLastMonth,
  choosePeriod,
  periodName,
  pressNextPeriod,
  pressPreviousPeriod,
} from './ledger-list-period-app';
import {
  UTC_OFFSET,
  at,
  bank,
  expectListed,
  expectRows,
  expense,
  failPayments,
  open,
  pending,
  record,
  resetPaymentReads,
  row,
  rows,
  rowsIn,
  rowsUntil,
  slowDownReads,
  wallet,
  write,
  type Notification,
} from './ledger-pending-payments-app';
import { removeStore } from './ledger-store-app';
import {
  DISMISSED,
  MOVED,
  announcements,
  deleteByAction,
  expectTrash,
  fakeScreenReader,
  noticeLines,
  noticeShown,
  openTrash,
  openTrashed,
  pressRestore,
  undoButton,
  wait,
} from './ledger-trash-app';
import { actionRecords, resetNotifications } from './payment-notifications-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
} from './shell-appearance-app';
import { nativeViews, tab, tapTab } from './shell-tabs-app';

// Dismissing a pending payment on the expense list, and its Undo. The swipe that reveals Dismiss
// is a gesture that only the E2E flow makes (ADR-0008); these use the row's action, as a screen
// reader does. Runs on iOS. Each test writes recorded payments, and expenses if it needs any, to a
// phone of its own and starts the app on it (ledger-enter-payment-app). Every notification, card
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
let alerts: ReturnType<typeof watchAlerts>;

beforeEach(() => {
  jest.clearAllMocks();
  resetPhones();
  resetPhone();
  resetNotifications();
  resetPaymentReads();
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
  phone = newPhone();
  fakeScreenReader(false);
  alerts = watchAlerts();
});

afterEach(async () => {
  jest.restoreAllMocks();
  await removePhones();
});

const TODAY_AT_NOON = 'You spent $4.50 today';

/** A notification that arrives today at `time` while the app is running. */
const arrives = (time: string, notification: Notification) =>
  actionRecords(notification, {
    at: at(time),
    utcOffsetMinutes: UTC_OFFSET,
    regionCurrency: 'USD',
  });

/** Green Grocer's payment, of the same amount as Bean Bar's. */
const equal = () => greenGrocer({ amount: '$4.50' });

const dismissedSaid = (title: string) => `${title} dismissed. Undo available.`;

describe('dismissing a payment on the list', () => {
  test('[LEDGER-742.1] [LEDGER-727.2] takes only its row off, without asking, and leaves the period, the total and the expenses as they were', async () => {
    await startWith(phone, BOTH, [beanBar(), greenGrocer()], {
      expenses: [expense('Lunch', { amount: '12.00' })],
    });
    await choosePeriod('Expenses', 'All Time');
    await expectRows(BOTH);

    await dismissByAction('Bean Bar');

    await expectListed(['Nov 18, 2026', pending('Green Grocer'), 'Lunch']);
    expect(alerts.shown()).toEqual([]);
    expect(periodName(expensesRoot())).toBe('All Time');
    expect(listTotal()).toEqual(['1 item']);
    expect(await storedNow()).toEqual([['Lunch', 1200, 'USD', '2026-11-18']]);
  });

  test('[LEDGER-742.1] waits until it is saved, and dismisses once when asked twice before that', async () => {
    await startWith(phone);
    const writes = holdWrites();
    const name = nameOf(row('Bean Bar'));

    await doAction(expensesRoot(), name, 'Dismiss payment');
    await doAction(expensesRoot(), name, 'Dismiss payment');
    await expectRows(BOTH);
    expect(noticeShown()).toBe(false);

    await writes.release();
    await expectRows(['Green Grocer']);
    expect(noticeShown()).toBe(true);
    expect(announcements()).toEqual([dismissedSaid('Bean Bar')]);
    expect(alerts.shown()).toEqual([]);
  });

  test('[LEDGER-742.1] [LEDGER-32.4] leaves the message of an empty list when it was the only payment', async () => {
    await startWith(phone, ['Bean Bar'], [beanBar()]);
    expect(linesIn(expensesRoot())).not.toContain(EMPTY_LIST);

    await dismissByAction('Bean Bar');

    await waitFor(() => expect(linesIn(expensesRoot())).toContain(EMPTY_LIST));
    expect(rows()).toEqual([]);
  });
});

describe('a dismissed payment', () => {
  test.each([
    ['the earlier', 'Bean Bar', 'Green Grocer'],
    ['the later', 'Green Grocer', 'Bean Bar'],
  ])(
    '[LEDGER-741.1] [LEDGER-720.2] is taken off by no expense: when %s of two equal ones is dismissed, the expense takes off the other',
    async (_, dismissed, other) => {
      await startWith(phone, BOTH, [beanBar(), equal()]);

      await dismissByAction(dismissed);
      await expectRows([other]);
      await addExpense({ title: 'Coffee', amount: '4.50' });

      await expectListed(['Nov 18, 2026', 'Coffee']);
    },
  );

  test('[LEDGER-741.1] stays off the list when another notification of it arrives', async () => {
    await startWith(phone, [TODAY_AT_NOON], [bank(TODAY_AT_NOON)]);
    await dismissByAction(TODAY_AT_NOON);
    await expectRows([]);

    await arrives('12:14', wallet('Bean Bar'));
    // The list has read the payments again: one that is new shows.
    await arrives('14:00', greenGrocer());

    await expectRows(['Green Grocer']);
  });

  test('[LEDGER-741.1] stays off the list when an earlier notification of it is stored late', async () => {
    const app = await startWith(phone, BOTH, [
      wallet('Bean Bar', { arrivedAt: at('12:05') }),
      greenGrocer(),
    ]);
    await dismissByAction('Bean Bar');
    await expectRows(['Green Grocer']);
    await close(app);

    record(phone, bank(TODAY_AT_NOON, { arrivedAt: at('12:00') }));
    await open(phone);

    await expectRows(['Green Grocer']);
  });

  test('[LEDGER-741.1] does not show even for a moment as the app opens', async () => {
    const app = await startWith(phone);
    await dismissByAction('Bean Bar');
    await expectRows(['Green Grocer']);
    await close(app);

    slowDownReads();
    await open(phone);

    const seen = await rowsUntil(['Green Grocer']);
    expect(seen.flat()).not.toContain('Bean Bar');
    expect(seen.at(-1)).toEqual(['Green Grocer']);
  });

  test('[LEDGER-718.2] stays off the list however old it is', async () => {
    const app = await startWith(
      phone,
      ['Green Grocer'],
      [beanBar({ arrivedAt: at('12:00', '2024-11-05') }), greenGrocer()],
    );
    await choosePeriod('Expenses', 'All Time');
    await expectListed([
      'Nov 18, 2026',
      pending('Green Grocer'),
      'Nov 5, 2024',
      pending('Bean Bar'),
    ]);

    await dismissByAction('Bean Bar');
    await expectListed(['Nov 18, 2026', pending('Green Grocer')]);

    await close(app);
    await open(phone);
    await choosePeriod('Expenses', 'All Time');
    await expectListed(['Nov 18, 2026', pending('Green Grocer')]);
  });

  test('[LEDGER-728.2] [LEDGER-745.1] leaves the list although the payments can no longer be read, as an entered one does, and Undo brings it back', async () => {
    await startWith(phone);
    await openFrom('Green Grocer');
    failPayments();
    await arrives('14:00', wallet('Night Market', { amount: '$6.20' }));

    await press('Add');
    await expectFormClosed();
    await expectListed(['Nov 18, 2026', pending('Bean Bar'), 'Green Grocer']);

    await dismissByAction('Bean Bar');
    await expectListed(['Nov 18, 2026', 'Green Grocer']);

    await pressUndoDismissal('Bean Bar');
    await expectListed(['Nov 18, 2026', pending('Bean Bar'), 'Green Grocer']);
    expect(alerts.shown()).toEqual([]);
  });
});

describe('the Undo message', () => {
  test('[LEDGER-744.1] shows for the payment, and is read out', async () => {
    await startWith(phone);

    await dismissByAction('Bean Bar');

    expect(noticeLines()).toEqual([DISMISSED, 'Undo']);
    expect(undoDismissal('Bean Bar')).toBeOnTheScreen();
    expect(announcements()).toEqual([dismissedSaid('Bean Bar')]);
  });

  test('[LEDGER-744.1] has words of its own for a payment without a title', async () => {
    await startWith(phone, ['Payment'], [{ title: '$4.50' }]);

    await dismissByAction('Payment');

    expect(undoDismissal('payment')).toBeOnTheScreen();
    expect(announcements()).toEqual(['Payment dismissed. Undo available.']);
  });

  test('[LEDGER-744.1] is in the language of the app, with a title and without one', async () => {
    setPhoneLanguage('zh-Hant-TW');
    await write(phone);
    record(phone, beanBar(), { title: '$20.00', arrivedAt: at('13:00') });
    await open(phone);
    const [list] = nativeViews(/^RNSScreen$/, tab('支出'));
    await waitFor(() => expect(rowsIn(list, '待確認')).toHaveLength(2));
    const dismiss = async (title: string) => {
      const shown = rowsIn(list, '待確認').find(
        (view) => linesIn(view)[0] === title,
      )!;
      await doAction(list, nameOf(shown), '付款不記帳');
    };
    const undo = (name: string) => screen.queryByRole('button', { name });

    await dismiss('Bean Bar');
    expect(screen.getByText('這筆付款不記帳')).toBeOnTheScreen();
    expect(undo('復原「Bean Bar」的付款')).toBeOnTheScreen();

    await dismiss('付款');
    expect(screen.getByText('這筆付款不記帳')).toBeOnTheScreen();
    expect(undo('復原這筆付款')).toBeOnTheScreen();
    expect(announcements()).toEqual([
      '「Bean Bar」的付款不記帳。可復原。',
      '這筆付款不記帳。可復原。',
    ]);
  });

  test('[LEDGER-744.1] [LEDGER-74.2] is there for 5 seconds, and the payment then stays dismissed', async () => {
    await startWith(phone);
    await dismissByAction('Bean Bar');

    await wait(4900);
    expect(noticeShown()).toBe(true);
    await wait(100);
    expect(noticeShown()).toBe(false);
    await expectRows(['Green Grocer']);
  });

  test('[LEDGER-744.1] is one with that of an expense: the later one takes it over', async () => {
    await startWith(phone, BOTH, [beanBar(), greenGrocer()], {
      expenses: [
        expense('Lunch', { amount: '12.00' }),
        expense('Taxi', { amount: '33.00' }),
      ],
    });
    await deleteByAction('Lunch');
    expect(noticeLines()).toEqual([MOVED, 'Undo']);

    await dismissByAction('Bean Bar');
    expect(noticeLines()).toEqual([DISMISSED, 'Undo']);
    expect(undoDismissal('Bean Bar')).toBeOnTheScreen();
    expect(undoButton('Lunch')).toBeNull();

    await deleteByAction('Taxi');
    expect(noticeLines()).toEqual([MOVED, 'Undo']);
    expect(undoButton('Taxi')).toBeOnTheScreen();
    expect(undoDismissal('Bean Bar')).toBeNull();
    await expectListed(['Nov 18, 2026', pending('Green Grocer')]);
    await openTrash();
    await expectTrash(['Taxi', 'Lunch']);
  });

  test.each([
    ['of a phone without this payment', false],
    ['made before the payment was dismissed', true],
  ])(
    '[LEDGER-413.2] is hidden at once when a file %s is imported',
    async (_, isThere) => {
      const other = newPhone();
      const app = await startWith(phone);
      await close(app);
      if (!isThere) await close(await open(other));
      const { file } = await exportFrom(isThere ? phone : other);
      await open(phone);
      await expectRows(BOTH);
      await dismissByAction('Bean Bar');
      expect(noticeShown()).toBe(true);
      const shownAt = Date.now();

      await tapTab('Settings');
      await importFile(file);

      expect(noticeShown()).toBe(false);
      expect(Date.now() - shownAt).toBeLessThan(5000);
      await expectRows(isThere ? BOTH : []);
    },
  );
});

describe('Undo', () => {
  test('[LEDGER-745.1] shows the payment again, for good', async () => {
    const app = await startWith(phone);
    await dismissByAction('Green Grocer');
    await expectRows(['Bean Bar']);

    await pressUndoDismissal('Green Grocer');

    await expectRows(BOTH);
    expect(noticeShown()).toBe(false);
    expect(alerts.shown()).toEqual([]);
    await close(app);
    await open(phone);
    await expectRows(BOTH);
  });

  test('[LEDGER-745.1] takes back only the last of two', async () => {
    await startWith(phone);
    await dismissByAction('Bean Bar');
    await dismissByAction('Green Grocer');
    await expectRows([]);

    await pressUndoDismissal('Green Grocer');

    await expectRows(['Green Grocer']);
  });

  test('[LEDGER-745.1] shows the payment with a notification that has joined it meanwhile', async () => {
    await startWith(phone, [TODAY_AT_NOON], [bank(TODAY_AT_NOON)]);
    await dismissByAction(TODAY_AT_NOON);
    await arrives('12:01', wallet('Bean Bar'));
    await expectRows([]);

    await pressUndoDismissal(TODAY_AT_NOON);

    await expectRows(['Bean Bar']);
  });

  test('[LEDGER-745.1] [LEDGER-739.1] leaves a payment off the list that an expense has entered', async () => {
    await startWith(phone, BOTH, [beanBar(), equal()]);
    await openFrom('Green Grocer');
    // By its amount alone, it would take off the earlier one, Bean Bar's.
    await fillForm({ title: 'Snack' });
    await removeStore();
    await press('Add');
    await expectFormClosed();
    await expectRows(['Bean Bar']);
    await deleteByAction('Snack');
    await expectRows(BOTH);
    await dismissByAction('Green Grocer');
    await expectRows(['Bean Bar']);

    await openTrash();
    await openTrashed('Snack');
    await pressRestore();
    await tapTab('Expenses');
    await expectListed(['Nov 18, 2026', pending('Bean Bar'), 'Snack']);
    await pressUndoDismissal('Green Grocer');

    await expectListed(['Nov 18, 2026', pending('Bean Bar'), 'Snack']);
    expect(noticeShown()).toBe(false);
  });

  test('[LEDGER-745.1] leaves the period as it is, and the payment shows in its own', async () => {
    await startWith(
      phone,
      ['Green Grocer'],
      [
        wallet('Night Market', {
          amount: '$6.20',
          arrivedAt: at('12:00', '2026-10-05'),
        }),
        greenGrocer(),
      ],
    );
    await chooseLastMonth('Expenses');
    await expectRows(['Night Market']);
    await dismissByAction('Night Market');
    await expectRows([]);
    await pressNextPeriod(expensesRoot());
    await expectRows(['Green Grocer']);

    await pressUndoDismissal('Night Market');

    expect(periodName(expensesRoot())).toBe('November 2026');
    await expectRows(['Green Grocer']);
    await pressPreviousPeriod(expensesRoot());
    await expectRows(['Night Market']);
  });
});

describe('a dismissal that cannot be saved', () => {
  test('[LEDGER-746.1] shows an alert and leaves the row, until it can be', async () => {
    await startWith(phone);
    failWrites();

    await dismissByAction('Bean Bar');
    expect(alerts.shown()).toEqual([UPDATE_FAILED]);
    await expectRows(BOTH);
    expect(noticeShown()).toBe(false);

    allowWrites();
    await dismissByAction('Bean Bar');
    await expectRows(['Green Grocer']);
    expect(noticeShown()).toBe(true);
    expect(alerts.shown()).toHaveLength(1);
  });

  test('[LEDGER-746.1] leaves nothing of it when a write fails partway, for a payment of two notifications', async () => {
    let app = await startWith(
      phone,
      ['Bean Bar'],
      [bank(TODAY_AT_NOON), wallet('Bean Bar', { arrivedAt: at('12:05') })],
    );

    // The first write fails, then the second, and so on, until the dismissal goes through.
    let failed = 0;
    for (; ; failed += 1) {
      failWritesAfter(failed);
      await dismissByAction('Bean Bar');
      allowWrites();
      if (rows().length === 0) break;
      expect(alerts.shown()).toHaveLength(failed + 1);
      expect(alerts.shown().at(-1)).toEqual(UPDATE_FAILED);
      await close(app);
      app = await open(phone);
      await expectRows(['Bean Bar']);
      expect(failed).toBeLessThan(50);
    }
    expect(failed).toBeGreaterThan(0);
    await close(app);
    await open(phone);
    await expectListed([]);
  });

  test('[LEDGER-746.1] shows an alert for its Undo too, and keeps the message', async () => {
    await startWith(phone);
    await dismissByAction('Bean Bar');
    failWrites();

    await pressUndoDismissal('Bean Bar');
    expect(alerts.shown()).toEqual([UPDATE_FAILED]);
    expect(undoDismissal('Bean Bar')).toBeOnTheScreen();
    await expectRows(['Green Grocer']);

    allowWrites();
    await pressUndoDismissal('Bean Bar');
    await expectRows(BOTH);
    expect(noticeShown()).toBe(false);
  });
});
