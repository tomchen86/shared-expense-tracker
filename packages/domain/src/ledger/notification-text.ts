import { MAX_AMOUNT_MINOR, currencyDecimals } from './money';
import {
  ABOVE_ZERO,
  ANY_SPACE,
  BEHIND,
  DECIMAL_MARK,
  DIGIT,
  FRONT,
  GAP,
  GAP_AND_MINUS,
  LETTER,
  SEPARATOR,
  SHORT,
  SPACE,
  STARTS,
  WITH_DECIMALS,
} from './notification-amount';
import {
  currenciesOfSign,
  isCents,
  readMark,
  type Mark,
} from './notification-currency';

/** An amount that a notification's text holds (LEDGER-705.1). */
export interface NotificationAmount {
  amountMinor: number;
  currency: string;
}

/** An amount where it stands in its text, from the first of its number and its marks to the last. */
export interface AmountInText {
  start: number;
  end: number;
  /** Its number and its marks, each from its start to its end. */
  parts: { start: number; end: number }[];
  /** Null when no expense can hold it (LEDGER-707.1). */
  amount: NotificationAmount | null;
}

// Digits with one separator between two of them, and the parts of a number between its spaces,
// which it has only behind a digit above zero (LEDGER-689.1).
const DIGITS = `${DIGIT}+(?:${SEPARATOR}${DIGIT}+)*`;
const NUMBER = `(?:${STARTS}${DIGIT}*(?:${SEPARATOR}${DIGIT}+)*(?:${SPACE}${DIGIT}{3}(?!${DIGIT})(?:${SEPARATOR}${DIGIT}+)*)*|${DECIMAL_MARK}?${DIGITS})`;
/** As many spaces as a number can have. */
const MOST_SPACES = 4;

const numbers = new RegExp(NUMBER, 'g');
// A mark counts in front of zero too: it is then not that of the number before it.
const ANY_WITH_DECIMALS = `(?:${WITH_DECIMALS}|(?:${DECIMAL_MARK}?${DIGITS})?${DECIMAL_MARK}${DIGIT}{2}(?!${DIGIT}))`;
const marksInFront = new RegExp(
  `(?:(${FRONT})(${GAP_AND_MINUS})(?=${DECIMAL_MARK}?${DIGIT})|((?<!${LETTER})(?:${SHORT})\\.?)(${GAP_AND_MINUS})(?=${ANY_WITH_DECIMALS}))`,
  'g',
);
const markBehind = new RegExp(`(${GAP})(${BEHIND})`, 'y');
const shortMarkBehind = new RegExp(`(${GAP})((?:${SHORT})(?!${LETTER}))`, 'y');
const startsAboveZero = new RegExp(STARTS, 'y');
const startsWithDecimals = new RegExp(WITH_DECIMALS, 'y');
const endsWithDecimals = new RegExp(`${DECIMAL_MARK}${DIGIT}{2}$`);
const aboveZero = new RegExp(ABOVE_ZERO);
const space = new RegExp(SPACE, 'g');
const anySpace = new RegExp(ANY_SPACE);
const firstOfGroups = new RegExp(`^${DIGIT}{1,3}$`);
const group = new RegExp(`^${DIGIT}{3}$`);
// The dot stands for no line break.
const partOfDate = new RegExp(`${DIGIT}(?!${ANY_SPACE}).$`);
const separators = new RegExp(`${SEPARATOR}|${SPACE}`, 'g');
const decimalMark = new RegExp(DECIMAL_MARK);
// Characters that make a number a hundred times as large, or more (LEDGER-707.1). With a space
// between, one can also be of a name: `500 千葉火鍋`, `遠百 500`.
const TIMES = '[百佰千仟万萬만亿億兆]';
const timesBefore = new RegExp(`${TIMES}$|${DIGIT}${TIMES}${GAP}$`);
const timesBehind = new RegExp(`${TIMES}|${GAP}${TIMES}${BEHIND}`, 'y');

/** A mark beside a number. */
interface Side extends Mark {
  /** The place of the mark itself, without what else belongs to it. */
  from: number;
  to: number;
  /** Whether no space parts it from the number. */
  touches: boolean;
  /** Whether the two make an amount for LEDGER-689.1: the number is above zero. */
  counts: boolean;
}

/** A number with a mark on one of its sides, or on both. */
interface Marked {
  start: number;
  end: number;
  front?: Side;
  behind?: Side;
  /** Whether the mark in front is that of the number before too. */
  shared?: boolean;
  /** Whether it keeps a mark from another number, with which that would be an amount. */
  keeps?: boolean;
}

