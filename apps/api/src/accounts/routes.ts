import {
  ACCOUNT_PATH,
  ACCOUNT_REFUSAL_STATUS,
  isSignInRequest,
  type AccountRefusal,
  type AccountResponse,
  type Provider,
} from '@shared-expense/domain/api';
import { Hono } from 'hono';
import type { AppEnv } from '../app';
import type { Sql } from '../database/connect';
import { lockKey } from '../sharing/devices';
import { jsonOf } from '../sharing/signed-requests';
import { provenSignIn, type SignIn } from './token';

const ACCOUNT_LOCKS = 7;
const PHONE_LOCKS = 8;

const refuse = (error: AccountRefusal['error']) =>
  Response.json({ error }, { status: ACCOUNT_REFUSAL_STATUS[error] });

/**
 * Links the account to the phone, or resolves with the reason it refuses (ACCOUNTS-4.1
 * to 9.1). The sign-ins of one account take turns, and so do those of one phone, also
 * when there is no record yet; each reads the records only once it is its turn.
 */
function link(
  sql: Sql,
  deviceId: string,
  { provider, subject, signedInAtMs }: SignIn,
) {
  return sql.begin('isolation level read committed', async (tx) => {
    await tx`SELECT pg_advisory_xact_lock(${ACCOUNT_LOCKS}, hashtext(${`${provider} ${subject}`}))`;
    await tx`SELECT pg_advisory_xact_lock(${PHONE_LOCKS}, ${lockKey(deviceId)})`;
    // The account's record and the phone's, which can be the same one.
    const records = await tx<{ device_id: string; signed_in_at_ms: string }[]>`
      SELECT device_id, signed_in_at_ms FROM accounts
      WHERE (provider = ${provider} AND subject = ${subject}) OR device_id = ${deviceId}`;
    if (records.some((one) => Number(one.signed_in_at_ms) > signedInAtMs)) {
      return 'token';
    }
    if (records.some((one) => one.device_id !== deviceId)) return 'in-use';
    // A phone has one record. Whatever account it named, it names this one now, so a
    // sign-out that waits for it finds it still.
    await tx`
      INSERT INTO accounts (provider, subject, device_id, signed_in_at_ms)
      VALUES (${provider}, ${subject}, ${deviceId}, ${signedInAtMs})
      ON CONFLICT (device_id) DO UPDATE SET provider = excluded.provider,
        subject = excluded.subject, signed_in_at_ms = excluded.signed_in_at_ms`;
  });
}

/**
 * The account a phone is linked to (ADR-0101). The routes run after signature
 * verification, for the phone that signed the request.
 */
export const accountRoutes = new Hono<AppEnv>()
  .put(ACCOUNT_PATH, async (c) => {
    const request = jsonOf(new Uint8Array(await c.req.arrayBuffer()));
    if (c.req.url.includes('?') || !isSignInRequest(request)) {
      return refuse('request');
    }
    const signIn = await provenSignIn(c.env, c.var, request);
    if (typeof signIn === 'string') return refuse(signIn);
    const refusal = await link(c.env.sql, c.var.deviceId, signIn);
    return refusal ? refuse(refusal) : c.json({});
  })
  .delete(ACCOUNT_PATH, async (c) => {
    const body = await c.req.arrayBuffer();
    if (c.req.url.includes('?') || body.byteLength > 0) {
      return refuse('request');
    }
    await c.env.sql`DELETE FROM accounts WHERE device_id = ${c.var.deviceId}`;
    return c.json({});
  })
  .get(ACCOUNT_PATH, async (c, next) => {
    // Hono brings a HEAD here as well. It has no route.
    if (c.req.method !== 'GET') return next();
    if (c.req.url.includes('?')) return refuse('request');
    const [record] = await c.env.sql<
      { provider: Provider; signed_in_at_ms: string }[]
    >`
      SELECT provider, signed_in_at_ms FROM accounts
      WHERE device_id = ${c.var.deviceId}`;
    const answer: AccountResponse = {
      account: record
        ? {
            provider: record.provider,
            signedInAtMs: Number(record.signed_in_at_ms),
          }
        : null,
    };
    // The answer can differ each time the phone asks.
    return c.json(answer, 200, { 'Cache-Control': 'no-store' });
  });
