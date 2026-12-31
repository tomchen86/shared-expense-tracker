import {
  ACCOUNT_PATH,
  isAccountRefusal,
  isAccountResponse,
  type SignInRequest,
} from '@shared-expense/domain/api';
import { signInNonce } from '@shared-expense/domain/crypto';
import { toByteArray } from 'base64-js';
import { apiUrl } from '../sharing/api-address';
import { inDeviceTurn, sendApiRequest } from '../sharing/api-request';
import {
  ensureDevice,
  readCorrectedTime,
  type SigningDevice,
} from '../sharing/device-identity';
import { replaceLapsedDevice } from '../sharing/join-requests';
import type { Database } from '../storage';
import { syncGroup } from '../sync/loop';
import { localDataReplacements } from '../sync/replacements';
import { GIVE_UP_AFTER_MS, jsonIn } from '../sync/transport';
import { askApple } from './apple';
import {
  deleteNote,
  readCurrentNote,
  readNote,
  saveNote,
  type NotedSignIn,
} from './noted-sign-in';

// Signing in and out, and asking the API whether a sign-in holds (ADR-0102). Each resolves with what
// the user is told when it failed, and rejects when something else went wrong. What an error here says
// is written nowhere, and none of them names the token or a part of it. The members' phones learn of a
// sign-in, and of a sign-out, by the syncs that it starts (ADR-0103).

const OFFLINE = 'common.offline';
export const WENT_WRONG = 'common.tryAgain';
const IN_USE = 'accounts.inUse';
export type Failure = typeof OFFLINE | typeof WENT_WRONG | typeof IN_USE;

const LONGEST_FROM_START_MS = 86_400_000;

/** The account page, from when it opens until the user leaves it. */
export interface Visit {
  left: AbortSignal;
  /** The sign-in that the next tap sends again, without Apple's sheet (ACCOUNTS-43.1). */
  again?: SigningIn;
}

interface SigningIn {
  request: SignInRequest;
  note: NotedSignIn;
}

/** The API's answer to a request for `deviceId`, or nothing when there was none. */
async function send(
  database: Database,
  deviceId: string,
  method: 'GET' | 'PUT' | 'DELETE',
  body?: SignInRequest,
) {
  const url = apiUrl();
  if (!url) return undefined;
  const result = await sendApiRequest(database, {
    apiUrl: url,
    method,
    path: ACCOUNT_PATH,
    body: body && JSON.stringify(body),
    deviceId,
    giveUpAfterMs: GIVE_UP_AFTER_MS,
  });
  if (result.outcome === 'no-answer') return undefined;
  if (result.outcome !== 'answered')
    throw new Error(`Not sent: ${result.outcome}`);
  return { status: result.status, said: jsonIn(result.body) };
}

/**
 * Syncs each shared ledger once: by what the API said, `deviceId` has just become signed in or signed
 * out (SYNC-592.1). Nothing waits for these syncs. A phone that has another device ID by now has become
 * neither, and starts none.
 */
function syncLedgers(database: Database, deviceId: string) {
  const url = apiUrl();
  if (!url) return;
  void database
    .all<{ groupId: string }>(
      `SELECT groupId FROM sync_groups WHERE readOnly IS NULL
         AND EXISTS (SELECT 1 FROM device_identity WHERE deviceId = ?)`,
      [deviceId],
    )
    .then((ledgers) => {
      for (const { groupId } of ledgers)
        void syncGroup(database, { apiUrl: url, groupId }).catch(
          () => undefined,
        );
    })
    .catch(() => undefined);
}

/**
 * Asks the API which account the phone is linked to. Whether that is by the noted sign-in, which then
 * counts as taken; undefined when there was no answer.
 */
async function askIfTaken(database: Database, deviceId: string) {
  const answer = await send(database, deviceId, 'GET');
  if (!answer) return undefined;
  if (answer.status !== 200 || !isAccountResponse(answer.said))
    throw new Error('The API did not say which account it is');
  const { account } = answer.said;
  const note = await readNote(deviceId);
  if (
    !note ||
    account?.provider !== note.provider ||
    account.signedInAtMs !== note.signedInAtMs
  )
    return false;
  if (!note.taken) {
    await saveNote(deviceId, { ...note, taken: true });
    syncLedgers(database, deviceId);
  }
  return true;
}

/** Finds out whether the sign-in that is noted for `deviceId` still holds (ACCOUNTS-46.1). */
export async function checkSignIn(database: Database, deviceId: string) {
  if ((await askIfTaken(database, deviceId)) !== false) return;
  const note = await readNote(deviceId);
  await deleteNote(deviceId);
  // One that the API never took had not made the phone signed in.
  if (note?.taken) syncLedgers(database, deviceId);
}

