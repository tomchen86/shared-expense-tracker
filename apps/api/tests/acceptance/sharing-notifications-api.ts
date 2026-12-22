import type { Phone, RequestInput } from './sharing-api';
import { call } from './sync-api';

// The notification settings of a member phone in a group (ADR-0077), in the world of the
// sync tests. The path, the bodies and the answers are put together here as
// docs/specs/sharing/spec.md words them.

export interface Settings {
  joinRequests: boolean;
  newExpenses: boolean;
  repayments: boolean;
}

/** The settings of a member phone that has changed none (SHARING-453.1). */
export const UNCHANGED: Settings = {
  joinRequests: true,
  newExpenses: false,
  repayments: true,
};

/** Every setting the other way round: a phone that has these has kept none of what it starts with. */
export const OPPOSITE: Settings = {
  joinRequests: false,
  newExpenses: true,
  repayments: false,
};

export const notificationsPath = (groupId: string, query = '') =>
  `/groups/${groupId}/notifications${query}`;

/** The request that reads the settings, for `call` and `callOn`. */
export const readingSettings = (groupId: string): RequestInput => ({
  path: notificationsPath(groupId),
});

/** The request that changes the settings to `body`: an object, or bytes or text as they are given. */
export const changingSettings = (
  groupId: string,
  body: unknown,
): RequestInput => ({
  method: 'PUT',
  path: notificationsPath(groupId),
  body:
    typeof body === 'string' || body instanceof Uint8Array
      ? body
      : JSON.stringify(body),
});

/** `phone` has the settings of one that changed none, but for `changed`. */
export async function expectSettings(
  phone: Phone,
  groupId: string,
  changed: Partial<Settings> = {},
) {
  expect(await call(phone, readingSettings(groupId))).toEqual({
    status: 200,
    body: { ...UNCHANGED, ...changed },
  });
}

/** `phone` changes its settings to those of one that changed none, but for `changed`; the API took them. */
export async function turn(
  phone: Phone,
  groupId: string,
  changed: Partial<Settings>,
) {
  const settings = { ...UNCHANGED, ...changed };
  expect(await call(phone, changingSettings(groupId, settings))).toEqual({
    status: 200,
    body: settings,
  });
}
