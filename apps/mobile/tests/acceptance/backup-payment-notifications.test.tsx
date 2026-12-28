import { Alert } from 'react-native';
import { waitFor } from '@testing-library/react-native';
import { listGroups } from '../../src/groups';
import {
  listRecordedPayments,
  subscribeToRecordedPayments,
} from '../../src/ledger';
import { shareGroup } from '../../src/sync';
import {
  EXPORT_FAILED,
  IMPORT_FAILED,
  REPLACE,
  alertsShown,
  chooseFile,
  close,
  dataIn,
  exportData,
  importFile,
  newPhone,
  nextAlert,
  pressAlertButton,
  pressRow,
  removePhones,
  resetPhones,
  shareSheet,
  sharedFiles,
  startOn,
  temporaryFiles,
  writeSamsData,
  writeTaylorsData,
  type Phone,
} from './backup-app';
import { resetPhone } from './ledger-expense-app';
import {
  actionRecords,
  appConnection,
  bodiesIn,
  dataCanBeReplaced,
  filesCanBeDeleted,
  filesCanBeListed,
  hold,
  holdNextStatement,
  leaveFile,
  paymentOf,
  paymentsCanBeStored,
  paymentsIn,
  recordingSwitch,
  recordingSwitchIs,
  resetNotifications,
  stillWaiting,
  writeRecord,
} from './payment-notifications-app';
import {
  TURNED_ON,
  leaveRecording,
  openRecording,
  recordingRow,
  turnRecording,
} from './recording-setting-app';
import { marksCanBeSaved, resetMarks } from './recording-marks-stand-in';
import { comesToForeground, goesToBackground } from './sharing-refresh-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from './shell-appearance-app';
import { tapTab } from './shell-tabs-app';

// Runs on iOS. What Export Data and Import Data do with the payments that the action of
// LEDGER-685.1 has recorded: those that the app has stored, and those that still wait
// (payment-notifications-app). Moving to a new phone does the same: see
// sharing-transfer-payments.test.tsx. Every notification, card and shop here is made up.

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

const ARRIVED = Date.parse('2026-11-18T06:31:00.250Z');

const COFFEE = {
  app: 'Wallet',
  title: 'Everyday Card',
  subtitle: 'Bean Bar, Newtown',
  body: '$4.50',
};

let phone: Phone;

beforeEach(async () => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  resetPhones();
  resetPhone();
  resetNotifications();
  resetMarks();
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
  phone = newPhone();
  await writeTaylorsData(phone);
});

afterEach(async () => {
  jest.restoreAllMocks();
  await removePhones();
});

/** Sam's phone, on which the app has stored a payment of $30.00, with the app open on Settings. */
async function samsPhone(): Promise<Phone> {
  const sams = newPhone();
  await writeSamsData(sams);
  writeRecord({ body: '$30.00' }, { at: ARRIVED - 60_000 });
  await startOn(sams);
  await waitFor(() => expect(bodiesIn(sams.database)).toEqual(['$30.00']));
  return sams;
}

/** An export file of Taylor's phone with one recorded payment, `COFFEE`. */
async function exportWithCoffee() {
  const record = writeRecord(COFFEE, { at: ARRIVED });
  const app = await startOn(phone);
  await waitFor(() => expect(bodiesIn(phone.database)).toEqual(['$4.50']));
  const { copy } = await exportData();
  await close(app);
  return { file: copy, record };
}

const expectNothingWaits = () =>
  waitFor(() => expect(stillWaiting()).toEqual({}));

/** The local data of `phone` without its recorded payments. */
const dataBesidePayments = () => ({
  ...dataIn(phone.database),
  recorded_payments: [],
});

