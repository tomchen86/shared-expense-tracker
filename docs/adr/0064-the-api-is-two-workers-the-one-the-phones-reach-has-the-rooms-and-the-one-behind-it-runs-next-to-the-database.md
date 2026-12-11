# ADR-0064: The API is two Workers: the one the phones reach has the rooms, and the one behind it runs next to the database

- Date: 2026-12-11
- Status: Accepted

## Context

On staging, an expense saved on one phone takes about 7 seconds to reach the other phone's open list, where SYNC-375.1 allows 5 (#337). Three sync requests lie on that path, and each makes about 22 round trips to the database, one after another: 13 statements, most of which postgres.js sends in two flights because a Worker's client has prepared nothing. Without a placement setting, a Worker runs in the data center that received the request, so each round trip crosses from the phone's side of the world to Neon, which for both environments is in AWS `ap-southeast-1` (Singapore). From Taipei one round trip costs about 100 ms.

ADR-0062 placed the API's Worker next to its database. ADR-0063 undid that the same day: placement moves a Worker's fetch handler, and that handler relays every message of a room (ADR-0050), so the largest new-phone transfer (ADR-0051) took 246 seconds on staging where it had taken 21. ADR-0063 left sync's speed open, for a design that keeps the rooms out of the placed path.

PR 381's review found that the detour does not explain the size of that slowdown: 246 seconds over about 512 detours is about 480 ms each, far more than a round trip between Taipei and Singapore, and from GitHub's runner one message did not arrive in 30 seconds at all. So the cause is not fully known, and a design that only shortens the detour could keep whatever else was wrong.

On 2026-12-11 the owner decided: the API is split into two Workers. The sync API runs next to the database, and the rooms' WebSocket stays unplaced, on the path it had before ADR-0062. Sync's rules and the order of its requests do not change (SYNC-68.3). The 22 round trips stay as they are: next to the database they cost about 50 ms a request, and rewriting the queries is not worth its risk now.

Cloudflare's documentation, read on 2026-12-11:

- Placement affects only fetch handlers: "It does not affect RPC methods or named entrypoints." The placement page itself recommends this split, edge logic in one Worker and back-end logic in a placed one that the first calls through a service binding, and says a placement hint and smart placement behave alike.
- A call through a service binding adds no request fee, counts as one of the calling request's subrequests (50 for one request on the Free plan), and the Worker it names must be deployed before the Worker that is bound to it.
- `"triggers": { "crons": [] }` removes a Worker's Cron triggers; leaving `triggers` out keeps the ones Cloudflare has.
- A Durable Object starts near the first `get()` for it and does not move afterwards.
- One `wrangler dev` runs several Workers from several configuration files, the first of which gets the address; the page calls this experimental.
- Not documented: whether `cf-placement` is on the answer of a Worker called through a service binding, what `CF-Connecting-IP` holds on a request handed over one, and whether such a call counts towards the Free plan's requests a day.

Also considered:

- The database's Worker bound to the rooms' class in the other Worker (`script_name`), telling the rooms itself. A group's room first reached by an upload would then start near Singapore and stay there, and a placed Worker would hold a way into the rooms again.
- Two addresses, one per Worker, with the phone choosing. It needs a new app build, and an upgrade's checks ask the database whichever Worker takes it.
- A Durable Object location hint on one placed Worker. It moves where a room starts, not the placed fetch handler its messages pass through.
- The key of the IP hash on the database's Worker, with the address handed to it. The owner would set a new secret on a Worker that does not exist yet before the first deploy, and what stands for the address would be made in a Worker that Cloudflare does not hand the request to first.
- One configuration file with four environments. `wrangler dev` runs several Workers only from several files, so the tests could not run the two Workers as they are deployed.

## Decision

