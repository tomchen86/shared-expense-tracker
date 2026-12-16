import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';
import * as SecureStore from 'expo-secure-store';
import type { Database } from '../storage';
import { GIVE_UP_AFTER_MS } from '../sync/transport';
import { apiUrl } from './api-address';
import { sendApiRequest } from './api-request';
import { readDeviceIdentity, SEED_OPTIONS } from './device-identity';
import type { JoinRequest, EndedJoinRequest } from './join-requests';
import {
  askPushPermission,
  readPushPermission,
  readPushToken,
  type PushPermission,
} from './push';

const confirmed = 'join-notifications.confirmed';
let prompt: Promise<PushPermission> | undefined;

async function handOver(
  db: Database,
  opening?: readonly (JoinRequest | EndedJoinRequest)[],
) {
  const url = apiUrl();
  if (!url) return;
  let permission = await readPushPermission();
  if (!opening && permission === 'undetermined') {
    prompt ??= askPushPermission().finally(() => {
      prompt = undefined;
    });
    permission = await prompt;
  }
  if (permission !== 'allowed') return;

  if (
    opening &&
    !opening.some((request) => request.code !== null && request.sent === 1)
  ) {
    const [ledger] = await db.all(
      'SELECT 1 FROM sync_groups WHERE readOnly IS NULL LIMIT 1',
    );
    if (!ledger) return;
  }
  const identity = await readDeviceIdentity(db);
  if (identity.status !== 'ready') return;
  const token = await readPushToken();
  // A comparison is all we need. No copy of the token in the local data or backups.
  const fingerprint = bytesToHex(
    sha256(utf8ToBytes(JSON.stringify([identity.deviceId, token]))),
  );
  if (
    opening &&
    (await SecureStore.getItemAsync(confirmed, SEED_OPTIONS)) === fingerprint
  )
    return;

  const result = await sendApiRequest(db, {
    apiUrl: url,
    method: 'PUT',
    path: '/push-token',
    body: JSON.stringify({ token }),
    deviceId: identity.deviceId,
    giveUpAfterMs: GIVE_UP_AFTER_MS,
  });
  if (result.outcome === 'answered' && result.status === 200) {
    await SecureStore.setItemAsync(confirmed, fingerprint, SEED_OPTIONS);
  }
}

/** A sent request, a visible invite, or a finished move. Never holds up the screen. */
export function offerNotifications(db: Database) {
  void handOver(db).catch(() => undefined);
}

/** On opening, use the requests as they were before the app asked for results. */
export function refreshPushToken(
  db: Database,
  requests: readonly (JoinRequest | EndedJoinRequest)[],
) {
  void handOver(db, requests).catch(() => undefined);
}
