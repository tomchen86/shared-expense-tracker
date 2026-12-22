import { translate, type Translate } from '../ui/i18n';
import { monthOnly } from '../ui/i18n/months';
import { toLocalDate } from '@shared-expense/domain';
import type { PeriodPreferences } from '../shell/period-preferences';
import { formatExpenseDate } from './format-date';

/**
 * The dates a list shows (LEDGER-107.3): one month or one year, whose `key` is YYYY-MM or YYYY,
 * a quarter, whose `key` is its first month, a fortnight, whose `key` is its first day, the last
 * three months up to the day `through`, a custom range, or all of them.
 */
export type Period =
  | { kind: 'month' | 'year' | 'quarter' | 'fortnight'; key: string }
  | { kind: 'last3Months'; through: string }
  | { kind: 'custom' | 'all' };

/** A period with others of its kind before and after it. */
export type StepPeriod = Extract<Period, { key: string }>;

/** A range of days, each YYYY-MM-DD; both are in it. */
export type Dates = { from: string; to: string };

/**
 * The period of one list, and the dates of its custom range as they were chosen, which stay
 * while the list shows another period. The list has none until its first custom range.
 */
export interface ListPeriod {
  period: Period;
  /**
   * Whether the period had today in it on the day the list was put on it. Such a list follows
   * the calendar when the user comes back to the app (LEDGER-146.3); one the user moved to
   * another month, year, quarter or fortnight stays there.
   */
  wasCurrent: boolean;
  range?: Dates;
}

/** The dates a list shows, whatever else the list keeps. */
type ShownDates = Pick<ListPeriod, 'period' | 'range'>;

/** The periods with a name of their own, with the optional ones that are on (SHELL-88.1). */
const shortcuts = (t: Translate, { fortnight, quarter }: PeriodPreferences) => [
  { id: 'thisMonth', name: t('period.thisMonth') },
  { id: 'last3Months', name: t('period.lastThree') },
  ...(fortnight ? [{ id: 'fortnight', name: t('period.thisFortnight') }] : []),
  ...(quarter ? [{ id: 'quarter', name: t('period.thisQuarter') }] : []),
  { id: 'thisYear', name: t('period.thisYear') },
  { id: 'all', name: t('period.all') },
];

/** What Filters' Date offers, in order (LEDGER-109.3). */
export const periodOptions = (t: Translate, preferences: PeriodPreferences) => [
  ...shortcuts(t, preferences),
  { id: 'custom', name: t('period.custom') },
];

/** What the menu of the period name offers, in order (LEDGER-434.1). */
export const periodMenu = (t: Translate, preferences: PeriodPreferences) => [
  ...shortcuts(t, preferences),
  { id: 'selectMonth', name: `${t('period.selectMonth')}…` },
  { id: 'selectYear', name: `${t('period.selectYear')}…` },
  { id: 'custom', name: `${t('period.custom')}…` },
];

/** Today where the phone is, as YYYY-MM-DD. */
export function today(): string {
  return toLocalDate(
    new Date(),
    Intl.DateTimeFormat().resolvedOptions().timeZone,
  );
}

/** The month `count` months after `month`, both YYYY-MM; before it when negative. */
function monthAfter(month: string, count: number): string {
  return new Date(
    Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + count),
  )
    .toISOString()
    .slice(0, 7);
}

const lastDayOf = (month: string) =>
  new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0))
    .toISOString()
    .slice(0, 10);

const DAY = 24 * 60 * 60 * 1000;

/** The day `count` days after `day`, counted in UTC, where every day has 24 hours. */
const dayAfter = (day: string, count: number) =>
  new Date(Date.parse(day) + count * DAY).toISOString().slice(0, 10);

/** Which quarter of its year a month or a day is in, from 1 (LEDGER-438.1). */
const quarterOf = (date: string) => Math.ceil(Number(date.slice(5, 7)) / 3);

/** The first day of the fortnight `day` is in, of those that start from `payday` (LEDGER-439.1). */
const fortnightOf = (day: string, payday: string) =>
  dayAfter(
    payday,
    14 * Math.floor((Date.parse(day) - Date.parse(payday)) / DAY / 14),
  );

