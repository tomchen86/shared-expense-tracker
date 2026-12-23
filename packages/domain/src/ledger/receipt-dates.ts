// The dates that a receipt prints, and which of them is its own (LEDGER-508.3 to LEDGER-510.1).
import { isLocalDate } from './dates';
import type { Label } from './receipt-labels';

/** A date as it is printed. */
export interface PrintedDate {
  /** Its three numbers with the marks between them, or the name of its month. */
  printed: string;
  /** Every day that it can be. */
  days: readonly string[];
  /** Missing when the month has its name. */
  numbers?: Numbers;
}

type Numbers = readonly [string, string, string];
type Order = 'day' | 'month' | 'year';

const MONTHS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
const MONTH =
  'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
const NAMED = new RegExp(`(?<![a-z])(${MONTH})(?![a-z])`, 'gi');
const NUMBERS =
  /(^|[^\d/.-]|[^\d][/.-])(\d{1,4})([-/.])(\d{1,2})\3(\d{1,4})(?!\d|\3\d|:)/g;
/** The day in front of a month's name, but no part of a time or of a longer number. */
const DAY_IN_FRONT =
  /(?:^|[^a-z\d.:]|(?:^|\D)[.:])(\d{1,2})(?:st|nd|rd|th)?[\s./-]*$/i;
/** Among the days of a date: it may be none of them, so only another date can tell. */
const NOT_SURE = '?';
/** What can be a year: no start of a time or of a longer number. */
const YEAR = '(\\d{4}|\\d{2})(?![\\d:a-z]|\\.\\d)';
const YEAR_BEHIND = new RegExp(`^[\\s.,/'-]*${YEAR}`, 'i');
/** `May 14, 2026`. In `May 9.26` a time stands behind the name. */
const DAY_BEHIND = new RegExp(
  `^[\\s.-]*(\\d{1,2})(?:st|nd|rd|th)?(?:[\\s,/'-]|\\.(?!\\d\\d(?!\\d)))+${YEAR}`,
  'i',
);

/** `May 14 - 28`, but not `May-14-26`: the number behind the day is the last day of a stay. */
const STAY = /^[^-]*\d[^-]*-/;
/** `May 9 30`: the numbers behind the name can also be an hour and its minutes. */
const HOUR = /^\D*(?:0?[1-9]|1[0-2])[^a-z\d]+[0-5]\d$/i;
const HALF_DAY = /^\s*[ap]\.?m(?![a-z])/i;
/**
 * `Table 5` or `May 3 - ` in front of the name: the number may be no day of this month. The group
 * is the other month. Looking back from the end, it reads no long row again for each name on it.
 */
const OTHER_NUMBER = new RegExp(
  `$(?<=(?:(?<![a-z])(?:(${MONTH})[\\s./-]*|(?:table|till|register|reg|terminal|lane|order|no|number)[\\s.:]*)|#\\s*)\\d{1,2}(?:st|nd|rd|th)?[\\s./-]*)`,
  'i',
);

/** What stands right behind a share, a stretch of time or a count. */
const NO_YEAR =
  /^\s*(?:%|(?:off|days?|mins?|minutes|points?|pts|items?)(?![a-z]))/i;
const MONTH_BEHIND = new RegExp(`^[\\s,-]+(?:${MONTH})(?![a-z])`, 'i');
const END_OR_TIME = /^[\s,]*(?:[.)]?\s*$|(?:[01]?\d|2[0-3]):[0-5]\d(?!\d))/;

/**
 * Whether the digits at the year's place behind the name of a month are the year. Two of them can
 * also be an hour or the day of another month: what stands `behind` them on the row tells, or a
 * year further on in it.
 */
function isYear(digits: string, behind: string, hasYear: boolean): boolean {
  if (digits.length > 2) return true;
  return Number(digits) < 25 || MONTH_BEHIND.test(behind)
    ? hasYear || END_OR_TIME.test(behind)
    : !NO_YEAR.test(behind);
}

/** The day, or nothing when it does not exist. */
function dayOf(year: string, month: string | number, day: string): string[] {
  const full = year.length === 2 ? `20${year}` : year;
  const text = `${full}-${String(month).padStart(2, '0')}-${day.padStart(2, '0')}`;
  return /^(?:19|20)/.test(full) && isLocalDate(text) ? [text] : [];
}

/** The day of a date whose first number is the day, the month or the year. */
function inOrder([first, second, third]: Numbers, order: Order): string[] {
  if (order === 'day') return dayOf(third, second, first);
  if (order === 'month') return dayOf(third, first, second);
  // `2026-5-4` is a date, but `14/05/6` is none.
  return first.length > 2 || third.length > 1
    ? dayOf(first, second, third)
    : [];
}

/**
 * Every date in `text`, with what stands `behind` it on its row. When no other year stands further
 * on in the row, `hasYear` is false; otherwise two digits that can be an hour are taken for a year.
 */
