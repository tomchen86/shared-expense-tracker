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

/**
 * Shares of `amountMinor` for `participants`, in their order, from the parts it is split
 * in, rounded once across all of them, or undefined when the split is rejected
 * (LEDGER-306.1, LEDGER-307.1).
 *
 * Each exact share is a fraction over one denominator, the parts' total times the least
 * common multiple of each part's weights, so every step is BigInt and exact.
 */
export function splitInParts<P>(
  amountMinor: number,
  participants: readonly P[],
  parts: readonly PartOf<P>[],
): Share<P>[] | undefined {
  const order = new Map(participants.map((p, index) => [p, index]));
  const partTotals = parts.map((part) =>
    part.weights.reduce((sum, { weight }) => sum + weight, 0),
  );
  const total = parts.reduce((sum, part) => sum + part.amountMinor, 0);
  if (
    participants.length === 0 ||
    order.size !== participants.length ||
    !inRange(amountMinor, 1) ||
    parts.length === 0 ||
    parts.some(
      (part, index) =>
        !inRange(part.amountMinor, 0) ||
        !inRange(partTotals[index], 1) ||
        new Set(part.weights.map((w) => w.participant)).size !==
          part.weights.length ||
        part.weights.some(
          (w) => !order.has(w.participant) || !inRange(w.weight, 0),
        ),
    ) ||
    total <= 0 ||
    total > amountMinor
  ) {
    return undefined;
  }

  const lcm = partTotals.reduce((acc, weights) => {
    const w = BigInt(weights);
    return (acc / gcd(acc, w)) * w;
  }, 1n);
  const numerators = participants.map(() => 0n);
  parts.forEach((part, index) => {
    const scale = BigInt(part.amountMinor) * (lcm / BigInt(partTotals[index]));
    part.weights.forEach(({ participant, weight }) => {
      numerators[order.get(participant)!] += scale * BigInt(weight);
    });
  });
  const amount = BigInt(amountMinor);
  const denominator = lcm * BigInt(total);
  const exact = numerators.map((numerator) => numerator * amount);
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
 * Shares of `amountMinor` for `participants`, in their order, from the parts it is split in, with
 * `discountMinor` off all of them together. What they leave of the amount is split by the weights
 * of `rest`, or follows the parts without them. Rounded once across all of it, or undefined when
 * the split is rejected (LEDGER-610.1, LEDGER-611.1).
 */
export function splitDiscountedParts<P>(
  /* eslint-disable @typescript-eslint/no-unused-vars -- a stub: it rejects every split */
  amountMinor: number,
  participants: readonly P[],
  parts: readonly PartOf<P>[],
  discountMinor: number,
  rest?: readonly WeightOf<P>[],
  /* eslint-enable @typescript-eslint/no-unused-vars */
): Share<P>[] | undefined {
  return undefined;
}
