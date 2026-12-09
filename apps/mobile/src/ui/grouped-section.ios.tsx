import type { ReactNode } from 'react';
import {
  StyleSheet,
  View,
  useColorScheme,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useInSheet } from './in-sheet';
import { useSheetLook } from './sheet-look';
import { MaskedView } from './masked-view';
import { useThemeColors } from './theme';
import { radii } from './sizes';

export interface GroupedSectionProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/**
 * A section: on a page, a page card (SHELL-74.1); in a sheet, the system list's rows there, with
 * no glass of their own: the faint grey over a glass sheet, the opaque row on an opaque one
 * (SHELL-67.5).
 */
export function GroupedSection({ children, style }: GroupedSectionProps) {
  const colors = useThemeColors();
  if (!useInSheet()) return <PageCard style={style}>{children}</PageCard>;
  return (
    <View style={[styles.section, { backgroundColor: colors.surface }, style]}>
      {children}
    </View>
  );
}

/** A section with Manage Categories' corners: on a page, a page card; in a sheet, the sheet's rows. */
export function OpaqueSection({ children, style }: GroupedSectionProps) {
  const colors = useThemeColors();
  if (!useInSheet()) return <PageCard style={style}>{children}</PageCard>;
  return (
    <View
      style={[styles.opaqueInSheet, { backgroundColor: colors.surface }, style]}
    >
      {children}
    </View>
  );
}

/** The corner radius of a card drawn by GroupedSection here, for the layers it swipes with. */
export function useCardRadius() {
  return useInSheet() ? radii.card : radii.pageCard;
}

/**
 * The fill a row in a section draws under itself, to cover what it slides over: the section's,
 * except on a glass sheet, where the section's faint grey is translucent and a second layer would
 * darken the row (SHELL-67.5). There a row draws none; what it slides over shows only where it
 * has moved out of.
 */
export function useRowFill() {
  const colors = useThemeColors();
  return useSheetLook() === 'glass' ? undefined : colors.surface;
}

// The width of a page card's edge, between its outline and its fill.
const EDGE = 1;

// What places the card among its neighbours goes on its outline; the rest, such as padding, on
// its fill, inside the edge.
const OUTSIDE =
  /^(margin.*|position|top|bottom|left|right|start|end|inset.*|flex|flexGrow|flexShrink|flexBasis|alignSelf|width|height|minWidth|maxWidth|minHeight|maxHeight|zIndex)$/;

function splitStyle(style: StyleProp<ViewStyle>) {
  const outside: Record<string, unknown> = {};
  const inside: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(StyleSheet.flatten(style) ?? {}))
    (OUTSIDE.test(key) ? outside : inside)[key] = value;
  return { outside: outside as ViewStyle, inside: inside as ViewStyle };
}

/**
 * A card or section on a page (SHELL-74.1): opaque, in the system's grouped colors, with 26-pt
 * continuous corners and a 1-pt edge lit from above (SHELL-75.2). The edge is the system's opaque
 * separator, with the lit color laid over its top and faded out by a mask: in light, the card's
 * own fill down to a third of the way, so the top shows no line; in dark, systemGray3 fading out
 * by two thirds of the way. It looks the same with Reduce Transparency on.
 */
function PageCard({ children, style }: GroupedSectionProps) {
  const colors = useThemeColors();
  const dark = useColorScheme() === 'dark';
  const { outside, inside } = splitStyle(style);
  return (
    <View style={[styles.edge, { backgroundColor: colors.cardEdge }, outside]}>
      <MaskedView
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
        maskElement={
          <View
            style={[styles.lit, dark ? styles.litInDark : styles.litInLight]}
          />
        }
      >
        <View
          style={[
            styles.lit,
            { backgroundColor: dark ? colors.cardEdgeLit : colors.surface },
          ]}
        />
      </MaskedView>
      <View style={[styles.fill, { backgroundColor: colors.surface }, inside]}>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    borderCurve: 'continuous',
    borderRadius: radii.card,
    overflow: 'hidden',
  },
  // Manage Categories' sections in a sheet keep the circular corners they had.
  opaqueInSheet: { borderRadius: radii.card, overflow: 'hidden' },
  edge: {
    borderCurve: 'continuous',
    borderRadius: radii.pageCard,
    padding: EDGE,
    overflow: 'hidden',
  },
  // Concentric with the outline, inside the edge.
  fill: {
    flexGrow: 1,
    borderCurve: 'continuous',
    borderRadius: radii.pageCard - EDGE,
    overflow: 'hidden',
  },
  lit: { flex: 1 },
  // Masks: only the alpha counts (ADR-0054).
  litInLight: {
    experimental_backgroundImage:
      'linear-gradient(to bottom, black 33%, transparent)',
  },
  litInDark: {
    experimental_backgroundImage:
      'linear-gradient(to bottom, black, transparent 67%)',
  },
});
