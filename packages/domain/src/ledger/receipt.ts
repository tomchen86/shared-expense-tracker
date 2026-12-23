import { currencyDecimals } from './money';
import { dateOf } from './receipt-dates';
import { storeOf } from './receipt-store';
import { isNoExpense, sumUp, type Sum } from './receipt-sum';
import {
  datedRowsOf,
  rowsIn,
  rowsWithout,
  sheetOf,
  waysTogether,
  type Sheet,
  type Way,
} from './receipt-ways';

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

/** What the rows say, and the ways to set the amounts between two rows that may be right. */
interface Reading {
  sum: Sum;
  ways: readonly (readonly Way[])[];
}

/**
 * Sets the amounts that stand between two rows in the nearest way in which the items come to the
 * total or, when there is none, two figures state it. Without such a way they were not read, and
 * neither were they when another such way gives another total (LEDGER-503.1).
 */
function readSheets(sheets: readonly Sheet[], currency: string): Reading {
  const open = sheets.flatMap(({ amounts, read }) =>
    amounts
      .filter(({ isFixed }) => !isFixed)
      .map(({ line, choices }) => ({
        line,
        beside: choices.map(({ row }) => read[row]),
      })),
  );
  const tried = (open.length ? waysTogether(sheets) : []).map((ways) => ({
    ways,
    sum: sumUp(
      ways.flatMap((way, page) => rowsIn(sheets[page], way, currency)),
    ),
  }));
  const whole = tried.filter(({ sum }) => sum.difference === 0);
  const right = whole.length
    ? whole
    : tried.filter(({ sum }) => (sum.settled?.stated ?? 0) > 1);
  const totals = new Set(right.map(({ sum }) => sum.settled?.minor));
  if (totals.size === 1)
    return { sum: right[0].sum, ways: right.map(({ ways }) => ways) };

  const rows = sheets.flatMap(rowsWithout);
  const sum = sumUp(rows);
  // One of them beside a total or a payment may be its amount, and what was read there another's.
  const isDoubtful = open.some(
    ({ line, beside }) =>
      line.amounts.some(({ minor }) => minor !== sum.settled?.minor) &&
      beside.some(({ label }) => label.total || label.payment),
  );
  return { sum: isDoubtful ? sumUp(rows, true) : sum, ways: [[]] };
}

/** Reads a receipt from its pages' text, in the expense's currency (LEDGER-500.1). */
export function readReceipt(
  pages: readonly (readonly ReceiptLine[])[],
  currency: string,
): ReceiptReading {
  const nothing: ReceiptReading = { items: [], adjustments: [] };
  if (currencyDecimals(currency) !== 2) return nothing;

  const sheets = pages.map((lines, page) => sheetOf(lines, page, currency));
  const { sum, ways } = readSheets(sheets, currency);
  const { settled, items, adjustments, difference } = sum;
  if (
    isNoExpense(sum) ||
    !(settled || items.some(({ minor }) => minor !== undefined))
  )
    return nothing;

  const store = storeOf(sum);
  // A date between two rows is read only when it makes no difference on which of them it stands,
  // in each of the ways that may be right.
  const [date, ...others] = ways.flatMap((way) =>
    [false, true].map((isOther) =>
      dateOf(
        sheets.flatMap((sheet, page) => datedRowsOf(sheet, way[page], isOther)),
        currency,
      ),
    ),
  );
  return {
    ...(settled && { totalMinor: settled.minor }),
    ...(date && others.every((other) => other === date) && { date }),
    ...(store && { store }),
    items: items.map(({ name, minor }) => ({
      ...(name && { name }),
      ...(minor !== undefined && { amountMinor: minor }),
    })),
    adjustments: adjustments.map(({ name, minor }) => ({
      ...(name && { name }),
      amountMinor: minor,
    })),
    ...(difference !== undefined && { differenceMinor: difference }),
  };
}
