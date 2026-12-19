import { useCallback, useState } from 'react';
import type { Database } from '../storage';
import { readSyncStatus, syncNoticesIn } from './notices';
import { useSyncedFocusEffect } from './use-synced-focus-effect';

const empty = { lines: [] as string[], unapplied: 0 };

/**
 * The sync messages and unapplied count under the shared ledger's title.
 * Refresh on focus and on changes to this ledger.
 */
export function useSyncNotices(
  database: Database,
  groupId: string | undefined,
  locale: string,
) {
  const [last, setLast] = useState<{
    groupId: string;
    status: Awaited<ReturnType<typeof readSyncStatus>>;
  }>();
  useSyncedFocusEffect(
    database,
    groupId,
    useCallback(() => {
      let active = true;
      if (groupId !== undefined)
        void readSyncStatus(database, groupId).then(
          (status) => {
            if (active) setLast({ groupId, status });
          },
          // The group's own read fails with it, and shows that.
          () => undefined,
        );
      return () => {
        active = false;
      };
    }, [database, groupId]),
  );
  return last && last.groupId === groupId
    ? syncNoticesIn(last.status, locale)
    : empty;
}
