# ADR-0051: A new phone shows a QR code, the old phone scans it in the app, and the bundle is relayed without being stored

- Date: 2026-12-02
- Status: Accepted

## Context

ADR-0048 moved a phone with a transfer code: the old phone made a code, packed and uploaded its data, and the new phone typed or scanned the code, downloaded, imported and asked the API to finish. It was merged on 2026-12-01 and has not been released to anyone. That design leaves three things as they are not wanted:

- Whoever gets the code within its hour can take the data and the member's place: the code derives the key and the token.
- The API stores an encrypted copy of a phone's whole data for up to an hour and a day, with its limits, its expiry and its cleanup.
- The data is as of the moment the code was made, not of the move.

ADR-0048 weighed a live hand-over and rejected it, but the one it weighed had the new phone ask and both phones wait on a timer. On 2026-12-01 the owner decided on another: the new phone shows a QR code, the old phone scans it, and the data goes through the API to the new phone at once, stored nowhere on the way. The scan is itself the notice that the old phone needs, and ADR-0050 gives the API a room that passes messages between two open connections.

Looking again, before the spec, at who can start a move and what each step gives away:

- The phone that scans is the one that hands over its data and its place. If the QR code were a link that the system camera opens, as an invite's is (ADR-0023), a move would start with a link, and anyone can send a link. A transfer code had no such way in: the old phone's user made it in Settings.
- The QR code holds no secret, so whoever sees it can take nothing, but can connect as an old phone and send data of its own. A user who then confirmed would find the new phone inside that person's ledgers.
- A short code typed on the new phone does not hold against a phone that poses as the new one: that phone has the shared secret and can try every code. Typed on the old phone, it has to come from the new phone's screen.
- An approval that the API records for the old phone lets the new phone finish, with or without the data. So the old phone may send it only once its user has agreed.

The owner decided on 2026-12-02, with the reasons above and after asking why the app should have a scanner ("先都照你的", for now):

1. The old phone scans in the app. The app takes no link for a move, and `/t` is gone. The milestone's "the app has no scanner" stays for invites, where a member still has to approve.
2. After the scan the new phone shows six digits, and the move starts once they are typed on the old phone.
3. When the camera cannot be used, the new phone shares the QR code's text and the old phone pastes it.
4. A QR code is shown for 10 minutes.
5. The new phone has an hour from the old phone's approval to finish, the hour a transfer code had.
6. Both phones keep their screens on while a QR code is shown and while data moves. ADR-0048 kept no screen on.
7. A bundle is still at most 64 MiB.
8. Both phones show progress, and the old phone is told at once when the move is done.
9. Two of the four rare cases that the review of ADR-0048's implementation left in #274 are settled here; the other two were about a link arriving and no longer exist.

Kept without asking: a phone that is in no shared ledger moves with Export Data and Import Data and never contacts the server (the owner, 2026-11-30); a new phone shows a QR code only when its user asks, because showing one registers the device; and the old phone sends one chunk at a time.

Also considered:

- The system camera and a link, with a confirmation and the six digits: no new package and no permission, and close to as safe. A move would still begin outside the app, and the link brings back the cases of a link that arrives while a form is open, during an export, or in a browser.
- The system camera and a link that only works for a few minutes after a button on the old phone: no package either, but the user leaves the app to scan, and one more tap talks a user past it.
- Both phones showing the same digits and the user pressing "they match": a check that can be confirmed without looking, and one that needs a commitment before the digits are derived, or a member of the same group can search for a key that gives the same digits.
- The six digits shown on the old phone and typed on the new: it stops data being planted, and does nothing against a phone that poses as the new one.
- No digits: the summary before Replace would be all that tells a user whose data arrived.
- Letting several chunks go unacknowledged: 64 MiB took 13.8 s that way and 26.9 s one at a time (ADR-0050). An ordinary phone's bundle is one to ten chunks.
- Storing the bundle after all, with the new phone asking on a timer: the fallback the owner set on 2026-12-01 in case a room could not carry a transfer. The measurements in ADR-0050 did not call for it.
- A token inside the encrypted bundle that the finish request must present: it would prove the new phone had opened the bundle. A phone that poses as the new one opens it anyway once the user has agreed, and an honest one gains nothing.

