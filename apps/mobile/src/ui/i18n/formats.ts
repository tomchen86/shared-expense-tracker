import { translate } from './index';
import { monthOnly } from './months';
import { grouped } from './numbers';
import { fallbackOrder } from './stroke-order';
import {
  currencyDecimals,
  formatCurrency as nativeCurrency,
  toLocalDate,
} from '@shared-expense/domain';
import { formatFor, languageOf } from './locale';

export function formatDay(
  instant: Date | number,
  tag: string,
  timeZone: string,
) {
  const { locale, offline } = formatFor(tag, 'date');
  // Invite timestamps can exceed Date's range. A Gregorian cycle repeats
  // weekdays and leap years, so move only those dates back to format them.
  const lastDate = 8_640_000_000_000_000;
  const cycle = 146097 * 86_400_000;
  const cycles =
    typeof instant === 'number' && instant > lastDate
      ? Math.ceil((instant - lastDate) / cycle)
      : 0;
  const inRange = cycles ? Number(instant) - cycles * cycle : instant;
  const shifted = (year: string) =>
    cycles ? String(Number(year) + 400 * cycles) : year;
  if (!offline) {
    const format = new Intl.DateTimeFormat(locale, {
      dateStyle: 'medium',
      timeZone,
    });
    if (!cycles) return format.format(inRange);
    return format
      .formatToParts(inRange)
      .map(({ type, value }) => (type === 'year' ? shifted(value) : value))
      .join('');
  }
  const [year, month, day] = toLocalDate(new Date(inRange), timeZone).split(
    '-',
  );
  const t = translate(tag);
  return t('period.day', {
    month: monthOnly(Number(month), t, true),
    day: String(Number(day)),
    year: shifted(String(Number(year))),
  });
}

export function shortTime(
  instant: Date | number,
  tag: string,
  timeZone: string,
) {
  const { locale, offline } = formatFor(tag, 'date');
  if (!offline)
    return new Intl.DateTimeFormat(locale, {
      timeStyle: 'short',
      timeZone,
    }).format(instant);
  // Take only the time-zone conversion from the device.
  const parts = new Intl.DateTimeFormat('und', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    numberingSystem: 'latn',
  }).formatToParts(instant);
  const hour = Number(parts.find((p) => p.type === 'hour')!.value) % 24;
  const clock = `${hour % 12 || 12}:${parts.find((p) => p.type === 'minute')!.value.padStart(2, '0')}`;
  const period =
    hour < 5
      ? 'period.dawn'
      : hour < 8
        ? 'period.early'
        : hour < 12
          ? 'period.morning'
          : hour < 13
            ? 'period.noon'
            : hour < 19
              ? 'period.afternoon'
              : 'period.evening';
  return translate(tag)(period, { clock });
}

// Currency symbols in the base formats. When no symbol is assigned, use
// the ISO code followed by a space, which `formatCurrency` makes a no-break
// one, as in the native currency formatter.
const shared = {
  BRL: 'R$',
  CAD: 'CA$',
  CNY: 'CN¥',
  EUR: '€',
  GBP: '£',
  HKD: 'HK$',
  ILS: '₪',
  INR: '₹',
  JPY: '¥',
  MXN: 'MX$',
  NZD: 'NZ$',
  VND: '₫',
  XAF: 'FCFA ',
  XCD: 'EC$',
  XCG: 'Cg. ',
  XOF: 'F CFA ',
  XPF: 'CFPF ',
};
const symbols: Record<
  import('./locale').Language,
  Readonly<Record<string, string>>
> = {
  en: { ...shared, AUD: 'A$', KRW: '₩', PHP: '₱', TWD: 'NT$', USD: '$' },
  'zh-Hant': {
    ...shared,
    AUD: 'AU$',
    KRW: '￦',
    PHP: 'PHP ',
    TWD: '$',
    USD: 'US$',
  },
};

export function formatCurrency(
  amountMinor: number | bigint,
  currency: string,
  tag: string,
) {
  const { locale, offline } = formatFor(tag, 'number');
  if (!offline) return nativeCurrency(amountMinor, currency, locale);
  const prefix = symbols[languageOf(tag)][currency] ?? currency + ' ';
  const decimals = currencyDecimals(currency);
  if (decimals === undefined) throw new RangeError('Unsupported currency');
  if (typeof amountMinor === 'number' && !Number.isSafeInteger(amountMinor))
    throw new RangeError('Invalid minor units');
  const amount = BigInt(amountMinor);
  if (amount < 0n) throw new RangeError('Negative amount');
  const scale = 10n ** BigInt(decimals);
  return (
    prefix.replaceAll(' ', '\u00A0') +
    grouped(amount / scale) +
    (decimals ? '.' + String(amount % scale).padStart(decimals, '0') : '')
  );
}

export function decimalFormat(tag: string, percent = false) {
  const { locale, offline } = formatFor(tag, 'number');
  if (offline)
    return {
      format(n: number) {
        // The nonnegative share or comparison uses one decimal, rounded
        // half up as Intl does, including on the exact decimal boundary.
        const [digits, power] = n.toExponential().split('e');
        const significand = digits.replace('.', '');
        const places = Number(power) + (percent ? 4 : 2);
        const padded = significand.padEnd(places, '0');
        const tenths =
          places < 0
            ? 0n
            : BigInt(padded.slice(0, places)) +
              BigInt(Number(padded[places]) >= 5);
        return `${grouped(tenths / 10n)}.${tenths % 10n}${percent ? '%' : ''}`;
      },
    };
  return new Intl.NumberFormat(locale, {
    style: percent ? 'percent' : 'decimal',
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
}

export function compareLabels(tag: string) {
  const { locale, offline } = formatFor(tag, 'sort');
  // Only Taiwan's order is supplied offline. Without an English collator,
  // the platform's default order stands in.
  if (offline && languageOf(tag) === 'zh-Hant') return fallbackOrder();
  return new Intl.Collator(offline ? undefined : locale, {
    sensitivity: 'accent',
  }).compare;
}
