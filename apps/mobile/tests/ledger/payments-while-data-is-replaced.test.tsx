import { Alert } from 'react-native';
import { waitFor } from '@testing-library/react-native';
import {
  IMPORT_FAILED,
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
} from '../acceptance/backup-app';
import { resetPhone } from '../acceptance/ledger-expense-app';
import {
  actionRecords,
  bodiesIn,
  holdNextStatement,
  paymentOf,
  paymentsIn,
  resetNotifications,
  stillWaiting,
  writeRecord,
} from '../acceptance/payment-notifications-app';
import {
  API,
  T,
  apiAnswersNext,
  mistakes,
  removeWorld,
  resetWorld,
} from '../acceptance/sharing-app';
import { startDecisionApi } from '../acceptance/sharing-decision-app';
import { startRemovalApi } from '../acceptance/sharing-removal-app';
import {
  SHOW,
  alertNumber,
  danaSendsData,
  danasBundle,
  isFinish,
  noNetworkFor,
  openMove,
  pressInMove,
  qrCodes,
  roomMistakes,
  startNewPhone,
  startTransferApi,
  until,
} from '../acceptance/sharing-transfer-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
} from '../acceptance/shell-appearance-app';
import { startEventApi } from '../acceptance/sync-screens-app';

// A payment that is recorded while the phone's data is being replaced, on two ways that the
// acceptance tests of an import and of a move do not take: the new data is there, but the
// request that finishes the move fails; and an import breaks off before it writes. The phones
// are those of sharing-transfer-payments.test.tsx and backup-payment-notifications.test.tsx.
// Every notification, card and shop here is made up.

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () =>
    jest
      .requireActual<typeof import('../acceptance/payment-notifications-app')>(
        '../acceptance/payment-notifications-app',
      )
      .openDatabaseWith(
        jest.requireActual<typeof import('../acceptance/backup-app')>(
          '../acceptance/backup-app',
        ).openPhoneDatabase,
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

// Not virtual, as in the expense form tests.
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

jest.mock(
  'expo-secure-store',
  () =>
    jest.requireActual<typeof import('../acceptance/sharing-app')>(
      '../acceptance/sharing-app',
    ).secureStore,
  { virtual: true },
);

jest.mock(
  'expo-crypto',
  () =>
    jest.requireActual<typeof import('../acceptance/sharing-app')>(
      '../acceptance/sharing-app',
    ).randomSource,
  { virtual: true },
);

jest.mock(
  'expo-camera',
  () =>
    jest.requireActual<typeof import('../acceptance/sharing-transfer-app')>(
      '../acceptance/sharing-transfer-app',
    ).camera,
  { virtual: true },
);

jest.mock(
  'expo-keep-awake',
  () =>
    jest.requireActual<typeof import('../acceptance/sharing-transfer-app')>(
      '../acceptance/sharing-transfer-app',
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

test.each([
  ['gets no answer', () => void noNetworkFor(isFinish), 1],
  [
    'is refused',
    () => apiAnswersNext(isFinish, 409, '{"error":"transfer-stale"}'),
    2,
  ],
])(
  'a move whose finish request %s keeps a payment recorded meanwhile',
  async (_what, answers, alerts) => {
    const record = writeRecord(COFFEE, { at: T - 60_000 });
    const dana = await danasBundle();
    await expectNothingWaits();
    writeRecord({ body: '$30.00' }, { at: T - 120_000 });
    const { phone } = await startNewPhone({
      expenses: [{ title: 'Tea', amount: '3', date: '2026-11-18' }],
    });
    await waitFor(() => expect(bodiesIn(phone.database)).toEqual(['$30.00']));
    await openMove();
    await pressInMove(SHOW);
    await until(() => qrCodes().length === 1, 'the QR code');
    await danaSendsData(dana);
    expect((await alertNumber(1))[0]).toBe(REPLACE);
    answers();
    const goOn = holdNextStatement();

    await pressAlertButton('Replace');
    const during = await actionRecords({ body: '$12.00' }, { at: T });
    await goOn();

    await waitFor(() =>
      expect(paymentsIn(phone.database)).toEqual(
        [record, during].map(paymentOf),
      ),
    );
    await expectNothingWaits();
    expect(alertsShown()).toHaveLength(alerts);
  },
);

test('an import that breaks off before it writes keeps a payment recorded meanwhile', async () => {
  const taylors = newPhone();
  await writeTaylorsData(taylors);
  writeRecord(COFFEE, { at: T - 60_000 });
  const app = await startOn(taylors);
  await waitFor(() => expect(bodiesIn(taylors.database)).toEqual(['$4.50']));
  const { copy } = await exportData();
  await close(app);
  const sams = newPhone();
  await writeSamsData(sams);
  writeRecord({ body: '$30.00' }, { at: T - 120_000 });
  await startOn(sams);
  await waitFor(() => expect(bodiesIn(sams.database)).toEqual(['$30.00']));
  await chooseFile(copy);
  expect((await nextAlert(1))[0]).toBe(REPLACE);
  const goOn = holdNextStatement();

  await pressAlertButton('Replace');
  await actionRecords({ body: '$12.00' }, { at: T });
  await goOn('cannotBeRead');

  expect(await nextAlert(2)).toEqual(IMPORT_FAILED);
  await waitFor(() =>
    expect(bodiesIn(sams.database)).toEqual(['$30.00', '$12.00']),
  );
  await expectNothingWaits();
});
