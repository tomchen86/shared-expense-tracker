import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { fontSizes } from '../ui/sizes';
import { StateSymbol } from '../ui/state-symbol';
import { useThemeColors } from '../ui/theme';

const symbols = {
  waiting: { ios: 'hourglass', android: 'hourglass', turns: true },
  approved: { ios: 'checkmark.circle', android: 'check_circle' },
  ended: { ios: 'xmark.circle', android: 'cancel' },
} as const;

/** What Join Group shows of a request the phone has sent (SHARING-537.1). */
export function JoinState({
  state,
  title,
  sentence,
  children,
}: {
  state: keyof typeof symbols;
  title: string;
  sentence: string;
  /** The state's button. */
  children?: ReactNode;
}) {
  const colors = useThemeColors();
  return (
    <View style={styles.content}>
      <StateSymbol {...symbols[state]} />
      <Text
        accessibilityRole="header"
        dynamicTypeRamp="title2"
        style={[styles.title, { color: colors.text }]}
      >
        {title}
      </Text>
      <Text style={[styles.sentence, { color: colors.textMuted }]}>
        {sentence}
      </Text>
      {children && <View style={styles.button}>{children}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { alignItems: 'center', paddingHorizontal: 12 },
  title: {
    marginTop: 8,
    fontSize: fontSizes.title2,
    fontWeight: '600',
    textAlign: 'center',
  },
  sentence: { marginTop: 8, fontSize: fontSizes.body, textAlign: 'center' },
  button: { marginTop: 16 },
});
