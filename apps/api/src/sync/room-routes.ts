import {
  GROUP_REFUSAL_STATUS,
  JOIN_DECISION_REFUSAL_STATUS,
  JOIN_REQUEST_REFUSAL_STATUS,
  isGroupId,
  isInviteCode,
} from '@shared-expense/domain/api';
import { Hono, type Context } from 'hono';
import type { AppEnv } from '../app';

// The routes on which a phone connects to a group's room (ADR-0052): a member device on
// the group's path (SYNC-360.2), a device with a request on its invite's (SHARING-390.2).
// Each decides who may connect, and hands the upgrade to the room, which asks the
// database nothing afterwards.

const STATUS = {
  ...GROUP_REFUSAL_STATUS,
  ...JOIN_REQUEST_REFUSAL_STATUS,
  'no-request': JOIN_DECISION_REFUSAL_STATUS['no-request'],
};

type Refusal = { error: keyof typeof STATUS };

const refuse = (refusal: Refusal) =>
  Response.json(refusal, {
    status: STATUS[refusal.error],
    headers: { 'Cache-Control': 'no-store' },
  });

/** Whether the request is a WebSocket upgrade with no query (SYNC-360.2, SHARING-390.2). */
const upgradeWithNoQuery = (c: Context<AppEnv>) =>
  !c.req.url.includes('?') &&
  c.req.header('upgrade')?.toLowerCase() === 'websocket';

export const roomRoutes = new Hono<AppEnv>()
  .get('/groups/:groupId/socket', async (c, next) => {
    // Hono brings a HEAD here as well. It connects nothing, so it goes on like a request
    // for a path with no route.
    if (c.req.method !== 'GET') return next();
    const groupId = c.req.param('groupId');
    if (!isGroupId(groupId) || !upgradeWithNoQuery(c)) {
      return refuse({ error: 'request' });
    }
    const deviceId = c.var.deviceId;
    // A group that needs a new key takes its member devices' connections all the same.
    const [member] = await c.env.sql`
      SELECT 1 FROM group_members
      WHERE group_id = ${groupId} AND device_id = ${deviceId}`;
    if (!member) return refuse({ error: 'not-a-member' });
    return c.env.rooms.joinGroup(
      groupId,
      { kind: 'member', deviceId },
      c.req.raw,
    );
  })
  .get('/invites/:code/socket', async (c, next) => {
    if (c.req.method !== 'GET') return next();
    const code = c.req.param('code');
    if (!isInviteCode(code) || !upgradeWithNoQuery(c)) {
      return refuse({ error: 'request' });
    }
    const deviceId = c.var.deviceId;
    const [invite] = await c.env.sql<
      { group_id: string; member: boolean; asked: boolean }[]
    >`
      SELECT i.group_id,
        EXISTS (
          SELECT FROM group_members m
          WHERE m.group_id = i.group_id AND m.device_id = ${deviceId}
        ) AS member,
        EXISTS (
          SELECT FROM invite_join_requests r
          WHERE r.code = i.code AND r.device_id = ${deviceId}
        ) AS asked
      FROM group_invites i
      WHERE i.code = ${code} AND i.card IS NOT NULL
        AND i.expires_at_ms > ${c.env.now()}`;
    if (!invite) return refuse({ error: 'no-invite' });
    if (invite.member) return refuse({ error: 'already-a-member' });
    if (!invite.asked) return refuse({ error: 'no-request' });
    return c.env.rooms.joinGroup(
      invite.group_id,
      { kind: 'applicant', deviceId, code },
      c.req.raw,
    );
  });