const matchesAt = (pattern: RegExp, text: string, at: number) => {
  pattern.lastIndex = at;
  return pattern.exec(text);
};

const side = (
  text: string,
  from: number,
  mark: string,
  gap: string,
  counts: boolean,
): Side => ({
  ...readMark(text, from, from + mark.length),
  from,
  to: from + mark.length,
  touches: !anySpace.test(gap),
  counts,
});

/** The marks in front of a number, by where their numbers start: behind a mark's own dot. */
function readMarksInFront(text: string) {
  const found = new Map<number, Side>();
  for (const match of text.matchAll(marksInFront)) {
    const [whole, mark, gap, short, shortGap] = match;
    const start = match.index + whole.length;
    const counts =
      matchesAt(
        short === undefined ? startsAboveZero : startsWithDecimals,
        text,
        start,
      ) !== null;
    found.set(
      start,
      side(text, match.index, mark ?? short, gap ?? shortGap, counts),
    );
  }
  return found;
}

/** The mark behind the number that ends at `end` and has `parts` between its spaces. */
function readMarkBehind(text: string, end: number, parts: readonly string[]) {
  const last = parts[parts.length - 1];
  const match =
    matchesAt(markBehind, text, end) ??
    (endsWithDecimals.test(last)
      ? matchesAt(shortMarkBehind, text, end)
      : null);
  if (!match) return undefined;
  const [, gap, mark] = match;
  const counts = parts.some((part) => aboveZero.test(part));
  return side(text, end + gap.length, mark, gap, counts);
}

/** Whether the spaces between `parts`, which start at `start`, group the digits of one number (LEDGER-706.1). */
const isGrouped = (text: string, start: number, parts: readonly string[]) =>
  firstOfGroups.test(parts[0]) &&
  parts.slice(1, -1).every((part) => group.test(part)) &&
  !partOfDate.test(text.slice(Math.max(0, start - 2), start));

/**
 * Which has the mark between two numbers, `first` with its own marks and `second` as its digits, with
 * `front` before them: one of the two, or both. Undefined when there are two marks, or only one of
 * the numbers has any (LEDGER-705.1).
 */
function ownerOfMark(
  text: string,
  first: Marked,
  front: Side,
  second: string,
): 'first' | 'second' | 'both' | undefined {
  const { behind } = first;
  if (!behind || front.start >= behind.end) return undefined;
  const signOf = ({ from, to }: Side) => currenciesOfSign(text.slice(from, to));
  const touched = front.touches ? ('second' as const) : ('first' as const);
  const touchesOne = front.touches !== behind.touches;
  const secondLooksPaid = endsWithDecimals.test(second);

  if (front.from < behind.to) {
    if (touchesOne) return touched;
    // A code goes with a sign in front of the first number that can name its currency.
    const code = text.slice(front.from, front.to);
    return !secondLooksPaid &&
      first.front &&
      signOf(first.front)?.includes(code)
      ? 'first'
      : 'both';
  }

  // A sign, and beside it what would be a mark of its own.
  const sign = signOf(front);
  const beside = sign ? behind : front;
  if (!(sign ?? signOf(behind)!).includes(beside.currencies[0]))
    return undefined;
  const hasSpace = anySpace.test(
    text.slice(
      Math.min(front.start, behind.start),
      Math.max(front.end, behind.end),
    ),
  );
  if (!touchesOne && (front.touches || !hasSpace)) return 'both';
  const owner = touchesOne ? touched : sign ? 'second' : 'first';
  const otherLooksPaid =
    owner === 'first'
      ? secondLooksPaid
      : endsWithDecimals.test(text.slice(first.start, first.end));
  return otherLooksPaid ? 'both' : owner;
}

const lengthOf = (parts: readonly string[]) => parts.join(' ').length;

