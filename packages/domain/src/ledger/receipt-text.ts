// What one line of a receipt's text holds: the amounts in it (LEDGER-502.1), its part of a name
// (LEDGER-512.1 and LEDGER-518.2), and the words that say what its row is.
import { cleanSyncText } from '../sync/text';
import { parseAmount } from './money';
import { datesIn } from './receipt-dates';
import { isCurrencyCode, plain, UNIT } from './receipt-labels';

/** An amount in a line. */
export interface Amount {
  /** Below 0 when it is taken off. */
  minor: number;
  /** Whether the currency printed with it is the expense's; missing when none is. */
  isOwn?: boolean;
  /**
   * The code of another currency in front of it, with no words in front of that on its line. Beside
   * other words it is the amount's currency; alone on its row it is a name, such as `PEN`.
   */
  code?: string;
  /** Whether a number stands before it: an item's count, or a part of the amount itself. */
  isCounted: boolean;
  /** Whether it is the price of one, or of a unit of a weight or a measure. */
  isForOne: boolean;
  /** Where it ends in its line, as a fraction of the line's length. */
  end: number;
}

/** A line, read. */
export interface Cell {
  text: string;
  amounts: readonly Amount[];
  /** Its part of the name of its row; empty when that is nothing. */
  name: string;
  /** What it says besides its amounts, as `plain` gives it. */
  words: string;
  /**
   * `words` make a row. An `amount` or a `date` alone in its line goes with the words of a row,
   * from which bent paper moves it away (LEDGER-503.1). A `bit` is what is left: a count, a mark, or
   * a number that was not read whole.
   */
  kind: 'words' | 'amount' | 'date' | 'bit';
  /** Whether it prints an amount and nothing else. */
  isBare: boolean;
  /** Whether a number behind its amounts, if it has any, may be one that was not read whole. */
  hasBroken: boolean;
  /**
   * Whether the currency that it prints for an amount further right on its row is the expense's: a
   * sign at its end, or a code that is all it prints.
   */
  isOwn?: boolean;
  /** The currency's code that is all it prints. */
  code?: string;
}

/** No row of a receipt is longer. Of a longer line only the start is read: none may take long. */
const LONGEST_LINE = 400;

const CYRILLIC =
  '\u0410\u0412\u0415\u041a\u041c\u041d\u041e\u0420\u0421\u0422\u0425\u0430\u0435\u043e\u0440\u0441\u0443\u0445';
const LATIN = 'ABEKMHOPCTXaeopcyx';

/**
 * A line's text with one space between its words, without the characters that no name may hold and
 * with Latin letters for the Cyrillic ones that look like them (LEDGER-518.2 and LEDGER-519.1).
 */
export function cleanLine(text: string): string {
  const start = text.slice(0, LONGEST_LINE);
  if (/^[!-~]+(?: [!-~]+)*$/.test(start)) return start;
  const readable = start.replace(/[^!-~]/g, (character) => {
    const code = character.charCodeAt(0);
    if (code <= 0x20 || (code >= 0x7f && code <= 0x9f)) return ' ';
    const at = CYRILLIC.indexOf(character);
    return at < 0 ? character : LATIN[at];
  });
  return cleanSyncText(readable).replace(/\s+/g, ' ').trim();
}

const SIGN = '[$\u00a2-\u00a5\u0e3f\u20a0-\u20cf]';
/** A minus sign or a dash. */
const MINUS = '[-\u2212\u2013\u2014]';
const CURRENCY = `[A-Z]{0,3}${SIGN}|[A-Z]{3}(?: ${SIGN})?`;
const NUMBER =
  '\\d{1,3}(?:,\\d{3})+\\.\\d\\d|\\d{1,3}(?:\\.\\d{3})+,\\d\\d|\\d+[.,]\\d\\d';
/**
 * A whole amount and all that may touch it or stand a space apart: brackets, a minus sign, its
 * currency; and a mark for tax right behind it. That mark is never an `L`, because `12.50L` is a
 * measure.
 */