describe('BACKUP-120.1', () => {
  test('[BACKUP-120.1] [BACKUP-1.2] exports a payment that the app has not stored yet, stores it and changes nothing else', async () => {
    await startOn(phone);
    const before = dataBesidePayments();
    // The app has not heard of it: the tap comes first.
    const record = writeRecord(COFFEE, { at: ARRIVED });

    const { copy } = await exportData();

    expect(paymentsIn(copy)).toEqual([paymentOf(record)]);
    expect(paymentsIn(phone.database)).toEqual([paymentOf(record)]);
    expect(dataBesidePayments()).toEqual(before);
    await expectNothingWaits();
    expect(alertsShown()).toEqual([]);
  });

  test('[BACKUP-120.1] tells the app’s other parts of a payment that an export has stored', async () => {
    await startOn(phone);
    const told = jest.fn();
    subscribeToRecordedPayments(appConnection(), told);
    writeRecord(COFFEE, { at: ARRIVED });

    await exportData();

    expect(told).toHaveBeenCalled();
  });

  test('[BACKUP-120.1] gives another phone the payments of the file as they came in', async () => {
    const texts = {
      app: 'Example Bank',
      title: '',
      body: '  You paid $4.50\u0000 ☕️ 👩‍👩‍👧\n\nThank you! ありがとう ',
    };
    const app = await startOn(phone);
    const records = [
      writeRecord(COFFEE, { at: ARRIVED }),
      writeRecord(texts, {
        at: ARRIVED + 1,
        utcOffsetMinutes: -210,
        regionCurrency: null,
      }),
    ];
    const { copy } = await exportData();
    await close(app);
    const sams = await samsPhone();

    await importFile(copy);

    expect(paymentsIn(sams.database)).toEqual([
      paymentOf(records[0]),
      {
        ...paymentOf(records[1]),
        body: '  You paid $4.50 ☕️ 👩‍👩‍👧\n\nThank you! ありがとう ',
      },
    ]);
  });
});

describe('BACKUP-7.2', () => {
  test('[BACKUP-7.2] keeps the payment that it stored for an export whose share sheet cannot open, and changes nothing else', async () => {
    await startOn(phone);
    const before = dataBesidePayments();
    const record = writeRecord(COFFEE, { at: ARRIVED });
    shareSheet('cannot open');

    await pressRow('Export Data');

    expect(await nextAlert(1)).toEqual(EXPORT_FAILED);
    expect(paymentsIn(phone.database)).toEqual([paymentOf(record)]);
    expect(dataBesidePayments()).toEqual(before);
    expect(temporaryFiles(phone)).toEqual([]);
    await expectNothingWaits();
  });
});