export function monthName(month: string, locale = 'en') {
  const t = translate(locale);
  return t('period.monthYear', {
    year: month.slice(0, 4),
    month: monthOnly(Number(month.slice(5, 7)), t),
  });
}

export function calendarLabel(key: string, locale: string) {
  return key.length === 4
    ? translate(locale)('period.year', { year: key })
    : monthName(key, locale);
}

/** The month a date is in, as a period. */
export const monthOf = (date: string): Period => ({
  kind: 'month',
  key: date.slice(0, 7),
});

/** The custom range a list starts with: the first day of this month to today (LEDGER-112.2). */
export const firstRange = (day: string): Dates => ({
  from: `${day.slice(0, 7)}-01`,
  to: day,
});

/**
 * The period of the kind `kind` that `day` is in. Fortnights start from `payday`, any first day
 * of one of them.
 */
function periodAround(
  kind: StepPeriod['kind'],
  day: string,
  payday: string,
): StepPeriod {
  switch (kind) {
    case 'month':
      return { kind, key: day.slice(0, 7) };
    case 'year':
      return { kind, key: day.slice(0, 4) };
    case 'quarter':
      return {
        kind,
        key: monthAfter(`${day.slice(0, 4)}-01`, 3 * (quarterOf(day) - 1)),
      };
    case 'fortnight':
      return { kind, key: fortnightOf(day, payday) };
  }
}

/** The period an option of the Date list stands for on the day `day`. */
export function periodOf(
  id: string,
  day: string,
  payday = firstRange(day).from,
): Period {
  switch (id) {
    case 'thisMonth':
      return periodAround('month', day, payday);
    case 'thisYear':
      return periodAround('year', day, payday);
    case 'quarter':
    case 'fortnight':
      return periodAround(id, day, payday);
    case 'last3Months':
      return { kind: id, through: day };
    case 'custom':
      return { kind: id };
    default:
      return { kind: 'all' };
  }
}

/** What tells apart the periods of one kind; the last three months change once a month. */
const keyOf = (period: Period) =>
  'key' in period
    ? period.key
    : period.kind === 'last3Months'
      ? period.through.slice(0, 7)
      : '';

const samePeriod = (one: Period, other: Period) =>
  one.kind === other.kind && keyOf(one) === keyOf(other);

/** Which of `options` `period` is on the day `day`; none for an earlier month, say. */
export const optionOf = <Option extends { id: string }>(
  options: readonly Option[],
  period: Period,
  day: string,
  payday?: string,
) => options.find(({ id }) => samePeriod(periodOf(id, day, payday), period));

/** The period of `period`'s kind that `day` is in; its own key anchors a fortnight. */
const currentOf = (period: StepPeriod, day: string) =>
  periodAround(period.kind, day, period.key);

/** A list put on `period` on the day `day`, with the custom range it had. */
export function onPeriod(
  period: Period,
  day: string,
  range?: Dates,
): ListPeriod {
  return {
    period,
    wasCurrent: 'key' in period && samePeriod(period, currentOf(period, day)),
    range,
  };
}

/**
 * The list as the user finds it on coming back to the app on the day `day` (LEDGER-146.3): one
 * that was put on what was then this month, say, is on this month now, and the last three months
 * are up to `day`. A fortnight keeps the Payday it was chosen with.
 */
export function afterComingBack(list: ListPeriod, day: string): ListPeriod {
  const { period } = list;
  if (period.kind === 'last3Months')
    return { ...list, period: { kind: period.kind, through: day } };
  return list.wasCurrent && 'key' in period
    ? { ...list, period: currentOf(period, day) }
    : { ...list };
}

