import {
  expectRefused,
  registered,
  send,
  signedBy,
  sql,
  type Answer,
} from '../acceptance/sharing-api';
import {
  CASEY_TOKEN,
  DANA_TOKEN,
  TAYLOR_TOKEN,
  handToken,
  hasToken,
  tokenRequest,
} from '../acceptance/sharing-push-api';
import { callOn, ownServer, useSyncApi } from '../acceptance/sync-api';

useSyncApi();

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
  const a = await ownServer();
  const b = await ownServer();
  await hasToken(first, CASEY_TOKEN);
  await hasToken(second, DANA_TOKEN);
  const swap = await Promise.all([
    callOn(a, first, tokenRequest({ token: DANA_TOKEN })),
    callOn(b, second, tokenRequest({ token: CASEY_TOKEN })),
  ]);
  expect(swap.map((answer) => answer.status)).toEqual([200, 200]);
  expect(await bindings()).toEqual(
    expect.arrayContaining([
      { device_id: first.deviceId, token: DANA_TOKEN },
      { device_id: second.deviceId, token: CASEY_TOKEN },
    ]),
  );
  // Hold the first insert after it has checked for the new token. The second
  // phone must wait before that check. Without serialization both reach the
  // trigger, then one insert violates the unique constraint.
  await sql()`
    CREATE FUNCTION pause_claim() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      PERFORM pg_advisory_xact_lock_shared(440);
      RETURN NEW;
    END $$`;
  await sql()`CREATE TRIGGER pause_claim BEFORE INSERT ON push_tokens
    FOR EACH ROW EXECUTE FUNCTION pause_claim()`;
  let claims: Promise<Answer[]> | undefined;
  await sql().begin('isolation level read committed', async (holder) => {
    await holder`SELECT pg_advisory_xact_lock(440)`;
    const input = tokenRequest({ token: TAYLOR_TOKEN });
    claims = Promise.all([callOn(a, first, input), callOn(b, second, input)]);
    const deadline = Date.now() + 5_000;
    while (Date.now() < deadline) {
      const waiting = await sql()`
        SELECT DISTINCT pid FROM pg_locks JOIN pg_stat_activity USING (pid)
        WHERE datname = current_database() AND NOT granted AND locktype = 'advisory'`;
      if (waiting.length === 2) return;
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    throw new Error('The two claims never overlapped');
  });
  expect((await claims)?.map((answer) => answer.status)).toEqual([200, 200]);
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
