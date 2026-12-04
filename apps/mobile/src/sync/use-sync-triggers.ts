import { useEffect } from 'react';
import { apiUrl } from '../sharing/api-address';
import type { Database } from '../storage';
import { syncGroup } from './loop';
import { UNSENT_EVENTS, subscribeToUnsentEvents } from './records';

/**
 * Starts a sync of a ledger once this phone has saved an unsent event of it (SYNC-88.1).
 * Saving does not wait for it. The syncs of the app's opening are the doorbell's, which
 * waits for each ledger's connection first (SYNC-89.4, SYNC-371.1; sharing/use-doorbell.ts).
 * A build that names no API starts none, and reads nothing for one (SYNC-93.1).
 */
export function useSyncTriggers(database: Database | undefined) {
  useEffect(() => {
    if (!database) return undefined;
    const sync = (groupId: string, url: string) =>
      void syncGroup(database, { apiUrl: url, groupId }).catch(() => undefined);

    const asked = new Set<string>();
    const unsubscribe = subscribeToUnsentEvents((groupId, position) => {
      const url = apiUrl();
      if (!url || asked.has(groupId)) return;
      asked.add(groupId);
      // Read once the transaction that wrote the event has ended: the event is there
      // only if the change was saved.
      void database
        .all(
          `SELECT 1 FROM ${UNSENT_EVENTS} WHERE groupId = ? AND position >= ? LIMIT 1`,
          [groupId, position],
        )
        .then(
          (saved) => {
            asked.delete(groupId);
            if (saved.length > 0) sync(groupId, url);
          },
          () => asked.delete(groupId),
        );
    });
    return unsubscribe;
  }, [database]);
}
