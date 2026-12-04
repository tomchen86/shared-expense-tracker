import type { Database } from '../storage';

// What the code that changes this phone's shared ledgers and requests tells the doorbell
// (doorbell.ts), which keeps a connection for each of them that it should (SYNC-370.2,
// SHARING-393.2). It has no timer to look again by itself.

/**
 * - `changed`: a ledger or a request may have come, gone or changed state: look again.
 * - `replaced`: all of the phone's data was replaced, by an import or a move. Close every
 *   connection; what the new data asks for connects at the next opening of the app.
 * - `sent`: the user sent the request under this code, which waits for approval from
 *   then on: look again, and hold it back no more.
 */
export type DoorbellSignal =
  { kind: 'changed' } | { kind: 'replaced' } | { kind: 'sent'; code: string };

type Listener = (signal: DoorbellSignal) => void;

const listeners = new WeakMap<Database, Set<Listener>>();

/** Tells the doorbell of this database, when one runs. */
export function tellDoorbell(
  database: Database,
  signal: DoorbellSignal = { kind: 'changed' },
) {
  for (const listener of [...(listeners.get(database) ?? [])]) {
    listener(signal);
  }
}

/** Calls `listener` with each signal for this database. Returns the function that ends it. */
export function listenForDoorbell(database: Database, listener: Listener) {
  let set = listeners.get(database);
  if (!set) {
    set = new Set();
    listeners.set(database, set);
  }
  set.add(listener);
  return () => {
    set.delete(listener);
  };
}
