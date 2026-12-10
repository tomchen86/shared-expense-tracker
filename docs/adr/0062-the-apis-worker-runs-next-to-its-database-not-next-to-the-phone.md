# ADR-0062: The API's Worker runs next to its database, not next to the phone

- Date: 2026-12-11
- Status: Accepted

## Context

ADR-0007 put the API on Cloudflare Workers, reaching Neon through Hyperdrive, and ADR-0019 gave it a staging and a production Worker, each with its own Neon project. Neither said where the Worker runs. Without a placement setting, Cloudflare runs a Worker in the data center that received the request, so it runs next to the phone. Both Neon projects are in AWS `ap-southeast-1` (Singapore), read from `wrangler hyperdrive list` on 2026-12-11.

On staging, an expense saved on one phone took about 7 seconds to reach the other phone's open list, where SYNC-375.1 allows 5 (#337, two phones in Taiwan, Worker in TPE). An investigation of the code on 2026-12-10 found that the phones wait for nothing: three requests lie on that path, and each makes its database queries one after another. A sync request makes about 22 round trips to the database, because the Worker opens a new postgres.js client per request and that client sends each parameterized statement in two flights while nothing is prepared. Measured locally with a delay on each round trip, a request costs about nothing at 0 ms and 2.6 s at 100 ms; fitted to the times on staging, one round trip from TPE to Neon costs about 100 ms. The estimate: about 6.8 s on the path, of which about 5.5 s is round trips. The investigation's notes are on #337.

The options as of 2026-12-11, in Wrangler 4.158's configuration:

- Leave the Worker next to the phone, and make fewer round trips: upload before downloading on a save (a change to SYNC-68.3 in a level-2 area), one database function for the checks every signed request makes, or another driver. Each saves part of the time, at medium to high risk.
- Smart placement (`"mode": "smart"`). Cloudflare measures the Worker's request durations in the locations it runs in and moves it when another location is much faster. It needs consistent traffic from several locations, and reports `INSUFFICIENT_INVOCATIONS` until it has that. Two test phones in one country may never give it enough.
- A placement hint (`"region": "<provider>:<region>"`). Cloudflare runs the Worker in the data center with the lowest latency to that cloud region, with no traffic needed. It fits a back end that lives in one place, which each environment's database does.

## Decision

- Each environment's Worker, staging and production, has `"placement": { "region": "aws:ap-southeast-1" }` in `apps/api/wrangler.jsonc`: the region of its Neon project. The top level, which is local development, has none, and an environment's placement names the region of that environment's own database.
- Smart placement is not used: it decides from traffic this app does not have yet, and a hint gives the same place without waiting for it.
- A change of a database's region changes the hint in the same PR, and is a change of `wrangler.jsonc` that rule 9's check covers.
- None of the requests the sync path makes changes, and SYNC-375.1 keeps its 5 seconds.

What placement moves, by Cloudflare's documentation of placement:

- It moves the Worker's fetch handler, so every HTTP request the API answers: sync, the checks before routing, the invite pages and the routes that need no signature, and the WebSocket upgrade that the Worker checks before handing it to a room.
- It does not move the scheduled handler that runs the daily cleanup; the documentation names only fetch handlers.
- It does not place Durable Objects: where a room of ADR-0050 runs stays Cloudflare's choice, as before.
- It does not move anything in local development, the tests, or `wrangler dev --remote`: Wrangler sends no placement to a remote development session, so `check:hyperdrive` runs its Worker without it.

## Consequences

- Each request reaches the database in a few milliseconds per round trip instead of about 100, and pays one hop from the data center near the phone to the one near Singapore instead. The investigation estimated the sync path at about 1 second in all, from about 6.8.
- A phone far from Singapore pays that hop on every request, including on the routes that touch no database: a person opening an invite link in Europe or the Americas waits longer for its page than before. The app's users are in Taiwan and Australia for now; for both, the hop costs far less than the round trips it saves.
- A WebSocket upgrade also takes the hop, once per connection. The documentation does not say whether the messages on an open connection then take it too.
- Rule 9's check cannot show where the Worker runs, because `wrangler dev --remote` runs without placement. After a deploy, a response's `cf-placement` header shows it: `remote-` and a data center's code when Cloudflare forwarded the request. The documentation describes the header for smart placement, says it may be removed, and gives no values for a hint, so its absence alone does not prove that placement is off.
- Wrangler does not check the region's name, only its form; Cloudflare checks it when the deploy uploads the Worker. A name it does not accept fails that upload, and the Worker deployed before keeps answering (ADR-0019).
- The documentation says smart placement is available on every Workers plan, states no plan for a hint, and states no price for either.
- Moving a database to another region without changing its hint would put each round trip back across a long distance, possibly a longer one than with no placement at all.
- Undoing it: remove `placement` from both environments in `wrangler.jsonc`, in a PR that rule 9's check covers, and let the deploys upload the Worker without it. Wrangler 4.158 sends no placement in an upload for a missing `placement` or for `"mode": "off"` alike. If `cf-placement` still reads `remote-` after that deploy, the placement is turned off in the Worker's settings in Cloudflare's dashboard.
