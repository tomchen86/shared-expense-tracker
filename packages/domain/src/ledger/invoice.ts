// A Taiwan e-invoice, read from its two QR codes (LEDGER-595.1 to LEDGER-598.2). A code is held here
// as a text with one character for each of its bytes: only a name is ever decoded, and by itself.
import { cleanSyncText } from '../sync/text';
import { utf8Text } from '../sync/utf8';
import { isLocalDate } from './dates';
import { MAX_AMOUNT_MINOR } from './money';
import type { ReceiptReading } from './receipt';

/** Node and Hermes have it, and the package's lib does not declare it. It throws for other text. */
declare const atob: (base64: string) => string;

/** The 77 characters that a left code begins with, a colon, and the rest. */
const LEFT =
  /^[A-Z]{2}\d{8}(\d{3})(\d\d)(\d\d)(?:\d{4}| {4})([\dA-Fa-f]{8})([\dA-Fa-f]{8})\d{16}[A-Za-z\d+/=]{24}:(.*)$/s;

interface Left {
  totalMinor: number;
  date: string;
  rest: string;
}

/** The left code that a text is, if it is one (LEDGER-595.1). */
function leftIn(text: string): Left | undefined {
  const found = LEFT.exec(text);
  if (!found) return undefined;
  const [, year, month, day, sales, total, rest] = found;
  const date = `${1911 + Number(year)}-${month}-${day}`;
  const dollars = parseInt(total, 16);
  const isForeign = rest.split(':')[3]?.trim() === '3';
  return isLocalDate(date) &&
    dollars > 0 &&
    dollars >= parseInt(sales, 16) &&
    !isForeign
    ? { totalMinor: dollars * 100, date, rest }
    : undefined;
}

/** A shop's own field, how many items the codes hold and the invoice has, the encoding, the items. */
const LIST = /^[^:]*: *(\d+) *: *(\d+) *: *([012]) *:(.*)$/s;
const NUMBER = /^ *(-?\d+)(?:\.(\d+))? *$/;

/**
 * A quantity times a unit price, to the nearest dollar and in minor units, or undefined when one is no
 * number or it is over the limit. In whole numbers: in floating point 0.145 times 100 comes to 14.
 */
function amountOf(quantity = '', unitPrice = ''): number | undefined {
  const [many, price] = [NUMBER.exec(quantity), NUMBER.exec(unitPrice)];
  if (!many || !price) return undefined;
  const [, whole, part = ''] = many;
  const [, dollars, cents = ''] = price;
  const one = 10n ** BigInt(part.length + cents.length);
  const twice = BigInt(whole + part) * BigInt(dollars + cents) * 2n;
  const minor = Number((twice + (twice < 0n ? -one : one)) / (2n * one)) * 100;
  return Math.abs(minor) <= MAX_AMOUNT_MINOR ? minor : undefined;
}

interface Line {
  name?: string;
  amountMinor: number;
}

interface Bought {
  items: Line[];
  adjustments: Line[];
}

/** The item that a line for money off names, if it names one alone (LEDGER-598.2). */
function itemNamed(items: readonly Line[], line: string): Line | undefined {
  const named = items.filter(
    ({ name, amountMinor }) => amountMinor > 0 && name && line.includes(name),
  );
  return named.every(({ name }) => name === named[0].name)
    ? named.at(-1)
    : undefined;
}

/** What stands in both codes behind the first colon, or undefined unless it is all there (LEDGER-597.2). */
function boughtIn(
  text: string,
  textOfBig5: (bytes: Uint8Array) => string | null,
): Bought | undefined {
  const found = LIST.exec(text);
  if (!found) return undefined;
  const [, held, all, encoding, list] = found;
  if (Number(held) !== Number(all)) return undefined;
  let fields: string[];
  try {
    fields = (encoding === '2' ? atob(list) : list).split(':');
  } catch {
    return undefined;
  }
  const nameOf = (field: string): string => {
    const bytes = Uint8Array.from(field, (byte) => byte.charCodeAt(0));
    try {
      const name = encoding === '0' ? textOfBig5(bytes) : utf8Text(bytes);
      return cleanSyncText(name ?? '').trim();
    } catch {
      return '';
    }
  };

  const items: Line[] = [];
  const adjustments: Line[] = [];
  for (let at = 0; at < 3 * Number(all); at += 3) {
    const amountMinor = amountOf(fields[at + 1], fields[at + 2]);
    if (amountMinor === undefined) return undefined;
    const name = nameOf(fields[at]);
    const line = { ...(name && { name }), amountMinor };
    const item = amountMinor < 0 ? itemNamed(items, name) : undefined;
    if (amountMinor >= 0) items.push(line);
    else if (item && item.amountMinor + amountMinor >= 0)
      item.amountMinor += amountMinor;
    else adjustments.push(line);
  }
  return {
    items: items.filter(({ amountMinor }) => amountMinor > 0),
    adjustments,
  };
}

/**
 * Reads a Taiwan e-invoice from the QR codes on a receipt's pages, each given as the bytes in it,
 * in any order (LEDGER-595.1 to LEDGER-598.2). Undefined when they are no invoice's; of more than
 * one invoice, nothing is read. `textOfBig5` gives the text that bytes are in Big5, or null when
 * they are none: JavaScript on a phone does not know that encoding.
 */
export function readInvoice(
  codes: readonly Uint8Array[],
  textOfBig5: (bytes: Uint8Array) => string | null,
): ReceiptReading | undefined {
  // The same code counts once.
  const texts = [
    ...new Set(codes.map((bytes) => String.fromCharCode(...bytes))),
  ];
  const lefts = texts.flatMap((text) => leftIn(text) ?? []);
  const rights = texts.filter((text) => text.startsWith('**'));
  const nothing: Bought = { items: [], adjustments: [] };
  if (!lefts.length) return undefined;
  if (lefts.length > 1 || rights.length > 1) return nothing;

  const [{ totalMinor, date, rest }] = lefts;
  // A left code alone may stop inside the last price.
  const bought = rights.length
    ? boughtIn(rest + rights[0].slice(2), textOfBig5)
    : undefined;
  const { items, adjustments } = bought ?? nothing;
  const sum = [...items, ...adjustments].reduce(
    (before, { amountMinor }) => before + amountMinor,
    0,
  );
  return {
    totalMinor,
    date,
    items,
    adjustments,
    ...(items.length && { differenceMinor: sum - totalMinor }),
  };
}
