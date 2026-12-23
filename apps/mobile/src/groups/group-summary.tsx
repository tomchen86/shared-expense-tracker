import { useMessages } from '../ui/i18n/provider';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { GroupedSection } from '../ui/grouped-section';
import { useThemeColors } from '../ui/theme';
import { fontSizes } from '../ui/sizes';
import type { yourNets } from './format-balance';

/** The card of your net in a group, which opens Balances (GROUPS-69.7). */
export function GroupSummary({
  nets,
  onOpenBalances,
}: {
  /** None while you are settled up in every currency. */
  nets: ReturnType<typeof yourNets>;
  onOpenBalances: () => void;
}) {
  const t = useMessages();

  const colors = useThemeColors();
  const secondary = { color: colors.textMuted };
  const spoken = nets.map(({ owed, amount }) =>
    t(owed ? 'groups.owedSpoken' : 'groups.oweSpoken', { amount }),
  );
  return (
    <GroupedSection>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[
          t('groups.balances'),
          ...(spoken.length > 0 ? spoken : [t('groups.settled')]),
        ].join(t('common.speechSeparator'))}
        accessibilityHint={t('groups.openBalances')}
        onPress={onOpenBalances}
        style={({ pressed }) => [
          styles.card,
          pressed && { backgroundColor: colors.pressedSurface },
        ]}
      >
        <View style={styles.top}>
          <Text style={[styles.heading, secondary]}>
            {t('groups.balances')}
          </Text>
          <Text accessible={false} style={secondary}>
            ›
          </Text>
        </View>
        {nets.map(({ currency, owed, amount }) => (
          <View key={currency} style={styles.net}>
            <Text
              // Wider than the card by itself, it shrinks to fit (GROUPS-207.1).
              numberOfLines={1}
              adjustsFontSizeToFit
              style={[styles.amount, { color: colors.text }]}
            >
              {amount}
            </Text>
            <Text style={[styles.way, secondary]}>
              {t(owed ? 'groups.owed' : 'groups.owe')}
            </Text>
          </View>
        ))}
        {nets.length === 0 && (
          <Text style={[styles.settled, { color: colors.text }]}>
            {t('groups.settled')}
          </Text>
        )}
      </Pressable>
    </GroupedSection>
  );
}

const styles = StyleSheet.create({
  card: { padding: 16, gap: 4 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  heading: { flex: 1, fontSize: fontSizes.footnote, fontWeight: '600' },
  // The words go below an amount that leaves them no room.
  net: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    columnGap: 8,
  },
  amount: { fontSize: fontSizes.title2, fontWeight: '600' },
  way: { fontSize: fontSizes.subheadline },
  settled: { fontSize: fontSizes.title3, fontWeight: '600' },
});
