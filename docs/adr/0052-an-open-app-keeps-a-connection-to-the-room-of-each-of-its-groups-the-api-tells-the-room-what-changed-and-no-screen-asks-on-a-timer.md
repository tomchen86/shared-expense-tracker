# ADR-0052: An open app keeps a connection to the room of each of its groups, the API tells the room what changed, and no screen asks on a timer

- Date: 2026-12-05
- Status: Accepted

## Context

A phone learns of other phones' changes when it syncs, and ADR-0027 has it sync when the app opens and after a save, with nothing that repeats. The cloud sharing proposal (2026-11-01) meant a silent push to do the rest (#152) and left a real-time connection for later. ADR-0046 then put two screens on a timer, the ones on which two people wait for each other while a phone joins, and read the proposal's "no polling" as a rule about syncing a ledger only. ADR-0050 gave the API rooms that pass messages between open connections, and left to #277 a room for each group, its messages, and what replaces ADR-0046's timers.

What the owner decided, with a session each time:

- On 2026-12-01: a connection is a doorbell. It says only that something changed, and the phone fetches with the requests it already has, so encryption, the merge rules and their tests stay as they are. Each group has a room. Push is kept for notifications a person sees (#153); waking a closed app to sync is not built, and #152 is closed.
- On 2026-12-05, to the three questions the spec author put to them: the timers of ADR-0046 go, with no timer kept as a fallback; six moments beyond new events and join requests also tell a room (a device that starts to wait for a snapshot, a snapshot that is complete, a removal, a takeover or a finished transfer told to the device that is out before its connection closes, a device that leaves, an invite that is revoked, and an invite's card that is replaced); and the sync that opens the app waits for the connection, for at most 2 seconds.

What earlier decisions hand to this one:

- ADR-0050: "ADR-0046's timers stand until #277 replaces them", and "#277 gives a group a room that tells open apps to sync. It decides its own messages and what replaces ADR-0046's timers."
- ADR-0027, ADR-0034, ADR-0045 and ADR-0046 each leave something to #152's push: a phone left open in front that receives nothing, a phone that is behind and waits until a phone that keeps up next syncs, syncs with the app not in front, and what a push would do for the two waiting screens.

What was read, and not measured on this project's account or on a phone:

- Cloudflare's documentation, read on 2026-12-04. The Free plan allows 100,000 Durable Object requests and 13,000 GB-s of duration a day, and past either, operations of that kind fail until 00:00 UTC. Duration is billed at 128 MB while an object is in memory. An object that only holds connections accepted through the Hibernation API hibernates after 10 seconds without an event, and is billed nothing while it hibernates. A connection is one request. A text that `setWebSocketAutoResponse` answers does not wake the object and bills no duration; whether it counts as a request is not stated.
- By that arithmetic a wake of a room costs about 1.28 GB-s (10 seconds at 128 MB), so the Free plan allows about 10,000 wakes a day: duration runs out long before requests do. A room wakes for each connection, for each time the API tells it something, and perhaps for each close. Two people with one shared group, eight openings of the app each and six expenses a day, are 22 to 38 wakes: the allowance carries a few hundred such pairs a day.
- React Native 0.88.1's WebSocket, in its source: the Android client sets a connect timeout of 10 seconds and no read timeout, and the app is not shown a protocol-level pong on either platform.
- The `deploy` run of 2026-12-04 on staging (`check:rooms`): one signed upgrade took about 3 seconds from GitHub's runner, most of it the checks of a signed request against the database. Nobody has measured it from a phone.

Also considered:

- Keeping ADR-0046's timers while a screen's connection is down, or always: nothing would be deleted, and the two requirements would each gain a condition. A phone knows when it is not connected, tries again by itself, and catches up the moment it is; what is left is a phone that can never connect, which is back to what the owner saw on 2026-11-24. The timers are in git if real phones show that this happens.
- A room for each device, so that a phone keeps one connection: a device with a request would need no way in of its own, but one upload would wake up to nineteen rooms, each billed its 10 seconds.
- Sending the events themselves through the room: a download less for each notice, and a second way for a level-2 area to deliver events, with its own order, acknowledgements and cursors.
- A ticket that a sync's answer hands out, in place of a signed upgrade: no database work to connect. A phone that opens would still have to download once more after it connects to miss nothing, so nothing is saved there, and the API would hold one more secret.
- Syncing when the app opens, as before, and again when the connection opens: nothing waits, and every opening of the app costs a second download for each shared group.
- Telling every device with a request of every change to the group's requests: each would ask about a request of its own that had not changed.
- Closing a connection only in the request that takes its device out: a device taken out by anything that is no request, or whose close did not reach the room, would go on being told.
- Connecting the ledgers of an imported file as soon as the import is done: the sync of a connection that opens would make the import contact a server, which it promises not to (BACKUP-11.2). Keeping the connections of the ledgers that were there and opening none for the others would leave a phone live for some ledgers of the file and not for the rest.
- Giving the cleanup the rooms, so that it can close a connection or tell a device with a request that its invite expired: the cleanup is a function of the database and the time (ADR-0033), and it would gain a path that exists on Workers only.
- Protocol-level pings in place of a text: the app cannot see the answer, so it could not tell a dead connection.

## Decision

### Rooms and connections

- Each group has a room (ADR-0050), named by its group ID. A phone connects to it with a signed upgrade, as ADR-0050 has every connection made: a member device on `GET /groups/<group ID>/socket`, and a device that has a request under the group's valid invite on `GET /invites/<code>/socket`, which is how a phone that is not a member yet learns what became of its request. The route decides who may connect; a refused upgrade gets the refusal's status and body.
- A device has one connection in a room: a new one closes the one it had, because a phone's side can be gone long before the room knows.
- A phone sends nothing but the text `ping`, which the room answers `pong`. Any other message closes that connection. The room passes nothing from one phone to another, keeps no notice for a device that connects later, stores nothing, and asks the database nothing for a connection, a ping or a close.
- A notice is one text message that says which kind of thing changed, and nothing of what, who or how many: `{"type":"ledger"}` for what a sync of the group brings, `{"type":"requests"}` for its join requests. `packages/domain` writes and reads both, and the two paths.

### When the API tells a room

- After a request has stored what it stores, never for a request it refuses, and never the device that sent the request. The answer to the request is the same whether or not anyone is connected, and whether or not the room could be told.
- `ledger`, to the group's other member devices: new events, whichever request stored them (an upload, an approval, a takeover, a rotation, a finished transfer); a device that leaves a group that goes on; a device that starts to wait for a snapshot, once and not each time it is told again, and once more when it asks after the API has stopped listing it for the others, over 30 days after it was last told to wait. To one device: the device a snapshot is for, when the snapshot becomes complete; and a device that a rotation, a takeover or a finished transfer takes out of the group, before its connection is closed, so that its phone syncs and learns at once that it is out.
- `requests`, to the group's member devices: a request stored, replaced, cancelled, rejected or approved, and an invite revoked. To a device with a request: its own request rejected or approved, its invite revoked or its group deleted, each before its connection is closed; and its invite's card replaced, which leaves it connected.
- A connection is closed when the request that ends its right to be there is done: the device is no member device any more, or it has no request under the invite any more.
- Beside that, the API never sends a notice to a member connection whose device is no member device at that moment, however that came about: when the room is told to notify the group's member devices, such a connection gets nothing and is closed. So a device that stopped being a member device without a request, or whose close never reached the room, is told nothing afterwards.
- The cleanup tells no room anything: it is not a request.

### The phone

- While the app is in the foreground it keeps a connection for each shared ledger it holds, archived ones too, and for each request of its own that waits for approval or has to be chosen again. It closes them when the app goes to the background, and holds none for a read-only copy, in a build that names no API, or once its authorization has lapsed. A secure store that cannot be read for the moment is an attempt that failed, tried again like any other. Nothing on a screen says whether it is connected.
- When all of the phone's data is replaced, by an import or by the data of a move, the phone closes every connection and opens none for the ledgers and requests the data holds at that moment until the app is next opened. An import contacts no server and syncs nothing by itself, and a connection that opens starts a sync; so the ledgers of a file get their connection when they get their sync, at the next opening of the app. What its user does afterwards is not the import: a group that becomes a shared ledger after it, and a request sent after it, get their connection then, as at any other time, because sharing a group, joining one and sending a request each send the API a request already. A ledger that waits to finish a move has no connection, because the API does not count the phone among the group's member devices until the transfer is finished; it gets one the moment the API says it is.
- Each time a ledger's connection opens, the phone syncs that ledger once. The sync that opens the app (ADR-0027) is that sync: it starts when the first attempt after the app opened is taken or fails, and after 2 seconds at the latest. Connecting first and downloading second leaves no moment in which a change is neither in the download nor announced.
- A `ledger` notice starts a sync of that ledger, and a `requests` notice a list of its requests; on a request's connection, a `requests` notice and each opening of the connection start the question about that request. A phone starts at most one of each every 5 seconds for one ledger or request, so that another phone's activity cannot use up its 60 requests a minute; a sync that is running, a list or a question that is under way, is followed by one more. What waits out those 5 seconds starts when they are up whether or not the connection is still there: the room closes a connection right after the notices that matter most, a removal and an approval, and a wait that ended with the connection would leave that phone knowing nothing. Going to the background drops what waits, and the connection that opens on coming back does its work.
- A connection that cannot be made or is lost is tried again after 1, 5 and 15 seconds, and then every 60; a connection that lasted 60 seconds starts the count again. An attempt with no answer is given up after 10 seconds. The phone sends `ping` every 30 seconds and takes a connection for lost when no `pong` comes within 10. It says nothing to its user about any of it.
- The app's entry point for this is in the sharing capability, because a notice leads to a sync, a list or a question.

### What this replaces

- ADR-0046's two timers, their intervals, and its rule that a request which syncs no ledger may be sent on a timer where a requirement says so. No screen asks the API on a timer. What a phone does on a timer is try a connection again and ping; SHARING-290.2 and SHARING-291.1 are removed.
- ADR-0027's "Nothing else starts one, and nothing repeats one", and its consequence that a sync that fails is not tried again until the next start: a connection that opens and a notice start a sync too, and SYNC-89.4 lists every start. No timer starts a sync, and a failed sync is still not repeated on a timer.
- The proposal's sentences on polling, on the silent push and on a real-time connection were overtaken by the owner's decisions of 2026-12-01 (ADR-0050, #150); the proposal is not edited.

### Tests and checks

- The API's acceptance tests open real connections to the Node entry file. The screen tests replace `WebSocket`; unless a test starts them the API there has no room, so every upgrade is refused and no test reaches the network. The phone's tests against the real API use Node's own WebSocket.
- `check:rooms` (ADR-0050, `AGENTS.md` rule 9) gains the scenarios of a group's room. The room is the Durable Object class that is there, found by another name, so the Workers configuration does not change.

## Consequences

- With the app open, another phone's expense, a join request, an approval or a refusal shows within the time of one request, on whatever screen is open. A phone that is removed, taken over or moved away from shows its read-only copy at once.
- A change saved offline now goes up when the connection comes back, within a minute of the network returning, where it waited for the next opening or the next save.
- With the app closed or in the background a phone learns nothing until it is opened, as before. #153's notifications are the only thing that reaches it then.
- Every opening of the app costs one more signed request for each shared ledger, the upgrade: about twice the database work that the sync of an opening took for a ledger with no invite, by the count ADR-0046 made. The Free plan's limit on database queries is reached at about half as many openings a day.
- The room's allowance is the Free plan's 13,000 GB-s, by the arithmetic above a few hundred active pairs a day. When it is used up, upgrades and notices fail until 00:00 UTC: phones sync when they open, save and are pulled down, as before, and nothing is live. Nobody has measured a wake, an idle connection or a close on this project's account. It has to be measured on staging, and the plan decided, before the app is released beyond the owner's own phones.
- There is no fallback when a phone cannot connect at all, on a network that lets HTTPS through and not a WebSocket, or while the allowance is used up: the two waiting screens then stand still until the app or the screen is opened again, as before ADR-0046. SYNC-375.1 is the hand check with real phones that would show it.
- A phone that cannot connect tries once a minute, for each shared ledger and each request that waits, on whatever screen is open, for as long as the app is in front. Each try is a signed request: the API checks it against the database as it checked each request of ADR-0046's timers, and it counts among the device's 60 requests a minute. Those timers asked every 3 or 30 seconds, on two screens; this asks less often, and on every screen. It is the state of every open app while the allowance is used up, and of a phone on a network that blocks WebSocket. A ledger that waits to finish a move is not in it: the phone does not try for one.
- An import ends what was live: after it nothing arrives by itself until the app is next opened, for the ledgers that were there before as for the ones the file brought. A group shared or joined after it, and a request sent after it, are live from then on, so for that while a phone is live for some of its ledgers and not for others.
- A request that tells a room answers once the room was told: its time includes that call, and it wakes the room's object when nobody is connected. Nobody has measured either on Workers.
- The member devices a notice is for are the ones its request read. A device approved in between, and already connected, can be closed with no notice once; it connects again a second later and syncs, so it loses nothing.
- A notice can be lost: the room is told after the request is stored, and a failure to tell it is not tried again. The next notice, the next connection or the next opening of the app makes up for it, because every notice means "fetch", not "here is one change".
- A device that stops being a member device without a request stays connected until the room is next told to notify the group's member devices, and receives nothing meanwhile. The one such device today is the one the cleanup takes out as if it had left, because it was approved and has not downloaded a page for 30 days (ADR-0049): the cleanup tells no room, so the devices that stay are not told either, and learn at their next sync that the group needs a new key, as they did before this decision. Such a phone has not joined, so it holds no ledger and the app keeps no connection for it; only something other than the app would.
- An invite that expires closes no connection: nothing happens at the API at that moment. The phone's next question finds no invite and closes its own.
- When a device starts to wait for a snapshot, every connected device that keeps up syncs at once and uploads a snapshot for it; the later first chunk replaces the others (ADR-0028). Nothing is wrong afterwards, and the uploads but one are wasted. It takes a phone that was away for more than 30 days.
- A device with a request is in the room of a group it is not a member of. It is sent notices about requests only, and a member device's notices never reach it.
- A phone that waits for approval joins the moment it is approved, on whatever screen it is. #281 found that a phone showing a QR code for a move can then join a group and replace it; that is now seconds away where it took reopening the app, and #281 has to settle it before this reaches testers.
- React Native's WebSocket has still not carried a signed upgrade on a real phone in this project (ADR-0050); SHARING-361.2 and SYNC-375.1 are where it shows.
- The implementation changes the Workers entry file, which gives the app its rooms, so rule 9's check against the real Hyperdrive is due before it merges. It adds paths to offline sync, which get branch coverage thresholds as they are added (rule 8), and deletes the file that held ADR-0046's timers together with its threshold.
- The numbers here (2 seconds, 5 seconds, the retry steps, 60 seconds, 10 seconds, 30 seconds) are the spec author's. Changing one changes a requirement and the tests on both sides of it, and nothing stored.