/** The first and last day of the list's period; undefined for all dates. */
export function datesOf(
  { period, range }: ShownDates,
  day: string,
): Dates | undefined {
  switch (period.kind) {
    case 'all':
      return undefined;
    case 'month':
      return { from: `${period.key}-01`, to: lastDayOf(period.key) };
    case 'year':
      return { from: `${period.key}-01-01`, to: `${period.key}-12-31` };
    case 'quarter':
      return {
        from: `${period.key}-01`,
        to: lastDayOf(monthAfter(period.key, 2)),
      };
    case 'fortnight':
      return { from: period.key, to: dayAfter(period.key, 13) };
    case 'last3Months':
      return {
        from: `${monthAfter(period.through.slice(0, 7), -2)}-01`,
        to: period.through,
      };
    case 'custom': {
      const { from, to } = range ?? firstRange(day);
      return from <= to ? { from, to } : { from: to, to: from };
    }
  }
}

/** The name on the period row (LEDGER-108.4); `allName` is what all dates are called there. */
export function periodName(
  period: Period,
  allName: string,
  locale = 'en',
): string {
  const t = translate(locale);
  switch (period.kind) {
    case 'all':
      return allName;
    case 'month':
    case 'year':
      return calendarLabel(period.key, locale);
    case 'custom':
      return t('period.custom');
    case 'quarter':
      return t('period.quarterYear', {
        year: period.key.slice(0, 4),
        quarter: quarterOf(period.key),
      });
    case 'fortnight':
      return t('period.range', {
        from: formatExpenseDate(period.key, locale),
        to: formatExpenseDate(dayAfter(period.key, 13), locale),
      });
    case 'last3Months': {
      const day = period.through;
      const first = monthAfter(day.slice(0, 7), -2);
      const short = (month: string) =>
        monthOnly(Number(month.slice(5, 7)), t, true);
      const firstYear = first.slice(0, 4);
      const year = day.slice(0, 4);
      return firstYear === year
        ? t('period.sameYear', { from: short(first), to: short(day), year })
        : t('period.otherYear', {
            from: short(first),
            first: firstYear,
            to: short(day),
            last: year,
          });
    }
  }
}

/** What a period with no expense is called (LEDGER-116.3): a custom range by its two days. */
export function emptyPeriodName(
  list: ShownDates,
  day: string,
  locale: string,
): string {
  const dates = datesOf(list, day);
  return list.period.kind === 'custom' && dates
    ? translate(locale)('period.range', {
        from: formatExpenseDate(dates.from, locale),
        to: formatExpenseDate(dates.to, locale),
      })
    : periodName(list.period, '', locale);
}

/** The period of the same kind before (`by` -1) or after (1) a period. */
export function stepped({ kind, key }: StepPeriod, by: -1 | 1): StepPeriod {
  switch (kind) {
    case 'month':
      return { kind, key: monthAfter(key, by) };
    case 'year':
      return { kind, key: String(Number(key) + by) };
    case 'quarter':
      return { kind, key: monthAfter(key, 3 * by) };
    case 'fortnight':
      return { kind, key: dayAfter(key, 14 * by) };
  }
}

/** Whether Next period has somewhere to go: not from the period `day` is in, nor past it. */
export const hasNext = (period: StepPeriod, day: string) =>
  datesOf({ period }, day)!.to < day;

/**
 * The search params that open Insights on the list's period (LEDGER-35.7): the month, the year
 * or all dates, or else the first and last day, for a custom range as its two fields have them.
 */
export function insightsParams(
  list: ShownDates,
  day: string,
): { period: string } | Dates {
  const { period, range } = list;
  switch (period.kind) {
    case 'month':
    case 'year':
      return { period: period.key };
    case 'all':
      return { period: 'all' };
    case 'custom':
      return range ?? firstRange(day);
    default:
      return datesOf(list, day)!;
  }
}

/**
 * The period to offer in place of one that holds no expense (LEDGER-116.3): the year, from a
 * year, or else the month of the latest expense dated before `first`. `dates` are the dates of
 * the list's expenses, latest first.
 */
export function earlierPeriod(
  period: Period,
  first: string,
  dates: readonly string[],
): Period | undefined {
  const before = dates.find((date) => date < first);
  if (before === undefined) return undefined;
  return period.kind === 'year'
    ? { kind: 'year', key: before.slice(0, 4) }
    : monthOf(before);
}
