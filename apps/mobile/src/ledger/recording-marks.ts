import type { Database } from '../storage';

/**
 * What is done of the setup for recording payments, as far as this phone keeps it (SHELL-154.1):
 *
 * - `shortcutRan`: the shortcut is there and may hand the app a payment, which a run that ended well
 *   shows, and a payment that came in too (SHELL-126.2, SHELL-153.1).
 * - `paymentCameIn`: a payment has come in on this phone (LEDGER-780.1).
 */
export type RecordingMark = 'shortcutRan' | 'paymentCameIn';

// This is the only file that reads or writes the marks, and it knows nothing of what they mean: who
// sets one, and what goes with it, is up to its callers. They lie beside the database and never in it,
// as `phoneMark` of storage/phone-preferences has it. jest.setup.cjs stands in for this file, so that
// every phone in a test starts with nothing done (recording-marks-stand-in).

/** Whether `mark` is set on the phone of `database`. Rejects when that cannot be read (SHELL-155.1). */
export function isMarked(
  database: Database,
  mark: RecordingMark,
): Promise<boolean> {
  return notBuilt(database, mark);
}

/**
 * Sets `mark` on the phone of `database`, or takes it away. Setting one that is set and taking away one
 * that is not change nothing. Once it resolves, a relaunch finds it so. Rejects when it could not be
 * saved: the mark is then as it was (SHELL-155.1, LEDGER-782.1).
 */
export function keepMark(
  database: Database,
  mark: RecordingMark,
  isSet: boolean,
): Promise<void> {
  return notBuilt(database, mark, isSet);
}

const notBuilt = (...asked: unknown[]) =>
  Promise.reject(new Error(`Not built yet: ${asked.length}`));
