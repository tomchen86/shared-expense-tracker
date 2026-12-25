import { currencyCodes } from './money';

// What makes a notification a payment: an amount in one of its texts (LEDGER-689.1). It is
// looked for before anything of the notification is written on the phone, so the native code
// that writes it holds the pattern and the limit here a second time, as the same text and the
// same number, which a test compares (ADR-0097).

/** The longest text of a notification that is kept, in Unicode code points (LEDGER-695.1). */
export const NOTIFICATION_TEXT_LIMIT = 5120;

// The parts of the pattern. The action has little time, so what a text takes must grow with its
// length and no faster, whatever it says: no loop here can read the same characters in two
// ways, and no digit is read again for each digit in front of it. What is exported makes the
// reader of the amounts too (notification-text.ts), so that it finds the same ones.

// A number (LEDGER-689.1).
const ZERO = String.raw`[0\u0660\u06F0\u0966\u09E6\uFF10]`;
export const ABOVE_ZERO = String.raw`[1-9\u0661-\u0669\u06F1-\u06F9\u0967-\u096F\u09E7-\u09EF\uFF11-\uFF19]`;
export const DIGIT = String.raw`[0-9\u0660-\u0669\u06F0-\u06F9\u0966-\u096F\u09E6-\u09EF\uFF10-\uFF19]`;
export const DECIMAL_MARK = String.raw`[.,\u066B\uFF0C\uFF0E]`;
export const SEPARATOR = String.raw`[.,'\u2019\u066B\u066C\uFF0C\uFF0E]`;
export const SPACE = String.raw`[ \u00A0\u202F]`;
/** The start of a number, up to its first digit above zero. */
const LEADING_ZEROS = `${DECIMAL_MARK}?(?:${ZERO}${SEPARATOR}?)*`;
/** The rest of a number behind a digit above zero, when all its digits are `digit`. */
const rest = (digit: string) =>
  `${digit}*(?:${SEPARATOR}${digit}+)*(?:${SPACE}${digit}{3}(?:${SEPARATOR}${digit}+)*){0,4}`;
/** Two decimals that are not both zero. */
const DECIMALS = `${DECIMAL_MARK}(?:${ABOVE_ZERO}${DIGIT}|${ZERO}${ABOVE_ZERO})`;

// In front of a number, its first digit above zero is enough: the number goes on as far as its
// digits do. Behind one, its last digit above zero is, with the zeros that follow. Only a number
// that needs two decimals is read to its end.
export const STARTS = `${LEADING_ZEROS}${ABOVE_ZERO}`;
const ENDS = `${ABOVE_ZERO}${rest(ZERO)}`;
export const WITH_DECIMALS = `(?:${LEADING_ZEROS}${ABOVE_ZERO}${rest(DIGIT)}${DECIMAL_MARK}${DIGIT}{2}|(?:${LEADING_ZEROS}${ZERO})?${DECIMALS})(?!${DIGIT})`;
const ENDS_WITH_DECIMALS = `(?:${ENDS}${DECIMAL_MARK}${ZERO}{2}|${DECIMALS})`;

// Between a mark and a number: the direction of the writing does not count.
const DIRECTION = String.raw`[\u061C\u200E\u200F]*`;
export const ANY_SPACE = String.raw`[ \u00A0\u202F\u3000]`;
export const GAP = `${DIRECTION}(?:${ANY_SPACE}${DIRECTION})?`;
export const GAP_AND_MINUS = `${GAP}(?:[-\\u2212]${DIRECTION})?`;

// The marks (LEDGER-690.1).
export const LETTER = String.raw`[A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u024F\u0370-\u052F\u0620-\u065F\u066E-\u06D3\u06D5-\u06EF\u06FA-\u06FF\u1E00-\u1EFF]`;
export const SIGN = String.raw`[$¢-¥֏\u060B৲৳฿៛\u20A0-\u20CF\uFDFC＄￠￡￥￦]`;
const CODES = currencyCodes().join('|');
export const ABBREVIATIONS = [
  ...['Afl', 'Ar', 'B/', 'Br', String.raw`Bs(?:\.[DS])?`, 'CF(?:PF?)?', 'Cf'],
  ...['Cg', 'DA', 'DT', 'Db', 'Dhs', 'Dkr', 'EUROS?', 'Euros?', 'FBu', 'FC'],
  ...[`F${SPACE}?CFA`, 'FCFP', 'FG', 'Fdj', 'Fr', 'Ft', 'Gs', 'Ikr', 'Kc'],
  ...['KSh', 'Kr', 'Ksh', 'Kz', 'Kč', 'LS', 'MK', 'MTn', 'NIS', 'NTD?', 'Nfk'],
  ...['Nkr', 'Php', 'RF', 'RMB?', 'Rf', 'Rp', 'Rs', 'S/', 'SFr', 'SR', 'TL'],
  ...['TSh', 'Tk', 'UM', 'USh', 'VNĐ', 'VT', 'ZiG', 'euros?', 'kr', 'lei'],
  ...['zl', 'zł', 'đ', 'грн', 'ден', 'руб', 'сом', 'ЛСЛ', 'ТМТ'],
  String.raw`щ\.д`,
  // Two Arabic letters, such as those of the dirham.
  String.raw`[\u0621-\u064A]\.[\u0621-\u064A]`,
].join('|');
export const WORDS = '円|원|美金|บาท';
/** What also stands for much else, so that only an amount with two decimals makes it a mark. */
export const SHORT = 'KM|Le|[DEGKLPQR]';

export const FRONT = `(?:${SIGN}[A-Za-z]{0,3}|(?<!${LETTER})(?:${CODES}|(?:${ABBREVIATIONS})\\.?)|[元圓圆幣币]|${WORDS})`;
export const BEHIND = `(?:[A-Za-z]{0,3}${SIGN}|(?:${CODES}|${ABBREVIATIONS})(?!${LETTER})|[\\u4E00-\\u9FFF]{0,2}(?:元(?!大)|[圓圆]|[幣币](?!安))|${WORDS})`;

/**
 * The amounts of LEDGER-689.1 beside the marks of LEDGER-690.1, as one regular expression
 * without flags, in what JavaScript and ICU read alike: no `\d`, `\s`, `\b` or `\p`, and only
 * ASCII.
 */
export const NOTIFICATION_AMOUNT_PATTERN: string = [
  `${FRONT}${GAP_AND_MINUS}${STARTS}`,
  `(?<!${LETTER})(?:${SHORT})\\.?${GAP_AND_MINUS}${WITH_DECIMALS}`,
  `${ENDS}${GAP}${BEHIND}`,
  `${ENDS_WITH_DECIMALS}${GAP}(?:${SHORT})(?!${LETTER})`,
]
  .join('|')
  .replace(
    /[^ -~]/g,
    (character) =>
      `\\u${character.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}`,
  );

const amount = new RegExp(NOTIFICATION_AMOUNT_PATTERN);

/** Whether `text`, a notification's title, subtitle or body, holds an amount (LEDGER-689.1). */
export const hasNotificationAmount = (text: string): boolean =>
  amount.test(text);
