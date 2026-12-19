import { listUnsentWays } from '../ledger/expenses';
import type { SqlExecutor } from '../storage';
import {
  SyncEventTooLargeError,
  writeLocalChange,
  type SharedGroup,
} from './records';

/**
 * Writes an event for each expense of the shared ledger whose way the app that did not sync
 * splits left unsent, by the expense's ID, inside the transaction that settles the stores
 * it left (SYNC-437.3): the money its record holds, carrying the stored way's split, based
 * on the stamp that money has, at the phone's next stamp. It becomes this phone's own money
 * change of the expense (SYNC-129.1); the stored expense stays as it is. A way whose event
 * would be too large stays on this phone only, and is tried again at every sync (SYNC-489.1). Resolves
 * with whether it wrote an event.
 */
export async function sendKeptSplits(
  tx: SqlExecutor,
  group: SharedGroup,
): Promise<boolean> {
  let wrote = false;
  for (const { id, money } of await listUnsentWays(tx, group.groupId)) {
    try {
      await writeLocalChange(tx, group, 'expense', id, { money });
    } catch (error) {
      if (error instanceof SyncEventTooLargeError) continue;
      throw error;
    }
    wrote = true;
  }
  return wrote;
}