const AMOUNT = new RegExp(
  `^(\\()? ?(${MINUS})? ?(${CURRENCY})? ?(${MINUS})? ?(${NUMBER}) ?(${MINUS})? ?(${CURRENCY})? ?(${MINUS})? ?(\\))?[A-KM-Z*&]?$`,
);
/** What of it may also stand apart, in front of the number and behind it: `-$`, `(`, `AUD`. */
const IN_FRONT = new RegExp(
  `^\\(?(?:${MINUS}?(${CURRENCY})?|(${CURRENCY})${MINUS})$`,
);
const BEHIND = new RegExp(
  `^(?:${MINUS}?(${CURRENCY})?|(${CURRENCY})${MINUS})\\)?$`,
);
const HAS_MINUS = new RegExp(MINUS);
const SIGN_ALONE = new RegExp(`^[A-Z]{0,3}${SIGN}$`);
const TAX_MARK = /^[A-KM-Z*&%]$/;

/** Every currency that is called a dollar or a peso. */
const DOLLARS =
  'ARS AUD BBD BMD BND BSD BZD CAD COP CUP DOP FJD GYD HKD JMD KYD LRD MXN NAD NZD PHP SBD SGD SRD TTD TWD USD USN UYU XCD'.split(
    ' ',
  );
const SIGN_OF: Partial<Record<string, readonly string[]>> = {
  $: DOLLARS,
  '\u20ac': ['EUR'],
  '\u00a3': ['GBP'],
  '\u00a5': ['JPY', 'CNY'],
};
/** The currency that letters before a sign name, when they are not its code. */
const NAMED: Partial<Record<string, string>> = {
  A: 'AUD',
  AU: 'AUD',
  C: 'CAD',
  CA: 'CAD',
  HK: 'HKD',
  MX: 'MXN',
  NT: 'TWD',
  NZ: 'NZD',
  R: 'BRL',
  S: 'SGD',
  US: 'USD',
};

/** Whether a currency's sign or code is that of `currency`; undefined when it is neither. */
function isOwn(mark: string, currency: string): boolean | undefined {
  if (/^[A-Z]{3}$/.test(mark))
    return isCurrencyCode(mark) ? mark === currency : undefined;
  const letters = mark.slice(0, -1).trim();
  return letters
    ? (NAMED[letters] ?? letters) === currency
    : (SIGN_OF[mark]?.includes(currency) ?? false);
}

/** Whether a word is a mark that stands apart from its amount, as `form` has it. */
function isMark(word: string | undefined, form: RegExp): boolean {
  const match = word ? form.exec(word) : null;
  const mark = match?.[1] ?? match?.[2];
  return match !== null && (!mark || isOwn(mark, '') !== undefined);
}

/** Reads a word that is an amount (LEDGER-502.1), with its marks, and nothing from any other. */
function figureOf(word: string, currency: string) {
  const match = /\d/.test(word) ? AMOUNT.exec(word) : null;
  if (!match) return undefined;
  const [, open, first, front, second, number, third, behind, last, close] =
    match;
  const signs = [open, first, second, third, last].filter(Boolean).length;
  const owns = [front, behind]
    .filter(Boolean)
    .map((mark) => isOwn(mark, currency));
  if (signs > 1 || !open !== !close || owns.includes(undefined))
    return undefined;
  const whole = number.slice(0, -3).replace(/[.,]/g, '');
  const cents = number.slice(-2);
  const minor = /[1-9]/.test(whole + cents)
    ? parseAmount(`${whole}.${cents}`, currency)
    : 0;
  return minor === undefined
    ? undefined
    : {
        minor: signs ? -minor : minor,
        // In the expense's currency only when all that is printed says so.
        isOwn: owns.length ? owns.every(Boolean) : undefined,
        whole,
      };
}

