import { Fragment, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useThemeColors } from '../ui/theme';
import { useDisplayLocale } from '../ui/use-display-locale';
import { formatExpenseDate } from './format-date';
import type { ExpenseView } from './use-expenses';
import { fontSizes } from '../ui/sizes';

/** The cards of `expenses` in their order, with the date as a heading above each run of cards of that day. */
export function DatedCards({
  expenses,
  card,
}: {
  expenses: ExpenseView[];
  card: (expense: ExpenseView) => ReactNode;
}) {
  return expenses.map((expense, index) => (
    <Fragment key={expense.id}>
      <DateHeading expense={expense} previous={expenses[index - 1]} />
      {card(expense)}
    </Fragment>
  ));
}

/**
 * The date above a card or a repayment row, when the one before it, `previous`, is of another day
 * or there is none, with `trailing` at the right of its line.
 */
export function DateHeading({
  expense,
  previous,
  trailing,
}: {
  expense: { date: string };
  previous: { date: string } | undefined;
  trailing?: ReactNode;
}) {
  const colors = useThemeColors();
  const locale = useDisplayLocale();
  if (expense.date === previous?.date) return null;
  return (
    <View style={[styles.line, previous !== undefined && styles.notFirst]}>
      <Text
        accessibilityRole="header"
        style={[styles.date, { color: colors.textMuted }]}
      >
        {formatExpenseDate(expense.date, locale)}
      </Text>
      {trailing}
    </View>
  );
}

const styles = StyleSheet.create({
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 16,
    marginBottom: 8,
  },
  date: { flex: 1, fontSize: fontSizes.footnote },
  notFirst: { marginTop: 12 },
});
