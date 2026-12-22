import { CATEGORY_COLORS } from '@shared-expense/domain';
import type { ExpenseView } from '../ledger/use-expenses';
import type { Translate } from '../ui/i18n';

/** What Insights breaks its total down by (INSIGHTS-62.1). */
export type Breakdown = 'categories' | 'stores' | 'ledgers' | 'payers';

/** The ID of the row without a store: as JSON, no store's name is this. */
const NO_STORE = 'null';

/** The row an expense is in, by an ID that no other row has even with the same name. */
export function rowOf(
  expense: ExpenseView,
  breakdown: Exclude<Breakdown, 'categories'>,
  userId: string,
  compare: (a: string, b: string) => number,
  t: Translate,
): { id: string; name: string } {
  switch (breakdown) {
    case 'stores': {
      const name = expense.store?.name;
      return {
        id: name === undefined ? NO_STORE : JSON.stringify(name),
        name: name ?? t('filters.noStore'),
      };
    }
    case 'ledgers':
      return {
        id: expense.spaceId,
        name: expense.group?.name ?? t('filters.personal'),
      };
    case 'payers': {
      const payers = [
        ...new Set(expense.payments.map(({ participant }) => participant)),
      ].sort();
      const own = (id: string) =>
        expense.members.find((member) => member.id === id)?.userId === userId;
      const nameOf = (id: string) =>
        expense.members.find((member) => member.id === id)?.name ?? id;
      return {
        id: JSON.stringify(payers),
        // As the payer options are: you first, then by name (LEDGER-130.2).
        name: [
          ...payers.filter(own).map(() => t('groups.you')),
          ...payers
            .filter((id) => !own(id))
            .map(nameOf)
            .sort(compare),
        ].join(' + '),
      };
    }
  }
}

/**
 * The colors of the rows that have none of their own, in the order the rows first appear. No Store
 * has a color to itself, the first in order: of two rows with the same total and name the domain
 * puts that one first (INSIGHTS-64.1).
 */
const NO_STORE_COLOR = [...CATEGORY_COLORS].sort()[0];
const ROW_COLORS = CATEGORY_COLORS.filter((color) => color !== NO_STORE_COLOR);

/** Each expense with the row it is in as its category, which the domain groups by (INSIGHTS-64.1). */
export function inRows(
  expenses: ExpenseView[],
  row: (expense: ExpenseView) => { id: string; name: string },
) {
  const colors = new Map([[NO_STORE, NO_STORE_COLOR]]);
  return expenses.map((expense) => {
    const { id, name } = row(expense);
    const color =
      colors.get(id) ?? ROW_COLORS[(colors.size - 1) % ROW_COLORS.length];
    colors.set(id, color);
    return {
      ...expense,
      categoryId: id,
      categoryName: name,
      categorySnapshot: { ...expense.categorySnapshot, id, name, color },
    };
  });
}
