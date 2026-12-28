import { Buffer } from 'node:buffer';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { Alert } from 'react-native';
import { waitFor } from '@testing-library/react-native';
import { listGroups } from '../../src/groups';
import { shareGroup } from '../../src/sync';
import {
  alertsShown,
  dataIn,
  pressAlertButton,
  removePhones,
  resetPhones,
  startOn,
  temporaryFiles,
} from './backup-app';
import { resetPhone } from './ledger-expense-app';
import {
  actionRecords,
  appConnection,
  bodiesIn,
  dataCanBeReplaced,
  filesCanBeListed,
  holdNextStatement,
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
  ALL_DONE,
  openRecording,
  recordingRow,
  whatIsDone,
} from './recording-setting-app';
import {
  API,
  T,
  apiAnswersNext,
  mistakes,
  removeWorld,
  resetWorld,
} from './sharing-app';
import { startDecisionApi } from './sharing-decision-app';
import { isCancelling } from './sharing-join-app';
import { comesToForeground, goesToBackground } from './sharing-refresh-app';
import { startRemovalApi } from './sharing-removal-app';
import {
  CODE_FIELD,
  MOVE,
  NOT_WRITTEN,
  REPLACE,
  SCAN,
  SHOW,
  CONNECT,
  UNABLE_TO_MOVE,
  WENT_WRONG,
  alertNumber,
  connections,
  danaSendsData,
  danasBundle,
  danasPhone,
  finishes,
  isApproval,
  moveField,
  newPhoneShowsQr,
  noNetworkFor,
  openMove,
  pairingShown,
  pressInMove,
  qrCodes,
  roomMistakes,
  scan,
  scannerIsOpen,
  startNewPhone,
  startTransferApi,
  typeIn,
  until,
} from './sharing-transfer-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from './shell-appearance-app';
import { tapTab } from './shell-tabs-app';
import { startEventApi } from './sync-screens-app';

// Runs on iOS. What a move to a new phone does with the payments that the action of
// LEDGER-685.1 has recorded (payment-notifications-app), on the phones of
// sharing-transfer-app: first the test plays the new phone and reads what Dana's sends, then
// it plays Dana's and the app replaces the data of the new one. An export and an import do
// the same: see backup-payment-notifications.test.tsx. Every notification, card and shop
// here is made up.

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

jest.mock(
  'expo-secure-store',
  () =>
    jest.requireActual<typeof import('./sharing-app')>('./sharing-app')
      .secureStore,
  { virtual: true },
);

jest.mock(
  'expo-crypto',
  () =>
    jest.requireActual<typeof import('./sharing-app')>('./sharing-app')
      .randomSource,
  { virtual: true },
);

jest.mock(
  'expo-camera',
  () =>
    jest.requireActual<typeof import('./sharing-transfer-app')>(
      './sharing-transfer-app',
    ).camera,
  { virtual: true },
);

jest.mock(
  'expo-keep-awake',
  () =>
    jest.requireActual<typeof import('./sharing-transfer-app')>(
      './sharing-transfer-app',
    ).keepAwake,
  { virtual: true },
);

const apiUrlBefore = process.env.EXPO_PUBLIC_API_URL;

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers({ now: T });
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  resetPhones();
  resetPhone();
  resetNotifications();
  resetWorld();
  startEventApi();
  startDecisionApi();
  startRemovalApi();
  startTransferApi();
  process.env.EXPO_PUBLIC_API_URL = API;
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
});

afterEach(async () => {
  const wrong = mistakes();
  const wrongInTheRoom = roomMistakes();
  jest.restoreAllMocks();
  if (apiUrlBefore === undefined) delete process.env.EXPO_PUBLIC_API_URL;
  else process.env.EXPO_PUBLIC_API_URL = apiUrlBefore;
  await removePhones();
  await removeWorld();
  expect(wrong).toEqual([]);
  expect(wrongInTheRoom).toEqual([]);
});

const COFFEE = {
  app: 'Wallet',
  title: 'Everyday Card',
  subtitle: 'Bean Bar, Newtown',
  body: '$4.50',
};

const expectNothingWaits = () =>
  waitFor(() => expect(stillWaiting()).toEqual({}));

