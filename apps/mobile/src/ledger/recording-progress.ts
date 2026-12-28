import type { Database } from '../storage';
import { isMarked, keepMark, type RecordingMark } from './recording-marks';

// What is done of the setup for recording payments, between what shows that it is, a run of the shortcut
// or a payment that comes in, and the screens that say so. Nobody here ever waits for a phone that fails:
// what it cannot read or save counts as not done (SHELL-155.1, LEDGER-782.1). Not in recording-marks, which
// every test has a stand-in for: that would have to do all of this too.

export type RecordingProgress = Record<RecordingMark, boolean>;

/** What this phone has kept. Never rejects. */
export async function readRecordingProgress(
  database: Database,
): Promise<RecordingProgress> {
  const isDone = (mark: RecordingMark) =>
    isMarked(database, mark).catch(() => false);
  const [shortcutRan, paymentCameIn] = await Promise.all([
    isDone('shortcutRan'),
    isDone('paymentCameIn'),
  ]);
  return { shortcutRan, paymentCameIn };
}

type Listener = (changed: Partial<RecordingProgress>) => void;

const listeners = new WeakMap<Database, Set<Listener>>();

/**
 * Calls `listener` with what is done from now on, or no longer is, each time that this changes
 * (SHELL-156.1). Returns the function that ends it.
 */
export function subscribeToRecordingProgress(
  database: Database,
  listener: Listener,
): () => void {
  let subscribers = listeners.get(database);
  if (!subscribers) {
    subscribers = new Set();
    listeners.set(database, subscribers);
  }
  subscribers.add(listener);
  return () => {
    subscribers.delete(listener);
  };
}

/** Told once, of all of `marks` together, so that no screen shows one of them without the others. */
async function keep(
  database: Database,
  marks: readonly RecordingMark[],
  isDone: boolean,
) {
  const changed: Partial<RecordingProgress> = {};
  await Promise.all(
    marks.map(async (mark) => {
      try {
        await keepMark(database, mark, isDone);
      } catch {
        // Not saved is not done, also when it was to be taken away.
        if (isDone) return;
      }
      changed[mark] = isDone;
    }),
  );
  for (const listener of listeners.get(database) ?? []) listener(changed);
}

/** The shortcut has run, and ended well or not (SHELL-126.2, SHELL-127.2). Never rejects. */
export const keepShortcutRun = (database: Database, endedWell: boolean) =>
  keep(database, ['shortcutRan'], endedWell);

/**
 * A payment has come in on this phone (LEDGER-780.1), which on an iPhone also shows what a run does
 * (SHELL-153.1). Resolves once the phone has kept it, or could not. Never rejects.
 */
export const keepPaymentCameIn = (database: Database) =>
  keep(database, ['shortcutRan', 'paymentCameIn'], true);
