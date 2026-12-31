import { fireEvent } from '@testing-library/react-native';
import { saveNote } from '../../src/accounts/noted-sign-in';
import {
  checkSignIn,
  signIn,
  signOut as signOutPhone,
} from '../../src/accounts/sign-in';
import { listGroups } from '../../src/groups';
import { inDeviceTurn } from '../../src/sharing/api-request';
import type { Database } from '../../src/storage';
import { shareGroup } from '../../src/sync';
import { subscribeToSyncEnds } from '../../src/sync/loop';
import { countLocalDataReplacement } from '../../src/sync/replacements';
import {
  CASEYS_PHONE,
  IN_USE,
  NO_SIGN_IN,
  SIGN_OUT,
  T,
  TAYLORS_APPLE,
  WENT_WRONG,
  accountIs,
  askToSignOut,
  askedFromNow,
  caseysFile,
  deviceIdOf,
  endAccountsWorld,
  expectOnlyTheSeed,
  keepAnswersBack,
  leavePage,
  nextSignInIsRefused,
  openPage,
  pageShows,
  question,
  rests,
  signInRequest,
  signOut,
  signOutButton,
  signedIn,
  startAccountsWorld,
  started,
  tapApple,
  taylorsPhone,
} from '../acceptance/accounts-app';
import { onNextSheet, sheets } from '../acceptance/accounts-apple-app';
import {
  alertsShown,
  importFile,
  pressAlertButton,
} from '../acceptance/backup-app';
import {
  addSecureStoreEntry,
  apiLosesNextAnswer,
  failSecureStoreWrites,
  holdSecureStoreReads,
  received,
  secureStoreWorks,
} from '../acceptance/sharing-app';
import { deviceOn, onPhone } from '../acceptance/sharing-transfer-app';
import { tapTab } from '../acceptance/shell-tabs-app';

// Signing in with Apple beyond the acceptance tests of docs/specs/accounts/spec.md: what is left
// of a sign-in once the API has answered, when the secure store fails just then, a sign-out that is
// confirmed while the page asks, a token written another way, local data that is replaced meanwhile,
// which answers of the API start a sync, and that what a sync goes by is noted before it. The app, Apple and the API are those of
// accounts-sign-in.test.tsx.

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

// What the secure store waits for before it notes that the API took a sign-in, and before it deletes
// a note: nothing, but for the test that holds these.
let mockNotesHeld: Promise<void> | undefined;

