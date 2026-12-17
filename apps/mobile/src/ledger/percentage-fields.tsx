import { useMessages } from '../ui/i18n/provider';
import {
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { FadeText } from '../ui/fade-text';
import { fontSizes } from '../ui/sizes';
import { useThemeColors } from '../ui/theme';
import type { TotalNotice } from './payer-fields';
import type { PayerCursor } from './use-payer-cursor';

/**
 * The percentage field of each person in the split, in its order, while the way is By
 * percentage (LEDGER-283.2), and under the last one the sentence that says what they add up
 * to while that is not 100 (LEDGER-285.3). Each field is named "<name> percentage": the name
 * drawn beside it is not read a second time. With the suffix "percentage of left over", the
 * same for what a split By amount leaves over (LEDGER-295.1, LEDGER-296.2).
 */
export function PercentageFields({
  sharers,
  suffix,
  notice,
  disabled,
  cursor,
  onChange,
}: {
  sharers: { id: string; name: string; percentage: string }[];
  suffix: 'percentage' | 'percentage of left over';
  notice?: TotalNotice;
  disabled: boolean;
  /** Gives the cursor back to a field that left the form and returned while Split Between was open. */
  cursor: PayerCursor;
  onChange: (id: string, text: string) => void;
}) {
  const t = useMessages();
  const colors = useThemeColors();
  const { fontScale } = useWindowDimensions();
  return (
    <>
      {sharers.map((sharer) => (
        <View
          key={sharer.id}
          style={[styles.row, fontScale > 1.3 && styles.stacked]}
        >
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={styles.name}
          >
            <FadeText style={[styles.text, { color: colors.text }]}>
              {sharer.name}
            </FadeText>
          </View>
          <View style={styles.field}>
            <TextInput
              ref={cursor.field(sharer.id)}
              accessibilityLabel={t(
                suffix === 'percentage'
                  ? 'ledger.percentageField'
                  : 'ledger.leftField',
                { name: sharer.name },
              )}
              keyboardType="number-pad"
              editable={!disabled}
              placeholder="0"
              placeholderTextColor={colors.placeholder}
              style={[styles.text, styles.percentage, { color: colors.text }]}
              value={sharer.percentage}
              onChangeText={(text) => onChange(sharer.id, text)}
            />
            <Text
              accessibilityElementsHidden
              importantForAccessibility="no"
              style={[styles.text, { color: colors.textMuted }]}
            >
              %
            </Text>
          </View>
        </View>
      ))}
      {notice && (
        <Text
          style={[
            styles.notice,
            { color: notice.over ? colors.error : colors.textMuted },
          ]}
        >
          {notice.text}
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
  name: { flex: 1 },
  field: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4 },
  text: { fontSize: fontSizes.body },
  // Android pads a field's sides, which would set the number in from the row's values.
  percentage: { flex: 1, minHeight: 44, textAlign: 'right', padding: 0 },
  notice: {
    paddingHorizontal: 16,
    paddingBottom: 14,
    fontSize: fontSizes.formNote,
  },
});