/** Dana's phone, on which the app has stored a payment of $12.00, on Move to a New Phone. */
async function danaOpensMove() {
  const stored = writeRecord({ body: '$12.00' }, { at: T - 60_000 });
  const dana = await danasPhone();
  const app = await startOn(dana.phone);
  await waitFor(() =>
    expect(bodiesIn(dana.phone.database)).toEqual(['$12.00']),
  );
  await settle();
  await openMove();
  return { ...dana, app, stored };
}

/** Dana's phone reads the new phone's pairing code. */
async function read(pairing: string) {
  await pressInMove(SCAN);
  await waitFor(() => expect(scannerIsOpen()).toBe(true));
  await scan(pairing);
}

/** The local data without its recorded payments, and without when each ledger last synced. */
const theRest = (file: string) => ({
  ...dataIn(file),
  recorded_payments: [],
  sync_groups: [],
});

describe('BACKUP-120.1', () => {
  test('[BACKUP-120.1] [SHARING-342.3] a move sends the payments, also one that still waits, which the old phone stores and keeps', async () => {
    const dana = await danaOpensMove();
    const before = theRest(dana.phone.database);
    const waiting = writeRecord(COFFEE, { at: T - 1000 });
    const payments = [dana.stored, waiting].map(paymentOf);
    const peer = newPhoneShowsQr();

    await read(peer.pairing);
    await waitFor(() => expect(moveField(CODE_FIELD)).toBeDefined());
    await typeIn(CODE_FIELD, peer.code);
    await pressInMove(MOVE);
    await until(
      () => peer.count !== undefined && peer.chunks.length === peer.count,
      'every chunk',
    );

    const file = path.join(dana.phone.temporary, 'sent.sqlite');
    fs.writeFileSync(file, peer.bundle()!.file);
    expect(paymentsIn(file)).toEqual(payments);
    expect(paymentsIn(dana.phone.database)).toEqual(payments);
    expect(theRest(dana.phone.database)).toEqual(before);
    await expectNothingWaits();
  });

  test('[BACKUP-120.1] a move that writes its file again sends a payment that came in between', async () => {
    const dana = await danaOpensMove();
    const peer = newPhoneShowsQr();
    await read(peer.pairing);
    // The first file is made by now. The API then finds that a key was changed meanwhile.
    await waitFor(() => expect(moveField(CODE_FIELD)).toBeDefined());
    const between = writeRecord(COFFEE, { at: T - 1000 });
    apiAnswersNext(isApproval, 409, '{"error":"transfer-stale"}');

    await typeIn(CODE_FIELD, peer.code);
    await pressInMove(MOVE);
    await until(
      () => peer.count !== undefined && peer.chunks.length === peer.count,
      'every chunk',
    );

    const file = path.join(dana.phone.temporary, 'sent.sqlite');
    fs.writeFileSync(file, peer.bundle()!.file);
    expect(paymentsIn(file)).toEqual([dana.stored, between].map(paymentOf));
    await expectNothingWaits();
  });

  test('[BACKUP-120.1] the new phone has the payments of the old one after a move', async () => {
    const record = writeRecord(COFFEE, {
      at: T - 60_000,
      utcOffsetMinutes: -210,
      regionCurrency: 'CAD',
    });
    const dana = await danasBundle();
    await expectNothingWaits();
    const { phone } = await startNewPhone();
    await openMove();
    await pressInMove(SHOW);
    await until(() => qrCodes().length === 1, 'the QR code');

    await danaSendsData(dana);
    expect((await alertNumber(1))[0]).toBe(REPLACE);
    await pressAlertButton('Replace');

    await waitFor(() => expect(finishes()).toHaveLength(1));
    await waitFor(() =>
      expect(paymentsIn(phone.database)).toEqual([paymentOf(record)]),
    );
  });
});

describe('BACKUP-121.2', () => {
  test.each([
    ['looked for', () => filesCanBeListed(false), () => filesCanBeListed(true)],
    [
      'stored',
      (file: string) => paymentsCanBeStored(file, false),
      (file: string) => paymentsCanBeStored(file, true),
    ],
  ])(
    '[BACKUP-121.2] a move does not connect while the payments that wait cannot be %s',
    async (_what, fails, works) => {
      const dana = await danaOpensMove();
      writeRecord(COFFEE, { at: T - 1000 });
      const waiting = stillWaiting();
      fails(dana.phone.database);
      const before = alertsShown().length;

      await read(newPhoneShowsQr().pairing);

      expect(await alertNumber(before + 1)).toEqual([
        UNABLE_TO_MOVE,
        WENT_WRONG,
      ]);
      expect(connections()).toEqual([]);
      expect(temporaryFiles(dana.phone)).toEqual([]);
      expect(stillWaiting()).toEqual(waiting);

      works(dana.phone.database);
      await read(newPhoneShowsQr().pairing);
      await waitFor(() => expect(moveField(CODE_FIELD)).toBeDefined());
      expect(connections()).toHaveLength(1);
    },
  );
});

