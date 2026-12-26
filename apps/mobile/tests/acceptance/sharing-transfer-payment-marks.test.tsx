import * as fs from 'node:fs';
import * as path from 'node:path';
import { Alert } from 'react-native';
import { waitFor } from '@testing-library/react-native';
import {
  close,
  exportData,
  importFile,
  newPhone,
  pressAlertButton,
  removePhones,
  resetPhones,
  startOn,
  type Phone,
} from './backup-app';
import { dismissByAction, openFrom } from './ledger-enter-payment-app';
import {
  expectFormClosed,
  fillForm,
  press,
  resetPhone,
} from './ledger-expense-app';
import {
  expectListed,
  expectRows,
  pending,
} from './ledger-pending-payments-app';
import { deleteByAction } from './ledger-trash-app';
import { resetNotifications, writeRecord } from './payment-notifications-app';
import { API, T, mistakes, removeWorld, resetWorld } from './sharing-app';
import { startDecisionApi } from './sharing-decision-app';
import { startRemovalApi } from './sharing-removal-app';
import {
  CODE_FIELD,
  MOVE,
  REPLACE,
  SCAN,
  SHOW,
  alertNumber,
  danaSendsData,
  danasBundle,
  danasPhone,
  finishes,
  moveField,
  newPhoneShowsQr,
  openMove,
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
} from './shell-appearance-app';
import { tapTab } from './shell-tabs-app';
import { startEventApi } from './sync-screens-app';

// Runs on iOS. What a move to a new phone takes along of the payments that were entered or
// dismissed (BACKUP-128.1), on the phones of sharing-transfer-app: first the test plays the new
// phone and gives what Dana's phone sends to another one, then it plays Dana's and the app replaces
// the data of the new one. An export and an import do the same: see backup-payment-marks.test.tsx.
// Every notification, card and shop here is made up.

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

const MINUTE = 60_000;
const TODAY = 'Nov 18, 2026';

/**
 * The payments of BACKUP-128.1 on Dana's phone `phone`, whose app it starts: Bean Bar's dismissed,
 * Green Grocer's entered by Fruit, and Night Market's pending. The phone has no other expense.
 */
async function enterAndDismiss(phone: Phone) {
  const wallet = (subtitle: string, body: string, before: number) =>
    writeRecord(
      { app: 'Wallet', title: 'Everyday Card', subtitle, body },
      { at: T - before, utcOffsetMinutes: 480, regionCurrency: 'USD' },
    );
  wallet('Bean Bar, Newtown', '$4.50', 90 * MINUTE);
  wallet('Green Grocer', '$20.00', 60 * MINUTE);
  wallet('Night Market', '$6.20', 30 * MINUTE);
  const app = await startOn(phone, { url: '/' });
  await expectRows(['Night Market', 'Green Grocer', 'Bean Bar']);
  await dismissByAction('Bean Bar');
  await openFrom('Green Grocer');
  await fillForm({ title: 'Fruit' });
  await press('Add');
  await expectFormClosed();
  await expectListed(LEFT);
  await tapTab('Settings');
  return app;
}

const LEFT = [TODAY, pending('Night Market'), 'Fruit'];

/** What the app that is running shows of them, and that it knows which expense entered one. */
async function expectWhatDanasPhoneHad() {
  await tapTab('Expenses');
  await expectListed(LEFT);
  await deleteByAction('Fruit');
  await expectListed([TODAY, pending('Night Market'), pending('Green Grocer')]);
}

test('[BACKUP-128.1] [SHARING-342.3] a move sends which payments were entered and which were dismissed', async () => {
  const dana = await danasPhone({ seed: {} });
  const app = await enterAndDismiss(dana.phone);
  await openMove();
  const peer = newPhoneShowsQr();
  await pressInMove(SCAN);
  await waitFor(() => expect(scannerIsOpen()).toBe(true));
  await scan(peer.pairing);
  await waitFor(() => expect(moveField(CODE_FIELD)).toBeDefined());
  await typeIn(CODE_FIELD, peer.code);
  await pressInMove(MOVE);
  await until(
    () => peer.count !== undefined && peer.chunks.length === peer.count,
    'every chunk',
  );
  const sent = path.join(dana.phone.temporary, 'sent.sqlite');
  fs.writeFileSync(sent, peer.bundle()!.file);
  await close(app);

  // What a move sends is an export file (SHARING-342.3), so a phone can show what is in it.
  await startOn(newPhone());
  await importFile(sent);

  await expectWhatDanasPhoneHad();
});

test('[BACKUP-128.1] [SHARING-342.3] the new phone goes on after a move with the payments that were entered and dismissed', async () => {
  const dana = await danasBundle({
    seed: {},
    exporting: async (phone) => {
      const app = await enterAndDismiss(phone);
      const { copy } = await exportData();
      await close(app);
      return copy;
    },
  });
  jest.mocked(Alert.alert).mockClear();
  await startNewPhone();
  await openMove();
  await pressInMove(SHOW);
  await until(() => qrCodes().length === 1, 'the QR code');
  await danaSendsData(dana);
  expect((await alertNumber(1))[0]).toBe(REPLACE);
  await pressAlertButton('Replace');
  await waitFor(() => expect(finishes()).toHaveLength(1));

  await expectWhatDanasPhoneHad();
});
