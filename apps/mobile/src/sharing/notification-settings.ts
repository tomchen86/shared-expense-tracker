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
// (ADR-0077): each opening of Members asks, and a change is a request of its own, which
// goes on when Members closes (SHARING-460.1, SHARING-462.1).

/** What the API said, or why it said nothing the phone can use (SHARING-461.1). */
export type SettingsAnswer = NotificationSettings | 'no-answer' | 'failed';

/** Reads the settings, or changes them to `change`. */
async function exchange(
  database: Database,
  groupId: string,
  change?: NotificationSettings,
): Promise<SettingsAnswer> {
  const url = apiUrl();
  if (!url) return 'failed';
  try {
    const answer = await sendApiRequest(database, {
      apiUrl: url,
      method: change ? 'PUT' : 'GET',
      path: `/groups/${groupId}/notifications`,
      body: change && JSON.stringify(change),
      deviceId: await storedDeviceId(database),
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
  await saving.get(database)?.get(groupId);
  return exchange(database, groupId);
}

/** Sends the API all three settings, and resolves with what it has now. Never rejects. */
export function saveNotificationSettings(
  database: Database,
  groupId: string,
  change: NotificationSettings,
): Promise<SettingsAnswer> {
  let groups = saving.get(database);
  if (!groups) saving.set(database, (groups = new Map()));
  const save = exchange(database, groupId, change).finally(() =>
    groups.delete(groupId),
  );
  groups.set(groupId, save);
  return save;
}
