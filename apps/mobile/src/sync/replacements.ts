import type { Database } from '../storage';

// How many times the local data has been replaced, by an import or a transfer, since the
// app opened it: a sync round that began before a replacement ends without writing the
// answers to its downloads and uploads (SYNC-323.2). Counted inside the transaction that
// replaces the data, so a round's write that runs after it sees the new count.
const replacements = new WeakMap<Database, number>();

export const localDataReplacements = (database: Database) =>
  replacements.get(database) ?? 0;

/** Called inside the transaction that replaces all the local data. */
export function countLocalDataReplacement(database: Database) {
  replacements.set(database, localDataReplacements(database) + 1);
}
