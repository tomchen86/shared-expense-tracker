import {
  expectRefused,
  registered,
  send,
  signedBy,
  sql,
  useSharingApi,
} from '../acceptance/sharing-api';
import {
  CASEY_TOKEN,
  DANA_TOKEN,
  TAYLOR_TOKEN,
  handToken,
  hasToken,
  tokenRequest,
} from '../acceptance/sharing-push-api';

useSharingApi();

const bindings = () => sql()`SELECT device_id, token FROM push_tokens`;

test('a token is bound to the signer, and a replay cannot reclaim it', async () => {
  const first = await registered();
  const second = await registered();
  const signed = signedBy(first, tokenRequest({ token: CASEY_TOKEN }));
  expectRefused(await send({ ...signed, headers: {} }), { error: 'signature' });
  expect(await bindings()).toHaveLength(0);
  expect((await send(signed)).status).toBe(200);
  await hasToken(second, CASEY_TOKEN);
  expectRefused(await send(signed), { error: 'replayed' });
  expect(await bindings()).toEqual([
    { device_id: second.deviceId, token: CASEY_TOKEN },
  ]);
});

test('two phones can swap tokens or claim the same token concurrently', async () => {
  const first = await registered();
  const second = await registered();
  await hasToken(first, CASEY_TOKEN);
  await hasToken(second, DANA_TOKEN);
  await Promise.all([
    hasToken(first, DANA_TOKEN),
    hasToken(second, CASEY_TOKEN),
  ]);
  expect(await bindings()).toEqual(
    expect.arrayContaining([
      { device_id: first.deviceId, token: DANA_TOKEN },
      { device_id: second.deviceId, token: CASEY_TOKEN },
    ]),
  );
  await Promise.all([
    hasToken(first, TAYLOR_TOKEN),
    hasToken(second, TAYLOR_TOKEN),
  ]);
  const rows = await bindings();
  expect(rows).toHaveLength(1);
  expect(rows[0].token).toBe(TAYLOR_TOKEN);
  expect([first.deviceId, second.deviceId]).toContain(rows[0].device_id);
});

test('a hand-over beyond the device limit cannot replace a token', async () => {
  const phone = await registered();
  // The registration was the first of sixty requests in this minute.
  for (let i = 0; i < 59; i++) {
    await hasToken(phone, i % 2 ? DANA_TOKEN : CASEY_TOKEN);
  }
  expectRefused(await handToken(phone, TAYLOR_TOKEN), {
    error: 'too-many-requests',
    retryAfterMs: 60_000,
  });
  expect(await bindings()).toEqual([
    { device_id: phone.deviceId, token: CASEY_TOKEN },
  ]);
});
