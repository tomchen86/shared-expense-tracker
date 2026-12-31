import {
  ANOTHER_GROUP,
  MINUTE,
  OLD_PHONE,
  SECOND,
  listedKeys,
} from '../../../../packages/domain/tests/acceptance/accounts-proof-tokens';
import {
  BLAKE,
  CASEY,
  addGroup,
  answers,
  appleAnswers,
  checks,
  clockGoesOn,
  clockIs,
  endProofWorld,
  represents,
  sharesGroup,
  startProofWorld,
  taylorsPhone,
  timesAsked,
  works,
} from '../acceptance/accounts-proof-app';

// The check of a proof beyond the acceptance tests of docs/specs/accounts/spec.md: the ten minutes
// and the one minute to the millisecond, a phone that slept while it asked, and records with the
// same IDs that are not the ones it goes by. The phone and Apple are those of
// accounts-proof.test.ts.

jest.mock(
  'expo-secure-store',
  () =>
    jest
      .requireActual<typeof import('../acceptance/accounts-proof-app')>(
        '../acceptance/accounts-proof-app',
      )
      .secureStoreOfStartingPhone(),
  { virtual: true },
);
jest.mock(
  'expo-crypto',
  () =>
    jest.requireActual<typeof import('../acceptance/accounts-proof-app')>(
      '../acceptance/accounts-proof-app',
    ).randomSource,
  { virtual: true },
);
jest.mock('../../src/storage/expo', () => ({}));
jest.mock('../../src/storage/expo-files', () => ({}));

beforeEach(startProofWorld);
afterEach(endProofWorld);

test('uses keys for ten minutes from when they came, not from when it asked', async () => {
  const phone = await taylorsPhone();
  appleAnswers({ half: true, rest: 4 * SECOND });
  const check = checks(phone);
  await clockGoesOn(4 * SECOND);
  expect(await check).toBe('holds');
  const came = Date.now();
  appleAnswers('unreachable');

  await clockIs(came + 10 * MINUTE - 1);
  expect(await answers(phone)).toBe('holds');
  expect(timesAsked()).toBe(1);

  await clockIs(came + 10 * MINUTE);
  expect(await answers(phone)).toBe('unknown');
  expect(timesAsked()).toBe(2);
});

test('asks again a minute after it began to ask, not after it gave up', async () => {
  const phone = await taylorsPhone();
  const began = Date.now();
  appleAnswers('hang');
  const check = checks(phone);
  await clockGoesOn(5 * SECOND);
  expect(await check).toBe('unknown');
  appleAnswers(undefined);

  await clockIs(began + MINUTE - 1);
  expect(await answers(phone)).toBe('unknown');
  expect(timesAsked()).toBe(1);

  await clockIs(began + MINUTE);
  expect(await answers(phone)).toBe('holds');
  expect(timesAsked()).toBe(2);
});

test('waits for the request that is on its way also when the phone slept for minutes meanwhile', async () => {
  const phone = await taylorsPhone();
  appleAnswers({ half: true, rest: 2 * SECOND });
  const first = checks(phone);
  await works();
  jest.setSystemTime(Date.now() + 5 * MINUTE);
  const second = checks(phone);
  await clockGoesOn(2 * SECOND);

  expect([await first, await second]).toEqual(['holds', 'holds']);
  expect(timesAsked()).toBe(1);
});

test('has the keys of each provider apart, and asks each in its own minute', async () => {
  const { askForKeys, keptKeys } = (await taylorsPhone()).keys;

  expect(await askForKeys('apple')).toEqual(listedKeys('apple'));
  expect(keptKeys('google')).toBeUndefined();
  expect(await askForKeys('google')).toEqual(listedKeys('google'));
  expect(keptKeys('apple')).toEqual(listedKeys('apple'));
  expect(keptKeys('google')).toEqual(listedKeys('google'));
});

test('goes by no record that only has the ID of the right one', async () => {
  const phone = await taylorsPhone();
  await addGroup(phone, ANOTHER_GROUP, []);
  await sharesGroup(phone, ANOTHER_GROUP);

  // A phone's record, under the ID of Casey the member.
  await represents(phone, CASEY, BLAKE);
  expect(await answers(phone)).toBe('holds');

  // What another group says of the replaced phone, which stands for no one here any more.
  await represents(phone, OLD_PHONE, null);
  await represents(phone, OLD_PHONE, CASEY, { groupId: ANOTHER_GROUP });
  expect(await answers(phone)).toBe('fails');
});
