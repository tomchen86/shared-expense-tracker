import {
  Appearance,
  Platform,
  type ColorSchemeName,
  type ColorValue,
} from 'react-native';

export type AppearanceOption = 'system' | 'light' | 'dark';

export const APPEARANCE_OPTIONS: readonly {
  label: import('./i18n').LabelKey;
  value: AppearanceOption;
}[] = [
  { label: 'shell.system', value: 'system' },
  { label: 'shell.light', value: 'light' },
  { label: 'shell.dark', value: 'dark' },
];

export function applyAppearanceOption(option: AppearanceOption): void {
  Appearance.setColorScheme(option === 'system' ? 'unspecified' : option);
}

export function nativeStatusBarStyle(
  scheme: ColorSchemeName | null,
): 'light' | 'dark' | undefined {
  // iOS keeps its existing app-managed status bar; native-stack controls it on Android.
  if (Platform.OS !== 'android') return undefined;
  return scheme === 'dark' ? 'light' : 'dark';
}

export interface ThemeColors {
  background: ColorValue;
  surface: ColorValue;
  pressedSurface: ColorValue;
  segmentedTrack: ColorValue;
  segmentedThumb: ColorValue;
  text: ColorValue;
  textMuted: ColorValue;
  placeholder: ColorValue;
  separator: ColorValue;
  /** A card's edge, lit from above on iOS (SHELL-75.2): its bottom, and all of it but the top. */
  cardEdge: ColorValue;
  /** The lit top of a card's edge in the dark appearance; in light, the top is the card's own fill. */
  cardEdgeLit: ColorValue;
  accent: ColorValue;
  error: ColorValue;
  warning: ColorValue;
}
