import {
  newPhone,
  removePhones,
  resetPhones,
  type Phone,
} from '../acceptance/backup-app';
import { resetPhone } from '../acceptance/ledger-expense-app';
import { expensesRoot } from '../acceptance/ledger-expense-list-app';
import { chooseSort } from '../acceptance/ledger-list-find-app';
import {
  expectListed,
  expense,
  open,
  pending,
  record,
  resetPaymentReads,
  wallet,
  write,
} from '../acceptance/ledger-pending-payments-app';
import { resetNotifications } from '../acceptance/payment-notifications-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
} from '../acceptance/shell-appearance-app';

// A pending payment beside the card of a group's expense, which shows your share and not the
// whole amount: the acceptance tests of the order have personal expenses only. The phone is that
// of ledger-pending-payments.test.tsx.

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () =>
    jest
      .requireActual<
        typeof import('../acceptance/ledger-pending-payments-app')
      >('../acceptance/ledger-pending-payments-app')
      .openPhoneDatabaseWithPayments(),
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

beforeEach(() => {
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

test('a payment stands by the amount that the cards show, which is your share', async () => {
  await write(phone, {
    groups: [{ name: 'Trip', members: ['Sam'] }],
    expenses: [expense('Dinner', { amount: '60.00', group: 'Trip' })],
  });
  record(phone, wallet('Green Grocer', { amount: '$40.00' }));
  await open(phone);
  await expectListed(['Nov 18, 2026', pending('Green Grocer'), 'Dinner']);

  await chooseSort(expensesRoot(), 'Lowest Amount');
  await expectListed(['Nov 18, 2026', 'Dinner', pending('Green Grocer')]);
  await chooseSort(expensesRoot(), 'Highest Amount');
  await expectListed(['Nov 18, 2026', pending('Green Grocer'), 'Dinner']);
});
