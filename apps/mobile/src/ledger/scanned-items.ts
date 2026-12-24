import { typedPaid } from './payer-amounts';
import type { ItemDraft } from './use-expense-form';

/**
 * Of a receipt with more charges, only none and all of them are tried: with many, some would come to
 * almost any amount, and hide what was misread.
 */
const MOST_CHARGES = 5;

/**
 * By how much a receipt's items miss the form's amount with all of its `charges` added (LEDGER-617.1),
 * `left` being what the items, less the discount, leave of it. Undefined when they come to it with
 * none, some or all of the charges: the user can give one an item of its own, or leave it out.
 */
function mismatch(left: number, charges: readonly number[]) {
  const all = charges.reduce((sum, charge) => sum + charge, 0);
  const sums =
    charges.length > MOST_CHARGES
      ? [0, all]
      : charges.reduce(
          (tried, charge) => [...tried, ...tried.map((sum) => sum + charge)],
          [0],
        );
  return sums.includes(left) ? undefined : Math.abs(left - all);
}

/**
 * What the items that a scan put on the form leave in doubt, as the user has changed them since: by
 * how much they miss the amount (LEDGER-617.1), or else that one of a receipt has an amount and no
 * name (LEDGER-618.1). `left` is undefined while a field or the form's amount holds no amount.
 */
export function doubtAbout(
  { items, charges }: { items: ItemDraft[]; charges: readonly number[] },
  left: number | undefined,
  currency: string,
): number | 'nameless' | undefined {
  const missing =
    left !== undefined && items.some((item) => item.isScanned)
      ? mismatch(left, charges)
      : undefined;
  if (missing !== undefined) return missing;
  const isNameless = ({ isUnnamed, name, amount }: ItemDraft) => {
    const typed = typedPaid(amount, currency);
    return isUnnamed && !name.trim() && typeof typed === 'number' && typed > 0;
  };
  return items.some(isNameless) ? 'nameless' : undefined;
}
