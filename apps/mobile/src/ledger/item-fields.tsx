import { useMessages } from '../ui/i18n/provider';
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
import { materialSymbolFrame } from '../ui/material-symbol-frame';
import { MenuField, type MenuFieldOption } from '../ui/menu-field';
import { fontSizes } from '../ui/sizes';
import { useThemeColors } from '../ui/theme';
import { AmountRow, Notice } from './payer-fields';
import type { ExpenseFormEditor } from './use-expense-form';

/**
 * The items of a split By item (LEDGER-300.3) or of a personal expense (LEDGER-630.2): for each,
 * Remove item, its name and amount fields and, in a split, its For row with Who Shares It?
 * (LEDGER-301.1); then Add Item, or the sentence that the expense has the most items it can have
 * (LEDGER-303.1), the discount on all of them (LEDGER-612.2), the sentence for items over the
 * amount or a discount over the items, in a split (LEDGER-302.3, LEDGER-614.1), and what a scan
 * left in doubt (LEDGER-617.1, LEDGER-618.1).
 */
export function ItemFields({
  editor: {
    form: { discount },
    items,
    itemsFull,
    itemsNotice,
    scanNotice,
    currency,
    addItem,
    removeItem,
    changeItem,
    changeDiscount,
    toggleItemPerson,
  },
  sharers,
  disabled,
}: {
  editor: ExpenseFormEditor;
  /** The people in the split, in its order, as Who Shares It? lists them: left out when nobody shares. */
  sharers?: MenuFieldOption[];
  disabled: boolean;
}) {
  const t = useMessages();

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
                accessibilityLabel={t('ledger.removeItem', {
                  number: item.number,
                })}
                accessibilityState={{ disabled }}
                disabled={disabled}
                hitSlop={8}
                onPress={() => removeItem(item.key)}
              >
                <SymbolView
                  name={{ ios: 'minus.circle.fill', android: 'remove_circle' }}
                  size={22}
                  style={materialSymbolFrame}
                  tintColor={disabled ? colors.textMuted : colors.error}
                />
              </Pressable>
              <TextInput
                accessibilityLabel={t('ledger.itemName', {
                  number: item.number,
                })}
                autoFocus={item.focused}
                editable={!disabled}
                placeholder={t('ledger.item', { number: item.number })}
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
              accessibilityLabel={t('ledger.itemAmount', {
                number: item.number,
              })}
              keyboardType="decimal-pad"
              editable={!disabled}
              placeholder={formatAmount(0, currency)}
              placeholderTextColor={colors.placeholder}
              style={[...textStyle, styles.amount]}
              value={item.amount}
              onChangeText={(text) => changeItem(item.key, 'amount', text)}
            />
          </View>
          {sharers && (
            <MenuField
              multiple
              title={t('ledger.whoShares')}
              label={t('ledger.for')}
              value={item.forValue}
              disabled={disabled}
              options={sharers}
              selected={item.people}
              onSelect={(id) => toggleItemPerson(item.key, id)}
            />
          )}
        </View>
      ))}
      {itemsFull ? (
        <Text style={[styles.note, { color: colors.textMuted }]}>
          {t('ledger.maxItems')}
        </Text>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('ledger.addItem')}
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
            {t('ledger.addItem')}
          </Text>
        </Pressable>
      )}
      {(items.length > 0 || discount !== '') && (
        <AmountRow
          label={t('ledger.discount')}
          amount={discount}
          hint={formatAmount(0, currency)}
          disabled={disabled}
          onChange={changeDiscount}
        >
          <Text style={textStyle}>{t('ledger.discount')}</Text>
        </AmountRow>
      )}
      {itemsNotice && <Notice {...itemsNotice} />}
      {scanNotice && <Notice {...scanNotice} />}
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
