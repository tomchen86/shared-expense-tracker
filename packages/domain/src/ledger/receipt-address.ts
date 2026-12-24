import type { ReceiptLine } from './receipt';

/**
 * Whether a store's address is the one that a receipt prints, or another, from the receipt's text
 * page by page; undefined when the two do not say (LEDGER-662.1).
 */
export function compareReceiptAddress(
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- a stub until LEDGER-662.1 is implemented
  pages: readonly (readonly ReceiptLine[])[],
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- a stub until LEDGER-662.1 is implemented
  address: string,
): 'same' | 'another' | undefined {
  return undefined;
}
