import { DynamicColorIOS, PlatformColor } from 'react-native';
import type { ThemeColors } from './appearance';
import { useSheetLook, type SheetLook } from './sheet-look';

const IOS_COLORS: ThemeColors = {
  background: PlatformColor('systemGroupedBackgroundColor'),
  surface: PlatformColor('secondarySystemGroupedBackgroundColor'),
  pressedSurface: PlatformColor('systemFillColor'),
  segmentedTrack: PlatformColor('secondarySystemFillColor'),
  segmentedThumb: PlatformColor('tertiarySystemGroupedBackgroundColor'),
  text: PlatformColor('labelColor'),
  textMuted: PlatformColor('secondaryLabelColor'),
  placeholder: PlatformColor('placeholderTextColor'),
  separator: PlatformColor('separatorColor'),
  cardEdge: PlatformColor('opaqueSeparatorColor'),
  cardEdgeLit: PlatformColor('systemGray3Color'),
  accent: PlatformColor('systemBlueColor'),
  error: PlatformColor('systemRedColor'),
  warning: PlatformColor('systemOrangeColor'),
};

// A list row in a glass sheet: the sheet with a faint grey over it, measured against UIKit's own
// inset grouped rows in a sheet (tertiary and quaternary system fill).
const glassRow = DynamicColorIOS({
  light: 'rgba(118, 118, 128, 0.12)',
  dark: 'rgba(118, 118, 128, 0.18)',
});

// On a glass sheet the screen draws no background of its own: the system's glass shows through,
// as in the system's sheets (SHELL-67.5).
const GLASS_SHEET_COLORS: ThemeColors = {
  ...IOS_COLORS,
  background: 'transparent',
  surface: glassRow,
};

/**
 * The colors of a view in a sheet that draws as `look`, or outside any sheet. An opaque sheet
 * holds the system's grouped list as it stands outside a sheet.
 */
function themeColorsIn(look: SheetLook | undefined): ThemeColors {
  return look === 'glass' ? GLASS_SHEET_COLORS : IOS_COLORS;
}

export function useThemeColors(): ThemeColors {
  return themeColorsIn(useSheetLook());
}
