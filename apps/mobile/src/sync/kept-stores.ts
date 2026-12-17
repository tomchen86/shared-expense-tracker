import {
  sameSyncUnitValue,
  winningSyncUnit,
  type SyncStamp,
  type SyncStore,
} from '@shared-expense/domain';
import { keptStoreStamp, syncStore } from '../ledger/expenses';
import { takeStore } from '../ledger/merged-expense';
import type { Database } from '../storage';
import { sendKeptSplits } from './kept-splits';
import {
  SyncEventTooLargeError,
  writeStoreEvent,
  type SharedGroup,
} from './records';
import { storedJson } from './stored-json';

interface Row {
  id: string;
  storeName: string | null;
  storeAddress: string | null;
  storeLatitude: number | null;
  storeLongitude: number | null;
  storeStamp: string | null;
  record: string | null;
}

type StoreUnit = { value: SyncStore; stamp: SyncStamp };

/**
 * Settles the stores the app that did not sync stores left unsent in the shared ledger
 * `groupId`, in one transaction, after the download that comes before a sync's upload
 * (SYNC-411.3): each is written as an event, or gives way to the store unit its record
 * holds. Only expenses whose stored store differs from that unit, or that keep a stamp,
 * are settled. Then, in the same transaction, the ways that app left unsent are written as
 * events (SYNC-437.3). Rejects, having written nothing, when the local data cannot be
 * written. Resolves with whether it changed anything.
 * ponytail: every sync reads each expense of the ledger with its record, and the code
 * compares the two (storedJson: no statement reads what a record holds); keep a column of
 * settled expenses if that ever shows up in a profile.
 */
export async function sendKeptStores(
  database: Database,
  groupId: string,
  check: () => void,
): Promise<boolean> {
  return database.transaction(async (tx) => {
    check();
    // A read-only copy writes no event (SYNC-302.1).
    const [group] = await tx.all<SharedGroup>(
      'SELECT groupId, device FROM sync_groups WHERE groupId = ? AND readOnly IS NULL',
      [groupId],
    );
    if (!group) return false;
    const rows = await tx.all<Row>(
      `SELECT e.id, e.storeName, e.storeAddress, e.storeLatitude, e.storeLongitude,
         e.storeStamp, s.record
       FROM expenses e LEFT JOIN sync_records s
         ON s.groupId = e.spaceId AND s.type = 'expense' AND s.id = e.id
       WHERE e.spaceId = ? ORDER BY e.id`,
      [groupId],
    );
    let changed = false;
    for (const row of rows) {
      const held = storedJson(row.record, 'units', 'store') as
        StoreUnit | undefined;
      // Only an expense that keeps a stamp, or whose stored store differs from that unit's.
      const unit: Record<string, unknown> = {
        name: null,
        address: null,
        latitude: null,
        longitude: null,
        ...(storedJson(row.record, 'units', 'store', 'value') as object),
      };
      if (
        row.storeStamp === null &&
        row.storeName === unit.name &&
        row.storeAddress === unit.address &&
        row.storeLatitude === unit.latitude &&
        row.storeLongitude === unit.longitude
      )
        continue;
      const stored =
        row.storeName === null
          ? null
          : syncStore({
              name: row.storeName,
              address: row.storeAddress,
              latitude: row.storeLatitude,
              longitude: row.storeLongitude,
            });
      const kept = keptStoreStamp(row.storeStamp);
      // The kept stamp's time and counter, under the device this phone syncs the ledger as.
      const mine = kept && {
        value: stored,
        stamp: { ms: kept.ms, counter: kept.counter, device: group.device },
      };
      const send = mine
        ? !held || winningSyncUnit('store', held, mine) === mine
        : !held && stored !== null;
      if (send) {
        try {
          await writeStoreEvent(tx, group, row.id, stored, mine?.stamp);
        } catch (error) {
          // It stays on this phone only, as it is, and is tried again at every sync.
          // An oversized event leaves the stored value and stamp here for the next sync (SYNC-488.1).
          if (error instanceof SyncEventTooLargeError) continue;
          throw error;
        }
        changed = true;
      } else if (held && !sameSyncUnitValue('store', held.value, stored)) {
        // The record's store, and the time it was last edited when it differs (SYNC-390.3).
        await takeStore(tx, row.id, held.value, held.stamp.ms, true);
        changed = true;
      }
      if (row.storeStamp !== null)
        await tx.run('UPDATE expenses SET storeStamp = NULL WHERE id = ?', [
          row.id,
        ]);
    }
    return (await sendKeptSplits(tx, group)) || changed;
  });
}
