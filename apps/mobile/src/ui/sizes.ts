/**
 * Font sizes, the one place a screen takes them from (ADR-0057). Both platforms use the
 * same values today; split this file by platform, as the theme is, when they differ.
 */
export const fontSizes = {
  // iOS's text styles at the default text size, named as iOS names them.
  largeTitle: 34,
  title1: 28,
  title2: 22,
  title3: 20,
  body: 17,
  callout: 16,
  subheadline: 15,
  footnote: 13,
  caption1: 12,
  // Material 3's type scale, for files drawn only on Android.
  headlineLarge: 32,
  headlineSmall: 24,
  // On neither scale: each is a difference from the stock look.
  detailTitle: 26,
  largeAmount: 32,
  cardTitle: 18,
  small: 14,
};

/** Corner radii, the one place a screen takes them from (ADR-0057). */
export const radii = {
  card: 12,
  button: 12,
  segmentedTrack: 12,
  segmentedThumb: 10,
  field: 8,
  filterCapsule: 20,
  notice: 24,
  tag: 999,
  chartTick: 1,
  // Material 3's dialog, drawn only on Android.
  materialDialog: 28,
};

/** A circle `diameter` wide: its radius is half its size, not a radius of its own. */
export function circle(diameter: number) {
  return { width: diameter, height: diameter, borderRadius: diameter / 2 };
}