describe('BACKUP-121.2', () => {
  test('[BACKUP-121.2] writes no file while a payment that waits cannot be stored', async () => {
    const record = writeRecord(COFFEE, { at: ARRIVED });
    paymentsCanBeStored(phone.database, false);
    await startOn(phone);
    const waiting = stillWaiting();

    await pressRow('Export Data');
    expect(await nextAlert(1)).toEqual(EXPORT_FAILED);
    expect(sharedFiles()).toEqual([]);
    expect(temporaryFiles(phone)).toEqual([]);
    expect(stillWaiting()).toEqual(waiting);
    expect(Object.keys(waiting)).toHaveLength(1);

    paymentsCanBeStored(phone.database, true);
    const { copy } = await exportData();
    expect(paymentsIn(copy)).toEqual([paymentOf(record)]);
    await expectNothingWaits();
    expect(alertsShown()).toHaveLength(1);
  });

  test('[BACKUP-121.2] writes no file while the phone cannot say what waits', async () => {
    await startOn(phone);
    writeRecord(COFFEE, { at: ARRIVED });
    filesCanBeListed(false);

    await pressRow('Export Data');
    expect(await nextAlert(1)).toEqual(EXPORT_FAILED);
    expect(sharedFiles()).toEqual([]);
    expect(temporaryFiles(phone)).toEqual([]);

    filesCanBeListed(true);
    const { copy } = await exportData();
    expect(bodiesIn(copy)).toEqual(['$4.50']);
  });

  test('[BACKUP-121.2] exports what it can read beside a record that it cannot', async () => {
    await startOn(phone);
    const later = JSON.stringify({ version: 2 });
    leaveFile('later version', later);
    leaveFile('cannot be read', null);
    writeRecord(COFFEE, { at: ARRIVED });

    const { copy } = await exportData();

    expect(bodiesIn(copy)).toEqual(['$4.50']);
    await waitFor(() =>
      expect(stillWaiting()).toEqual({
        'later version': later,
        'cannot be read': null,
      }),
    );
    expect(alertsShown()).toEqual([]);
  });

  test('[BACKUP-121.2] exports a payment whose record cannot be deleted', async () => {
    await startOn(phone);
    filesCanBeDeleted(false);
    writeRecord(COFFEE, { at: ARRIVED });

    const { copy } = await exportData();
    expect(bodiesIn(copy)).toEqual(['$4.50']);
    expect(Object.keys(stillWaiting())).toHaveLength(1);
    expect(alertsShown()).toEqual([]);

    // Found again the next time, and still one payment.
    const again = await exportData();
    expect(bodiesIn(again.copy)).toEqual(['$4.50']);
  });

  test('[BACKUP-121.2] exports beside a record without an amount that cannot be deleted', async () => {
    await startOn(phone);
    filesCanBeDeleted(false);
    writeRecord({ title: 'Example Bank', body: 'Your code is 482915' });

    // On its own, and beside a payment.
    const { copy } = await exportData();
    expect(bodiesIn(copy)).toEqual([]);
    writeRecord(COFFEE, { at: ARRIVED });
    const again = await exportData();

    expect(bodiesIn(again.copy)).toEqual(['$4.50']);
    expect(alertsShown()).toEqual([]);
  });
});

