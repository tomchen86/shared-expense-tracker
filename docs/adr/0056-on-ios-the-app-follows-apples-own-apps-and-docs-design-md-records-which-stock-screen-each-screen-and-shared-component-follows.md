# ADR-0056: On iOS the app follows Apple's own apps, and `docs/design.md` records which stock screen each screen and shared component follows

- Date: 2026-12-09
- Status: Accepted

## Context

The owner wants the app to look and feel as close as possible to Apple's own apps on iOS, unless they ask for something else. ADR-0054 says so for colors. Nothing in the repo says it for the rest of a screen: which component to use, how a list or a form is laid out, how large text and corners are.

On 2026-12-08 the app was compared with Reminders, Settings, Calendar and Contacts, on an iOS 26.5 simulator and on a phone with iOS 27.2.1. Where those apps agree, ours differs in seven places: the fill and outline of a card, its corner radius, where a separator ends, one card for each expense and each group, form rows with no line between them, where the add button sits, and the height of the form sheet. On the same day the screens' code held 14 font sizes, five of them (14, 18, 24, 26, 32) not among iOS's text styles, and 13 corner radii; ADR-0057 has since put both in `apps/mobile/src/ui/sizes.ts`, under names that show which sizes are iOS's.

Three of the seven are requirements: SHELL-35.1 has the Settings blocks blurred, SHELL-41.1 puts the + button at the bottom centre, and SHELL-66.2 fits a sheet to its content. Each was decided for one screen, when nothing said what the whole app follows or which stock screen that screen was meant to match.

Which stock screen a screen follows is not structure, behavior or a reason, so "Where facts live" in `AGENTS.md` has no place for it. A session that gathers references keeps them in a folder of its own, where no other session reads them and no review sees them. The repository is public, so screenshots of Apple's apps and of the owner's phone cannot go in it.

## Decision

- On iOS, a screen follows what Apple's own apps do on the current release of iOS, unless the owner asks for something else.
- A component the system has is used as the system draws it: SwiftUI through `@expo/ui`, UIKit through `react-native-screens` and Expo Router. The app draws a component itself only when the system has none, or when a requirement says so.
- `docs/design.md` records, for each screen and each shared component in `apps/mobile/src/ui/`: the stock app and screen it follows, the iOS version that screen was looked at on, and the requirements that make the app differ from it. A screen or component with no reference yet says so.
- `docs/design.md` is changed in the PR that changes a look or adds a shared component.
- It holds no values and restates no requirement. Colors are in the theme (ADR-0054), and font sizes and corner radii in `apps/mobile/src/ui/sizes.ts` (ADR-0057); what a screen must show is in the spec. Where the two disagree, the spec is right and `docs/design.md` is corrected.
- Screenshots stay outside the repo. A reference is named by app, screen and iOS version, which is enough to open it on a simulator; a file name beside it helps whoever has the owner's reference folder.
- This ADR does not decide what Android follows. A requirement there names a Material component where it wants one (LEDGER-149.1, LEDGER-136.2).

## Consequences

- A session that changes a screen reads `docs/design.md` first and knows which stock screen to open beside it. A review can check a look against a named screen.
- The record is kept by hand. Nothing checks that a screen looks like its reference, or that a new component gets a row; a review does.
- A reference grows old: when iOS changes its apps, as Calendar's New Event did between iOS 26 and iOS 27, the rows that name the older version are looked at again.
- Lint keeps colors, font sizes and corner radii in one place each (ADR-0054, ADR-0057). Spacing, line heights and icon sizes are still written in each screen, and nothing checks them.
- A look that a requirement fixes changes through the spec: making the Settings blocks opaque, or moving the + button, changes SHELL-35.1 or SHELL-41.1 first.
- Android's look stays undecided.
