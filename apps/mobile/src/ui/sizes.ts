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
  // Material 3's type scale, where an Android-only style copies one of its styles.
  headlineSmall: 24,
  bodyLarge: 16,
  bodyMedium: 14,
  labelLarge: 14,
  // Copies neither: each is a difference from the stock look.
  detailTitle: 26,
  // Android's title is 20, at which a long one is cut on a phone 360 dp wide.
  longTitle: 18,
  largeAmount: 32,
  addButtonGlyph: 32,
  // The symbol above the title of a state, such as Waiting for Approval.
  stateSymbol: 54,
  cardTitle: 18,
  cardDetail: 14,
  // A card's category emoji, grown by the system with the text (LEDGER-33.6).
  cardEmoji: 24,
  rowDetail: 14,
  filterCapsule: 14,
  formNote: 14,
};

/** Corner radii, the one place a screen takes them from (ADR-0057). */
export const radii = {
  card: 12,
  // On iOS, a card or section on a page rather than in a sheet, as iOS 26 draws a grouped
  // section (SHELL-74.1). Android keeps `card`.
  pageCard: 26,
  button: 12,
  cameraFrame: 12,
  segmentedTrack: 12,
  segmentedThumb: 10,
  field: 8,
  filterCapsule: 20,
  notice: 24,
  tag: 999,
  chartTick: 1,
  // A word in Android's header: a pill as high as a header button.
  headerWord: 24,
  // Material 3's dialog, drawn only on Android.
  materialDialog: 28,
};

/** A circle `diameter` wide: its radius is half its size, not a radius of its own. */
export function circle(diameter: number) {
  return { width: diameter, height: diameter, borderRadius: diameter / 2 };
}
