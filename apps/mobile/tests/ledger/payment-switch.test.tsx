import { act } from '@testing-library/react-native';
import { router } from 'expo-router';
import {
  newPhone,
  pressAlertButton,
  removePhones,
  resetPhones,
  type Phone,
} from '../acceptance/backup-app';
import { expectOpen } from '../acceptance/group-details-app';
import {
  BOTH,
  dismissByAction,
  notificationLines,
  openFrom,
  pressUndoDismissal,
  startWith,
} from '../acceptance/ledger-enter-payment-app';
import {
  expectForm,
  expectFormClosed,
  press,
  resetPhone,
  watchAlerts,
} from '../acceptance/ledger-expense-app';
import {
  expectRows,
  resetPaymentReads,
} from '../acceptance/ledger-pending-payments-app';
import { fakeScreenReader } from '../acceptance/ledger-trash-app';
import { resetNotifications } from '../acceptance/payment-notifications-app';
import { TITLE, turnRecording } from '../acceptance/recording-setting-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
} from '../acceptance/shell-appearance-app';
import { push } from '../acceptance/shell-tabs-app';

// What was on the screen of a payment when the switch for recording payments was turned off goes on
// working, though the payments then read as none: the form that it opened, and the message of its
// dismissal.

jest.mock('../../src/ledger/recording-shortcuts', () =>
  jest.requireActual('../acceptance/recording-shortcuts-stand-in'),
);

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () =>
    jest
      .requireActual<typeof import('../acceptance/payment-notifications-app')>(
        '../acceptance/payment-notifications-app',
      )
      .openDatabaseWith(
        jest.requireActual<
          typeof import('../acceptance/ledger-pending-payments-app')
        >('../acceptance/ledger-pending-payments-app')
          .openPhoneDatabaseWithPayments,
      ),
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

beforeEach(async () => {
  jest.clearAllMocks();
  resetPhones();
  resetPhone();
  resetNotifications();
  resetPaymentReads();
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
  watchAlerts();
  // The message with Undo stays while a screen reader is on.
  fakeScreenReader(true);
  phone = newPhone();
  await startWith(phone);
});

afterEach(async () => {
  jest.restoreAllMocks();
  await removePhones();
});

/** Turns the switch on its screen, which comes over whatever is open, and goes back. */
async function turn(on: boolean) {
  await push('/settings/recording');
  await expectOpen(TITLE);
  await turnRecording(on);
  await act(async () => router.back());
}

test('Dismiss on a form that was open dismisses the payment while the switch is off', async () => {
  await openFrom('Bean Bar');
  await turn(false);
  await expectForm('New Expense');

  await press('Dismiss Payment');
  await pressAlertButton('Dismiss');
  await expectFormClosed();
  await expectRows([]);

  await turn(true);
  await expectRows(['Green Grocer']);
});

test('Undo takes a dismissal back while the switch is off', async () => {
  await dismissByAction('Bean Bar');
  await turn(false);
  await pressUndoDismissal('Bean Bar');
  await expectRows([]);

  await turn(true);
  await expectRows(BOTH);
});

test('a form that was open keeps what the notification said when the switch is turned off', async () => {
  await openFrom('Bean Bar');
  const said = ['Everyday Card', 'Bean Bar, Newtown', '$4.50'];
  expect(notificationLines()).toEqual(said);

  await turn(false);
  await expectForm('New Expense');
  await expectRows([]);
  expect(notificationLines()).toEqual(said);
});
