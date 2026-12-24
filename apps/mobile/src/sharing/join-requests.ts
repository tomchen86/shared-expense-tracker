import type { LabelKey } from '../ui/i18n';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';
import {
  JOIN_REQUEST_REFUSAL_STATUS,
  REFUSAL_STATUS,
  isJoinRequestRefusal,
  isJoinRequestResponse,
  isRefusal,
  type JoinRequestBody,
  type JoinRequestRefusal,
} from '@shared-expense/domain/api';
import { deriveKey, encrypt } from '@shared-expense/domain/crypto';
import { toByteArray } from 'base64-js';
import { getRandomValues } from 'expo-crypto';
import type { Database, SqlExecutor } from '../storage';
import { notifyApplied } from '../sync/apply';
import { GIVE_UP_AFTER_MS, jsonIn } from '../sync/loop';
import { deleteGroupKeys } from '../sync/read-only-copy';
import { localDataReplacements } from '../sync/replacements';
import { apiUrl } from './api-address';
import { inDeviceTurn, sendApiRequest } from './api-request';
import {
  createDevice,
  ensureDevice,
  readDeviceIdentity,
  type SigningDevice,
} from './device-identity';
import { tellDoorbell } from './doorbell-signal';
import type { InviteCredentials } from './invite-card';
import { cannotUse, wentWrong } from './join-invite';
import { discardJoinKeysForIdentityChange, dropJoinKeys } from './join-keys';
import { askAgain } from './join-questions';
import {
  REQUEST_PURPOSE as purpose,
  fromStored,
  requestByCode,
  setState,
  stateOf,
  type RequestState,
  type StoredJoinRequest,
} from './own-requests';

export interface JoinRequest extends InviteCredentials {
  /** Its place among the phone's requests, once it is stored. */
  position?: number;
  groupName: string;
  name: string;
  memberId: string | null;
  /** Whether the request asks to take over the member, who has a phone (SHARING-320.1). */
  takeover?: boolean;
  sent: number;
  /**
   * What asking the API has found since (SHARING-210.2): that the person has to choose
   * again, or that a member approved and joining has not finished. Nothing while the
   * request is unsent or waits.
   */
  outcome?: 'choose-again' | 'approved' | null;
  /**
   * The group ID of the copy of the invite's group this phone held when the request was
   * first stored (SHARING-226.4): the only group an approval of it may replace.
   */
  copyGroupId?: string | null;
}

/**
 * What is left of a request once the phone has learned that it was declined, or that its
 * invite is gone: the group's name, until the person has seen it (SHARING-213.1).
 */
export interface EndedJoinRequest {
  position: number;
  code: null;
  groupName: string;
  outcome: 'declined' | 'invalid';
}

export const connectAgain = 'common.offline';
export const alreadyIn = 'join.member';

/** This phone's requests in the order they were stored, those that have ended too. */
export async function listJoinRequests(db: SqlExecutor) {
  const rows = await db.all<StoredJoinRequest | EndedJoinRequest>(
    'SELECT * FROM join_requests ORDER BY position',
  );
  return rows.map((row) => (row.code === null ? row : fromStored(row)));
}

/** What is left of a request at `position` that has ended, if it has. */
export async function endedRequestAt(db: SqlExecutor, position: number) {
  const [request] = await db.all<EndedJoinRequest>(
    'SELECT * FROM join_requests WHERE position = ? AND code IS NULL',
    [position],
  );
  return request;
}

/** Deletes a request that has ended, once the person has seen what became of it. */
export async function forgetEndedRequest(db: SqlExecutor, position: number) {
  await db.run(
    'DELETE FROM join_requests WHERE position = ? AND code IS NULL',
    [position],
  );
}

