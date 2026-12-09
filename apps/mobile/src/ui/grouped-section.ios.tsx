import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';
import { useReduceTransparency } from './reduce-transparency';
import { useSheetLook } from './sheet-look';
import { useThemeColors } from './theme';
import { radii } from './sizes';

export interface GroupedSectionProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function GroupedSection({ children, style }: GroupedSectionProps) {
  const colors = useThemeColors();
  const reduceTransparency = useReduceTransparency();
  const inSheet = useSheetLook() !== undefined;

  // In a sheet, rows are the system list's rows there, with no glass of their own: the faint grey
  // over a glass sheet, the opaque row on an opaque one (SHELL-67.3).
  if (inSheet || reduceTransparency) {
    return (
      <View
        style={[styles.section, { backgroundColor: colors.surface }, style]}
      >
        {children}
      </View>
    );
  }

  return (
    <View
      style={[
        styles.section,
        styles.blurred,
        { borderColor: colors.separator },
        style,
      ]}
    >
      <BlurView
        intensity={100}
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
        tint="systemMaterial"
      />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    borderCurve: 'continuous',
    borderRadius: radii.card,
    overflow: 'hidden',
  },
  blurred: {
    borderWidth: StyleSheet.hairlineWidth,
  },
});
