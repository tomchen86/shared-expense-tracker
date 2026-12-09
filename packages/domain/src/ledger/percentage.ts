import type { Share } from './money';

/** One participant's whole-number percentage of an amount. */
export interface PercentageOf<P> {
  participant: P;
  percentage: number;
}

/**
 * Shares of `amountMinor` by each participant's percentage, in the participants' order, or
 * undefined when the split is rejected (LEDGER-280.1, LEDGER-281.1).
 *
 * Not written yet: issue 323's implementer writes it. Until then it rejects every split.
 */
export function splitByPercentage<P>(
  amountMinor: number,
  parts: readonly PercentageOf<P>[],
): Share<P>[] | undefined {
  void amountMinor;
  void parts;
  return undefined;
}
