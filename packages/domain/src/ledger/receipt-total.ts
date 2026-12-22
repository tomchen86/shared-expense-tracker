// The total of a receipt: which of its amounts states what was charged in the end, and whether
// the others agree (LEDGER-505.1 to LEDGER-507.1 and LEDGER-540.1).
import { between, namedBy, type Role } from './receipt-items';
import type { Row } from './receipt-row';

/** An amount that states a total: that of a total or of a payment. */
interface Figure {
  at: number;
  minor: number;
  isTotal: boolean;
  card?: string;
}

/** What is charged below a figure and leads to a later one (LEDGER-505.1). */
interface Step {
  to: Figure;
  rows: number[];
}

interface Printed {
  rows: readonly Row[];
  roles: readonly Role[];
  /** Whether it says below its items that a card was not charged (LEDGER-507.1). */
  isDeclined: boolean;
  /** From top to bottom. */
  figures: readonly Figure[];
}

export interface Settled {
  minor: number;
  /** The first row that states it, or states an amount that charges lead from to it. */
  at: number;
  /** The rows of those charges. */
  added: number[];
  /** How many figures state it. */
  stated: number;
  /** Whether a payment stands in for a total that was not read. */
  standsIn: boolean;
}

const sumOf = (rows: readonly Row[], some: readonly number[]) =>
  some.reduce((sum, at) => sum + rows[at].minor!, 0);

/** Their sum, with an amount that is printed again counted once. */
const sumOnce = (amounts: readonly number[]) =>
  [...new Set(amounts)].reduce((sum, minor) => sum + minor, 0);

/** The rows of a role that have an amount. */
const pricedAs = ({ rows, roles }: Printed, role: Role) =>
  rows.flatMap(({ minor }, at) =>
    roles[at] === role && minor !== undefined ? [{ at, minor }] : [],
  );

/** Whether two amounts differ in one digit only. */
function differInOne(one: number, two: number): boolean {
  const [a, b] = [String(one), String(two)];
  return (
    a.length === b.length &&
    [...a].filter((digit, index) => digit !== b[index]).length === 1
  );
}

const areTwoKinds = (one: { card?: string }, two: { card?: string }) =>
  one.card !== undefined && two.card !== undefined && one.card !== two.card;

function printedOn(
  rows: readonly Row[],
  roles: readonly Role[],
  end: number,
): Printed {
  // The items end right below the last amount above their end.
  let below = Math.max(end, 0);
  while (below > 0 && rows[below - 1].minor === undefined) below -= 1;
  const isDeclined = rows.slice(below).some(({ label }) => label.declined);
  const figures = rows.flatMap(({ minor, label }, at): Figure[] => {
    const isTotal = roles[at] === 'total';
    const isPayment = roles[at] === 'payment' && !isDeclined;
    return (isTotal || isPayment) && minor && minor > 0
      ? [{ at, minor, isTotal, card: label.card }]
      : [];
  });
  return { rows, roles, isDeclined, figures };
}

/** Whether a row charges something, or is a discount, below a figure (LEDGER-505.1). */
const isCharge = ({ rows, roles }: Printed, at: number) =>
  roles[at] === 'charge' ||
  (roles[at] === 'words' && rows[at].label.discount === true);

/** Whether such a row must lead to a later figure. */
const isFirm = ({ label, minor }: Row) => !label.loose && minor !== 0;

/** From each figure, the first later one that it comes to with the charges between. */
function stepsOf(printed: Printed): Map<Figure, Step> {
  const { rows, figures } = printed;
  const steps = new Map<Figure, Step>();
  figures.forEach((from, index) => {
    const all: number[] = [];
    let next = index + 1;
    for (let at = from.at + 1; next < figures.length; at += 1) {
      const { minor, label } = rows[at];
      if (minor && !label.included && isCharge(printed, at)) all.push(at);
      const to = figures[next];
      if (to.at !== at) continue;
      next += 1;
      const added = [all, all.filter((one) => isFirm(rows[one]))].find(
        (some) => some.length && from.minor + sumOf(rows, some) === to.minor,
      );
      if (!added) continue;
      steps.set(from, { to, rows: [...added] });
      return;
    }
  });
  return steps;
}

/**
 * Whether something was charged of which nothing shows that the total has it: a charge that leads
 * to no later figure, or an amount above a later total that was not read (LEDGER-505.1).
 */
