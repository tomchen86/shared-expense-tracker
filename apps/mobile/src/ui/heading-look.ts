import type { TextStyle } from 'react-native';
import { fontSizes } from './sizes';
import { useThemeColors } from './theme';

/** How a section heading is drawn (SHELL-162.1). */
export function useHeadingLook(): TextStyle {
  const { accent } = useThemeColors();
  return { color: accent, fontSize: fontSizes.labelLarge, fontWeight: '500' };
}