/** This phone's device identity, a new one when it has none or has lost its seed (SHARING-321.2). */
function deviceToSignIn(database: Database): Promise<SigningDevice> {
  const replacements = localDataReplacements(database);
  return inDeviceTurn(async () => {
    // As for a request: data that an import brought meanwhile gets no identity for this.
    if (localDataReplacements(database) !== replacements)
      throw new Error('The local data was replaced');
    return ensureDevice(database, undefined, (lapsed) =>
      replaceLapsedDevice(database, lapsed, null),
    );
  });
}

/**
 * What the note needs of a token. Rejects one that the phone may not send (ACCOUNTS-39.1): it reads
 * the token, and proves nothing.
 */
function readToken(token: string, nonce: string, startedAtMs: number) {
  const claims = token.split('.')[1] ?? '';
  if (!/^[\w-]+$/.test(claims)) throw new Error('No claims');
  const said = Object(
    jsonIn(toByteArray(claims.padEnd(Math.ceil(claims.length / 4) * 4, '='))),
  ) as Record<string, unknown>;
  const { sub, iat } = said;
  if (
    said.nonce !== nonce ||
    typeof sub !== 'string' ||
    !/^[\x21-\x7e]{1,255}$/.test(sub) ||
    !Number.isSafeInteger(iat) ||
    Math.abs(Number(iat) * 1000 - startedAtMs) > LONGEST_FROM_START_MS
  )
    throw new Error('Not the token of this sign-in');
  return { subject: sub, signedInAtMs: Number(iat) * 1000 };
}

/** Shows Apple's sheet; nothing comes of it when the user closed it or left the page (ACCOUNTS-47.1). */
async function askForToken(
  { deviceId, publicKey, boxKey }: SigningDevice,
  startedAtMs: number,
  left: AbortSignal,
): Promise<SigningIn | undefined> {
  const nonce = signInNonce({
    deviceId,
    signingKey: publicKey,
    boxKey,
    startedAtMs,
  });
  const answer = await Promise.race([
    askApple(nonce),
    // Apple's sheet may never answer.
    new Promise<undefined>((resolve) => {
      left.addEventListener('abort', () => resolve(undefined));
    }),
  ]);
  if (!answer || answer.kind === 'closed') return undefined;
  if (answer.kind === 'failed') throw new Error("Apple's sheet failed");
  const { token } = answer;
  return {
    request: { provider: 'apple', token, boxKey, startedAtMs },
    note: {
      provider: 'apple',
      ...readToken(token, nonce, startedAtMs),
      taken: false,
    },
  };
}

/** Signs in with Apple (ACCOUNTS-37.1). */
export async function signIn(
  database: Database,
  visit: Visit,
): Promise<Failure | undefined> {
  // Before a device identity is made for it.
  if (!apiUrl()) return OFFLINE;
  const device = await deviceToSignIn(database);
  const { deviceId } = device;
  const wasTaken = await askIfTaken(database, deviceId);
  if (wasTaken === undefined) return OFFLINE;
  if (wasTaken) {
    visit.again = undefined;
    return undefined;
  }
  // After the question, which has corrected a clock that was off.
  const startedAtMs = await readCorrectedTime(database, deviceId);
  if (visit.left.aborted) return undefined;
  const signingIn =
    visit.again ?? (await askForToken(device, startedAtMs, visit.left));
  if (!signingIn) return undefined;

  const { request, note } = signingIn;
  // Before it is sent: whatever becomes of the answer, the phone can ask later (ACCOUNTS-40.1).
  await saveNote(deviceId, note);
  const answer = await send(database, deviceId, 'PUT', request);
  if (answer?.status === 200) {
    visit.again = undefined;
    await saveNote(deviceId, { ...note, taken: true });
    syncLedgers(database, deviceId);
    return undefined;
  }
  const said = answer?.said;
  const refusal = isAccountRefusal(said) ? said.error : undefined;
  visit.again = !refusal || refusal === 'unavailable' ? signingIn : undefined;
  // One that stays counts for nothing, and goes when the page opens again.
  if (refusal) await deleteNote(deviceId).catch(() => undefined);
  if (!answer) return OFFLINE;
  return refusal === 'in-use' ? IN_USE : WENT_WRONG;
}

/**
 * Signs out `deviceId`, whose sign-in the page showed, at the API first (ACCOUNTS-44.1, ACCOUNTS-45.1),
 * unless the phone has another device ID by now, which may be signed in too (ACCOUNTS-48.1).
 */
export async function signOut(
  database: Database,
  deviceId: string | null | undefined,
): Promise<Failure | undefined> {
  const note = await readCurrentNote(database);
  if (!note || note.deviceId !== deviceId) return undefined;
  const answer = await send(database, note.deviceId, 'DELETE');
  if (!answer) return OFFLINE;
  if (answer.status !== 200) return WENT_WRONG;
  await deleteNote(note.deviceId);
  syncLedgers(database, note.deviceId);
  return undefined;
}
