import { compareSyncStamps, type SyncStamp, type SyncUnits } from './sync';

/** What the rule for possible duplicates reads of one expense of a shared ledger (SYNC-201.2). */
export interface SyncDuplicateCandidate {
  id: string;
  created: SyncStamp;
  seeded: boolean;
  unitStamps: Partial<Record<keyof SyncUnits['expense'], SyncStamp>>;
  /** YYYY-MM-DD */
  date: string;
  amountMinor: number;
  currency: string;
  /** Whether the expense is in the trash. */
  trashed: boolean;
}

/** A creation stamp alone, or one left only on the optional store, is insufficient (SYNC-483.1). */
function hasEvidence({ unitStamps, created }: SyncDuplicateCandidate) {
  const required = [
    'title',
    'date',
    'note',
    'category',
    'money',
    'trashed',
  ] as const;
  return required.some((name) => {
    const stamp = unitStamps?.[name];
    return stamp && compareSyncStamps(stamp, created) === 0;
  });
}

/** A possible duplicate on this phone, and the earlier expense it is compared with. */
export interface SyncPossibleDuplicate {
  /** The ID of the possible duplicate: the expense of the pair that was created later. */
  id: string;
  /** The ID of the other expense of the pair. */
  of: string;
}

/**
 * The pairs of a shared ledger that the phone whose device ID is `device` shows as possible
 * duplicates (SYNC-201.2). `distinct` holds the two expense IDs of each "not a duplicate"
 * record of the ledger.
 */
export function possibleSyncDuplicates({
  device,
  expenses,
  distinct,
}: {
  device: string;
  expenses: readonly SyncDuplicateCandidate[];
  distinct: readonly (readonly [string, string])[];
}): SyncPossibleDuplicate[] {
  const pairKey = (a: string, b: string) =>
    JSON.stringify(a < b ? [a, b] : [b, a]);
  const settled = new Set(distinct.map(([a, b]) => pairKey(a, b)));
  const ordered = expenses
    .filter((expense) => !expense.trashed && hasEvidence(expense))
    .sort(
      (a, b) =>
        compareSyncStamps(a.created, b.created) ||
        Number(a.id > b.id) - Number(a.id < b.id),
    );
  // Only earlier expenses with the same values and the opposite recorder can pair.
  type Candidates = SyncDuplicateCandidate[];
  const earlier = new Map<string, { mine: Candidates; others: Candidates }>();
  const pairs: SyncPossibleDuplicate[] = [];
  for (const expense of ordered) {
    const key = JSON.stringify([
      expense.date,
      expense.amountMinor,
      expense.currency,
    ]);
    let alike = earlier.get(key);
    if (!alike) {
      alike = { mine: [], others: [] };
      earlier.set(key, alike);
    }
    const mine = expense.created.device === device;
    for (const other of mine ? alike.others : alike.mine) {
      if (expense.seeded && other.seeded) continue;
      if (!settled.has(pairKey(expense.id, other.id)))
        pairs.push({ id: expense.id, of: other.id });
    }
    (mine ? alike.mine : alike.others).push(expense);
  }
  return pairs;
}
