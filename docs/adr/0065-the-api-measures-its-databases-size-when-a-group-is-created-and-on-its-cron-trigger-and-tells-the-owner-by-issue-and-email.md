# ADR-0065: The API measures its database's size when a group is created and on its Cron trigger, and tells the owner by an issue and an email

- Date: 2026-12-11
- Status: Accepted

## Context

A device may create 5 groups in 24 hours (SYNC-378.1), and each group stores up to 10 MiB of events and 16 MiB of snapshots. Registration is cheap: one IP registers 30 devices an hour (ADR-0022), so a limit for each device is multiplied by the number of devices. Neon's free plan stops a database at 1 GB, and after that every write that needs more space fails, in every group. Only the database's total size stops that (#329, split from #309).

The owner decided on 2026-12-11: at 70% of the plan's limit the owner is told, by email and by a GitHub issue; at 90% the API refuses to create new groups, and existing groups keep syncing. The numbers can be tuned later. The repository is public, so the issue says only which threshold was crossed and when. No paid service.

What the platform gives, as of 2026-12-11:

- PostgreSQL reports a database's size with `pg_database_size`, which reads the size of its files. Deleting rows frees space inside the files for new rows but rarely shrinks them, so the size rarely goes down without `VACUUM FULL`.
- The Worker has one Cron trigger in each environment, daily, which runs the cleanup (SYNC-145.2). The free Workers plan allows 5 Cron triggers in an account.
- Cloudflare's Email Service sends from a Worker through a `send_email` binding, free to a verified destination address of the account. The sender must be on a domain onboarded to Email Service, which needs the domain's DNS on Cloudflare. The API has no domain yet; it is on `workers.dev` (ADR-0019).
- GitHub opens an issue through its REST API with a token that can write issues. GitHub does not notify a user of their own actions, so an issue the owner's own token opens notifies nobody; one another account opens, assigned to the owner, notifies the owner, by email too if the owner's settings say so.

Options considered:

- Where the size is measured: in every request that creates a new group; only on a scheduled check that stores a flag the requests read; or on a more frequent schedule. A daily flag lets a day of new groups through after 90%. An hourly trigger wakes Neon from its idle sleep every hour, using compute time a day's single trigger does not, and takes two more of the account's five triggers. A new group is rare (at most 5 a day for each device), so measuring in its request costs one query where it matters.
- When the owner is told: at every measurement above a threshold (an issue a day), or once per crossing.
- Who opens the issue: a GitHub Actions workflow on a schedule, which would need the database's connection string, kept in environments limited to `main`, and production's waits for the owner's approval on every run (ADR-0019); or the Worker, with a token as a Worker secret.
- What an unset or broken configuration does: create groups without a limit, or create none.

## Decision

- The API measures the size with `pg_database_size` of its own database in each request that would create a new group, before it creates it (SYNC-461.1), and after the cleanup each time the Cron trigger fires (SYNC-464.1). No trigger is added.
- At or above the refusal threshold the API refuses to create a new group, `507 {"error":"no-new-groups"}`; nothing else is refused. Without a usable configuration it refuses the same way, as ADR-0022 registers no device without the IP hash key.
- A threshold is told once per crossing: the database records, for each threshold, whether it is crossed, the size and the time it was found, and which ways of telling have succeeded. A measurement below the threshold clears it. A way that failed is tried again at the next measurement still above it (SYNC-462.1).
- The owner is told by an issue in this repository and by an email. The issue says which threshold, in which environment, and when; only the email, which is private, says the size (SYNC-463.1).
- A request does not wait for the telling and is answered the same whether it succeeds or not. On Workers the entry file hands the telling to `waitUntil`.
- Configuration, not code, holds the numbers. In each environment of `apps/api/wrangler.jsonc`, the var `DATABASE_USAGE` is `{ "environment", "planBytes", "tellAtPercent", "refuseAtPercent" }`, and `OWNER_NOTICES` is `{ "repository", "assignee", "emailFrom"? }`. The top level, for `wrangler dev`, has its own. The Node entry file takes the same two as options of `startServer`, with the two ways of telling as functions, so tests set a small limit and see what would be sent; its own `dev` command passes the top level's numbers.
- The credentials are Worker secrets, which only the owner sets, with `wrangler secret put <name> --env <environment>`: `GITHUB_ISSUES_TOKEN`, a fine-grained token of the bot account limited to this repository with Issues read and write, so the issue notifies the owner it is assigned to; and `OWNER_EMAIL_ADDRESS`, the destination, kept out of the public repository. The `send_email` binding `OWNER_EMAIL` has no destination in the configuration for the same reason. Email is sent only where the binding, `emailFrom` and the address are all there, so the issue works before the owner has a domain.
- Staging and production start at 1,000,000,000 bytes, 70% and 90% (SYNC-465.1). A gigabyte is counted as 10^9 bytes, the smaller reading, so the API refuses a little early rather than late.

## Consequences

- Tuning a number is a change to `wrangler.jsonc` and a deploy. A change to that file requires rule 9's check on staging (`AGENTS.md`), as any change to it does.
- Every new group costs one more query. Neon's `pg_database_size` is computed by its storage, not from local files; its cost is measured by the Hyperdrive check, not by the tests.
- The 10% between the refusal and the plan's limit is all that existing groups have left: groups created before the refusal still grow up to 26 MiB each. The guard stops new groups, not new data.
- Deleting data does not bring the size below a threshold until the owner runs `VACUUM FULL` or Neon compacts, so the refusal stays until then. Raising `planBytes` after moving to a larger plan lifts it at once.
- Until the owner sets `GITHUB_ISSUES_TOKEN`, every Cron trigger above a threshold ends with an error in Cloudflare's log, and nothing else tells the owner. A token that expires does the same.
- Email needs a domain of the owner's, with its DNS on Cloudflare and onboarded to Email Service, a verified destination address, the binding, and the two settings. Until then GitHub's own email about the assigned issue is the owner's email, without the size.
- The issue is public: anyone can see when the service passed a threshold, and so that new groups are refused, which any phone already sees from the refusal.
