import {
  splitByPercentage,
  splitEvenly,
  splitInParts,
  splitInProportion,
  type PartOf,
  type Share,
} from '@shared-expense/domain';
import type { SqlExecutor } from '../storage';

/** The ways the form splits a group's expense, in the Split list's order (LEDGER-282.3). */
export type SplitWay = 'equally' | 'percentage' | 'amount' | 'item';

export const WAY_NAMES: Record<SplitWay, string> = {
  equally: 'Equally',
  percentage: 'By percentage',
  amount: 'By amount',
  item: 'By item',
};

/** The ways to split what the amounts of a split By amount or the items leave, in the Left Over list's order (LEDGER-293.2). */
export type LeftOverWay = 'equally' | 'percentage' | 'proportion';

export const LEFT_OVER_NAMES: Record<LeftOverWay, string> = {
  equally: 'Shared equally',
  percentage: 'By percentage',
  proportion: 'In proportion',
};

/**
 * The Left over setting (LEDGER-287.3): how what the amounts or the items leave is split.
 * Shared equally, `between` holds the sharers who share it, and is absent when every sharer
 * does; By percentage, `percentages` holds each sharer's, in the shares' order.
 */
export interface LeftOverSplit {
  leftOver: LeftOverWay;
  between?: string[];
  percentages?: number[];
}

/** What goes with a split By amount (LEDGER-287.3): each sharer's amount, in the shares' order, 0 for none. */
export interface AmountSplit extends LeftOverSplit {
  amounts: number[];
}

/** An item of a split By item (LEDGER-287.3): its name, if any, its amount, and its people unless it is for everyone. */
export interface SplitItem {
  name?: string;
  amountMinor: number;
  people?: string[];
}

/** What goes with a split By item (LEDGER-287.3): the items, in the form's order. */
export interface ItemSplit extends LeftOverSplit {
  items: SplitItem[];
}

/**
 * The way a group's expense has (LEDGER-287.3). By percentage, `percentages` holds one for
 * each share, in the shares' order; otherwise it is empty. By amount, `byAmount` holds what
 * goes with it, and By item, `byItem`.
 */
export interface ExpenseSplit {
  way: SplitWay;
  percentages: number[];
  byAmount?: AmountSplit;
  byItem?: ItemSplit;
}

/**
 * What a save splits an amount by: evenly between `participants`, by a percentage for each
 * of them, by an amount for each of them or by items, with a way for the rest, or, with
 * `shares`, the shares the expense was stored with, which a form with no way keeps
 * (LEDGER-55.5).
 */
export type SplitBy =
  | {
      participants: string[];
      percentages?: number[];
      byAmount?: AmountSplit;
      byItem?: ItemSplit;
    }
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
 * Each person's share of a split By amount (LEDGER-284.3): their own amount, and their part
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
 * Each person's share of a split By item (LEDGER-284.3): the items and what they leave, rounded
 * once across all of them. Each item is a part for its people; what is left is one more
 * part, Shared equally or By percentage, and In proportion is none, so the whole amount
 * scales to the items, or splits evenly between everyone when they come to 0. Undefined when
 * the items come to more than `amountMinor`, or the percentages do not add up to 100.
 */
function itemShares(
  amountMinor: number,
  participants: string[],
  { items, leftOver, between, percentages }: ItemSplit,
): Share<string>[] | undefined {
  const typed = items.reduce((sum, item) => sum + item.amountMinor, 0);
  const rest = amountMinor - typed;
  const even = (people: string[]) =>
    people.map((participant) => ({ participant, weight: 1 }));
  const parts: PartOf<string>[] = items.map((item) => ({
    amountMinor: item.amountMinor,
    weights: even(item.people ?? participants),
  }));
  if (rest > 0 && leftOver === 'equally')
    parts.push({
      amountMinor: rest,
      weights: even(
        between
          ? participants.filter((id) => between.includes(id))
          : participants,
      ),
    });
  if (rest > 0 && leftOver === 'percentage') {
    if (percentages!.reduce((sum, part) => sum + part, 0) !== 100)
      return undefined;
    parts.push({
      amountMinor: rest,
      weights: participants.map((participant, index) => ({
        participant,
        weight: percentages![index],
      })),
    });
  }
  return typed === 0 && leftOver === 'proportion'
    ? splitEvenly(amountMinor, participants)
    : splitInParts(amountMinor, participants, parts);
}

