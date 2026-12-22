import type { SqlExecutor } from '../storage';
import { storedJson } from '../sync/stored-json';
import { filterHides } from './expense-list';
import type { Expense } from './expenses';
import {
  NO_FILTER,
  filterAmount,
  hasFilter,
  type ListFilter,
  type SavedFilter,
} from './list-filter';

/**
 * LEDGER-424.1 excludes NUL from both choices and Currency. The query binds choices
 * as JSON. Only Currency is bound directly as text and cut short at NUL on iOS.
 */
const isConditionText = (value: unknown) =>
  typeof value === 'string' && !value.includes('\u0000');

const isSelection = (value: unknown): value is string[] =>
  Array.isArray(value) &&
  value.every((choice) => isConditionText(choice) && choice !== '') &&
  new Set(value).size === value.length;

/** Stored bounds must already be in the form the amount field writes (LEDGER-422.1). */
const isStoredAmount = (value: unknown) =>
  typeof value === 'string' && filterAmount(value) === value;

/**
 * Only the filter conditions count. Those the screen does not offer must be off
 * (LEDGER-416.3, LEDGER-421.1).
 */
function isListFilter(
  value: unknown,
  expenseList: boolean,
): value is ListFilter {
  if (typeof value !== 'object' || value === null) return false;
  const { categories, stores, ledgers, payers, paidByMe, min, max, currency } =
    value as Record<string, unknown>;
  return (
    isSelection(categories) &&
    (stores === undefined ||
      (Array.isArray(stores) &&
        stores.every(
          (store) => store === null || (isConditionText(store) && store !== ''),
        ) &&
        new Set(stores).size === stores.length)) &&
    isSelection(ledgers) &&
    isSelection(payers) &&
    typeof paidByMe === 'boolean' &&
    (expenseList ? payers.length === 0 : ledgers.length === 0 && !paidByMe) &&
    isStoredAmount(min) &&
    isStoredAmount(max) &&
    isConditionText(currency)
  );
}

/** Stored names need only be nonempty and trimmed, even if they contain controls (LEDGER-417.2). */
function isSavedFilter(
  value: unknown,
  expenseList: boolean,
): value is SavedFilter {
  if (typeof value !== 'object' || value === null) return false;
  const { name, filter } = value as Record<string, unknown>;
  return (
    typeof name === 'string' &&
    name !== '' &&
    name === name.trim() &&
    isListFilter(filter, expenseList)
  );
}

/** Removes the filter of the list of `spaceId`, if it has one. */
export const clearListFilter = (tx: SqlExecutor, spaceId: string) =>
  tx.run(
    'UPDATE expense_list_orders SET currentFilter = NULL WHERE spaceId = ? AND currentFilter IS NOT NULL',
    [spaceId],
  );

/** Check all selected names against this list's categories, including archived ones (LEDGER-141.2). */
async function pruneCategories(
  tx: SqlExecutor,
  spaceId: string,
  filters: ListFilter[],
) {
  const selected = new Set(filters.flatMap((filter) => filter.categories));
  if (!selected.size) return filters;
  const names = await tx.all<{ name: string }>(
    `SELECT DISTINCT name FROM categories
     WHERE name IN (SELECT value FROM json_each(?))
       AND (spaceId = ? OR ? = (SELECT personalSpaceId FROM local_identity))`,
    [JSON.stringify([...selected]), spaceId, spaceId],
  );
  if (names.length === selected.size) return filters;
  const existing = new Set(names.map(({ name }) => name));
  return filters.map((filter) => ({
    ...filter,
    categories: filter.categories.filter((name) => existing.has(name)),
  }));
}

/**
 * Read in a transaction: a category name that no longer exists is forgotten for good, unless
 * `writeDrop` is false, which drops it only from what is returned (LEDGER-141.2). A stored
 * filter in a form the app does not write is no filter, and stays as it is stored
 * (LEDGER-416.3).
 */
