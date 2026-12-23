---
name: implement
description: Make an issue's failing acceptance tests pass once its spec is published. Use when starting work on an issue as the implementer.
---

# Implement an issue

- Start only when `spec/<branch>` exists on the remote. Fetch with `git fetch --no-tags origin +refs/heads/main:refs/remotes/origin/main +refs/heads/spec/<branch>:refs/remotes/origin/spec/<branch>`; proceed only if it succeeds. Your work order is `git diff refs/remotes/origin/main...refs/remotes/origin/spec/<branch>`.
- Make the failing tests pass. Never edit `docs/specs/` or the acceptance tests, not even to add a line. Clean merges of main's changes are allowed. Put your own tests elsewhere, without requirement IDs. If a test looks wrong, explain why in one PR comment with any others you find, and keep working on what does not depend on it.
- The spec author's updates arrive on `spec/<branch>`: take them with `git fetch --no-tags origin refs/heads/spec/<branch> && git merge FETCH_HEAD`. Never resolve a conflict in specs or acceptance tests yourself: the spec author resolves it on `spec/<branch>`, then you merge that update.
- Behavior the spec does not cover: if a user or another component would notice the choice (for example, who gets the remainder of an uneven split), stop and ask the spec author in a PR comment (`gh pr comment <N> --body "<question>"`), and meanwhile work on the parts that do not depend on the answer. Decide internal details yourself.
- While no release tag exists, change the phone's schema in place (ADR-0006): edit the migration that creates the table, and add a migration only to create a new table. Never add one that rebuilds a table or converts rows.
- Check by hand before marking the PR ready: on iOS with the debug build from `expo run:ios`, and on Android with the Release build (Commands).
- When the PR changes `apps/mobile` outside `apps/mobile/tests/`, or changes a flow, run the E2E flows it touches (ADR-0080): those it adds or edits, and those that check behavior it changes. Run them on iOS, and those tagged `android` also on an Android Release build with `bash scripts/e2e-android.sh <serial> <flow>...` (ADR-0014; Commands). That script runs a failed flow once more, and a pass there counts (ADR-0030): name the flows that passed only then, with the load averages it printed. If a flow fails, fix the code and rerun only that flow. The flows are acceptance tests, so never edit one: a flow that fails without a code change goes back to the spec author, and nobody reruns it until it passes.
- Record under Verification the flows the PR touches, the commit they ran on, each one's result on each platform, and any fix with the flows it reran, or say that it touches none. When a later commit changes what one of them checks, run that flow again. This holds for changes made in one session too.
- Do not run all the flows: on `main`, after the merge, the `e2e` workflow runs them all on iOS, and `e2e-android` runs those tagged `android` on Android. Only a PR that fixes a failed run there runs, before it merges, all the flows of the workflow that failed (Commands).
- While working, run `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, and only the tests and the E2E flow your change touches. Leave the full check to CI. Run `pnpm test:traced` only to set or raise a coverage threshold.
- When your last commit passes what you run while working, and is pushed: fill the PR's What changed and Verification sections, then mark it ready for review with `gh pr ready <N>`, without waiting for CI (ADR-0055). CI on that commit stays yours to read: when it fails, fix it, and tell the reviewer in a PR comment which commit has the fix.
- Never merge, and never push to the default branch.