jest.mock(
  'expo-secure-store',
  () => {
    const { secureStore } = jest.requireActual<
      typeof import('../acceptance/sharing-app')
    >('../acceptance/sharing-app');
    return {
      ...secureStore,
      setItemAsync: async (key: string, value: string, options?: object) => {
        if (value.includes('"taken":true')) await mockNotesHeld;
        return secureStore.setItemAsync(key, value, options);
      },
      deleteItemAsync: async (key: string, options?: object) => {
        await mockNotesHeld;
        return secureStore.deleteItemAsync(key, options);
      },
    };
  },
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

// The system's notifications (sharing-push-app): they are not allowed.
jest.mock(
  '../../src/sharing/push',
  () =>
    jest.requireActual<typeof import('../acceptance/sharing-push-app')>(
      '../acceptance/sharing-push-app',
    ).pushStandIn,
);

// Apple's button and sheet (accounts-apple-app).
jest.mock(
  '../../src/accounts/apple',
  () =>
    jest.requireActual<typeof import('../acceptance/accounts-apple-app')>(
      '../acceptance/accounts-apple-app',
    ).appleStandIn,
);

beforeEach(startAccountsWorld);
afterEach(endAccountsWorld);

test('a sign-in that the next tap finds taken is not sent again after a sign-out on the same page', async () => {
  await started();
  await openPage();
  apiLosesNextAnswer(signInRequest);
  await tapApple();
  await tapApple();
  expect(pageShows()).toBe('in');
  expect(sheets()).toHaveLength(1);
  await signOut();
  expect(pageShows()).toBe('out');

  await tapApple();

  expect(sheets()).toHaveLength(2);
  expect(pageShows()).toBe('in');
});

test('a sign-in that was taken, but could not be marked so, is found by the next tap', async () => {
  await started();
  await openPage();
  const answer = keepAnswersBack(signInRequest);
  await tapApple();
  failSecureStoreWrites();
  await answer();
  await rests();
  expect(alertsShown()).toEqual([[NO_SIGN_IN, WENT_WRONG]]);
  expect(pageShows()).toBe('out');
  await pressAlertButton('OK');

  secureStoreWorks();
  const asked = askedFromNow();
  await tapApple();

  expect(asked()).toEqual(['GET']);
  expect(sheets()).toHaveLength(1);
  expect(pageShows()).toBe('in');
});

test('a refusal says why also when the noted sign-in cannot be deleted, which goes when the page opens again', async () => {
  const { deviceId } = await started();
  await openPage();
  nextSignInIsRefused('in-use');
  const answer = keepAnswersBack(signInRequest);
  await tapApple();
  failSecureStoreWrites();
  await answer();
  await rests();

  expect(alertsShown()).toEqual([[NO_SIGN_IN, IN_USE]]);
  expect(pageShows()).toBe('out');

  secureStoreWorks();
  await leavePage();
  await openPage();

  expect(pageShows()).toBe('out');
  expectOnlyTheSeed(deviceId);
});

test('a sign-out confirmed just as the page begins its question is sent after it, and no other can be asked for meanwhile', async () => {
  await signedIn();
  const answer = keepAnswersBack(question);
  const secureStoreAnswers = holdSecureStoreReads();
  await openPage();
  await askToSignOut();
  const asked = askedFromNow();
  secureStoreAnswers();
  await rests();
  expect(asked()).toEqual(['GET']);

  await pressAlertButton(SIGN_OUT);
  await rests();
  expect(pageShows()).toBe('in, dimmed, busy');
  const alerts = alertsShown().length;
  await fireEvent.press(signOutButton()!);
  expect(alertsShown()).toHaveLength(alerts);
  await answer();
  await rests();

  expect(asked()).toEqual(['GET', 'DELETE']);
  expect(pageShows()).toBe('out');
  expect(alertsShown()).toHaveLength(alerts);
});

test('a token in base64 instead of base64url is not sent, though it can be read', async () => {
  const { deviceId } = await started();
  await openPage();
  let sent = '';
  onNextSheet((sheet) =>
    sheet.signIn({
      claims: { nobodyKnows: '~~~???' },
      token: (right) =>
        (sent = right.replaceAll('-', '+').replaceAll('_', '/')),
    }),
  );
  const asked = askedFromNow();

  await tapApple();

  expect(sent.split('.')[1]).toMatch(/[+/]/);
  expect(asked()).toEqual(['GET']);
  expect(alertsShown()).toEqual([[NO_SIGN_IN, WENT_WRONG]]);
  expectOnlyTheSeed(deviceId);
});

test("a sign-in that is still under way after an import is the only one, and says nothing of the new data's phone", async () => {
  const casey = await caseysFile();
  await started();
  await openPage();
  const answer = keepAnswersBack(signInRequest);
  await tapApple();
  await leavePage();
  await importFile(casey.file);
  await tapTab('Settings');
  await openPage();
  expect(pageShows()).toBe('out, dimmed, busy');

  await answer();
  await rests();

  expect(pageShows()).toBe('out');
});

test('makes no device identity for local data that was replaced while it waited', async () => {
  const phone = await taylorsPhone({ registered: false });

  await onPhone(phone, async (database) => {
    const replacing = inDeviceTurn(async () =>
      countLocalDataReplacement(database),
    );
    const signingIn = signIn(database, { left: new AbortController().signal });
    await replacing;

    await expect(signingIn).rejects.toThrow('The local data was replaced');
  });

  expect(await deviceOn(phone)).toBeUndefined();
});

test.each([
  ['syncs the shared ledger', 'had taken', true, false],
  ['starts no sync', 'never took', false, false],
  [
    'starts no sync',
    'had taken, on a phone with other data by now',
    true,
    true,
  ],
])(
  '%s when the API has no account for a sign-in that it %s',
  async (what, _, taken, replaced) => {
    const phone = await taylorsPhone();
    const deviceId = await deviceIdOf(phone);
    await onPhone(phone, async (database) => {
      const [{ id: groupId }] = await listGroups(database);
      await shareGroup(database, { groupId, device: deviceId });
      const note = { subject: TAYLORS_APPLE, signedInAtMs: T, taken };
      await saveNote(deviceId, { provider: 'apple', ...note });
      const answer = keepAnswersBack(question);
      const asking = checkSignIn(database, deviceId);
      await rests();
      // As an import does of a file from when this phone had another device ID.
      if (replaced) {
        addSecureStoreEntry(`device-seed.${CASEYS_PHONE}`, 'a1'.repeat(32));
        await database.run('UPDATE device_identity SET deviceId = ?', [
          CASEYS_PHONE,
        ]);
      }
      await answer();
      await asking;
      await rests();

      expect(
        received().some(({ path }) => path.startsWith(`/groups/${groupId}`)),
      ).toBe(what.startsWith('syncs'));
    });
  },
);

test.each<{
  what: string;
  /** What is noted before: a sign-in, and whether the API took it. */
  noted?: { taken: boolean };
  /** Whether the API has that sign-in. */
  known?: boolean;
  does: (database: Database, deviceId: string) => Promise<unknown>;
  answered: string;
}>([
  {
    what: 'a sign-in',
    does: (database) =>
      signIn(database, { left: new AbortController().signal }),
    answered: 'PUT',
  },
  {
    what: 'the answer that the API took a sign-in',
    noted: { taken: false },
    known: true,
    does: checkSignIn,
    answered: 'GET',
  },
  {
    what: 'the answer that the API has it no more',
    noted: { taken: true },
    does: checkSignIn,
    answered: 'GET',
  },
  {
    what: 'a sign-out',
    noted: { taken: true },
    known: true,
    does: signOutPhone,
    answered: 'DELETE',
  },
])(
  '$what syncs the shared ledger once, and only when the phone has noted it',
  async ({ noted, known, does, answered }) => {
    const phone = await taylorsPhone();
    const deviceId = await deviceIdOf(phone);
    await onPhone(phone, async (database) => {
      const [{ id: groupId }] = await listGroups(database);
      await shareGroup(database, { groupId, device: deviceId });
      const note = { subject: TAYLORS_APPLE, signedInAtMs: T };
      if (noted)
        await saveNote(deviceId, { provider: 'apple', ...note, ...noted });
      if (known) accountIs(deviceId, note);
      let synced = 0;
      const stop = subscribeToSyncEnds(database, () => (synced += 1));
      let secureStoreGoesOn = () => {};
      mockNotesHeld = new Promise((resolve) => (secureStoreGoesOn = resolve));

      const doing = does(database, deviceId);
      await rests();
      expect(received().map(({ method }) => method)).toContain(answered);
      expect(
        received().some(({ path }) => path.startsWith(`/groups/${groupId}`)),
      ).toBe(false);

      secureStoreGoesOn();
      await doing;
      await rests();
      expect(synced).toBe(1);
      stop();
    });
  },
);

test('a sign-out sends nothing when the API says, while the alert is open, that nobody is signed in', async () => {
  const { deviceId } = await signedIn();
  const answer = keepAnswersBack(question);
  const secureStoreAnswers = holdSecureStoreReads();
  await openPage();
  await askToSignOut();
  accountIs(deviceId, null);
  const asked = askedFromNow();
  secureStoreAnswers();
  await rests();
  await answer();
  await rests();
  expect(pageShows()).toBe('out');

  await pressAlertButton(SIGN_OUT);
  await rests();

  expect(asked()).toEqual(['GET']);
  expect(pageShows()).toBe('out');
  expect(alertsShown()).toHaveLength(1);
});
