# Architecture

The system as it is now, on one page. Reasons live in `docs/adr/`.

```mermaid
flowchart LR
  user([User]) --> mobile[Mobile app]
  mobile --> local[(SQLite on the phone)]
  mobile --> api[API]
  api --> db[(PostgreSQL)]
  mobile -.-> domain[Domain]
  api -.-> domain
```

| Part | Responsibility | Where |
|---|---|---|
| Mobile app | What a member does on the phone, including offline; syncs with the API | `apps/mobile` |
| API | Authorizes members and devices. Stores and exchanges each shared ledger's encrypted events and snapshots and applies no bookkeeping rules. Serves what lets an invite link open the app, and the page for a phone without it | `apps/api` |
| Domain | Rules every client applies identically, and the API's request and response types with the functions that check them | `packages/domain` |

Name top-level directories only. File paths go stale.

## Principles

- Each capability's code lives in one directory per app, named after its spec (ADR-0002).
- A rule every client applies lives once, in `packages/domain`; no client redefines it (ADR-0002).
- The API never applies bookkeeping rules. Each client validates the events and snapshots it receives (ADR-0003).
- The API stores data only in PostgreSQL, in tests too (ADR-0002).
- The API's code runs unchanged on Node and on Cloudflare Workers; only the entry files, one on Node and one for each of the two Workers, and the room each imports, know which (ADR-0007, ADR-0050, ADR-0064).
- The API takes a WebSocket connection only on a route a requirement names, checks its upgrade as it checks any request, and hands it to a room, which passes messages between its connections and stores none. On Workers a room is a Durable Object; on Node, where the tests run, it is an object in the process (ADR-0050).
- The API runs in a staging and a production environment, each with its own two Workers, Hyperdrive configuration, and database; a deploy runs the migrations before it uploads the Workers, and no request runs them (ADR-0019).
- On Workers, the Worker the phones reach runs where a request arrives and is never placed: it has the rooms, answers the routes that ask the database nothing, and hands every other request to the Worker behind it, which runs the app next to the database. That Worker's answer says what the rooms are to do, so no message of a room passes through a placed Worker (ADR-0063, ADR-0064).
- The API checks every request's signature before routing, unless the route is public; a refused request changes nothing in its database (ADR-0022).
- The phone sends every request to the API through one function, which signs it with the phone's own key (ADR-0015, ADR-0022).
- A phone creates a shared ledger's group on the API under the group's own ID. The API numbers events in upload order and reuses an event's number while it still stores that event. Daily cleanup clears the prefix acknowledged by every member device or covered by an event older than 30 days, whichever reaches further. A phone downloads small pages by cursor and needs a snapshot when its cursor falls behind that prefix. The 10 MiB limit counts the events the group still stores (ADR-0016, ADR-0024, ADR-0033).
- The API measures its database's size in each request that would create a new group, and after the daily cleanup whether or not that succeeded. At the refusal threshold of the plan's limit it creates no new group, and every other request is served as before; at the telling threshold and at the refusal threshold it tells the owner at least once per crossing, by a GitHub issue and, where the environment has one, an email. The numbers are configuration of the Worker next to the database, and without a usable configuration the API creates no new group (ADR-0065).
- A phone can send a shared ledger's merged records as an encrypted snapshot for one device. The API deletes the snapshot and its chunks when the recipient downloads an event page with a cursor at or beyond the snapshot's sequence. Daily cleanup also deletes snapshots the group has cleared past and snapshots that began more than 30 days ago. The recipient validates the complete snapshot and merges it into SQLite in one transaction, preserving its unsent changes (ADR-0028, ADR-0033).
- A sync downloads, uploads, and once an upload is confirmed downloads again, so that the phone's cursor covers its own events; the phone keeps a confirmed event until then. The API names a phone that is behind the cleared events to the member devices that get a page, in a header of the page's answer, and the first of them to sync uploads a snapshot for it, which it merges before it syncs on. Where no member device could make that snapshot, the API tells the phone that holds the most to go on from the number the group is cleared to (ADR-0034).
- On the phone, data lives in SQLite; zustand holds only screen state (ADR-0002).
- The phone keeps its data and most settings in one SQLite database; every capability's migrations run in one app-wide order and never change once a release tag contains them (ADR-0006). A preference that belongs to the phone alone, which no export carries and no import replaces, is in a small file beside the database, and secrets are in the system's secure store (ADR-0083, ADR-0015). The one exception is the app's language, which is the system's own per-app setting or, on Android 12 and earlier, the app's own copy (ADR-0076).
- Only `apps/mobile/src/storage/` imports `expo-sqlite`; tests run the same migrations and queries on SQLite in Node (ADR-0006).
- A screen that lists expenses reads from SQLite only the cards it shows, a page at a time, and the database counts and sums what a list shows and each group's amounts (ADR-0053).
- An export file is a copy of the phone's database, with no secrets in it; import checks a file as untrusted input, then replaces the phone's data in one transaction (ADR-0020). A shared ledger's sync state goes back to the export with it, except the latest stamp the phone has seen (ADR-0025).
- Only `apps/mobile/src/storage/` reaches the phone's files, share sheet, and file picker: one module for export and import, which tests replace with Node's file system and a share sheet and picker of their own (ADR-0020), and one for the file of the phone's own preferences (ADR-0083).
- Recording and changing data never needs the network, except changing which phones can open a shared ledger (ADR-0015); sync runs separately and never blocks a local save (ADR-0005).
- The app contacts no server until the phone first creates or joins a shared ledger (ADR-0015).
- A device leaves a shared ledger in one request, and a phone that stays gives the group a new key before the API stores anything else for it. A phone that lost access keeps what it held as a read-only copy (ADR-0041).
- A phone that lost access comes back through an invite: the snapshot replaces the copy it held, and a member adds a returning person back as the member they were. An import is refused while it would leave a member device without its ledger, and a shared ledger from a file syncs only where the phone holds its seed (ADR-0042).
- A member who lost their phone gets their place back from a new one: a member's phone approves, removes the old device, rotates the key and admits the new device in one request, and the roster then names the new device for the same member. A request says in its content that it takes a member over, and the API tells a device that was replaced so with a header on its refusals (ADR-0047).
- A member moves to a new phone while both are in hand: the new phone shows a QR code, the old phone scans it in the app and is given six digits from the new phone's screen, and its data and group keys go to the new phone through a room, encrypted for that phone and stored nowhere on the way. The new phone replaces its data and then asks the API to put it in the old device's place in every group, in one request (ADR-0048, ADR-0051).
- Ledger content reaches the server only end-to-end encrypted; the API never holds a key that opens it (ADR-0015).
- Every phone merges sync events with pure functions in `packages/domain` and reaches the same result, whatever order the events arrive in (ADR-0016).
- A shared ledger's sync events also carry its repayments, how each expense was split, and each expense's store, merged like every other unit, and the API cannot read any of it. An upload says whether it adds expenses, repayments or both, and neither how many nor which events they are (ADR-0077), though an event's size can show that it is a repayment. Nothing was released when they were added, so they are part of format version 1; after the first release a new kind, unit, field or rule takes a new version, which stops an app that is not updated until it updates (ADR-0016, ADR-0058). Every ID in an event or a snapshot is one or more visible ASCII characters, so that every phone stores it alike; each phone refuses an event or a snapshot that holds another (ADR-0061). A group's or a member's ID, and the member ID and user ID a roster entry represents, are narrower, a lowercase version-4 UUID, and a text a person typed holds no control character, which the app removes as it is typed; each phone refuses an event or a snapshot against either, and an import refuses such a file (ADR-0066). A category's chosen icon is an emoji and a fourth unit of the category, which may be missing and which the app writes in an event of its own, so a build from before it loses only the icon; a phone stores an icon it does not offer and shows the emoji the category's name gives (ADR-0067).
- A phone takes back its own event that every phone refuses, from the result of what it has received, and lists it for its user until dismissed (ADR-0043).
- A phone shows nothing about sync while all is well: what its screens say comes from how its own syncs ended, and it asks the API when the other phones last synced only while Members is open (ADR-0045).
- An invite link points at the API's own address. The API serves the files that let it open the app and one static page for a phone without the app; the page loads nothing from elsewhere and sends what follows the link's `#` to no server (ADR-0023).
- A member's phone admits a phone that asked to join in one request, which the API takes or refuses as one transaction: it stores the approval's events, makes the device a member device, and keeps a box with the group key that only that phone can open. The new phone opens the box with the invite's secret, takes its snapshot in, and is the member its roster entry names. On every phone the roster, a record kind of the shared ledger, says which members have a phone (ADR-0039). A device that was approved and has not joined 30 days later is taken out by the daily cleanup as if it had left, and asks again through a new invite (ADR-0049).
- While the app is in the foreground, a phone keeps a connection to the room of each shared ledger it holds and of each request of its own that waits for an answer. The API tells a room, after a request that changed something, only which kind of thing changed; the phone then syncs, lists the requests or asks about its request with the requests it already had. The sync that opens the app waits for the connection, for at most 2 seconds. No timer starts a sync and no screen asks the API on a timer: a phone only tries a lost connection again and pings an open one (ADR-0052).
- Only `apps/mobile/src/ui/` knows which platform it runs on (ADR-0002).
- Native code of the app's own lives in `apps/mobile/modules/`, as local Expo modules. One file in the capability that needs a module is the only code that names it, and tests stand in for that file (ADR-0059).
- A receipt is scanned and its text read on the phone: on iOS by the system's own camera, pickers and text recognition, on Android 9 and later by Google's document scanner, the system's pickers and a recognizer built into the app. Nothing of it is uploaded or kept, though Google's libraries report their own use to Google, and the rules about its pages and its text are in TypeScript (ADR-0084, ADR-0085).
- Money is an integer in its currency's minor unit, paired with its currency code; each currency's decimal places come from a fixed table in `packages/domain`, never from the device (ADR-0004).
