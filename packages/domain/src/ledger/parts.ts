import type { Share } from './money';
import type { WeightOf } from './proportion';

/** One part of a split in parts: an amount, and the weights of the participants it is for. */
export interface PartOf<P> {
  amountMinor: number;
  weights: readonly WeightOf<P>[];
}

/**
 * Shares of `amountMinor` for `participants`, in their order, from the parts it is split
 * in, rounded once across all of them, or undefined when the split is rejected
 * (LEDGER-306.1, LEDGER-307.1).
 *
 * A stub from issue 325's spec, so the tests build: it rejects every split. The implementer
 * replaces the body.
 */
export function splitInParts<P>(
  amountMinor: number,
  participants: readonly P[],
  parts: readonly PartOf<P>[],
): Share<P>[] | undefined {
  void amountMinor;
  void participants;
  void parts;
  return undefined;
}