describe('BACKUP-122.2', () => {
  test('[BACKUP-122.2] keeps a payment recorded between the tap on Replace and the new data', async () => {
    const { file, record } = await exportWithCoffee();
    const sams = await samsPhone();
    await chooseFile(file);
    expect((await nextAlert(1))[0]).toBe(REPLACE);
    const goOn = holdNextStatement();

    await pressAlertButton('Replace');
    const during = await actionRecords(
      { title: 'Everyday Card', body: '$12.00' },
      { at: ARRIVED + 60_000 },
    );
    // The import has not begun to write: the data is still Sam's, and the record waits.
    expect(bodiesIn(sams.database)).toEqual(['$30.00']);
    expect(Object.keys(stillWaiting())).toHaveLength(1);
    await goOn();

    await waitFor(() =>
      expect(paymentsIn(sams.database)).toEqual(
        [record, during].map(paymentOf),
      ),
    );
    await expectNothingWaits();
    expect(alertsShown()).toHaveLength(1);
  });

  test('[BACKUP-122.2] [LEDGER-696.3] keeps a payment recorded during an import with the app in the background', async () => {
    const { file, record } = await exportWithCoffee();
    const sams = await samsPhone();
    await chooseFile(file);
    expect((await nextAlert(1))[0]).toBe(REPLACE);
    const goOn = holdNextStatement();

    await pressAlertButton('Replace');
    await goesToBackground();
    const during = writeRecord({ body: '$12.00' }, { at: ARRIVED + 60_000 });
    await comesToForeground();
    await goOn();

    await waitFor(() =>
      expect(paymentsIn(sams.database)).toEqual(
        [record, during].map(paymentOf),
      ),
    );
    await expectNothingWaits();
  });

  test('[BACKUP-122.2] stores a payment again whose record could not be deleted before the tap', async () => {
    const { file, record } = await exportWithCoffee();
    filesCanBeDeleted(false);
    const sams = await samsPhone();
    const [thirty] = paymentsIn(sams.database);
    await chooseFile(file);
    expect((await nextAlert(1))[0]).toBe(REPLACE);
    filesCanBeDeleted(true);

    await pressAlertButton('Replace');

    await waitFor(() =>
      expect(paymentsIn(sams.database)).toEqual([thirty, paymentOf(record)]),
    );
    await expectNothingWaits();
  });

  test('[BACKUP-122.2] keeps a payment that the app was about to store at the tap', async () => {
    const { file, record } = await exportWithCoffee();
    const sams = await samsPhone();
    await chooseFile(file);
    expect((await nextAlert(1))[0]).toBe(REPLACE);
    const answer = hold('listing');
    const before = await actionRecords(
      { title: 'Everyday Card', body: '$12.00' },
      { at: ARRIVED + 60_000 },
    );
    const goOn = holdNextStatement();

    await pressAlertButton('Replace');
    // Only now the app learns that this one waits.
    await answer();
    await goOn();

    await waitFor(() =>
      expect(paymentsIn(sams.database)).toEqual(
        [record, before].map(paymentOf),
      ),
    );
    await expectNothingWaits();
  });

  test('[BACKUP-122.2] keeps a payment recorded during an import that fails', async () => {
    const { file } = await exportWithCoffee();
    const sams = await samsPhone();
    await chooseFile(file);
    expect((await nextAlert(1))[0]).toBe(REPLACE);
    dataCanBeReplaced(sams.database, false);
    const goOn = holdNextStatement();

    await pressAlertButton('Replace');
    await actionRecords({ body: '$12.00' }, { at: ARRIVED + 60_000 });
    await goOn();

    expect(await nextAlert(2)).toEqual(IMPORT_FAILED);
    await waitFor(() =>
      expect(bodiesIn(sams.database)).toEqual(['$30.00', '$12.00']),
    );
    await expectNothingWaits();
  });

  test('[BACKUP-122.2] keeps a payment recorded during an import that is stopped', async () => {
    const { file } = await exportWithCoffee();
    const sams = await samsPhone();
    await chooseFile(file);
    expect((await nextAlert(1))[0]).toBe(REPLACE);
    // The import would take Osaka from the phone, which is in it from now on (BACKUP-115.1).
    const [osaka] = await listGroups(appConnection());
    await shareGroup(appConnection(), { groupId: osaka.id, device: 'phone-b' });
    await settle();
    const goOn = holdNextStatement();

    await pressAlertButton('Replace');
    await actionRecords({ body: '$12.00' }, { at: ARRIVED + 60_000 });
    expect(bodiesIn(sams.database)).toEqual(['$30.00']);
    await goOn();

    expect((await nextAlert(2))[0]).toBe('Leave Shared Groups First');
    await waitFor(() =>
      expect(bodiesIn(sams.database)).toEqual(['$30.00', '$12.00']),
    );
    await expectNothingWaits();
  });

  test('[BACKUP-122.2] stores one recorded before the tap at once, also when the user taps Cancel', async () => {
    const { file } = await exportWithCoffee();
    const sams = await samsPhone();
    await chooseFile(file);
    expect((await nextAlert(1))[0]).toBe(REPLACE);

    await actionRecords({ body: '$12.00' }, { at: ARRIVED + 60_000 });
    await waitFor(() =>
      expect(bodiesIn(sams.database)).toEqual(['$30.00', '$12.00']),
    );
    await pressAlertButton('Cancel');
    await actionRecords({ body: '$7.00' }, { at: ARRIVED + 120_000 });

    await waitFor(() =>
      expect(bodiesIn(sams.database)).toEqual(['$30.00', '$12.00', '$7.00']),
    );
    await settle();
    expect(alertsShown()).toHaveLength(1);
  });
});

