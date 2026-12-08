# ADR-0055: The ci and traced workflows run the tests in four shards, and neither a spec's publication nor a review waits for CI

- Date: 2026-12-08
- Status: Accepted

## Context

ADR-0001 follows the engineering playbook, and ADR-0044 has been its only deviation. Two of the playbook's defaults are about CI. Chapter 2 has one check command, `scripts/check.sh`, and "CI and agents run the same command". Chapter 3 has a PR that fell behind `main` updated, then its CI passed, then its new changes reviewed; `skills/review-pr` step 1, which came with the starter, waits for CI before the review. This project added two more waits on 2026-11-05 (#94): `skills/write-spec` step 8 reads the draft PR's CI before the spec is published, and `skills/implement` marks a PR ready only when CI is green.

`ci` was one job that ran `check.sh`. On 2026-12-08, of its last 40 runs, the 29 that finished took 35.1 minutes at the median (23.3 to 38.9), and the last 12 `traced` runs took 24 to 35 minutes. The tests are what takes the time: on `36925c5` ([run 47967807242](https://github.com/tomchen86/shared-expense-tracker/actions/runs/47967807242)) the job spent 41 seconds before `check.sh` and 23.5 minutes in it, on a fast runner. An issue that changes behavior waits for `ci` three or four times between its spec and its merge: on the spec's draft, on the implementer's last commit, on a fix after the review, and on an update after another PR merged. It also waits for `traced` twice: for the implementer's thresholds (rule 8) and for the review (review-pr step 6).

One job has no room left. #259 tried four Jest workers instead of two: the run was 12% shorter, each test took 1.8 times as long, and first tests went past their timeout, as on two physical cores. The tests have grown since: the median was 21.4 minutes on 2026-11-25.

This repository is public, so standard runners cost nothing, and GitHub's Free plan runs 20 jobs at a time, 5 of them on macOS ([limits](https://docs.github.com/en/actions/reference/limits), read 2026-12-08).

The options as of 2026-12-08:

- Larger runners cost money for every minute.
- Running only the tests related to the changed files (`jest --findRelatedTests`) leaves the choice of what runs to an import graph, and a test it leaves out is missed without a sign. The coverage thresholds and the requirement trace need every test in any case.
- Jest's `--shard=<i>/<n>` runs one share of the test files, picked by a hash of each file's path, so several jobs can each run a share. No share can check a coverage threshold, since it reaches only part of each file, and the trace needs every JUnit report. A last job has to put them together.
- For the coverage, that job can call istanbul's libraries itself and check the thresholds with code of its own, or hand each share's `coverage-final.json` to Jest's own coverage reporter through the reporter interface (`onTestResult`, `onRunComplete`, `getLastError`), as if each were one test file's result. The second adds the counts up, writes the reports and checks `coverageThreshold` with the code an unsplit run goes through.
- GitHub counts a required check whose job was skipped as passed ([troubleshooting required status checks](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/collaborating-on-repositories-with-code-quality-features/troubleshooting-required-status-checks)), and a job is skipped by default when a job it needs fails. A last job that `main` requires therefore has to run whatever happened before it, and fail by a step of its own.
- Each of the three waits guards against something that shows up without it. A spec's own checks (write-spec step 5) show that only the new tests fail; what CI adds is an older test that the spec's change broke, or a citation the trace calls stale, and both can be fixed on top of `spec/<branch>`. A commit on top of `spec/<branch>` already has no CI run and is published on those checks (ADR-0044). An implementer's or a reviewer's wait changes nothing about what merges: `main` takes only a head whose `check` passed, and the merge command names the reviewed commit.

## Decision

- `ci` runs the steps of `check.sh` as jobs. `lint, format, typecheck` runs the steps that run no test. Four `tests (<i>/4)` jobs each run `pnpm test --coverage` with `--shard=<i>/4`, keep their coverage as JSON, check no threshold, and upload their reports as `shard-<i>`. `check` then fetches the four reports, runs `node scripts/merge-coverage.cjs` over the four coverage files, which writes the reports of `jest.config.cjs` into `reports/coverage/` and checks its thresholds, and runs `scripts/trace_check.py` over the four JUnit reports.
- `check` stays the status check that `main` requires (`.github/rulesets/main-integrity.json`). It runs when a job before it failed, so a red test still gets its trace report, as in `check.sh`; its last step fails it unless every job before it passed, and it fails at once when one was cancelled.
- `scripts/merge-coverage.cjs` uses the coverage reporter of the Jest that runs the tests, which it finds the way Jest does. The repository gets no dependency for it.
- `traced` is split the same way: four jobs run `pnpm test:traced` with `--shard=<i>/4`, and `traced` adds up their coverage with the same script, checks the thresholds and keeps the `coverage` and `junit` artifacts under their names.
- Each shard keeps a Jest cache of its own, since each transforms test files of its own; `ci` and `traced` share them.
- `check.sh` stays the one command an agent runs, and `pnpm test:traced` the other; both still check the thresholds in one Jest run. `tests/tooling/ci-jobs.test.cjs` fails when `ci` no longer runs a step of `check.sh`, or when `check` could be skipped or could pass after a job that did not.
- A spec is published without waiting for CI, the first time as well (write-spec step 8, `skills/delegated-mode`): on the spec author's own lint, format check, typecheck and new and changed tests, run on that commit. The spec author still reads the CI run when it has finished, and fixes anything this spec did not add with a commit on top of `spec/<branch>`.
- An implementer marks the PR ready when the last commit passes what it runs while working, and a reviewer starts on the head without waiting (`skills/implement`, review-pr steps 1 and 9). The reviewer posts its report whether or not CI has finished, and gives the owner the merge commands only once CI is green on the reviewed head.
- This supersedes ADR-0001's "Deviations from the playbook defaults: none" in two points only: CI runs `check.sh`'s steps as jobs instead of the command itself (chapter 2, point 1), and a review starts before CI has passed on its head (chapter 3 and the starter's review-pr step 1).

## Consequences

- On `2ab593e`, the first split `ci` run took 10 minutes 26 seconds from the push to a green `check` ([run 47995617426](https://github.com/tomchen86/shared-expense-tracker/actions/runs/47995617426)): the four shards ran Jest for 7.0 to 9.1 minutes each, 31 minutes together against 23.5 in the one job, and `check` took 27 seconds. The first split `traced` run took 10 minutes 31 seconds ([run 47995618931](https://github.com/tomchen86/shared-expense-tracker/actions/runs/47995618931)), its shards 5.0 to 9.2 minutes.
- Splitting changes no number. That `ci` run and the unsplit run of the same code ([run 47967807242](https://github.com/tomchen86/shared-expense-tracker/actions/runs/47967807242)) measured the same 359 files, with the same covered and total counts of statements, branches, functions and lines in each, ran the same 7,219 tests besides the five this change adds, and printed the same trace report. Hit counts differ in 2,269 of the report's 20,635 entries, as they do between two unsplit runs of the same code (2,092).
- A failed test shows in its `tests (<i>/4)` job, a threshold that is not met or an untested requirement in `check`. `gh pr checks <N> --watch --fail-fast` returns when the first quarter fails, before `check` has printed the trace report; `gh run view <run-id> --log-failed` shows all of them once the run has ended.
- `test-reports` holds the coverage of the four shards together, in the formats of `jest.config.cjs`, and one JUnit report per shard under `shards/shard-<i>/junit/` instead of one `junit/junit.xml`. `traced`'s `junit` artifact is laid out the same way; its `coverage` artifact is unchanged.
- A run that is cancelled leaves a failed `check` instead of none. Nothing merges on it, and the next push starts a new run.
- A `ci` run is six jobs and a `traced` run five. More than three runs at a time go past the 20 jobs that run at once, and the rest wait.
- Jest's caches take four times the room, about 57 MB for each shard of each run. GitHub drops the least recently used ones past 10 GB, and a shard without a cache of its own starts from the newest of any shard.
- The shards split the test files by a hash of their paths, not by how long they take, so one shard can take noticeably longer than the others, and it sets how long the run takes. Splitting by recorded times needs a test sequencer of our own; it is the next step if that matters.
- `scripts/merge-coverage.cjs` depends on Jest's reporter interface and on where Jest keeps its reporters. A Jest upgrade that changes either fails `tests/tooling/merge-coverage.test.cjs`, in the PR that upgrades it.
- A step added to `check.sh` has to be added to `ci` as well; the tooling test says so when it is not.
- A spec can be published and its implementation started before CI has run on it. When CI then finds something the spec's own checks did not, the fix is one more commit on top of `spec/<branch>`, with its review and its publication, and the implementer merges it.
- A review can start on a commit that CI then fails. The reviewer reads the fix as it reads any change after its review, and the owner still gets merge commands only for a head that CI passed.
