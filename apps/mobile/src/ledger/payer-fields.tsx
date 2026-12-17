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
import type { PayerCursor } from './use-payer-cursor';

/**
 * A sentence under fields that says how their total misses what it must reach: in the
 * secondary text colour while it falls short, and in red once it is over (LEDGER-251.2,
 * LEDGER-285.3, LEDGER-296.2).
 */
export interface TotalNotice {
  text: string;
  over: boolean;
}

/**
 * The amount field of each payer, in the payers' order, while two or more people pay
 * (LEDGER-249.1), and under the last one the sentence that says by how much what they pay
 * misses the amount (LEDGER-251.2). Each field is named "<name> paid": the name drawn
 * beside it is not read a second time. With the suffix "amount", the same for each sharer
 * of a split By amount (LEDGER-291.1, LEDGER-292.1).
 */
export function PayerFields({
  payers,
  suffix,
  notice,
  disabled,
  cursor,
  onChange,
}: {
  payers: { id: string; name: string; paid: string; hint?: string }[];
  suffix: 'paid' | 'amount';
  notice?: TotalNotice;
  disabled: boolean;
  /** Gives the cursor back to the field that had it when it left the form (LEDGER-100.3). */
  cursor: PayerCursor;
  onChange: (id: string, paid: string) => void;
}) {
  const t = useMessages();
  const colors = useThemeColors();
  const { fontScale } = useWindowDimensions();
  return (
    <>
      {payers.map((payer) => (
        <View
          key={payer.id}
          style={[styles.row, fontScale > 1.3 && styles.stacked]}
        >
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={styles.name}
          >
            <FadeText style={[styles.text, { color: colors.text }]}>
              {payer.name}
            </FadeText>
          </View>
          <TextInput
            ref={cursor.field(payer.id)}
            accessibilityLabel={t(
              suffix === 'paid' ? 'ledger.paidField' : 'ledger.amountField',
              { name: payer.name },
            )}
            keyboardType="decimal-pad"
            editable={!disabled}
            placeholder={payer.hint}
            placeholderTextColor={colors.placeholder}
            style={[styles.text, styles.paid, { color: colors.text }]}
            value={payer.paid}
            onChangeText={(text) => onChange(payer.id, text)}
          />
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
  text: { fontSize: fontSizes.body },
  // Android pads a field's sides, which would set the amount in from the row's values.
  paid: { flex: 1, minHeight: 44, textAlign: 'right', padding: 0 },
  notice: {
    paddingHorizontal: 16,
    paddingBottom: 14,
    fontSize: fontSizes.formNote,
  },
});