export function datesIn(
  text: string,
  behind = '',
  hasYear = true,
): PrintedDate[] {
  if (!/\d/.test(text) || text.length < 6) return [];
  const dates: PrintedDate[] = [];
  let rest = text;
  if (/[-/.]\d{1,2}[-/.]/.test(text))
    rest = rest.replace(NUMBERS, (printed, _, first, _mark, second, third) => {
      const numbers: Numbers = [first, second, third];
      const days = (['day', 'month', 'year'] as const).flatMap((order) =>
        inOrder(numbers, order),
      );
      dates.push({ printed, days, numbers });
      // What stands in front of it is not at the end of the row.
      return ' | ';
    });
  if (/jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec/i.test(rest))
    // From right to left, because a year says that the digits in front of it are one too.
    for (const { 0: name, index } of [...rest.matchAll(NAMED)].reverse()) {
      const month = MONTHS.indexOf(name.slice(0, 3).toLowerCase()) + 1;
      const after = rest.slice(index + name.length);
      const ahead = rest.slice(0, index);
      const day = DAY_IN_FRONT.exec(ahead);
      const other = OTHER_NUMBER.exec(ahead);
      const isCounted = !!other && !other[1];
      const front = day && YEAR_BEHIND.exec(after);
      const both = DAY_BEHIND.exec(after);
      const read = (
        found: string,
        year: string,
        first: string,
        isBefore: boolean,
      ) =>
        isYear(year, `${after.slice(found.length)} ${behind}`, isBefore)
          ? dayOf(year, month, first)
          : [];
      // Behind another number `14 May 26 2015` may be a day of 2015, and else one of 2026. But when
      // 26 is the year for sure, an hour or another day behind it makes no second date.
      const isSure =
        !!front && read(front[0], front[1], day[1], false).length > 0;
      const days = both
        ? read(both[0], both[2], both[1], hasYear && !isSure)
        : [];
      // The year of a stay may be printed behind it, so its first day is not known.
      const isStay = both?.[2].length === 2 && STAY.test(both[0]);
      const isHour =
        !!both &&
        HOUR.test(both[0]) &&
        (HALF_DAY.test(`${after.slice(both[0].length)} ${behind}`) ||
          // `14 May 9 30`, but not `Table 5 May 9 26`.
          (!!day && !isCounted && dayOf('2000', 1, day[1]).length > 0));
      if (days.length && (isStay || isHour)) days.push(NOT_SURE);
      hasYear ||= days.length > 0;
      const inFront = front ? read(front[0], front[1], day[1], hasYear) : [];
      days.push(...inFront);
      if (inFront.length && front?.[1].length === 2 && other)
        days.push(NOT_SURE);
      hasYear ||= days.length > 0;
      dates.push({ printed: name, days });
    }
  return dates.filter(({ days }) => days.length);
}

/** Every date on a row, whose `texts` stand from left to right. */
export function datesOf(texts: readonly string[]): PrintedDate[] {
  const dates: PrintedDate[] = [];
  let behind = '';
  for (const text of [...texts].reverse()) {
    const hasYear = dates.some(({ numbers }) => !numbers);
    dates.push(...datesIn(text, behind, hasYear));
    behind = `${text} ${behind}`;
  }
  return dates;
}

/** What the date of a receipt is read from: its rows from top to bottom, page by page. */
export interface DatedRow {
  page: number;
  /** As `plain` gives them. */
  words: string;
  label: Label;
  dates: readonly PrintedDate[];
}

const ORDERS: readonly (readonly [Order, RegExp])[] = [
  ['day', / dd mm/],
  ['month', /(?:^|[^y]|[^y]y) mm dd/],
  ['year', / (?:yy)?yy mm/],
];

/** The order that the receipt prints, or a sign that the day comes first (LEDGER-509.1). */
function orderOf(rows: readonly DatedRow[], currency: string) {
  const said = ORDERS.filter(([, form]) =>
    rows.some(({ words }) => words.includes('mm') && form.test(words)),
  );
  const says = (word: string) => rows.some(({ words }) => words.includes(word));
  const canadian =
    currency === 'CAD' || says(' hst ') || says(' pst ') || says(' qst ');
  const dayFirst = says(' abn ') || (says(' gst ') && !canadian);
  return {
    printed: said.length === 1 ? said[0][0] : undefined,
    dayFirst: said.length < 2 && dayFirst,
  };
}

/** A date about something else, such as the last day to return things (LEDGER-510.1). */
const ELSEWHERE =
  / (?:returns?|refunds?|exchanges?|exp|expires?|expiry|valid|until|before|since|ends|offer|warranty|due|reprint|reprinted|delivery|booking|(?:use|pay|collect) by) /;
/** About the row below these say nothing: `Pay by card`, `Family owned since 1985`. */
const NOT_BELOW = / (?:since|(?:use|pay|collect) by)(?= \S)/g;

/** The receipt's date, or undefined when none or more than one could be it (LEDGER-510.1). */
export function dateOf(
  rows: readonly DatedRow[],
  currency: string,
): string | undefined {
  if (!rows.some(({ dates }) => dates.length)) return undefined;
  const { printed, dayFirst } = orderOf(rows, currency);
  /** Of each date, every day that it can be. */
  const days: (readonly string[])[] = [];
  let below: number | undefined;
  for (const { page, words, label, dates } of rows) {
    if (!ELSEWHERE.test(words) && below !== page)
      for (const { days: every, numbers } of dates) {
        const [known] = numbers
          ? [
              ...(printed ? inOrder(numbers, printed) : []),
              ...(dayFirst ? inOrder(numbers, 'day') : []),
            ]
          : [];
        days.push(known ? [known] : [...new Set(every)]);
      }
    // `Amount Due` says nothing about it either.
    const isAbout =
      !label.total &&
      !label.change &&
      ELSEWHERE.test(words.replace(NOT_BELOW, ''));
    below = isAbout && !dates.length ? page : undefined;
  }
  const [date] = days.flatMap((each) => (each.length === 1 ? each : []));
  return days.every((each) => each.includes(date)) ? date : undefined;
}
