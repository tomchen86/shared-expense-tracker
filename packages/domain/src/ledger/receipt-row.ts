// One printed row of a receipt: what the lines on it say together.
import { datesIn, type PrintedDate } from './receipt-dates';
import { labelOf, type Label } from './receipt-labels';
import { isTime, type Cell } from './receipt-text';

/** A line in its place on a page whose text is level: places are fractions of the page. */
export interface Line extends Cell {
  left: number;
  right: number;
  /** The height of its middle, from the top. */
  place: number;
  /** How tall its text is. */
  tall: number;
}

/** An amount that a row prints in the expense's currency. */
export interface RowAmount {
  minor: number;
  /** The place of its right edge. */
  right: number;
  /** Whether its line prints no words, so that it stands in a column. */
  isApart: boolean;
}

export interface Row {
  page: number;
  /** From left to right. */
  lines: readonly Line[];
  /** What it says besides its amounts, as `plain` gives it. */
  words: string;
  label: Label;
  /** What it prints as a name, unless it prints a card's number (LEDGER-518.1). */
  name?: string;
  amounts: readonly RowAmount[];
  /**
   * The last of its amounts, below 0 when it is taken off; missing when one behind it was not read
   * whole.
   */
  minor?: number;
  dates: readonly PrintedDate[];
  hasTime: boolean;
  /** Whether it prints a card's number. */
  hasCard: boolean;
  /** For each amount on it that says a currency, whether that is the expense's. */
  currencies: readonly boolean[];
}

/** Whole, with spaces or without, or with marks for all but its last numbers. */
const CARD =
  /(?:[x*#.\u2022\u00b7][ -]?){4,}\d{4}(?![\d.,])|(?:^|\D)\d{4}([ -]?)\d{4}\1\d{4}\1\d{4}(?!\d)|(?:^|\D)\d{4} \d{6} \d{5}(?!\d)/i;

/** All that a row says of a count, a weight or the price of one, each a line of its own. */
const QUANTITY =
  /^(?: (?:\d+|qty|quantity|each|ea|net|gross|tare|per|unit|units|kg|x))+ $/;

/** Reads the row that `lines`, from left to right, print together. */
export function rowOf(
  page: number,
  lines: readonly Line[],
  currency: string,
): Row {
  // A code alone in its line is the currency of the amount behind it. It is a name only when the row
  // prints no other words, such as `PEN` (LEDGER-502.1).
  const hasWords = lines.some(({ code, words }) => !code && words);
  const said = lines.filter(
    ({ code }) => !code || (!hasWords && code !== currency),
  );
  const text = lines.map((line) => line.text).join(' ');
  const words = said
    .map((line) => line.words)
    .join('')
    .replace(/ {2,}/g, ' ');
  const isQuantity = QUANTITY.test(words);
  const label: Label = isQuantity ? {} : labelOf(words);
  const names = said.map((line) => line.name).filter(Boolean);
  let name = isQuantity ? '' : names.join(' ');
  const isItem = !(
    label.total ||
    label.subtotal ||
    label.payment ||
    label.cash ||
    label.change ||
    label.charge ||
    label.tax
  );

  const currencies: boolean[] = [];
  const amounts: RowAmount[] = [];
  let isBroken = false;
  let before: Line | undefined;
  for (const line of lines) {
    if (line.amounts.length || line.hasBroken) isBroken = line.hasBroken;
    line.amounts.forEach((amount, index) => {
      const printed = index ? undefined : before;
      let isOwn =
        amount.isOwn ??
        printed?.isOwn ??
        (label.code ? label.code === currency : undefined);
      if (amount.code) {
        if (words) isOwn = false;
        else name = amount.code;
      }
      if (isOwn !== undefined) currencies.push(isOwn);
      const isForOne = amount.isForOne || printed?.text.endsWith('@');
      // Only an item has a count: a number before another amount is a part of it.
      const isPart = amount.isCounted && !isItem;
      if (isOwn === false || isForOne || isPart) return;
      const right = line.left + (line.right - line.left) * amount.end;
      amounts.push({
        minor: amount.minor,
        right,
        isApart: line.kind === 'amount',
      });
    });
    before = line.code && said.includes(line) ? undefined : line;
  }
  const last = isBroken ? undefined : amounts.at(-1)?.minor;
  const hasCard = /\d{4}/.test(text) && CARD.test(text);
  return {
    page,
    lines,
    words,
    label,
    name: hasCard ? undefined : name || undefined,
    amounts,
    minor: last && label.discount ? -Math.abs(last) : last,
    dates: lines.flatMap((line) => datesIn(line.text)),
    hasTime: isTime(text),
    hasCard,
    currencies,
  };
}
