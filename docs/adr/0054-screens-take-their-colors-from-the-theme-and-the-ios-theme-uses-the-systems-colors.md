# ADR-0054: Screens take their colors from the theme, and the iOS theme uses the system's colors

- Date: 2026-12-08
- Status: Accepted

## Context

The owner wants the app to look as close as possible to Apple's own apps on iOS, unless they ask for something else. Apple's apps draw with the system's semantic colors (`labelColor`, `systemBlueColor`, `systemGroupedBackgroundColor`, …), which follow Dark Mode and Increase Contrast and change when iOS changes its palette. A fixed value such as `#e65100` does none of that.

The app already works this way: `apps/mobile/src/ui/theme.ios.ts` takes every color from the system with `PlatformColor`, and `theme.ts` holds fixed values for Android, most of them the hex values of those iOS colors, since Android has no system palette of the same kind. On 2026-12-08 the screens' code held eight color values of its own, each with a reason: six written as hex or `rgba(…)`, and the QR code's `'white'` and `'black'`. Nothing stopped another: the rule was nowhere in the repo, so only a session that happened to know it kept it.

## Decision

- A screen takes a color from `useThemeColors()`. The theme is the one place a color is named: on iOS, as a system color; on Android, as a fixed value in `theme.ts`.
- Lint refuses a color value written as a string (`#…`, `rgb(…)`, `rgba(…)`, `hsl(…)`, `hsla(…)`) in `apps/mobile/src` and `apps/mobile/app`, outside the two theme files and tests.
- Values that are not the app's own colors are the exceptions:
  - A category's color: the user picks it from the palette (CATEGORIES-1.2), and it is data, not a style. `category-dot-images.ts` maps each palette color to its image.
  - Something no user sees as a color: the opaque fill of a mask, of which only the alpha counts, and the almost-transparent fill that gives a SwiftUI label a hit area.
  - A QR code's black on white (`qr-code.tsx`): a scanner needs it in Light and Dark Mode alike.
  - What the platform draws itself in a fixed color: white on an accent or destructive fill, as iOS draws a selected capsule or a swipe action, and Material's 32 % black scrim behind an Android dialog.

  Each exception that lint reads, outside `category-dot-images.ts`, is an `eslint-disable-next-line` with its reason after `--`.

## Consequences

- A new color goes into the theme first, with its iOS system color, so a review sees one place.
- A screen that needs a color the theme lacks adds it to `ThemeColors`, which makes both platforms answer the question.
- An exception is visible in the diff with its reason, and a reviewer can ask whether the theme should hold it.
- Lint reads only a color written as hex or in functional notation: a color built at run time, or a named color such as the QR code's `'white'`, passes it. A review checks those against this ADR.
