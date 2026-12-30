import { Pressable, StyleSheet } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useMessages } from './i18n/provider';
import { materialSymbolFrame } from './material-symbol-frame';
import { useThemeColors } from './theme';

/** Previous period or Next period (LEDGER-108.4), disabled without `onPress`. */
export function PeriodArrow({
  to,
  onPress,
}: {
  to: 'previous' | 'next';
  onPress?: () => void;
}) {
  const t = useMessages();
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t(`insights.${to}`)}
      accessibilityState={{ disabled: !onPress }}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.arrow, pressed && styles.pressed]}
    >
      <SymbolView
        name={
          to === 'previous'
            ? { ios: 'chevron.left', android: 'chevron_left' }
            : { ios: 'chevron.right', android: 'chevron_right' }
        }
        size={15}
        style={materialSymbolFrame}
        weight="semibold"
        tintColor={onPress ? colors.text : colors.placeholder}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  arrow: {
    width: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.4 },
});
