import * as fs from 'node:fs';
import {
  accountRow,
  caseysFile,
  deviceIdOf,
  endAccountsWorld,
  leavePage,
  openPage,
  pageShows,
  rests,
  secretsOf,
  signIn,
  signOut,
  startAccountsWorld,
  started,
  taylorsPhone,
} from './accounts-app';
import {
  CASEYS_APPLE,
  TAYLORS_APPLE,
  onNextSheet,
  sheets,
} from './accounts-apple-app';
import { dataIn, exportData, importFile, startOn } from './backup-app';
import { tapTab } from './shell-tabs-app';

// Runs on iOS. A sign-in and the export file (BACKUP-132.2, 133.1), with accounts-app: the
// file of a phone without a shared ledger says nothing of it, and an import changes nothing
// about it. What the file of a phone with one says is in sync-sign-in.test.tsx.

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

// The language selected for the app is the phone's, as in interface-language-choice.test.tsx.
jest.mock('../../src/ui/i18n/system-locales', () => {
  const phone = () =>
    jest.requireActual<typeof import('./ledger-expense-app')>(
      './ledger-expense-app',
    );
  return {
    androidLocaleSettings: () => null,
    chosenAppLanguage: () => phone().appLanguage(),
    chooseAppLanguage: (language: string | null) =>
      phone().setAppLanguage(language),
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

// The system's notifications (sharing-push-app): they are not allowed.
jest.mock(
  '../../src/sharing/push',
  () =>
    jest.requireActual<typeof import('./sharing-push-app')>(
      './sharing-push-app',
    ).pushStandIn,
);

// Apple's button and sheet (accounts-apple-app).
jest.mock(
  '../../src/accounts/apple',
  () =>
    jest.requireActual<typeof import('./accounts-apple-app')>(
      './accounts-apple-app',
    ).appleStandIn,
);

beforeEach(startAccountsWorld);
afterEach(endAccountsWorld);

/** Imports `file` from Settings, and goes back there. */
async function imports(file: string) {
  await importFile(file);
  await tapTab('Settings');
  await rests();
}

test('[BACKUP-132.2] the export file of a phone without a shared ledger is, signed in, the one it writes signed out', async () => {
  await started();
  const before = await exportData();

  await signIn();
  await leavePage();
  const after = await exportData();

  const withoutTheTime = (file: string) => {
    const { _export, ...tables } = dataIn(file);
    expect(_export).toHaveLength(1);
    return tables;
  };
  expect(withoutTheTime(after.copy)).toEqual(withoutTheTime(before.copy));
  const { token, nonce } = sheets()[0];
  const bytes = fs.readFileSync(after.copy);
  expect(
    Object.entries({ ...secretsOf(token!, nonce), sub: TAYLORS_APPLE })
      .filter(([, secret]) => bytes.includes(secret))
      .map(([name]) => name),
  ).toEqual([]);
});

test("[BACKUP-133.1] the file of another phone that is signed in is not this one's sign-in", async () => {
  const casey = await caseysFile(async () => {
    onNextSheet((sheet) => sheet.signIn({ sub: CASEYS_APPLE }));
    await signIn();
    await leavePage();
  });
  const it = await started();
  await signIn();
  await leavePage();
  expect(accountRow()).toBe('Account, Apple');

  await imports(casey.file);

  expect(await deviceIdOf(it.phone)).toBe(casey.deviceId);
  expect(accountRow()).toBe('Account, Not Signed In');
  await openPage();
  expect(pageShows()).toBe('out');
});

test("[BACKUP-133.1] the phone's own file leaves it signed in, or signed out, as it is", async () => {
  await started();
  const { copy: a } = await exportData();
  await signIn();
  await leavePage();
  const { copy: b } = await exportData();

  await imports(a);

  expect(accountRow()).toBe('Account, Apple');

  await openPage();
  await signOut();
  await leavePage();
  await imports(b);

  expect(accountRow()).toBe('Account, Not Signed In');
});

test('[BACKUP-133.1] a file from before the phone had a device identity signs it out, and one from after it in again', async () => {
  await startOn(await taylorsPhone({ registered: false }));
  const { copy: a } = await exportData();
  await signIn();
  await leavePage();
  const { copy: b } = await exportData();
  expect(accountRow()).toBe('Account, Apple');

  await imports(a);

  expect(accountRow()).toBe('Account, Not Signed In');

  await imports(b);

  expect(accountRow()).toBe('Account, Apple');
});
