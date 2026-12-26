import { act, fireEvent, screen } from '@testing-library/react-native';
import { notifyExpensesChanged } from '../../src/ledger/expenses';
import type { Database } from '../../src/storage';
import {
  close,
  holdWrites,
  inTheApp,
  newPhone,
  removePhones,
  resetPhones,
  type Phone,
} from '../acceptance/backup-app';
import {
  BEAN_BAR,
  BOTH,
  EMPTY,
  beanBar,
  dismissByAction,
  enter,
  formHolds,
  greenGrocer,
  leaveFormAndComeBack,
  notificationLines,
  openByUrl,
  openFrom,
  startWith,
  storedNow,
  undoDismissal,
} from '../acceptance/ledger-enter-payment-app';
import {
  DISCARD_CHANGES,
  addExpenseButton,
  expectForm,
  expectFormClosed,
  fillForm,
  formButton,
  formCount,
  press,
  resetPhone,
  swipeFormDown,
  titleField,
  watchAlerts,
} from '../acceptance/ledger-expense-app';
import { card } from '../acceptance/ledger-expense-list-app';
import {
  at,
  bank,
  expectListed,
  expectRows,
  expense,
  failPayments,
  holdPayments,
  open,
  pending,
  record,
  resetPaymentReads,
  row,
  wallet,
  write,
} from '../acceptance/ledger-pending-payments-app';
import { wait } from '../acceptance/ledger-trash-app';
import { resetNotifications } from '../acceptance/payment-notifications-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from '../acceptance/shell-appearance-app';
import { push } from '../acceptance/shell-tabs-app';

// Taps on a pending payment and on what is beside it that come before React has drawn what the
// first of them does, or after the payment has gone; and what a mark is on.

/** Whether it can be read which payments were dismissed or entered. */
let mockMarksFail = false;
/** The database that the app holds, which its listeners go by. */
let mockDatabase: Database;

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: async () => {
    const database = await jest
      .requireActual<
        typeof import('../acceptance/ledger-pending-payments-app')
      >('../acceptance/ledger-pending-payments-app')
      .openPhoneDatabaseWithPayments();
    const all: typeof database.all = (sql, parameters) =>
      mockMarksFail && sql.includes('dismissed_payments')
        ? Promise.reject(new Error('database disk image is malformed'))
        : database.all(sql, parameters);
    mockDatabase = { ...database, all };
    return mockDatabase;
  },
}));

jest.mock(
  '../../src/storage/expo-files',
  () =>
    jest.requireActual<typeof import('../acceptance/backup-app')>(
      '../acceptance/backup-app',
    ).phoneFiles,
);

jest.mock(
  '../../src/ledger/recorded-notifications',
  () =>
    jest.requireActual<
      typeof import('../acceptance/payment-notifications-app')
    >('../acceptance/payment-notifications-app').notificationFiles,
);

