import { useMessages } from './i18n/provider';
import { Pressable, StyleSheet } from 'react-native';
import { impactAsync, ImpactFeedbackStyle } from 'expo-haptics';
import { SymbolView } from 'expo-symbols';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { AddButtonProps } from './add-button';
import { GlassSurface } from './glass-surface';
import { useThemeColors } from './theme';

export function AddButton({ label, onPress }: AddButtonProps) {
  const t = useMessages();

  const colors = useThemeColors();
  const { bottom } = useSafeAreaInsets();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label ?? t('ledger.add')}
      onPress={() => {
        void impactAsync(ImpactFeedbackStyle.Light).catch(() => {});
        onPress();
      }}
      style={({ pressed }) => [
        styles.button,
        { bottom: bottom + 16 },
        pressed && styles.pressed,
      ]}
    >
      <GlassSurface style={styles.surface}>
        <SymbolView
          name="plus"
          size={28}
          tintColor={colors.text}
          accessibilityElementsHidden
          accessible={false}
        />
      </GlassSurface>
    </Pressable>
  );
}

/** The button is a circle this wide (SHELL-41.1). */
const SIZE = 60;

const styles = StyleSheet.create({
  button: {
    position: 'absolute',
    alignSelf: 'center',
    width: SIZE,
    height: SIZE,
  },
  surface: {
    flex: 1,
    borderRadius: SIZE / 2,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { transform: [{ scale: 0.96 }] },
});
