/**
 * One line of a page's text and the level box around it, on a page turned so that its text reads
 * upright. `x` and `width` are fractions of the page's width, `y` and `height` of its height, from
 * the page's top left corner.
 */
export interface ReceiptLine {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /**
   * How far the text itself, not its box, falls from left to right: the fraction of the page's
   * height that it would fall over the page's whole width. Below 0 when it rises, 0 in a PDF's own
   * text and for a line that runs up or down the page.
   */
  slope: number;
}

/** What was read of a receipt. What was not read is missing. */
export interface ReceiptReading {
  totalMinor?: number;
  /** YYYY-MM-DD. */
  date?: string;
  store?: string;
  items: { name?: string; amountMinor?: number }[];
  /** What the receipt adds to everything bought, or takes off it when negative. */
  adjustments: { name?: string; amountMinor: number }[];
  /** The items and the adjustments together, minus the total. */
  differenceMinor?: number;
}

/** Reads a receipt from its pages' text, in the expense's currency (LEDGER-500.1). */
export function readReceipt(
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- a stub: nothing is read yet
  pages: readonly (readonly ReceiptLine[])[],
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- a stub: nothing is read yet
  currency: string,
): ReceiptReading {
  return { items: [], adjustments: [] };
}
