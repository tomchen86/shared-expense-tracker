import { useMessages } from '../ui/i18n/provider';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import type { GroupBase } from '../groups/group-base';
import { useLocalDatabase, useLocalIdentity } from '../shell';
import { materialSymbolFrame } from '../ui/material-symbol-frame';
import { useThemeColors } from '../ui/theme';
import { DatedCards } from './dated-cards';
import { markDeletionsSeen } from './deleted';
import { ExpenseCard, RepaymentCard, paidBy } from './expense-card';
import { isRepayment, type RepaymentRow } from './repayments';
import { isOlder, useDeletedExpenses } from './use-deleted-expenses';
import type { ExpenseView } from './use-expenses';
import { fontSizes } from '../ui/sizes';

/**
 * A group's Deleted Expenses (LEDGER-241.2), pushed from its screen on the tab that shows it:
 * the group's expenses and repayments in the trash (LEDGER-379.1), the last one moved there
 * first, and those not written for 30 days in an Older section, folded each time the screen
 * opens (LEDGER-244.4).
 */
export function DeletedExpensesScreen({
  base = '/groups',
}: {
  base?: GroupBase;
}) {
  const t = useMessages();

  const { id } = useLocalSearchParams<{ id: string }>();
  const colors = useThemeColors();
  const database = useLocalDatabase();
  const { userId } = useLocalIdentity();
  const read = useDeletedExpenses(id);
  // Not remembered: a new screen starts folded, and new data keeps the state (LEDGER-244.4).
  const [olderOpen, setOlderOpen] = useState(false);

  // What the list shows, each time it shows it, this phone has seen, also what is folded
  // under Older (GROUPS-175.3).
  useEffect(() => {
    if (read)
      void markDeletionsSeen(
        database,
        read.expenses.map((expense) => expense.id),
        read.items.filter(isRepayment).map((repayment) => repayment.id),
      ).catch(() => undefined);
  }, [database, read]);

  const card = (item: ExpenseView | RepaymentRow) =>
    isRepayment(item) ? (
      <RepaymentCard
        repayment={item}
        onPress={() => router.navigate(`${base}/deleted/repayments/${item.id}`)}
      />
    ) : (
      <ExpenseCard
        expense={item}
        trailing={paidBy(item, userId, t)}
        onPress={() => router.navigate(`${base}/deleted/${item.id}`)}
      />
    );
  const older = read?.items.filter((item) => isOlder(item, read.now));
  const recent = read?.items.filter((item) => !isOlder(item, read.now));
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
      >
        {read?.items.length === 0 && (
          <Text style={[styles.empty, { color: colors.textMuted }]}>
            {t('trash.empty')}
          </Text>
        )}
        {recent && <DatedCards items={recent} card={card} />}
        {older && older.length > 0 && (
          <>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('trash.older')}
              accessibilityState={{ expanded: olderOpen }}
              onPress={() => setOlderOpen((open) => !open)}
              style={[
                styles.older,
                recent!.length > 0 && styles.olderAfterCards,
              ]}
            >
              <Text style={[styles.olderTitle, { color: colors.text }]}>
                {t('trash.older')}
              </Text>
              <SymbolView
                name={
                  olderOpen
                    ? { ios: 'chevron.down', android: 'expand_less' }
                    : { ios: 'chevron.right', android: 'expand_more' }
                }
                size={17}
                style={materialSymbolFrame}
                weight="semibold"
                tintColor={colors.accent}
              />
            </Pressable>
            {/* The cards under it start their own dates (LEDGER-244.4). */}
            {olderOpen && <DatedCards items={older} card={card} />}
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