- Each environment has two Workers. Phones reach the one that had the API's address before, `shared-expense-tracker-api-<environment>`; only it reaches the other, `shared-expense-tracker-api-database-<environment>`, through a service binding. The phone's address, the invite links and the app do not change.
- The Worker the phones reach (`apps/api/wrangler.jsonc`, `src/workers-front.ts`) runs where a request arrives and has no `placement`, as ADR-0063 requires of the Worker that relays the rooms, and its tooling test still holds that file to it. It has the rooms' Durable Object class and the only binding to it, and no Hyperdrive. It answers by itself the routes that ask the database nothing: the two verification files and the download page of an invite link. Every other request it hands on with the binding's `fetch`, which is the kind of call placement moves.
- The Worker next to the database (`apps/api/wrangler.database.jsonc`, `src/workers.ts`) runs the app: the checks before routing and every route, the public ones that read the database among them (`GET /health`, `GET /invites/:code`), and the decision of who may connect to a room. The Cron trigger and the cleanup are its as well. Each environment's has `"placement": { "region": "aws:ap-southeast-1" }`, the region of its Neon project; local development has none. A database moved to another region, in a PR or outside one, changes its environment's hint in the same change, and rule 9's check runs as for any change of a Hyperdrive configuration (kept from ADR-0062). It has no address of its own: `workers_dev` and `preview_urls` are off and it has no route.
- Nothing on a room's path is placed. The database's Worker has no binding to the rooms. Where the app hands an upgrade to a room or tells a group's room what changed, that Worker notes it and says it in a header of its answer, and the Worker the phones reach does it: it tells each room before it passes the answer on, as the app did, after the request has stored what it stores and before its answer, and a room that cannot be told is not tried again; and it hands the phone's upgrade to the room, whose answer is the answer. From then on a connection's messages pass through the data center the phone reached, that Worker there and the room, as before ADR-0062, and a room starts near the phone that first asked for it.
- The Worker the phones reach reads the address a request came from in `CF-Connecting-IP`, where the one Worker read it before, makes the keyed hash that stands for it with `IP_HASH_KEY`, which stays that Worker's secret, and hands on the hash. The database's Worker takes it on trust, because nothing else reaches that Worker. What the two say to each other is in headers that start with `x-api-`, and the Worker the phones reach takes those off every request a phone sends and every answer a phone gets.
- The two share one codebase. Each has an entry file; the routes, the checks and the database code exist once. The Worker the phones reach mounts the app's own routes of an invite link, whose environment has no database in its type, and hands on whatever they do not take, so no path is written twice.
- One deploy uploads both Workers, so both run the same commit: after the migrations, the database's Worker, then the one the phones reach, whose upload is what changes the answers phones get. For the seconds between the two uploads the Worker deployed before talks to the new one behind it, so a change to what they say to each other keeps the Worker in front that was deployed before it working, as a migration keeps the Worker deployed before it working (ADR-0019).
- `wrangler dev` runs both Workers from their two files, in local development, in `check:rooms local` and in the tests of the entry files. The Node entry file is one process as before.
- Rule 9's `check:hyperdrive` runs the database's Worker, which alone has Hyperdrive, and runs in every PR that changes `apps/api/wrangler.database.jsonc`, `apps/api/src/workers.ts`, `apps/api/src/database/connect.ts` or the installed version of `postgres`. The Worker the phones reach is covered by `check:rooms`, locally in every PR and on the deployed API after each deploy.
- After each deploy, `check:rooms <environment>` also times a sync download as a phone of its own, and fails the deploy when the median of five takes over 1,500 ms. Three such requests lie on SYNC-375.1's path, so above that its 5 seconds cannot hold; next to the database a request is expected well under it, and far from it took 2 seconds and more. The check also prints the `cf-placement` header of that answer, and fails the deploy when an upgrade the API takes is answered with `cf-placement: remote-…`, which is ADR-0063's failure.
- Each sync request makes about 22 round trips to the database, and that stays: next to the database it is fine. It is looked at again when a Worker that queries the database must run near the phones.
- This widens ADR-0019's one Worker per environment to two, with one upload for each in a deploy, and ADR-0007's and ADR-0050's one entry file on Workers to two. ADR-0063 stands for the Worker the phones reach.

## Consequences

- A request that asks the database something pays one hop from the data center near the phone to the one near Singapore, and then about 22 short round trips instead of long ones. ADR-0062's estimate for the path of SYNC-375.1 was about 1 second, from about 6.8. Nothing has measured it yet.
- A phone far from Singapore pays that hop on every such request. The page and the verification files of an invite link do not pay it, unlike under ADR-0062.
- An upgrade pays the hop once, for its checks. No message after it does.
- A request that asks the database something is now two invocations. The pricing page charges one request for it and the CPU time of both; whether the Free plan's requests a day count it once or twice is not documented, and Cloudflare's dashboard shows it after the first days on staging.
- What the app asks of the rooms crosses between the Workers in a header. A group has at most 20 member devices, so an order is under 1 KB, far below the 128 KB a response's headers may have.
- The database's Worker cannot be asked by itself: the `/health` request at the end of a deploy passes through both Workers, and `check:hyperdrive` runs the database's Worker alone, where a registration finds no address to count and is refused.
- Between the two uploads of the deploy that makes the split, both Workers have a Cron trigger, and Cloudflare may take up to 15 minutes to drop the old one. Two cleanups that start together are among the scenarios the cleanup's requirements already cover.
- Running several Workers in one `wrangler dev` is experimental. If Wrangler drops it, the local checks need another way to run the two together.
- Undoing the placement alone: remove `placement` from both environments in `wrangler.database.jsonc`. The split stays, and the database's Worker then runs where the request arrived, as the one Worker did. As ADR-0063 says, Cloudflare does not document whether an upload without `placement` clears what it stored, so its dashboard is checked afterwards.
- Only staging confirms, and none of it is confirmed when this is written:
  - that Cloudflare accepts the upload of a Worker with a hint and no address, and of a Worker bound to it;
  - that the database's Worker runs near Singapore when called through the binding: `cf-placement: remote-…` on a sync answer if Cloudflare puts the header on such an answer, and the deploy's timed download either way;
  - that an upgrade the API takes and the routes of an invite link are answered with no `cf-placement: remote-…`; the deploy's check shows the first;
  - that the largest transfer of `check:rooms staging` is back near its time before ADR-0062, 21 to 27 seconds. Because the slowdown was larger than the detour explains, this is measured, not assumed, and if it is not back, the cause lies outside placement and this decision does not fix it;
  - that a registration is counted under the phone's address. The Worker that reads it is the unplaced one, so nothing about a placed route's `CF-Connecting-IP`, which ADR-0062 left open, is relied on;
  - that `wrangler dev --remote` runs a Worker that has no address, which rule 9's check needs;
  - SYNC-375.1's 5 seconds on two phones.
- Production gets both Workers with its next deploy, which the owner starts only once staging has shown the above.
