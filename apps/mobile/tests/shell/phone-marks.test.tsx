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

// The files that keep whether the welcome page was passed and what is done of the setup for recording
// payments, on phones whose data an import or a move replaces: they are the phone's own, so neither
// brings them along or takes them away. No screen shows the welcome page's after a move, since the data
// that came has a name and the page welcomes nobody then. And what the setup's need besides: they can
// be taken away again, and the app hears of it when the phone cannot read or save one.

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

// Every other test has a stand-in for them (jest.setup.cjs), but for shell-recording-marks.test.tsx.
const { isWelcomePassed, passWelcome } = jest.requireActual<
  typeof import('../../src/shell/welcome-mark')
>('../../src/shell/welcome-mark');
const { isMarked, keepMark } = jest.requireActual<
  typeof import('../../src/ledger/recording-marks')
>('../../src/ledger/recording-marks');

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

/** What `ask` gives on `phone`, as an app that has just been launched there. */
async function onPhone<T>(phone: Phone, ask: (on: Database) => Promise<T>) {
  const database = openNodeDatabase(phone.database);
  try {
    return await ask(database);
  } finally {
    await database.close();
  }
}

/** Every mark, by whether it is set. */
const marksOn = (phone: Phone) =>
  onPhone(phone, async (database) => ({
    welcome: await isWelcomePassed(database),
    shortcutRan: await isMarked(database, 'shortcutRan'),
    paymentCameIn: await isMarked(database, 'paymentCameIn'),
  }));

const setAll = (phone: Phone) =>
  onPhone(phone, async (database) => {
    await passWelcome(database);
    await keepMark(database, 'shortcutRan', true);
    await keepMark(database, 'paymentCameIn', true);
  });

/** The app on `phone` gets the data of a phone on which every mark is set, where `areSet`. */
const WAYS = {
  async 'an import'(phone: Phone, areSet: boolean) {
    const other = newPhone();
    if (areSet) await setAll(other);
    const { file } = await exportFrom(other);
    await startOn(phone);
    await importFile(file);
  },
  async 'a move'(phone: Phone, areSet: boolean) {
    const dana = await danasBundle({
      exporting: async (danas) => {
        if (areSet) await setAll(danas);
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
  '%s leaves the marks to this phone, whether they are set: %s',
  async (way, areSet) => {
    const phone = newPhone();
    if (areSet) await setAll(phone);
    await WAYS[way](phone, !areSet);
    expect(await marksOn(phone)).toEqual({
      welcome: areSet,
      shortcutRan: areSet,
      paymentCameIn: areSet,
    });
  },
);

test('a mark of the setup lasts over a launch until it is taken away, and takes no other with it', async () => {
  const phone = newPhone();
  const keep = (...[mark, isSet]: [Parameters<typeof isMarked>[1], boolean]) =>
    onPhone(phone, (database) => keepMark(database, mark, isSet));

  await keep('shortcutRan', false);
  expect(await marksOn(phone)).toEqual({
    welcome: false,
    shortcutRan: false,
    paymentCameIn: false,
  });
  await keep('paymentCameIn', true);
  await keep('shortcutRan', true);
  await keep('shortcutRan', true);
  expect(await marksOn(phone)).toEqual({
    welcome: false,
    shortcutRan: true,
    paymentCameIn: true,
  });
  await keep('shortcutRan', false);
  expect(await marksOn(phone)).toEqual({
    welcome: false,
    shortcutRan: false,
    paymentCameIn: true,
  });
});

test('the app hears of it when the phone can neither read nor save a mark of the setup', async () => {
  // It has no file, so there is no folder either.
  const database = openNodeDatabase(':memory:');
  await expect(isMarked(database, 'paymentCameIn')).rejects.toThrow();
  await expect(keepMark(database, 'paymentCameIn', true)).rejects.toThrow();
  await expect(keepMark(database, 'shortcutRan', false)).rejects.toThrow();
  await database.close();
});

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
