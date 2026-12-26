import { Alert } from 'react-native';
import { waitFor } from '@testing-library/react-native';
import { listRecordedPayments } from '../../src/ledger';
import {
  REPLACE,
  alertsShown,
  chooseFile,
  close,
  exportData,
  newPhone,
  nextAlert,
  pressAlertButton,
  removePhones,
  resetPhones,
  startOn,
  writeSamsData,
  writeTaylorsData,
  type Phone,
} from './backup-app';
import { resetPhone } from './ledger-expense-app';
import {
  appConnection,
  bodiesIn,
  filesCanBeDeleted,
  hold,
  holdNextStatement,
  listenerRecords,
  paymentsIn,
  recordingSwitchIs,
  resetNotifications,
  stillWaiting,
  writeRecord,
} from './payment-notifications-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from './shell-appearance-app';

// Runs on Android only (apps/mobile/jest.config.cjs). Each test starts the whole app on a phone of
// its own (backup-app), on which the listener of LEDGER-750.1 has written files
// (payment-notifications-app), and reads what the phone database then holds. Both systems share
// what becomes of a file: ledger-payment-notifications.test.tsx checks it on iOS, and this file what
// is Android's own. Every notification, card and shop here is made up.

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () =>
    jest
      .requireActual<typeof import('./payment-notifications-app')>(
        './payment-notifications-app',
      )
      .openDatabaseWith(
        jest.requireActual<typeof import('./backup-app')>('./backup-app')
          .openPhoneDatabase,
      ),
}));

jest.mock(
  '../../src/storage/expo-files',
  () =>
    jest.requireActual<typeof import('./backup-app')>('./backup-app')
      .phoneFiles,
);

// As a build is until the shortcuts are made, which Android does not need.
jest.mock('../../src/ledger/recording-shortcuts', () => ({
  RECORDING_SHORTCUTS: null,
}));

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

// As in backup-store-android.test.tsx: Android draws its icons from a font.
jest.mock('expo-symbols', () => ({
  ...jest.requireActual('expo-symbols'),
  unstable_getMaterialSymbolSourceAsync: async (symbol: string) => ({
    uri: `material-symbol:${symbol}`,
  }),
}));

const ARRIVED = Date.parse('2026-11-18T06:32:00.250Z');

let phone: Phone;

beforeEach(async () => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  resetPhones();
  resetPhone();
  resetNotifications('android');
  recordingSwitchIs('on');
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
  phone = newPhone();
  await writeTaylorsData(phone);
});

afterEach(async () => {
  jest.restoreAllMocks();
  await removePhones();
});

/** The user opens the app, which is closed, on Expenses. */
const opens = () => startOn(phone, { url: '/', now: '2026-11-18T08:00:00Z' });

/** Waits until the phone database has recorded payments with these bodies, the oldest first. */
const expectBodies = (bodies: (string | null)[]) =>
  waitFor(() => expect(bodiesIn(phone.database)).toEqual(bodies));

const expectNothingWaits = () =>
  waitFor(() => expect(stillWaiting()).toEqual({}));

describe('LEDGER-694.3', () => {
  test('[LEDGER-694.3] keeps the longer text beside the others, the moment and place it was posted in, and Android', async () => {
    const record = writeRecord(
      {
        app: 'Example Bank',
        title: 'Card purchase',
        body: 'You spent $4.50',
        longText: 'You spent $4.50 at Bean Bar, Newtown',
      },
      { at: ARRIVED, utcOffsetMinutes: 660, regionCurrency: 'AUD' },
    );
    // Without a longer text, as most are.
    writeRecord({ title: 'Bean Bar', body: '$12.00' }, { at: ARRIVED + 1 });

    await opens();

    await expectBodies(['You spent $4.50', '$12.00']);
    const [first, second] = paymentsIn(phone.database);
    expect(first).toEqual({
      id: record.id,
      arrivedAt: ARRIVED,
      utcOffsetMinutes: 660,
      regionCurrency: 'AUD',
      system: 'android',
      app: 'Example Bank',
      title: 'Card purchase',
      subtitle: null,
      body: 'You spent $4.50',
      longText: 'You spent $4.50 at Bean Bar, Newtown',
    });
    expect(second).toMatchObject({ system: 'android', longText: null });
  });
});

