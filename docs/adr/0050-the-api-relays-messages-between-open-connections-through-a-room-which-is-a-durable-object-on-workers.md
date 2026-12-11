# ADR-0050: The API relays messages between open connections through a room, which is a Durable Object on Workers

- Date: 2026-12-02
- Status: Accepted; parts are superseded by ADR-0064

## Context

ADR-0007 has the API's code run unchanged on Node and on Cloudflare Workers: only one entry file per runtime may use what exists on just one of them, and the tests run on Node. On Workers each request runs on its own, so two connections cannot reach each other without something that both are routed to. Cloudflare's answer is a Durable Object: one object for a name, wherever the requests arrive.

Three decisions took that as a fixed condition, each building on the one before:

- The cloud sharing proposal (2026-11-01) left a real-time connection out of the phase: "即時連線（WebSocket）：等真的有人覺得同步太慢再考慮".
- ADR-0046 rejected a connection the API keeps open in one line, because on Workers it needs a Durable Object, which the Node entry file cannot run, and put two screens on a timer.
- ADR-0048 rejected a live hand-over of a phone's data because both phones would have had to ask the API on a timer, and stored the bundle on the server.

On 2026-12-01 the owner went back over the three with a session and decided:

- The API stays on Cloudflare Workers and PostgreSQL, and gains a thin layer of Durable Objects that only pass messages on. No data moves into a Durable Object, and the API does not become a server that keeps running: the platform, not the project, keeps the service available, and a server that keeps running needs two instances for that and then something that connects them.
- Moving a phone is the first use (#276, ADR-0051). Telling an open app that something changed is the second (#277), after it.

What was read and measured before this was written:

- Cloudflare's documentation, read on 2026-12-01 and 2026-12-02: the Free plan has Durable Objects only with the SQLite storage backend; an object that only holds idle connections accepted through the Hibernation API is billed no duration; opening a connection is one request, incoming messages count as one request for every 20, and outgoing messages are not counted; a Worker receives messages of up to 32 MiB; `wrangler dev --remote` runs a Durable Object binding locally, so a checkout's object runs on Cloudflare only once it is deployed; a code update leaves connections accepted through the Hibernation API open unless the update is forced. The documentation states no CPU limit for one message on the Free plan, and says nothing about a sender that is faster than its receiver.
- A prototype of a room, an object that forwards each message to the other connection, on a local `workerd` (2026-12-01, process CPU on an Apple Silicon Mac): forwarding a 256 KiB message cost about 0.4 ms, and about 4.7 ms when the receiver had negotiated `permessage-deflate`. The object applies no backpressure: 64 MiB sent without waiting went into its memory within 64 ms and stayed until the receiver left. With the sender waiting for the receiver's acknowledgement of each message, the object's memory did not grow.
- The same prototype deployed to Cloudflare as a Worker of its own (2026-12-01, with the owner's one-time permission to use the owner's Wrangler profile, deleted afterwards): six runs of up to 160 MiB. With the compatibility flag `no_web_socket_compression`, no compression was negotiated for a client that offered it; the local `workerd` had negotiated it despite the flag. `wrangler tail` recorded 269 of about 4,200 forwarded messages, all with the outcome `ok`, 268 with 0 ms of CPU and one with 3 ms. 163.8 MB queued in one object raised no error, once. 64 MiB took 26.9 s with an acknowledgement for each 256 KiB message and 13.8 s without, from Australia with both ends on one machine.
- React Native 0.88.1's WebSocket, read in its source and not run on a phone: both platforms put the headers given to `new WebSocket(url, protocols, { headers })` on the upgrade request, and binary messages work. Android's client always offers `permessage-deflate`. When an upgrade is refused, the app learns only that it failed, not the status or the body.
- `@hono/node-server`, which the Node entry file uses, can take a WebSocket upgrade with the `ws` package.

Also considered:

- A server that keeps running, with the connections in its memory: one instance does it, but the owner chose Workers so that the platform keeps the API available (ADR-0007), and two instances need a broker between them.
- Moving a group's events into a Durable Object with its own storage: a second database with its own cleanup, backup and checks, for what PostgreSQL already does.
- Holding a request open until something changes: on Workers the API would ask the database in a loop, as ADR-0046 said.
- Keeping the tests on Node and leaving the room untested there: every requirement about a room would then be checked only on Cloudflare.

## Decision

- The API takes a WebSocket connection only on a route that a requirement names. The upgrade request is a signed request like any other (ADR-0022): the checks run before routing, and the route then decides whether this device may connect.
- A room has a name and passes messages between the connections that were handed to it. It keeps no message once it has passed it on, writes nothing to the database, and is gone when its connections are. What a room does with a message, how many connections it takes and what it refuses is set by the requirements of the feature that uses it.
- The entry file gives the app its rooms, as it gives it the time and the caller's address (ADR-0022). On Workers a room is a Durable Object of one class, found by the room's name, that accepts its connections through the Hibernation API and stores nothing; what it must remember about a connection across hibernation is kept as that connection's attachment. On Node a room is an object in the process with the same behaviour. All other code of the API asks for "the room named X" and hands it the request. This widens ADR-0007's one entry file per runtime to that file and the room it imports; `pnpm lint` allows runtime-specific APIs in those files only.
- The acceptance tests open real connections to the Node entry file, so they check the routes and the Node room. Two checks cover the Durable Object, and `AGENTS.md`'s rule 9 gains them:
  - `pnpm --filter api check:rooms local` runs the room's scenarios against the checkout's Worker in Wrangler's local runtime, with no Cloudflare account. CI runs it on every pull request that changes the API.
  - `pnpm --filter api check:rooms <environment>` runs them against that environment's deployed API as two phones of its own, the largest transfer among them. It has no connection to that environment's database, so each run leaves two registered devices, their device IDs and public keys, which no request deletes and the cleanup keeps (SYNC-141.4), and one transfer that nobody approved, which the cleanup deletes once it has expired (SYNC-321.2); `local` deletes from its database what its phones stored. The `deploy` workflow runs it after every deploy, on staging first: each deploy uploads the whole Worker, the room and the checks in front of it included. It needs no Cloudflare credentials.
- The API negotiates no compression on a connection: what a room carries is ciphertext. On Workers that is the compatibility flag `no_web_socket_compression`.
- A room bounds what it can hold in memory by rule, not by the size of a phone's data: a feature's requirements limit the size and number of messages and how many may wait for the receiver.
- A connection can close at any time: a phone loses its network, an app goes to the background, a deploy replaces the object. A feature treats that as an ordinary end, with nothing stored that a retry would miss.
- This supersedes the line of ADR-0046's "Also considered" that rules out a connection the API keeps open, and ADR-0007's limit of runtime-specific code to one file per runtime. ADR-0046's timers stand until #277 replaces them. The proposal's sentence about a real-time connection is overtaken by the owner's decision above.

## Consequences

- Each environment's Workers configuration gains a Durable Object binding and a migration that creates the class with SQLite storage, so the change that adds them runs rule 9. The Free plan's daily allowance of requests is now shared with the rooms: a connection costs a request, and a transfer of the largest size about 26 more.
- A Durable Object's code can only be seen running on Cloudflare after it is deployed. Before a merge it is checked in the local runtime, which differed from Cloudflare in two things on 2026-12-01: it negotiated compression despite the flag, and it has no `bufferedAmount` on a connection. A room's rules must not depend on either.
- What the Free plan allows one message in CPU time is not written down. The measured cost of forwarding is far below the 10 ms a request gets, and a transfer's chunks are no larger than the ones measured.
- Memory beyond one isolate's 128 MB was reached once without an error. Nothing relies on that: a room holds at most what its rules allow.
- React Native's WebSocket has not carried a signed upgrade or a binary message on a real iPhone or Android phone in this project. The hand check of the first feature that uses a room is where that shows (ADR-0051).
- A phone is not told why an upgrade was refused. A feature that needs the reason, or the API's time, or the wait after too many requests, sends an ordinary signed request first.
- The limit of 60 requests a minute for a device counts an upgrade once and no message after it. A room's own rules are what limit messages.
- Running the Node entry file as more than one process would put two connections of a room in different processes. Moving off Workers to one process works as it is; to several, it needs a broker.
- The API can be reached from a local build without Cloudflare: `pnpm --filter api dev` has rooms too.
- The devices that `check:rooms <environment>` registers add up with the number of deploys: two for each, in that environment's database for good, and each deploy sends the largest transfer through the room once.
- #277 gives a group a room that tells open apps to sync. It decides its own messages and what replaces ADR-0046's timers.
