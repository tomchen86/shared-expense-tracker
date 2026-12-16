# ADR-0063: The API's Worker is not placed, because it relays every message of a room

- Date: 2026-12-11
- Status: Accepted

## Context

ADR-0062 gave the staging and the production Worker a placement hint, `"placement": { "region": "aws:ap-southeast-1" }`, so that each request's database round trips stay near Neon, to bring sync on staging from about 7 seconds under SYNC-375.1's 5 (#337). It named, among what only a deploy confirms, whether the messages on an open WebSocket take the hop to the placed data center.

Staging was deployed with the hint on 2026-12-11 (deploy run 48582633128, `e0f0f2a9`). Measured then, as recorded on #337:

- Cloudflare accepted the hint: a request that entered at TPE was answered with `cf-placement: remote-SIN`, so the Worker ran in Singapore.
- The deploy's `check:rooms staging`, run from GitHub's runner, failed on the largest transfer: `No message arrived in 30 s`. The migrations, the upload and `/health` passed.
- The same check run from Taipei passed, but its largest transfer, 256 chunks of 64 MiB in all with each chunk acknowledged, took 246,100 ms. The last deploy before the hint (run 48312443963, from GitHub's runner) took 21,390 ms for the same transfer: about 12 times faster. The two runs started from different places, so the ratio is a size, not an exact cost.
- Production was never deployed with the hint.

Why, as far as the code shows: a room's WebSocket is upgraded in the Worker's fetch handler, which placement moves, and the Worker stays in the path of every message after the upgrade, because it hands the request to the room with `rooms.get(...).fetch(request)` (`apps/api/src/workers-room.ts`) and relays the connection. With the hint, a message from a phone in Taiwan goes to the data center near the phone, then to Singapore, then to the room, and back the same way. A transfer of ADR-0051 sends each chunk only once the previous one is acknowledged, so each chunk pays the detour twice, and 256 chunks pay it 512 times. ADR-0062 counted the hop once per connection; it is paid per message.

## Decision

- Neither environment's Worker has `placement` in `apps/api/wrangler.jsonc`, and neither does the top level, which every environment inherits. Cloudflare runs the Worker in the data center that received the request, as before ADR-0062. This supersedes ADR-0062.
- A tooling test requires that no configuration in `wrangler.jsonc` has `placement`, so placement comes back only with a new decision that says how the rooms avoid the detour.
- Sync's speed-up stays open in #337. A design that keeps the rooms out of the placed path, for example the rooms in a Worker of their own without placement while the sync routes are placed, or fewer database round trips per request without placement, is an architecture choice for the owner, with its own ADR.

## Consequences

- Transfers and the other room messages go back to their cost before ADR-0062, and the deploy's rooms check is expected to pass again; the next staging deploy shows it.
- Sync on staging goes back to about 7 seconds between two phones in Taiwan, over SYNC-375.1's 5, until #337 is solved another way.
- A room first reached while the hint was deployed started near Singapore and stays there, because a Durable Object does not move once started (ADR-0062). A transfer's room is not reached again once its transfer ends. A group's room is, under the same name, so its messages keep a detour to that room, without the extra hop through a placed Worker. This touches staging only, and only groups whose room was first reached during those hours.
- Wrangler 4.158 sends no placement in an upload when `placement` is missing, and Cloudflare does not document whether it then clears the placement it stored. So after the staging deploy, staging's placement setting in Cloudflare's dashboard is checked and turned off there if it is still on, and a timed transfer, or the deploy's rooms check, shows the detour gone. `cf-placement`'s absence alone proves nothing (ADR-0062).
- `CF-Connecting-IP` behind a forwarded request was never checked, and no longer matters while the Worker is not placed.
