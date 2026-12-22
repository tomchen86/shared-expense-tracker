import {
  isNotificationSettings,
  type NotificationSettings,
} from '@shared-expense/domain/api';
import type { Database } from '../storage';
import { GIVE_UP_AFTER_MS, jsonIn } from '../sync/transport';
import { apiUrl } from './api-address';
import { sendApiRequest } from './api-request';
import { storedDeviceId } from './device-identity';

// This phone's notification settings in a shared ledger. Only the API keeps them
// (ADR-0077): each opening of Members and each return to it asks, and a change is a request
// of its own, which goes on when Members closes (SHARING-460.2, SHARING-462.1).

/** What the API said, or why it said nothing the phone can use (SHARING-461.1). */
export type SettingsAnswer = NotificationSettings | 'no-answer' | 'failed';

/** The identity whose settings a request is about: read as soon as it is asked for. */
const askingPhone = (database: Database) =>
  storedDeviceId(database).catch(() => null);

/**
 * Reads the settings of `phone`, or changes them to `change`. Without an identity it sends
 * nothing: the request would make one, on a phone that an import left with none (BACKUP-86.1).
 */
async function exchange(
  database: Database,
  groupId: string,
  phone: Promise<string | null>,
  change?: NotificationSettings,
): Promise<SettingsAnswer> {
  const url = apiUrl();
  const deviceId = await phone;
  if (!url || !deviceId) return 'failed';
  try {
    const answer = await sendApiRequest(database, {
      apiUrl: url,
      method: change ? 'PUT' : 'GET',
      path: `/groups/${groupId}/notifications`,
      body: change && JSON.stringify(change),
      deviceId,
      giveUpAfterMs: GIVE_UP_AFTER_MS,
    });
    if (answer.outcome === 'no-answer') return 'no-answer';
    if (answer.outcome !== 'answered' || answer.status !== 200) return 'failed';
    const said = jsonIn(answer.body);
    return isNotificationSettings(said) ? said : 'failed';
  } catch {
    return 'failed';
  }
}

// The change of each group that is being saved: it outlives the Members that made it.
const saving = new WeakMap<Database, Map<string, Promise<SettingsAnswer>>>();

/** Asks the API for the settings, once a change of them that is being saved has ended. */
export async function readNotificationSettings(
  database: Database,
  groupId: string,
): Promise<SettingsAnswer> {
  // Before the wait, in which an import can give the phone another identity, or none.
  const phone = askingPhone(database);
  await saving.get(database)?.get(groupId);
  return exchange(database, groupId, phone);
}

/** Sends the API all three settings, and resolves with what it has now. Never rejects. */
export function saveNotificationSettings(
  database: Database,
  groupId: string,
  change: NotificationSettings,
): Promise<SettingsAnswer> {
  let groups = saving.get(database);
  if (!groups) saving.set(database, (groups = new Map()));
  const save = exchange(
    database,
    groupId,
    askingPhone(database),
    change,
  ).finally(() => groups.delete(groupId));
  groups.set(groupId, save);
  return save;
}
