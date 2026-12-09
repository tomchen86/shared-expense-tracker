import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useLocalDatabase, useLocalIdentity } from '../shell';
import { useThemeColors } from '../ui/theme';
import { DatedCards } from './dated-cards';
import { markDeletionsSeen } from './deleted';
import { ExpenseCard, paidBy } from './expense-card';
import { isOlder, useDeletedExpenses } from './use-deleted-expenses';
import type { ExpenseView } from './use-expenses';
import { fontSizes } from '../ui/sizes';

/**
 * A group's Deleted Expenses (LEDGER-241.1), pushed from its screen on the tab that shows it:
 * the group's expenses in the trash, the last one moved there first, and those not written
 * for 30 days in an Older section, folded each time the screen opens (LEDGER-244.2).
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
  // Not remembered: a new screen starts folded, and new data keeps the state (LEDGER-244.2).
  const [olderOpen, setOlderOpen] = useState(false);

  // What the list shows, each time it shows it, this phone has seen, also what is folded
  // under Older (GROUPS-175.2).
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
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Older"
              accessibilityState={{ expanded: olderOpen }}
              onPress={() => setOlderOpen((open) => !open)}
              style={[
                styles.older,
                recent!.length > 0 && styles.olderAfterCards,
              ]}
            >
              <Text style={[styles.olderTitle, { color: colors.text }]}>
                Older
              </Text>
              <SymbolView
                name={
                  olderOpen
                    ? { ios: 'chevron.down', android: 'expand_less' }
                    : { ios: 'chevron.right', android: 'expand_more' }
                }
                size={17}
                weight="semibold"
                tintColor={colors.accent}
              />
            </Pressable>
            {/* The cards under it start their own dates (LEDGER-244.2). */}
            {olderOpen && <DatedCards expenses={older} card={card} />}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 40 },
  empty: { textAlign: 'center', marginTop: 48, fontSize: fontSizes.callout },
  older: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
    marginBottom: 8,
  },
  olderTitle: { fontSize: fontSizes.title3, fontWeight: '600' },
  olderAfterCards: { marginTop: 24 },
});
