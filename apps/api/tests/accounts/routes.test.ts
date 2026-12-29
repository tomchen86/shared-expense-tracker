import { ACCOUNT_PATH } from '@shared-expense/domain/api';
import {
  DONE,
  SIGN_OUT,
  accountPhone,
  lists,
  logged,
  refusedFor,
  sendAs,
  signIn,
  signInOf,
  signInWithToken,
  signingKey,
  timesAsked,
  tokenOf,
  useAccountsApi,
} from '../acceptance/accounts-api';
import { sql } from '../acceptance/sharing-api';

useAccountsApi();

test('an account does not keep its phone from being deleted, and goes with it', async () => {
  const phone = await accountPhone();
  expect(await signIn(phone)).toEqual(DONE);

  const id = phone.deviceId;
  await sql()`DELETE FROM device_requests WHERE device_id = ${id}`;
  await sql()`DELETE FROM device_registrations WHERE device_id = ${id}`;
  await sql()`DELETE FROM devices WHERE id = ${id}`;

  expect(await signIn(await accountPhone())).toEqual(DONE);
});

test('of an error in the checks before the route, the log has only the code', async () => {
  const phone = await accountPhone();
  await sql()`
    ALTER TABLE device_requests ADD CONSTRAINT no_more CHECK (false) NOT VALID`;

  for (const request of [signInOf(phone), SIGN_OUT, { path: ACCOUNT_PATH }]) {
    expect((await sendAs(phone, request)).status).toBe(500);
  }
  expect(logged().split('\n')).toEqual(Array(3).fill('/account failed: 23514'));

  // On any other path the whole error is written down, as it always was.
  await sendAs(phone, { path: '/push-token' });
  expect(logged()).toContain('no_more');
});

test('a HEAD does not ask for the account: it has no route', async () => {
  const phone = await accountPhone();

  const { status } = await sendAs(phone, {
    method: 'HEAD',
    path: ACCOUNT_PATH,
  });

  expect(status).toBe(404);
});

test('a fourth part and an empty key ID are seen before the provider is asked', async () => {
  const phone = await accountPhone();

  for (const token of [
    `${tokenOf(phone)}.`,
    tokenOf(phone, { header: { kid: '' } }),
  ]) {
    expect(await signInWithToken(phone, token)).toEqual(refusedFor('token'));
  }
  expect(timesAsked()).toBe(0);
});

test('a listed key that cannot be read verifies nothing, and is no error', async () => {
  const key = signingKey();
  lists('apple', { ...key, listed: { ...key.listed, n: undefined } });

  expect(await signIn(await accountPhone())).toEqual(refusedFor('token'));
});
