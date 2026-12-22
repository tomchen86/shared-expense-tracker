import type { ReceiptLine } from '@shared-expense/domain';
import type { ReceiptSource } from './receipt-scanner';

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
       */
      reason: 'camera' | 'tooLong' | 'unreadable';
    };

/**
 * Lets the user choose a receipt from `source` and reads its text on the phone (LEDGER-541.1).
 * Calls `onReading` once something was chosen and its text is still to be read (LEDGER-542.1).
 * Never rejects.
 */
export const scanReceipt: (
  source: ReceiptSource,
  onReading?: () => void,
) => Promise<ReceiptScan> = async () => ({ outcome: 'cancelled' }); // a stub: nothing is scanned yet
