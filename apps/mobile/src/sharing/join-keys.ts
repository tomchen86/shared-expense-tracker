import * as SecureStore from 'expo-secure-store';
import type { SqlExecutor } from '../storage';
import { SEED_OPTIONS } from './device-identity';
import { deleteGroupKey } from './group-key';

// While a phone that was approved has not joined, the local data does not hold the group
// yet, and the keys its handover gave it are in the secure store already (SHARING-217.2).
// An entry beside them, named after the invite's code, says whose they are and up to
// which key epoch, so that they can be deleted if the phone is removed before it joins,
// also after a restart (SHARING-282.1). The local data cannot say it: it names no group
// the phone has not joined.

const entry = (code: string) => `join-keys.${code}`;

/** The group that joining through the invite `code` has saved keys of, and up to which epoch. */
export async function readJoinKeys(code: string) {
  const value = await SecureStore.getItemAsync(entry(code), SEED_OPTIONS);
  if (value === null) return;
  const [groupId, epoch] = value.split('.');
  return { groupId, epoch: Number(epoch) };
}

/**
 * Remembers, before the key of `epoch` is saved, that joining through the invite `code`
 * saves the group's keys up to it. A later epoch that an earlier try remembered stays, as
 * its key does. Rejects when the entry cannot be read: written over, it could name fewer
 * keys than the secure store holds.
 */
export async function rememberJoinKeys(
  code: string,
  groupId: string,
  epoch: number,
) {
  const saved = await readJoinKeys(code);
  if (saved?.groupId === groupId && saved.epoch >= epoch) return;
  await SecureStore.setItemAsync(
    entry(code),
    `${groupId}.${epoch}`,
    SEED_OPTIONS,
  );
}

/** Forgets what `rememberJoinKeys` kept: the phone has joined, or the request has ended. */
export function forgetJoinKeys(code: string) {
  return SecureStore.deleteItemAsync(entry(code), SEED_OPTIONS);
}

/**
 * Deletes the group keys that joining through the invite `code` saved, for a group this
 * phone has not joined after all. Only the keys of a shared ledger it is in by now stay:
 * a copy of the group that the request was sent over has no key of its own, so every key
 * under its group ID is one that joining saved. `tx` is a transaction, so that the group
 * does not become a ledger while its keys go.
 */
export async function dropJoinKeys(tx: SqlExecutor, code: string) {
  const saved = await readJoinKeys(code);
  if (!saved) return;
  const { groupId, epoch } = saved;
  const held = await tx.all(
    'SELECT 1 FROM sync_groups WHERE groupId = ? AND readOnly IS NULL',
    [groupId],
  );
  for (let each = 1; held.length === 0 && each <= epoch; each += 1)
    await deleteGroupKey(groupId, each).catch(() => undefined);
  await forgetJoinKeys(code);
}

/**
 * The groups that this phone is joining and has not joined yet, each with the epoch up to
 * which that saved its keys. A move that replaces nothing leaves them (SHARING-352.4).
 */
export async function keysOfJoinsUnderWay(database: SqlExecutor) {
  const requests = await database.all<{ code: string }>(
    'SELECT code FROM join_requests WHERE code IS NOT NULL',
  );
  const saved = await Promise.all(
    requests.map(({ code }) => readJoinKeys(code)),
  );
  return saved.filter((keys) => keys !== undefined);
}

/**
 * Delete the manifest last so a retry can find every key that remains (SHARING-321.1).
 */
export async function discardJoinKeysForIdentityChange(
  codes: readonly string[],
) {
  for (const code of codes) {
    const saved = await readJoinKeys(code);
    if (!saved) continue;
    for (let epoch = 1; epoch <= saved.epoch; epoch++)
      await deleteGroupKey(saved.groupId, epoch);
    await forgetJoinKeys(code);
  }
}
