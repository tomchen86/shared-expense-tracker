import {
  compareSyncStamps,
  sameSyncUnitValue,
  type SyncAccount,
  type SyncStamp,
} from '@shared-expense/domain';
import { accountCode } from '@shared-expense/domain/crypto';
import { readNote } from '../accounts/noted-sign-in';
import type { Database, SqlExecutor } from '../storage';
import { writeLocalChange, type SharedGroup } from './records';
import { readRoster } from './roster';
import { storedJson } from './stored-json';

// What a sync tells a shared ledger of who is signed in on this phone: the account of the
// member the phone stands for there (SYNC-588.1 to SYNC-590.1, ADR-0103).

interface Ledger extends SharedGroup {
  ownMemberId: string | null;
}

/** The ledger as a sync may write to it: not once it is a read-only copy (SYNC-302.1). */
async function readSyncing(
  tx: SqlExecutor,
  groupId: string,
): Promise<Ledger | undefined> {
  const [ledger] = await tx.all<Ledger>(
    `SELECT groupId, device, ownMemberId FROM sync_groups
     WHERE groupId = ? AND readOnly IS NULL`,
    [groupId],
  );
  return ledger;
}

/** What the phone's sign-in says in this ledger, or null when the phone is signed out there. */
async function signedInAs({
  groupId,
  device,
}: SharedGroup): Promise<SyncAccount> {
  const note = await readNote(device);
  if (!note?.taken) return null;
  const { provider, subject, signedInAtMs } = note;
  return { code: accountCode({ provider, subject, groupId }), signedInAtMs };
}

/**
 * The member whose account this phone writes, with its record (SYNC-589.1): the one that the
 * phone's own roster entry represents, or while it has none, the one it created the group
 * as. None when the group has no such member, or when another phone's entry represents the
 * same one and is not the earlier of the two.
 */
async function ownMember(
  tx: SqlExecutor,
  { groupId, device, ownMemberId }: Ledger,
) {
  const roster = await readRoster(tx, groupId);
  const own = roster.get(device);
  const memberId = own ? (own.value?.memberId ?? null) : ownMemberId;
  for (const [other, entry] of roster)
    if (
      other !== device &&
      entry.value?.memberId === memberId &&
      (!own || compareSyncStamps(entry.stamp, own.stamp) >= 0)
    )
      return undefined;
  const [member] = await tx.all<{ id: string; record: string }>(
    `SELECT m.id, r.record FROM group_members m
     JOIN sync_records r ON r.groupId = m.groupId AND r.type = 'member' AND r.id = m.id
     WHERE m.groupId = ? AND m.id = ?`,
    [groupId, memberId],
  );
  return member;
}

/**
 * Once a sync's first download has run to its end, before its upload: makes the account of
 * the phone's own member say what the phone's sign-in says, in one event (SYNC-588.1). An
 * account that another phone wrote counts for this one nowhere (ACCOUNTS-73.1), so the same
 * one is written once more; that nobody is signed in, whoever wrote it, is not. `guard`
 * throws inside the transaction when the sync may no longer write.
 */
export async function sendOwnAccount(
  database: Database,
  groupId: string,
  guard: () => void,
): Promise<void> {
  const before = await readSyncing(database, groupId);
  if (!before) return;
  let account: SyncAccount;
  try {
    account = await signedInAs(before);
  } catch {
    // The secure store cannot say who is signed in: the sync goes on without (SYNC-590.1).
    return;
  }
  await database.transaction(async (tx) => {
    guard();
    // The user can have left the group while the note was read, and it is of this device ID.
    const ledger = await readSyncing(tx, groupId);
    if (ledger?.device !== before.device) return;
    const member = await ownMember(tx, ledger);
    if (!member) return;
    const unit = storedJson(member.record, 'units', 'account') as
      { value: SyncAccount; stamp: SyncStamp } | undefined;
    if (
      sameSyncUnitValue('account', unit?.value ?? null, account) &&
      (account === null || unit?.stamp.device === ledger.device)
    )
      return;
    await writeLocalChange(
      tx,
      ledger,
      'member',
      member.id,
      { account },
      undefined,
      true,
    );
  });
}
