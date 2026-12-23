import { formatCurrency } from '../ui/i18n/formats';
import { useMemo } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { router, Stack, useSegments } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { buildCategoryExpenses } from '@shared-expense/domain';
import { DateHeading } from '../ledger/dated-cards';
import { ExpenseCard, paidBy } from '../ledger/expense-card';
import { formatExpenseDate } from '../ledger/format-date';
import type { ListFilter } from '../ledger/list-filter';
import {
  calendarLabel,
  periodName,
  type Dates,
  type Period,
} from '../ledger/list-period';
import type { ExpenseView } from '../ledger/use-expenses';
import { useLocalIdentity } from '../shell';
import { GroupedSection } from '../ui/grouped-section';
import { useThemeColors } from '../ui/theme';
import { useLocale, useMessages } from '../ui/i18n/provider';
import type { Breakdown } from './breakdown';
import { useInsightsInput } from './use-insights-input';
import { fontSizes } from '../ui/sizes';

export type CategoryPeriod = { period: string } | Dates;

export function CategoryExpensesScreen({
  group,
  groupId,
  categoryKey,
  title,
  currency,
  period,
  shownPeriod,
  filter,
  breakdown,
}: {
  group: boolean;
  groupId?: string;
  categoryKey: string;
  title: string;
  currency: string;
  period: CategoryPeriod;
  /** What Insights showed when the row was pressed; none for a URL of its own. */
  shownPeriod?: Period;
  filter?: ListFilter;
  breakdown?: Breakdown;
}) {
  const t = useMessages();

  const input = useInsightsInput(group, groupId, filter, breakdown);
  const currencies = useMemo(
    () => input && buildCategoryExpenses({ ...input, ...period }),
    [input, period],
  );
  const colors = useThemeColors();
  const locale = useLocale();
  const { personalSpaceId } = useLocalIdentity();
  const label =
    shownPeriod && shownPeriod.kind !== 'custom'
      ? periodName(shownPeriod, t('period.all'), locale)
      : 'from' in period
        ? t('period.range', {
            from: formatExpenseDate(period.from, locale),
            to: formatExpenseDate(period.to, locale),
          })
        : calendarLabel(period.period, locale);
  const cards =
    currencies
      ?.find((item) => item.currency === currency)
      ?.categories.find((category) => category.key === categoryKey)?.expenses ??
    [];
  const amountOf = (expense: ExpenseView) =>
    group || expense.spaceId === personalSpaceId
      ? expense.amountMinor
      : expense.yourShare;
  const amount =
    currencies &&
    formatCurrency(
      cards.reduce((sum, expense) => sum + amountOf(expense), 0),
      currency,
      locale,
    );
  const count = t('insights.expenses', { count: cards.length });

  return (
    <SafeAreaView
      edges={['left', 'right']}
      style={{ flex: 1, backgroundColor: colors.background }}
    >
      {/* Clear the Insights route's gesture override to use the iOS default. */}
      <Stack.Screen options={{ title, fullScreenGestureEnabled: undefined }} />
      {input === null ? (
        <Text style={[styles.message, { color: colors.textMuted }]}>
          {t('groups.missing')}
        </Text>
      ) : input && !currencies ? (
        <View style={styles.message}>
          <Text
            accessibilityRole="header"
            style={[styles.period, { color: colors.text }]}
          >
            {t('insights.overflowTitle')}
          </Text>
          <Text style={{ color: colors.textMuted }}>
            {t('insights.overflow')}
          </Text>
        </View>
      ) : (
        <FlatList
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={styles.content}
          data={cards}
          keyExtractor={(expense) => expense.id}
          ListHeaderComponent={
            <GroupedSection style={styles.summary}>
              <View
                accessible
                accessibilityLabel={
                  amount
                    ? t('insights.summary', {
                        period: label,
                        amount,
                        countText: count,
                      })
                    : label
                }
              >
                <Text style={[styles.period, { color: colors.text }]}>
                  {label}
                </Text>
                {amount && (
                  <>
                    <Text style={[styles.amount, { color: colors.text }]}>
                      {amount}
                    </Text>
                    <Text style={[styles.count, { color: colors.textMuted }]}>
                      {count}
                    </Text>
                  </>
                )}
              </View>
            </GroupedSection>
          }
          renderItem={({ item, index }) => (
            <ContributingExpense
              expense={item}
              previous={cards[index - 1]}
              group={group}
            />
          )}
        />
      )}
    </SafeAreaView>
  );
}

/** The card of an expense in the total, and before the first of a day its date (INSIGHTS-49.2). */
export function ContributingExpense({
  expense,
  previous,
  group,
}: {
  expense: ExpenseView;
  previous?: ExpenseView;
  group: boolean;
}) {
  const t = useMessages();

  const segments = useSegments();
  const { userId, personalSpaceId } = useLocalIdentity();
  // The details screen of the tab this one is on.
  const base = segments.includes('settings')
    ? '/settings/archived-groups'
    : segments.includes('groups')
      ? '/groups'
      : '';
  return (
    <>
      <DateHeading expense={expense} previous={previous} />
      <ExpenseCard
        expense={expense}
        amountMinor={
          group || expense.spaceId === personalSpaceId
            ? expense.amountMinor
            : expense.yourShare
        }
        trailing={group ? paidBy(expense, userId, t) : undefined}
        onPress={() => router.navigate(`${base}/expenses/${expense.id}`)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 40 },
  summary: { padding: 16, marginBottom: 20 },
  period: { fontSize: fontSizes.body, fontWeight: '600' },
  amount: { fontSize: fontSizes.title1, fontWeight: '700', marginTop: 4 },
  count: { fontSize: fontSizes.subheadline, marginTop: 4 },
  message: {
    margin: 20,
    marginTop: 48,
    alignItems: 'center',
    textAlign: 'center',
    gap: 8,
  },
});
