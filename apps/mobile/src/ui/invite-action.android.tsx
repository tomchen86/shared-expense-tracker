import { Pressable, StyleSheet, Text as NativeText, View } from 'react-native';
import {
  Button,
  RNHostView,
  Text,
  TextButton,
  useMaterialColors,
} from '@expo/ui/jetpack-compose';
import { fillMaxWidth, padding } from '@expo/ui/jetpack-compose/modifiers';
import { SymbolView } from 'expo-symbols';
import type { InviteActionProps } from './invite-action';
import { MaterialHost } from './material.android';
import { materialSymbolFrame } from './material-symbol-frame';
import { useThemeColors } from './theme';
import { fontSizes } from './sizes';

function ShareSymbol() {
  const colors = useMaterialColors();
  return (
    <RNHostView matchContents modifiers={[padding(0, 0, 8, 0)]}>
      <SymbolView
        name={{ android: 'share' }}
        tintColor={colors.onPrimary}
        style={materialSymbolFrame}
        size={20}
      />
    </RNHostView>
  );
}

export function ShareInvite({
  label,
  onPress,
}: Pick<InviteActionProps, 'label' | 'onPress'>) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => pressed && styles.pressed}
    >
      {/* Touch and TalkBack use the same target. Only that target opens the share sheet. */}
      <View
        pointerEvents="none"
        importantForAccessibility="no-hide-descendants"
      >
        <MaterialHost matchContents={{ vertical: true }}>
          <Button
            modifiers={[fillMaxWidth()]}
            contentPadding={{ top: 14, bottom: 14 }}
          >
            <ShareSymbol />
            <Text style={{ typography: 'labelLarge' }}>{label}</Text>
          </Button>
        </MaterialHost>
      </View>
    </Pressable>
  );
}

export function InviteAction({
  label,
  destructive,
  inline,
  inRow,
  disabled = false,
  onPress,
}: InviteActionProps) {
  const colors = useThemeColors();
  if (inline) {
    return (
      <NativeText
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={onPress}
        style={[
          styles.button,
          styles.inline,
          { color: colors.accent },
          disabled && styles.disabled,
        ]}
      >
        {label}
      </NativeText>
    );
  }
  const Action = destructive ? TextButton : Button;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={inRow ? undefined : styles.button}
    >
      <View importantForAccessibility="no-hide-descendants">
        <MaterialHost matchContents={inRow ? { vertical: true } : true}>
          <Action
            onClick={onPress}
            enabled={!disabled}
            modifiers={inRow ? [fillMaxWidth()] : undefined}
            contentPadding={
              inRow ? { start: 4, end: 4, top: 10, bottom: 10 } : undefined
            }
            colors={destructive ? { contentColor: colors.error } : undefined}
          >
            <Text
              style={{
                typography: 'labelLarge',
                textAlign: inRow ? 'center' : undefined,
              }}
            >
              {label}
            </Text>
          </Action>
        </MaterialHost>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.7 },
  button: { alignSelf: 'center' },
  inline: {
    minHeight: 48,
    paddingHorizontal: 12,
    textAlignVertical: 'center',
    fontSize: fontSizes.labelLarge,
    lineHeight: 20,
    fontWeight: '500',
    letterSpacing: 0.1,
  },
  disabled: { opacity: 0.38 },
});
