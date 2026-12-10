import {
  splitByPercentage,
  splitEvenly,
  splitInProportion,
  type Share,
} from '@shared-expense/domain';
import type { SqlExecutor } from '../storage';

/** The ways the form splits a group's expense, in the Split list's order (LEDGER-282.2). */
export type SplitWay = 'equally' | 'percentage' | 'amount';

export const WAY_NAMES: Record<SplitWay, string> = {
  equally: 'Equally',
  percentage: 'By percentage',
  amount: 'By amount',
};

/** The ways to split what the amounts of a split By amount leave, in the Left Over list's order (LEDGER-293.1). */
export type LeftOverWay = 'equally' | 'percentage' | 'proportion';

export const LEFT_OVER_NAMES: Record<LeftOverWay, string> = {
  equally: 'Shared equally',
  percentage: 'By percentage',
  proportion: 'In proportion',
};

/**
 * What goes with a split By amount (LEDGER-287.2): each sharer's amount, in the shares'
 * order, 0 for none, and how what they leave is split. Shared equally, `between` holds the
 * sharers who share it, and is absent when every sharer does; By percentage, `percentages`
 * holds each sharer's, in the shares' order.
 */
export interface AmountSplit {
  amounts: number[];
  leftOver: LeftOverWay;
  between?: string[];
  percentages?: number[];
}

/**
 * The way a group's expense has (LEDGER-287.2). By percentage, `percentages` holds one for
 * each share, in the shares' order; otherwise it is empty. By amount, `byAmount` holds what
 * goes with it.
 */
export interface ExpenseSplit {
  way: SplitWay;
  percentages: number[];
  byAmount?: AmountSplit;
}

/**
 * What a save splits an amount by: evenly between `participants`, by a percentage for each
 * of them, by an amount for each of them and a way for the rest, or, with `shares`, the
 * shares the expense was stored with, which a form with no way keeps (LEDGER-55.4).
 */
export type SplitBy =
  | { participants: string[]; percentages?: number[]; byAmount?: AmountSplit }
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

const isAmount = (amount: number) =>
  Number.isSafeInteger(amount) && amount >= 0;

/**
 * Each person's share of a split By amount (LEDGER-284.2): their own amount, and their part
 * of what the amounts leave. Undefined when the amounts come to more than `amountMinor`, or
 * the way to split the rest gives no shares.
 */
function amountShares(
  amountMinor: number,
  participants: string[],
  { amounts, leftOver, between, percentages }: AmountSplit,
): Share<string>[] | undefined {
  const typed = amounts.reduce((sum, amount) => sum + amount, 0);
  const rest = amountMinor - typed;
  // Each rule checks the people it is given; with nothing left over, none of them runs.
  if (!amounts.every(isAmount) || !splitEvenly(amountMinor, participants))
    return undefined;
  const parts =
    rest === 0
      ? []
      : leftOver === 'percentage'
        ? splitByPercentage(
            rest,
            participants.map((participant, index) => ({
              participant,
              percentage: percentages![index],
            })),
          )
        : leftOver === 'proportion' && typed > 0
          ? splitInProportion(
              rest,
              participants.map((participant, index) => ({
                participant,
                weight: amounts[index],
              })),
            )
          : // In proportion to no amounts is an even split between everyone.
            splitEvenly(
              rest,
              leftOver === 'equally' && between
                ? participants.filter((id) => between.includes(id))
                : participants,
            );
  return (
    parts &&
    participants.map((participant, index) => ({
      participant,
      amountMinor:
        amounts[index] +
        (parts.find((part) => part.participant === participant)?.amountMinor ??
          0),
    }))
  );
}

/**
 * Each person's share of `amountMinor` (LEDGER-284.2), or undefined when `by` gives none:
 * nobody to split between, percentages that do not add up to 100, amounts that come to
 * more than it, or kept shares that do not add up to the amount.
 */
export function splitShares(
  amountMinor: number,
  by: SplitBy,
): Share<string>[] | undefined {
  if ('shares' in by) {
    const { shares } = by;
    return new Set(shares.map((share) => share.participant)).size ===
      shares.length &&
      shares.every((share) => isAmount(share.amountMinor)) &&
      shares.reduce((sum, share) => sum + share.amountMinor, 0) === amountMinor
      ? shares
      : undefined;
  }
  const { participants, percentages, byAmount } = by;
  return byAmount
    ? amountShares(amountMinor, participants, byAmount)
    : percentages
      ? splitByPercentage(
          amountMinor,
          participants.map((participant, index) => ({
            participant,
            percentage: percentages[index],
          })),
        )
      : splitEvenly(amountMinor, participants);
}