## Decision

### The QR code

- A phone that is in no shared ledger can receive a move. When its user asks for a QR code, it makes sure it has a device identity and is registered, draws a move ID of 32 random bytes, tells the API that it opens this move, and connects to the move's room as its receiver. A phone whose identity lapsed gets a new one first (ADR-0047).
- The QR code is the text `semove1-<move ID>-<the phone's box public key>`, both in lowercase hexadecimal. It is not a link and nothing in it is secret. The same text is what the phone shares when the camera cannot be used.
- The API refuses to start anything on a move 10 minutes after it was opened unless an old phone has approved it by then. The new phone stops showing the code then, unless it has already opened the old phone's box. The code is kept in memory only.

### The old phone

- Only a phone that is in a shared ledger can send a move. Its user starts in Settings: the app's scanner reads the code, or the user pastes it. The app asks for the camera then, and never takes a move from a link.
- The old phone first syncs every shared ledger it is in and makes the bundle, and makes none while one of them has an event it has not uploaded, as before (ADR-0048). When the bundle would hold such an event, the phone syncs and tries once more before it tells the user: a sync can itself write an event. The bundle and its chunks are ADR-0048's, bound to the move ID, their position and their count. Nothing has left the phone yet.
- With the bundle ready, the old phone connects to the move's room as its sender and sends its box public key. Any registered device other than the one that opened the move may be the sender, one at a time: the code is what lets it in.
- The new phone then draws six digits, each value as likely as any other, and shows them. The user types them on the old phone and presses the button that moves the phone. That press is the user's agreement; nothing before it gives anything away.
- The old phone then puts a fresh 32-byte bundle key in a box for the new phone's key (ADR-0015), with the six digits in the box's salt and the move ID in its context, and sends it. The new phone opens it with its own digits. If it cannot, it says so and the user types again; after five boxes it could not open, it ends the move. So a sender that does not know what the new phone's screen shows has five tries in a million.
- Once the new phone says it is ready, the old phone sends the API its approval: the groups it is in, each with the key epoch and the cursor the bundle was made at. The API refuses it unless those are exactly the groups the device is a member of, each at that epoch and none needing a rotation, and unless no other device has approved this move. A device has one approval that is not used: a new one replaces the one before. When the approval is refused as stale, the phone syncs, makes the bundle again and tries once more before it tells the user: the first sync may have been the one that learned of a rotation.
- It then sends the chunk count and the chunks, each encrypted with the bundle key, each after the new phone has acknowledged the one before.

### The room

- The room of a move takes one receiver, which is the device that opened the move, and one sender. It passes each message from one to the other as it is, and reads none.
- It passes a chunk on only when the receiver has sent a message since the last chunk, so at most one chunk waits in it. It ends both connections when a message is larger than a chunk may be, when either side has sent more messages than a move of the largest size needs, or when the receiver sends a chunk. When one connection closes, it closes the other.
- The API stores nothing of what a room carries.

### The new phone

- The new phone opens each chunk as it arrives and acknowledges it. With the last one it checks the bundle as an import checks a file and shows the same confirmation. A phone that is in a shared ledger cannot receive a move, since it has no QR code to show.
- On Replace, the phone stores the group keys and then replaces its data in one transaction, with ADR-0048's three differences from an import. The move ID is recorded with the ledgers that wait to finish, in the database, not in the secure store: nothing about it is secret.
- The finish request is signed by the new device and carries each ledger's events. The API does what ADR-0048 has it do, in one transaction, when the request comes from the device that opened the move, an old phone has approved it within the last hour, and the approval is not stale. Sending it again gets the same answer.
- When the API has answered, the new phone tells the old one through the room. The old phone then syncs, which is where it learns that it was replaced (ADR-0047), and tells its user.