const UNIT_ALONE = new RegExp(`^(?:${UNIT})$`, 'i');
/** Whether a word is a unit. `G` and `M` alone are marks for tax, but `L` is a litre. */
const isUnit = (word: string) =>
  UNIT_ALONE.test(word) && !/^[A-KM-Z]$/.test(word);
/** Behind a number they make it a time. */
const HALF_DAY = /^[ap]\.?m\.?$/i;
/** Behind an amount they say that it was not charged. */
const CREDIT = /^(?:cr|dr)$/i;
/** Whether a word makes the number before it no amount. */
const isNoCharge = (word: string) =>
  isUnit(word) || HALF_DAY.test(word) || CREDIT.test(word);

/** Behind an amount they make it the price of one: `each`, `/kg`, `x 2`. */
const FOR_ONE = /^(?:each|ea\.?|per|@|\/.+|[x\u00d7]\d*)$/i;
/** `2x` before the price of one, in one word. */
const TIMES = /^\d+[x\u00d7]$/i;
/** The price of one or of a unit, in one word: `$5.40/kg`, `4.99ea`, `2x1.35`, `@1.35`. */
const UNIT_PRICE =
  /^(?:\D{0,4}\d[\d.,]*(?:\/\d*[a-z]+|ea|each)|\d*[x\u00d7@]\D{0,4}\d+[.,]\d\d)$/i;
/** What stands beside the price of one: a number with a unit or without, `Qty`. */
const DETAIL =
  /^(?:\D?\d+(?:[.,]\d+)?(?:kgs?|gm?|lt?|ml|ea|each|[x\u00d7@])?|units?|quantity|qty:?)$/i;
/** What stands beside a weight. */
const WEIGHED = /^(?:net|gross|tare)$/i;
/** Whether a word says a count, a weight or a measure, or the price of one. */
const isDetail = (word: string) =>
  DETAIL.test(word) ||
  FOR_ONE.test(word) ||
  UNIT_PRICE.test(word) ||
  WEIGHED.test(word) ||
  isUnit(word);
/**
 * Whether a row's words, as `plain` gives them, say nothing else. In a row whose only numbers are
 * its amounts, `Net` and `Km` measure nothing: they are the label.
 */
export const isQuantity = (words: string, hasNumber: boolean) =>
  words
    .trim()
    .split(' ')
    .every(
      (word) =>
        isDetail(word) && (hasNumber || !(WEIGHED.test(word) || isUnit(word))),
    );

const COUNT = /^\d{1,3}$/;
/** The start of a longer number, whose next three digits stand apart: `1`, `$1,`, `1.234`. */
const NUMBER_START = /^[^a-z\d]*\d{1,3}(?:[.,]\d{3})*[.,]?$/;
/** An item's number or its barcode, such as `9300000000017` or `12345/01`. */
const ITEM_NUMBER = /^[^\w\s]*\d{5,}[^a-z\s]*$/i;

/** Whether a line is only a mark for an amount right of it on its row, such as `-` or `EUR`. */
export const isMarkInFront = (text: string) =>
  text.split(' ').every((word) => isMark(word, IN_FRONT));

/** Whether a line is only a mark for an amount left of it: `-`, `EUR`, `A`, `CR` or `kg`. */
export const isMarkBehind = (text: string) =>
  text
    .split(' ')
    .every(
      (word) => isMark(word, BEHIND) || TAX_MARK.test(word) || isNoCharge(word),
    );

/** What a word of a line is a part of. */
type Use = 'word' | 'amount' | 'detail';

