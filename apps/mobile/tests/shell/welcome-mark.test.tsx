import { Alert } from 'react-native';
import { waitFor } from '@testing-library/react-native';
import {
  exportFrom,
  importFile,
  newPhone,
  pressAlertButton,
  removePhones,
  resetPhones,
  startOn,
  type Phone,
} from '../acceptance/backup-app';
import { resetPhone } from '../acceptance/ledger-expense-app';
import {
  API,
  T,
  mistakes,
  removeWorld,
  resetWorld,
} from '../acceptance/sharing-app';
import { startDecisionApi } from '../acceptance/sharing-decision-app';
import { startRemovalApi } from '../acceptance/sharing-removal-app';
import {
  REPLACE,
  SHOW,
  alertNumber,
  danaSendsData,
  danasBundle,
  finishes,
  openMove,
  pressInMove,
  qrCodes,
  roomMistakes,
  startTransferApi,
  until,
} from '../acceptance/sharing-transfer-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from '../acceptance/shell-appearance-app';
import { startEventApi } from '../acceptance/sync-screens-app';
import type { Database } from '../../src/storage';
import { phonePreferences } from '../../src/storage/phone-preferences';
import { openNodeDatabase } from '../../src/storage/node';

// The file that keeps whether the welcome page was passed, on phones whose data an import or a move
// replaces: it is the phone's own, so neither brings it along or takes it away. No screen shows it
// after a move, since the data that came has a name and the page welcomes nobody then.

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () =>
    jest
      .requireActual<typeof import('../acceptance/backup-app')>(
        '../acceptance/backup-app',
      )
      .openPhoneDatabase(),
}));

jest.mock(
  '../../src/storage/expo-files',
  () =>
    jest.requireActual<typeof import('../acceptance/backup-app')>(
      '../acceptance/backup-app',
    ).phoneFiles,
);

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

// Every other test has a stand-in for it (jest.setup.cjs).
const { isWelcomePassed, passWelcome } = jest.requireActual<
  typeof import('../../src/shell/welcome-mark')
>('../../src/shell/welcome-mark');

const apiUrlBefore = process.env.EXPO_PUBLIC_API_URL;

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers({ now: T });
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  resetPhones();
  resetPhone();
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
  await settle();
  const wrong = [...mistakes(), ...roomMistakes()];
  jest.restoreAllMocks();
  if (apiUrlBefore === undefined) delete process.env.EXPO_PUBLIC_API_URL;
  else process.env.EXPO_PUBLIC_API_URL = apiUrlBefore;
  await removePhones();
  await removeWorld();
  expect(wrong).toEqual([]);
});

/** What `ask` gives of the mark on `phone`. */
async function onPhone<T>(phone: Phone, ask: (on: Database) => Promise<T>) {
  const database = openNodeDatabase(phone.database);
  try {
    return await ask(database);
  } finally {
    await database.close();
  }
}

/** The app on `phone` gets the data of a phone on which "Continue" was tapped, where `isPassed`. */
const WAYS = {
  async 'an import'(phone: Phone, isPassed: boolean) {
    const other = newPhone();
    if (isPassed) await onPhone(other, passWelcome);
    const { file } = await exportFrom(other);
    await startOn(phone);
    await importFile(file);
  },
  async 'a move'(phone: Phone, isPassed: boolean) {
    const dana = await danasBundle({
      exporting: async (danas) => {
        if (isPassed) await onPhone(danas, passWelcome);
        return (await exportFrom(danas)).file;
      },
    });
    jest.mocked(Alert.alert).mockClear();
    await startOn(phone);
    await openMove();
    await pressInMove(SHOW);
    await until(() => qrCodes().length === 1, 'the QR code');
    await danaSendsData(dana);
    expect((await alertNumber(1))[0]).toBe(REPLACE);
    await pressAlertButton('Replace');
    await waitFor(() => expect(finishes()).toHaveLength(1));
  },
};

test.each([
  ['an import', true],
  ['an import', false],
  ['a move', true],
  ['a move', false],
] as const)(
  '%s leaves it to this phone whether its welcome page was passed: %s',
  async (way, isPassed) => {
    const phone = newPhone();
    if (isPassed) await onPhone(phone, passWelcome);
    await WAYS[way](phone, !isPassed);
    expect(await onPhone(phone, isWelcomePassed)).toBe(isPassed);
  },
);

test('whether the page was passed and the periods that the phone keeps say nothing of each other', async () => {
  const phone = newPhone();
  const periods = '{"kept":"by this phone"}';
  await onPhone(phone, async (database) => {
    (await phonePreferences(database)).write(periods);
    expect(await isWelcomePassed(database)).toBe(false);

    await passWelcome(database);
    expect(await isWelcomePassed(database)).toBe(true);
    expect((await phonePreferences(database)).read()).toBe(periods);
  });
});