/** Every number of `text` with the marks that are its own (LEDGER-705.1, LEDGER-706.1). */
function readMarked(text: string): Marked[] {
  const found: Marked[] = [];
  const inFront = readMarksInFront(text);
  for (const match of text.matchAll(numbers)) {
    const end = match.index + match[0].length;
    const start = inFront.has(match.index + 1) ? match.index + 1 : match.index;
    const parts = text.slice(start, end).split(space);
    const behind = readMarkBehind(text, end, parts.slice(-1 - MOST_SPACES));

    let own = parts.slice(0, 1 + MOST_SPACES);
    if (!isGrouped(text, start, own)) own = own.slice(0, 1);

    let front = inFront.get(start);
    const earlier = found[found.length - 1];
    const owner =
      front &&
      earlier &&
      ownerOfMark(text, earlier, front, own[own.length - 1]);
    const keeps = owner === 'second' && earlier.behind!.counts;
    if (owner === 'second') earlier.behind = undefined;
    if (owner === 'first') {
      earlier.keeps ||= front!.counts;
      front = undefined;
    }
    const shared = owner === 'both';

    const ownEnd = start + lengthOf(own);
    let last = parts.slice(-1 - MOST_SPACES);
    while (last.length > 1 && !isGrouped(text, end - lengthOf(last), last))
      last = last.slice(1);
    const lastStart = end - lengthOf(last);

    if (front && behind && ownEnd === end && lastStart === start)
      found.push({ start, end, front, behind, shared, keeps });
    else {
      if (front) found.push({ start, end: ownEnd, front, shared, keeps });
      if (behind) found.push({ start: lastStart, end, behind });
    }
  }
  return found;
}

/** The digit of any script as the one of ASCII: each script has its ten in a row. */
const asciiDigit = (digit: string) => {
  const code = digit.charCodeAt(0);
  const zeros = [0xff10, 0x9e6, 0x966, 0x6f0, 0x660, 0x30];
  return String(code - zeros.find((zero) => zero <= code)!);
};

/** What `number` comes to in the minor units of `currency`, if that can be told (LEDGER-706.1). */
function minorUnits(number: string, currency: string): number | undefined {
  const decimals = currencyDecimals(currency)!;
  const groups = number.split(separators);
  const between: string[] = number.match(separators) ?? [];
  const at = between
    .map((separator) => decimalMark.test(separator))
    .lastIndexOf(true);
  const hasDecimals =
    at !== -1 &&
    between.indexOf(between[at]) === at &&
    // `1,200`: a thousand and more, unless the currency has three decimals.
    !(
      between.length === 1 &&
      groups[1].length === 3 &&
      aboveZero.test(groups[0]) &&
      decimals !== 3
    );
  const whole = hasDecimals ? groups.slice(0, at + 1) : groups;
  if (whole.length > 1 && whole[whole.length - 1].length !== 3)
    return undefined;
  const fraction = hasDecimals ? groups.slice(at + 1) : [''];
  // No way to write a number has a mark that groups its decimals.
  if (fraction.length > 1) return undefined;
  const digits = (
    whole.join('') +
    fraction[0].slice(0, decimals + 1).padEnd(decimals + 1, '0')
  ).replace(/[^0-9]/g, asciiDigit);
  // Half up: the digit behind the last decimal says it.
  return Math.floor((Number(digits) + 5) / 10);
}

function amountOf(
  text: string,
  { start, end, front, behind }: Marked,
  currency: string | undefined,
): NotificationAmount | null {
  if (
    currency === undefined ||
    [front, behind].some(
      (mark) => mark && isCents(text.slice(mark.start, mark.end)),
    ) ||
    timesBefore.test(text.slice(Math.max(0, start - 8), start)) ||
    matchesAt(timesBehind, text, end)
  )
    return null;
  const amountMinor = minorUnits(text.slice(start, end), currency);
  return amountMinor && amountMinor <= MAX_AMOUNT_MINOR
    ? { amountMinor, currency }
    : null;
}

/** The mark that names a number's currency, when it has one on both sides (LEDGER-708.1). */
const namingMark = ({ front, behind, shared }: Marked) =>
  !front ||
  (behind &&
    (shared ||
      front.currencies.length === 0 ||
      (behind.currencies.length === 1 && front.currencies.length > 1)))
    ? behind!
    : front;

/** The amounts of `text`, a notification's title, subtitle or body, from left to right (LEDGER-705.1). */
export const readAmounts = (
  text: string,
  regionCurrency: string | null,
): AmountInText[] =>
  readMarked(text)
    .filter(
      ({ front, behind, keeps }) => front?.counts || behind?.counts || keeps,
    )
    .map((marked) => {
      const { currencies } = namingMark(marked);
      const currency =
        currencies.find((code) => code === regionCurrency) ?? currencies[0];
      const parts = [marked.front, marked, marked.behind]
        .filter((part) => part !== undefined)
        .map(({ start, end }) => ({ start, end }));
      return {
        start: parts[0].start,
        end: parts[parts.length - 1].end,
        parts,
        amount: amountOf(text, marked, currency),
      };
    });
