# ADR-0058: Format version 1 takes repayments, an expense's split and its store

- Date: 2026-12-09
- Status: Accepted

## Context

This phase gives a shared ledger three new things to sync: repayments (#307), how an expense was split (#308), and the store an expense was made at (#311, #314). The owner decided on 2026-12-09 that the sync format changes once for all three (#307), and that the format version does not go up: nothing has been released, so there is no older app to protect (#315).

What exists:

- Format version 1 (ADR-0016, ADR-0021) has seven record kinds. Three of them were added after it was first written, because nothing had been released (ADR-0026, ADR-0035, ADR-0039). A build from before such a change refuses the new kind's events for their structure and moves its cursor past them, so it does not get them again, and nobody is told.
- What an app does with a version it does not know is decided and built (ADR-0016, ADR-0027). This decision does not touch it.
- An expense's money is one unit: amount, currency, payments and shares (ADR-0016). Payments are a list already, so several payers (#322) need nothing from the format. Nothing holds how the shares were reached.
- A record's first event holds every unit, and a record appears on screen once a phone has all its units (ADR-0016).
- No release tag exists, and the owner does not release before the whole phase is done (#308). Builds from main run on the owner's own phones, which hold real data.

Decided by the owner on 2026-12-09, in the issues:

- The items of a By item split are synced to the other members (#308, #326).
- A store's name, address and location merge as one, and the one changed later is kept. Stores recorded before stores sync follow the same rule, with nothing special (#314).
- A repayment has one currency, and nets stay apart by currency. Repayments do not count in the totals of expenses or in Insights. They change only the nets (#317).
- Any member can record a repayment between any two members. A repayment can be changed and deleted like a group's expense, and a deleted one goes to the group's Deleted Expenses (#317, #318).

What the issues leave open:

- Whether the split and the store are units of their own, what a repayment's units are, and what each rule checks.
- The later issues land at different times: #316 (how repayments merge), #317 and #318 (repayments on one phone), #319 (repayments sync), #323 to #325 (splits on one phone), #326 (splits sync), #311 (stores on one phone), #314 (stores sync). Between them the owner's two phones can run different builds from main. What each such build does with a part it does not have yet has to be said, as ADR-0035 and ADR-0039 said it for theirs.

Also considered:

- A new format version: the owner decided against it. Every build from main before it would stop and ask for an update instead of passing events by, and version 1's rules would stay in the code beside the new ones for good, for ledgers that exist only on development builds and staging.
- Each issue adding its own part to what `packages/domain` accepts, as ADR-0026, ADR-0035 and ADR-0039 did: less work in #316. A build from before #326 or #314 would then refuse a whole expense event that holds a split or a store, so a new expense would never appear on that phone. With everything accepted from #316 on, only builds from before #316 do that.
- A repayment as an expense with one payer, one sharer and a mark: the arithmetic is the same. It would carry a title and a category it does not have, and totals, filters and possible duplicates (ADR-0035) would each need an exception.
- The split as a unit of its own: two phones that change one expense at the same time could leave one phone's amount and shares beside the other's split, which then describes shares the expense does not have. #326 asks for one phone's whole split.
- Having every phone work the shares out again from the split, and refuse an event whose shares differ: a wrong event would be caught. Who gets the odd cent would become a rule of the format before #323 to #325 have specified it, and changing it after a release would take a new version.
- A shape of its own for each of the four ways the form offers: four shapes to check and four functions for the arithmetic, where the model of #308 needs one of each. A fifth way takes a change to the format in either design.
- A store's name, address and location as three units: a merge could show one store's name over another's address. The owner decided for one.
- A build with no screen for a split refusing to save money that holds one, and showing a line that asks for an update: nothing would be lost. It is a screen and a notice built only for builds from main, and removed again by #326.
- Padding events to fixed sizes, so that an event's size says less about its kind: the owner decided against it on 2026-12-09 and accepts what the size shows, which is under Consequences.

## Decision

Format version 1:

- Format version 1 takes three more things: a record kind for a repayment, an optional store unit on an expense, and an optional split inside an expense's money unit. Nothing else changes: the plaintext and the 65,536-byte limit (ADR-0021), stamps and bases, tombstones, how a unit merges, the other six kinds, and the snapshot's shape (ADR-0028).
- Every value version 1 allowed before, it still allows. Ledgers, snapshots and export files written before this are read as they are: an expense in them has no store and money with no split, and they hold no repayment. Nothing is converted.
- This table takes the place of the expense's row in ADR-0016's table and adds a row. The other rows stand.

  | Record | Units | Stays on each phone |
  |---|---|---|
  | Expense | title; date; note; category, with its name and color at that save; money: amount, currency, payments and shares in order, and the split when there is one; whether it is in the trash; store: its name, address and location, or none | `trashOrder` |
  | Repayment | date; money: amount, currency, who paid and who received; whether it is in the trash | its place in the lists it is shown in |

A repayment:

- A repayment is a record of a kind of its own. Its ID and its group never change. Its first event holds all three units, and it appears once a phone has all three.
- Its money is one unit, merged whole. Amount and people in units of their own could merge into a repayment nobody recorded, or into one where the payer is the receiver, which no rule about one event could catch.
- It has one currency (the owner, 2026-12-09). A repayment in one currency against a debt in another is not supported, and would need a second amount in this unit.
- The override rule of ADR-0016 and the own money change of ADR-0029 apply to a repayment's money as they do to an expense's: a phone keeps its own last change to it, and marks the repayment when an event replaced that change without its author having seen it, or when a snapshot holds other money under a later stamp (ADR-0034). The date merges silently.
- Rules about one event, checked by every phone and before a save (ADR-0016): the structure; a date that is a calendar date; an amount above 0 and no larger than an expense's may be; a currency the app knows (ADR-0004); a payer and a receiver that are two different IDs.
- Rules about other records apply only when a person acts, and merging applies every event (ADR-0016):
  - A repayment whose payer or receiver was removed stays and still counts, as a share does (GROUPS-66.1).
  - A repayment that names an ID which is no member on this phone is applied, and the screens show the ID (ADR-0021). In an export file, a repayment of a group the file records as a shared ledger may name any ID, as a payment or a share may (ADR-0025).
  - A member's net in a currency is what they paid, less their shares, plus what they repaid, less what they received, over the expenses and repayments that are not in the trash.
  - A repayment counts in nets only: not in the totals of expenses, and not in Insights (the owner, 2026-12-09).
  - A phone applies a repayment's event only when no other space on that phone holds its ID, and a snapshot's repayment the same way (ADR-0021, ADR-0028).
- Deleting a repayment sets its trash unit, and restoring it sets the unit back, so a later restore beats an earlier delete. The group's Deleted Expenses lists it. The app writes no event that deletes a repayment for good. The format allows one, with a tombstone that beats every change, as it does for an expense (ADR-0016, ADR-0021).
- No event carries a repayment's place in a list. Within one date it sits where it arrived on each phone, among that date's expenses, and in Deleted Expenses where its trashed state arrived (ADR-0016, ADR-0021).
- Possible duplicates (ADR-0035) compare expenses only. Two members who each record the same repayment get no mark.

An expense's split:

- The split is part of the money unit, so amount, currency, payments, shares and split are replaced together. Two money values are the same only when their splits are too: the override rule and the flag of ADR-0029 count a changed split as a changed amount, and equal stamps are settled by a comparison that takes the split in.
- The shares stay what every phone counts with: nets, cards and sums read them as before. The split says how they were reached and what Edit Expense opens with. A phone works shares out from a split only when a person saves a change, with one function in `packages/domain`. It never works out again the shares of an event it received. So every phone shows the same shares whatever build wrote them.
- The split holds:
  - the people it is between, in order;
  - its rows, in order: each has an amount of 0 or more in the expense's currency and the people it is for, and may have a name. A row that names no one is for everyone the split is between. The items of a By item split are its rows, names included, so every member's phone holds them (the owner, 2026-12-09);
  - how the rest is split, the rest being the amount less the rows: equally among the people it names, or everyone when it names no one; by a whole-number percentage for each person the split is between; or in proportion to what the rows give each person;
  - which of the four ways the form showed.
- The four ways (#308) in this model:

  | Way | Rows | The rest |
  |---|---|---|
  | Equally | none | equally, among everyone |
  | By percentage | none | by percentage |
  | By amount | at most one for each person, for that person alone, with no name | any of the three |
  | By item | one for each item | any of the three |

- Rules about one event: the structure, which includes that the people of a row and of the rest are among the people the split is between, that no list names a person twice, that the percentages add up to 100, and that the rows and the rest agree with the way as the table has it; and that the rows add up to no more than the amount, refused as money that does not add up. No rule compares the shares with the split. Because the table is part of the structure, a fifth way, or a looser form of one of the four, is a change to the format.
- Rules about other records, as for a payment or a share: a split that names a removed member stays as it is (GROUPS-66.1). One that names an ID which is no member on this phone is applied, and the screens show the ID (ADR-0021). In an export file, a split in a group the file records as a shared ledger may name any ID (ADR-0025).
- A money unit with no split is valid for good. It is what every expense held before this, and what a build writes while it has no split to write.

An expense's store:

- The store is one unit, merged whole, so the store changed later is kept with its name, address and location together (the owner, 2026-12-09). It holds a name, and may hold an address and a location, which is a latitude and a longitude in degrees, as #311 stores them. A person removes a store by setting the unit to none, which has a stamp like any value, so a removal can beat an earlier store.
- The unit can be missing for good: an expense without it has no store. The first event of an expense holds the unit only when the expense has a store. This narrows two sentences of ADR-0016 for an expense: the units a first event must hold, and the units a phone must have before the expense appears, are the other six.
- It merges silently, as a title does. A store changes neither title nor category (#311).
- Rules about one event: a name that is not empty; an address, when there is one, that is not empty; a latitude from −90 to 90 and a longitude from −180 to 180, both there or neither.

Which build accepts and writes what:

- #316 brings all three to `packages/domain` and to the `sync` capability's tables at once: the structure, the rules about one event, the merge, and the snapshot's check, for a repayment, a store and a split alike. #326 and #314 are built on a main that holds #316. So there is one line between builds, not three: a build either is from before #316, or accepts everything this decides.
- A phone writes a part only once its screens exist: a repayment's events from #319, a store unit from #314, a split from #326. No part is written before #316 is on main.
- A build from before #316 refuses an event that holds any of the three for its structure, moves its cursor past it, and does not get it back (ADR-0016). Nobody is told. For a repayment that is the repayment, and every later change to it. For an expense it is the whole event, also its other units: a new expense with a store or a split never appears on that phone, and a refused change leaves the phone showing the old value until someone changes that unit again. Such a build cannot take in a snapshot that holds any of the three either, so it cannot join such a ledger or come back to it. What it missed comes back only when the phone, once updated, leaves the ledger and joins again through an invite (ADR-0042). So every phone of a ledger takes a build with #316 before any of them takes one with #319, #326 or #314.
- A build that has #316 and not yet a part's screens keeps what it receives of that part, with its stamps, in the `sync` capability's tables, as it keeps every unit (ADR-0016), and its snapshots carry it. What it shows meanwhile:
  - A repayment (before #319): not shown, and not counted. This phone's nets differ from those of a phone that shows it, by that repayment, and no line says so. From #319 on the phone shows and counts it.
  - A store (before #314): not shown. The phone goes on showing the store it recorded itself, if any (#311).
  - A split (before #326): the shares are shown and counted as always, so nets agree. How they were reached is not shown.
- A save on a build that has #316 and cannot show the split an expense's money holds:
  - writes the money with that split unchanged when the save leaves the amount, the currency and the shares as they were, as a change of payer does. The split still describes them. #316 builds this;
  - writes the money with no split when the save changes the amount, the currency or the shares. The split, and the items in it, are then gone on every phone, and nobody is told: the save was based on the money it replaced, so no flag is raised (ADR-0016). This ends with #326.
- A save never writes a store unit the form did not change, so it removes no store it cannot show.
- When a part's build first runs on a phone, it brings its own tables in line with the units the phone already holds, and sends what the phone held only locally as ordinary events:
  - Repayments (#319): each one recorded on this phone goes out as a first event. A received one has another ID, so nothing meets.
  - Stores (#314): a local store goes out as a store unit. Its stamp is that of the save that recorded it, where the phone kept one; #311 should keep one for an expense of a shared ledger, drawn as the phone draws any stamp. Where the kept stamp names a device other than the one this phone now syncs the ledger as, as after a move to a new phone (ADR-0048), the event keeps the stamp's time and counter and names this phone's device, since every phone refuses an event whose stamp names a device other than the one that uploaded it (ADR-0016, ADR-0027). Such a stamp passes every phone's checks: its time is that of a save already made, so it is under the upper bound, and the phone checks it before sending as it checks any unsent event's stamp (ADR-0027); no other stamp equals it, since the move carries the latest stamp the phone has seen, which is no earlier than the kept one, and this device draws only later ones; and this device has written no store unit for that expense before, so its stamps for the unit still only go up. Where the phone kept no stamp, the event is stamped when it is written. Where the phone already holds a received store unit for that expense, the later stamp wins, as between any two phones: a store keeps its place in time after a move, and only one with no kept stamp wins by being stamped when written. #314 builds this.
  - Splits (#326): a local split goes out while the expense's money unit still holds what the save of that split left it with: the same amount, currency, who paid and shares, and the same split, which is none unless that save kept a received one, as said above. That covers a split saved in a shared ledger, a split saved before the group's first Invite, whose money unit got its stamp at that Invite, and a split on a phone the user has since moved to (ADR-0048), since the test reads the unit's value and not which device its stamp names. It goes out in an event that holds that money with the split, based on the stamp the unit holds, so it meets a change this phone has not received yet as any change does (ADR-0029). Where the unit holds anything else, the local split is dropped, and the expense has the split the unit holds, or none. That is so when the unit took another phone's change, to the money or only to its split, as when two phones split the same expense with the same shares, and when every phone refused this phone's own money change and the unit went back to the received result (ADR-0043). #326 builds this, and #323 to #325 keep what it needs, as said under them below. #326's spec says whether it sends local splits at all; its criteria do not ask for it.
- A migration is SQL only (ADR-0006), so a step that needs more than SQL to fill a table from the units a phone holds needs the decision ADR-0006 asks for.

Snapshots, export, and refused events:

- The snapshot format stays at version 1, and so does the event version it names. It can now hold repayments and their tombstones, store units, and splits, checked by the same rules as events (ADR-0028).
- The export file is a copy of the phone's database (ADR-0020), so it carries repayments, splits and stores with the tables that hold them, and the sync state with them (ADR-0025). The issues that add those tables (#317, #323 to #325, #311) add their rows' rules to what an import checks, and those rules take any ID in a shared ledger as said above.
- A phone's own refused event is taken back as ADR-0043 says, whatever its kind: the received result is kept for a repayment as for any record, a refused new repayment disappears, and the change is listed until dismissed.

The API:

- Nothing changes: no route, no body, no limit, no column. The API reads no format version, and sees no more of the content than before. What an envelope's size tells it is under Consequences.
- How #320's notification reaches a closed app, and what the server would learn from it, is decided on #320 with #153. Nothing in the format depends on it.

The size limit:

- The limit stays 65,536 bytes for an event. A split is in the money unit, and a first event holds every unit, so a long list of items is what brings an expense near it. An item with a short name that is for everyone takes about 60 bytes, and each person a row names about 40 more. So the 100 items #325 allows take about 6,000 bytes when each is for everyone, and fit many times over. They do not always fit in a group of 20 members, the most a shared group has: 100 items that each name 14 people take about 62,000 bytes, which leaves little for the rest of the event, and 100 that each name 15 take about 66,000, which is over the limit. Longer names lower that further. Nobody has measured it.
- The format has no limit on the number of rows or on the people a row names, so the 65,536 bytes are what limits a split. A change whose event would be too large fails to save and says why (ADR-0016, ADR-0021).

What a format version fixes:

- ADR-0016 has a rule that works only on the merged state follow the format version. That covers what a phone shows from the same events: nets, the order on screen, and also which records count in a total and which are compared as possible duplicates. So after the first release, counting repayments in totals, or marking two repayments as possible duplicates, takes a new version, like a new kind or field (ADR-0035). Until then each is a change to version 1, with the cost this ADR states for its own.

What this narrows or extends in earlier decisions, none of which is replaced as a whole:

- ADR-0016: the expense's row of the table of units, and the added row; "its first event holds every unit" and "once a phone has all its units", which for an expense mean every unit but the store; the money that has to add up, which now includes a split's rows; the rules about other records, which gain the repayment's and the split's; the event that deletes a record for good, which a repayment can have too.
- ADR-0021 and ADR-0025: the rules for an ID held by another space, for an ID that is no member, and for writing no permanent deletion cover a repayment too, and the rule for an ID that is no member covers the people a split names. A repayment's place within one date stays on each phone, as an expense's does.
- ADR-0028: a snapshot can hold the new kind, unit and field. Its format and the event version it names stay 1.
- ADR-0029 and ADR-0034: a phone keeps an own money change for a repayment as well, and an event or a snapshot can mark a repayment as overridden. An expense's money now differs when only its split does.
- ADR-0043: a refused event can be a repayment's. Its block in the list shows the values the user entered, as an expense's does; #319 says which.
- ADR-0026, ADR-0035 and ADR-0039: version 1 takes a fourth change the same way, with what a build from before does written above.

Where each later issue follows this:

- #316: the structure, the rules about one event and the merge of all three in `packages/domain`, the `sync` tables that keep them, and the save that keeps a split it cannot show. Its acceptance criteria are about repayments; the split and the store get the tests of their rules here, and their acceptance tests with #326 and #314.
- #317 and #318: a repayment's fields are the three units' values. A repayment in a group that is not a shared ledger carries no sync state, like the group's expenses (ADR-0016).
- #319: a repayment's events, its units at a group's first Invite, the own money change and the flag, Deleted Expenses, the repayments the phone received before it, and the events for those recorded before it.
- #323 to #325: what a phone stores of a split is what the money unit holds, so #326 changes no shape. Until #326, a split kept on a phone belongs to the money it was saved with: when the money unit holds other money or another phone's split, that split no longer describes the expense. For #326's rule they keep, with each local split, the value its save left the money unit with (amount, currency, who paid, shares, and the split the unit held, if any), or remove the local split in every step that gives the unit another value (a received money unit, also one that differs only in its split, a refused change taken back, an import), so that #326 can tell whether the unit still holds that value.
- #326: the split, where the phone holds one, in the money unit of an event and of a group's first Invite; what Edit Expense opens with for money that has no split; and the local splits as said above, those saved before the group was shared included.
- #311 and #314: the store's fields are the unit's value. #311 keeps the stamp of the save that recorded a store in a shared ledger. #314 writes the unit, in an event and at a group's first Invite, takes received units into the expense's row, and writes the events for stores recorded before it, with the kept stamp, in which it puts the phone's own device where the stamp names another.
- #320, with #153: how the notification is sent.

## Consequences

- The format changes once, by one decision. Every later issue in this phase adds reading or writing of a part that is already decided.
- #316 is wider than its issue's text: it accepts and merges the split and the store as well, which the issue leaves to #326 and #314. Those two keep the tables, the screens, the writing and their own acceptance tests.
- Between the owner's two phones on different builds from main, things can go missing with nobody told: a build from before #316 loses the events described above for good; a build from before #319 shows nets without the repayments it holds; a build from before #326 removes a split, items included, when its user changes that expense's amount or shares. All three end when both phones run a build with the last of #319, #326 and #314, except what a build from before #316 passed by.
- The server can often tell a repayment from its size. A repayment's first event is about 420 to 430 bytes whatever it holds, and an expense's is larger and varies. With what an envelope already shows (ADR-0016), the server can often tell that someone in a group recorded a repayment, and when. It cannot see who paid whom or how much. Events are not padded to a fixed size: the owner accepted this on 2026-12-09.
- Until a release tag contains it, format version 1 can still take a change by a new ADR, as it did here, and a build from before that change passes by what it does not know. After the first release, any new kind, unit, field or rule takes a new version, which stops every app that is not updated (ADR-0016).
- A split can disagree with its shares when a phone that follows other rules, or a wrong one, wrote the event. Nets follow the shares on every phone. The expense's details then show a split that does not explain them until someone saves the money again. A member can already write any shares (ADR-0015).
- The arithmetic of a split is not part of the format. #323 to #325 specify it, and a later change to it needs no version: old events keep the shares they carry.
- Percentages are whole numbers in the format, as #323 asks. Fractions of a percent are a change to the format.
- A changed item name counts as a changed amount for the flag (ADR-0029), since the money unit is compared whole. #326's spec says what the two sides of that flag show.
- A repayment has no note and no title. Adding one is a change to the format.
- Two members who each recorded the same repayment before #319 see both once #319 sends them, with no mark. Each can delete one.
- A forged event can delete a repayment for good, as it can an expense (ADR-0021).
- A latitude and a longitude are the only numbers in the format that are not whole. They are stored and compared, never calculated with.
- A snapshot's records grow with their splits, so fewer expenses fit in its 16 MiB than ADR-0028 counted.
- A local split whose money unit no longer holds what the save of that split left it with is dropped when #326 arrives, and nobody is told: another phone changed the money or its split, or this phone's own money change was refused and taken back. The shares that phone shows were already those of the money it holds. No other local split is dropped.
- A store recorded before #314 on a phone the user has since moved from goes out with the time it was recorded at and the new phone's device, so it keeps its place: a store another phone recorded for that expense later wins over it. Only a store whose save kept no stamp goes out stamped when #314 first runs, and wins.
- The rules and the merge decided here are offline sync and split amounts, and get branch coverage thresholds as they are added (`AGENTS.md` rule 8).
