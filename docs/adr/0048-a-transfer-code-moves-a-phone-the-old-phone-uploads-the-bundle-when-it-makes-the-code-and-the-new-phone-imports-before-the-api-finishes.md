# ADR-0048: A transfer code moves a phone: the old phone uploads the bundle when it makes the code, and the new phone imports before the API finishes

- Date: 2026-11-30
- Status: Accepted; parts are superseded by ADR-0051

## Context

ADR-0015 decided what a transfer code is: random bits that derive a token and a bundle key, a bundle of the export file and the group keys that waits on the server in encrypted chunks, a new phone that makes its own identity, and one request that moves the old device's memberships, ends its access and deletes the bundle. It left the details to #145. Since then:

- ADR-0020 and ADR-0025 made the export file a copy of the phone's database that carries the sync state, so a phone that imports its own file goes on syncing from the moment of the export.
- ADR-0042 made an import turn the file's shared ledgers into read-only copies when the file's device ID has no seed on the phone. A transfer is exactly that case, unless it says otherwise.
- ADR-0041 gave a group a state in which it needs a rotation, a roster entry that names nobody, and a read-only copy on a phone that lost access. ADR-0047 gave the API a record of a device that was replaced and a header that tells it so, and left a second value of that header to this issue.
- ADR-0033 lets the daily cleanup delete an event once every member device has it, by the progress the API recorded.
- ADR-0027 and ADR-0016 bind an event's stamp to the device that uploads it, so a phone cannot upload events another device stamped.
- The reviewer of #144 found that a sync round reads the device identity again for its upload, and that an import does not stop a round in flight: a round could download as one device and upload as another.

The owner decided on 2026-11-30, after the measurements below:

- The old phone packs and uploads when it makes the code, as ADR-0015 and the issue say. The alternative was a live hand-over, in which the old phone packs only once the new phone has asked: the data would be as of the moment of the move and nothing would wait on the server, but both phones would have to stay open on the screen and ask the API on a timer, and the new phone would wait for the old one.
- A code is valid for 1 hour, not the 24 hours the issue asked for; ADR-0015 set no time. The two phones are side by side, so an hour is enough to install the app, and a short life keeps small the time in which the old phone records something the bundle does not have.
- A bundle is at most 64 MiB. An export file of 1,000 expenses, written as the screens write them, measured about 0.7 KB an expense for personal ones and about 2.3 KB for a shared ledger of two members, on top of about 0.2 MB. The 16 MiB of a snapshot (ADR-0028) would hold about 7,200 shared expenses, three years of a couple's ledger; 64 MiB holds about 29,000.
- A phone that is in no shared ledger cannot use a transfer code: it moves with Export Data and Import Data, and so never contacts the server.
- The old phone learns that it was replaced the next time it syncs. It does not ask on a timer, and the app gets no button that erases the phone: deleting the app does that.

## Decision

### The code

- A transfer code is 28 characters of Crockford's base32 alphabet (`0123456789ABCDEFGHJKMNPQRSTVWXYZ`), 140 random bits. It is shown in groups of four. Reading one ignores case, spaces and hyphens, and takes `O` as `0` and `I` and `L` as `1`.
- HKDF-SHA-256 over the code's 28 characters gives a 32-byte token and a 32-byte bundle key, under two purposes. The transfer ID is the SHA-256 of the token, and it is all the API stores of the code. The ID is in the path of every transfer request. The token itself is only in the body of the request that finishes the transfer, so no URL and no log holds a value that finishes one.
- The QR code holds `https://<host>/t#<code>`. The fragment never reaches the API. `/t` answers with the download page, and the app's link files gain that path.

### The old phone

- Only a phone that is in a shared ledger can make a code. It first syncs every shared ledger it is in, and makes no code while one of them has an event it has not uploaded. The bundle then holds nothing the new phone would have to upload under the old device's stamps.
- The bundle is the export file, made as Export Data makes it, and every group key the phone holds for each shared ledger it is in. It never holds the seed. Its bytes are cut into chunks of at most 256 KiB, each encrypted with the bundle key and bound to the transfer ID, its position and the chunk count, as a snapshot's chunks are. A transfer has at most 256 chunks.
- Chunk 0 starts the transfer. It names every group the phone is in, with the key epoch and the cursor the bundle was made at. The API refuses it unless those are exactly the groups the device is a member of, each at that epoch and none needing a rotation. A device has one transfer: a new one replaces the one before.
- The code is kept in memory only. It is on the screen until it expires, the phone makes a new one, or the app restarts.

### The new phone

