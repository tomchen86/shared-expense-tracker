import type { Share } from './money';

const MAX_AMOUNT_MINOR = 999_999_999_999;

/** One participant's weight in a split in proportion. */
export interface WeightOf<P> {
  participant: P;
  weight: number;
}

/**
 * Shares of `amountMinor` in proportion to each participant's weight, in the participants'
 * order, or undefined when the split is rejected (LEDGER-289.1, LEDGER-290.1).
 *
 * The products are BigInts: an amount times a weight can pass 2^53, where a number would
 * round and a unit could go to the wrong person.
 */
export function splitInProportion<P>(
  amountMinor: number,
  parts: readonly WeightOf<P>[],
): Share<P>[] | undefined {
  const total = parts.reduce((sum, part) => sum + part.weight, 0);
  if (
    !Number.isSafeInteger(amountMinor) ||
    amountMinor <= 0 ||
    amountMinor > MAX_AMOUNT_MINOR ||
    new Set(parts.map((part) => part.participant)).size !== parts.length ||
    parts.some(
      ({ weight }) =>
        !Number.isInteger(weight) || weight < 0 || weight > MAX_AMOUNT_MINOR,
    ) ||
    // An empty list adds up to 0.
    total <= 0 ||
    total > MAX_AMOUNT_MINOR
  ) {
    return undefined;
  }

  const products = parts.map(
    (part) => BigInt(amountMinor) * BigInt(part.weight),
  );
  const shares = parts.map(({ participant }, index) => ({
    participant,
    amountMinor: Number(products[index] / BigInt(total)),
  }));
  // The remainders add up to the total weight for each unit left over, so fewer units are
  // left than there are participants with a remainder: one each, the largest remainder
  // first. The sort is stable, so equal remainders keep the participants' order.
  const left =
    amountMinor - shares.reduce((sum, share) => sum + share.amountMinor, 0);
  products
    .map((product, index) => ({ index, remainder: product % BigInt(total) }))
    // A remainder is under the total weight, so the difference is a safe integer.
    .sort((a, b) => Number(b.remainder - a.remainder))
    .slice(0, left)
    .forEach(({ index }) => {
      shares[index].amountMinor += 1;
    });
  return shares;
}
