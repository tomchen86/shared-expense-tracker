// What one line of a receipt's text holds: the amounts in it (LEDGER-502.1), its part of a name
// (LEDGER-512.1 and LEDGER-518.1), and the words that say what its row is.
import { cleanSyncText } from '../sync/text';
import { parseAmount } from './money';
import { datesIn } from './receipt-dates';
import { isCurrencyCode, labelOf, plain } from './receipt-labels';

/** An amount in a line. */
export interface Amount {
  /** Below 0 when it is taken off. */
  minor: number;
  /** Whether the currency printed with it is the expense's; missing when none is. */
  isOwn?: boolean;
  /**
   * The code of another currency that its line starts with. Beside other words it is the amount's
   * currency; alone on its row it is a name, such as `PEN`.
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
 * with Latin letters for the Cyrillic ones that look like them (LEDGER-518.1 and LEDGER-519.1).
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
const MINUS = '[-\u2212\u2013]';
const CURRENCY = `[A-Z]{0,3}${SIGN}|[A-Z]{3}`;
const NUMBER =
  '\\d{1,3}(?:,\\d{3})+\\.\\d\\d|\\d{1,3}(?:\\.\\d{3})+,\\d\\d|\\d+[.,]\\d\\d';
/**
 * A whole amount and all that may touch it: brackets, a minus sign, its currency, and a mark for
 * tax behind it. That mark is never an `L`, because `12.50L` is a measure.
 */
const AMOUNT = new RegExp(
  `^(\\()?(${MINUS})?(${CURRENCY})?(${MINUS})?(${NUMBER})(${MINUS})?(${CURRENCY})?(\\))?[A-KM-Z*&]?$`,
);
const SIGN_ALONE = new RegExp(`^[A-Z]{0,3}${SIGN}$`);
const MINUS_ALONE = new RegExp(`^${MINUS}$`);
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
  const letters = mark.slice(0, -1);
  return letters
    ? (NAMED[letters] ?? letters) === currency
    : (SIGN_OF[mark]?.includes(currency) ?? false);
}

/** Reads a word that is an amount (LEDGER-502.1), and nothing from any other. */
function figureOf(word: string, currency: string) {
  const match = /\d/.test(word) ? AMOUNT.exec(word) : null;
  if (!match) return undefined;
  const [, open, before, front, inside, number, after, behind, close] = match;
  const signs = [open, before, inside, after].filter(Boolean).length;
  if (signs > 1 || !open !== !close || (front && behind)) return undefined;
  const mark = front ?? behind;
  const own = mark ? isOwn(mark, currency) : undefined;
  if (mark && own === undefined) return undefined;
  const whole = number.slice(0, -3).replace(/[.,]/g, '');
  const cents = number.slice(-2);
  const minor = /[1-9]/.test(whole + cents)
    ? parseAmount(`${whole}.${cents}`, currency)
    : 0;
  return minor === undefined
    ? undefined
    : { minor, isTakenOff: signs > 0, isOwn: own, whole };
}

const UNIT =
  /^(?:kgs?|gms?|g|grams?|mg|l|lt|ltrs?|litres?|liters?|ml|cl|oz|lbs?|m|mm|cm|km)$/i;
/** Whether a word is a unit. `G` and `M` alone are marks for tax, but `L` is a litre. */
const isUnit = (word: string) => UNIT.test(word) && !/^[A-KM-Z]$/.test(word);

/** Behind a number they make it a time or a credit. */
const NOT_CHARGED = /^(?:[ap]\.?m\.?|cr|dr)$/i;
/** Behind an amount they make it the price of one: `each`, `/kg`, `x 2`. */
const FOR_ONE = /^(?:each|ea\.?|per|@|\/.+|[x\u00d7]\d*)$/i;
/** `2x` or `2@` before the price of one, in one word. */
const TIMES = /^\d+[x\u00d7@]$/i;
/** The price of a unit in one word: `$5.40/kg`, `4.99ea`. */
const UNIT_PRICE = /^\D{0,4}\d[\d.,]*(?:\/[a-z\d]+|ea|each)$/i;
/** What stands beside the price of one: numbers with a unit or without, `NET`, `Qty`. */
const DETAIL =
  /^(?:\D?\d+(?:[.,]\d+)?(?:kgs?|gm?|lt?|ml|ea|each|[x\u00d7@])?|net|qty:?|gross|tare)$/i;
