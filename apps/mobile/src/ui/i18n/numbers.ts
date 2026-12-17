import { formatFor } from './locale';
export const grouped = (digits: number | bigint) =>
  String(digits).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

export function itemCount(count: number, tag?: string) {
  if (!tag) return grouped(count);
  const { locale, offline } = formatFor(tag, 'number');
  return offline ? grouped(count) : new Intl.NumberFormat(locale).format(count);
}
