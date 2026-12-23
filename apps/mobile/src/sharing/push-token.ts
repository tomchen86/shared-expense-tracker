import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';
import * as SecureStore from 'expo-secure-store';
import type { Database } from '../storage';
import { GIVE_UP_AFTER_MS } from '../sync/transport';
import { currentLocale } from '../ui/i18n/current';
import { languageOf, type Language } from '../ui/i18n/locale';
import { apiUrl } from './api-address';
import { sendApiRequest } from './api-request';
import {
  readDeviceIdentity,
  SEED_OPTIONS,
  storedDeviceId,
} from './device-identity';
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

const promptListeners = new Set<() => void>();

/** Calls `listener` each time the user has answered the system's prompt, whatever showed it. */
export function onPromptAnswered(listener: () => void): () => void {
  promptListeners.add(listener);
  return () => void promptListeners.delete(listener);
}

type Opening = {
  requests: Promise<readonly (JoinRequest | EndedJoinRequest)[]>;
  language: Language;
};

async function eligible(db: Database, opening?: Opening) {
  let permission = await readPushPermission();
  if (!opening && permission === 'undetermined') {
    prompt ??= askPushPermission().finally(() => {
      prompt = undefined;
      promptListeners.forEach((listener) => listener());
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

// Expo can leave a read pending. Its deadline is independent of the API's.
async function readTokenWithDeadline() {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<undefined>((resolve) => {
    timer = setTimeout(() => resolve(undefined), GIVE_UP_AFTER_MS);
  });
  try {
    return await Promise.race([readPushToken(), deadline]);
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}

async function handOver(
  db: Database,
  url: string,
  deviceId: string,
  openingLanguage?: Language,
) {
  const identity = await readDeviceIdentity(db);
  if (identity.status !== 'ready' || identity.deviceId !== deviceId) return;
  const token = await readTokenWithDeadline();
  if (!token) {
    await SecureStore.deleteItemAsync(confirmed, SEED_OPTIONS);
    return;
  }
  // A prompt can stay open across a language change.
  const language = openingLanguage ?? languageOf(currentLocale());
  // A comparison is all we need. No copy of the token in the local data or backups.
  const fingerprint = bytesToHex(
    sha256(utf8ToBytes(JSON.stringify([deviceId, token, language]))),
  );
  if (
    openingLanguage &&
    (await SecureStore.getItemAsync(confirmed, SEED_OPTIONS)) === fingerprint
  )
    return;

  // Even if the app stops before the answer, the API may have accepted a
  // change. The next opening must report again, even after a switch back.
  await SecureStore.deleteItemAsync(confirmed, SEED_OPTIONS);
  // An import during the read can leave no identity. Sending would create one.
  if ((await storedDeviceId(db)) !== deviceId) return;
  const result = await sendApiRequest(db, {
    apiUrl: url,
    method: 'PUT',
    path: '/push-token',
    body: JSON.stringify(language === 'en' ? { token } : { token, language }),
    deviceId,
    giveUpAfterMs: GIVE_UP_AFTER_MS,
  });
  if (result.outcome === 'answered' && result.status === 200) {
    await SecureStore.setItemAsync(confirmed, fingerprint, SEED_OPTIONS);
  }
}

function enqueue(db: Database, opening?: Opening) {
  const url = apiUrl();
  if (!url) return;
  // Capture the device before waiting for permission or an earlier hand-over.
  // A replacement device needs an opportunity of its own.
  const owner = storedDeviceId(db).catch(() => null);
  const allowed = eligible(db, opening).catch(() => false);
  const previous = lastHandOver;
  const run = async () => {
    await previous;
    const deviceId = await owner;
    if (!deviceId || !(await allowed)) return;
    // Notifications may have been turned off while a report was in flight.
    if (previous && (await readPushPermission()) !== 'allowed') return;
    await handOver(db, url, deviceId, opening?.language);
  };
  const turn = run().catch(() => undefined);
  lastHandOver = turn;
  void turn.then(() => {
    if (lastHandOver === turn) lastHandOver = undefined;
  });
}

/**
 * A sent request, a visible invite, a finished move, or notifications turned on in Members
 * (SHARING-410.2). Never holds up the screen.
 */
export function offerNotifications(db: Database) {
  enqueue(db);
}

/**
 * On opening, with the requests as they were before the app asked for results, and right after a
 * language is chosen in the app (SHARING-436.1).
 */
export function refreshPushToken(db: Database, opening: Opening) {
  enqueue(db, opening);
}
