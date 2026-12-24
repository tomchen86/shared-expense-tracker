import type { SqlExecutor } from '../storage';
import type { ItemSplit } from './split';

/**
 * What a personal expense keeps of its receipt (LEDGER-635.1): the items, in the form's order,
 * and the discount on all of them, over 0, left out when there is none. They are the expense's
 * own and of no split (ADR-0091).
 */
export type PersonalItems = Pick<ItemSplit, 'items' | 'discountMinor'>;

/** The columns a read of expenses `e` takes them from, each ending in a comma. */
export const PERSONAL_ITEM_COLUMNS = `
  (SELECT json_group_array(json_object('name', name, 'amountMinor', amountMinor))
    FROM (SELECT * FROM personal_expense_items WHERE expenseId = e.id ORDER BY position)
  ) AS personalItems,
  (SELECT discountMinor FROM personal_expense_discounts WHERE expenseId = e.id) AS personalDiscount,`;

export interface PersonalItemColumns {
  personalItems: string;
  personalDiscount: number | null;
}

/** What those columns hold: no items when the expense keeps none. */
export function storedPersonalItems(row: PersonalItemColumns): PersonalItems {
  const items = JSON.parse(row.personalItems) as {
    name: string | null;
    amountMinor: number;
  }[];
  return {
    items: items.map(({ name, amountMinor }) => ({
      ...(name !== null && { name }),
      amountMinor,
    })),
    ...(row.personalDiscount !== null && {
      discountMinor: row.personalDiscount,
    }),
  };
}

/** Stores `kept` as what the expense `id` keeps of its receipt, in place of what it kept before. */
export async function writePersonalItems(
  transaction: SqlExecutor,
  id: string,
  { items, discountMinor }: PersonalItems = { items: [] },
) {
  for (const table of ['personal_expense_items', 'personal_expense_discounts'])
    await transaction.run(`DELETE FROM ${table} WHERE expenseId = ?`, [id]);
  for (const [index, item] of items.entries())
    await transaction.run(
      'INSERT INTO personal_expense_items (expenseId, position, name, amountMinor) VALUES (?, ?, ?, ?)',
      [id, index + 1, item.name ?? null, item.amountMinor],
    );
  if (discountMinor !== undefined)
    await transaction.run(
      'INSERT INTO personal_expense_discounts (expenseId, discountMinor) VALUES (?, ?)',
      [id, discountMinor],
    );
}