export async function readListFilter(
  tx: SqlExecutor,
  spaceId: string,
  writeDrop = true,
): Promise<ListFilter> {
  const [row] = await tx.all<{
    currentFilter: string;
    personalSpaceId: string;
  }>(
    `SELECT currentFilter, personalSpaceId FROM expense_list_orders CROSS JOIN local_identity
     WHERE spaceId = ? AND currentFilter IS NOT NULL`,
    [spaceId],
  );
  if (!row) return NO_FILTER;
  const filter = storedJson(row.currentFilter);
  if (!isListFilter(filter, spaceId === row.personalSpaceId)) return NO_FILTER;
  const [pruned] = await pruneCategories(tx, spaceId, [filter]);
  if (writeDrop && pruned !== filter)
    await writeListFilter(tx, spaceId, pruned);
  return pruned;
}

/** The empty selection can be read, but is never written (LEDGER-444.1). */
function forStorage(filter: ListFilter) {
  return filter.stores?.length === 0
    ? { ...filter, stores: undefined }
    : filter;
}

export async function writeListFilter(
  tx: SqlExecutor,
  spaceId: string,
  filter: ListFilter,
) {
  if (!hasFilter(filter)) {
    await clearListFilter(tx, spaceId);
    return;
  }
  await tx.run(
    `INSERT INTO expense_list_orders (spaceId, sortOrder, currentFilter) VALUES (?, 'newest', ?)
     ON CONFLICT (spaceId) DO UPDATE SET currentFilter = excluded.currentFilter`,
    [spaceId, JSON.stringify(forStorage(filter))],
  );
}

/**
 * Like `readListFilter`, for the saved filters: one in a form the app does not write is left
 * out, and stays stored until the saved filters are next written (LEDGER-417.2).
 */
export async function readSavedFilters(
  tx: SqlExecutor,
  spaceId: string,
  writeDrop = true,
) {
  const [row] = await tx.all<{ savedFilters: string; personalSpaceId: string }>(
    `SELECT savedFilters, personalSpaceId FROM expense_list_orders CROSS JOIN local_identity
     WHERE spaceId = ?`,
    [spaceId],
  );
  if (!row) return [];
  const stored = storedJson(row.savedFilters);
  if (!Array.isArray(stored)) return [];
  const byName = new Map<string, SavedFilter>();
  for (const item of stored) {
    if (!isSavedFilter(item, spaceId === row.personalSpaceId)) continue;
    // Reinsert so the last valid entry keeps its own place, before pruning (LEDGER-425.1).
    byName.delete(item.name);
    byName.set(item.name, item);
  }
  const saved = [...byName.values()];
  const conditions = saved.map((item) => item.filter);
  const pruned = await pruneCategories(tx, spaceId, conditions);
  if (pruned === conditions) return saved;
  const next = saved.map(({ name }, i) => ({ name, filter: pruned[i] }));
  if (writeDrop) await writeSavedFilters(tx, spaceId, next);
  return next;
}

/** Saving requires a current filter, so the list already has a row (LEDGER-143.6). */
export function writeSavedFilters(
  tx: SqlExecutor,
  spaceId: string,
  saved: SavedFilter[],
) {
  return tx.run(
    'UPDATE expense_list_orders SET savedFilters = ? WHERE spaceId = ?',
    [
      JSON.stringify(
        saved.map((item) => ({ ...item, filter: forStorage(item.filter) })),
      ),
      spaceId,
    ],
  );
}

/** Called inside a local add or restore transaction, including for lists that are closed (LEDGER-142.1). */
export async function revealPlacedExpense(tx: SqlExecutor, expense: Expense) {
  const lists = await tx.all<{
    spaceId: string;
    personalSpaceId: string;
    personalParticipantId: string;
    userId: string;
  }>(
    `SELECT f.spaceId, i.personalSpaceId, i.personalParticipantId, i.userId
     FROM expense_list_orders f CROSS JOIN local_identity i
     WHERE f.currentFilter IS NOT NULL AND f.spaceId IN (i.personalSpaceId, ?)`,
    [expense.spaceId],
  );
  for (const { spaceId, ...identity } of lists) {
    const groupId = spaceId === identity.personalSpaceId ? undefined : spaceId;
    const filter = await readListFilter(tx, spaceId);
    if (await filterHides(tx, identity, { groupId, filter }, expense.id))
      await clearListFilter(tx, spaceId);
  }
}

/** Called inside the transaction that records or restores a repayment (LEDGER-352.1, LEDGER-381.1). */
export async function revealPlacedRepayment(tx: SqlExecutor, spaceId: string) {
  if (hasFilter(await readListFilter(tx, spaceId)))
    await clearListFilter(tx, spaceId);
}
