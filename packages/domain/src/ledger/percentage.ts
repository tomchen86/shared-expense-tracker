import type { Share } from './money';

const MAX_AMOUNT_MINOR = 999_999_999_999;

/** One participant's whole-number percentage of an amount. */
export interface PercentageOf<P> {
  participant: P;
  percentage: number;
}

/**
 * Shares of `amountMinor` by each participant's percentage, in the participants' order, or
 * undefined when the split is rejected (LEDGER-280.1, LEDGER-281.1).
 *
 * Whole numbers throughout: the largest product is 999,999,999,999 × 100, far inside the safe
 * integers, so no share is ever rounded in floating point.
 */
export function splitByPercentage<P>(
  amountMinor: number,
  parts: readonly PercentageOf<P>[],
): Share<P>[] | undefined {
  if (
    !Number.isSafeInteger(amountMinor) ||
    amountMinor <= 0 ||
    amountMinor > MAX_AMOUNT_MINOR ||
    parts.length === 0 ||
    new Set(parts.map((part) => part.participant)).size !== parts.length ||
    parts.some(
      ({ percentage }) =>
        !Number.isInteger(percentage) || percentage < 0 || percentage > 100,
    ) ||
    parts.reduce((sum, part) => sum + part.percentage, 0) !== 100
  ) {
    return undefined;
  }

  const shares = parts.map(({ participant, percentage }) => ({
    participant,
    amountMinor: Math.floor((amountMinor * percentage) / 100),
  }));
  // The remainders add up to 100 for each unit left over, so fewer units are left than there are
  // participants with a remainder: one each, the largest remainder first. The sort is stable, so
  // equal remainders keep the participants' order.
  const left =
    amountMinor - shares.reduce((sum, share) => sum + share.amountMinor, 0);
  parts
    .map((part, index) => ({
      index,
      remainder: (amountMinor * part.percentage) % 100,
    }))
    .sort((a, b) => b.remainder - a.remainder)
    .slice(0, left)
    .forEach(({ index }) => {
      shares[index].amountMinor += 1;
    });
  return shares;
}
