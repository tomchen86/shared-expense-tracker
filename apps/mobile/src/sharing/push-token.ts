import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';
import * as SecureStore from 'expo-secure-store';
import type { Database } from '../storage';
import { GIVE_UP_AFTER_MS } from '../sync/transport';
import { currentLocale } from '../ui/i18n/current';
import { languageOf, type Language } from '../ui/i18n/locale';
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
let lastHandOver: Promise<void> | undefined;

type Opening = {
  requests: Promise<readonly (JoinRequest | EndedJoinRequest)[]>;
  language: Language;
};

async function eligible(db: Database, opening?: Opening) {
  let permission = await readPushPermission();
  if (!opening && permission === 'undetermined') {
    prompt ??= askPushPermission().finally(() => {
      prompt = undefined;
    });
    permission = await prompt;
  }
  if (permission !== 'allowed') return false;

  if (
    opening &&
    !(await opening.requests).some(
      (request) => request.code !== null && request.sent === 1,
    )
  ) {
    const [ledger] = await db.all(
      'SELECT 1 FROM sync_groups WHERE readOnly IS NULL LIMIT 1',
    );
    if (!ledger) return false;
  }
  return true;
}

async function handOver(db: Database, url: string, openingLanguage?: Language) {
  const identity = await readDeviceIdentity(db);
  if (identity.status !== 'ready') return;
  const token = await readPushToken().catch(() => undefined);
  if (!token) {
    await SecureStore.deleteItemAsync(confirmed, SEED_OPTIONS);
    return;
  }
  // A prompt can stay open across a language change.
  const language = openingLanguage ?? languageOf(currentLocale());
  // A comparison is all we need. No copy of the token in the local data or backups.
  const fingerprint = bytesToHex(
    sha256(utf8ToBytes(JSON.stringify([identity.deviceId, token, language]))),
  );
  if (
    openingLanguage &&
    (await SecureStore.getItemAsync(confirmed, SEED_OPTIONS)) === fingerprint
  )
    return;

  // Even if the app stops before the answer, the API may have accepted a
  // change. The next opening must report again, even after a switch back.
  await SecureStore.deleteItemAsync(confirmed, SEED_OPTIONS);
  const result = await sendApiRequest(db, {
    apiUrl: url,
    method: 'PUT',
    path: '/push-token',
    body: JSON.stringify(language === 'en' ? { token } : { token, language }),
    deviceId: identity.deviceId,
    giveUpAfterMs: GIVE_UP_AFTER_MS,
  });
  if (result.outcome === 'answered' && result.status === 200) {
    await SecureStore.setItemAsync(confirmed, fingerprint, SEED_OPTIONS);
  }
}

function enqueue(db: Database, opening?: Opening) {
  const url = apiUrl();
  if (!url) return;
  // Check permission at the opportunity. Reserve its place before any await,
  // and compare only after the previous report and its confirmation have ended.
  const allowed = eligible(db, opening).catch(() => false);
  const previous = lastHandOver;
  const run = async () => {
    await previous;
    if (!(await allowed)) return;
    // Notifications may have been turned off while a report was in flight.
    if (previous && (await readPushPermission()) !== 'allowed') return;
    await handOver(db, url, opening?.language);
  };
  const turn = run().catch(() => undefined);
  lastHandOver = turn;
  void turn.then(() => {
    if (lastHandOver === turn) lastHandOver = undefined;
  });
}

/** A sent request, a visible invite, or a finished move. Never holds up the screen. */
export function offerNotifications(db: Database) {
  enqueue(db);
}

/** On opening, use the requests as they were before the app asked for results. */
export function refreshPushToken(db: Database, opening: Opening) {
  enqueue(db, opening);
}
