import { StyleSheet, Text } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { formatCurrency } from '@shared-expense/domain';
import { isReadOnlyGroup } from '../groups';
import { AddButton } from '../ui/add-button';
import { HeaderActions } from '../ui/header-actions';
import { useThemeColors } from '../ui/theme';
import { useDisplayLocale } from '../ui/use-display-locale';
import { ExpenseCard } from './expense-card';
import { PeriodList, useListPeriod } from './list-period-ui';
import { formatItemCount } from './list-search';
import { useTrashActions } from './trash-provider';
import { fontSizes } from '../ui/sizes';

export function ExpensesScreen() {
  const colors = useThemeColors();
  const locale = useDisplayLocale();
  const { move } = useTrashActions();
  // The expenses you are involved in (LEDGER-28.1).
  const periods = useListPeriod(undefined);
  const { summary } = periods;
  // The total includes every matching card in the period, including those outside the viewport
  // (LEDGER-35.6, LEDGER-118.2).
  const amounts = (summary?.totals ?? [])
    .map(({ currency, total }) => formatCurrency(total, currency, locale))
    .join(', ');
  // All Time shows a count until a filter narrows it to a set of amounts.
  const count = formatItemCount(summary?.count ?? 0, locale);
  const allTime = periods.option === 'all' && !periods.filter.active;
  const spent = amounts
    ? `Spent in ${periods.name} ${amounts}`
    : `Nothing spent in ${periods.name}`;
  return (
    <SafeAreaView
      edges={['left', 'right']}
      style={{ flex: 1, backgroundColor: colors.background }}
    >
      <HeaderActions filter={periods.filterAction} />
      <PeriodList
        periods={periods}
        search={periods.cards !== undefined}
        total={
          // While the period's total is read, the line stays and shows none (LEDGER-43.3).
          periods.cards && {
            value: summary ? (allTime ? count : amounts || '—') : '',
            plain: allTime,
            accessibilityLabel: summary
              ? `View expense insights. ${allTime ? count : spent}.`
              : 'View expense insights.',
            onPress: () =>
              router.navigate({
                pathname: '/insights',
                params: periods.insights,
              }),
          }
        }
        message={
          summary?.any === false && (
            <Text style={[styles.empty, { color: colors.textMuted }]}>
              No expenses to display. Add a personal expense or get involved in
              a group expense.
            </Text>
          )
        }
        card={(expense) => (
          <ExpenseCard
            expense={expense}
            amountMinor={expense.yourShare}
            onPress={() => router.navigate(`/expenses/${expense.id}`)}
            onDelete={
              expense.group && isReadOnlyGroup(expense.group)
                ? undefined
                : () => void move(expense)
            }
          />
        )}
      />
      <AddButton onPress={() => router.navigate('/expenses/new')} />
      {periods.filters}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  empty: {
    textAlign: 'center',
    marginTop: 48,
    fontSize: fontSizes.callout,
    lineHeight: 24,
  },
});
