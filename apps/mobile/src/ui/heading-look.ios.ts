import type { TextStyle } from 'react-native';
import { fontSizes } from './sizes';
import { useThemeColors } from './theme';

/** How a section heading is drawn (SHELL-161.1). */
export function useHeadingLook(): TextStyle {
  const { textMuted } = useThemeColors();
  return { color: textMuted, fontSize: fontSizes.body, fontWeight: '600' };
}

/** A date above the cards is drawn as a section heading here (SHELL-163.1). */
export const useDateLook = useHeadingLook;
