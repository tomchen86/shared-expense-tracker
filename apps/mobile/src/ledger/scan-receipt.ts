import type { ReceiptLine } from '@shared-expense/domain';
import type { ReceiptSource } from './receipt-scanner';

/**
 * Whether receipts can be scanned on this phone, for a screen that is to offer it (LEDGER-560.1).
 * Never rejects.
 */
export const canScanReceipts: () => Promise<boolean> = () =>
  Promise.reject(new Error('Not built yet'));

/**
 * Has the system download the document camera ahead of the first scan with it, where it is not
 * downloaded yet (LEDGER-562.1). Never rejects, and does not say whether the system will. No screen
 * waits for it: it may resolve at once, or only when the system has answered, if it ever does.
 */
export const downloadScanner: () => Promise<void> = () =>
  Promise.reject(new Error('Not built yet'));

/** How a scan ended. */
export type ReceiptScan =
  /** Every page's text, for `readReceipt`: a page with none on it is an empty one. */
  | { outcome: 'text'; pages: ReceiptLine[][] }
  /** Nothing was chosen, or a later scan took this one's place: nothing to do or to say. */
  | { outcome: 'cancelled' }
  | {
      outcome: 'notRead';
      /**
       * `camera`: the app may not use it. `tooLong`: more pages than a receipt has.
       * `unreadable`: it could not be opened, a part of it could not be read, or it has no text.
       * `notDownloaded`: the document camera is not on the phone yet, and the system was asked to
       * download it. `noScanner`: this phone cannot have it, or cannot scan at all.
       */
      reason:
        'camera' | 'tooLong' | 'unreadable' | 'notDownloaded' | 'noScanner';
    };

/**
 * Lets the user choose a receipt from `source` and reads its text on the phone (LEDGER-541.2).
 * Calls `onReading` once something was chosen and its text is still to be read (LEDGER-542.1).
 * Ends as cancelled, and goes no further, once `ended` is aborted (LEDGER-588.1). Never rejects.
 */
export const scanReceipt: (
  source: ReceiptSource,
  onReading?: () => void,
  ended?: AbortSignal,
) => Promise<ReceiptScan> = async () => ({ outcome: 'cancelled' }); // a stub: nothing is scanned yet