describe('BACKUP-122.2', () => {
  /** A new phone that asks whether to replace its data, a payment, Tea and `groups`, with Dana's. */
  async function asksToReplace(groups: { name: string }[] = []) {
    const record = writeRecord(COFFEE, { at: T - 60_000 });
    const dana = await danasBundle();
    await expectNothingWaits();
    writeRecord({ body: '$30.00' }, { at: T - 120_000 });
    const { phone } = await startNewPhone({
      expenses: [{ title: 'Tea', amount: '3', date: '2026-11-18' }],
      groups,
    });
    await waitFor(() => expect(bodiesIn(phone.database)).toEqual(['$30.00']));
    await openMove();
    await pressInMove(SHOW);
    await until(() => qrCodes().length === 1, 'the QR code');
    expect(pairingShown()).toBeDefined();
    await danaSendsData(dana);
    expect((await alertNumber(1))[0]).toBe(REPLACE);
    return { phone, record };
  }

  test('[BACKUP-122.2] a move keeps a payment recorded on the new phone between the tap on Replace and the new data', async () => {
    const { phone, record } = await asksToReplace();
    // The app has more to do here than to write: it looks for requests to cancel first.
    const goOn = holdNextStatement();

    await pressAlertButton('Replace');
    const during = await actionRecords({ body: '$12.00' }, { at: T });
    expect(bodiesIn(phone.database)).toEqual(['$30.00']);
    await goOn();

    await waitFor(() => expect(finishes()).toHaveLength(1));
    await waitFor(() =>
      expect(paymentsIn(phone.database)).toEqual(
        [record, during].map(paymentOf),
      ),
    );
    await expectNothingWaits();
  });

  test('[BACKUP-122.2] [LEDGER-696.3] a move keeps a payment recorded with the app in the background', async () => {
    const { phone, record } = await asksToReplace();
    const goOn = holdNextStatement();

    await pressAlertButton('Replace');
    await goesToBackground();
    const during = writeRecord({ body: '$12.00' }, { at: T });
    await comesToForeground();
    await goOn();

    await waitFor(() => expect(finishes()).toHaveLength(1));
    await waitFor(() =>
      expect(paymentsIn(phone.database)).toEqual(
        [record, during].map(paymentOf),
      ),
    );
    await expectNothingWaits();
  });

  test('[BACKUP-122.2] a move that fails stores a payment recorded meanwhile', async () => {
    const { phone } = await asksToReplace();
    dataCanBeReplaced(phone.database, false);
    const goOn = holdNextStatement();

    await pressAlertButton('Replace');
    await actionRecords({ body: '$12.00' }, { at: T });
    await goOn();

    expect(await alertNumber(2)).toEqual([UNABLE_TO_MOVE, NOT_WRITTEN]);
    await waitFor(() =>
      expect(bodiesIn(phone.database)).toEqual(['$30.00', '$12.00']),
    );
    await expectNothingWaits();
  });

  test('[BACKUP-122.2] a move that is stopped after the tap stores a payment recorded meanwhile', async () => {
    const { phone } = await asksToReplace([{ name: 'Osaka' }]);
    // The phone is in a shared ledger from now on (SHARING-394.1).
    const [osaka] = await listGroups(appConnection());
    await shareGroup(appConnection(), { groupId: osaka.id, device: 'phone-b' });
    const goOn = holdNextStatement();

    await pressAlertButton('Replace');
    await actionRecords({ body: '$12.00' }, { at: T });
    expect(bodiesIn(phone.database)).toEqual(['$30.00']);
    await goOn();

    expect((await alertNumber(2))[0]).toBe('Leave Shared Groups First');
    await waitFor(() =>
      expect(bodiesIn(phone.database)).toEqual(['$30.00', '$12.00']),
    );
    await expectNothingWaits();
  });

  test.each([
    [
      'has been approved',
      () => apiAnswersNext(isCancelling, 409, '{"error":"already-a-member"}'),
      ['Leave Shared Groups First', expect.stringContaining('Brisbane')],
    ],
    [
      'gets no answer',
      () => noNetworkFor(isCancelling),
      [UNABLE_TO_MOVE, CONNECT],
    ],
  ])(
    '[BACKUP-122.2] a move that is stopped by a request that %s stores a payment recorded meanwhile',
    async (_what, answers, alert) => {
      const { phone } = await asksToReplace();
      // The phone has asked to take over a member (SHARING-516.1).
      await appConnection().run(
        `INSERT INTO join_requests (code, secret, groupName, name, memberId, takeover, sent)
         VALUES (?, ?, 'Brisbane', 'Sam', 'd4a1b2c3-0e5f-4a6b-9c7d-8e9f0a1b2c3d', 1, 1)`,
        ['3q2-7wEjRWeJq83vEjRWeA', Buffer.alloc(32, 1).toString('base64url')],
      );
      answers();
      const goOn = holdNextStatement();

      await pressAlertButton('Replace');
      await actionRecords({ body: '$12.00' }, { at: T });
      await goOn();

      expect(await alertNumber(2)).toEqual(alert);
      await waitFor(() =>
        expect(bodiesIn(phone.database)).toEqual(['$30.00', '$12.00']),
      );
      await expectNothingWaits();
    },
  );

  test('[BACKUP-122.2] a move that breaks off after the tap stores a payment recorded meanwhile', async () => {
    const { phone } = await asksToReplace();
    const goOn = holdNextStatement();

    await pressAlertButton('Replace');
    await actionRecords({ body: '$12.00' }, { at: T });
    await goOn('cannotBeRead');

    expect(await alertNumber(2)).toEqual([UNABLE_TO_MOVE, NOT_WRITTEN]);
    await waitFor(() =>
      expect(bodiesIn(phone.database)).toEqual(['$30.00', '$12.00']),
    );
    await expectNothingWaits();
  });
});