function encryptedBody(
  request: JoinRequest,
  userId: string,
  device: SigningDevice,
): JoinRequestBody {
  const { code, secret, name, memberId } = request;
  const bytes = utf8ToBytes(
    JSON.stringify({
      name,
      memberId,
      userId,
      boxKey: device.boxKey,
      ...(request.takeover && { takeover: true }),
    }),
  );
  const plaintext = new Uint8Array(Math.ceil(bytes.length / 256) * 256);
  plaintext.set(bytes);
  plaintext.fill(0x20, bytes.length);
  return {
    request: bytesToHex(
      encrypt({
        key: deriveKey({ secret: toByteArray(secret + '='), purpose }),
        nonce: getRandomValues(new Uint8Array(24)),
        plaintext,
        associatedData: utf8ToBytes(`${purpose}\n${code}\n${device.deviceId}`),
      }),
    ),
  };
}

const refusalMessages: Record<JoinRequestRefusal['error'], LabelKey> = {
  'no-invite': cannotUse,
  'already-a-member': alreadyIn,
  'requests-full': 'join.tooMany',
  request: wentWrong,
};

async function exchange(
  db: Database,
  code: string,
  deviceId: string,
  method: 'PUT' | 'DELETE',
  body?: JoinRequestBody,
) {
  const url = apiUrl();
  if (!url) return 'no-answer';
  const answer = await sendApiRequest(db, {
    apiUrl: url,
    path: `/invites/${encodeURIComponent(code)}/request`,
    method,
    body: JSON.stringify(body),
    deviceId,
    giveUpAfterMs: GIVE_UP_AFTER_MS,
  });
  if (answer.outcome !== 'answered') return answer.outcome;
  const said = jsonIn(answer.body);
  if (
    answer.status === 200 &&
    isJoinRequestResponse(said) &&
    said.code === code
  )
    return 'confirmed';
  if (
    isJoinRequestRefusal(said) &&
    answer.status === JOIN_REQUEST_REFUSAL_STATUS[said.error]
  )
    return { refused: said.error };
  if (
    isRefusal(said) &&
    said.error === 'too-large' &&
    answer.status === REFUSAL_STATUS[said.error]
  )
    return { refused: 'request' as const };
  return 'unexpected';
}

// Bind late replies to the original application and device even if an import replaced local data.
const sameRequest = `(code, secret, name, memberId, takeover) IS (?, ?, ?, ?, ?)
  AND EXISTS (SELECT 1 FROM device_identity WHERE deviceId = ?)`;
const requestKey = (request: JoinRequest, deviceId: string) => [
  request.code,
  request.secret,
  request.name,
  request.memberId,
  request.takeover ? 1 : null,
  deviceId,
];

/** Deletes a request that an answer has ended, with any keys that joining under its invite left. */
const forget = (
  db: Database,
  request: JoinRequest,
  deviceId: string,
  state: RequestState,
) =>
  db.transaction(async (tx) => {
    if (stateOf(db, request.code) !== state) return;
    await tx.run(
      `DELETE FROM join_requests WHERE ${sameRequest}`,
      requestKey(request, deviceId),
    );
    await dropJoinKeys(tx, request.code).catch(() => undefined);
  });

/** Replace a lapsed identity in its device turn, after clearing the discarded requests' keys. */
async function replaceLapsedJoinDevice(
  db: Database,
  previousId: string,
  retryCode: string | null,
) {
  const discarded = await db.all<{ code: string }>(
    'SELECT code FROM join_requests WHERE code IS NOT NULL AND code IS NOT ? ORDER BY position',
    [retryCode],
  );
  const codes = discarded.map(({ code }) => code);
  await discardJoinKeysForIdentityChange(codes);
  let copies: { groupId: string; epoch: number }[] = [];
  const device = await createDevice((deviceId) =>
    db.transaction(async (tx) => {
      copies = await tx.all(
        'SELECT groupId, epoch FROM sync_groups WHERE readOnly IS NULL',
      );
      await tx.run(
        "UPDATE sync_groups SET readOnly = 'lapsed', transferEvent = NULL, transferId = NULL WHERE readOnly IS NULL",
      );
      await tx.run(
        'DELETE FROM join_requests WHERE code IS NULL OR code IN (SELECT value FROM json_each(?))',
        [JSON.stringify(codes)],
      );
      // An import or a new request since the secure-store cleanup invalidates this change.
      const saved = await tx.run(
        `UPDATE device_identity SET deviceId = ?, registered = 0 WHERE deviceId = ?
         AND NOT EXISTS (SELECT 1 FROM join_requests WHERE code IS NOT ?)`,
        [deviceId, previousId, retryCode],
      );
      if (!saved.changes)
        throw new Error('The device or its join requests changed');
    }),
  );
  for (const { groupId, epoch } of copies) {
    await deleteGroupKeys(groupId, epoch);
    notifyApplied(db, groupId);
  }
  return device;
}

