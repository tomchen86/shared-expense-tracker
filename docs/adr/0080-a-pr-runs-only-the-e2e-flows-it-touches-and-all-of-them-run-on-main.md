# ADR-0080: A PR runs only the E2E flows it touches, and all of them run on main

- Date: 2026-12-22
- Status: Accepted; parts are superseded by ADR-0088

## Context

ADR-0012 has the implementer run all the flows on iOS once for each PR that changes the app, last, after the owner says that the PR merges next. ADR-0014 adds all the flows tagged `android` at the same point. After the merge, the `e2e` workflow runs all the flows again, on iOS only.

There are 53 flows now, twice as many as when ADR-0017 counted about 31 minutes for a local run, and 15 of them are tagged. All the sessions share one Mac, which takes one such job at a time. At that pace each PR would hold it for over an hour just before its merge, with the next PR waiting behind it.

On 2026-12-09 the owner decided that PRs do not run them unless `main` is red, and that the next PR then fixes it. They kept to that on 2026-12-15. The rules did not change, so each PR has had to say that it left the run out on the owner's word.

From 2026-12-09 to 2026-12-21 the workflow ran 79 times on `main`, and 30 of the runs failed. `main` was red in 12 stretches, half of them shorter than 5 hours, the two longest 22 and 23 hours. The five flows that failed in the first of those two (#356) show what a run before the merge would have caught: two no longer reached a row that had moved, two had been added by PRs that never ran them, and one had met a bug in the app itself.

Also considered: running the workflow on every PR's branch. It costs nothing and leaves the Mac free, but a run takes about 40 minutes and four of the five macOS jobs the account gets at a time (ADR-0017), so PRs and `main` would wait for each other's runs. It is the next step if `main` is red too often.

## Decision

- While working, the implementer runs the flows the PR touches: those it adds or edits, and those that check behavior it changes. They run on iOS, and those tagged `android` on an Android Release build too. Verification names them, the commit they ran on and each one's result, or says that the PR touches none.
- All the flows run after the merge, in the `e2e` workflow. When it fails on `main`, the next PR fixes it, and that PR runs all the flows before it merges, in the workflow on its own branch or with `bash scripts/e2e-ios.sh`. No other PR runs them all, and none waits for the owner to say that it merges next.
- All the flows tagged `android` run before a release, since the workflow runs only iOS.
- This supersedes ADR-0012's run of all the flows once per PR, and ADR-0014's run of the tagged ones with it. The rest of both stands: after a fix only the flow that failed runs again, merges from `main` do not count, hand checks come before the PR is marked ready, and the spec author sees a new flow fail.

## Consequences

- A PR can merge as soon as its review and CI are done, and the Mac is free for hand checks.
- A PR that breaks a flow it did not touch is found out after its merge. `main` stays red until the fix merges, and what breaks meanwhile hides behind the first failure, as in #356.
- On Android, such a break shows only when a later PR runs that flow, or before a release.
- iOS hand checks use a debug build because the flows ran on a Release build before the merge (ADR-0013). A problem that only a Release build has now shows on `main`.
- The reviewer has to judge whether the PR ran the right flows. Under ADR-0012 there was only a record to check.
