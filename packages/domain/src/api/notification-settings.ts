import { hasExactly } from './wire';

// What a member phone's notification settings in a group look like on the wire (ADR-0077,
// docs/specs/sharing/spec.md): the API answers with them, and a phone changes them by
// sending all three. The phone and the API both use this file, so neither defines the
// body of its own (ADR-0007).

/** Which notifications of a group a member phone gets, each on or off. */
export interface NotificationSettings {
  joinRequests: boolean;
  newExpenses: boolean;
  repayments: boolean;
}

/** Whether `value` is exactly the three settings (SHARING-454.1, SHARING-456.1). */
export function isNotificationSettings(
  value: unknown,
): value is NotificationSettings {
  return (
    hasExactly(value, ['joinRequests', 'newExpenses', 'repayments']) &&
    Object.values(value).every((setting) => typeof setting === 'boolean')
  );
}
