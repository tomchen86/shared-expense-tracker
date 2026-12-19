import { useMessages, message as currentMessage } from '../ui/i18n/provider';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { useThemeColors } from '../ui/theme';
import { DatedCards } from './dated-cards';
import { ExpenseCard } from './expense-card';
import { usePersonalTrash } from './use-deleted-expenses';
import { useTrashActions } from './trash-provider';
import { fontSizes } from '../ui/sizes';

export function TrashScreen() {
  const t = useMessages();

  const colors = useThemeColors();
  // Group expenses are on their group's Deleted Expenses (LEDGER-77.4).
  const expenses = usePersonalTrash();
  const { remove } = useTrashActions();
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
      >
        {expenses &&
          (expenses.length === 0 ? (
            <Text style={[styles.empty, { color: colors.textMuted }]}>
              {t('trash.empty')}
            </Text>
          ) : (
            <>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('trash.emptyAction')}
                style={styles.emptyButton}
                onPress={() =>
                  Alert.alert(
                    currentMessage('trash.emptyTitle'),
                    currentMessage('trash.emptyWarning'),
                    [
                      {
                        text: currentMessage('common.cancel'),
                        style: 'cancel',
                      },
                      {
                        text: currentMessage('trash.emptyAction'),
                        style: 'destructive',
                        onPress: () => void remove(),
                      },
                    ],
                  )
                }
              >
                <Text style={{ color: colors.error, fontSize: fontSizes.body }}>
                  {t('trash.emptyAction')}
                </Text>
              </Pressable>
              <DatedCards
                expenses={expenses}
                card={(expense) => (
                  <ExpenseCard
                    expense={expense}
                    onPress={() =>
                      router.navigate(`/settings/trash/${expense.id}`)
                    }
                  />
                )}
              />
            </>
          ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 40 },
  empty: { textAlign: 'center', marginTop: 48, fontSize: fontSizes.callout },
  emptyButton: {
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
});
