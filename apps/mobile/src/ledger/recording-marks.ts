import type { Database } from '../storage';
import { phoneMark } from '../storage/phone-preferences';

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

/** The files' names. Under another name a phone would have nothing done again. */
const NAMES: Record<RecordingMark, string> = {
  shortcutRan: 'recording-shortcut-ran',
  paymentCameIn: 'recording-payment-came-in',
};

/** Whether `mark` is set on the phone of `database`. Rejects when that cannot be read (SHELL-155.1). */
export async function isMarked(
  database: Database,
  mark: RecordingMark,
): Promise<boolean> {
  return (await phoneMark(database, NAMES[mark])).isSet();
}

/**
 * Sets `mark` on the phone of `database`, or takes it away. Setting one that is set and taking away one
 * that is not change nothing. Once it resolves, a relaunch finds it so. Rejects when it could not be
 * saved: the mark is then as it was (SHELL-155.1, LEDGER-782.1).
 */
export async function keepMark(
  database: Database,
  mark: RecordingMark,
  isSet: boolean,
): Promise<void> {
  const file = await phoneMark(database, NAMES[mark]);
  if (isSet) file.set();
  else file.takeAway();
}
