# ADR-0060: The e2e workflow's native build key also covers the app's local Expo modules

- Date: 2026-12-10
- Status: Accepted

## Context

The `e2e` workflow's `app` job reuses its native build while the files in its key are unchanged, and otherwise builds anew (ADR-0017). ADR-0017 lists those files. ADR-0059 then put native code of the app's own in `apps/mobile/modules/`, which `expo prebuild` links into the build, and noted that the key does not cover that directory (#340). So a change to a module alone never reaches the flows: they run on a build from before it, with the JavaScript of the new commit repacked into it, and the module is missing or old there.

## Decision

- The key of the native build also covers `apps/mobile/modules/`. This replaces ADR-0017's list of the key's files, which is otherwise unchanged, and ADR-0059's statement that the key does not cover the modules.

## Consequences

- A change to a module's native code, or to anything else in a module, gets a new native build in the next `e2e` run, so the flows run on the module as it is.
- A change only to a module's TypeScript also rebuilds, which a repack alone would have carried. That costs one build of up to 40 minutes, and modules change rarely.
- The workflow already runs after a push to `main` that changes `apps/mobile/`, which includes the modules, so the triggers stay as they are.