/**
 * Each person's share of `amountMinor` (LEDGER-284.3), or undefined when `by` gives none:
 * nobody to split between, percentages that do not add up to 100, amounts or items that
 * come to more than it, or kept shares that do not add up to the amount.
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
  const { participants, percentages, byAmount, byItem } = by;
  return byItem
    ? itemShares(amountMinor, participants, byItem)
    : byAmount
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
  (SELECT way FROM expense_splits_by_amount WHERE expenseId = e.id) AS splitByAmountWay,
  (SELECT json_group_array(json_object('name', item.name, 'amountMinor', item.amountMinor,
      'people', json((SELECT json_group_array(participant) FROM expense_split_item_people
        WHERE expenseId = item.expenseId AND position = item.position))))
    FROM (SELECT * FROM expense_split_items WHERE expenseId = e.id ORDER BY position) AS item
  ) AS splitItems,
  (SELECT json_group_object(participant, amountMinor) FROM expense_split_amounts
    WHERE expenseId = e.id) AS splitAmounts,
  (SELECT json_group_object(participant, percentage) FROM expense_left_over_people
    WHERE expenseId = e.id) AS splitLeftOverPeople,`;

export interface SplitColumns {
  splitWay: 'equally' | 'percentage' | null;
  splitPercentages: string;
  splitLeftOver: LeftOverWay | null;
  splitByAmountWay: 'amount' | 'item' | null;
  splitItems: string;
  splitAmounts: string;
  splitLeftOverPeople: string;
}

// A Map: a member's ID can be a name every object has, such as `constructor`.
const byParticipant = <V>(json: string) =>
  new Map(Object.entries(JSON.parse(json) as Record<string, V>));

/**
 * The way an expense has (LEDGER-287.3): the stored one, or Equally when none is stored and
 * its shares are the even split of its amount in their order. Otherwise it has no way.
 */
export function expenseSplit(
  expense: { amountMinor: number; shares: Share<string>[] },
  stored: SplitColumns,
): ExpenseSplit | undefined {
  const sharers = expense.shares.map((share) => share.participant);
  if (stored.splitLeftOver) {
    const people = byParticipant<number | null>(stored.splitLeftOverPeople);
    // What the stored Left over way does not use is not read (BACKUP-35.2).
    const leftOver: LeftOverSplit = {
      leftOver: stored.splitLeftOver,
      ...(stored.splitLeftOver === 'equally' &&
        people.size > 0 && {
          between: sharers.filter((id) => people.has(id)),
        }),
      ...(stored.splitLeftOver === 'percentage' && {
        percentages: sharers.map((id) => people.get(id)!),
      }),
    };
    if (stored.splitByAmountWay === 'item') {
      const items = JSON.parse(stored.splitItems) as {
        name: string | null;
        amountMinor: number;
        people: string[];
      }[];
      return {
        way: 'item',
        percentages: [],
        byItem: {
          ...leftOver,
          items: items.map(({ name, amountMinor, people: those }) => ({
            ...(name !== null && { name }),
            amountMinor,
            ...(those.length > 0 && {
              people: sharers.filter((id) => those.includes(id)),
            }),
          })),
        },
      };
    }
    const amounts = byParticipant<number>(stored.splitAmounts);
    return {
      way: 'amount',
      percentages: [],
      byAmount: {
        ...leftOver,
        amounts: sharers.map((id) => amounts.get(id) ?? 0),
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

/** Stores `by` as the way of the expense `id`, in place of the one it had (LEDGER-287.3). */
export async function writeSplit(
  transaction: SqlExecutor,
  id: string,
  by: Exclude<SplitBy, { shares: unknown }>,
) {
  // What went with the way it had goes with it.
  await deleteSplit(transaction, id);
  const { participants, percentages, byAmount, byItem } = by;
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
  if (!byAmount && !byItem) {
    await transaction.run(
      'INSERT INTO expense_splits (expenseId, way) VALUES (?, ?)',
      [id, percentages ? 'percentage' : 'equally'],
    );
    await rows('expense_split_percentages', 'percentage', percentages ?? []);
    return;
  }
  const kept = (byAmount ?? byItem)!;
  await transaction.run(
    'INSERT INTO expense_splits_by_amount (expenseId, leftOver, way) VALUES (?, ?, ?)',
    [id, kept.leftOver, byItem ? 'item' : 'amount'],
  );
  // An amount of 0 is not kept: typed or not, it is the same (LEDGER-287.3).
  if (byAmount)
    await rows(
      'expense_split_amounts',
      'amountMinor',
      byAmount.amounts.map((amount) => amount || undefined),
    );
  // The items in their order from 1, each item's people only when not everyone.
  for (const [index, item] of (byItem?.items ?? []).entries()) {
    await transaction.run(
      'INSERT INTO expense_split_items (expenseId, position, name, amountMinor) VALUES (?, ?, ?, ?)',
      [id, index + 1, item.name ?? null, item.amountMinor],
    );
    for (const participant of item.people ?? [])
      await transaction.run(
        'INSERT INTO expense_split_item_people (expenseId, position, participant) VALUES (?, ?, ?)',
        [id, index + 1, participant],
      );
  }
  // Who shares what is left over, when not everyone does, or each sharer's percentage of it.
  await rows(
    'expense_left_over_people',
    'percentage',
    kept.percentages ??
      participants.map((participant) =>
        kept.between?.includes(participant) ? null : undefined,
      ),
  );
}
