import {
  splitByPercentage,
  splitEvenly,
  splitInParts,
  splitInProportion,
  type PartOf,
  type Share,
  type SyncMoney,
  type SyncSplit,
  type SyncSplitRest,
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
 * The Left over setting (LEDGER-287.4): how what the amounts or the items leave is split.
 * Shared equally, `between` holds the sharers who share it, and is absent when every sharer
 * does; By percentage, `percentages` holds each sharer's, in the shares' order.
 */
export interface LeftOverSplit {
  leftOver: LeftOverWay;
  between?: string[];
  percentages?: number[];
}

/** What goes with a split By amount (LEDGER-287.4): each sharer's amount, in the shares' order, 0 for none. */
export interface AmountSplit extends LeftOverSplit {
  amounts: number[];
}

/** An item of a split By item (LEDGER-287.4): its name, if any, its amount, and its people unless it is for everyone. */
export interface SplitItem {
  name?: string;
  amountMinor: number;
  people?: string[];
}

/** What goes with a split By item (LEDGER-287.4): the items, in the form's order. */
export interface ItemSplit extends LeftOverSplit {
  items: SplitItem[];
}

/**
 * The way a group's expense has (LEDGER-287.4). By percentage, `percentages` holds one for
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
 * A way to split an amount: evenly between `participants`, by a percentage for each of them,
 * by an amount for each of them or by items, with a way for the rest. With `keptShares`, the
 * shares are those, which the expense was stored with: a form keeps them while its way and
 * its numbers are the ones it opened with and do not give them (LEDGER-284.4).
 */
export interface WayBy {
  participants: string[];
  percentages?: number[];
  byAmount?: AmountSplit;
  byItem?: ItemSplit;
  keptShares?: Share<string>[];
}

/**
 * What a save splits an amount by: a way, or, with `shares`, the shares the expense was
 * stored with, which a form with no way keeps (LEDGER-55.5).
 */
export type SplitBy = WayBy | { shares: Share<string>[] };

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
 * Each person's share of a split By amount (LEDGER-284.4): their own amount, and their part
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
 * Each person's share of a split By item (LEDGER-284.4): the items and what they leave, rounded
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
 * Each person's share of `amountMinor` (LEDGER-284.4), or undefined when `by` gives none:
 * nobody to split between, percentages that do not add up to 100, amounts or items that
 * come to more than it, or kept shares that do not add up to the amount.
 */
export function splitShares(
  amountMinor: number,
  by: SplitBy,
): Share<string>[] | undefined {
  const kept = 'shares' in by ? by.shares : by.keptShares;
  if (kept) {
    return new Set(kept.map((share) => share.participant)).size ===
      kept.length &&
      kept.every((share) => isAmount(share.amountMinor)) &&
      kept.reduce((sum, share) => sum + share.amountMinor, 0) === amountMinor
      ? kept
      : undefined;
  }
  const { participants, percentages, byAmount, byItem } = by as WayBy;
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
    WHERE expenseId = e.id) AS splitLeftOverPeople,
  (SELECT json_extract(record, '$.units.money.value') FROM sync_records
    WHERE groupId = e.spaceId AND type = 'expense' AND id = e.id) AS splitMoney,`;

export interface SplitColumns {
  splitWay: 'equally' | 'percentage' | null;
  splitPercentages: string;
  splitLeftOver: LeftOverWay | null;
  splitByAmountWay: 'amount' | 'item' | null;
  splitItems: string;
  splitAmounts: string;
  splitLeftOverPeople: string;
  /** The money unit of a shared ledger's expense as its record holds it, or null. */
  splitMoney: string | null;
}

// A Map: a member's ID can be a name every object has, such as `constructor`.
const byParticipant = <V>(json: string) =>
  new Map(Object.entries(JSON.parse(json) as Record<string, V>));

/**
 * The way an expense has (LEDGER-287.4). The one the phone stores for it, which the money
 * of a shared ledger's expense carries too unless it was never sent (SYNC-437.1). With none
 * stored, the one its record's money gives (SYNC-391.2); and with none there either, Equally
 * when its shares are the even split of its amount in their order. Otherwise it has no way.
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
  if (stored.splitWay === 'equally') return { way: 'equally', percentages: [] };
  const given =
    stored.splitMoney === null
      ? undefined
      : wayOfMoney(JSON.parse(stored.splitMoney) as SyncMoney);
  if (given) return given;
  const even = splitEvenly(expense.amountMinor, sharers);
  return even && sameShares(even, expense.shares)
    ? { way: 'equally', percentages: [] }
    : undefined;
}

/** How many items an expense can have (LEDGER-303.1). */
export const ITEM_LIMIT = 100;

const EVERYONE: SyncSplitRest = { kind: 'equally', participants: [] };

/**
 * The split a money unit carries for a way of splitting `amountMinor` (SYNC-435.1): none
 * for Equally. Written as a save stores the way (LEDGER-287.4): no amount of 0, no item
 * with no name and an amount of 0, each name without the blanks around it, and what is left
 * over shared equally by everyone when nothing is.
 */
export function syncSplit(
  amountMinor: number,
  { participants, percentages, byAmount, byItem }: WayBy,
): SyncSplit | undefined {
  const each = (values: number[]) =>
    participants.map((participant, index) => ({
      participant,
      percentage: values[index],
    }));
  if (percentages) {
    return {
      way: 'percentage',
      participants,
      rows: [],
      rest: { kind: 'percentage', percentages: each(percentages) },
    };
  }
  const kept = byAmount ?? byItem;
  if (!kept) return undefined;
  const rows = byAmount
    ? participants.flatMap((participant, index) =>
        byAmount.amounts[index] > 0
          ? [
              {
                amountMinor: byAmount.amounts[index],
                participants: [participant],
                name: null,
              },
            ]
          : [],
      )
    : byItem!.items.flatMap((item) => {
        const name = item.name?.trim() || null;
        const people = participants.filter((id) => item.people?.includes(id));
        return name === null && item.amountMinor === 0
          ? []
          : [
              {
                amountMinor: item.amountMinor,
                // Everyone is written as nobody, and so is an item with nobody left.
                participants: people.length < participants.length ? people : [],
                name,
              },
            ];
      });
  const left = rows.reduce((rest, row) => rest - row.amountMinor, amountMinor);
  const between = participants.filter((id) => kept.between?.includes(id));
  return {
    way: byAmount ? 'amount' : 'item',
    participants,
    rows,
    rest:
      left === 0
        ? EVERYONE
        : kept.leftOver === 'proportion'
          ? { kind: 'proportional' }
          : kept.leftOver === 'percentage'
            ? { kind: 'percentage', percentages: each(kept.percentages!) }
            : between.length > 0 && between.length < participants.length
              ? { kind: 'equally', participants: between }
              : EVERYONE,
  };
}

/** The way `split` is of an expense with these `shares`, as `syncSplit` takes it. */
export const wayBy = (
  shares: readonly Share<string>[],
  split: ExpenseSplit | undefined,
): WayBy => ({
  participants: shares.map((share) => share.participant),
  ...(split?.way === 'percentage' && { percentages: split.percentages }),
  byAmount: split?.byAmount,
  byItem: split?.byItem,
});

/**
 * The way the money of a shared ledger's expense gives it, when the split it carries is one
 * this app writes (SYNC-435.1): `syncSplit` read backwards. Undefined for money with no
 * split or with any other split, the format's own Equally included.
 */
export function wayOfMoney({
  amountMinor,
  shares,
  split,
}: SyncMoney): ExpenseSplit | undefined {
  if (
    !split ||
    split.way === 'equally' ||
    split.participants.length !== shares.length ||
    split.participants.some((id, index) => id !== shares[index].participant)
  )
    return undefined;
  const { participants, rows, rest } = split;
  if (split.way === 'percentage') {
    // The format gives this way a percentage for each of its people, in their order.
    const { percentages } = rest as Extract<
      SyncSplitRest,
      { kind: 'percentage' }
    >;
    return {
      way: 'percentage',
      percentages: percentages.map(({ percentage }) => percentage),
    };
  }
  const left = rows.reduce((sum, row) => sum - row.amountMinor, amountMinor);
  if (
    (left === 0 &&
      !(rest.kind === 'equally' && rest.participants.length === 0)) ||
    (split.way === 'item' && rows.length > ITEM_LIMIT) ||
    rows.some(
      (row) =>
        (row.name === null && row.amountMinor === 0) ||
        row.name !== (row.name?.trim() ?? null),
    )
  )
    return undefined;
  const leftOver: LeftOverSplit =
    rest.kind === 'proportional'
      ? { leftOver: 'proportion' }
      : rest.kind === 'percentage'
        ? {
            leftOver: 'percentage',
            percentages: rest.percentages.map(({ percentage }) => percentage),
          }
        : {
            leftOver: 'equally',
            ...(rest.participants.length > 0 && { between: rest.participants }),
          };
  if (split.way === 'amount') {
    return {
      way: 'amount',
      percentages: [],
      byAmount: {
        ...leftOver,
        amounts: participants.map(
          (id) =>
            rows.find((row) => row.participants[0] === id)?.amountMinor ?? 0,
        ),
      },
    };
  }
  return {
    way: 'item',
    percentages: [],
    byItem: {
      ...leftOver,
      items: rows.map((row) => ({
        ...(row.name !== null && { name: row.name }),
        amountMinor: row.amountMinor,
        ...(row.participants.length > 0 && { people: row.participants }),
      })),
    },
  };
}

/** Forgets the way stored for the expense `id`, with all that goes with it. */
export async function deleteSplit(transaction: SqlExecutor, id: string) {
  await transaction.run('DELETE FROM expense_splits WHERE expenseId = ?', [id]);
  await transaction.run(
    'DELETE FROM expense_splits_by_amount WHERE expenseId = ?',
    [id],
  );
}

/** Stores `by` as the way of the expense `id`, in place of the one it had (LEDGER-287.4). */
export async function writeSplit(
  transaction: SqlExecutor,
  id: string,
  by: WayBy,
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
  // An amount of 0 is not kept: typed or not, it is the same (LEDGER-287.4).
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
