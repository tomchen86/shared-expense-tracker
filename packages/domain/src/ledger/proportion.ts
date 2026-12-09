import type { Share } from './money';

/** One participant's weight in a split in proportion. */
export interface WeightOf<P> {
  participant: P;
  weight: number;
}

/**
 * Shares of `amountMinor` in proportion to each participant's weight, in the participants'
 * order, or undefined when the split is rejected (LEDGER-289.1, LEDGER-290.1).
 *
 * A stub from issue 324's spec, so the tests build: it rejects every split. The implementer
 * replaces the body.
 */
export function splitInProportion<P>(
  amountMinor: number,
  parts: readonly WeightOf<P>[],
): Share<P>[] | undefined {
  void amountMinor;
  void parts;
  return undefined;
}
