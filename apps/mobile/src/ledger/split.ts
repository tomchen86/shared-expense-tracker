import type { LabelKey } from '../ui/i18n';
import {
  sameSyncUnitValue,
  splitByPercentage,
  splitDiscountedParts,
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
import { storedJson } from '../sync/stored-json';

/** The ways the form splits a group's expense, in the Split list's order (LEDGER-282.3). */
export type SplitWay = 'equally' | 'percentage' | 'amount' | 'item';

export const WAY_NAMES: Record<SplitWay, LabelKey> = {
  equally: 'ledger.equally',
  percentage: 'ledger.percentage',
  amount: 'ledger.amountSplit',
  item: 'ledger.itemSplit',
};

/** The ways to split what the amounts of a split By amount or the items leave, in the Left Over list's order (LEDGER-293.2). */
export type LeftOverWay = 'equally' | 'percentage' | 'proportion';

export const LEFT_OVER_NAMES: Record<LeftOverWay, LabelKey> = {
  equally: 'ledger.sharedEqually',
  percentage: 'ledger.percentage',
  proportion: 'ledger.proportion',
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
  /** The discount on all the items, over 0; left out when there is none (LEDGER-612.1). */
  discountMinor?: number;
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
 * its numbers are the ones it opened with and do not give them (LEDGER-284.5).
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
 * Each person's share of a split By amount (LEDGER-284.5): their own amount, and their part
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
 * Each person's share of a split By item (LEDGER-284.6): the items and what they leave, rounded
 * once across all of them. Each item is a part for its people; what is left is one more
 * part, Shared equally or By percentage, and In proportion is none, so the whole amount
 * scales to the items, or splits evenly between everyone when they come to 0. A discount
 * comes off the items' parts alone. Undefined when the items, less the discount, come to more
 * than `amountMinor`, the discount to more than the items, or the percentages do not add up
 * to 100.
 */
function itemShares(
  amountMinor: number,
  participants: string[],
  { items, discountMinor = 0, leftOver, between, percentages }: ItemSplit,
): Share<string>[] | undefined {
  const typed = items.reduce((sum, item) => sum + item.amountMinor, 0);
  const rest = amountMinor - typed + discountMinor;
  const even = (people: string[]) =>
    people.map((participant) => ({ participant, weight: 1 }));
  const parts: PartOf<string>[] = items.map((item) => ({
    amountMinor: item.amountMinor,
    weights: even(item.people ?? participants),
  }));
  let restWeights: PartOf<string>['weights'] | undefined;
  if (rest > 0 && leftOver === 'equally')
    restWeights = even(
      between
        ? participants.filter((id) => between.includes(id))
        : participants,
    );
  if (rest > 0 && leftOver === 'percentage') {
    if (percentages!.reduce((sum, part) => sum + part, 0) !== 100)
      return undefined;
    restWeights = participants.map((participant, index) => ({
      participant,
      weight: percentages![index],
    }));
  }
  if (discountMinor > 0)
    return splitDiscountedParts(
      amountMinor,
      participants,
      parts,
      discountMinor,
      restWeights,
    );
  if (restWeights) parts.push({ amountMinor: rest, weights: restWeights });
  return typed === 0 && leftOver === 'proportion'
    ? splitEvenly(amountMinor, participants)
    : splitInParts(amountMinor, participants, parts);
}

/**
 * Each person's share of `amountMinor` (LEDGER-284.5), or undefined when `by` gives none:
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
  (SELECT discountMinor FROM expense_splits_by_amount WHERE expenseId = e.id) AS splitDiscount,
  (SELECT json_group_array(json_object('name', item.name, 'amountMinor', item.amountMinor,
      'people', json((SELECT json_group_array(participant) FROM expense_split_item_people
        WHERE expenseId = item.expenseId AND position = item.position))))
    FROM (SELECT * FROM expense_split_items WHERE expenseId = e.id ORDER BY position) AS item
  ) AS splitItems,
  (SELECT json_group_object(participant, amountMinor) FROM expense_split_amounts
    WHERE expenseId = e.id) AS splitAmounts,
  (SELECT json_group_object(participant, percentage) FROM expense_left_over_people
    WHERE expenseId = e.id) AS splitLeftOverPeople,
  (SELECT record FROM sync_records
    WHERE groupId = e.spaceId AND type = 'expense' AND id = e.id) AS splitRecord,`;

export interface SplitColumns {
  splitWay: 'equally' | 'percentage' | null;
  splitPercentages: string;
  splitLeftOver: LeftOverWay | null;
  splitByAmountWay: 'amount' | 'item' | null;
  splitDiscount: number | null;
  splitItems: string;
  splitAmounts: string;
  splitLeftOverPeople: string;
  /** The record of a shared ledger's expense as stored, or null: `heldMoney` reads it. */
  splitRecord: string | null;
}

/** The money a shared ledger's expense holds in the record `stored` has, if it holds any. */
export const heldMoney = (stored: Pick<SplitColumns, 'splitRecord'>) =>
  storedJson(stored.splitRecord, 'units', 'money', 'value') as
    SyncMoney | null | undefined;

// A Map: a member's ID can be a name every object has, such as `constructor`.
const byParticipant = <V>(json: string) =>
  new Map(Object.entries(JSON.parse(json) as Record<string, V>));

/**
 * A Left over setting with only what its way uses (LEDGER-287.4, BACKUP-35.2): shared
 * equally, the people who share it unless everyone does; by percentage, each sharer's.
 */
const leftOverSetting = (
  leftOver: LeftOverWay,
  between: string[],
  percentages: number[],
): LeftOverSplit => ({
  leftOver,
  ...(leftOver === 'equally' && between.length > 0 && { between }),
  ...(leftOver === 'percentage' && { percentages }),
});

/**
 * The way an expense has (LEDGER-287.4). Outside a shared ledger, the one the phone stores
 * for it. In a shared ledger, the one its record's money gives (SYNC-391.2), unless the
 * stored way was never sent (SYNC-490.1): written as another split than that money carries.
 * A stored way written as the same split is not shown as stored, which an edited export can
 * make differ (an item's blanks, an unnamed item of 0, Equally beside uneven shares). With
 * no way given either, Equally when its shares are the even split of its amount in their
 * order. Otherwise it has no way.
 */
export function expenseSplit(
  expense: { amountMinor: number; shares: Share<string>[] },
  stored: SplitColumns,
): ExpenseSplit | undefined {
  const own = storedSplit(expense, stored);
  const held = stored.splitRecord === null ? undefined : heldMoney(stored);
  if (own && (!held || isUnsent(expense, own, held))) return own;
  const given = held && wayOfMoney(held);
  if (given) return given;
  const even = splitEvenly(
    expense.amountMinor,
    expense.shares.map((share) => share.participant),
  );
  return even && sameShares(even, expense.shares)
    ? { way: 'equally', percentages: [] }
    : undefined;
}

/** Whether `way`, stored for `expense`, is written as another split than its record's money `held` carries (SYNC-437.3). */
function isUnsent(
  expense: { amountMinor: number; shares: Share<string>[] },
  way: ExpenseSplit,
  held: SyncMoney,
) {
  const { amountMinor, currency, payments, shares } = held;
  const written = syncSplit(expense.amountMinor, wayBy(expense.shares, way));
  return !sameSyncUnitValue(
    'money',
    {
      amountMinor,
      currency,
      payments,
      shares,
      ...(written && { split: written }),
    },
    held,
  );
}

/** The way the phone stores for an expense, if any (LEDGER-287.4), whatever its record's money carries. */
export function storedSplit(
  expense: { amountMinor: number; shares: Share<string>[] },
  stored: SplitColumns,
): ExpenseSplit | undefined {
  const sharers = expense.shares.map((share) => share.participant);
  if (stored.splitLeftOver) {
    const people = byParticipant<number | null>(stored.splitLeftOverPeople);
    const leftOver = leftOverSetting(
      stored.splitLeftOver,
      sharers.filter((id) => people.has(id)),
      sharers.map((id) => people.get(id)!),
    );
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
          ...(stored.splitDiscount !== null && {
            discountMinor: stored.splitDiscount,
          }),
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
  return undefined;
}

/** How many items an expense can have (LEDGER-303.1). */
export const ITEM_LIMIT = 100;

const EVERYONE: SyncSplitRest = { kind: 'equally', participants: [] };

/** The Left over way a rest of each kind stands for. */
const REST_WAYS = {
  equally: 'equally',
  percentage: 'percentage',
  proportional: 'proportion',
} as const;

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
    : byItem!.items
        .map((item) => ({
          amountMinor: item.amountMinor,
          // An item for everyone stores no people (LEDGER-287.4), and names no one.
          participants: participants.filter((id) => item.people?.includes(id)),
          name: item.name?.trim() || null,
        }))
        .filter((row) => row.name !== null || row.amountMinor !== 0);
  const discount = byItem?.discountMinor;
  const left = rows.reduce(
    (rest, row) => rest - row.amountMinor,
    amountMinor + (discount ?? 0),
  );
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
    ...(discount !== undefined && { discountMinor: discount }),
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
  const { participants, rows, discountMinor } = split;
  // The rest, whatever its kind: the people it names, and its percentages in the order of
  // the split's people, which is the format's (SYNC-381.1).
  const rest: {
    kind: SyncSplitRest['kind'];
    participants?: string[];
    percentages?: { percentage: number }[];
  } = split.rest;
  const percentages = (rest.percentages ?? []).map(
    ({ percentage }) => percentage,
  );
  if (split.way === 'percentage') return { way: 'percentage', percentages };
  const between = rest.participants ?? [];
  const left = rows.reduce(
    (sum, row) => sum - row.amountMinor,
    amountMinor + (discountMinor ?? 0),
  );
  if (
    (left === 0 && !(rest.kind === 'equally' && between.length === 0)) ||
    (split.way === 'item' && rows.length > ITEM_LIMIT) ||
    rows.some(
      (row) =>
        (row.name === null && row.amountMinor === 0) ||
        row.name !== (row.name?.trim() ?? null),
    )
  )
    return undefined;
  const leftOver = leftOverSetting(REST_WAYS[rest.kind], between, percentages);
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
      ...(discountMinor !== undefined && { discountMinor }),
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
    'INSERT INTO expense_splits_by_amount (expenseId, leftOver, way, discountMinor) VALUES (?, ?, ?, ?)',
    [
      id,
      kept.leftOver,
      byItem ? 'item' : 'amount',
      byItem?.discountMinor ?? null,
    ],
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
