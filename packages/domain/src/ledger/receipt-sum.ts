// What the rows of a receipt say together: what was bought, the total, and what was added or taken
// off between the two (LEDGER-501.1, LEDGER-512.1, LEDGER-515.1 and LEDGER-517.1).
import {
  between,
  boughtOn,
  namedBy,
  rolesOf,
  type Adjustment,
  type Bought,
  type Item,
  type Role,
} from './receipt-items';
import type { Row } from './receipt-row';
import { settle, type Settled } from './receipt-total';

export interface Sum {
  rows: readonly Row[];
  roles: readonly Role[];
  /** The row of the first item, and the one that ends the items; -1 when no item has an amount. */
  first: number;
  end: number;
  items: readonly Item[];
  adjustments: readonly Adjustment[];
  settled?: Settled;
  /** What the items and the adjustments come to, less the total. */
  difference?: number;
}

const add = (sum: number, { minor }: { minor?: number }) => sum + (minor ?? 0);

/** What the receipt adds to everything bought, or takes off it (LEDGER-515.1). */
function adjustmentsOn(
  rows: readonly Row[],
  roles: readonly Role[],
  { end, items, adjustments }: Bought,
  settled: Settled,
): Adjustment[] {
  const read = (at: number): Adjustment => ({
    ...namedBy(rows, roles, at),
    minor: rows[at].minor!,
  });
  const priced = rows.flatMap(({ minor }, at) => (minor ? [at] : []));
  const subtotal = priced.find(
    (at) => roles[at] === 'subtotal' && at >= end && at < settled.at,
  );
  const last = subtotal ?? settled.at;
  const isAdded = (at: number) =>
    roles[at] === 'charge' || (roles[at] === 'words' && rows[at].minor! < 0);
  const above = [
    ...adjustments,
    ...priced.filter((at) => at > end && at < last && isAdded(at)).map(read),
  ];
  // Tax is added only when the items do not come to the amount without it.
  const taxes = priced
    .filter(
      (at) => at < last && roles[at] === 'tax' && !rows[at].label.included,
    )
    .map(read);
  const short = rows[last].minor! - [...items, ...above].reduce(add, 0);
  const isTaxed = short !== 0 && short === taxes.reduce(add, 0);
  const later = { at: settled.at, minor: rows[settled.at].minor! };
  const below =
    subtotal === undefined ? [] : between(rows, roles, subtotal, later);
  return [
    ...above,
    ...(isTaxed ? taxes : []),
    ...[...(below ?? []), ...settled.added].map(read),
  ].sort((a, b) => a.at - b.at);
}

/** Works out what the rows say together, without a total when something else casts doubt on it. */
export function sumUp(rows: readonly Row[], isDoubtful = false): Sum {
  const roles = rolesOf(rows);
  const bought = boughtOn(rows, roles);
  const { first, end, items } = bought;
  let settled = isDoubtful ? undefined : settle(rows, roles, end);
  let adjustments = settled
    ? adjustmentsOn(rows, roles, bought, settled)
    : bought.adjustments;
  const comes = [...items, ...adjustments].reduce(add, 0);
  // A payment is no total when more was bought (LEDGER-507.1).
  if (settled?.standsIn && comes > settled.minor) {
    settled = undefined;
    adjustments = bought.adjustments;
  }
  const isPriced = items.some(({ minor }) => minor !== undefined);
  const difference = settled && isPriced ? comes - settled.minor : undefined;
  return {
    rows,
    roles,
    first,
    end,
    // A name alone is no item when everything else comes to the total (LEDGER-512.1).
    items: items.filter(({ minor }) => minor !== undefined || difference !== 0),
    adjustments,
    settled,
    difference,
  };
}

const PAID: readonly Role[] = ['payment', 'cash', 'part'];

/** Whether the rows are no expense in its currency, but a refund or another currency's receipt. */
export function isNoExpense({ rows, roles, first, settled }: Sum): boolean {
  const totals = rows.filter((_, at) => roles[at] === 'total');
  const total = totals.find(({ minor }) => minor)?.minor;
  const currencies = rows.flatMap((row) => row.currencies);
  const paid = roles.findIndex((role) => PAID.includes(role));
  // Below what was paid, a total below 0 is the change.
  const isRefunded = rows
    .slice(0, paid < 0 ? rows.length : paid)
    .some(({ minor }, at) => roles[at] === 'total' && (minor ?? 0) < 0);
  return (
    (total ?? 0) < 0 ||
    isRefunded ||
    (total === undefined &&
      totals.some((row) => row.currencies.includes(false))) ||
    (currencies.length > 0 && !currencies.includes(true)) ||
    rows.some(
      ({ label, minor }, at) =>
        label.onlyRefund ||
        (minor === undefined
          ? label.refundHeading
          : label.startsWithRefund ||
            (label.refund && [total, settled?.minor].includes(minor))) ||
        // Money is taken off, and nothing was bought.
        (first < 0 && roles[at] === 'words' && (minor ?? 0) < 0),
    )
  );
}
