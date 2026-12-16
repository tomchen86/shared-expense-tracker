import { Alert } from 'react-native';
import {
  newPhone,
  readEveryByteOfFiles,
  removePhones,
  resetPhones,
  type Phone,
} from './backup-app';
import { expectCannotUse, expectReplace } from './backup-stored-json-file-app';
import {
  EVENT_IDS_OF_THE_APP,
  NOT_A_UUID,
  WITH_NUL,
  WITHOUT_NUL,
  theFile,
} from './backup-text-nul-app';
import { resetPhone } from './ledger-expense-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
} from './shell-appearance-app';

// Runs on Android, as backup-text-nul.test.tsx runs on iOS: no text of an export file holds
// NUL, or the file is not imported (BACKUP-64.1). Here every text of the file is read
// whole, what follows a NUL too (backup-app). No phone reads a text so, iOS or Android: the
// NUL is looked for among the bytes the file stores, so the rule holds wherever a reading
// stops, and a check that compares what was read with what is stored fails here.
// backup-text-nul-app has the cases.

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

// As in backup-store-android.test.tsx: Android draws its icons from a font.
jest.mock('expo-symbols', () => ({
  ...jest.requireActual('expo-symbols'),
  unstable_getMaterialSymbolSourceAsync: async (symbol: string) => ({
    uri: `material-symbol:${symbol}`,
  }),
}));

let phone: Phone;

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  resetPhones();
  resetPhone();
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
  readEveryByteOfFiles();
  phone = newPhone();
});

afterEach(async () => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  await removePhones();
});

test.each(WITH_NUL)(
  '[BACKUP-64.1] writes nothing and says the file cannot be used when %s, on a phone that reads the whole text',
  async (_name, file) => {
    await expectCannotUse(phone, file(await theFile()));
  },
);

test.each(WITHOUT_NUL)(
  '[BACKUP-64.1] asks to replace when %s, on a phone that reads the whole text',
  async (_name, file) => {
    await expectReplace(phone, await file());
  },
);

test.each(NOT_A_UUID)(
  '[BACKUP-65.1] writes nothing and says the file cannot be used when %s, on a phone that reads the whole text',
  async (_name, file) => {
    await expectCannotUse(phone, file(await theFile()));
  },
);

test.each(EVENT_IDS_OF_THE_APP)(
  '[BACKUP-65.1] asks to replace when %s, on a phone that reads the whole text',
  async (_name, file) => {
    await expectReplace(phone, await file());
  },
);
