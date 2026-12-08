# ADR-0057: Screens take their font sizes and corner radii from one file, named after iOS's text styles

- Date: 2026-12-08
- Status: Accepted

## Context

ADR-0054 put every color in the theme and made lint refuse one written in a screen. Font sizes and corner radii had no such place. On 2026-12-08 the screens' code wrote 157 font sizes as numbers, 14 different ones, and 33 corner radii, 13 different ones. Five of the font sizes (14, 18, 24, 26, 32) are not among iOS's text styles. Nothing showed which sizes the app uses, or which ones belong together, and nothing stopped another.

The owner wants the app to look as close as possible to Apple's own apps on iOS. When the look moves toward them, a size has to change in every screen that uses it, and a size iOS changes in a new release has to change everywhere at once.

Many radii in the code are not a choice of their own: a dot 12 wide with a radius of 6 is a circle, and its radius follows its size.

## Decision

- A screen takes a font size from `fontSizes` and a corner radius from `radii`, both in `apps/mobile/src/ui/sizes.ts`. It is the one place a value is written.
- A font size that is one of iOS's text styles at the default text size is named as iOS names it: `largeTitle`, `title1`, `title2`, `title3`, `body`, `callout`, `subheadline`, `footnote`, `caption1`. One drawn only on Android takes the name of Material 3's type scale. A size on neither scale is named for what it is used for, such as `cardTitle`, so that each one is visible as a difference from the stock look.
- A radius is named for what it rounds, such as `card` or `notice`. Two things with the same radius have two names when nothing says they change together.
- A circle is `circle(diameter)`, which gives its width, height, and half the width as its radius. A shape whose radius is half a size the file names, such as a bar with round ends, writes it as that size `/ 2`.
- Lint refuses a number written as the value of `fontSize` or a `border…Radius` in `apps/mobile/src` and `apps/mobile/app`, outside tests. An exception is an `eslint-disable-next-line` with its reason after `--`, as in ADR-0054.
- The values are the ones the screens had: moving them changed nothing on screen. Both platforms share them, so the file is not split by platform; it is split as the theme is when they differ.

## Consequences

- The sizes the app uses, and which screens share each one, can be read in one file and found by name.
- Moving the look toward Apple's apps is a change to a value, or to which name a screen uses: `cardTitle` and `small` can become iOS text styles and disappear from the file.
- A new size is added to the file first, with a name, so a review sees it.
- Lint reads only a number written directly as the value. A size from a calculation, a condition, or a constant of the file passes, and a review checks those against this ADR. `size / 2` passes for the same reason: a review checks that the size is the shape's.
- Lint does not read an icon's `size`, a `lineHeight`, or spacing; they stay in each screen.
- Font sizes are still fixed numbers, scaled by the system's text size where React Native does that. Taking them from iOS's own text styles, so that they follow Dynamic Type as stock apps do, would be a change of its own.
