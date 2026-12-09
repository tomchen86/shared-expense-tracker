import {
  splitByPercentage,
  splitEvenly,
  type Share,
} from '@shared-expense/domain';
import type { SqlExecutor } from '../storage';

/** The ways the form splits a group's expense (LEDGER-282.1). */
export type SplitWay = 'equally' | 'percentage';

export const WAY_NAMES: Record<SplitWay, string> = {
  equally: 'Equally',
  percentage: 'By percentage',
};

/**
 * The way a group's expense has (LEDGER-287.1). By percentage, `percentages` holds one for
 * each share, in the shares' order; otherwise it is empty.
 */
export interface ExpenseSplit {
  way: SplitWay;
  percentages: number[];
}

/**
 * What a save splits an amount by: evenly between `participants`, by a percentage for each
 * of them, or, with `shares`, the shares the expense was stored with, which a form with no
 * way keeps (LEDGER-55.3).
 */
export type SplitBy =
  | { participants: string[]; percentages?: number[] }
  | { shares: Share<string>[] };

export const sameShares = (
  left: readonly Share<string>[],
  right: readonly Share<string>[],
) =>
  left.length === right.length &&
  left.every(
    (share, index) =>
      share.participant === right[index].participant &&
      share.amountMinor === right[index].amountMinor,
  );

/**
 * Each person's share of `amountMinor` (LEDGER-284.1), or undefined when `by` gives none:
 * nobody to split between, percentages that do not add up to 100, or kept shares that do
 * not add up to the amount.
 */
export function splitShares(
  amountMinor: number,
  by: SplitBy,
): Share<string>[] | undefined {
  if ('shares' in by) {
    const { shares } = by;
    return new Set(shares.map((share) => share.participant)).size ===
      shares.length &&
      shares.every(
        (share) =>
          Number.isSafeInteger(share.amountMinor) && share.amountMinor >= 0,
      ) &&
      shares.reduce((sum, share) => sum + share.amountMinor, 0) === amountMinor
      ? shares
      : undefined;
  }
  const { participants, percentages } = by;
  return percentages
    ? splitByPercentage(
        amountMinor,
        participants.map((participant, index) => ({
          participant,
          percentage: percentages[index],
        })),
      )
    : splitEvenly(amountMinor, participants);
}

/** The way `by` is, which a save stores: none for kept shares. */
export const wayOf = (by: SplitBy): SplitWay | undefined =>
  'shares' in by ? undefined : by.percentages ? 'percentage' : 'equally';

/**
 * What a percentage field holds (LEDGER-283.1): 0 while it is empty, the number typed, or
 * undefined for text that is no percentage. Full-width digits count as digits.
 */
export function typedPercentage(text: string): number | undefined {
  const digits = text.replace(/[０-９]/g, (digit) =>
    String.fromCharCode(digit.charCodeAt(0) - 0xfee0),
  );
  return digits === ''
    ? 0
    : /^(0|[1-9]\d{0,2})$/.test(digits)
      ? Number(digits)
      : undefined;
}

/** The columns a read of expenses `e` takes the stored way from, each ending in a comma. */
export const SPLIT_COLUMNS = `
  (SELECT way FROM expense_splits WHERE expenseId = e.id) AS splitWay,
  (SELECT json_group_object(participant, percentage) FROM expense_split_percentages
    WHERE expenseId = e.id) AS splitPercentages,`;

export interface SplitColumns {
  splitWay: SplitWay | null;
  splitPercentages: string;
}

/**
 * The way an expense has (LEDGER-287.1): the stored one, or Equally when none is stored and
 * its shares are the even split of its amount in their order. Otherwise it has no way.
 */
export function expenseSplit(
  expense: { amountMinor: number; shares: Share<string>[] },
  stored: SplitColumns,
): ExpenseSplit | undefined {
  if (stored.splitWay === 'percentage') {
    // A Map: a member's ID can be a name every object has, such as `constructor`.
    const typed = new Map(
      Object.entries(
        JSON.parse(stored.splitPercentages) as Record<string, number>,
      ),
    );
    return {
      way: 'percentage',
      percentages: expense.shares.map((share) => typed.get(share.participant)!),
    };
  }
  const even = splitEvenly(
    expense.amountMinor,
    expense.shares.map((share) => share.participant),
  );
  return stored.splitWay === 'equally' ||
    (even && sameShares(even, expense.shares))
    ? { way: 'equally', percentages: [] }
    : undefined;
}

/** Stores `by` as the way of the expense `id`, in place of the one it had (LEDGER-287.1). */
export async function writeSplit(
  transaction: SqlExecutor,
  id: string,
  way: SplitWay,
  by: SplitBy,
) {
  // The percentages go with the way they belonged to.
  await transaction.run('DELETE FROM expense_splits WHERE expenseId = ?', [id]);
  await transaction.run(
    'INSERT INTO expense_splits (expenseId, way) VALUES (?, ?)',
    [id, way],
  );
  if ('shares' in by || !by.percentages) return;
  for (const [index, participant] of by.participants.entries())
    await transaction.run(
      'INSERT INTO expense_split_percentages (expenseId, participant, percentage) VALUES (?, ?, ?)',
      [id, participant, by.percentages[index]],
    );
}