/** Reads the amount that the word at `at` is, with the marks for it that stand apart. */
function amountAt(words: readonly string[], at: number, currency: string) {
  if (!/\d/.test(words[at])) return undefined;
  const isOther = (word = '') => word !== currency && isCurrencyCode(word);
  let from = at;
  while (isMark(words[from - 1], IN_FRONT) && !isOther(words[from - 1]))
    from -= 1;
  let to = at + 1;
  while (isMark(words[to], BEHIND)) to += 1;
  const isTaxed = (place: number) =>
    TAX_MARK.test(words[place] ?? '') &&
    // `1.35 X 2` is the price of one.
    !(words[place] === 'X' && /^\d/.test(words[place + 1] ?? ''));
  if (to + (isTaxed(to) ? 1 : 0) < words.length) {
    // A dash leads to what stands behind it: `5.00 - 20% off`.
    const dash = words
      .slice(at + 1, to)
      .findIndex((word) => HAS_MINUS.test(word));
    if (dash >= 0) to = at + 1 + dash;
  }
  const figure = figureOf(words.slice(from, to).join(' '), currency);
  if (!figure) return undefined;
  if (isTaxed(to)) to += 1;

  // Another currency's code is a word of the name behind other words: `HAIR GEL 4.00`.
  const before = words[from - 2] ?? '-';
  const code =
    isOther(words[from - 1]) &&
    (isMark(before, IN_FRONT) || figureOf(before, currency))
      ? words[from - 1]
      : undefined;
  if (code) from -= 1;

  const next = words[to] ?? '';
  if (isNoCharge(next)) return undefined;
  const previous = words[from - 1] ?? '';
  // `1 234,50` is one number, and its last part no amount.
  if (from === at && figure.whole.length === 3 && NUMBER_START.test(previous))
    return undefined;
  return {
    from,
    to,
    minor: figure.minor,
    isOwn: figure.isOwn,
    code,
    isCounted: COUNT.test(previous),
    isForOne:
      FOR_ONE.test(next) ||
      previous.endsWith('@') ||
      TIMES.test(previous) ||
      (/^[x\u00d7]$/i.test(previous) && /^\d+$/.test(words[from - 2] ?? '')),
  };
}

/** What each word of a line is a part of, and the line's amounts. */
function readWords(words: readonly string[], currency: string) {
  const uses = words.map((): Use => 'word');
  const amounts: Amount[] = [];
  const length = words.reduce((sum, word) => sum + word.length + 1, -1);
  let end = -1;
  words.forEach((word, at) => {
    end += word.length + 1;
    const found = amountAt(words, at, currency);
    if (!found) return;
    const { from, to, ...amount } = found;
    uses.fill(amount.isForOne ? 'detail' : 'amount', from, to);
    amounts.push({ ...amount, end: end / length });
  });

  // The count, the weight and the unit beside the price of one are no part of the name.
  const isBeside = (at: number) =>
    uses[at] === 'detail' || (uses[at] === 'word' && isDetail(words[at]));
  words.forEach((word, start) => {
    if (uses[start] === 'amount') return;
    if (uses[start] !== 'detail' && word !== '@' && !UNIT_PRICE.test(word))
      return;
    for (let at = start; at >= 0 && isBeside(at); at -= 1) uses[at] = 'detail';
    for (let at = start; at < words.length && isBeside(at); at += 1)
      uses[at] = 'detail';
  });
  // Nor are they before the amount in `Honey 2 1.35 2.70`, or in `Chair 2 135.00 270.00`.
  const last = uses.lastIndexOf('amount');
  let price = last;
  while (
    price > 1 &&
    (uses[price - 1] === 'amount' || /\d[.,]\d\d$/.test(words[price - 1]))
  )
    price -= 1;
  if (price < last) {
    if (price > 1 && COUNT.test(words[price - 1])) price -= 1;
    for (let at = price; at < last; at += 1)
      if (uses[at] === 'word') uses[at] = 'detail';
  }
  return { amounts, uses };
}

/** Letters of any script, but no signs: `\u00d7` stands among them. */
const LETTER = /[a-z\u00c0-\u00d6\u00d8-\u00f6\u00f8-\u1fff\u3040-\uffef]/gi;