### When something stops

- Either user can cancel until the data is replaced, and a phone that cannot go on tells the other one through the room before it closes. A connection that closes without that is a lost connection. In every case nothing has been stored anywhere: the old phone keeps its data and its access, the new phone's data is unchanged, and the move starts again from a new QR code.
- Once every chunk has arrived, the new phone needs the old one no more: a connection lost after that changes nothing for it.
- A phone gives up a request of the move, and a wait for the other phone's automatic answer, after 60 seconds.
- Both phones keep the screen on from the QR code or the scan until the move ends.

### What stays from ADR-0048, and what goes

- Stays: what a bundle holds and how it is cut and encrypted; the import and its differences; the event that finishes a move; that the import comes before the finish request; a ledger that waits to finish; the rotation after a move and who writes the old device's roster entry; `x-replaced: transfer`; the rule for a sync in flight; that an unused approval's cursors count as a member device's progress in the cleanup; the record of a finished move.
- Goes: the transfer code, its token and its key; the upload when the code is made; the stored bundle, its expiry and its cleanup; asking for a transfer and downloading it; the limit on guesses; the link and its page. This ADR supersedes those parts of ADR-0048, and the sentences of ADR-0015 that describe a transfer code and a bundle that waits on the server.

## Consequences

- Seeing the QR code gives nothing: the bundle opens only with the new phone's key, and only the new device can finish. What it allows is taking the sender's place in the room, which stops that move until a new code is shown.
- A person can still be talked into moving their phone to someone else's: open Settings, scan or paste that person's code, type that person's digits. That is as many steps as reading out a transfer code was. The app cannot tell a user's own new phone from another phone.
- The app asks for the camera, its first permission, and gains two packages: `expo-camera` for the scanner and `expo-keep-awake` for the screen. The camera is all it asks for: the scanner needs no microphone, so the build must not ask for one. A simulator has no camera, so hand checks and E2E flows there use the pasted code.
- The data is as of the scan, moments before the move. Personal expenses recorded on the old phone after that are not on the new one, as before.
- Both phones must stay open, in front, and online for the whole move. One of the largest size took about half a minute on a fast connection; an ordinary one is a few messages.
- A move that was cut off after the import finishes when the new phone next syncs, within an hour of the old phone's approval. After that the ledgers become read-only copies and the move is done again, as before.
- The API stores a move's ID, two device IDs, two times and the groups with their epochs and cursors, and after it finished the IDs and sequences of the events it stored. It never holds the bundle, in memory for longer than one chunk or on disk at all.
- A registered phone that saw the QR code can send an approval before the old phone does, because the API does not ask whether an approval comes from the room's sender. Like taking the sender's side of the room, that only stops that move: the old phone's approval is refused, it tells the new phone to stop, and nothing has moved.
- An approval that was never used holds back the cleanup of its groups' events for up to an hour.
- A deploy of the API during a move can end it (ADR-0050). The move starts again.
- The old phone is told at once only while its connection lasts. Otherwise it learns at its next sync, as before.
- A bundle larger than 64 MiB cannot be moved. Raising the limit means more chunks and a longer time with both phones open; nothing else depends on it.
- React Native's WebSocket carries the move, and has not been run on a real phone in this project (ADR-0050). The hand check with two real phones is where it shows.
- #274's first case is settled by the second try above, and its second by keeping the move ID with the data: a file exported while a ledger waited, imported after the move finished, sends the finish request again and gets the answer it got. Where the phone can no longer sign that request, because its seed is gone or the file was imported on another phone, the waiting ledgers become read-only copies of a phone whose authorization has lapsed, and the screen offers a new move. Its third and fourth cases were about a link arriving.