describe('BACKUP-127.1', () => {
  test.each([
    ['on', 'untouched', [], 'Off', []],
    // What came in on the old phone did not come in on this one.
    ['off', 'on', [], 'Not Finished', []],
    ['off', 'on', ['$12.00'], 'On', ALL_DONE],
  ] as const)(
    '[BACKUP-127.1] [SHELL-154.1] [LEDGER-780.1] a move from a phone where the recording switch is %s leaves the new phone’s, %s, as it was, and what is done there once %j came in',
    async (theirs, ours, cameIn, value, done) => {
      recordingSwitchIs(theirs);
      writeRecord(COFFEE, { at: T - 60_000 });
      const dana = await danasBundle();
      recordingSwitchIs(ours);
      for (const body of cameIn) writeRecord({ body }, { at: T - 1000 });
      const { phone, app } = await startNewPhone();
      await waitFor(() => expect(bodiesIn(phone.database)).toEqual(cameIn));
      await openMove();
      await pressInMove(SHOW);
      await until(() => qrCodes().length === 1, 'the QR code');
      await danaSendsData(dana);
      expect((await alertNumber(1))[0]).toBe(REPLACE);

      await pressAlertButton('Replace');

      await waitFor(() => expect(finishes()).toHaveLength(1));
      await waitFor(() => expect(bodiesIn(phone.database)).toEqual(['$4.50']));
      expect(recordingSwitch()).toBe(ours);
      await app.unmount();
      await settle();
      await startOn(phone);
      await tapTab('Settings');
      await openRecording(value);
      expect(whatIsDone()).toEqual(done);
    },
  );

  test('[BACKUP-127.1] [SHELL-154.1] a move leaves the old phone’s recording switch as it was, and what is done there', async () => {
    const dana = await danaOpensMove();
    const peer = newPhoneShowsQr();
    await read(peer.pairing);
    await waitFor(() => expect(moveField(CODE_FIELD)).toBeDefined());
    await typeIn(CODE_FIELD, peer.code);
    await pressInMove(MOVE);
    await until(
      () => peer.count !== undefined && peer.chunks.length === peer.count,
      'every chunk',
    );
    expect(bodiesIn(dana.phone.database)).toEqual(['$12.00']);
    expect(recordingSwitch()).toBe('on');

    await dana.app.unmount();
    await settle();
    await startOn(dana.phone);
    await waitFor(() => expect(recordingRow('On')).toBeTruthy());
  });
});
