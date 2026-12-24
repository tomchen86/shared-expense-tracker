import { useState } from 'react';
import { useMessages } from './i18n/provider';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useNavigation } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { AddButtonProps } from './add-button';
import { HintTooltip } from './button-hint.android';
import { screenReaderActions } from './held-actions';
import { ListDialog } from './list-dialog.android';
import { useThemeColors } from './theme';
import { fontSizes, circle } from './sizes';

export function AddButton({ label, onPress, held, hint }: AddButtonProps) {
  const t = useMessages();
  const name = label ?? t('ledger.add');
  const [listOpen, setListOpen] = useState(false);

  const colors = useThemeColors();
  const { bottom } = useSafeAreaInsets();
  let parent = useNavigation().getParent();
  while (parent && parent.getState().type !== 'tab')
    parent = parent.getParent();

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={name}
        {...(held && screenReaderActions(held))}
        android_ripple={{ color: colors.pressedSurface }}
        onPress={onPress}
        onLongPress={held && (() => setListOpen(true))}
        style={[
          styles.button,
          {
            bottom: 16 + (parent ? 0 : bottom),
            backgroundColor: colors.surface,
          },
        ]}
      >
        <Text
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[styles.plus, { color: colors.text }]}
        >
          +
        </Text>
        {hint && <HintTooltip hint={hint} />}
      </Pressable>
      {held && listOpen && (
        <ListDialog
          title={name}
          actions={held}
          onClose={() => setListOpen(false)}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  button: {
    position: 'absolute',
    alignSelf: 'center',
    ...circle(60),
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  plus: { fontSize: fontSizes.addButtonGlyph, lineHeight: 36 },
});