describe('BACKUP-125.1', () => {
  test('[BACKUP-125.1] writes the same file with the recording switch on and off, with the payments that are hidden', async () => {
    writeRecord(COFFEE, { at: ARRIVED });
    recordingSwitchIs('untouched');
    await startOn(phone);
    await waitFor(() => expect(bodiesIn(phone.database)).toEqual(['$4.50']));
    // Turned by the user both times, so that whatever the app keeps of it is there.
    await openRecording('Off');
    await turnRecording(true);
    await leaveRecording();
    const on = (await exportData()).copy;

    await openRecording(TURNED_ON);
    await turnRecording(false);
    await leaveRecording();
    expect(await listRecordedPayments(appConnection())).toEqual([]);
    const off = (await exportData()).copy;

    expect(bodiesIn(on)).toEqual(['$4.50']);
    expect(bodiesIn(off)).toEqual(['$4.50']);
    // Only the time at which each was made may differ.
    const { _export: onTime, ...dataOn } = dataIn(on);
    const { _export: offTime, ...dataOff } = dataIn(off);
    expect(dataOff).toEqual(dataOn);
    expect(offTime).toHaveLength(onTime.length);
  });
});

describe('the first payment on this phone', () => {
  const expectRow = (value: 'On' | 'Not Finished') =>
    waitFor(() => expect(recordingRow(value)).toBeTruthy());

  test('[LEDGER-780.1] counts one that an export stores', async () => {
    writeRecord(COFFEE, { at: ARRIVED });
    paymentsCanBeStored(phone.database, false);
    await startOn(phone);
    await expectRow('Not Finished');

    paymentsCanBeStored(phone.database, true);
    await exportData();
    await expectRow('On');
  });

  test('[LEDGER-782.1] is in the export file also when the phone cannot keep that it came in', async () => {
    await startOn(phone);
    marksCanBeSaved(false);
    writeRecord(COFFEE, { at: ARRIVED });

    const { copy } = await exportData();
    expect(bodiesIn(copy)).toEqual(['$4.50']);
    await expectNothingWaits();
    await expectRow('Not Finished');
    expect(alertsShown()).toEqual([]);
  });

  test('[LEDGER-780.1] does not count one that an import brings, but one that waits meanwhile', async () => {
    const { file } = await exportWithCoffee();
    const sams = newPhone();
    await writeSamsData(sams);
    await startOn(sams);
    await importFile(file);
    await waitFor(() => expect(bodiesIn(sams.database)).toEqual(['$4.50']));
    await tapTab('Settings');
    await expectRow('Not Finished');

    await chooseFile(file);
    expect((await nextAlert(2))[0]).toBe(REPLACE);
    const goOn = holdNextStatement();
    await pressAlertButton('Replace');
    await actionRecords({ body: '$12.00' }, { at: ARRIVED + 60_000 });
    await goOn();

    await waitFor(() =>
      expect(bodiesIn(sams.database)).toEqual(['$4.50', '$12.00']),
    );
    await tapTab('Settings');
    await expectRow('On');
  });
});

describe('BACKUP-126.1', () => {
  test.each([
    ['on', 'untouched', 'Off', []],
    ['untouched', 'on', TURNED_ON, ['$4.50']],
    ['off', 'on', TURNED_ON, ['$4.50']],
  ] as const)(
    '[BACKUP-126.1] an import from a phone where the recording switch is %s leaves this phone’s, %s, as it was',
    async (theirs, ours, value, shown) => {
      recordingSwitchIs(theirs);
      const { file } = await exportWithCoffee();
      recordingSwitchIs(ours);
      const sams = newPhone();
      await writeSamsData(sams);
      let app = await startOn(sams);

      await importFile(file);
      for (const relaunch of [false, true]) {
        if (relaunch) {
          await close(app);
          app = await startOn(sams);
        }
        await tapTab('Settings');
        await settle();
        expect(recordingRow(value)).toBeTruthy();
        expect(recordingSwitch()).toBe(ours);
        const payments = await listRecordedPayments(appConnection());
        expect(payments.map(({ body }) => body)).toEqual(shown);
      }
      expect(bodiesIn(sams.database)).toEqual(['$4.50']);
    },
  );
});
