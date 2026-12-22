import {
  GROUP_REFUSAL_STATUS,
  REFUSAL_STATUS,
  isGroupId,
  isNotificationSettings,
  type NotificationSettings,
} from '@shared-expense/domain/api';
import { Hono } from 'hono';
import type { ISql } from 'postgres';
import type { AppEnv } from '../app';
import { jsonOf } from './signed-requests';

const STATUS = {
  request: REFUSAL_STATUS.request,
  'not-a-member': GROUP_REFUSAL_STATUS['not-a-member'],
};

const refuse = (error: keyof typeof STATUS, headers?: HeadersInit) =>
  Response.json({ error }, { status: STATUS[error], headers });

// The settings can differ each time the same URL is asked.
const NO_STORE = { 'Cache-Control': 'no-store' };

/** A member phone's settings, as its row in the group has them, under their names on the wire. */
const settings = (sql: ISql) => sql`
  notify_join_requests AS "joinRequests", notify_expenses AS "newExpenses",
  notify_repayments AS "repayments"`;

/**
 * Stores all three settings, and resolves with them, or with nothing when the phone is no
 * member phone. It takes no lock but its row's: a move that finishes meanwhile hands over
 * what this stored, or has deleted the row (SHARING-458.1).
 */
export async function saveNotificationSettings(
  sql: ISql,
  groupId: string,
  deviceId: string,
  { joinRequests, newExpenses, repayments }: NotificationSettings,
): Promise<NotificationSettings | undefined> {
  const [stored] = await sql<NotificationSettings[]>`
    UPDATE group_members SET notify_join_requests = ${joinRequests},
      notify_expenses = ${newExpenses}, notify_repayments = ${repayments}
    WHERE group_id = ${groupId} AND device_id = ${deviceId}
    RETURNING ${settings(sql)}`;
  return stored;
}

/**
 * A member phone's own notification settings in a group (ADR-0077). The routes run after
 * signature verification, and each checks how its request is written before it looks up
 * the phone's membership (SHARING-456.1).
 */
export const notificationRoutes = new Hono<AppEnv>()
  .get('/groups/:groupId/notifications', async (c, next) => {
    // Hono brings a HEAD here as well. It has no route (SHARING-457.1).
    if (c.req.method !== 'GET') return next();
    const groupId = c.req.param('groupId');
    if (!isGroupId(groupId) || c.req.url.includes('?')) {
      return refuse('request', NO_STORE);
    }
    const { sql } = c.env;
    const [found] = await sql<NotificationSettings[]>`
      SELECT ${settings(sql)} FROM group_members
      WHERE group_id = ${groupId} AND device_id = ${c.var.deviceId}`;
    return found
      ? c.json(found, 200, NO_STORE)
      : refuse('not-a-member', NO_STORE);
  })
  .put('/groups/:groupId/notifications', async (c) => {
    const groupId = c.req.param('groupId');
    const change = jsonOf(new Uint8Array(await c.req.arrayBuffer()));
    if (
      !isGroupId(groupId) ||
      c.req.url.includes('?') ||
      !isNotificationSettings(change)
    ) {
      return refuse('request');
    }
    const stored = await saveNotificationSettings(
      c.env.sql,
      groupId,
      c.var.deviceId,
      change,
    );
    return stored ? c.json(stored) : refuse('not-a-member');
  });
