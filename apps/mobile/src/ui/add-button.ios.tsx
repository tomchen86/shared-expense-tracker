import { useMessages } from './i18n/provider';
import { Pressable, StyleSheet } from 'react-native';
import { impactAsync, ImpactFeedbackStyle } from 'expo-haptics';
import { SymbolView } from 'expo-symbols';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { AddButtonProps } from './add-button';
import { useTip } from './button-hint.ios';
import { GlassSurface } from './glass-surface';
import { HeldEntries } from './header-actions.ios';
import { screenReaderActions } from './held-actions';
import { InvisibleMenu } from './menu-field.ios';
import { useThemeColors } from './theme';

export function AddButton({ label, onPress, held, hint }: AddButtonProps) {
  const t = useMessages();
  const button = useTip(hint);

  const colors = useThemeColors();
  const { bottom } = useSafeAreaInsets();

  function run() {
    void impactAsync(ImpactFeedbackStyle.Light).catch(() => {});
    onPress();
  }

  return (
    <Pressable
      ref={button}
      accessibilityRole="button"
      accessibilityLabel={label ?? t('ledger.add')}
      {...(held && screenReaderActions(held))}
      // Both this and the menu hear of a tap, and only the menu knows whether it has opened.
      onPress={held ? () => {} : run}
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
        {/* Inside the button and its glass, so that both still hear of the finger (SHELL-44.1, SHELL-45.1). */}
        {held && (
          <InvisibleMenu onPrimaryAction={run}>
            <HeldEntries held={held} />
          </InvisibleMenu>
        )}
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
