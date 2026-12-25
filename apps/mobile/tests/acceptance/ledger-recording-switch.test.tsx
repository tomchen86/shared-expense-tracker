import { Alert } from 'react-native';
import { act, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import {
  listRecordedPayments,
  subscribeToRecordedPayments,
} from '../../src/ledger';
import {
  close,
  newPhone,
  removePhones,
  resetPhones,
  startOn,
  writeTaylorsData,
  type Phone,
} from './backup-app';
import {
  BEAN_BAR,
  dismissByAction,
  formHolds,
  openFrom,
  startWith,
} from './ledger-enter-payment-app';
import {
  expectForm,
  expectFormClosed,
  fillForm,
  formBarSides,
  press,
  resetPhone,
} from './ledger-expense-app';
import { expectOpen } from './group-details-app';
import {
  EMPTY_LIST,
  expensesRoot,
  linesIn,
  listTotal,
} from './ledger-expense-list-app';
import {
  at,
  expectListed,
  expectRows,
  expense,
  failPayments,
  listed,
  open,
  pending,
  record,
  resetPaymentReads,
  wallet,
  write,
} from './ledger-pending-payments-app';
import {
  appConnection,
  bodiesIn,
  hold,
  paymentsCanBeStored,
  recordingSwitchIs,
  resetNotifications,
  stillWaiting,
  writeRecord,
} from './payment-notifications-app';
import { TITLE, openRecording, turnRecording } from './recording-setting-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from './shell-appearance-app';
import { push, tapTab } from './shell-tabs-app';

// Runs on iOS. What the switch for recording payments does to the payments that the app has
// recorded: each test starts the whole app on a phone of its own (backup-app), whose switch and
// waiting files are payment-notifications-app's, in a build that names both shortcuts. A build
// that names none: ledger-recording-not-built-in.test.tsx. Every notification here is made up.

jest.mock('../../src/ledger/recording-shortcuts', () =>
  jest.requireActual('./recording-shortcuts-stand-in'),
);

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () =>
    jest
      .requireActual<typeof import('./payment-notifications-app')>(
        './payment-notifications-app',
      )
      .openDatabaseWith(
        jest.requireActual<typeof import('./ledger-pending-payments-app')>(
          './ledger-pending-payments-app',
        ).openPhoneDatabaseWithPayments,
      ),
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

const ARRIVED = Date.parse('2026-11-18T06:30:00Z');

let phone: Phone;

beforeEach(async () => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  resetPhones();
  resetPhone();
  resetNotifications();
  resetPaymentReads();
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
  phone = newPhone();
  await writeTaylorsData(phone);
});

afterEach(async () => {
  jest.restoreAllMocks();
  await removePhones();
});

/** What a part of the app that reads the recorded payments finds, by their bodies. */
const found = async () =>
  (await listRecordedPayments(appConnection())).map(({ body }) => body);

/** Starts the app on a phone that has recorded $4.50 and then $12.00, and waits until both are stored. */
async function startWithTwoPayments() {
  writeRecord({ body: '$4.50' }, { at: ARRIVED });
  writeRecord({ body: '$12.00' }, { at: ARRIVED + 60_000 });
  const app = await startOn(phone);
  await waitFor(() =>
    expect(bodiesIn(phone.database)).toEqual(['$4.50', '$12.00']),
  );
  return app;
}

test.each(['off', 'untouched'] as const)(
  '[LEDGER-701.1] [LEDGER-703.1] gives no payment while the switch is %s, and keeps them all',
  async (recording) => {
    const app = await startWithTwoPayments();
    expect(await found()).toEqual(['$12.00', '$4.50']);
    await close(app);

    recordingSwitchIs(recording);
    await startOn(phone);
    expect(await found()).toEqual([]);
    expect(bodiesIn(phone.database)).toEqual(['$4.50', '$12.00']);
  },
);

test('[LEDGER-701.1] gives all payments on a phone without the action, where nobody could turn them on', async () => {
  const app = await startWithTwoPayments();
  await close(app);

  recordingSwitchIs(null);
  await startOn(phone);
  expect(await found()).toEqual(['$12.00', '$4.50']);
});

test('[LEDGER-701.1] gives nothing before the phone has said how the switch is, and none once it has said off', async () => {
  const app = await startWithTwoPayments();
  await close(app);

  recordingSwitchIs('off');
  const answer = hold('asking for the switch');
  await startOn(phone);
  const given = jest.fn();
  void found().then(given);
  await settle();
  expect(given).not.toHaveBeenCalled();

  await answer();
  await waitFor(() => expect(given).toHaveBeenCalledTimes(1));
  expect(given).toHaveBeenCalledWith([]);
});

test('[LEDGER-702.1] [LEDGER-701.1] tells those who show the payments when the switch is turned, off and on', async () => {
  await startWithTwoPayments();
  await openRecording('On');
  // What a list would show: it reads again whenever it is told.
  const shown: Promise<(string | null)[]>[] = [];
  const end = subscribeToRecordedPayments(appConnection(), () => {
    shown.push(found());
  });

  await turnRecording(false);
  await waitFor(() => expect(shown).not.toHaveLength(0));
  expect(await shown.at(-1)).toEqual([]);
  expect(await found()).toEqual([]);

  const before = shown.length;
  await turnRecording(true);
  await waitFor(() => expect(shown.length).toBeGreaterThan(before));
  expect(await shown.at(-1)).toEqual(['$12.00', '$4.50']);
  end();
});

