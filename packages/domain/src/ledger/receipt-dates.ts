// The dates that a receipt prints, and which of them is its own (LEDGER-508.1 to LEDGER-510.1).
import { isLocalDate } from './dates';

/** A date as it is printed. */
export interface PrintedDate {
  printed: string;
  /** The day, when its form says which it is. */
  day?: string;
  /** The three numbers of a date with the year last, whose order the form does not say. */
  numbers?: readonly [string, string, string];
}

const MONTHS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
const MONTH =
  'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
/** A year, but not the hour of a time behind the date, nor the start of a longer number. */
const YEAR = '(\\d{4}|\\d{2})(?![\\d:a-z]|\\.\\d)';
const NUMBERS =
  /(^|[^\d/.-]|[^\d][/.-])(\d{1,4})([-/.])(\d{1,2})\3(\d{1,4})(?!\d|\3\d|:)/g;
const DAY_FIRST = new RegExp(
  `(^|[^a-z\\d])(\\d{1,2})(?:st|nd|rd|th)?[\\s./-]*(${MONTH})(?![a-z])[\\s.,/'-]*${YEAR}`,
  'gi',
);
const MONTH_FIRST = new RegExp(
  `(^|[^a-z])(${MONTH})(?![a-z])[\\s.-]*(\\d{1,2})(?:st|nd|rd|th)?[\\s.,/'-]+${YEAR}`,
  'gi',
);

/** The day, or undefined when it does not exist. */
function dayOf(year: string, month: string | number, day: string) {
  const full = year.length === 2 ? `20${year}` : year;
  const text = `${full}-${String(month).padStart(2, '0')}-${day.padStart(2, '0')}`;
  return /^(?:19|20)/.test(full) && isLocalDate(text) ? text : undefined;
}

/** Every date in `text`. */
export function datesIn(text: string): PrintedDate[] {
  if (!/\d/.test(text) || text.length < 6) return [];
  const dates: PrintedDate[] = [];
  let rest = text;
  if (/[-/.]\d{1,2}[-/.]/.test(text))
    rest = rest.replace(NUMBERS, (printed, _, first, _mark, second, third) => {
      if (first.length === 4 && third.length <= 2)
        dates.push({ printed, day: dayOf(first, second, third) });
      else if (first.length <= 2 && (third.length === 2 || third.length === 4))
        dates.push({ printed, numbers: [first, second, third] });
      return ' ';
    });
  if (/jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec/i.test(text)) {
    const month = (name: string) =>
      MONTHS.indexOf(name.slice(0, 3).toLowerCase()) + 1;
    rest = rest.replace(DAY_FIRST, (printed, _, day, name, year) => {
      dates.push({ printed, day: dayOf(year, month(name), day) });
      return ' ';
    });
    rest.replace(MONTH_FIRST, (printed, _, name, day, year) => {
      dates.push({ printed, day: dayOf(year, month(name), day) });
      return ' ';
    });
  }
  return dates.filter(({ day, numbers }) => day ?? numbers);
}

/** What the date of a receipt is read from: its rows from top to bottom, page by page. */
export interface DatedRow {
  page: number;
  /** As `plain` gives them. */
  words: string;
  dates: readonly PrintedDate[];
}

type Order = 'day' | 'month' | 'year';

const ORDERS: readonly (readonly [Order, RegExp])[] = [
  ['day', / dd mm/],
  ['month', /(?:^|[^y]) mm dd/],
  ['year', / (?:yy)?yy mm/],
];

/** The day of a date whose first number is the day, the month or the year. */
function inOrder(
  [first, second, third]: readonly [string, string, string],
  order: Order,
) {
  if (order === 'day') return dayOf(third, second, first);
  if (order === 'month') return dayOf(third, first, second);
  return first.length === 2 && third.length === 2
    ? dayOf(first, second, third)
    : undefined;
}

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
  / (?:returns?|refunds?|exchanges?|exp|expiry|expires|valid|until|before|ends|offer|due|reprint|reprinted|delivery|booking) /;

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
  for (const { page, words, dates } of rows) {
    const elsewhere = ELSEWHERE.test(words);
    if (!elsewhere && below !== page)
      for (const { day, numbers } of dates) {
        const each = numbers
          ? (['day', 'month', 'year'] as const).flatMap(
              (order) => inOrder(numbers, order) ?? [],
            )
          : [day!];
        const known =
          numbers &&
          new Set(each).size > 1 &&
          ((printed && inOrder(numbers, printed)) ??
            (dayFirst ? inOrder(numbers, 'day') : undefined));
        days.push(known ? [known] : [...new Set(each)]);
      }
    below = elsewhere && !dates.length ? page : undefined;
  }
  const [date, ...others] = new Set(
    days.flatMap((each) => (each.length === 1 ? each : [])),
  );
  return !others.length &&
    days.every((each) => !each.length || each.includes(date))
    ? date
    : undefined;
}
