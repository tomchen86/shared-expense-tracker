import type { SyncAccount } from '@shared-expense/domain';
import type { Provider } from '@shared-expense/domain/api';
import {
  judgeSignInProof,
  type ProofVerdict,
  type SignInProof,
} from '@shared-expense/domain/crypto';
import type { Database } from '../storage';
import { storedJson } from '../sync/stored-json';
import { askForKeys, keptKeys } from './provider-keys';

/** The proof of a sign-in, and what the phone that shows it wants. */
export interface ShownProof extends SignInProof {
  groupId: string;
  /** The phone whose place the other one is to take. */
  replacedDeviceId: string;
}

/** The app's IDs at each provider: at Apple its bundle ID, at Google none (ACCOUNTS-65.1). */
const APP_IDS: Record<Provider, readonly string[]> = {
  apple: ['com.tomchen.sharedexpensetracker'],
  google: [],
};

/**
 * The account unit of the member whom the replaced phone stands for in the group, as the
 * phone has it now; undefined when that phone stands for no member of a shared ledger
 * (ACCOUNTS-66.1), and when another phone wrote the unit (ACCOUNTS-73.1).
 */
async function accountOfReplaced(
  database: Database,
  { groupId, replacedDeviceId }: ShownProof,
): Promise<SyncAccount | undefined> {
  // One statement, so that the roster and the members are those of one moment.
  const members = await database.all<{
    id: string;
    entry: string;
    record: string;
  }>(
    `SELECT m.id, d.record AS entry, r.record
     FROM sync_groups s
     JOIN sync_records d ON d.groupId = s.groupId AND d.type = 'device' AND d.id = ?
     JOIN group_members m ON m.groupId = s.groupId
     JOIN sync_records r ON r.groupId = s.groupId AND r.type = 'member' AND r.id = m.id
     WHERE s.groupId = ? AND s.readOnly IS NULL`,
    [replacedDeviceId, groupId],
  );
  const record = members.find(
    ({ id, entry }) =>
      storedJson(entry, 'units', 'member', 'value', 'memberId') === id,
  )?.record;
  const account = (...path: string[]) =>
    storedJson(record, 'units', 'account', ...path);
  return account('stamp', 'device') === replacedDeviceId
    ? (account('value') as SyncAccount)
    : undefined;
}

/**
 * Whether the person at the other phone is the member whom the replaced phone stands for, by what
 * this phone knows of the group (ACCOUNTS-65.1, ADR-0103). It writes nothing down.
 */
export async function checkSignInProof(
  database: Database,
  shown: ShownProof,
): Promise<ProofVerdict> {
  const { provider, groupId } = shown;
  const judge = async () => {
    const account = await accountOfReplaced(database, shown);
    return judgeSignInProof({
      proof: shown,
      appIds: APP_IDS[provider],
      groupId,
      account,
      keys: keptKeys(provider),
    });
  };
  const verdict = await judge();
  if (verdict !== 'unknown') return verdict;
  await askForKeys(provider);
  // Judged anew: the group can have changed while the provider was asked.
  return judge();
}