/**
 * What a percentage field holds (LEDGER-283.2): 0 while it is empty, the number typed, or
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
    WHERE expenseId = e.id) AS splitPercentages,
  (SELECT leftOver FROM expense_splits_by_amount WHERE expenseId = e.id) AS splitLeftOver,
  (SELECT json_group_object(participant, amountMinor) FROM expense_split_amounts
    WHERE expenseId = e.id) AS splitAmounts,
  (SELECT json_group_object(participant, percentage) FROM expense_left_over_people
    WHERE expenseId = e.id) AS splitLeftOverPeople,`;

export interface SplitColumns {
  splitWay: Exclude<SplitWay, 'amount'> | null;
  splitPercentages: string;
  splitLeftOver: LeftOverWay | null;
  splitAmounts: string;
  splitLeftOverPeople: string;
}

// A Map: a member's ID can be a name every object has, such as `constructor`.
const byParticipant = <V>(json: string) =>
  new Map(Object.entries(JSON.parse(json) as Record<string, V>));

/**
 * The way an expense has (LEDGER-287.2): the stored one, or Equally when none is stored and
 * its shares are the even split of its amount in their order. Otherwise it has no way.
 */
export function expenseSplit(
  expense: { amountMinor: number; shares: Share<string>[] },
  stored: SplitColumns,
): ExpenseSplit | undefined {
  const sharers = expense.shares.map((share) => share.participant);
  if (stored.splitLeftOver) {
    const amounts = byParticipant<number>(stored.splitAmounts);
    const people = byParticipant<number | null>(stored.splitLeftOverPeople);
    return {
      way: 'amount',
      percentages: [],
      byAmount: {
        amounts: sharers.map((id) => amounts.get(id) ?? 0),
        leftOver: stored.splitLeftOver,
        ...(stored.splitLeftOver === 'equally' &&
          people.size > 0 && {
            between: sharers.filter((id) => people.has(id)),
          }),
        ...(stored.splitLeftOver === 'percentage' && {
          percentages: sharers.map((id) => people.get(id)!),
        }),
      },
    };
  }
  if (stored.splitWay === 'percentage') {
    const typed = byParticipant<number>(stored.splitPercentages);
    return {
      way: 'percentage',
      percentages: sharers.map((id) => typed.get(id)!),
    };
  }
  const even = splitEvenly(expense.amountMinor, sharers);
  return stored.splitWay === 'equally' ||
    (even && sameShares(even, expense.shares))
    ? { way: 'equally', percentages: [] }
    : undefined;
}

/** Forgets the way stored for the expense `id`, with all that goes with it. */
export async function deleteSplit(transaction: SqlExecutor, id: string) {
  await transaction.run('DELETE FROM expense_splits WHERE expenseId = ?', [id]);
  await transaction.run(
    'DELETE FROM expense_splits_by_amount WHERE expenseId = ?',
    [id],
  );
}

/** Stores `by` as the way of the expense `id`, in place of the one it had (LEDGER-287.2). */
export async function writeSplit(
  transaction: SqlExecutor,
  id: string,
  by: Exclude<SplitBy, { shares: unknown }>,
) {
  // What went with the way it had goes with it.
  await deleteSplit(transaction, id);
  const { participants, percentages, byAmount } = by;
  /** A row for each participant `values` has something for, null included. */
  async function rows(
    table: string,
    column: string,
    values: (number | null | undefined)[],
  ) {
    for (const [index, participant] of participants.entries())
      if (values[index] !== undefined)
        await transaction.run(
          `INSERT INTO ${table} (expenseId, participant, ${column}) VALUES (?, ?, ?)`,
          [id, participant, values[index]],
        );
  }
  if (!byAmount) {
    await transaction.run(
      'INSERT INTO expense_splits (expenseId, way) VALUES (?, ?)',
      [id, percentages ? 'percentage' : 'equally'],
    );
    await rows('expense_split_percentages', 'percentage', percentages ?? []);
    return;
  }
  await transaction.run(
    'INSERT INTO expense_splits_by_amount (expenseId, leftOver) VALUES (?, ?)',
    [id, byAmount.leftOver],
  );
  // An amount of 0 is not kept: typed or not, it is the same (LEDGER-287.2).
  await rows(
    'expense_split_amounts',
    'amountMinor',
    byAmount.amounts.map((amount) => amount || undefined),
  );
  // Who shares what is left over, when not everyone does, or each sharer's percentage of it.
  await rows(
    'expense_left_over_people',
    'percentage',
    byAmount.percentages ??
      participants.map((participant) =>
        byAmount.between?.includes(participant) ? null : undefined,
      ),
  );
}
