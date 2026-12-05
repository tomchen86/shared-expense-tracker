import type { ExpenseTexts } from './expense-list';

/** Across every date, in the order the expenses came (LEDGER-125.2). */
export function matchingExpenses(expenses: ExpenseTexts[], query: string) {
  const text = query.toLowerCase();
  return expenses.filter(({ title, note, categoryName, groupName }) =>
    [title, note, categoryName, groupName].some((field) =>
      field?.toLowerCase().includes(text),
    ),
  );
}

/** All Time and search both count every listed card in the phone's number format. */
export function formatItemCount(count: number, locale: string) {
  return `${new Intl.NumberFormat(locale).format(count)} ${count === 1 ? 'item' : 'items'}`;
}