/** Only a lapsed identity changes before the user confirms replacing a copy (SHARING-226.4). */
export function renewBeforeCopyConfirmation(db: Database) {
  return inDeviceTurn(async () => {
    const identity = await readDeviceIdentity(db).catch(() => undefined);
    if (identity?.status !== 'lost') return false;
    await replaceLapsedJoinDevice(db, identity.deviceId, null);
    return true;
  });
}

class SeedReadError extends Error {}
export type SendResult =
  | { kind: 'blocked'; message: LabelKey }
  | { kind: 'refused'; message: LabelKey }
  | { kind: 'request'; request: JoinRequest; reason?: LabelKey }
  /** The API says this phone is a member device: its request may have been approved (SHARING-140.2). */
  | { kind: 'member'; request: JoinRequest };

/**
 * The local row commits before registration or upload. An ambiguous result always leaves
 * it retryable. `stored` is the request as the local data holds it, when `request` is to
 * replace what it chose (SHARING-212.2): the row changes once the API has the new content.
 */
export function sendJoinRequest(
  db: Database,
  request: JoinRequest,
  userId: string,
  isNew: boolean,
  onStored: () => void,
  stored: JoinRequest = request,
): Promise<SendResult> {
  const { code } = request;
  const earlier = stateOf(db, code);
  // Another request than the one that was sent under this invite before (SHARING-521.1).
  const state = isNew ? setState(db, code) : earlier;
  state.sending = sendOnce(db, request, userId, isNew, onStored, stored, state)
    .then((result) => {
      // Nothing was stored, so the earlier one is the last again, unless the user has made
      // yet another since.
      if (result.kind === 'blocked' && stateOf(db, code) === state)
        setState(db, code, earlier);
      return result;
    })
    .finally(() => {
      state.sending = undefined;
      // A request the API took waits for approval, and keeps a connection, also after all
      // the data was replaced (SHARING-393.2).
      tellDoorbell(db, { kind: 'sent', code });
    });
  return state.sending;
}

