import * as fs from 'node:fs';
import * as path from 'node:path';
import { Alert } from 'react-native';
import { waitFor } from '@testing-library/react-native';
import {
  close,
  exportFrom,
  importFile,
  pressAlertButton,
  removePhones,
  resetPhones,
  startOn,
  type Phone,
} from './backup-app';
import {
  ALL_HINTS,
  BY_ITSELF,
  HOLD_HINTS_ONLY,
  asOf,
  hintsThatShow,
  othersThan,
  phoneThatSaw,
  scans,
  sees,
} from './hint-marks-app';
import { resetPhone } from './ledger-expense-app';
import { letAllGo, resetScanner } from './receipt-scanner-stand-in';
import {
  FIRST_EXPENSE_HINT,
  FIRST_SCAN_HINT,
  INVITE_HINT,
  PLUS_HINT,
  SCAN_HINT,
} from './scan-hint-app';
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
  startTransferApi,
  typeIn,
  until,
} from './sharing-transfer-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from './shell-appearance-app';
import { startEventApi } from './sync-screens-app';
import { resetTips } from './tip-stand-in';

// Runs on iOS. What a move to a new phone takes along of the hints that have shown (LEDGER-672.2), on
// the phones of sharing-transfer-app: first the test plays the new phone and gives what Dana's phone
// sends to another one, then it plays Dana's and the app replaces the data of the new one. An export
// and an import do the same: see backup-hint-marks.test.tsx.

// Each of these tests starts the app up to eight times. Alone one takes about two seconds, but on a busy
// machine one has passed the usual limit of 15, and the tests after it then fail too.
jest.setTimeout(60_000);

jest.mock('../../src/ledger/receipt-scanner', () =>
  jest.requireActual('./receipt-scanner-stand-in'),
);

jest.mock('../../src/ui/system-tip', () =>
  jest.requireActual('./tip-stand-in'),
);

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () =>
    jest
      .requireActual<typeof import('./backup-app')>('./backup-app')
      .openPhoneDatabase(),
}));

jest.mock(
  '../../src/storage/expo-files',
  () =>
    jest.requireActual<typeof import('./backup-app')>('./backup-app')
      .phoneFiles,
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
  resetScanner();
  resetTips();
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
  letAllGo();
  await settle();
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

/** Dana's phone also has Osaka, with only Dana in it, no expense, and the scan setting on. */
const DANAS = {
  seed: { groups: [{ name: 'Osaka' }], firstHints: true as const },
  then: scans,
};

test.each([
  [
    [FIRST_EXPENSE_HINT, FIRST_SCAN_HINT, SCAN_HINT],
    { expenses: [PLUS_HINT], osaka: [INVITE_HINT], newExpense: [] },
  ],
  [
    [INVITE_HINT, PLUS_HINT],
    {
      expenses: [FIRST_EXPENSE_HINT],
      osaka: [],
      newExpense: [FIRST_SCAN_HINT, SCAN_HINT],
    },
  ],
])(
  '[LEDGER-672.2] [SHARING-342.3] a move sends which hints have shown, where these have: %j',
  async (seen, still) => {
    const dana = await danasPhone(DANAS);
    await sees(dana.phone, seen);
    const app = await startOn(dana.phone);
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
    await startOn(await phoneThatSaw(...othersThan(seen)));
    await importFile(sent);

    expect(await hintsThatShow()).toEqual(still);
  },
);

/** The app on `phone` gets Dana's data, of which `exporting` makes the export file. */
async function getsDanasData(
  phone: Phone,
  exporting: (danas: Phone) => Promise<string>,
) {
  const dana = await danasBundle({ ...DANAS, exporting });
  jest.mocked(Alert.alert).mockClear();
  await startOn(phone);
  await openMove();
  await pressInMove(SHOW);
  await until(() => qrCodes().length === 1, 'the QR code');
  await danaSendsData(dana);
  expect((await alertNumber(1))[0]).toBe(REPLACE);
  await pressAlertButton('Replace');
  await waitFor(() => expect(finishes()).toHaveLength(1));
}

test.each(BY_ITSELF)(
  '[LEDGER-672.2] a move of data in which only %j has shown decides on a new phone that has shown all the others',
  async (seen, still) => {
    const phone = await phoneThatSaw(...othersThan(seen));

    await getsDanasData(phone, async (danas) => {
      await sees(danas, seen);
      return (await exportFrom(danas)).file;
    });

    expect(await hintsThatShow()).toEqual(still);
  },
);

test('[BACKUP-132.1] [LEDGER-672.2] a move from a version that had only the hints that a button can be held takes along which of them have shown, and none of the others', async () => {
  const phone = await phoneThatSaw(...ALL_HINTS);

  await getsDanasData(phone, async (danas) =>
    asOf(HOLD_HINTS_ONLY, (await exportFrom(danas)).file, [PLUS_HINT]),
  );

  expect(await hintsThatShow()).toEqual({
    expenses: [FIRST_EXPENSE_HINT],
    osaka: [INVITE_HINT],
    newExpense: [FIRST_SCAN_HINT, SCAN_HINT],
  });
});
