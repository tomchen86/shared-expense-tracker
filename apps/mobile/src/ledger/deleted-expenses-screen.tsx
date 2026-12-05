import { useEffect } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useLocalDatabase, useLocalIdentity } from '../shell';
import { useThemeColors } from '../ui/theme';
import { DatedCards } from './dated-cards';
import { markDeletionsSeen } from './deleted';
import { ExpenseCard, paidBy } from './expense-card';
import { isOlder, useDeletedExpenses } from './use-deleted-expenses';
import type { ExpenseView } from './use-expenses';

/**
 * A group's Deleted Expenses (LEDGER-241.1), pushed from its screen on the tab that shows it:
 * the group's expenses in the trash, the last one moved there first, and those not written
 * for 30 days under Older (LEDGER-244.1).
 */
export function DeletedExpensesScreen({
  inSettings = false,
}: {
  inSettings?: boolean;
}) {
  const { id } = useLocalSearchParams<{ id: string }>();
  const colors = useThemeColors();
  const database = useLocalDatabase();
  const { userId } = useLocalIdentity();
  const read = useDeletedExpenses(id);
  const base = inSettings ? '/settings/archived-groups' : '/groups';

  // What the list shows, each time it shows it, this phone has seen (GROUPS-175.1).
  useEffect(() => {
    if (read)
      void markDeletionsSeen(
        database,
        read.expenses.map((expense) => expense.id),
      ).catch(() => undefined);
  }, [database, read]);

  const card = (expense: ExpenseView) => (
    <ExpenseCard
      expense={expense}
      trailing={paidBy(expense, userId)}
      onPress={() => router.navigate(`${base}/deleted/${expense.id}`)}
    />
  );
  const older = read?.expenses.filter((expense) => isOlder(expense, read.now));
  const recent = read?.expenses.filter(
    (expense) => !isOlder(expense, read.now),
  );
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
      >
        {read?.expenses.length === 0 && (
          <Text style={[styles.empty, { color: colors.textMuted }]}>
            No deleted expenses.
          </Text>
        )}
        {recent && <DatedCards expenses={recent} card={card} />}
        {older && older.length > 0 && (
          <>
            <Text
              accessibilityRole="header"
              style={[
                styles.older,
                recent!.length > 0 && styles.olderAfterCards,
                { color: colors.text },
              ]}
            >
              Older
            </Text>
            <DatedCards expenses={older} card={card} />
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 40 },
  empty: { textAlign: 'center', marginTop: 48, fontSize: 16 },
  older: { fontSize: 20, fontWeight: '600', marginBottom: 12 },
  olderAfterCards: { marginTop: 24 },
});