async function sendOnce(
  db: Database,
  request: JoinRequest,
  userId: string,
  isNew: boolean,
  onStored: () => void,
  stored: JoinRequest,
  state: RequestState,
): Promise<SendResult> {
  let device: SigningDevice | undefined;
  try {
    device = await inDeviceTurn(() =>
      ensureDevice(
        db,
        (cause) => {
          throw new SeedReadError('Cannot read seed', { cause });
        },
        (previousId) =>
          replaceLapsedJoinDevice(db, previousId, isNew ? null : stored.code),
      ),
    );
  } catch (error) {
    // The ID exists even if the secure store is temporarily unreadable. Save the draft for retry.
    if (!(error instanceof SeedReadError))
      return { kind: 'blocked', message: wentWrong };
  }
  try {
    const kept = await db.transaction(async (tx) => {
      // A move may have cancelled it behind the screen that sends it again: sent, it could
      // be approved with no request left here (SHARING-516.1).
      if (!isNew) return requestByCode(tx, request.code);
      // Not into other data than it was asked for on. The user ID need not tell: an import
      // can have brought the old phone's before a move does.
      const { changes } = await tx.run(
        `INSERT INTO join_requests (code, secret, groupName, name, memberId, takeover, copyGroupId)
         SELECT ?, ?, ?, ?, ?, ?, ? FROM local_identity, device_identity
         WHERE userId = ? AND deviceId = COALESCE(?, deviceId) AND ? = ?`,
        [
          request.code,
          request.secret,
          request.groupName,
          request.name,
          request.memberId,
          request.takeover ? 1 : null,
          request.copyGroupId ?? null,
          userId,
          device?.deviceId ?? null,
          state.replacements,
          localDataReplacements(db),
        ],
      );
      return changes;
    });
    if (!kept) return { kind: 'blocked', message: wentWrong };
    if (isNew) onStored();
  } catch {
    return { kind: 'blocked', message: wentWrong };
  }
  try {
    if (device) {
      const result = await exchange(
        db,
        request.code,
        device.deviceId,
        'PUT',
        encryptedBody(request, userId, device),
      );
      const key = requestKey(stored, device.deviceId);
      if (result === 'confirmed') {
        // Checked as the write is queued: a later request takes this one's place before
        // its own row is (SHARING-521.1).
        if (stateOf(db, request.code) === state)
          await db.run(
            `UPDATE join_requests SET name = ?, memberId = ?, takeover = ?, sent = 1, outcome = NULL
             WHERE ${sameRequest}`,
            [
              request.name,
              request.memberId,
              request.takeover ? 1 : null,
              ...key,
            ],
          );
        return {
          kind: 'request',
          request: { ...request, sent: 1, outcome: null },
        };
      }
      if (result === 'no-answer')
        return { kind: 'request', request, reason: connectAgain };
      if (typeof result === 'object') {
        if (result.refused === 'already-a-member')
          return { kind: 'member', request };
        await forget(db, stored, device.deviceId, state);
        return { kind: 'refused', message: refusalMessages[result.refused] };
      }
    }
  } catch {
    // A failed exchange or local write leaves the durable, unconfirmed request in place.
  }
  return { kind: 'request', request, reason: wentWrong };
}

export type CancelResult =
  | { kind: 'cancelled' }
  | { kind: 'failed'; message: LabelKey }
  /** The API will not cancel it: this phone is a member device, so it was approved (SHARING-143.2). */
  | { kind: 'member' };

/**
 * A confirmed DELETE is safe to repeat if removing its local row failed. Whoever cancels
 * a request that is being cancelled gets what that comes to (SHARING-525.1).
 */
export function cancelJoinRequest(
  db: Database,
  request: JoinRequest,
): Promise<CancelResult> {
  const { code } = request;
  const state = stateOf(db, code);
  state.cancelling ??= cancelOnce(db, request, state)
    .finally(() => {
      state.cancelling = undefined;
      // A cancelled request keeps no connection (SHARING-393.2).
      tellDoorbell(db);
    })
    .then((result) => {
      // A member approved it first: the phone asks, and joins (SHARING-143.2, SHARING-517.1).
      if (result.kind === 'member')
        void askAgain(db, code).catch(() => undefined);
      return result;
    });
  return state.cancelling;
}

async function cancelOnce(
  db: Database,
  request: JoinRequest,
  state: RequestState,
): Promise<CancelResult> {
  const failed = (message: LabelKey): CancelResult => ({
    kind: 'failed',
    message,
  });
  try {
    const identity = await readDeviceIdentity(db);
    if (identity.status === 'none') return failed(wentWrong);
    if (identity.status === 'ready') {
      const answer = await exchange(
        db,
        request.code,
        identity.deviceId,
        'DELETE',
      );
      if (answer === 'no-answer') return failed(connectAgain);
      if (typeof answer === 'object' && answer.refused === 'already-a-member')
        return { kind: 'member' };
      if (answer !== 'confirmed' && answer !== 'authorization-lost')
        return failed(wentWrong);
    }
    await forget(db, request, identity.deviceId, state);
    return { kind: 'cancelled' };
  } catch {
    return failed(wentWrong);
  }
}
