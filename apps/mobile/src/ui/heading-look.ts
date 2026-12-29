import type { TextStyle } from 'react-native';
import { fontSizes } from './sizes';
import { useThemeColors } from './theme';

/** How a section heading is drawn (SHELL-162.1). */
export function useHeadingLook(): TextStyle {
  const { accent } = useThemeColors();
  return { color: accent, fontSize: fontSizes.labelLarge, fontWeight: '500' };
}

/**
 * How a date above the cards is drawn: here not as a section heading, because beside it the
 * accent color says that the order is not Newest First (SHELL-163.1).
 */
export function useDateLook(): TextStyle {
  const { textMuted } = useThemeColors();
  return { color: textMuted, fontSize: fontSizes.footnote };
}
