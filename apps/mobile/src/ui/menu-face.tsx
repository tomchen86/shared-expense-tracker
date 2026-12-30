import {
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
} from 'react-native';
import { SymbolView } from 'expo-symbols';
import { materialSymbolFrame } from './material-symbol-frame';
import { useThemeColors } from './theme';

/**
 * The face of a MenuField that is not a form row: the choice and an arrow down. The menu over it
 * has the accessible name, so screen readers skip this.
 */
export function MenuFace({
  children,
  style,
}: {
  children: string;
  style: StyleProp<TextStyle>;
}) {
  const colors = useThemeColors();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={styles.face}
    >
      <Text style={[styles.text, { color: colors.text }, style]}>
        {children}
      </Text>
      <SymbolView
        name={{ ios: 'chevron.down', android: 'arrow_drop_down' }}
        size={14}
        style={materialSymbolFrame}
        tintColor={colors.textMuted}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  face: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 48,
  },
  text: { flexShrink: 1, textAlign: 'center' },
});
