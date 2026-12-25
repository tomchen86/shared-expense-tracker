# ADR-0059: Native code of the app's own lives in local Expo modules, each reached through one file that tests stand in for

- Date: 2026-12-10
- Status: Accepted; parts are superseded by ADR-0060, ADR-0093, ADR-0097, ADR-0098 and ADR-0100

## Context

Until now every line of native code in the app came from a library: Expo's packages and React Native's. The `ios/` and `android/` projects are made by `expo prebuild` and are not in the repo.

Choosing an expense's store (#311) searches Apple Maps for places by name, without the phone's location (LEDGER-256.1, LEDGER-258.1). MapKit does that in a few lines (`MKLocalSearch`), and no library the app has installed offers it. The owner confirmed the search on a prototype whose Swift sat in a module of another feature; the issue says it belongs in a module of this app's own.

Jest runs in Node, where no native code exists, and CI builds no app before a merge. The flows run after a merge to `main` on a native build that is reused while the files in its key are unchanged (ADR-0017), and `apps/mobile/modules/` is not among those files.

Other ways considered:

- A maps library: it brings a map view, and on Android another map service, for one search call.
- A place search over the web: a key, a service to pay or to run, and one more place the typed text goes.
- Swift written into the generated `ios/` project by a config plugin: the code would live inside a script.

## Decision

- Native code of the app's own lives in `apps/mobile/modules/<name>/`, as a local Expo module written with the Expo Modules API. `expo prebuild` links the modules in that directory by itself, so `ios/` and `android/` stay out of the repo.
- A module does one thing the system offers and decides nothing a requirement states: limits, timing and what a screen lists stay in TypeScript, where the acceptance tests see them. `modules/map-search` hands back what MapKit found for a text and a centre.
- One TypeScript file in the capability that needs a module is the only code that names it: `apps/mobile/src/ledger/map-search.ts` for `modules/map-search`. The acceptance tests put their own module in that file's place. Where the module is not built in, as on Android and in Jest, the file's call fails as a search with no network does. The file does not ask which platform it runs on: whether a screen draws what needs the module is decided in `ui/` (ADR-0002).
- A PR that adds or changes a module's native code builds it once for the iOS simulator, or compiles it against the built `ExpoModulesCore`, and says so under Verification. What the module does on a phone is checked by a `(manual)` requirement or an E2E flow.

## Consequences

- A capability can use a system framework without a library, and the tests need nothing new: they already replace a module.
- A change to a module needs a new native build on the phones. A build that only repacks the JavaScript does not carry it.
- Nothing before a merge runs the Swift. A mistake Jest cannot see is found by the one build of its PR or by the hand check.
- The flows after a merge do not find one yet: the native build's key (ADR-0017) does not cover `apps/mobile/modules/`, so a change to a module alone leaves the flows on a build from before it, in which the module is missing or old (#340).
- A module with only an `apple` platform does nothing on Android: the store's search has no Android side until someone writes one (#306).
- The modules directory is the app's, so a module cannot be shared with another app without moving it into a package.
