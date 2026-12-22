import { useMessages } from './i18n/provider';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { SymbolView } from 'expo-symbols';
import { FadeText } from './fade-text';
import { MenuOverlay } from './menu-field.ios';
import type { PeriodNameProps } from './period-name';
import { useThemeColors } from './theme';
import { fontSizes } from './sizes';

/**
 * React Native draws the name and the arrow after it, and an invisible system menu lies over
 * them. Only what is drawn slides with the periods: a menu that had been moved is found where it
 * was moved from, off the screen.
 */
export function PeriodName({
  name,
  options,
  selected,
  slideStyle,
  onSelect,
}: PeriodNameProps) {
  const t = useMessages();

  const colors = useThemeColors();
  return (
    <View style={styles.name}>
      <Animated.View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        pointerEvents="none"
        style={[styles.drawn, slideStyle]}
      >
        <FadeText
          containerStyle={styles.shrinks}
          minFontSize={11}
          widthOfText
          style={[styles.text, { color: colors.text }]}
        >
          {name}
        </FadeText>
        <SymbolView
          name="chevron.down"
          size={11}
          weight="semibold"
          tintColor={colors.textMuted}
        />
      </Animated.View>
      <MenuOverlay
        accessibilityLabel={t('period.choose', { name })}
        label={t('period.title')}
        fixedOrder
        options={options}
        selected={selected === undefined ? [] : [selected]}
        onSelect={onSelect}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  name: { maxWidth: '100%' },
  drawn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 44,
    paddingHorizontal: 12,
  },
  shrinks: { flexShrink: 1 },
  text: { fontSize: fontSizes.callout, fontWeight: '600' },
});