function isLeftOpen(
  printed: Printed,
  steps: ReadonlyMap<Figure, Step>,
): boolean {
  const { rows, roles, figures } = printed;
  const led = new Set([...steps.values()].flatMap((step) => step.rows));
  let above: Figure | undefined;
  let isUnread = false;
  let since: number[] = [];
  let next = 0;
  for (let at = 0; at < rows.length; at += 1) {
    const { minor, label } = rows[at];
    if (figures[next]?.at === at) {
      above = figures[next];
      isUnread = false;
      since = [];
      next += 1;
      continue;
    }
    if (roles[at] === 'total' && minor === undefined) {
      if (above && since.some((amount) => amount !== above!.minor)) return true;
      isUnread = true;
    } else if (
      (above || isUnread) &&
      isCharge(printed, at) &&
      isFirm(rows[at])
    ) {
      // `Weekend surcharge 10%` is a mere notice when the total above it is what was paid below.
      const isNotice =
        label.percentage === true &&
        !isUnread &&
        figures
          .slice(next)
          .some((one) => !one.isTotal && one.minor === above!.minor);
      const isOpen =
        minor === undefined
          ? roles[at] === 'charge' && label.short === true && !isNotice
          : isUnread || !led.has(at);
      if (isOpen) return true;
    }
    const saysNothing =
      ['subtotal', 'cash', 'change'].includes(roles[at]) ||
      (roles[at] === 'tax' && label.included);
    if (minor !== undefined && !saysNothing) since.push(minor);
  }
  return false;
}

/** The payments, without another print of the one that comes to the total, a digit misread. */
function paymentsOf(ends: readonly Figure[], total?: number): Figure[] {
  const payments = ends.filter(({ isTotal }) => !isTotal);
  const right = payments.filter(({ minor }) => minor === total);
  return payments.filter(
    (one) =>
      !right.length ||
      !differInOne(one.minor, right[0].minor) ||
      right.every((other) => areTwoKinds(one, other)),
  );
}

/**
 * The first row for a part of the total or for money besides it (LEDGER-540.1), or the number of
 * rows when there is none.
 */
function firstPart(printed: Printed, payments: readonly Figure[]): number {
  const { rows, roles } = printed;
  const cash = pricedAs(printed, 'cash').find(({ minor }) => minor);
  const isSplit = payments.some(
    (one) =>
      one.minor !== payments[0].minor ||
      payments.some((two) => areTwoKinds(one, two)),
  );
  const part = roles.indexOf('part');
  return Math.min(
    part < 0 ? rows.length : part,
    ...(isSplit || (cash && payments.length) ? [payments[0].at] : []),
    ...(cash && payments.length ? [cash.at] : []),
  );
}

/**
 * Whether what was paid below the total comes to another amount: two or more amounts to more, or
 * any at all when something else was charged above them (LEDGER-506.1).
 */
function isPaidOtherwise(
  { rows, roles, isDeclined }: Printed,
  total: Figure,
  payments: readonly Figure[],
): boolean {
  const cash: number[] = [];
  const change: number[] = [];
  const parts: number[] = [];
  /** Each payment once, though it is printed again. */
  const cards: { minor: number; card?: string }[] = [];
  let first: number | undefined;
  for (let at = total.at; at < rows.length; at += 1) {
    const { minor, label, hasCard } = rows[at];
    const role = roles[at];
    // One without an amount, too, stands before the later amounts that it explains.
    if (role === 'part') first ??= at;
    if (!minor) continue;
    if (role === 'cash') cash.push(minor);
    else if (role === 'change') change.push(minor);
    else if (
      role === 'part' &&
      !(label.payment || label.paidAlone || (hasCard && !label.noPayment))
    )
      parts.push(
        label.cashOut || label.oldBalance ? -Math.abs(minor) : Math.abs(minor),
      );
    else if (
      (role === 'part' && !isDeclined) ||
      payments.some((payment) => payment.at === at)
    ) {
      const one = { minor: Math.abs(minor), card: label.card };
      const again = cards.find(
        (other) => other.minor === one.minor && !areTwoKinds(other, one),
      );
      if (again) again.card ??= one.card;
      else cards.push(one);
    } else continue;
    if (role !== 'change') first ??= at;
  }
  if (first === undefined) return false;

  const paid = [...cards.map(({ minor }) => minor), ...parts, ...new Set(cash)];
  const more =
    paid.reduce((sum, minor) => sum + minor, 0) - sumOnce(change) - total.minor;
  // Cash is rounded.
  const reach = cash.length ? 5 : 0;
  const hasOther = rows
    .slice(total.at + 1, first)
    .some(
      ({ minor, label }) =>
        minor !== undefined &&
        minor !== total.minor &&
        !label.rounding &&
        !label.included,
    );
  return (
    (paid.length > 1 && more > reach) || (hasOther && Math.abs(more) > reach)
  );
}

/** Whether an amount other than the total stands without its name where it matters. */
function hasUnnamed(
  { rows, roles }: Printed,
  end: number,
  lastTotal: number,
  total: number,
): boolean {
  const nextBelow = rows.findIndex(
    ({ minor }, at) =>
      at > lastTotal && minor !== undefined && roles[at] !== 'tax',
  );
  return rows.some(({ minor, name }, at) => {
    if (minor === undefined || minor === total || roles[at] !== 'words')
      return false;
    // Below the items the line above it is not its name: it may say `Member price`.
    if (at > end ? name : namedBy(rows, roles, at).name) return false;
    if (minor < 0) return true;
    if (at > end) return at < lastTotal || at === nextBelow;
    // Right above what is due it may be an old balance as well as an item.
    return (
      rows[end].label.due === true &&
      rows.slice(at + 1, end).every((row) => row.minor === undefined)
    );
  });
}

