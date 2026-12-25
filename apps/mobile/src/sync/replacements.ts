import type { Database } from '../storage';
import { untilInFront } from '../ui/back-in-app';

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

/**
 * How many of those replacements were transfers, and how many transfers the API has
 * answered are done: joining a group ends differently after each (SHARING-520.1,
 * SHARING-522.1). A value is never changed, so one that is kept says how it was then.
 */
export interface Transfers {
  readonly replaced: number;
  readonly done: number;
}

const transfers = new WeakMap<Database, Transfers>();

export const transfersOf = (database: Database): Transfers =>
  transfers.get(database) ?? { replaced: 0, done: 0 };

/** Called with `replaced` inside the transaction in which a transfer replaces the data. */
export function countTransfer(database: Database, what: keyof Transfers) {
  const now = transfersOf(database);
  transfers.set(database, { ...now, [what]: now[what] + 1 });
}

const waiting = new WeakMap<Database, (() => void)[]>();

/**
 * Called when the user agrees that the local data is replaced, by an import or by a
 * transfer: never by both at a time (SHARING-358.2). What `onceLoaded` is given from then on
 * waits for the function this returns, which is called once the app has started again on the
 * new data, or once nothing was replaced.
 */
export function holdUntilLoaded(database: Database): () => void {
  const shows: (() => void)[] = [];
  waiting.set(database, shows);
  return () => {
    waiting.delete(database);
    for (const show of shows) onceLoaded(database, show);
  };
}

/** Whether the local data is being replaced: from `holdUntilLoaded` to the end of that. */
export const isBeingReplaced = (database: Database) => waiting.has(database);

/**
 * Runs `show`, which shows an alert, once the app is as it is after loading and the user is
 * in it: at once, unless its data is being replaced or it is in the background.
 */
export function onceLoaded(database: Database, show: () => void) {
  const shows = waiting.get(database);
  if (shows) shows.push(show);
  else void untilInFront().then(show);
}