describe('LEDGER-695.2', () => {
  test('[LEDGER-695.2] takes out half a character, but keeps one whose halves only a NUL parts', async () => {
    writeRecord(
      {
        title: '\uDF5CCard',
        body: 'Bean Bar 🍜 $4.50 \uD83C',
        longText: 'Paid $4.50 \uD83C\u0000\uDF5C',
      },
      { at: ARRIVED },
    );

    await opens();

    await expectBodies(['Bean Bar 🍜 $4.50 ']);
    expect(paymentsIn(phone.database)).toMatchObject([
      { title: 'Card', longText: 'Paid $4.50 🍜' },
    ]);
  });

  test('[LEDGER-695.2] cuts the longer text off after 5,120 characters too, and looks for an amount in what is left', async () => {
    const longest = '🍜'.repeat(5120);
    writeRecord({ body: '$4.50', longText: `${longest}🍜` }, { at: ARRIVED });
    writeRecord({ body: 'Paid', longText: `${longest}$12.00` });

    await opens();

    await expectBodies(['$4.50']);
    // Not toBe on the whole texts: a difference of 10,240 units is not readable.
    expect(paymentsIn(phone.database)[0].longText === longest).toBe(true);
    await expectNothingWaits();
  });
});

describe('LEDGER-691.2', () => {
  test('[LEDGER-691.2] keeps an amount that only the longer text has, and nothing without one', async () => {
    writeRecord(
      {
        title: 'Example Bank',
        body: 'Card purchase',
        longText: 'You spent $4.50 at Bean Bar',
      },
      { at: ARRIVED },
    );
    writeRecord({
      title: 'Example Bank',
      body: 'Sign in',
      longText: 'Your code is 482915',
    });

    await opens();

    await expectBodies(['Card purchase']);
    await expectNothingWaits();
  });
});

describe('LEDGER-696.3', () => {
  test('[LEDGER-696.3] stores what waits when the app is opened, and what comes while it is in the foreground', async () => {
    writeRecord({ body: '$4.50' }, { at: ARRIVED });
    await opens();
    await expectBodies(['$4.50']);

    await listenerRecords({ body: '$12.00' }, { at: ARRIVED + 60_000 });

    await expectBodies(['$4.50', '$12.00']);
    await expectNothingWaits();
  });
});

test('[LEDGER-697.2] stores nothing of a refund whose record cannot be deleted, and deletes it once it can', async () => {
  writeRecord({ body: 'Refund of $12.00 from Bean Bar' }, { at: ARRIVED });
  writeRecord({ body: '$4.50' }, { at: ARRIVED + 1 });
  filesCanBeDeleted(false);

  const app = await opens();

  await expectBodies(['$4.50']);
  expect(Object.keys(stillWaiting())).toHaveLength(2);
  await close(app);
  filesCanBeDeleted(true);
  await opens();
  await expectNothingWaits();
  expect(bodiesIn(phone.database)).toEqual(['$4.50']);
  expect(alertsShown()).toEqual([]);
});

test('[LEDGER-699.3] gives the payments by the moment at which they were posted, whenever the listener recorded them', async () => {
  await opens();
  await listenerRecords({ body: '$12.00' }, { at: ARRIVED + 480_000 });
  await listenerRecords({ body: '$4.50' }, { at: ARRIVED });
  await expectBodies(['$4.50', '$12.00']);

  const payments = await listRecordedPayments(appConnection());

  expect(payments.map(({ body }) => body)).toEqual(['$12.00', '$4.50']);
});

describe('LEDGER-701.2', () => {
  const found = async () =>
    (await listRecordedPayments(appConnection())).map(({ body }) => body);

  test('[LEDGER-701.2] gives no payment while the switch is off, without a shortcut in the build, and all while it is on, also without the access', async () => {
    writeRecord({ body: '$4.50' }, { at: ARRIVED });
    let app = await opens();
    await expectBodies(['$4.50']);
    expect(await found()).toEqual(['$4.50']);
    await close(app);

    for (const recording of ['untouched', 'off'] as const) {
      recordingSwitchIs(recording);
      app = await opens();
      expect(await found()).toEqual([]);
      await close(app);
    }
    expect(bodiesIn(phone.database)).toEqual(['$4.50']);
  });

  test('[LEDGER-701.2] gives all payments on a phone that cannot give the access, where nobody could turn them on', async () => {
    writeRecord({ body: '$4.50' }, { at: ARRIVED });
    recordingSwitchIs(null);
    await opens();
    await expectBodies(['$4.50']);

    expect(await found()).toEqual(['$4.50']);
  });

  test('[LEDGER-701.2] gives nothing before the phone has said how the switch is', async () => {
    writeRecord({ body: '$4.50' }, { at: ARRIVED });
    recordingSwitchIs('off');
    const answer = hold('asking for the switch');
    await opens();
    await expectBodies(['$4.50']);
    const given = jest.fn();
    void found().then(given);
    await settle();
    expect(given).not.toHaveBeenCalled();

    await answer();
    await waitFor(() => expect(given).toHaveBeenCalledWith([]));
  });
});

