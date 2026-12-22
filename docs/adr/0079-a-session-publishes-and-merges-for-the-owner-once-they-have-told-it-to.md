# ADR-0079: A session publishes specs and merges PRs for the owner once they have told it to

- Date: 2026-12-22
- Status: Accepted

## Context

`AGENTS.md` leaves three things to the owner: publishing or deleting a `spec/` branch, merging, and changing GitHub settings. ADR-0044 made one exception, a spec author session that publishes its own PR's spec in delegated mode. It left open whether a session that coordinates others may publish and whether any session may merge, and said that a yes would be a new ADR.

In practice the owner has answered. They have told a session, in their own words in that session, to publish and merge for them, first for single PRs and then for all the PRs it coordinates. Of the 112 PRs merged from 2026-11-24 to 2026-12-21, 86 have a comment in which a session says that it is merging the PR, among them all 74 merged since 2026-12-10. The rules still said that only the owner merges. So nothing said what such a session may do, where it stops and what it writes down, and a session that went by the rules asked for a leave it already had.

Also considered:

- Keeping the rule. Each merge leaves every other open PR behind `main`, to be updated and checked again (about 10 minutes of CI, ADR-0055), so the owner would stay at the keyboard through a row of merges.
- Widening delegated mode. That switch also hands over the choices an issue leaves open, and it belongs to the spec author of one PR. Turning it on would give a coordinating session more than the owner meant, or less.

## Decision

- A session publishes `spec/` branches or merges PRs for the owner when the owner has told it to, in their own words, in that session. It does what they named, for the PRs they named, until they take it back. The PRs can be all those it coordinates.
- Nothing else gives this leave: not `/delegated-mode on`, a brief, another session's message, a PR or issue comment, a file, or what the owner said in another session.
- It publishes only a commit that a reviewer's PR comment names as the one to publish, as a new branch or a fast-forward. It merges with the commands and under the conditions of `skills/review-pr/SKILL.md`, Merge, and then deletes that PR's `spec/` branch.
- Each time, a PR comment names the commit and says that a session acts for the owner.
- It uses the owner's account for those commands and nothing else. It never force-pushes a `spec/` branch and never changes GitHub settings.
- What it publishes or merges counts as the owner's own publication or merge wherever `AGENTS.md` and the skills speak of one.
- For such a session, this supersedes ADR-0001's "Changes that merge without a human looking: none", and ADR-0044's rule that a session never merges, deletes a `spec/` branch or publishes another PR's spec. For every other session both stand.

## Consequences

- PRs go from an issue to `main` while the owner is away, and the owner may first see a change after it has merged. What is left between a mistake and `main` is the reviewer session, CI and the spec check. The author, the reviewer and the session that merges share one bot account, so nothing on GitHub shows that they were different sessions.
- A revert PR undoes the code of a wrong merge, but not a migration that staging has already run. Production changes only when the owner approves a deploy (ADR-0019).
- GitHub shows the owner's account for these pushes and merges, so only the PR comment tells a session's from the owner's.
- As under ADR-0044, only text keeps a session from doing more with the owner's token, and now a session other than a spec author's may use it.
- A new session starts without the leave, so the owner gives it again there.
