import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { SymbolView } from 'expo-symbols';
import { cleanSyncText, formatAmount } from '@shared-expense/domain';
import { MenuField, type MenuFieldOption } from '../ui/menu-field';
import { fontSizes } from '../ui/sizes';
import { useThemeColors } from '../ui/theme';
import type { ExpenseFormEditor } from './use-expense-form';

/**
 * The items of a split By item (LEDGER-300.1): for each, Remove item, its name and amount
 * fields and its For row with Who Shares It? (LEDGER-301.1); then Add Item, or the sentence
 * that the expense has the most items it can have (LEDGER-303.1), and the sentence for items
 * over the amount (LEDGER-302.1).
 */
export function ItemFields({
  editor: {
    items,
    itemsFull,
    itemsNotice,
    currency,
    addItem,
    removeItem,
    changeItem,
    toggleItemPerson,
  },
  sharers,
  disabled,
}: {
  editor: ExpenseFormEditor;
  /** The people in the split, in its order, as Who Shares It? lists them. */
  sharers: MenuFieldOption[];
  disabled: boolean;
}) {
  const colors = useThemeColors();
  const { fontScale } = useWindowDimensions();
  const textStyle = [styles.text, { color: colors.text }];
  return (
    <>
      {items.map((item) => (
        <View key={item.key}>
          <View style={[styles.row, fontScale > 1.3 && styles.stacked]}>
            <View style={styles.nameRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Remove item ${item.number}`}
                accessibilityState={{ disabled }}
                disabled={disabled}
                hitSlop={8}
                onPress={() => removeItem(item.key)}
              >
                <SymbolView
                  name={{ ios: 'minus.circle.fill', android: 'remove_circle' }}
                  size={22}
                  tintColor={disabled ? colors.textMuted : colors.error}
                />
              </Pressable>
              <TextInput
                accessibilityLabel={`Item ${item.number} name`}
                autoFocus={item.focused}
                editable={!disabled}
                placeholder={`Item ${item.number}`}
                placeholderTextColor={colors.placeholder}
                style={[...textStyle, styles.name]}
                value={item.name}
                // Without what no event's text may hold (SHELL-76.1).
                onChangeText={(text) =>
                  changeItem(item.key, 'name', cleanSyncText(text))
                }
              />
            </View>
            <TextInput
              accessibilityLabel={`Item ${item.number} amount`}
              keyboardType="decimal-pad"
              editable={!disabled}
              placeholder={formatAmount(0, currency)}
              placeholderTextColor={colors.placeholder}
              style={[...textStyle, styles.amount]}
              value={item.amount}
              onChangeText={(text) => changeItem(item.key, 'amount', text)}
            />
          </View>
          <MenuField
            multiple
            title="Who Shares It?"
            label="For"
            value={item.forValue}
            disabled={disabled}
            options={sharers}
            selected={item.people}
            onSelect={(id) => toggleItemPerson(item.key, id)}
          />
        </View>
      ))}
      {itemsFull ? (
        <Text style={[styles.note, { color: colors.textMuted }]}>
          An expense can have up to 100 items.
        </Text>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add Item"
          accessibilityState={{ disabled }}
          disabled={disabled}
          onPress={addItem}
          style={styles.add}
        >
          <Text
            style={[
              styles.text,
              { color: disabled ? colors.textMuted : colors.accent },
            ]}
          >
            Add Item
          </Text>
        </Pressable>
      )}
      {itemsNotice && (
        <Text style={[styles.note, { color: colors.error }]}>
          {itemsNotice}
        </Text>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 54,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  stacked: {
    flexDirection: 'column',
    alignItems: 'stretch',
    paddingVertical: 12,
    gap: 4,
  },
  nameRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  text: { fontSize: fontSizes.body },
  // Android pads a field's sides, which would set the text in from the row's edges.
  name: { flex: 1, minHeight: 44, padding: 0 },
  amount: { minWidth: 88, minHeight: 44, textAlign: 'right', padding: 0 },
  add: { minHeight: 54, paddingHorizontal: 16, justifyContent: 'center' },
  note: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: fontSizes.formNote,
  },
});
