import { translate } from '../ui/i18n';
import { displayName } from '../categories/display';
import type { ExpenseTexts } from './expense-list';

/** Across every date, in the order the expenses came (LEDGER-125.2). */
export function matchingExpenses(
  expenses: ExpenseTexts[],
  query: string,
  locale = 'en',
) {
  const text = query.toLowerCase();
  const t = translate(locale);
  return expenses.filter(
    ({ title, note, categoryName, nameTemplate, isUncategorized, groupName }) =>
      [
        title,
        note,
        displayName(
          {
            name: categoryName,
            nameTemplate: nameTemplate ?? undefined,
            isUncategorized: !!isUncategorized,
          },
          t,
        ),
        groupName,
      ].some((field) => field?.toLowerCase().includes(text)),
  );
}

/** All Time and search both count every listed card in the phone's number format. */
export function formatItemCount(count: number, locale: string) {
  return translate(locale)('ledger.items', { count });
}
