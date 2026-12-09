import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useThemeColors } from './theme';
import { radii } from './sizes';

export interface GroupedSectionProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function GroupedSection({ children, style }: GroupedSectionProps) {
  const colors = useThemeColors();
  return (
    <View style={[styles.section, { backgroundColor: colors.surface }, style]}>
      {children}
    </View>
  );
}

/** A section that is never blurred: here, as every section is. */
export const OpaqueSection = GroupedSection;

/** The corner radius of a card drawn by GroupedSection, for the layers it swipes with. */
export function useCardRadius() {
  return radii.card;
}

/** The fill a row in a section draws under itself, to cover what it slides over: the section's. */
export function useRowFill() {
  return useThemeColors().surface;
}

const styles = StyleSheet.create({
  section: { borderRadius: radii.card, overflow: 'hidden' },
});
