import { Alert } from 'react-native';
import type { Database, SqlExecutor } from '../storage';
import {
  localDataReplacements,
  onceLoaded,
  transfersOf,
  type Transfers,
} from '../sync/replacements';
import { message as currentMessage } from '../ui/i18n/current';
import { storedDeviceId } from './device-identity';
import { dropJoinKeys, readJoinKeys } from './join-keys';
import type { JoinRequest } from './join-requests';
import { requestByCode, stateOf, type RequestState } from './own-requests';

// An import or a move can replace all the phone's data while it asks what became of a
// request, or joins by it (docs/specs/sharing/spec.md, SHARING-519.1 to 524.1). Whether
// the phone still joins is decided here, in the transaction that would write it, and so
// is what is left when it does not.

/** A question about a request, with what held when it was asked. */
export interface Question {
  request: JoinRequest;
  /** The device identity it is asked for, or null when the data had none. */
  signer: string | null;
  state: RequestState;
  replacements: number;
  transfers: Transfers;
  /** The answer has ended the request, which the data still had. */
  ended?: boolean;
}

/** The question about the request under `code`, or nothing when the data has none. */
export const questionAbout = (
  database: Database,
  code: string,
  state: RequestState,
): Promise<Question | undefined> =>
  database.transaction(async (tx) => {
    const request = await requestByCode(tx, code);
    return (
      request && {
        request,
        signer: await storedDeviceId(tx),
        state,
        replacements: localDataReplacements(database),
        transfers: transfersOf(database),
      }
    );
  });

/**
 * How the request stands in the data now: `here` while the data has it, from the same
 * device identity, and `later` once the user has made another one under its invite, whose
 * row is not this one's (SHARING-519.1, SHARING-521.1).
 */
export async function standing(
  tx: SqlExecutor,
  database: Database,
  { request, signer, state }: Question,
) {
  const row = await requestByCode(tx, request.code);
  const sameDevice = (await storedDeviceId(tx)) === signer;
  const later = stateOf(database, request.code) !== state;
  const here = !later && sameDevice && row?.secret === request.secret;
  return { row, sameDevice, later, here };
}

/**
 * What the phone holds under a group ID: nothing, a copy that an approval may replace,
 * which is a read-only copy or a group that is no shared ledger, or a shared ledger it
 * is in (SHARING-217.2).
 */
async function heldGroup(
  tx: SqlExecutor,
  groupId: string,
): Promise<'none' | 'copy' | 'ledger'> {
  const [group] = await tx.all<{ ledger: number }>(
    `SELECT s.groupId IS NOT NULL AND s.readOnly IS NULL AS ledger
     FROM groups g LEFT JOIN sync_groups s ON s.groupId = g.id WHERE g.id = ?`,
    [groupId],
  );
  if (!group) return 'none';
  return group.ledger ? 'ledger' : 'copy';
}

/**
 * What joining `groupId` takes the place of, if the phone may still join it by the
 * request: nothing, or the copy of the group that the request records.
 */
export async function joinsOver(
  tx: SqlExecutor,
  database: Database,
  question: Question,
  groupId: string,
): Promise<'none' | 'copy' | undefined> {
  const { row, sameDevice, later, here } = await standing(
    tx,
    database,
    question,
  );
  const held = await heldGroup(tx, groupId);
  // Whoever sealed the box hands over the invite's group, not any group whose ID it
  // knows: only the copy the user agreed to replace may be replaced (SHARING-524.1).
  if (here)
    return held === 'none' || (held === 'copy' && row?.copyGroupId === groupId)
      ? held
      : undefined;
  // An import that has nothing of the group, and so not the request either, has no copy to
  // lose, and the API counts this phone in the group. A move takes it out of there
  // (SHARING-522.1).
  const onlyImports =
    transfersOf(database).replaced === question.transfers.replaced;
  return onlyImports && sameDevice && !later && held === 'none'
    ? held
    : undefined;
}

/**
 * Ends joining by a request that is known to be approved, whatever ended it without the
 * phone having joined. What joining has stored stays only while the request is there to
 * try again by, or for a later request, which may be joining with the same keys
 * (SHARING-523.1).
 */
export async function endWithoutJoining(
  database: Database,
  question: Question,
): Promise<void> {
  const { request, state } = question;
  const approved = request.outcome === 'approved' || state.groupId;
  if (!approved || question.ended) return;
  // An answer has named the group since the app was opened, or a try before that has
  // stored its keys.
  const groupId =
    state.groupId ??
    (await readJoinKeys(request.code).catch(() => undefined))?.groupId;
  await database
    .transaction(async (tx) => {
      const { row, later, here } = await standing(tx, database, question);
      const stays = later
        ? row
        : here && groupId && (await joinsOver(tx, database, question, groupId));
      if (!stays) await dropJoinKeys(tx, request.code);
    })
    .catch(() => undefined);
  if (localDataReplacements(database) !== question.replacements)
    onceLoaded(database, () => {
      void tellNotJoined(database, question, groupId).catch(() => undefined);
    });
}

/** Says that the phone has not joined because its data was replaced, unless the data now says how it stands (SHARING-520.1). */
async function tellNotJoined(
  database: Database,
  question: Question,
  groupId: string | undefined,
) {
  const told = await database.transaction(async (tx) => {
    const { here, later } = await standing(tx, database, question);
    return (
      here ||
      later ||
      (groupId !== undefined && (await heldGroup(tx, groupId)) === 'ledger')
    );
  });
  if (told) return;
  // A finished move has taken the phone out of the group, which ends the invite too. An
  // import can bring back an earlier move, whose finish the API answers once more.
  const { replaced, done } = transfersOf(database);
  const isOut =
    replaced !== question.transfers.replaced &&
    done !== question.transfers.done;
  Alert.alert(
    currentMessage('join.replacedTitle'),
    currentMessage(isOut ? 'join.replacedByMove' : 'join.replaced', {
      group: question.request.groupName,
    }),
    [{ text: currentMessage('common.ok') }],
  );
}
