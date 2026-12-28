import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Button, Text } from '@expo/ui/jetpack-compose';
import { fillMaxWidth } from '@expo/ui/jetpack-compose/modifiers';
import { MaterialHost } from './material.android';
import type { PageButtonProps } from './page-button';

export function PageButton({
  label,
  onPress,
  children,
}: PageButtonProps & {
  /** A symbol before the label. */
  children?: ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => pressed && styles.pressed}
    >
      {/* Touch and TalkBack use the same target, and only that one does anything. */}
      <View
        pointerEvents="none"
        importantForAccessibility="no-hide-descendants"
      >
        <MaterialHost matchContents={{ vertical: true }}>
          <Button
            modifiers={[fillMaxWidth()]}
            contentPadding={{ top: 14, bottom: 14 }}
          >
            {children}
            <Text style={{ typography: 'labelLarge' }}>{label}</Text>
          </Button>
        </MaterialHost>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({ pressed: { opacity: 0.7 } });
