import type { Share } from './money';
import type { WeightOf } from './proportion';

const MAX_AMOUNT_MINOR = 999_999_999_999;

/** One part of a split in parts: an amount, and the weights of the participants it is for. */
export interface PartOf<P> {
  amountMinor: number;
  weights: readonly WeightOf<P>[];
}

const inRange = (value: number, min: number) =>
  Number.isInteger(value) && value >= min && value <= MAX_AMOUNT_MINOR;

const gcd = (a: bigint, b: bigint): bigint => (b === 0n ? a : gcd(b, a % b));

/** What `parts` come to together. */
const sumOf = <P>(parts: readonly PartOf<P>[]) =>
  parts.reduce((sum, part) => sum + part.amountMinor, 0);

/** Whether `parts` can split an amount between `participants`: the rules of LEDGER-307.1 for each. */
function areParts<P>(
  participants: readonly P[],
  parts: readonly PartOf<P>[],
): boolean {
  const known = new Set(participants);
  return (
    participants.length > 0 &&
    known.size === participants.length &&
    parts.length > 0 &&
    parts.every(
      ({ amountMinor, weights }) =>
        inRange(amountMinor, 0) &&
        inRange(
          weights.reduce((sum, { weight }) => sum + weight, 0),
          1,
        ) &&
        new Set(weights.map((w) => w.participant)).size === weights.length &&
        weights.every((w) => known.has(w.participant) && inRange(w.weight, 0)),
    )
  );
}

/**
 * What each participant gets from `parts`, in their order: numerators over `lcm`, the least
 * common multiple of each part's weights, so every step is BigInt and exact.
 */
function given<P>(participants: readonly P[], parts: readonly PartOf<P>[]) {
  const partTotals = parts.map(({ weights }) =>
    BigInt(weights.reduce((sum, { weight }) => sum + weight, 0)),
  );
  const lcm = partTotals.reduce((acc, w) => (acc / gcd(acc, w)) * w, 1n);
  const order = new Map(participants.map((p, index) => [p, index]));
  const numerators = participants.map(() => 0n);
  parts.forEach(({ amountMinor, weights }, index) => {
    const scale = BigInt(amountMinor) * (lcm / partTotals[index]);
    weights.forEach(({ participant, weight }) => {
      numerators[order.get(participant)!] += scale * BigInt(weight);
    });
  });
  return { numerators, lcm };
}

/** The shares whose exact values are `exact` over `denominator`, which add up to `amountMinor`, rounded once. */
function rounded<P>(
  amountMinor: number,
  participants: readonly P[],
  exact: readonly bigint[],
  denominator: bigint,
): Share<P>[] {
  const shares = participants.map((participant, index) => ({
    participant,
    amountMinor: Number(exact[index] / denominator),
  }));
  // The fractions add up to a whole number of units below the number of participants:
  // one unit each, the largest fraction first. The sort is stable, so equal fractions keep
  // the participants' order.
  const left =
    amountMinor - shares.reduce((sum, share) => sum + share.amountMinor, 0);
  exact
    .map((value, index) => ({ index, remainder: value % denominator }))
    .sort((a, b) =>
      a.remainder === b.remainder ? 0 : a.remainder > b.remainder ? -1 : 1,
    )
    .slice(0, left)
    .forEach(({ index }) => {
      shares[index].amountMinor += 1;
    });
  return shares;
}

/**
 * Shares of `amountMinor` for `participants`, in their order, from the parts it is split
 * in, rounded once across all of them, or undefined when the split is rejected
 * (LEDGER-306.1, LEDGER-307.1).
 */
export function splitInParts<P>(
  amountMinor: number,
  participants: readonly P[],
  parts: readonly PartOf<P>[],
): Share<P>[] | undefined {
  const total = sumOf(parts);
  if (
    !inRange(amountMinor, 1) ||
    !areParts(participants, parts) ||
    total <= 0 ||
    total > amountMinor
  )
    return undefined;
  const { numerators, lcm } = given(participants, parts);
  return rounded(
    amountMinor,
    participants,
    numerators.map((numerator) => numerator * BigInt(amountMinor)),
    lcm * BigInt(total),
  );
}

/**
 * Shares of `amountMinor` for `participants`, in their order, from the parts it is split in, with
 * `discountMinor` off all of them together. What they leave of the amount is split by the weights
 * of `rest`, or follows the parts without them. Rounded once across all of it, or undefined when
 * the split is rejected (LEDGER-610.1, LEDGER-611.1).
 */
export function splitDiscountedParts<P>(
  amountMinor: number,
  participants: readonly P[],
  parts: readonly PartOf<P>[],
  discountMinor: number,
  rest?: readonly WeightOf<P>[],
): Share<P>[] | undefined {
  const total = sumOf(parts);
  const discounted = total - discountMinor;
  if (
    !inRange(amountMinor, 1) ||
    !inRange(discountMinor, 0) ||
    !areParts(
      participants,
      // The weights of the rest follow a part's rules.
      rest ? [...parts, { amountMinor: 0, weights: rest }] : parts,
    ) ||
    total <= 0 ||
    discounted < 0 ||
    discounted > amountMinor
  )
    return undefined;
  const { numerators, lcm } = given(participants, parts);
  // What the parts give a participant is a fraction over `whole`, whether or not the rest follows it.
  const whole = lcm * BigInt(total);
  const weights = rest
    ? participants.map((participant) =>
        BigInt(rest.find((w) => w.participant === participant)?.weight ?? 0),
      )
    : numerators;
  const weightTotal = weights.reduce((sum, weight) => sum + weight, 0n);
  return rounded(
    amountMinor,
    participants,
    numerators.map(
      (numerator, index) =>
        numerator * BigInt(discounted) * weightTotal +
        BigInt(amountMinor - discounted) * weights[index] * whole,
    ),
    whole * weightTotal,
  );
}
