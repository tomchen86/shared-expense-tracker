# ADR-0088: A workflow runs the flows tagged android on an emulator on GitHub's runners

- Date: 2026-12-23
- Status: Accepted

## Context

22 of the 60 flows are tagged `android`, 3 when ADR-0014 introduced the tag. Since ADR-0080 a PR runs only the flows it touches, and all of them run on `main` after the merge, but only on iOS. So nothing runs the tagged flows after a merge. A PR that breaks one it did not touch goes unnoticed on Android until a later PR runs that flow, or until a release.

A local run of 19 of them took 24 minutes on 2026-12-23, plus a Release build. It holds the Mac that all the sessions share, which takes one such job at a time.

ADR-0014 and ADR-0030 left CI out because it was another slow job to keep reliable: only GitHub's Ubuntu runners can run an emulator, on four cores that also draw its screen, and a busy host shortens Maestro's swipes. Three flows were tagged at ADR-0014 and 14 at ADR-0030. The short swipe was seen on the Mac (PR #213); nobody had tried the flows on GitHub's runners. In this public repository the runners cost nothing. The account runs 20 jobs at a time, at most 5 of them on macOS (ADR-0055), so these jobs share the 20 with `ci` and leave the macOS ones to `e2e`.

Also considered:

- Keeping the run before a release: a break is then found weeks after the merge that caused it, under the breaks that came after it.
- A third party's action that starts the emulator, or a paid device service: the runner's own SDK tools do it in a few lines, and a service costs money every month (ADR-0008).
- One job for all the flows: their local time, doubled as it was for iOS on a runner (ADR-0017), is alone past the bar below.

## Decision

- The `e2e-android` workflow builds the Release app for the flows, runs the tagged flows with `bash scripts/e2e-android.sh` in six jobs, each with an emulator of its own, and checks the `(e2e android)` trace over all their reports. A job takes every sixth tagged flow, so a new one is picked up by its tag. A failed flow runs once more, as before (ADR-0030).
- The emulator runs Android 17 without the Play Store. The runner is a named Ubuntu version, not the latest one, since the SDK tools that come with it decide whether that emulator works.
- The workflow is no required check, and no PR waits for it. On a pull request it runs only when the PR changes the workflow or `scripts/e2e-android.sh`, and then three times on the same commit.
- It was tried that way, against this bar: all three rounds end within 40 minutes of the start of the run, and no flow fails both its first try and its rerun.

  TRIAL: the run's link and commit; the minutes to the end of the third round; for each round the minutes of the build and of the slowest shard, the flows that passed only on the rerun, and those that failed twice.

- TRIAL: keep one of these two, and delete the other.
  - It met the bar, so it runs after each merge to `main` that changes what the flows run on, and by hand. When it fails on `main`, the next PR fixes it, and that PR runs all the tagged flows before it merges, in the workflow on its own branch or with `bash scripts/e2e-android.sh`. A release needs no run of its own when the last one on `main` passed.
  - It missed the bar, so it does not run after a merge. All the tagged flows run before a release, in this workflow, started by hand.
- What a PR runs stays as in ADR-0080: its implementer runs the tagged flows it touches on their own machine.
- This supersedes ADR-0014's "CI does not run it", ADR-0030's "CI still does not run the Android flows", and ADR-0080's "All the flows tagged `android` run before a release, since the workflow runs only iOS".

## Consequences

- TRIAL: keep the one that fits the decision.
  - A merge that breaks a tagged flow on Android shows within the hour, and the run names the merge. Two builds of the app are tested after a merge, iOS and Android, and either can turn `main` red.
  - A break on Android still shows only before a release, but finding it no longer takes the Mac.
- A flow that fails on GitHub but passes on the Mac may have met a slow runner. The run shows the load, the first tries that failed and Maestro's messages as annotations, which can be read without a login.
- The flows run on `x86_64`, and a phone has `arm64`. A fault in native code for `arm64` alone still shows only on the Mac or on a phone.
- Each run builds the app anew. Reusing the native build, as ADR-0017 does for iOS, is the next step if the build takes too long.
