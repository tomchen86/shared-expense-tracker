// What was bought: what each row of a receipt is for, its items, and what is taken off them
// (LEDGER-512.1 to LEDGER-514.1).
import { plain, type Label } from './receipt-labels';
import { middle } from './receipt-level';
import type { Row } from './receipt-row';

/** What a row is for. `words` may be an item, money off, or a line that says something else. */
export type Role =
  | 'total'
  | 'subtotal'
  | 'count'
  | 'payment'
  | 'cash'
  | 'change'
  | 'part'
  | 'charge'
  | 'tax'
  | 'other'
  | 'words';

/** What stands above a row, because of which some words mean another thing. */
interface Above {
  /** A total, a subtotal or a count of items. */
  end: boolean;
  total: boolean;
  /** A payment, but not that of a slip which is printed before the items. */
  payment: boolean;
}

/** Whether a row is a part paid in another way, or money for something else (LEDGER-540.1). */
function isPart(
  { label, minor }: Row,
  isPayment: boolean,
  isCharge: boolean,
  above: Above,
): boolean {
  if (minor === undefined) return label.onlyPart ?? false;
  if (minor === 0 || (isCharge && minor > 0)) return false;
  if (isPayment) return minor < 0;
  if (label.part) return !(label.partBalance && minor > 0);
  if (label.cashOut || label.oldBalance) return true;
  if (label.deposit) return label.onlyDeposit || minor < 0 || above.end;
  return (label.coupon && (above.total || minor > 0)) ?? false;
}

function roleOf(row: Row, above: Above): Role {
  const { label, minor, hasCard, dates, hasTime } = row;
  if (label.total) return 'total';
  if (label.subtotal) return 'subtotal';
  if (label.count) return 'count';
  const isPayment = label.payment || (hasCard && !label.noPayment);
  const isCharge =
    label.charge || (label.chargeBelow && (above.end || above.payment));
  if (isPart(row, isPayment, isCharge ?? false, above)) return 'part';
  if (isPayment) return 'payment';
  if (label.cash) return 'cash';
  if (label.change) return 'change';
  if (isCharge) return 'charge';
  if (label.tax) return 'tax';
  if (label.heading || dates.length || hasTime || hasCard) return 'other';
  // Taken off, what was saved is money off everything.
  if ((label.information || label.noItem) && !(minor && minor < 0))
    return 'other';
  return 'words';
}

/**
 * Whether a row that says `Paid` is a card's payment printed again, not a part paid besides it:
 * that payment has its amount and stands above it, or below it under the same total, and this is
 * not half the total (LEDGER-540.1).
 */
function isPaidAgain(
  rows: readonly Row[],
  roles: readonly Role[],
  at: number,
): boolean {
  const { label, minor } = rows[at];
  if (roles[at] !== 'part' || !label.paidAlone || minor === undefined)
    return false;
  const paid = Math.abs(minor);
  const totals = rows.flatMap((row, one) =>
    roles[one] === 'total' && row.minor && row.minor > 0 ? [one] : [],
  );
  const isUnder = totals.some((one) => one < at);
  const next = totals.find((one) => one > at) ?? rows.length;
  return (
    !totals.some((one) => rows[one].minor === 2 * paid) &&
    rows.some(
      (row, one) =>
        roles[one] === 'payment' &&
        row.minor === paid &&
        (one < at || (isUnder && one < next)),
    )
  );
}

/** What each row is for. */
export function rolesOf(rows: readonly Row[]): Role[] {
  const above: Above = { end: false, total: false, payment: false };
  // `Parking Fee` may be bought too, but it does not show where the items start.
  const first = rows.findIndex(
    (row) =>
      row.minor &&
      row.minor > 0 &&
      !row.label.chargeBelow &&
      roleOf(row, above) === 'words',
  );
  const roles = rows.map((row, at) => {
    const role = roleOf(row, above);
    above.end ||= ['total', 'subtotal', 'count'].includes(role);
    above.total ||= role === 'total';
    above.payment ||= role === 'payment' && !!row.minor && at > first;
    return role;
  });
  return roles.map((role, at) =>
    isPaidAgain(rows, roles, at) ? 'other' : role,
  );
}

/** So many of the nearest rows say where the amounts stand. */
const NEAR = 8;

/**
 * What each row charges: its last amount, when that stands in the column of the amounts. One that
 * stands left of it is the price of one, or in a line about something else (LEDGER-513.1).
 */
function chargesOf(rows: readonly Row[]): (number | undefined)[] {
  const priced = rows.flatMap(({ page, amounts }, at) =>
    amounts.length ? [{ at, page, ...amounts.at(-1)! }] : [],
  );
  const charges = rows.map(({ minor }) => minor);
  priced.forEach(({ at, page, right }, index) => {
    const others = priced
      .slice(Math.max(0, index - NEAR), index + NEAR + 1)
      .filter((other) => other.at !== at && other.page === page)
      .sort((a, b) => Math.abs(a.at - at) - Math.abs(b.at - at))
      .slice(0, NEAR);
    // From right to left: of two columns, the amounts are in the right one.
    const column = middle(
      others.map((other) => other.right).sort((a, b) => b - a),
    );
    // Five letters: some amounts have a sign or a mark for tax behind them.
    const { left, right: end, text } = rows[at].lines.at(-1)!;
    const reach = (5 * (end - left)) / text.length;
    // Where each amount stands right behind its words there is no column.
    const inColumn = others.filter(
      (other) => other.isApart && Math.abs(other.right - column) < reach / 2,
    );
    if (inColumn.length * 2 >= others.length && right < column - reach)
      charges[at] = undefined;
  });
  return charges;
}