/**
 * Whether the total comes with what stands below it to a later amount under a name that no list
 * has, or under none that was read: that one may be what was charged in the end (LEDGER-506.1).
 */
function isPartOfMore({ rows, roles }: Printed, total: Figure): boolean {
  /** All of it, without the tax, without what need not lead to a later amount, and without both. */
  let sums = [0, 0, 0, 0];
  for (let at = total.at + 1; at < rows.length; at += 1) {
    const { minor, label } = rows[at];
    const isOther = roles[at] === 'words' || label.figure === true;
    const isTax = roles[at] === 'tax';
    // `Sale` with the total's amount is the total printed again.
    if (!minor || (label.figure && minor === total.minor)) continue;
    if (isOther && sums.some((sum) => sum && total.minor + sum === minor))
      return true;
    if (label.included || !(isOther || isTax || roles[at] === 'charge'))
      continue;
    const isLoose = !isFirm(rows[at]);
    const counts = [true, !isTax, !isLoose, !isTax && !isLoose];
    sums = sums.map((sum, which) => (counts[which] ? sum + minor : sum));
  }
  return false;
}

/** Reads the total, or undefined when nothing states it for certain. */
export function settle(
  rows: readonly Row[],
  roles: readonly Role[],
  end: number,
): Settled | undefined {
  const printed = printedOn(rows, roles, end);
  const { figures } = printed;
  const steps = stepsOf(printed);
  if (isLeftOpen(printed, steps)) return undefined;

  // Only a total above the first part says what everything cost.
  const ends = figures.filter((figure) => !steps.has(figure));
  const above = roles.includes('part') ? roles.indexOf('part') : rows.length;
  const payments = paymentsOf(
    ends,
    ends.find(({ at, isTotal }) => isTotal && at < above)?.minor,
  );
  const part = firstPart(printed, payments);
  const hasPart = part < rows.length;
  const standsIn = !figures.some(({ isTotal }) => isTotal);
  const reached = new Set([...steps.values()].map(({ to }) => to));
  const states = ends.filter(
    (figure) =>
      figure.at < part && (standsIn || figure.isTotal || reached.has(figure)),
  );
  if (!states.length || (standsIn && hasPart)) return undefined;

  const [total] = states;
  const { minor } = total;
  const others = payments.filter(({ at }) => !hasPart || at < total.at);
  const isTwofold = ({ at, isTotal }: Figure) =>
    isTotal && rows[at].amounts.some((amount) => amount.minor !== minor);
  if (
    [...states, ...others].some((figure) => figure.minor !== minor) ||
    states.some(isTwofold)
  )
    return undefined;
  // Nor does it say so when something was charged to what was left to pay.
  for (const { to, rows: added } of steps.values())
    if (to.at > part && added.some((at) => !rows[at].label.rounding))
      return undefined;

  // A subtotal is more than the amount below it only when the rows between take the rest off.
  let isBacked = false;
  for (const subtotal of pricedAs(printed, 'subtotal')) {
    const later = figures.find(({ at }) => at > subtotal.at);
    if (!subtotal.minor || !later || later.at >= part) continue;
    const comes = between(rows, roles, subtotal.at, later);
    if (subtotal.minor > later.minor && !comes) return undefined;
    if (comes && later.at <= total.at) isBacked = true;
    const charged = pricedAs(printed, 'charge').filter(
      ({ at }) => at > subtotal.at && at < total.at,
    );
    if (
      standsIn &&
      charged.reduce((sum, one) => sum + one.minor, subtotal.minor) > minor
    )
      return undefined;
  }

  const cash = pricedAs(printed, 'cash').filter((one) => one.minor);
  const change = pricedAs(printed, 'change');
  const kept =
    cash.length && change.length
      ? sumOnce(cash.map((one) => one.minor)) -
        sumOnce(change.map((one) => one.minor))
      : undefined;
  if (kept !== undefined && !hasPart && Math.abs(kept - minor) > 5)
    return undefined;
  if (isPaidOtherwise(printed, total, payments) || isPartOfMore(printed, total))
    return undefined;
  const lastTotal = Math.max(
    roles.lastIndexOf('total'),
    standsIn ? states.at(-1)!.at : -1,
  );
  if (hasUnnamed(printed, end, lastTotal, minor)) return undefined;

  // The first figure from which charges lead to the total.
  const leads = (figure: Figure): boolean => {
    const step = steps.get(figure);
    return step ? leads(step.to) : states.includes(figure);
  };
  const start = figures.find(leads)!;
  const added: number[] = [];
  for (let step = steps.get(start); step; step = steps.get(step.to))
    added.push(...step.rows);
  return {
    minor,
    at: start.at,
    added,
    stated:
      ends.filter((figure) => figure.minor === minor && figure.at < part)
        .length +
      (kept === minor ? 1 : 0) +
      (isBacked ? 1 : 0),
    standsIn,
  };
}
