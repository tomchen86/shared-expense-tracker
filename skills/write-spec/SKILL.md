---
name: write-spec
description: Turn an issue's acceptance criteria into spec requirements and failing tests before anyone implements it. Use when starting work on an issue as the spec author.
---

# Write the spec

Format, IDs, EARS sentences, and how tests cite requirements: `docs/specs/README.md`.

## Steps

1. If `gh issue view <N> --json blockedBy` lists an open issue, stop and tell the owner. Otherwise: `gh issue develop <N> --checkout`. Then confirm that no `spec/<branch>` is left over from an earlier PR with the same branch name: `git ls-remote --exit-code origin refs/heads/spec/<branch>` must exit with 2 (no such branch). If it finds one, stop and tell the owner: the implementer would take it as this PR's approved spec.
2. Once you have read the issue and the baseline, ask the owner, in one message with your recommendations, every choice a user would notice that the issue leaves open. Then edit every capability the issue touches (`docs/specs/<capability>/spec.md`):
   - New behavior: a new requirement with the next unused number, even on a screen or in a flow that an existing requirement covers. Do not add it to that requirement as another sentence: the trace check counts a requirement as tested once one passing test cites it, so it cannot tell whether an added sentence has a test.
   - Changed meaning: bump the version (`LEDGER-2.1` → `LEDGER-2.2`) and update every test that cites it. When new behavior makes an existing requirement stop holding in some case, its meaning changed: change in it only what no longer holds, and cite the new requirement's ID for the rest. An existing requirement that still holds stays as it is.
   - Removed behavior: delete the requirement and every test that cites it.
   - Bug (the code breaks a requirement that already exists): leave the spec as is, and add a failing test that cites the existing ID and reproduces the bug. If the bug shows the spec itself is wrong, it is changed meaning instead.
   - Name the component ("the API", "the mobile app"), not "the system".
   - For a screen, look at its worst case (the most items, the longest text, the largest text size, the keyboard up). For native behavior, check that the platform can do it, with a one-file app or the platform's docs, before writing it as a rule.
   - Before you edit, read Sentences (EARS) in `docs/specs/README.md`. When you are done, check each requirement you added or changed against it: its first sentence has one of the shapes, the sentences after it only spell out that response, nothing repeats what another requirement requires, and each scenario's THEN states the result itself.
3. Write failing tests that cite the IDs, in the acceptance test paths (`AGENTS.md`). Cover the edge cases where implementers would otherwise invent rules: uneven division, empty, zero, limits, duplicates. Test through the component's public boundary (HTTP route, CLI, exported API), never its internals; if that boundary does not exist yet, add the smallest stub that lets the suite build. A red test fails on its assertion, not at compile time: otherwise `check.sh` stops before any test runs and the trace check lists every requirement as untested.

   What only the native views show (a native control, a gesture, the keyboard, `expo-sqlite` itself) gets a Maestro flow in `apps/mobile/tests/acceptance/e2e/` that cites the ID in its `name` (ADR-0008); if Jest cannot check the requirement at all, mark it `(e2e)`, or `(e2e android)` when it holds only on Android (`docs/specs/README.md`). The flow finds elements only by the text and accessibility labels its requirements state, so the implementer can make it pass without editing it. It starts from the data it needs with a seed, `common/launch-with-seed.yaml` (ADR-0018), and enters through the screens only what its requirements are about; a flow that checks many requirements is better as several. Run it on a debug build of the current code (`AGENTS.md`, Commands) and confirm it fails at the step the missing behavior should make pass, not earlier. A flow that must also hold on Android gets the tag `android` (ADR-0014). When that is where the behavior is missing, see it fail there too, on a Release build, with `bash scripts/e2e-android.sh <serial>`.
4. Architecture-level choice: write an ADR.
5. Run `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, and only the new and changed tests.
6. Commit. Write the PR body into a file from `.github/pull_request_template.md` (`gh` skips the template when given a body): fill `Closes #<N>` and Requirements, and leave the implementer's sections. Then open the draft PR: `gh pr create --draft --title "<title>" --body-file <file> --label enhancement` (or `--label bug`).
7. Right after opening the draft PR, start a reviewer session on it, or ask the owner to. Fix what it must have changed.
8. Send the owner the reviewer's report right away. If they want changes, revise and repeat this step. Publication does not wait for CI (ADR-0055). It rests on step 5, run on the commit to publish: the only tests that fail there are those of what this spec adds or changes, which is not built yet. If no CI run has started on that commit, the PR conflicts with main: merge main first. Then send the command to publish exactly that commit, to run in this repository, whether or not they have answered: `git push owner <approved SHA>:refs/heads/spec/<branch>`. Wait until `git ls-remote --exit-code origin refs/heads/spec/<branch>` finds it. Then hand off the branch name. Fetch the exact branches with `git fetch --no-tags origin +refs/heads/main:refs/remotes/origin/main +refs/heads/spec/<branch>:refs/remotes/origin/spec/<branch>`; proceed only if it succeeds. The work order is `git diff refs/remotes/origin/main...refs/remotes/origin/spec/<branch>`, not the issue text.

   When CI has finished on that commit, read it: only what this spec adds or changes may fail. Fix what else your commit broke with a commit on top of `spec/<branch>`, published as under Answering the implementer, and tell the owner about a failure it did not cause.

## Answering the implementer

When the implementer asks about behavior the spec does not cover: decide it with the owner, then commit the requirement and a failing test on top of `spec/<branch>`, and have the owner publish that commit. Never commit them on the PR branch: it now carries the implementer's commits.

```bash
git fetch --no-tags origin refs/heads/spec/<branch> && git switch --detach FETCH_HEAD
# edit the spec and the acceptance tests, commit; then the owner runs, in this repository:
git push owner <commit SHA>:refs/heads/spec/<branch>
```

The implementer takes your commit with `git fetch --no-tags origin refs/heads/spec/<branch> && git merge FETCH_HEAD`.

Independent changes on main are combined automatically during review, and a conflict only in code is the implementer's to settle. If the approved version conflicts with main in the specs or acceptance tests, check it out as above, run `git fetch --no-tags origin refs/heads/main && git merge FETCH_HEAD`, settle the conflict with the owner, and have the owner publish the result as above. The implementer then merges your update.

## Never

- Put behavior this issue does not build into the specs.
- Implement the task in the same session. The implementer is a separate session.
- Build a prototype of the feature to check the tests: the implementation does that. The one exception is critical logic (split and settlement amounts, sync, stored data, auth and security): there the author builds one to try the tests on, never commits it, and hands it to the reviewer.