const COUNT = /^\d{1,3}$/;
/** The start of a longer number, whose next three digits stand apart: `1`, `$1,`, `1.234`. */
const NUMBER_START = /^[^a-z\d]*\d{1,3}(?:[.,]\d{3})*[.,]?$/;
/** An item's number or its barcode. */
const ITEM_NUMBER = /^[^\w\s]*\d{5,}[^\w\s]*$/;

/** What a word of a line is a part of. */
type Use = 'word' | 'amount' | 'detail';

/** Reads the amount that the word at `at` is, with its currency, its sign and its mark for tax. */
function amountAt(words: readonly string[], at: number, currency: string) {
  const figure = figureOf(words[at], currency);
  if (!figure) return undefined;
  let { isOwn: own, isTakenOff } = figure;
  let code: string | undefined;
  let from = at;
  let to = at + 1;

  const mark = words[from - 1] ?? '';
  if (own === undefined && (SIGN_ALONE.test(mark) || mark === currency)) {
    own = isOwn(mark, currency);
    from -= 1;
  } else if (own === undefined && isCurrencyCode(mark)) {
    if (from === 1) {
      code = mark;
      from = 0;
    } else if (labelOf(plain(words.slice(0, from).join(' '))).code) {
      // `Total EUR 10.50`. Behind other words the code is one of them, such as `HAIR GEL 4.00`.
      own = false;
      from -= 1;
    }
  }
  if (!isTakenOff && MINUS_ALONE.test(words[from - 1] ?? '')) {
    isTakenOff = true;
    from -= 1;
  }
  const behind = words[to] ?? '';
  if (
    own === undefined &&
    !code &&
    (SIGN_ALONE.test(behind) || isCurrencyCode(behind))
  ) {
    own = isOwn(behind, currency);
    to += 1;
  }
  if (!isTakenOff && to === words.length - 1 && MINUS_ALONE.test(words[to])) {
    isTakenOff = true;
    to += 1;
  }
  if (TAX_MARK.test(words[to] ?? '')) to += 1;

  const next = words[to] ?? '';
  if (isUnit(next) || NOT_CHARGED.test(next)) return undefined;
  const previous = words[from - 1] ?? '';
  // `1 234,50` is one number, and its last part no amount.
  if (from === at && figure.whole.length === 3 && NUMBER_START.test(previous))
    return undefined;
  return {
    from,
    to,
    minor: isTakenOff && figure.minor ? -figure.minor : figure.minor,
    isOwn: own,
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
  const isDetail = (at: number) =>
    uses[at] === 'detail' ||
    (uses[at] === 'word' &&
      (DETAIL.test(words[at]) ||
        FOR_ONE.test(words[at]) ||
        UNIT_PRICE.test(words[at]) ||
        isUnit(words[at])));
  words.forEach((word, start) => {
    if (uses[start] === 'amount') return;
    if (uses[start] !== 'detail' && word !== '@' && !UNIT_PRICE.test(word))
      return;
    for (let at = start; at >= 0 && isDetail(at); at -= 1) uses[at] = 'detail';
    for (let at = start; at < words.length && isDetail(at); at += 1)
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
  const name = bare(bare(text).replace(/^\d+ ?[x\u00d7] +(?=\D)/i, ''));
  const letters = name.match(LETTER)?.join('') ?? '';
  // One letter of these is no name, but one of another script may be a word.
  return name.includes('%') || letters.length > 1 || /[^a-z]/i.test(letters)
    ? name
    : '';
}

/** Whether a word is a number that was not read whole, such as `1O.50` and `l2x`, or a unit. */
const isFigure = (word: string) =>
  isUnit(word) ||
  NOT_CHARGED.test(word) ||
  FOR_ONE.test(word) ||
  (/\d/.test(word) &&
    !word.endsWith('%') &&
    (/\d[.,]|[.,]\d|\d[x\u00d7]$/i.test(word) ||
      word.replace(/[^a-z]/gi, '').length < 2));

/**
 * Whether the word at `at` may be an amount that was not read whole, such as `1O.50` and `12.5`: a
 * number with decimal places, but no percentage, measure or credit.
 */
const isBroken = (words: readonly string[], at: number) =>
  /\d[.,]\d/.test(words[at]) &&
  !words[at].endsWith('%') &&
  !UNIT.test(words[at].replace(/^\D?[\d.,]+/, '')) &&
  !isUnit(words[at + 1] ?? '') &&
  !NOT_CHARGED.test(words[at + 1] ?? '');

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

/** Marks for the numbers of a card that are not printed. */
const MASK = /[x*#\u2022]{3}/i;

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
    MASK.test(text) ||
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
    words: isNumber ? '' : plain(others.join(' ')),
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