export interface Item {
  /** The row with its name, or with its amount when it has no name. */
  at: number;
  name?: string;
  minor?: number;
}

/** What is added to everything bought, or taken off it. */
export interface Adjustment {
  at: number;
  name?: string;
  minor: number;
}

export interface Bought {
  /** The first row that charges for an item; -1 when there is none. */
  first: number;
  /** The row that ends the items; -1 when there is none. */
  end: number;
  items: Item[];
  /** What is added or taken off above the end, and is for no item. */
  adjustments: Adjustment[];
}

/**
 * The name of a row, or that of the row right above when it prints none and that one has no amount
 * (LEDGER-512.1).
 */
export function namedBy(
  rows: readonly Row[],
  roles: readonly Role[],
  at: number,
): { at: number; name?: string } {
  const { name, page } = rows[at];
  const above = rows[at - 1];
  return !name &&
    above?.page === page &&
    roles[at - 1] === 'words' &&
    above.name &&
    !above.amounts.length
    ? { at: at - 1, name: above.name }
    : { at, name };
}

/** The item that money is taken off, or undefined when it is for none (LEDGER-514.1). */
function itemOff(
  items: readonly Item[],
  words: string,
  label: Label,
  minor: number,
): Item | undefined {
  const named = items.filter(({ name }) => name && words.includes(plain(name)));
  const item =
    named.at(-1) ??
    (label.offLastItem && !label.offNoItem ? items.at(-1) : undefined);
  return item?.minor !== undefined && item.minor + minor >= 0
    ? item
    : undefined;
}

const ENDS: readonly Role[] = ['total', 'subtotal', 'count', 'payment'];

/** Reads what was bought, down to the row that ends it. */
export function boughtOn(rows: readonly Row[], roles: readonly Role[]): Bought {
  const charges = chargesOf(rows);
  const first = rows.findIndex(
    (_, at) => roles[at] === 'words' && (charges[at] ?? 0) > 0,
  );
  const end = roles.findIndex((role, at) => at > first && ENDS.includes(role));
  const items: Item[] = [];
  const adjustments: Adjustment[] = [];
  if (first < 0 || end < 0) return { first: -1, end: -1, items, adjustments };

  for (let at = 0; at < end; at += 1) {
    const role = roles[at];
    if (role !== 'words' && role !== 'charge') continue;
    const row = rows[at];
    const charge = role === 'charge' ? row.minor : charges[at];
    if (charge === undefined) {
      if (role === 'words' && at > first && row.name)
        items.push({ at, name: row.name });
      continue;
    }
    if (charge === 0) continue;

    // The line above the first item may be anything: it is a name only when the row prints more
    // than the amount.
    const isAlone = at <= first && row.lines.every(({ isBare }) => isBare);
    const named = isAlone ? { at, name: row.name } : namedBy(rows, roles, at);
    const { words, label } = rows[named.at];
    // `Discount` above its amount takes it off as beside it.
    const minor = label.discount ? -Math.abs(charge) : charge;
    // Its name alone was an item without an amount so far.
    if (named.at < at && items.at(-1)?.at === named.at) items.pop();
    if (role === 'words' && minor > 0) {
      items.push({ ...named, minor });
      continue;
    }
    const item =
      role === 'words' && at > first
        ? itemOff(items, words, label, minor)
        : undefined;
    if (!item) adjustments.push({ ...named, minor });
    else if (item.minor! + minor > 0) item.minor! += minor;
    else items.splice(items.indexOf(item), 1);
  }
  return { first, end, items, adjustments };
}

/** The roles of the rows that may lead from a subtotal to a total. */
const LEADS: readonly Role[] = ['words', 'charge', 'tax', 'other'];

/**
 * The rows between a subtotal and a later amount that come to their difference: all of them, or
 * all but those for tax; undefined when neither does (LEDGER-515.1).
 */
export function between(
  rows: readonly Row[],
  roles: readonly Role[],
  subtotal: number,
  later: { at: number; minor: number },
): number[] | undefined {
  const all: number[] = [];
  for (let at = subtotal + 1; at < later.at; at += 1)
    if (
      rows[at].minor &&
      LEADS.includes(roles[at]) &&
      !(roles[at] === 'tax' && rows[at].label.included)
    )
      all.push(at);
  const difference = later.minor - rows[subtotal].minor!;
  return [all, all.filter((at) => roles[at] !== 'tax')].find(
    (some) => some.reduce((sum, at) => sum + rows[at].minor!, 0) === difference,
  );
}
