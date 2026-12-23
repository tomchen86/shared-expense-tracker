---
name: review-pr
description: Review a pull request before merge, and merge only the reviewed commit once the owner approves. Use when asked to review or merge a pull request.
---

# Review a pull request

Check the PR out in its own worktree so your other work stays untouched: `git worktree add --detach ../review-<N>`, then run `gh pr checkout <N> --detach` inside it.

Take one PR at a time through the final stretch (update, check, report, merge). Each merge leaves every other open PR behind main. Other PRs can keep being implemented meanwhile.

## Spec review

On a draft PR with no `spec/<branch>`, review once, without running tests or waiting for CI: the rules are clear and contradict neither each other nor the issue, each rule has a test that really checks it, new behavior has a requirement of its own instead of being added to an existing one (`skills/write-spec/SKILL.md`, step 2), each requirement the PR adds or changes keeps to Sentences (EARS) in `docs/specs/README.md` (its first sentence has one of the shapes, the sentences after it only spell out that response, nothing repeats what another requirement requires, each scenario's THEN states the result itself), and version bumps are complete and collide with no other open PR. Report in one PR comment, what must change first. The implementation review, in this same session, sees the fixes. When the spec author says it is in delegated mode (`skills/delegated-mode/SKILL.md`), a report with nothing that must change names the commit to publish by its full SHA. When it asks you to look at its fixes sooner, or at a commit on top of `spec/<branch>`, read what changed since the commit you reviewed, by the same measures, and when nothing must change, write a PR comment that names that commit the same way.

## Checklist

1. The PR is marked ready (not a draft) and up to date with main. If it is behind, run `gh pr update-branch <N>` and refresh this worktree with `gh pr checkout <N> --detach`; send conflicts in specs or acceptance tests to the spec author, and code conflicts to the implementer. Go on without waiting for CI on that head (ADR-0055): step 9 reads it.
2. The description has `Closes #<N>` or `No issue: <reason>`, every template section is filled, and it describes the final diff without the template's comments: it becomes the squash commit's message.
3. The specs and acceptance tests are the ones the owner approved. With Git 2.43+, inside the PR's worktree, run main's copy of the check. Never take the script from the worktree's own files: the PR can edit them.

   ```bash
   f=$(mktemp) && git fetch -q --no-tags origin refs/heads/main && git show FETCH_HEAD:scripts/spec-check.sh > "$f" && bash "$f" <branch>
   ```

   It passes only when it exits successfully and prints an `ok` line; keep that line, including main's SHA, for your report. Differences in specs or acceptance tests go to the spec author. A PR that changes specs or acceptance tests without changing what they require (`AGENTS.md`, Roles) has no `spec/<branch>`, so this step flags those files. List them in your report as changes the owner's merge will approve, and confirm that every acceptance test kept its cases, assertions, and IDs.

   `ok` shows that the owner's account pushed `spec/<branch>`, not who ran the push. When a PR comment says a session published it for the owner (ADR-0044, ADR-0079), say so in your report, copy the PR body's `Decided without the owner` list into it, and say that the owner may not have seen that spec. If such a comment has no comment from a reviewer naming that commit before it, report that as well.
4. Spec, code, and tests say the same thing, and every test that cites a requirement actually checks it. No test outside the acceptance test paths cites an ID: the implementer's own tests are not evidence for a requirement.
5. "Rules discovered during implementation": each must already be in the spec with a test, added by the spec author before it was implemented. Send back any behavior a user or another component would notice that exists only in the code.
6. Traced coverage: when you start the review, run `gh workflow run traced.yml --ref <branch>`; when it finishes, `gh run download <run-id> --name coverage`. List the new branches no test citing an ID executes. Each is a missing requirement, dead code, or defensive code. Read function and branch coverage, not line coverage. For text-only documentation changes that do not affect code, tests, or how they run, report `N/A` with a reason instead. Refactors and dependency updates do not qualify for this exception.
7. Read every change to `AGENTS.md`, `CLAUDE.md`, `skills/`, `.github/`, `scripts/`, test configuration, and dependency files line by line. The first three are the instructions for every later session.
8. E2E record (ADR-0080): when the PR changes `apps/mobile` outside `apps/mobile/tests/`, or changes an E2E flow, Verification names the flows it touches (those it adds or edits, and those that check behavior it changes), the commit they ran on, each one's result on each platform, and any fix with the flows it reran, or says that it touches none. Check that no flow is missing, and read each fix. Check too that none of the PR's own later commits, which these print, changes what a flow in the record checks; merges from main do not count:

   ```bash
   git fetch -q --no-tags origin refs/heads/main
   git log --no-merges --oneline <recorded commit>..HEAD ^FETCH_HEAD -- apps/mobile ':!apps/mobile/tests'
   git log --no-merges --oneline <recorded commit>..HEAD ^FETCH_HEAD -- apps/mobile/tests/acceptance/e2e
   ```

   Send a missing or outdated record back to the implementer. A PR that fixes a failed run on `main` has a run on its last code change: of all the flows when `e2e` failed, of all those tagged `android` when `e2e-android` failed. Ask no other PR for one.
9. Post the report as a PR comment, whether or not CI has finished: what changed, the risks, the reviewed head SHA, and the spec SHA step 3 compared it with. Cite code with links pinned to that SHA: `gh browse <path>:<line> --commit=<sha> --no-browser` (with a space, `gh` reads the SHA as a second path). Give the owner a brief summary and the comment's link. The Merge commands below wait for CI: once `gh pr checks <N> --watch --fail-fast` shows it green on the reviewed head, give them to the owner, filled in; never put those commands in the comment. When CI fails on that head, tell the implementer, and review what the fix changes as under Merge.

## Rounds

Each thing under review gets at most three rounds: the spec before its first publication, each amendment, the implementation. Merges of main and conflict notes are not rounds. A finding still open after the third round goes into an issue if you judge it worth changing, not into a fourth round; drop the rest. A finding that blocks the merge is still settled in the PR, and when the approach itself is in question, ask the owner.

- File it as a comment on the issue that will own it, starting `[#<issue> <role>→#<issue> <role>]`, or as a new issue like the repo's others: a missing rule uses the feature template, labelled `enhancement`; anything else has no label and the sections of #70. Leave the milestone empty.
- A UI finding goes into the pre-release issue #171 instead.
- Say in your report where each one went.

## Merge

The owner merges, or a session they have told to merge for them (`AGENTS.md`, Roles), by running the commands from your report in this repository:

```bash
GH_CONFIG_DIR=~/.config/gh-owner gh pr merge <N> --squash --admin --match-head-commit <reviewed SHA>
git push owner --delete refs/heads/spec/<branch>
```

Leave out the second line when there is no spec branch. The `owner` remote asks for the owner's passphrase, so a session runs that line with the credentials and the URL of the push command in `skills/delegated-mode/SKILL.md`. `--admin` is required, since only the owner may update main, and safe: it cannot skip a failing `check` or merge a branch behind main. If the head moved after the review, the merge fails; if the PR fell behind main, update it as in step 1 and run step 3 again. Review again only what these print (its own new commits, hand edits in its merges), then, once CI is green on the new head, give the owner the commands with the new SHA:

```bash
git fetch -q --no-tags origin refs/heads/main
git log --no-merges --oneline <reviewed SHA>..HEAD ^FETCH_HEAD
git log --first-parent --merges --remerge-diff --format= <reviewed SHA>..HEAD
```

Afterwards, remove the review worktree: `git worktree remove ../review-<N>`. When a PR is closed without merging, give the owner the second line for its spec branch.

## Dependabot's PRs

A PR that Dependabot opens differs in three ways:

- Step 1: bring it up to date by commenting only `@dependabot rebase`, never with `gh pr update-branch`. A commit from anyone else on its branch stops Dependabot from updating the PR.
- Step 2: its description is release notes, and Dependabot owns it. Add `--body "No issue: <reason>"` to the merge command instead.
- A passing `check` has not run the actions that only `e2e.yml` uses. Say in the report that their first run comes after the merge.
