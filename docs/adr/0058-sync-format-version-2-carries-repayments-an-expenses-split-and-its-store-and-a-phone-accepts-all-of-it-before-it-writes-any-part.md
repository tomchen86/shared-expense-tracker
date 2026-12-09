# ADR-0058: Sync format version 2 carries repayments, an expense's split and its store, and a phone accepts all of it before it writes any part

- Date: 2026-12-09
- Status: Accepted

## Context

This phase gives a shared ledger three new things to sync: repayments (#307), how an expense was split (#308), and the store an expense was made at (#311, #314). The owner decided on 2026-12-09 that the sync format changes once for all three, and that an app which does not know the new format stops and asks for an update, and never drops data without saying so (#315).

What exists:

- Format version 1 (ADR-0016, ADR-0021) has seven record kinds. Three of them were added to version 1 after it was first written, because nothing had been released (ADR-0026, ADR-0035, ADR-0039). A build from before such a change refuses the new kind's events for their structure and moves its cursor past them, so it never gets them again, and nobody is told.
- An event's format version is in its plaintext. An app that meets a newer one stops applying that group's events, keeps its cursor, shows a line that asks for an update, and keeps recording and uploading (ADR-0016, ADR-0027). The path is built. No event has taken it yet.
- An expense's money is one unit: amount, currency, payments and shares (ADR-0016). Payments are a list already, so several payers (#322) need nothing from the format. Nothing holds how the shares were reached.
- A record's first event holds every unit, and a record appears on screen once a phone has all its units (ADR-0016).
- A snapshot names the highest event format version among the events it covers, and a phone does not store that number while 1 is the only version (ADR-0028).
- No release tag exists. Migrations that no tag contains may still change, and every build given to anyone else is made from a tag (ADR-0006). The owner does not release before the whole phase is done (#308). Builds from main run on the owner's own phones, which hold real data.

What the issues leave open:

- The later issues land at different times: #316 (how repayments merge, and the app that is not updated), #317 and #318 (repayments on one phone), #319 (repayments sync), #323 to #325 (splits on one phone), #326 (splits sync), #311 (stores on one phone), #314 (stores sync). If each added its part to the code as ADR-0026, ADR-0035 and ADR-0039 added theirs to version 1, two builds from main would refuse each other's events for their structure between any two of them. That is the silent loss the owner ruled out, on the owner's own phones.
- Whether the split and the store are units of their own, what a repayment's units are, what each rule checks, and what a phone writes for a part whose screens it does not have yet.
- #320 wants a notification for a repayment, on by default and apart from the one for a new expense (#153, off by default, not built). The API sees an event's envelope and nothing else (ADR-0016).

Three questions wait for the owner, asked on 2026-12-09. This ADR is written with the recommended answer to each, and marks the place as **Open question 1**, **2** and **3**.

Also considered:

- Taking all three into version 1, as three kinds were taken before: no phone would ever stop. A build from before each part would drop that part for good with nobody told, and nothing would say when version 1 stops growing. The owner decided for a new version.
- A version for each part: three stops where one is enough, and the owner decided the format changes once.
- Letting an app keep and pass on the kinds and units it does not know, in place of ADR-0016's stop: no update would ever be forced. An app from before repayments would show nets that leave them out, and could save an amount over a split it cannot see. ADR-0016 has an old app never guess at rules it does not know, and that still holds.
- A repayment as an expense with one payer, one sharer and a mark: the arithmetic is the same. It would carry a title and a category it does not have, and totals, filters and possible duplicates (ADR-0035) would each need an exception.
- The split as a unit of its own: two phones that change one expense at the same time could leave one phone's amount and shares beside the other's split, which then describes shares the expense does not have. #326 asks for one phone's whole split.
- Having every phone work the shares out again from the split, and refuse an event whose shares differ: a wrong event would be caught. Who gets the odd cent would become a rule of the format before #323 to #325 have specified it, and changing it later would take a new version.
- A shape of its own for each of the four ways the form offers: another screen over the same model would need a new version.
- A store's name, address and location as three units: a merge could show one store's name over another's address.
- Writing each event in the lowest version that can hold it: an app that is not updated would stop later. A group's version would then depend on what its members happened to record, and no such app exists.
- Deciding here how #320's notification reaches a closed app: it depends on how #153 sends any notification, which is not decided, and nothing in the format depends on it.

## Decision

Version 2:

- Format version 2 is version 1 plus three things, all decided here: a record kind for a repayment, an optional store unit on an expense, and an optional split inside an expense's money unit. Nothing else changes: the plaintext and the 65,536-byte limit (ADR-0021), stamps and bases, tombstones, how a unit merges, and the other six kinds.
- Every value version 1 allows in a unit, version 2 allows. A merged record therefore needs no mark of the version its units came from.
- An event is judged by the rules of its own version (ADR-0016). A version 1 event that names a repayment, a store unit or a split is refused for its structure, as it is today.
- For version 2 this table takes the place of the expense's row in ADR-0016's table and adds a row. The other rows stand.

  | Record | Units | Stays on each phone |
  |---|---|---|
  | Expense | title; date; note; category, with its name and color at that save; money: amount, currency, payments and shares in order, and the split when there is one; whether it is in the trash; store: its name, address and location, or none | `trashOrder` |
  | Repayment | date; money: amount, currency, who paid and who received; whether it is in the trash | its place in the lists it is shown in |

A repayment:

- A repayment is a record of a kind of its own. Its ID and its group never change. Its first event holds all three units, and it appears once a phone has all three.
- Its money is one unit, merged whole. Amount and people in units of their own could merge into a repayment nobody recorded, or into one where the payer is the receiver, which no rule about one event could catch.
- **Open question 3**, written as recommended: a repayment has one currency, and a group's nets stay apart by currency as they are today. A repayment in one currency against a debt in another would need a second amount in this unit.
- The override rule of ADR-0016 and the own money change of ADR-0029 apply to a repayment's money as they do to an expense's: a phone keeps its own last change to it, and marks the repayment when an event replaced that change without its author having seen it. The date merges silently.
- Rules about one event, checked by every phone and before a save (ADR-0016): the structure; a date that is a calendar date; an amount above 0 and no larger than an expense's may be; a currency the app knows (ADR-0004); a payer and a receiver that are two different IDs.
- Rules about other records apply only when a person acts, and merging applies every event (ADR-0016):
  - A repayment whose payer or receiver was removed stays and still counts, as a share does (GROUPS-66.1).
  - A repayment that names an ID which is no member on this phone is applied, and the screens show the ID (ADR-0021). In an export file, a repayment of a group the file records as a shared ledger may name any ID, as a payment or a share may (ADR-0025).
  - A member's net in a currency is what they paid, less their shares, plus what they repaid, less what they received, over the expenses and repayments that are not in the trash.
  - A phone applies a repayment's event only when no other space on that phone holds its ID, and a snapshot's repayment the same way (ADR-0021, ADR-0028).
- Deleting a repayment sets its trash unit, and restoring it sets the unit back, so a later restore beats an earlier delete. The group's Deleted Expenses lists it. The app writes no event that deletes a repayment for good. The format allows one, with a tombstone that beats every change, as it does for an expense (ADR-0016, ADR-0021).
- No event carries a repayment's place in a list. Within one date it sits where it arrived on each phone, among that date's expenses, and in Deleted Expenses where its trashed state arrived (ADR-0016, ADR-0021).
- Who recorded a repayment is the device in its creation stamp, which the roster maps to a member (ADR-0039). No unit holds it.
- Possible duplicates (ADR-0035) compare expenses only. Two members who each record the same repayment get no mark.

An expense's split:

- The split is part of the money unit, so amount, currency, payments, shares and split are replaced together. Two money values are the same only when their splits are too: the override rule and the flag of ADR-0029 count a changed split as a changed amount, and equal stamps are settled by a comparison that takes the split in.
- The shares stay what every phone counts with: nets, cards and sums read them as before. The split says how they were reached and what Edit Expense opens with. A phone works shares out from a split only when a person saves a change, with one function in `packages/domain`. It never works out again the shares of an event it received. So every phone shows the same shares whatever build wrote them.
- The split holds:
  - the people it is between, in order;
  - its rows, in order: each has an amount of 0 or more in the expense's currency and the people it is for, and may have a name. A row that names no one is for everyone the split is between;
  - how the rest is split, the rest being the amount less the rows: equally among the people it names, or everyone when it names no one; by a whole-number percentage for each person the split is between; or in proportion to what the rows give each person;
  - which of the four ways the form showed.
- The four ways (#308) in this model:

  | Way | Rows | The rest |
  |---|---|---|
  | Equally | none | equally, among everyone |
  | By percentage | none | by percentage |
  | By amount | at most one for each person, for that person alone, with no name | any of the three |
  | By item | one for each item | any of the three |

- **Open question 1**, written as recommended: the items of a By item split are synced. They are the rows of the split, names included. If the owner decides they stay on the phone that entered them, a By item split travels as one row for each person, as By amount does, and the row's name leaves the format.
- Rules about one event: the structure, which includes that the people of a row and of the rest are among the people the split is between, that no list names a person twice, that the percentages add up to 100, and that the rows and the rest agree with the way as the table has it; and that the rows add up to no more than the amount, refused as money that does not add up. No rule compares the shares with the split.
- A money unit with no split is valid in version 2 for good. It is what version 1 left, and what a build writes before it can show a split.

An expense's store:

- **Open question 2**, written as recommended: the store is one unit. It holds a name, and may hold an address and a location, which is a latitude and a longitude in degrees, as #311 stores them. A person removes a store by setting the unit to none, which has a stamp like any value, so a removal can beat an earlier store.
- The unit can be missing for good: an expense without it has no store. The first event of an expense holds the unit only when the expense has a store. This narrows two sentences of ADR-0016 for an expense: the units a first event must hold, and the units a phone must have before the expense appears, are the six of version 1.
- It merges silently, as a title does. A store changes neither title nor category (#311).
- Rules about one event: a name that is not empty; an address, when there is one, that is not empty; a latitude from −90 to 90 and a longitude from −180 to 180, both there or neither.

Which build reads and writes version 2:

- A build either does not know version 2, and stops as ADR-0016 says, or judges and merges all of it. #316 brings the whole of version 2 to `packages/domain` and to the `sync` capability's tables: the rules about one event, the merge, and the snapshot's check, for a repayment, a store and a split alike. No build accepts version 2 and refuses a valid part of it for its structure.
- From #316 on, a phone writes every event in version 2. An unsent version 1 event goes up as it is.
- For a part whose screens it does not have yet, a phone writes nothing: no repayment event before #319, no store unit before #314, and money without a split before #326. Each of these is version 2 for good, and is what version 1 left. That is why the parts can land at different times with no version between them.
- A phone keeps a unit it cannot show yet with its stamp in the `sync` capability's tables, as it keeps every unit (ADR-0016), and its snapshots carry it. #319, #314 and #326 each bring their own tables in line with what the phone already holds when their build first runs.
- What a phone held only locally reaches the group as ordinary events, stamped when they are written, from the first build that syncs that part: a repayment's first event (#319), a store unit (#314), and a money unit with its split if #326's spec has one go out. Where two phones recorded different stores for one expense, the later stamp wins like any change. That is the phone that wrote its event later, not the person who chose later: a phone keeps no stamp for what it has not synced.
- A save on a build that cannot show a split writes the money without one, which removes a split another build wrote. A save never writes a store unit the form did not change (ADR-0029).
- A phone stores, for each shared ledger, the highest format version among the events it has applied, its own from the moment it saves them, and the versions its snapshots named. A group that becomes a shared ledger on a phone that writes version 2 starts at 2, because the first Invite writes no event (ADR-0016) and can give a repayment or a store its units. This ends the time ADR-0028 speaks of, in which the number is not stored.
- No rule on the merged state differs between the versions for a ledger that holds only version 1's records, so no screen asks which version a group is at. The stored number is for snapshots.

Snapshots, export, and refused events:

- The snapshot format stays at version 1: its shape does not change. Its records are those of the event format version it names, judged by that version's rules. A snapshot that names 2 can hold repayments and their tombstones, store units, and splits. An app that does not know version 2 does not take it in and waits for the update (ADR-0028, ADR-0034).
- The export file is a copy of the phone's database (ADR-0020), so it carries repayments, splits and stores with the tables that hold them, and the sync state with them (ADR-0025). The issues that add those tables (#317, #323 to #325, #311) add their rows' rules to what an import checks.
- A phone's own refused event is taken back as ADR-0043 says, whatever its kind: the received result is kept for a repayment as for any record, a refused new repayment disappears, and the change is listed until dismissed.

What version 1 left:

- A version 1 event is judged and merged by version 1's rules, wherever it comes from: a page, a phone's unsent events, or a refused event it kept. Those rules stay in the code (ADR-0016).
- Merged records, snapshots that name version 1 and export files are read as they are. An expense in them has no store and money with no split, and they hold no repayment. Nothing is converted, and the update alone writes no event.
- The phone's tables for repayments, splits and stores come from migrations, which can still change while no release tag contains them (ADR-0006).

An app that is not updated:

- It does what ADR-0016 and ADR-0027 say at the first version 2 event: it applies what came before, keeps its cursor there, shows the update line, and goes on recording and uploading version 1 events, which every phone merges. After the update it carries on from its cursor. After 30 days it needs a snapshot, which names version 2 and waits for the update too.
- A change it saves meanwhile to an expense's money carries no split and can replace one it never saw. The flag of ADR-0029 tells the author of the replaced change when the old app had not seen it.
- The stop goes by the number alone, so it is tested with any version above the app's own.

The API:

- Nothing changes: no route, no body, no limit, no column. The API reads no format version. The byte a ciphertext starts with and the labels in the associated data (ADR-0015, ADR-0027, ADR-0028) say how something is encrypted, and stay as they are. The server sees no more of the content than before.
- The envelope's size already tells a server something: a repayment's first event is smaller than an expense's.

The size limit:

- The limit stays 65,536 bytes for an event. A split is in the money unit, and a first event holds every unit, so a long list of items is what brings an expense near it. An item with a short name that is for everyone takes about 60 bytes, and each person a row names about 40 more, so some hundreds of items fit. Nobody has measured it.
- The format has no limit on the number of rows. A change whose event would be too large fails to save and says why (ADR-0016, ADR-0021).

Not decided here: #320's notification.

- #153 has the API notify only the phones that turned a notification on, and has dropped waking a closed app without showing anything (#152, closed 2026-12-01). The API cannot tell a repayment from any other event. The options, with what each shows the server:
  - A hint beside the ciphertext, by which the uploading phone says that the upload records a repayment. The API notifies the group's other phones that have this notification on. The server learns that this device recorded a repayment in this group at this time, and each phone's setting. It learns neither the people nor the amount. A member's phone can send the hint with no repayment.
  - One hint for anything worth a notification, which does not say what. The server learns less. A phone then has to decide by itself whether to show a notification, which the two settings need. On iOS a closed app can do that only in a notification service extension that holds the filtering entitlement, which Apple grants on request. Nobody here has tried it.
  - No hint: the API notifies after every upload and the phone decides. The server learns nothing new, and the same limit on iOS applies to every edit.
- The choice is the owner's, with #153's. None of the options changes version 2: a hint travels in the upload's request, outside the event.

What this narrows or extends in earlier decisions, none of which is replaced as a whole:

- ADR-0016: the expense's row of the table of units, and the added row; "its first event holds every unit" and "once a phone has all its units", which for an expense mean the six units of version 1; the money that has to add up, which now includes a split's rows; the rules about other records, which gain the repayment's.
- ADR-0021 and ADR-0025: the rules for an ID held by another space, for an ID that is no member, and for writing no permanent deletion cover a repayment too.
- ADR-0028: a phone now stores the highest event format version, and a snapshot may name 1 or 2.
- ADR-0029: a phone keeps an own money change for a repayment as well.
- ADR-0026, ADR-0035 and ADR-0039: version 1 takes no further kind, though nothing has been released.

Where each later issue follows this:

- #316: the whole of version 2 in `packages/domain` and the `sync` tables, the stored version of each shared ledger, version 2 on every event a phone writes, and the tests of an app that meets a version it does not know.
- #317 and #318: a repayment's fields are the three units' values. A repayment in a group that is not a shared ledger carries no sync state, like the group's expenses (ADR-0016).
- #319: a repayment's events, its units at a group's first Invite, the own money change and the flag, Deleted Expenses, and the events for repayments recorded before it.
- #323 to #325: what a phone stores of a split is what the money unit holds, so #326 changes no shape. Until #326, a split kept on a phone belongs to the money it was saved with: when the money unit takes another phone's value, that split no longer describes the expense.
- #326: the split in every money unit a phone writes and in a group's first Invite, and what Edit Expense opens with for money that has no split.
- #311 and #314: the store's fields are the unit's value. #314 writes the unit, in an event and at a group's first Invite, takes it into the expense's row, and writes the events for stores recorded before it.
- #320, with #153: the choice above.

## Consequences

- The format changes once. Every later issue in this phase adds reading or writing of a part that is already decided.
- #316 is wider than its issue's text: it judges and merges the split and the store as well, which the issue leaves to #326 and #314. Those two keep the tables, the screens, the writing and their own acceptance tests.
- A build from main between #316 and the last of #319, #326 and #314 keeps and passes on everything, shows only part, and removes a split when its user saves that expense's money. No release tag should be cut between them. One cut anyway ships an app that drops nothing a phone received.
- Until a release tag contains version 2, an ADR that supersedes this one can still correct version 2 itself, where a mistake would otherwise need a version 3. The shared ledgers on development builds and on staging would then be made again. After that tag, a change takes a new version.
- #319, #314 and #326 each start on a phone that may already hold units it had no table for. A migration is SQL only (ADR-0006), so a step that needs more than SQL to fill a table from those units needs the decision ADR-0006 asks for.
- That no release exists does not change the rest. Version 2 is one version, fixed here, and not grown in the code part by part as version 1 was. Version 1's rules stay in the code, because ledgers written under them exist on the owner's phones and on staging. Version 1 takes no further kind.
- A split can disagree with its shares when a phone that follows other rules, or a wrong one, wrote the event. Nets follow the shares on every phone. The expense's details then show a split that does not explain them until someone saves the money again. A member can already write any shares (ADR-0015).
- The arithmetic of a split is not part of the format. #323 to #325 specify it, and a later change to it needs no version: old events keep the shares they carry.
- Percentages are whole numbers in the format, as #323 asks. Fractions of a percent would take a new version.
- A changed item name counts as a changed amount for the flag (ADR-0029), since the money unit is compared whole. #326's spec says what the two sides of that flag show.
- A repayment has no note and no title. Adding one takes a new version, or a correction before the first release.
- Marking two repayments as possible duplicates would be a new rule on the merged state, which takes a new version (ADR-0016), or a correction before the first release.
- A forged event can delete a repayment for good, as it can an expense (ADR-0021).
- A latitude and a longitude are the only numbers in the format that are not whole. They are stored and compared, never calculated with.
- A snapshot's records grow with their splits, so fewer expenses fit in its 16 MiB than ADR-0028 counted.
- The events that send out what a phone held only locally carry the time of the upgrade. One that sends a split also says again what the amount is, and can replace a change another phone made meanwhile, which that phone's flag then shows.
- The first release tag after this ADR holds an app that reads version 1 and writes version 2. From then on a new format version stops every phone that is not updated (ADR-0016).
- The rules and the merge of version 2 are offline sync and split amounts, and get branch coverage thresholds as they are added (`AGENTS.md` rule 8).