test('[LEDGER-696.3] [LEDGER-699.3] stores and gives a payment while the phone has not said how the access is', async () => {
  // The answer can take 5 seconds, when Android does not connect the listener (LEDGER-764.1).
  writeRecord({ body: '$4.50' }, { at: ARRIVED });
  hold('asking for the access');

  await opens();
  await expectBodies(['$4.50']);
  await listenerRecords({ body: '$12.00' }, { at: ARRIVED + 60_000 });

  await expectBodies(['$4.50', '$12.00']);
  const given = jest.fn();
  void listRecordedPayments(appConnection()).then((payments) =>
    given(payments.map(({ body }) => body)),
  );
  await settle();
  expect(given).toHaveBeenCalledWith(['$12.00', '$4.50']);
});

test('[BACKUP-121.2] exports beside a refund whose record cannot be deleted', async () => {
  await startOn(phone);
  filesCanBeDeleted(false);
  writeRecord({ body: 'Refund of $12.00 from Bean Bar' }, { at: ARRIVED });

  // On its own, and beside a payment.
  const { copy } = await exportData();
  expect(bodiesIn(copy)).toEqual([]);
  writeRecord({ body: '$4.50' }, { at: ARRIVED + 1 });
  const again = await exportData();

  expect(bodiesIn(again.copy)).toEqual(['$4.50']);
  expect(alertsShown()).toEqual([]);
});

test('[BACKUP-122.2] keeps a payment that the listener records between the tap on Replace and the new data', async () => {
  writeRecord({ body: '$4.50' }, { at: ARRIVED });
  const taylors = await startOn(phone);
  await expectBodies(['$4.50']);
  const { copy } = await exportData();
  await close(taylors);
  const sams = newPhone();
  await writeSamsData(sams);
  writeRecord({ body: '$30.00' }, { at: ARRIVED });
  await startOn(sams);
  await waitFor(() => expect(bodiesIn(sams.database)).toEqual(['$30.00']));
  await chooseFile(copy);
  expect((await nextAlert(1))[0]).toBe(REPLACE);
  const goOn = holdNextStatement();

  await pressAlertButton('Replace');
  await listenerRecords({ body: '$12.00' }, { at: ARRIVED + 60_000 });
  expect(bodiesIn(sams.database)).toEqual(['$30.00']);
  await goOn();

  await waitFor(() =>
    expect(bodiesIn(sams.database)).toEqual(['$4.50', '$12.00']),
  );
  await expectNothingWaits();
});

describe('LEDGER-760.1', () => {
  test('[LEDGER-760.1] keeps nothing of a refund, money that came in or a transfer, and shows no alert', async () => {
    writeRecord({ body: 'Refund of $12.00 from Bean Bar' }, { at: ARRIVED });
    writeRecord(
      { title: '存款通知', body: '薪資入帳 新臺幣50,000元' },
      { at: ARRIVED + 1 },
    );
    // Only the longer text says it.
    writeRecord(
      { body: '$20.00', longText: 'You received $20.00 from Sam' },
      { at: ARRIVED + 2 },
    );
    writeRecord({ body: 'You spent $4.50 at Bean Bar' }, { at: ARRIVED + 3 });

    await opens();

    await expectBodies(['You spent $4.50 at Bean Bar']);
    await expectNothingWaits();
    expect(alertsShown()).toEqual([]);
  });

  test('[LEDGER-760.1] keeps nothing of one that comes while the app is in the foreground', async () => {
    await opens();

    await listenerRecords({ body: 'Refund of $12.00 from Bean Bar' });
    await listenerRecords({ body: 'Refund at Bean Bar: you paid $4.50' });

    await expectBodies(['Refund at Bean Bar: you paid $4.50']);
    await expectNothingWaits();
  });
});
