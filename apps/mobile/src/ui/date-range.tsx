import { useMessages } from './i18n/provider';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { DateField } from './date-field';
import { useThemeColors } from './theme';
import { fontSizes } from './sizes';

/** The width two dates and the dash take at the ordinary text size, on the wider platform. */
const SIDE_BY_SIDE = 290;
/** What the lists leave at each side of the screen. */
const MARGIN = 20;

/**
 * The first and last day of a range side by side, each a date that opens the system's calendar.
 * They stand one above the other where the screen is too narrow for the size of the text.
 */
export function DateRange({
  from,
  to,
  maximumDate,
  onChange,
}: {
  /** As YYYY-MM-DD, like `maximumDate`, the latest day either can be. */
  from: string;
  to: string;
  maximumDate: string;
  onChange: (range: { from: string; to: string }) => void;
}) {
  const t = useMessages();

  const { width, fontScale } = useWindowDimensions();
  const colors = useThemeColors();
  return (
    <View
      style={[
        styles.range,
        width - 2 * MARGIN < SIDE_BY_SIDE * fontScale && styles.stacked,
      ]}
    >
      <DateField
        bare
        label={t('period.from')}
        value={from}
        maximumDate={maximumDate}
        onChange={(value) => onChange({ from: value, to })}
      />
      <Text style={[styles.dash, { color: colors.textMuted }]}>–</Text>
      <DateField
        bare
        label={t('period.to')}
        value={to}
        maximumDate={maximumDate}
        onChange={(value) => onChange({ from, to: value })}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  range: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  stacked: { flexDirection: 'column' },
  dash: { fontSize: fontSizes.body },
});
