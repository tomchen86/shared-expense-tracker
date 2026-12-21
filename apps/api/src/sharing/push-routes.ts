import { Hono } from 'hono';
import type { AppEnv } from '../app';
import { lockKey } from './devices';
import type { PushRecipient } from './push';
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
    !('token' in body) ||
    typeof body.token !== 'string' ||
    !TOKEN.test(body.token) ||
    ('language' in body && body.language !== 'zh-Hant') ||
    Object.keys(body).some((key) => key !== 'token' && key !== 'language')
  ) {
    return c.json({ error: 'request' }, 400);
  }

  const { token } = body;
  const language = 'language' in body ? 'zh-Hant' : 'en';
  const { deviceId } = c.var;
  await c.env.sql.begin('isolation level read committed', async (tx) => {
    // Serialize claims on either key even when no row exists yet. Two phones
    // swapping tokens take the existing rows in the same order.
    await tx`SELECT pg_advisory_xact_lock(${PUSH_DEVICE_LOCKS}, ${lockKey(deviceId)})`;
    await tx`SELECT pg_advisory_xact_lock(${PUSH_TOKEN_LOCKS}, hashtext(${token}))`;
    const rows = await tx<PushRecipient[]>`
      SELECT device_id, token, language FROM push_tokens
      WHERE device_id = ${deviceId} OR token = ${token}
      ORDER BY device_id FOR UPDATE`;
    const same = rows.find(
      (row) => row.device_id === deviceId && row.token === token,
    );
    if (same) {
      if (same.language !== language)
        await tx`UPDATE push_tokens SET language = ${language} WHERE device_id = ${deviceId}`;
      return;
    }
    // Deleting the old bindings also deletes exactly their tickets.
    await tx`DELETE FROM push_tokens WHERE device_id = ${deviceId} OR token = ${token}`;
    await tx`INSERT INTO push_tokens (device_id, token, language)
      VALUES (${deviceId}, ${token}, ${language})`;
  });
  return c.json({});
});
