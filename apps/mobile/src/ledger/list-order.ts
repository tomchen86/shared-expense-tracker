import type { SqlExecutor } from '../storage';

export const ORDER_NAMES = {
  newest: 'filters.newest',
  oldest: 'filters.oldest',
  edited: 'filters.recent',
  highest: 'filters.highestFirst',
  lowest: 'filters.lowestFirst',
} as const;

export type ListOrder = keyof typeof ORDER_NAMES;

export const ORDER_OPTIONS = Object.entries(ORDER_NAMES).map(([id, name]) => ({
  id,
  name,
}));

export async function readListOrders(database: SqlExecutor) {
  const rows = await database.all<{ spaceId: string; sortOrder: ListOrder }>(
    'SELECT spaceId, sortOrder FROM expense_list_orders',
  );
  return new Map(rows.map(({ spaceId, sortOrder }) => [spaceId, sortOrder]));
}

export function saveListOrder(
  database: SqlExecutor,
  spaceId: string,
  order: ListOrder,
) {
  return database.run(
    `INSERT INTO expense_list_orders (spaceId, sortOrder) VALUES (?, ?)
     ON CONFLICT (spaceId) DO UPDATE SET sortOrder = excluded.sortOrder`,
    [spaceId, order],
  );
}
