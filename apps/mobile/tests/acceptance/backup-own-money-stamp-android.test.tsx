import { Alert } from 'react-native';
import {
  newPhone,
  readFilesAsAndroidDoes,
  removePhones,
  resetPhones,
  type Phone,
} from './backup-app';
import { readings, rewriteStored, type Stored } from './backup-stored-json-app';
import {
  DINNERS_CREATION,
  OWN_STAMPS,
  expectCannotUse,
  expectReplace,
  taylorsFile,
  textIn,
} from './backup-stored-json-file-app';
import { resetPhone } from './ledger-expense-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
} from './shell-appearance-app';

// Runs on Android, as backup-own-money-stamp.test.tsx runs on iOS: a stamp recorded as a
// text of its own that is followed by NUL is no stamp on either phone (BACKUP-48.5,
// BACKUP-61.1). Here the phone reads every text of the file whole, what follows a NUL too,
// as expo-sqlite reads a TEXT column on Android (backup-app), so the text it reads is not
// JSON; an iPhone reads the same text up to the NUL, as a stamp.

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
  readFilesAsAndroidDoes();
  phone = newPhone();
});

afterEach(async () => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  await removePhones();
});

const AFTER_THE_STAMP: [name: string, after: string][] = [
  ['NUL', '\u0000'],
  ['NUL and x', '\u0000x'],
];

/** Writes `after` after the stamp, and expects the whole text, which Android reads, to be no JSON. */
function writeAfter(file: string, stored: Stored, after: string) {
  const written = textIn(file, stored);
  expect(JSON.parse(written)).toEqual({
    ms: expect.any(Number),
    counter: expect.any(Number),
    device: 'phone-a',
  });
  const edit = rewriteStored(file, stored, [], (text) => `${text}${after}`);
  expect(edit).toBe(`${written}${after}`);
  expect(readings(edit).json).toBe(false);
}

test.each(
  OWN_STAMPS.flatMap(([name, stored, written]) =>
    AFTER_THE_STAMP.map(
      ([what, after]) => [name, what, stored, written, after] as const,
    ),
  ),
)(
  '[BACKUP-61.1] writes nothing and says the file cannot be used when %s is the stamp followed by %s, on a phone that reads the whole text',
  async (_name, _what, stored, written, after) => {
    const file = await taylorsFile();
    expect(textIn(file, stored)).toBe(written);
    writeAfter(file, stored, after);

    await expectCannotUse(phone, file);
  },
);

test.each(AFTER_THE_STAMP)(
  "[BACKUP-48.5] writes nothing and says the file cannot be used when the creation stamp recorded beside Dinner's record is the stamp followed by %s, on a phone that reads the whole text",
  async (_what, after) => {
    const file = await taylorsFile();
    writeAfter(file, DINNERS_CREATION, after);

    await expectCannotUse(phone, file);
  },
);

test('[BACKUP-48.5] [BACKUP-61.1] asks to replace for the file as the app exported it, on a phone that reads the whole text', async () => {
  const file = await taylorsFile();
  for (const [, stored, written] of OWN_STAMPS)
    expect(textIn(file, stored)).toBe(written);

  await expectReplace(phone, file);
});