/** A name without the marks around it and the count before it (LEDGER-512.1). */
function nameOf(text: string): string {
  const bare = (name: string) =>
    name.replace(/^(?:[\s*^#~|_,:;=-]|\.(?!\d))+|[\s*^#~|_,:;=-]+$/g, '');
  const name = bare(bare(text).replace(/^\d+ ?[x\u00d7] +/i, ''));
  const letters = name.match(LETTER)?.join('') ?? '';
  // One letter of these is no name, but one of another script may be a word.
  return name.includes('%') || letters.length > 1 || /[^a-z]/i.test(letters)
    ? name
    : '';
}

/** Whether a word is a number that was not read whole, such as `1O.50` and `l2x`, or a unit. */
const isFigure = (word: string) =>
  isNoCharge(word) ||
  FOR_ONE.test(word) ||
  (/\d/.test(word) &&
    !word.endsWith('%') &&
    (/\d[.,]|[.,]\d|\d[x\u00d7]$/i.test(word) ||
      word.replace(/[^a-z]/gi, '').length < 2));

/**
 * Whether the word at `at` may be an amount that was not read whole, such as `1O.50` and `12.5`, or
 * one that was not charged: a number with decimal places, but no percentage, measure or time.
 */
const isBroken = (words: readonly string[], at: number) =>
  /\d/.test(words[at]) &&
  /[\doil][.,][\do]/i.test(words[at]) &&
  !words[at].endsWith('%') &&
  !UNIT_ALONE.test(words[at].replace(/^\D?[\d.,]+/, '')) &&
  !isUnit(words[at + 1] ?? '') &&
  !HALF_DAY.test(words[at + 1] ?? '');

/** `12:31`, `12:31 pm` and `12.31 pm`. */
const TIME =
  /(?:^|[^\d:.])(?:[01]?\d|2[0-3]):[0-5]\d(?!\d)|\d[:.]\d\d ?[ap]\.?m(?![a-z])/i;

/** Whether a text prints a time. */
export const isTime = (text: string) =>
  /\d[:.]\d\d/.test(text) && TIME.test(text);

/** Whether a line prints a date or a time, and nothing else. */
function isWhen(text: string): boolean {
  const dates = datesIn(text);
  const rest = dates.reduce((left, one) => left.replace(one.printed, ''), text);
  return (dates.length > 0 || isTime(text)) && !/[a-z]{3}/i.test(rest);
}

/** A digit, or a letter that is read for one. */
const DIGIT = '[\\doil]';
/** What is printed for a digit that is hidden, or what recognition makes of it. */
const MASK =
  'x\u00d7*#+\u00b7\u2022\u2027\u2217-\u2219\u22c5\u2500-\u27bf\u30fb';
/** A card's number: whole, in one piece or in groups, or with marks for all but its last digits. */
const CARD = new RegExp(
  [
    `(?:[${MASK}][ ./_-]{0,3}){6}(?=[oil]*\\d)(?:${DIGIT} ?){3,4}(?![\\d%]|[.,]\\d)`,
    // Fewer marks may stand before another number: `**** 1000ml`.
    `(?:[${MASK}][ ./_-]{0,3}){4}(?=[oil]*\\d)${DIGIT}{4}(?![a-z]{2}|\\d|[.,]\\d)`,
    // Dots lead to an amount or a measure too: `Flour....1000g`.
    `(?:[.${MASK}][ /_-]{0,3}){3}\\d{4}(?![a-z\\d]|[.,]\\d)`,
    // `Maxx 2000` and `Visual C++ 2022` have two of the marks in their names.
    `(?:(?![x+])[${MASK}]){2} ?\\d{4}(?![a-z\\d]|[.,]\\d)`,
    // `Season Pass ending 2027` is none.
    `(?<![a-z])(?:ending (?:in|with)|(?:card|visa|mastercard|amex|eftpos|debit|credit|account|acct)(?: (?:no|number))?\\.? ending):? \\d{4}(?![a-z\\d]|[.,]\\d)`,
    `(?:^|\\D)${DIGIT}{16}(?!\\d)`,
    `(?:^|\\D)${DIGIT}{4}([^a-z\\d])(?:${DIGIT}{4}\\1){2}${DIGIT}{3,4}(?!\\d)`,
    `(?:^|\\D)${DIGIT}{4}([^a-z\\d])${DIGIT}{6}\\2${DIGIT}{5}(?!\\d)`,
  ].join('|'),
  'i',
);

/** In `Subscription ending in 2027`, the words that would make the year a card's number. */
const UNTIL =
  /(?<=(?<![a-z])(?:subscription|membership|pass|licen[cs]e|lease) )ending (?:in|with)(?= 20[23]\d(?![a-z\d]|[.,]\d))/gi;
/** What on its row makes it one all the same, alone or inside another word. */
const PAYS =
  /card|visa|amex|eft|debit|credit|account|acct|paid|pay|purchase|charge|contactless/i;

/** Whether a row, whose `texts` stand from left to right, prints a card's number (LEDGER-518.2). */
export function isCard(texts: readonly string[]): boolean {
  if (!texts.some((text) => /\d/.test(text))) return false;
  const lines = texts.map((text) => text.normalize('NFKC'));
  const row = lines.join(' ');
  return CARD.test(
    PAYS.test(row)
      ? row
      : // The year stays: it may be a part of a whole number.
        lines.map((line) => line.replace(UNTIL, '')).join(' '),
  );
}

/** What a line is on its page. */
function kindOf(
  text: string,
  uses: readonly Use[],
  amounts: readonly Amount[],
  isNamed: boolean,
): Cell['kind'] {
  if (isWhen(text)) return 'date';
  if (
    isNamed ||
    isCard([text]) ||
    // `0.500 kg NET @ $5.40/kg` has a row of its own.
    uses.filter((use) => use === 'detail').length > 2 ||
    // So has a phone number, or another one that is no amount.
    (!amounts.length &&
      !/\d[.,]\d/.test(text) &&
      text.replace(/\D/g, '').length > 4)
  )
    return 'words';
  return amounts.some(({ isForOne }) => !isForOne) ? 'amount' : 'bit';
}

/** Reads one line, as `cleanLine` gives it. */
export function readCell(text: string, currency: string): Cell {
  const words = text.split(' ');
  const { amounts, uses } = /\d/.test(text)
    ? readWords(words, currency)
    : { amounts: [], uses: words.map((): Use => 'word') };
  // A sign at its end belongs to the amount behind it on the row, not to the name.
  const last = words.length - 1;
  const hasSign = uses[last] === 'word' && SIGN_ALONE.test(words[last]);
  if (hasSign) uses[last] = 'detail';
  const code = isCurrencyCode(text) ? text : undefined;

  const others = words.filter((_, at) => uses[at] === 'word');
  const named = others.filter((word) => !ITEM_NUMBER.test(word));
  const isNumber =
    others.length === named.length &&
    /\d/.test(others[0] ?? '') &&
    others.every(isFigure);
  const name = isNumber ? '' : nameOf(named.join(' '));
  // A number's unit or credit is a word of its row: `Total` beside `10.50 CR` states no total. A
  // mark for tax alone in its line is none.
  const said = isNumber
    ? others.filter(isNoCharge)
    : TAX_MARK.test(text)
      ? []
      : others;
  const kind = kindOf(
    text,
    uses,
    amounts,
    name !== '' || named.length < others.length,
  );
  const behind = uses.lastIndexOf('amount');
  return {
    text,
    amounts,
    name,
    words: plain(said.join(' ')),
    kind,
    isBare: amounts.length > 0 && uses.every((use) => use === 'amount'),
    hasBroken:
      kind !== 'date' &&
      uses.some(
        (use, at) => at > behind && use === 'word' && isBroken(words, at),
      ),
    isOwn: hasSign || code ? isOwn(words[last], currency) : undefined,
    code,
  };
}
