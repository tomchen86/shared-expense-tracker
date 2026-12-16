import { Hono } from 'hono';
import type { AppEnv } from '../app';
import { lockKey } from './devices';
import { jsonOf } from './signed-requests';

const PUSH_DEVICE_LOCKS = 5;
const PUSH_TOKEN_LOCKS = 6;

// Visible ASCII except the two brackets.
const TOKEN = /^ExponentPushToken\[[\x21-\x5a\x5c\x5e-\x7e]{1,200}\]$/u;

export const pushRoutes = new Hono<AppEnv>().put('/push-token', async (c) => {
  const body = jsonOf(new Uint8Array(await c.req.arrayBuffer()));
  if (
    c.req.url.includes('?') ||
    typeof body !== 'object' ||
    body === null ||
    Object.keys(body).length !== 1 ||
    !('token' in body) ||
    typeof body.token !== 'string' ||
    !TOKEN.test(body.token)
  ) {
    return c.json({ error: 'request' }, 400);
  }

  const { token } = body;
  const { deviceId } = c.var;
  await c.env.sql.begin('isolation level read committed', async (tx) => {
    // Serialize claims on either key even when no row exists yet. Two phones
    // swapping tokens take the existing rows in the same order.
    await tx`SELECT pg_advisory_xact_lock(${PUSH_DEVICE_LOCKS}, ${lockKey(deviceId)})`;
    await tx`SELECT pg_advisory_xact_lock(${PUSH_TOKEN_LOCKS}, hashtext(${token}))`;
    const rows = await tx<{ device_id: string; token: string }[]>`
      SELECT device_id, token FROM push_tokens
      WHERE device_id = ${deviceId} OR token = ${token}
      ORDER BY device_id FOR UPDATE`;
    if (rows.some((row) => row.device_id === deviceId && row.token === token))
      return;
    // Deleting the old bindings also deletes exactly their tickets.
    await tx`DELETE FROM push_tokens WHERE device_id = ${deviceId} OR token = ${token}`;
    await tx`INSERT INTO push_tokens (device_id, token) VALUES (${deviceId}, ${token})`;
  });
  return c.json({});
});
