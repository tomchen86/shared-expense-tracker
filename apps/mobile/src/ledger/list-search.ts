import { translate } from '../ui/i18n';
import { compareLabels } from '../ui/i18n/formats';
import { displayName } from '../categories/display';
import type { ExpenseTexts } from './expense-list';

/** Across every date, in the order the expenses came (LEDGER-125.3). */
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

/** How many of `expenses` match in each of the groups they are in, by the groups' names (LEDGER-440.1). */
export function matchesByGroup(
  expenses: ExpenseTexts[],
  query: string,
  locale: string,
) {
  const groups = new Map<string, { id: string; name: string; count: number }>();
  for (const { spaceId: id, groupName: name } of matchingExpenses(
    expenses,
    query,
    locale,
  )) {
    if (name === null) continue;
    const group = groups.get(id) ?? { id, name, count: 0 };
    group.count += 1;
    groups.set(id, group);
  }
  const compare = compareLabels(locale);
  return [...groups.values()].sort((a, b) => compare(a.name, b.name));
}

/** How long the text before a match can be for an excerpt to start with it (LEDGER-442.1). */
const LONGEST_START = 16;

const onOneLine = (text: string) => text.replace(/[\r\n\u2028\u2029]/g, ' ');

/**
 * What a card shows of a note that matches `query`, in three parts: up to the first match, the
 * match, and the rest. Undefined when the note does not match, or when one of `shown`, the texts
 * a search looks in that the card shows anyway, does (LEDGER-442.1).
 */
export function noteExcerpt(
  note: string | null | undefined,
  query: string,
  shown: (string | undefined)[],
): { before: string; match: string; after: string } | undefined {
  const text = query.toLowerCase();
  const matches = (field?: string | null) =>
    field?.toLowerCase().includes(text);
  if (!note || !text || !matches(note) || shown.some(matches)) return undefined;
  const from = note.toLowerCase().indexOf(text);
  const to = from + text.length;
  // A letter can be longer in lowercase, such as İ, so the match is found again letter by letter.
  const before: string[] = [];
  const match: string[] = [];
  let end = 0;
  for (const letter of note) {
    if (end >= to) break;
    end += letter.toLowerCase().length;
    (end <= from ? before : match).push(letter);
  }
  const start = before.join('');
  const hit = match.join('');
  return {
    before: before.length > LONGEST_START ? '…' : onOneLine(start),
    match: onOneLine(hit),
    after: onOneLine(note.slice(start.length + hit.length)),
  };
}
