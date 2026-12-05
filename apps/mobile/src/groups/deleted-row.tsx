import { Pressable, StyleSheet, Text } from 'react-native';
import { GroupedSection } from '../ui/grouped-section';
import { useThemeColors } from '../ui/theme';

/**
 * The last row of a group's list, under its last card (GROUPS-174.1): Deleted Expenses, with
 * the number of expenses another phone deleted that this phone has not seen (GROUPS-175.1),
 * like Settings' Trash row.
 */
export function DeletedRow({
  count,
  onPress,
}: {
  /** What the row counts; nothing is shown for none or while it is read. */
  count: number | undefined;
  onPress: () => void;
}) {
  const colors = useThemeColors();
  const shown = count || undefined;
  return (
    <GroupedSection style={styles.section}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          shown === undefined
            ? 'Deleted Expenses'
            : `Deleted Expenses, ${shown}`
        }
        onPress={onPress}
        style={({ pressed }) => [
          styles.row,
          pressed && { backgroundColor: colors.pressedSurface },
        ]}
      >
        <Text style={[styles.label, { color: colors.text }]}>
          Deleted Expenses
        </Text>
        {shown !== undefined && (
          <Text style={[styles.count, { color: colors.textMuted }]}>
            {shown}
          </Text>
        )}
        <Text
          accessible={false}
          style={[styles.chevron, { color: colors.textMuted }]}
        >
          ›
        </Text>
      </Pressable>
    </GroupedSection>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 24 },
  row: {
    minHeight: 52,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  label: { fontSize: 17, flex: 1 },
  count: { fontSize: 17 },
  chevron: { fontSize: 22, marginLeft: 12 },
});
