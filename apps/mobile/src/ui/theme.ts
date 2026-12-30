import { useColorScheme, type ColorSchemeName } from 'react-native';
import type { ThemeColors } from './appearance';

type AndroidColors = Record<keyof ThemeColors, `#${string}`>;

const LIGHT_COLORS: AndroidColors = {
  background: '#f2f2f7',
  surface: '#ffffff',
  pressedSurface: '#e5e5ea',
  segmentedTrack: '#e5e5ea',
  segmentedThumb: '#ffffff',
  text: '#1c1c1e',
  textMuted: '#636366',
  placeholder: '#767680',
  separator: '#c6c6c8',
  cardEdge: '#c6c6c8',
  cardEdgeLit: '#c7c7cc',
  accent: '#007aff',
  error: '#b42318',
  warning: '#e65100',
};

const DARK_COLORS: AndroidColors = {
  background: '#000000',
  surface: '#1c1c1e',
  pressedSurface: '#2c2c2e',
  segmentedTrack: '#2c2c2e',
  segmentedThumb: '#3a3a3c',
  text: '#f2f2f7',
  textMuted: '#98989d',
  placeholder: '#8e8e93',
  separator: '#38383a',
  cardEdge: '#38383a',
  cardEdgeLit: '#48484a',
  accent: '#0a84ff',
  error: '#ff453a',
  warning: '#ffb74d',
};

export function colorsForScheme(scheme: ColorSchemeName | null): AndroidColors {
  return scheme === 'dark' ? DARK_COLORS : LIGHT_COLORS;
}

export function useThemeColors(): ThemeColors {
  return colorsForScheme(useColorScheme());
}

// The colors that AppCompat's own light and dark themes give a switch.
const LIGHT_SWITCH = {
  thumb: '#f1f1f1',
  thumbOn: '#008577',
  thumbDisabled: '#bdbdbd',
  track: 'rgba(0, 0, 0, 0.3)',
  trackOn: 'rgba(0, 133, 119, 0.3)',
  trackDisabled: 'rgba(0, 0, 0, 0.1)',
};

const DARK_SWITCH: typeof LIGHT_SWITCH = {
  thumb: '#bdbdbd',
  thumbOn: '#80cbc4',
  thumbDisabled: '#616161',
  track: 'rgba(255, 255, 255, 0.3)',
  trackOn: 'rgba(128, 203, 196, 0.3)',
  trackDisabled: 'rgba(255, 255, 255, 0.1)',
};

export function useSwitchColors() {
  return useColorScheme() === 'dark' ? DARK_SWITCH : LIGHT_SWITCH;
}