- Confirming a code is the first moment the new phone needs the server, so it registers its device identity then. A phone whose identity lapsed gets a new one first, as it does when it sends a join request (ADR-0047).
- The new phone asks for the transfer and downloads its chunks by the transfer ID. The API answers only while the transfer is complete, not expired, not used, and not stale. A transfer is stale when the old device's groups, or the key epoch of any of them, are no longer what chunk 0 named, or one of them needs a rotation: ADR-0015's rule that a group that rotated since refuses the whole transfer.
- The bundle is checked as an import checks a file, and the same confirmation is shown. A phone that is in a shared ledger of its own must leave it first.
- On Replace, the phone first stores the group keys and the token in the secure store. Then one transaction replaces all local data with the file's, with three differences from an import: the device identity stays the new phone's, each shared ledger the old phone was in is recorded under the new device ID as waiting to finish the transfer, and the join requests in the file are dropped, since they belong to the old device. The same transaction writes, for each of those ledgers, the event that finishes the transfer: a roster entry for the new device that names the member the old device stood for. It leaves the old device's entry as it is.
- Then the phone sends the request that finishes the transfer, signed by the new device, with the token and each ledger's epoch and events. In one transaction the API stores the events, makes the new device a member device of every group in place of the old one, with the bundle's cursor as its progress, records that each group needs a rotation, records that the old device was replaced by a transfer, deletes the bundle and marks the transfer used. It refuses the whole request when the transfer is stale.
- The same device sending the same token again gets the same answer, so a lost answer is safe to repeat. For this the API keeps a used transfer's ID, its new device ID, and the IDs and sequences of the events it stored, for as long as the new device is a member device of one of the transfer's groups. No time limit ends it: a phone that was told "no such transfer" after its transfer had succeeded would turn into read-only copies the ledgers the API has it in, and a device the API counts as a member cannot ask to join again.
- A ledger that waits to finish the transfer neither downloads nor uploads. Syncing it sends the finish request first, so the sync at app open completes a transfer that was cut off. Leaving such a ledger sends no leave request until the transfer is finished: the API may or may not have the phone as a member yet, and a leave that reached it either way would set this ledger apart from the others of the same transfer, whose finish request would then be refused. When the API refuses the request for good, those ledgers become read-only copies, the old phone keeps its access, and the user makes a new code.
- The import comes before the finish request because the other order has a moment in which the API has moved the membership and deleted the bundle while the new phone may not have stored the data: then no phone holds the data, the keys and the access together.

### After the transfer

- The group needs a rotation, as after a leave. The new phone is a member device that stayed, so it rotates the key itself once it has caught up, or another member's phone does. The new device's roster event was stored with the transfer, so any phone that rotates knows the new device.
- The phone that rotates changes the old device's roster entry to name nobody, as it does for a device that left (ADR-0041), in an event under the new key. The finish request does not carry that event, as ADR-0015 had it, because a rotation with no event tells no other phone that the key changed: a phone learns of a new key from an event it cannot open, and one that never learned would be refused when it made a transfer code of its own.
- A phone that makes a code first syncs, and that sync fetches a key it lacks, because chunk 0 must name each group's current epoch.
- The old device's uploads and downloads are refused as not a member, with the header `x-replaced: transfer`. Its copy says that the group was moved to another phone. Its personal ledger is untouched.

### What the API keeps

- An unused transfer's cursors count as a member device's progress in the cleanup, so the events after the bundle stay until the new phone has them.
- The bundle is deleted by the request that finishes the transfer. A transfer that was never used is deleted by the first cleanup after it expires, and at once when its device starts another.
- A device that got "no such transfer" 10 times within an hour is refused further transfer requests until the oldest of those is an hour old.

### A sync in flight

- The downloads and uploads of a sync round are made as the device, and for the ledger, that the round read when it began. When the local data has been replaced since, by an import or a transfer, the round ends: it starts no further download, uploads none of the events the replacement brought in, writes nothing of a page, a confirmation or a refusal that arrives late, and does not make the ledger a read-only copy. The next round reads the new data.
- The rule stops at downloads and uploads. A snapshot being fetched, keys being fetched, a rotation, a snapshot being uploaded for another device, or a revocation of invites that is under way when the data is replaced runs to its end, and the round ends after it. A key is the group's whichever data the phone holds, and a snapshot is merged only into a ledger whose cursor is behind it, so neither is wrong for the data it lands in. Binding them to the round would pass it through every request and write of the two modules that removal and approval also use, for a case that only an import during one of those requests reaches: a new phone is in no shared ledger before a transfer replaces its data.

## Consequences

- Personal expenses recorded on the old phone after the code was made are not in the bundle. The screen says so, and the code lasts an hour.
- A shared-ledger change that the old phone records offline after the code was made, and has not uploaded when the transfer finishes, stays in the old phone's read-only copy. The banner counts it.
- Between the import and the finish request the new phone shows the shared ledgers but does not sync them. When the request is refused for good, the new phone holds the moved data with read-only copies, and the move is done again from the old phone.
- A new phone whose finish request succeeded while its answer was lost learns so whenever it next asks, however long after. By then the cleanup may have deleted events it never downloaded, and it catches up as a phone that fell behind does (ADR-0033). A used transfer's record stays as long as its new device is in one of its groups: a row with an ID, two device IDs, a time, and the groups with their event IDs.
- The finish request is refused once the code has expired, so a move that was cut off after the import has to finish within the code's hour or be done again from the old phone.
- A pending join request stays with the old phone, which can still be approved under its own identity.
- The code is not stored, so restarting the app on the old phone means making a new code.
- There is no way to cancel a code other than making a new one, which replaces it.
- A bundle larger than 64 MiB cannot be moved with a code. Raising the limit needs nothing else; compressing the bundle before encryption (the measured files shrink to between 15% and 27%) needs a new format version.
- A transfer of the largest size is 256 uploads, over four minutes at 60 requests a minute. An ordinary phone's is about ten.
- The API stores, for up to an hour and a day, an encrypted copy of a phone's whole data. The key is derived from the code, which the API never receives.
- The limit on guesses guards IDs of 256 bits, so it does little: the issue asks for it, and it costs one counter.
- ADR-0028's 16 MiB does not apply to a transfer.
- ADR-0015 said that reading the API's database lets nobody fetch the bundle. That no longer holds: the transfer ID in each path is the hash the database stores, so whoever reads the database can ask for the chunks. They are the ciphertext the database already holds, and the bundle key and the token are still nowhere in it, so such a reader can neither open the bundle nor finish the transfer. This ADR supersedes that sentence of ADR-0015, and its statement that the finish request carries the events that replace the old device's roster entry.
- A transfer of many chunks takes minutes, and a phone whose screen locks meanwhile starts it over. The app does not keep the screen awake for it; an ordinary phone's transfer is a few requests.