test('[LEDGER-703.1] stores a payment that waited when the switch was turned off, and shows it once it is on', async () => {
  // Recorded with the switch on, while the phone could not write.
  writeRecord({ body: '$4.50' }, { at: ARRIVED });
  paymentsCanBeStored(phone.database, false);
  const app = await startOn(phone);
  await openRecording('On');
  await turnRecording(false);
  expect(Object.keys(stillWaiting())).toHaveLength(1);
  await close(app);

  paymentsCanBeStored(phone.database, true);
  await startOn(phone);
  await waitFor(() => expect(bodiesIn(phone.database)).toEqual(['$4.50']));
  await waitFor(() => expect(stillWaiting()).toEqual({}));
  expect(await found()).toEqual([]);

  await openRecording('Off');
  await turnRecording(true);
  expect(await found()).toEqual(['$4.50']);
});

describe('the expense list', () => {
  const HIDDEN = ['Nov 18, 2026', 'Lunch'];
  const SHOWN = [
    'Nov 18, 2026',
    pending('Bean Bar'),
    'Lunch',
    'Nov 17, 2026',
    pending('Green Grocer'),
  ];

  /** Lunch, and two payments that no expense takes off, the earlier one on a day of its own. */
  beforeEach(async () => {
    phone = newPhone();
    await write(phone, { expenses: [expense('Lunch', { amount: '12' })] });
    record(
      phone,
      wallet('Bean Bar'),
      wallet('Green Grocer', {
        amount: '$6.20',
        arrivedAt: at('12:00', '2026-11-17'),
      }),
    );
  });

  /** The list has Lunch and its date, and nothing at all of the payments. */
  function expectNothingOfThem() {
    expect(listed()).toEqual(HIDDEN);
    expect(listTotal()).toEqual(['$12.00']);
    expect(linesIn(expensesRoot()).join('\n')).not.toMatch(
      /Bean Bar|Green Grocer|4\.50|6\.20|Nov 17/,
    );
  }

  /** Opens the recording screen, with Expenses open behind it. */
  async function openRecordingOver() {
    await tapTab('Settings');
    await openRecording('On');
  }

  test('[LEDGER-702.1] [LEDGER-701.1] loses its payments when the switch is turned off, and has them again when it is on', async () => {
    await open(phone);
    await expectListed(SHOWN);

    await openRecordingOver();
    await turnRecording(false);
    // Behind the recording screen already, not only once its tab is opened.
    await expectListed(HIDDEN);
    await tapTab('Expenses');
    await expectListed(HIDDEN);
    expectNothingOfThem();

    await tapTab('Settings');
    await turnRecording(true);
    await tapTab('Expenses');
    await expectListed(SHOWN);
    expect(listTotal()).toEqual(['$12.00']);
  });

  test('[LEDGER-701.1] never shows a payment after a launch with the switch off, nor waits for the phone to say so', async () => {
    recordingSwitchIs('off');
    const answer = hold('asking for the switch');
    await open(phone);
    await expectListed(HIDDEN);
    await settle();
    expectNothingOfThem();

    await answer();
    await settle();
    expectNothingOfThem();
  });

  test('[LEDGER-701.1] says that there are no expenses when it has nothing but hidden payments', async () => {
    phone = newPhone();
    await write(phone);
    record(phone, wallet('Bean Bar'));
    const app = await open(phone);
    await expectListed(['Nov 18, 2026', pending('Bean Bar')]);
    await close(app);

    recordingSwitchIs('off');
    await open(phone);
    await waitFor(() => expect(linesIn(expensesRoot())).toContain(EMPTY_LIST));
    await settle();
    expect(linesIn(expensesRoot())).toContain(EMPTY_LIST);
    expect(listed()).toEqual([]);
  });

  test('[LEDGER-702.1] [LEDGER-701.1] shows no payment that was read before the switch was turned off, when they cannot be read again', async () => {
    await open(phone);
    await expectListed(SHOWN);

    await openRecordingOver();
    failPayments();
    await turnRecording(false);
    await tapTab('Expenses');
    await expectListed(HIDDEN);
    expectNothingOfThem();
  });
});

describe('what became of a payment', () => {
  beforeEach(() => {
    phone = newPhone();
  });

  test('[LEDGER-737.1] [LEDGER-738.1] is entered from a form that was open as the switch was turned off, and its row does not come back', async () => {
    await startWith(phone);
    await openFrom('Bean Bar');
    // Another amount, so that the expense takes the payment off only by having entered it.
    const latte = { title: 'Latte', amount: '4.80' };
    await fillForm(latte);

    // The recording screen comes over the form, as from a link.
    await push('/settings/recording');
    await expectOpen(TITLE);
    await turnRecording(false);
    await act(async () => router.back());
    await expectForm('New Expense');
    await expectListed([]);
    expect(formHolds()).toEqual({ ...BEAN_BAR, ...latte });
    expect(formBarSides().left).toEqual(['Dismiss Payment']);

    await press('Add');
    await expectFormClosed();
    await expectListed(['Nov 18, 2026', 'Latte']);

    await tapTab('Settings');
    await openRecording('Off');
    await turnRecording(true);
    await tapTab('Expenses');
    await expectListed(['Nov 18, 2026', pending('Green Grocer'), 'Latte']);
  });

  test('[LEDGER-741.1] stays dismissed when the switch is turned off and on', async () => {
    await startWith(phone);
    await dismissByAction('Bean Bar');
    await expectRows(['Green Grocer']);

    await tapTab('Settings');
    await openRecording('On');
    await turnRecording(false);
    await expectRows([]);
    await turnRecording(true);
    await tapTab('Expenses');
    await expectRows(['Green Grocer']);
  });
});
