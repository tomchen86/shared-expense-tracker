import { useState } from 'react';
import { formatCurrency } from '../ui/i18n/formats';
import { StyleSheet, Text } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { isReadOnlyGroup } from '../groups';
import { useHintsShown } from '../shell';
import { AddButton } from '../ui/add-button';
import { HeaderActions } from '../ui/header-actions';
import { useThemeColors } from '../ui/theme';
import { useLocale, useMessages } from '../ui/i18n/provider';
import { ExpenseCard } from './expense-card';
import { hasFiveExpenses } from './expense-list';
import { hasExpenses } from './expenses';
import { PeriodList, useListPeriod } from './list-period-ui';
import { formatItemCount } from './list-search';
import { useTrashActions } from './trash-provider';
import { useAddExpense } from './use-add-expense';
import { useExpenseRead } from './use-expenses';
import { useOneForm } from './use-one-form';
import { fontSizes } from '../ui/sizes';

export function ExpensesScreen() {
  const t = useMessages();

  const colors = useThemeColors();
  const locale = useLocale();
  const { move, dismissPayment } = useTrashActions();
  // The expenses you are involved in (LEDGER-28.1).
  const periods = useListPeriod(undefined);
  const { summary } = periods;
  const openOne = useOneForm();
  const { shown } = useHintsShown();
  // Only a hint waits for each of the two, so a failure says nothing, and where the hint had shown
  // before the screen opened nothing is read. While it shows, what ends it is.
  const [past] = useState(shown);
  const { data: hasAny } = useExpenseRead('any', hasExpenses, {
    throwOnError: false,
    enabled: !past.firstExpense,
  });
  const { data: hasFive } = useExpenseRead('five', hasFiveExpenses, {
    throwOnError: false,
    enabled: !past.insights,
  });
  const [isTotalInView, setTotalInView] = useState(true);
  // The total includes every matching card in the period, including those outside the viewport
  // (LEDGER-35.7, LEDGER-118.2).
  const amounts = (summary?.totals ?? [])
    .map(({ currency, total }) => formatCurrency(total, currency, locale))
    .join(t('common.listSeparator'));
  // All Time shows a count until a filter narrows it to a set of amounts.
  const count = formatItemCount(summary?.count ?? 0, locale);
  const allTime = periods.option === 'all' && !periods.filter.active;
  // A count and a dash open nothing (LEDGER-35.7).
  const opensInsights = !allTime && amounts !== '';
  const spent = amounts
    ? t('ledger.spent', { period: periods.name, amounts })
    : t('ledger.nothing', { period: periods.name });
  const { next, ...add } = useAddExpense(undefined, openOne, [
    {
      name: 'firstExpense',
      isDue: hasAny === undefined ? undefined : !hasAny,
    },
    {
      name: 'insights',
      // Undefined while the count or the total is read, unless something else keeps it back anyway.
      isDue:
        isTotalInView &&
        // With one, Insights may have no breakdown by category (INSIGHTS-62.1).
        !periods.filter.active &&
        !periods.amountPopoverOpen &&
        // Also before the matches of what is typed are read, and until the period's cards are back.
        !periods.searchText.trim() &&
        !periods.searching &&
        hasFive &&
        summary &&
        opensInsights,
    },
  ]);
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
            accessibilityLabel: !summary
              ? periods.name
              : allTime
                ? count
                : amounts
                  ? t('ledger.viewSummary', { summary: spent })
                  : spent,
            onPress: opensInsights
              ? () =>
                  router.navigate({
                    pathname: '/insights',
                    params: periods.insights(),
                  })
              : undefined,
            hint: next?.name === 'insights' ? next.hint : undefined,
            onInView: shown.insights ? undefined : setTotalInView,
          }
        }
        message={
          summary?.any === false &&
          !periods.hasPayments &&
          periods.groupMatches.length === 0 && (
            <Text style={[styles.empty, { color: colors.textMuted }]}>
              {t('ledger.empty')}
            </Text>
          )
        }
        card={(expense) => (
          <ExpenseCard
            expense={expense}
            search={periods.searched}
            amountMinor={expense.yourShare}
            onPress={() => router.navigate(`/expenses/${expense.id}`)}
            onDelete={
              expense.group && isReadOnlyGroup(expense.group)
                ? undefined
                : () => void move(expense)
            }
          />
        )}
        onPaymentPress={(payment) =>
          openOne(
            () =>
              router.navigate({
                pathname: '/expenses/new',
                params: { payment: payment.id },
              }),
            () => periods.isPending(payment),
          )
        }
        onPaymentDismiss={(payment) => void dismissPayment(payment)}
      />
      <AddButton
        {...add}
        hint={next?.name === 'insights' ? undefined : next?.hint}
      />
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
