import type { ReceiptReading } from './receipt';

/**
 * Reads a Taiwan e-invoice from the QR codes on a receipt's pages, each given as the bytes in it,
 * in any order (LEDGER-595.1 to LEDGER-598.1). Undefined when they are no invoice's; of more than
 * one invoice, nothing is read. `textOfBig5` gives the text that bytes are in Big5, or null when
 * they are none: JavaScript on a phone does not know that encoding.
 */
export function readInvoice(
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- a stub: nothing is read yet
  codes: readonly Uint8Array[],
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- a stub: nothing is read yet
  textOfBig5: (bytes: Uint8Array) => string | null,
): ReceiptReading | undefined {
  return undefined;
}
