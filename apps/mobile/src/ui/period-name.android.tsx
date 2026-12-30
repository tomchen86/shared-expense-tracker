import { useMessages } from './i18n/provider';
import { Pressable, StyleSheet } from 'react-native';
import Animated from 'react-native-reanimated';
import { SymbolView } from 'expo-symbols';
import { FadeText } from './fade-text';
import { MaterialMenu } from './material-menu.android';
import { materialSymbolFrame } from './material-symbol-frame';
import type { PeriodNameProps } from './period-name';
import { useThemeColors } from './theme';
import { fontSizes } from './sizes';

export function PeriodName({
  name,
  selected,
  options,
  onSelect,
  slideStyle,
}: PeriodNameProps) {
  const t = useMessages();

  const colors = useThemeColors();
  return (
    <MaterialMenu
      options={options}
      selected={selected === undefined ? [] : [selected]}
      onSelect={onSelect}
    >
      {(open) => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('period.choose', { name })}
          android_ripple={{ color: colors.pressedSurface }}
          onPress={open}
        >
          <Animated.View style={[styles.name, slideStyle]}>
            <FadeText
              containerStyle={styles.shrinks}
              minFontSize={11}
              widthOfText
              style={[styles.text, { color: colors.text }]}
            >
              {name}
            </FadeText>
            <SymbolView
              name={{ android: 'arrow_drop_down' }}
              size={18}
              style={materialSymbolFrame}
              tintColor={colors.textMuted}
            />
          </Animated.View>
        </Pressable>
      )}
    </MaterialMenu>
  );
}

const styles = StyleSheet.create({
  name: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    paddingHorizontal: 12,
  },
  shrinks: { flexShrink: 1 },
  text: { fontSize: fontSizes.callout, fontWeight: '600' },
});