jest.mock('expo-localization', () => {
  const phone = () =>
    jest.requireActual<typeof import('../acceptance/ledger-expense-app')>(
      '../acceptance/ledger-expense-app',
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
  mockMarksFail = false;
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
  phone = newPhone();
  alerts = watchAlerts();
});

afterEach(async () => {
  jest.restoreAllMocks();
  await removePhones();
});

/** Presses these one after the other, before React draws what the first one does. */
const together = (...presses: (() => unknown)[]) =>
  act(async () => {
    for (const each of presses) await each();
  });

const tapPlus = () => fireEvent.press(addExpenseButton());

test.each([
  ['a row and then +', ['row', '+'], BEAN_BAR],
  ['+ and then a row', ['+', 'row'], EMPTY],
])('%s open one form, that of the first', async (_, order, holds) => {
  await startWith(phone);
  const taps: Record<string, () => unknown> = {
    row: () => fireEvent.press(row('Bean Bar')),
    '+': tapPlus,
  };

  await together(...order.map((name) => taps[name]));
  await expectForm('New Expense');

  expect(formCount()).toBe(1);
  expect(formHolds()).toEqual(holds);
  await swipeFormDown();
  await expectFormClosed();
  await expectRows(BOTH);
});

test('a row opens no form over the expense that was opened right after it', async () => {
  const app = await startWith(phone, ['Bean Bar'], [beanBar()], {
    expenses: [expense('Lunch', { amount: '20.00' })],
  });

  await together(
    () => fireEvent.press(row('Bean Bar')),
    () => fireEvent.press(card('Lunch')),
  );
  await settle();

  expect(app.getPathname()).toMatch(/^\/expenses\/(?!new)/);
  expect(formCount()).toBe(0);
});

/** Dismisses Bean Bar's payment without a word to the list, which still shows its row then. */
const dismissUnseen = () =>
  inTheApp((database) =>
    database.run(
      `INSERT INTO dismissed_payments (recordedPaymentId)
        SELECT id FROM recorded_payments WHERE subtitle = 'Bean Bar, Newtown'`,
    ),
  );

test('a row whose payment has just gone opens nothing, and the next tap counts', async () => {
  await startWith(phone);
  const shown = row('Bean Bar');
  await dismissUnseen();

  await fireEvent.press(shown);
  await settle();
  expect(formCount()).toBe(0);
  expect(alerts.shown()).toEqual([]);

  await openFrom('Green Grocer');
  expect(formHolds()).toMatchObject({ title: 'Green Grocer' });
});

test('a row whose payment has just gone leaves without a message when it is dismissed', async () => {
  await startWith(phone);
  await dismissUnseen();

  await dismissByAction('Bean Bar');
  await settle();

  expect(alerts.shown()).toEqual([]);
  expect(undoDismissal('Bean Bar')).toBeNull();
  await expectRows(['Green Grocer']);
});

test('a row opens New Expense also when it cannot be read what became of its payment', async () => {
  await startWith(phone);
  mockMarksFail = true;

  await openFrom('Bean Bar');

  expect(formHolds()).toEqual(EMPTY);
  expect(alerts.shown()).toEqual([]);
});

test('the message of a dismissal goes once something else has taken it back', async () => {
  await startWith(phone);
  await dismissByAction('Bean Bar');
  await settle();
  expect(undoDismissal('Bean Bar')).not.toBeNull();

  await inTheApp((database) => database.run('DELETE FROM dismissed_payments'));
  await act(async () => notifyExpensesChanged(mockDatabase));
  await settle();

  expect(undoDismissal('Bean Bar')).toBeNull();
  await expectRows(BOTH);
});

test('Add closes nothing more when the form goes in the same moment', async () => {
  await write(phone, {
    expenses: [expense('Lunch', { amount: '20.00' })],
  });
  const [id] = record(phone, beanBar());
  const app = await open(phone);
  await expectRows(['Bean Bar']);
  await fireEvent.press(card('Lunch'));
  await settle();
  const details = app.getPathname();
  expect(details).toMatch(/^\/expenses\/(?!new)/);
  await openByUrl(id);

  const writes = holdWrites();
  await together(formButton('Add').press, swipeFormDown);
  await expectFormClosed();
  await writes.release();
  await settle();
  await expectFormClosed();

  expect(app.getPathname()).toBe(details);
  expect(await storedNow()).toHaveLength(2);
});

test('Add right behind Cancel adds nothing', async () => {
  await startWith(phone);
  await openFrom('Bean Bar');

  await together(formButton('Cancel').press, formButton('Add').press);
  await settle();

  await expectFormClosed();
  expect(await storedNow()).toEqual([]);
  await expectRows(BOTH);
});

test('Cancel in the moment of a change still asks, and Add works once the form is kept', async () => {
  await startWith(phone);
  await openFrom('Bean Bar');

  await together(
    () => fireEvent.changeText(titleField(), 'Latte'),
    formButton('Cancel').press,
  );
  await settle();

  expect(alerts.shown()).toEqual([DISCARD_CHANGES]);
  await alerts.choose('Keep Editing');
  await press('Add');
  await expectFormClosed();
  await expectListed(['Nov 18, 2026', pending('Green Grocer'), 'Latte']);
});

test('New Expense waits 2 seconds for its payment, and no longer', async () => {
  await write(phone);
  const [id] = record(phone, beanBar());
  await open(phone);
  await expectRows(['Bean Bar']);
  holdPayments();
  const title = () => screen.queryByLabelText('Expense title');

  await push(`/expenses/new?payment=${id}`);
  await settle();
  await wait(1999);
  expect(title()).toBeNull();
  await wait(1);
  await settle();
  expect(title()).not.toBeNull();
  expect(formHolds()).toEqual(EMPTY);
});

/** What New Expense says of Bean Bar's notification while it is the form of that payment. */
const BEAN_BAR_SAID = ['Everyday Card', 'Bean Bar, Newtown', '$4.50'];

/** Opens New Expense by its payment's link, and lets the payments be read after `delay`. */
async function openWithPaymentsAfter(delay: number) {
  await write(phone);
  const [id] = record(phone, beanBar(), greenGrocer());
  await open(phone);
  await expectRows(BOTH);
  const answer = holdPayments();
  await push(`/expenses/new?payment=${id}`);
  await settle();
  await wait(delay);
  await answer();
  await expectForm('New Expense');
}

test('payments read after 1.5 seconds make the form that of its payment', async () => {
  await openWithPaymentsAfter(1500);

  expect(formHolds()).toEqual(BEAN_BAR);
  expect(notificationLines()).toEqual(BEAN_BAR_SAID);
});

test('payments read after 3 seconds stay on the list whatever the form then adds', async () => {
  await openWithPaymentsAfter(3000);

  await fillForm({ title: 'Lunch', amount: '12.00' });
  await press('Add');
  await expectFormClosed();
  await expectRows(BOTH);
});

test('the form stays that of its payment when the payments cannot be read any more', async () => {
  await startWith(phone);
  await openFrom('Bean Bar');

  failPayments();
  await leaveFormAndComeBack();

  expect(formHolds()).toEqual(BEAN_BAR);
  expect(notificationLines()).toEqual(BEAN_BAR_SAID);
});

// The bank's notification and Wallet's are one payment. Once another of Wallet's, which arrived
// between them, is stored late, that one and the bank's are, and Bean Bar's is one of its own.
test.each([
  ['added', () => enter('Bean Bar')],
  ['dismissed', () => dismissByAction('Bean Bar')],
])(
  'a payment that was %s stays off the list with all its notifications',
  async (_, takeOff) => {
    const app = await startWith(phone, BOTH, [
      bank('You spent $4.50 today', { arrivedAt: at('12:00') }),
      wallet('Bean Bar', { arrivedAt: at('12:05') }),
      greenGrocer(),
    ]);
    await takeOff();
    await expectRows(['Green Grocer']);
    await close(app);

    record(phone, wallet('Toy Shop', { arrivedAt: at('12:02') }));
    await open(phone);

    await expectRows(['Green Grocer']);
  },
);
