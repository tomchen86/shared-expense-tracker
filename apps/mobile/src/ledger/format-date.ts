import { formatDay } from '../ui/i18n/formats';
/** A stored calendar date has no time zone; keep its day when formatting. */
export function formatExpenseDate(date: string, locale: string) {
  return formatDay(new Date(`${date}T00:00:00Z`), locale, 'UTC');
}
