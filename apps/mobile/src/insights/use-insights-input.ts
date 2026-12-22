import { useMemo } from 'react';
import type { InsightContext } from '@shared-expense/domain';
import { insightsSelection } from '../ledger/expense-list';
import { NO_FILTER, type ListFilter } from '../ledger/list-filter';
import { readExpenseViews, useExpenseRead } from '../ledger/use-expenses';
import { useLocalIdentity } from '../shell';
import { compareLabels } from '../ui/i18n/formats';
import { useLocale, useMessages } from '../ui/i18n/provider';
import { inRows, rowOf, type Breakdown } from './breakdown';

/**
 * What the domain works Insights out from, on both Insights screens: the expenses that `filter`
 * passes, by the rows of `breakdown`. Undefined until they are read, and null when the group is
 * gone.
 */
export function useInsightsInput(
  group: boolean,
  groupId?: string,
  filter: ListFilter = NO_FILTER,
  breakdown: Breakdown = 'categories',
) {
  const t = useMessages();
  const locale = useLocale();
  const key = JSON.stringify(['insights', group, groupId, filter]);
  const read = useExpenseRead(key, (database, identity) =>
    readExpenseViews(
      database,
      identity,
      insightsSelection(identity, {
        groupId: group ? groupId : undefined,
        filter,
      }),
    ),
  );
  const { data } = read;
  const { userId, personalSpaceId, personalParticipantId } = useLocalIdentity();
  return useMemo(() => {
    if (!data) return undefined;
    const {
      expenses,
      context: { groups, categories },
    } = data;
    const ledger = group ? groups.find(({ id }) => id === groupId) : undefined;
    if (group && !ledger) return null;
    // Your space first, then the groups in creation order, including archived groups.
    const spaces = ledger
      ? [ledger.id]
      : [personalSpaceId, ...groups.map(({ id }) => id)];
    const context: InsightContext = ledger
      ? {
          kind: 'group',
          groupId: ledger.id,
          ownMemberId: ledger.members.find((member) => member.userId === userId)
            ?.id,
        }
      : {
          kind: 'personal',
          userId,
          personalSpaceId,
          personalParticipantId,
          participants: groups.flatMap(({ members }) =>
            members.map(({ id, userId }) => ({
              id,
              userId: userId ?? undefined,
            })),
          ),
        };
    const compare = compareLabels(locale);
    return {
      /** Whether these are the expenses of this filter, and not still those of the one before. */
      ready: read.key === key,
      groups,
      allCategories: categories,
      expenses:
        breakdown === 'categories'
          ? expenses.map((expense) => ({
              ...expense,
              categoryId: expense.categorySnapshot.id,
              categoryName: expense.categorySnapshot.name,
            }))
          : inRows(expenses, (expense) =>
              rowOf(expense, breakdown, userId, compare, t),
            ),
      categories:
        breakdown === 'categories'
          ? spaces.flatMap((space) =>
              categories.filter(({ spaceId }) => spaceId === space),
            )
          : [],
      context,
    };
  }, [
    data,
    read.key,
    key,
    breakdown,
    t,
    locale,
    group,
    groupId,
    userId,
    personalSpaceId,
    personalParticipantId,
  ]);
}
