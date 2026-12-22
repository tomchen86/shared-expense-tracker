// One printed row of a receipt: what the lines on it say together.
import { datesIn, type PrintedDate } from './receipt-dates';
import { labelOf, type Label } from './receipt-labels';
import { isCard, isQuantity, isTime, type Cell } from './receipt-text';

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
   * whole or is in another currency.
   */
  minor?: number;
  dates: readonly PrintedDate[];
  hasTime: boolean;
  /** Whether it prints a card's number. */
  hasCard: boolean;
  /** For each amount on it that says a currency, whether that is the expense's. */
  currencies: readonly boolean[];
}

const ITEMS = /^ [i1l]tems? /;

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
    .map((line, at) =>
      // A number in a line of its own is a word only as the count of `Items`.
      /^\d+$/.test(line.text) && ITEMS.test(said[at + 1]?.words ?? '')
        ? ` ${line.text} `
        : line.words,
    )
    .join('')
    .replace(/ {2,}/g, ' ');
  const numbers = text.match(/\d+(?:[.,]\d+)*/g) ?? [];
  const priced = lines.flatMap((line) => line.amounts);
  const hasName = !isQuantity(words, numbers.length > priced.length);
  const label: Label = hasName ? labelOf(words) : {};
  const names = said.map((line) => line.name).filter(Boolean);
  let name = hasName ? names.join(' ') : '';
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
  /** Whether the last amount so far was read. */
  let isRead = true;
  let before: Line | undefined;
  for (const line of lines) {
    line.amounts.forEach((amount, index) => {
      const printed = index ? undefined : before;
      if (!words && amount.code) name = amount.code;
      // It is in the expense's currency only when all that names one says so.
      const marks = [
        label.code && label.code === currency,
        printed?.isOwn,
        amount.isOwn,
        words && amount.code ? false : undefined,
      ].filter((mark) => mark !== undefined);
      const isOwn = marks.every(Boolean);
      if (marks.length) currencies.push(isOwn);
      if (amount.isForOne || printed?.text.endsWith('@')) return;
      // Only an item has a count: a number before another amount is a part of it.
      isRead = isOwn && !(amount.isCounted && !isItem);
      if (!isRead) return;
      const right = line.left + (line.right - line.left) * amount.end;
      amounts.push({
        minor: amount.minor,
        right,
        isApart: line.kind === 'amount',
      });
    });
    if (line.hasBroken) isRead = false;
    before = line.code && said.includes(line) ? undefined : line;
  }
  const last = isRead ? amounts.at(-1)?.minor : undefined;
  const hasCard = isCard(text);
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
