// The dates that a receipt prints, and which of them is its own (LEDGER-508.1 to LEDGER-510.1).
import { isLocalDate } from './dates';
import type { Label } from './receipt-labels';

/** A date as it is printed. */
export interface PrintedDate {
  printed: string;
  /** Every day that it can be. */
  days: readonly string[];
  /** The three numbers of a date with the year last, whose order the form does not say. */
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
/**
 * A year, but not the hour of a time, nor the start of a longer number, nor the day in front of
 * another month's name.
 */
const YEAR = `(\\d{4}|\\d{2}(?![\\s,-]+(?:${MONTH})(?![a-z])))(?![\\d:a-z]|\\.\\d)`;
const YEAR_BEHIND = new RegExp(`^[\\s.,/'-]*${YEAR}`, 'i');
/** `May 14, 2026`. In `May 9.26` a time stands behind the name. */
const DAY_BEHIND = new RegExp(
  `^[\\s.-]*(\\d{1,2})(?:st|nd|rd|th)?(?:[\\s,/'-]|\\.(?!\\d\\d(?!\\d)))+${YEAR}`,
  'i',
);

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
  return first.length === 2 && third.length === 2
    ? dayOf(first, second, third)
    : [];
}

/** Every date in `text`. */
export function datesIn(text: string): PrintedDate[] {
  if (!/\d/.test(text) || text.length < 6) return [];
  const dates: PrintedDate[] = [];
  let rest = text;
  if (/[-/.]\d{1,2}[-/.]/.test(text))
    rest = rest.replace(NUMBERS, (printed, _, first, _mark, second, third) => {
      if (first.length === 4 && third.length <= 2)
        dates.push({ printed, days: dayOf(first, second, third) });
      else if (
        first.length <= 2 &&
        (third.length === 2 || third.length === 4)
      ) {
        const numbers: Numbers = [first, second, third];
        const days = (['day', 'month', 'year'] as const).flatMap((order) =>
          inOrder(numbers, order),
        );
        dates.push({ printed, days, numbers });
      }
      return ' ';
    });
  if (/jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec/i.test(rest))
    for (const { 0: name, index } of rest.matchAll(NAMED)) {
      const month = MONTHS.indexOf(name.slice(0, 3).toLowerCase()) + 1;
      const behind = rest.slice(index + name.length);
      // Behind another number `14 May 26 2015` may be a day of 2015, and else one of 2026.
      const day = DAY_IN_FRONT.exec(rest.slice(0, index));
      const year = day && YEAR_BEHIND.exec(behind);
      const both = DAY_BEHIND.exec(behind);
      dates.push({
        printed: `${day?.[0] ?? ''}${name}${(both ?? year)?.[0] ?? ''}`,
        days: [
          ...(year ? dayOf(year[1], month, day[1]) : []),
          ...(both ? dayOf(both[2], month, both[1]) : []),
        ],
      });
    }
  return dates.filter(({ days }) => days.length);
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
        const each = new Set(every);
        const [known] =
          numbers && each.size > 1
            ? [
                ...(printed ? inOrder(numbers, printed) : []),
                ...(dayFirst ? inOrder(numbers, 'day') : []),
              ]
            : [];
        days.push(known ? [known] : [...each]);
      }
    // `Amount Due` says nothing about it either.
    const isAbout =
      !label.total &&
      !label.change &&
      ELSEWHERE.test(words.replace(NOT_BELOW, ''));
    below = isAbout && !dates.length ? page : undefined;
  }
  const [date, ...others] = new Set(
    days.flatMap((each) => (each.length === 1 ? each : [])),
  );
  return !others.length && days.every((each) => each.includes(date))
    ? date
    : undefined;
}
