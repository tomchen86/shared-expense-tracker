# ADR-0065: The API measures its database's size when a group is created and on its Cron trigger, and tells the owner by an issue and an email

- Date: 2026-12-11
- Status: Accepted

## Context

A device may create 5 groups in 24 hours (SYNC-378.1), and each group stores up to 10 MiB of events and 16 MiB of snapshots. Registration is cheap: one IP registers 30 devices an hour (ADR-0022), so a limit for each device is multiplied by the number of devices. As of 2026-12, Neon's free plan stores 1 GB for a project (ADR-0024, ADR-0028). At that limit Neon fails every operation that increases storage, inserts, updates and deletes alike, in every group. Only the database's total size stops that (#329, split from #309).

The owner decided on 2026-12-11: at 70% of the plan's limit the owner is told, by email and by a GitHub issue; at 90% the API refuses to create new groups, and existing groups keep syncing. The numbers can be tuned later. The repository is public, so the issue says only which threshold was crossed and when. No paid service.

What the platform gives, as of 2026-12-11:

- PostgreSQL reports a database's size with `pg_database_size`, which reads the size of its files. Deleting rows frees space inside the files for new rows but rarely shrinks them, so the size rarely goes down without `VACUUM FULL`. It counts one database: the project's other databases and its branches are not in it.
- The API is two Workers in each environment (ADR-0064). The Worker next to the database, configured in `apps/api/wrangler.database.jsonc`, runs the app and the Cron trigger. That trigger fires daily and runs the cleanup (SYNC-145.2). The free Workers plan allows 5 Cron triggers in an account.
- Cloudflare's Email Service sends from a Worker through a `send_email` binding. Email Sending is labelled Beta. On the Workers Free plan it sends only to verified destination addresses of the account, and those sends are free. The sender must be on a domain onboarded to Email Service, which needs the domain's DNS on Cloudflare; otherwise `send()` throws an error with the code `E_SENDER_DOMAIN_NOT_AVAILABLE`. The API has no domain yet; it is on `workers.dev` (ADR-0019).
- GitHub opens an issue through its REST API with a token that can write issues. The API takes no idempotency key, so a request whose answer is lost may have opened the issue or not. GitHub does not notify a user of their own actions, so an issue the owner's own token opens notifies nobody; one another account opens, assigned to the owner, notifies the owner, by email too if the owner's settings say so.
- A Worker's `waitUntil` lets work go on after the answer for a short time only, and an isolate can stop at any moment, so a telling the Worker started may never report its outcome.

Options considered:

- Where the size is measured: in every request that creates a new group; only on a scheduled check that stores a flag the requests read; or on a more frequent schedule. A daily flag lets a day of new groups through after 90%. An hourly trigger wakes Neon from its idle sleep every hour, using compute time a day's single trigger does not, and takes two more of the account's five triggers. A new group is rare (at most 5 a day for each device), so measuring in its request costs one query where it matters.
- When the owner is told: at every measurement above a threshold (an issue a day), or once per crossing. And for once per crossing: at most once, where a telling whose outcome is lost is never repeated and may be a miss, or at least once, where it is repeated and may be a duplicate.
- Who opens the issue: a GitHub Actions workflow on a schedule, which would need the database's connection string, kept in environments limited to `main`, and production's waits for the owner's approval on every run (ADR-0019); or the Worker, with a token as a Worker secret.
- What an unset or broken configuration does: create groups without a limit, or create none.
- What a missing token does: fail the deploy, as a missing `IP_HASH_KEY` does (ADR-0022), or fail only the Cron trigger above a threshold.

## Decision

- The API measures the size with `pg_database_size` of its own database in each request that would create a new group, before it creates it (SYNC-461.1), and after the cleanup each time the Cron trigger fires, whether or not the cleanup succeeded, since at the plan's limit the cleanup's deletes fail and the measurement, a read, does not (SYNC-464.1). No trigger is added.
- At or above the refusal threshold the API refuses to create a new group, `507 {"error":"no-new-groups"}`; nothing else is refused. Without a usable configuration it refuses the same way, as ADR-0022 registers no device without the IP hash key.
- A threshold is told at least once per crossing, a repeat rather than a miss (SYNC-462.1). The database records, for each threshold, whether it is crossed, the size and the time it was found, and for each way of telling whether it has succeeded and when its last try began. A measurement below the threshold clears it. A later measurement still above it tries again a way that failed, or whose last try began 10 minutes or more before and has no outcome; 10 minutes is far longer than `waitUntil` allows, so a try that old has stopped. When the API cannot record (the database refuses writes at its limit), it tells all the same, at every measurement, until it can.
- The owner is told by an issue in this repository and by an email. The issue says which threshold, in which environment, and when; only the email, which is private, says the size (SYNC-463.1).
- A request does not wait for the telling and is answered the same whether it succeeds or not. On Workers the entry file hands the telling to `waitUntil` (SYNC-466.1).
- Configuration, not code, holds the numbers. In each environment of the Wrangler configuration of the Worker that runs the Cron trigger, now `apps/api/wrangler.database.jsonc`, the var `DATABASE_USAGE` is `{ "environment", "planBytes", "tellAtPercent", "refuseAtPercent" }`, and `OWNER_NOTICES` is `{ "repository", "assignee", "emailFrom"? }`. The top level, which `wrangler dev` reads, has its own. The Node entry file takes the same two as options of `startServer`, with the two ways of telling as functions, so tests set a small limit and see what would be sent; its own `dev` command passes the top level's numbers.
- The credentials are secrets of that Worker, which only the owner sets, with `wrangler secret put <name> --env <environment> -c wrangler.database.jsonc`:
  - `GITHUB_ISSUES_TOKEN`: a classic token of the bot account with only the `public_repo` scope (the owner, 2026-12-12). It is the bot's, so the issue notifies the owner it is assigned to; the owner's own token would notify nobody. It is classic because a fine-grained token cannot reach a repository of a personal account that the bot works on as a collaborator, and `public_repo` is the narrowest classic scope that writes issues in a public repository. Each environment lists it under `secrets.required`, so a deploy fails while the Worker has none, as a deploy of the Worker in front does without `IP_HASH_KEY`.
  - `OWNER_EMAIL_ADDRESS`: the destination, kept out of the public repository. The `send_email` binding `OWNER_EMAIL` has no destination in the configuration for the same reason. Email is sent only where the binding, `emailFrom` and the address are all there, so the issue works before the owner has a domain.
- Staging and production start at 1,000,000,000 bytes, 70% and 90% (SYNC-465.1). A gigabyte is counted as 10^9 bytes, the smaller reading, so the API refuses a little early rather than late.

## Consequences

- Tuning a number is a change to the Wrangler configuration and a deploy. A change to that file requires rule 9's check on staging (`AGENTS.md`), as any change to it does.
- Every new group costs one more query. Neon computes `pg_database_size` from its storage, not from local files; no test or check times it.
- The 10% between the refusal and the plan's limit is all that existing groups have left: groups created before the refusal still grow up to 26 MiB each. The guard stops new groups, not new data.
- The project's other databases and branches count toward Neon's 1 GB but not toward the measured size. The only margin for them is the difference between 10^9 bytes and the way Neon counts a GB.
- At the plan's limit deletes fail too, so neither the cleanup nor the owner's deleting frees space; and deleting does not bring the size below a threshold until the owner runs `VACUUM FULL` or Neon compacts, so the refusal stays until then. Raising `planBytes` after moving to a larger plan lifts it at once.
- At the plan's limit every signed request fails too, because the API records each one (SHARING-36.1, SHARING-37.1). Only the Cron trigger then still measures and tells.
- The owner may get the same crossing twice, when a try's outcome is lost. While the database refuses writes, the owner gets each crossed threshold again at every measurement.
- The token must exist before the implementation merges: from then on every deploy of an environment without it fails. A token that expires is caught only by the Cron trigger's errors in Cloudflare's log, which nothing else tells the owner of.
- The token can do more than open issues. `public_repo` reaches every public repository the bot can write to: whoever holds a leaked token can open, edit and close issues and comment there, and push to the unprotected branches of the bot's public repositories. In this repository `main` and the `spec/` branches are protected, so it cannot change them. Revoking the token on the bot account stops all of it; the owner then creates a new one and puts it on both environments.
- Past 90% on an environment, `check:rooms <environment>` and `check:hyperdrive <environment>` fail at their first step, which creates a new group. The deploy workflow runs `check:rooms` after every deploy, so every deploy to that environment ends red, and nothing checks the rooms on Workers until the usage falls or `planBytes` rises.
- `check:rooms local`, which the tests run, goes through `wrangler dev`, which reads the top level of the configuration. The top level's `DATABASE_USAGE` keeps that check able to create groups.
- Email needs a domain of the owner's, with its DNS on Cloudflare and onboarded to Email Service, a verified destination address, the binding, and the two settings, on a service still in Beta. Until then GitHub's own email about the assigned issue is the owner's email, without the size.
- The issue is public: anyone can see when the service passed a threshold, and so that new groups are refused, which any phone already sees from the refusal.
