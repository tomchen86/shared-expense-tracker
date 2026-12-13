# Sync

## Purpose

Sync of shared ledgers: the rules every phone uses to merge its own changes and others' into one result, how the mobile app writes a shared ledger's changes as events and how it applies received events, how the API stores and relays encrypted events for the phones (SYNC-45.2 to SYNC-64.1, SYNC-378.1) and how it clears the events and data it no longer needs to keep (SYNC-134.3 to SYNC-148.1, SYNC-379.1), and how the mobile app syncs a shared ledger with the API: encryption, download, upload, and when to sync (SYNC-66.1 to SYNC-79.1, SYNC-82.1 to SYNC-97.1, SYNC-160.2, SYNC-161.1), and how a phone that has fallen behind fills in its data from another member phone's snapshot (SYNC-162.1 to SYNC-173.1). The rules sit in `packages/domain` as pure functions: they read no clock, use no randomness, and compare strings without depending on the language setting, so every phone computes the same result (ADR-0016). The domain package only judges and merges the events given to it; the mobile app writes changes as events waiting to upload (SYNC-20.1 to SYNC-27.2, SYNC-33.1 to SYNC-35.1, SYNC-38.1, SYNC-410.1, SYNC-411.1), and judges and merges received events, then writes them into the data of expenses, categories, groups and members (SYNC-28.3 to SYNC-32.1, SYNC-36.4, SYNC-37.1, SYNC-39.1 to SYNC-44.1).

A record is one piece of synced data in a shared ledger, of eight kinds: expense, category, group, member, invite, "not a duplicate", roster and repayment, identified by its kind and ID. Each record is divided into units (SYNC-5.2, SYNC-6.2, SYNC-80.2, SYNC-200.1, SYNC-250.2, SYNC-380.1), and a merge replaces a unit as a whole. An event is one change: it changes one unit or several units of one record, or permanently deletes that record; a record's first event carries every one of its units, with only an expense's store and a category's icon as exceptions: for an expense with no store, the first event does not carry that unit (SYNC-5.2); a category's icon may be absent from the first event, and a category for which no icon has been chosen or received does not have that unit (SYNC-469.1); this app writes it in an event of its own (SYNC-472.3), records it, when a group becomes a shared ledger, for the categories with a chosen icon (SYNC-473.1), and stores a received icon in the category (SYNC-474.2). Which fields an event has, and their types, are defined in the code of `packages/domain`. Every event carries a format version, and the rules written here are those of format version 1. Moving an expense to the trash or restoring it (ledger) changes the unit "whether it is in the trash"; it is not a permanent deletion.

A stamp is made of milliseconds, a counter and a device ID (SYNC-1.1); each event has one, and every unit it changes uses that one. The corrected time is the phone's clock plus the clock offset between it and the server (ADR-0015). The latest stamp the phone has seen is the latest stamp among the events it has merged, its own changes included (SYNC-15.1); after an export file is imported, those this phone had seen before the import and those in the export file count too (BACKUP-27.1). The version a unit is based on is the stamp that unit had on that phone when the change was written, except that for a change saved on Edit Expense, and for a name, color and icon saved on the category form, it is the unit's stamp when the form opened (SYNC-23.5, SYNC-476.1, SYNC-472.3); when the unit did not exist before, none is carried. The received time is the time the API received the event, the same for one event on every phone; a phone judging its own changes it has not sent yet has no received time.

Judging looks only at one event and its envelope, and its result is that the event can be applied, that it is not applied, or an unsupported format version (SYNC-3.1 to SYNC-10.2, SYNC-65.1, SYNC-451.1, SYNC-467.1, SYNC-468.1), so every phone judges the same event the same way; an event not applied is not merged, as if it did not exist. The envelope is the event's received time and the uploader's device ID, that is, the device ID of the phone that uploaded this event, the same for one event on every phone; a phone judging its own changes it has not sent yet has no envelope. Merging is folding an event that can be applied into the record it refers to (SYNC-11.1 to SYNC-13.1, SYNC-15.1 to SYNC-17.1, SYNC-19.2, SYNC-382.1 to SYNC-388.1, SYNC-470.1, SYNC-471.1). The merged result is the value and stamp of each of this record's units; once a record is permanently deleted, only its tombstone is left, that is, the stamp of the event that deleted it. The phone's own money change is the stamp of the event with which this phone itself last changed an expense's money unit, and the content of that unit; whether another phone's event has overwritten it is decided by comparing these two only (SYNC-14.2); the same goes for the phone's own money change to a repayment (SYNC-384.1).

In the scenarios below, a stamp is written as "milliseconds/counter/device ID", for example `2000/0/phone-a`. Dinner is this expense: the title "Dinner", the date `2025-03-14`, no note, the category Food & Dining, `#D81B60`, the money unit 10001 USD, Casey paying 10001, the shares, in order, Blake 3334, Taylor 3334, Casey 3333, not in the trash; the stamp of its first event is `1000/0/phone-a`.

Repayments, stores and splits (SYNC-380.1 to SYNC-391.2, SYNC-435.1 to SYNC-438.1, ADR-0058): a repayment is a kind of record of a shared ledger, saying that one member paid money back to another. It has three units: date, money unit and whether it is in the trash (SYNC-380.1); a repayment's money unit is the amount, the currency, the payer and the receiver: the payer is the one who paid the money back, and the receiver is the one who received it. It has no title, note or category, and merges unit by unit as an expense does (SYNC-382.1 to SYNC-385.1). The store is an expense's seventh unit (SYNC-5.2): the store name, the address and the location, the location being a latitude and a longitude; this unit's value can also be "no store", which is the value after the user removes the store. An expense may never have this unit, and an expense without it has no store; where an expense's six units are mentioned below, they are the six other than the store. The store is merged as a whole (SYNC-386.1, SYNC-387.1). A split, in this spec, is an item an expense's money unit may have (SYNC-381.1), also written as the split the money unit carries; the split chosen on the form (ledger's LEDGER-282.3) is written as one by the phone that saves (SYNC-435.1), and once the other members' phones receive it, the split of that expense (LEDGER-287.4) is the one it gives (SYNC-391.2). The split the money unit carries says how the expense's shares were reached: the way the form shows, the people sharing, the amounts row by row, and how the rest is split; a row of a split is one of the assigned amounts, for example an item of By item. Every phone calculates and shows with the shares; the domain package neither computes shares from the split nor compares the two. The split is replaced together with the amount, currency, payments and shares (SYNC-12.2), and two money units are the same only if their splits are the same too (SYNC-14.2, SYNC-388.1). On the mobile app's side, repayments sync as expenses do: the repayments this phone records, edits, deletes and restores are all written as events (SYNC-420.1 to SYNC-423.1, SYNC-427.2), a received repayment is a repayment of this group, shown on screen and counted in the net (SYNC-389.3), and repayments also have the amount mark and changes not applied (SYNC-424.1 to SYNC-426.1). The store syncs like an expense's other units: this phone writes the store on the form into the event (SYNC-22.3, SYNC-23.5), records it for the expenses with a store when a group becomes a shared ledger (SYNC-410.1), and stores a received store in the expense and shows it as usual (SYNC-390.3); stores and store removals not yet sent, which an app that did not yet sync expenses' stores left on this phone, are written as events before uploading when syncing (SYNC-411.1). Splits sync too: this phone writes the form's split into the event's money unit (SYNC-22.3, SYNC-23.5, SYNC-435.1), but not Equally, because an expense that carries no split and whose shares are the result of an even split is Equally on every phone anyway (LEDGER-287.4); when a group becomes a shared ledger, it records the split for every expense (SYNC-436.1); on every phone, an expense's split is the one its money unit gives, and it changes when another phone replaces the money unit (SYNC-391.2, ledger's LEDGER-288.3); splits not yet sent, which an app that did not yet sync splits left on this phone, are written as events before uploading when syncing (SYNC-437.1); once the members' phones have all synced, every expense's split and shares are the same (SYNC-438.1).

The domain scenarios for these three follow the writing above. Blake's repayment is this repayment: the ID `payback`, the date `2025-03-20`, the money unit 5000 USD, the payer `blake`, the receiver `casey`, not in the trash; the stamp of its first event is `1000/0/phone-b`. Starbucks is this store: the store name "Starbucks Taipei 101", the address "No. 7, Section 5, Xinyi Road, Xinyi District, Taipei City, Taiwan 110", latitude 25.033964, longitude 121.564468; Night market stall is a store with only the store name "Night market stall", and neither an address nor a location. Dinner's even split is: the way Equally, the people sharing, in order, `blake`, `taylor`, `casey`, no rows, the rest split evenly among everyone. Dinner's items is this split: the way By item, the people sharing, in order, `blake`, `taylor`, `casey`, the rows, in order, 4001 for "Pizza" and 6000 for "Drinks", each for everyone, the rest split evenly among everyone.

The scenarios of the mobile app's side (SYNC-389.3 to SYNC-391.2, SYNC-410.1, SYNC-411.1, SYNC-420.1 to SYNC-428.1, SYNC-435.1 to SYNC-438.1) follow the mobile app's scenarios below, and those that go through a snapshot also follow the snapshot scenarios; what this phone's snapshot has means the records in the snapshot it generates for this shared ledger at that moment (SYNC-114.3). "another phone's repayment" is a repayment `phone-b` records: date `2026-10-30`, 5000 USD, Taylor as the payer and Casey as the receiver, written as their member IDs in Brisbane, not in the trash; unless stated otherwise, the stamp of its first event is `T+120000/0/phone-b`. Starbucks and Night market stall are the two stores above. Dinner's items and Dinner's even split are the two splits above, with the people in them written as Blake's, Taylor's and Casey's member IDs in Brisbane. "the event with items" is the event in which `phone-b` changes Dinner's money unit to one whose amount, currency, payments and shares are all the same as those stored at that moment, and which carries Dinner's items besides; unless stated otherwise, its stamp is `T+120000/0/phone-b`, and the version it is based on is the stamp Dinner's money unit has at that moment.

Repayments on the mobile app's side (SYNC-389.3, SYNC-420.1 to SYNC-428.1): this group's repayments, or the repayments it stores, are the repayments ledger stores (LEDGER-344.1); the payer of a repayment's record is its payer, the receiver its receiver, and the repayments a shared ledger stores are the merged result (SYNC-389.3). This phone's own money change to a repayment is the stamp of the event with which it last wrote this repayment's money unit itself, and the content of that unit (SYNC-424.1), kept only on this phone. An overwritten repayment and a repayment that needs review follow what is said for expenses (below, "The amount mark"): a repayment that needs review is a repayment that has been overwritten, is not in the trash, and whose stored money unit differs from the unit the own money change records; the current unit is its stored amount, currency, payer and receiver, and your unit is the unit the own money change records; two units are the same when the amount, currency, payer and receiver are all the same (SYNC-384.1). A repayment recorded only on this phone is a repayment a shared ledger stores while the local data has no record of it; a repayment whose record lacks units is a repayment a shared ledger stores for which the local data records fewer than three units and no tombstone, a repayment recorded only on this phone included (SYNC-427.2). The screens that show the new data after applying do not include New Repayment and Edit Repayment already open (ledger's LEDGER-390.1). Unless stated otherwise, these scenarios have Dinner; "Taylor's repayment" is the one this phone then records on Brisbane's New Repayment: From is You, To is Casey, the amount "50.00", the date `2026-10-30`, that is, 5000 USD, the payer Taylor, the receiver Casey, and its first event is `T+60000/1/phone-a`; "changing the repayment to 60.00" is changing the amount to "60.00" on Edit Repayment of Taylor's repayment and tapping Save, which writes the event `T+60000/2/phone-a`; "another phone's 90.00" is the event in which `phone-b` changes Taylor's repayment's money unit to 9000 USD, the payer Taylor, the receiver Casey; unless stated otherwise, its stamp is `T+120000/0/phone-b` and the version it is based on is `T+60000/1/phone-a`, so the phone that wrote it has not seen that 60.00. With only Dinner, your net on Brisbane's screen is "You owe: $33.34"; with Taylor's repayment or another phone's repayment as well, it is "You're owed: $16.66".

On the mobile app's side, a shared ledger is a group that has become a shared ledger on this phone (SYNC-20.1), and its records are this group, its members and former members, its categories, its expenses, its invites (sharing), its "not a duplicate" records (SYNC-203.1), its roster and its repayments (SYNC-389.3, SYNC-420.1), archived categories, expenses in the trash and repayments in the trash included; an invite's events are written when an invite is created and revoked (SHARING-97.1, SHARING-102.1), and for applying them, see SYNC-81.1; the roster is this shared ledger's roster records, one for each phone that has joined (SYNC-250.2), written when a member approves a join request (SHARING-196.2) and changed to represent no one when the phone leaves (SHARING-271.1); together with who this phone is, it decides the user ID stored for each member (SYNC-251.2): the members with a phone are the members with a stored user ID, that is, your member in this shared ledger, and the members whom another phone's entry in the roster represents while that entry's user ID is not your user ID; the members another phone represents are the members whom another phone's entry in the roster represents, whatever that entry's user ID, and the exceptions of removal and "whether it is removed from the group" look at this kind (SYNC-36.4, SHARING-270.2); personal expenses, personal categories and groups that are not shared ledgers yet are not a shared ledger's records. When a group becomes a shared ledger (invites) is not covered here. This phone's device ID is the device ID given to the mobile app when the group became a shared ledger. Before the phone has learned the clock offset from the server, the corrected time is the phone's clock. The local data records, for each record of a shared ledger, each unit's value and stamp and its tombstone, and the latest stamp the phone has seen; the data of expenses, repayments, categories, groups and members (ledger, categories, groups) stores the merged result. A record's creation stamp is the earliest stamp among the events it has merged; for a record that already existed when the group became a shared ledger, it is the stamp given to it then. The events waiting to upload are the events this phone has written and not uploaded yet, each with its own event ID and the shared ledger it belongs to, in the order they were written. A received event is an event the API relayed, already decrypted, with its event ID, the device ID that uploaded it, its received time and its content; applying is judging, merging and storing the received events given at one time (SYNC-28.3). The screens that show the new data after applying do not include the expense forms already open (New Expense and Edit Expense): what is filled in on the form, and the groups, members and categories it lists, do not change because of applying. An event's size is the number of bytes of its content written as JSON (JavaScript's `JSON.stringify`, with no extra spaces) and encoded in UTF-8, plus the 41 bytes encryption adds (ADR-0015, ADR-0021).

In the mobile app's scenarios, this phone's device ID is `phone-a` and another phone's is `phone-b`; the name is Taylor, Brisbane is a group Taylor created that Casey and then Blake joined, and Tokyo is another group, each with nine default categories (CATEGORIES-2.1). T is the milliseconds of `2026-10-30T04:00:00Z`: unless stated otherwise, Brisbane becomes a shared ledger at the corrected time T, Tokyo is not a shared ledger, and the changes after that all happen at the corrected time T+60000, so the stamps of the events this phone writes are, in order, `T+60000/0/phone-a`, `T+60000/1/phone-a`, and so on. Dinner in these scenarios is the one added on New Expense in Brisbane (LEDGER-54.3): 10001 USD, `2026-10-30`, Food & Dining, no note, Casey paying, the shares, in order, Blake 3334, Taylor 3334, Casey 3333. Lunch is an expense `phone-b` added: 3000 USD, `2026-10-30`, Food & Dining, no note, Casey paying, the shares, in order, Taylor 1500, Casey 1500, not in the trash. Unless stated otherwise, another phone's events all have the milliseconds of their stamp as their received time, and the device ID of their stamp as the uploader's device ID.

The amount mark (SYNC-129.1 to SYNC-133.1): the mobile app records in the local data this phone's own money change for a shared ledger's expenses (SYNC-129.1); it is kept only on this phone and is not written into events; after the user chooses Keep Current (SYNC-131.1), this phone no longer records the one for that expense. Two money units are the same when, compared as SYNC-14.2 says, the amount, the currency, each payment's and each share's participant, amount and order, and the split are all the same (SYNC-391.2). An overwritten expense is an expense for which this phone has applied an event that overwrites its own money change (SYNC-130.1), or has imported a snapshot whose money unit is later than its own money change and different in content (SYNC-168.1), and which the user has not resolved yet. An expense that needs review is an expense that has been overwritten, is not in the trash, and whose stored money unit differs from the unit the own money change records; the current unit is its stored money unit, and your unit is the unit the own money change records. The mark is what the mobile app shows on an expense that needs review: a line on the card, the block at the very top of the details screen (ledger), and the count on the group's screen (groups). The phone that wrote the current unit is the device ID of the stamp the local data records for the money unit; when its entry in the roster represents a member of this group, the block names that member (ledger's LEDGER-414.1, for repayments LEDGER-415.1). When the form opened is the moment Edit Expense brings in this expense (LEDGER-16.1, LEDGER-55.5); events applied while the form is open do not change the form, and saving writes only the units the user changed (SYNC-23.5). When this phone's local data goes back to an earlier state (SYNC-92.2), the own money change and the overwritten flag go back with it. These scenarios follow the mobile app's scenarios: "changing the amount to 120.00" is changing the amount to "120.00" on Dinner's Edit Expense and tapping Save, which writes the event `T+60000/1/phone-a`, whose money unit is 12000 USD, Casey paying 12000, the shares, in order, Blake 4000, Taylor 4000, Casey 4000; "another phone's 90.00" is the event in which `phone-b` changes Dinner's money unit to 9000 USD, Casey paying 9000, the shares, in order, Blake 3000, Taylor 3000, Casey 3000; unless stated otherwise, its stamp is `T+120000/0/phone-b`, and the version it is based on is `T+60000/0/phone-a`, the event adding Dinner, so the phone that wrote it has not seen that 120.00.

The possible duplicate mark (SYNC-200.1 to SYNC-204.1, ADR-0035): two expenses are the same when their date, amount and currency are all the same: the date is the value of the expense's date unit, and the amount and currency are those of the money unit; payments, shares, title, note and category are not compared. Which phone recorded an expense depends on the device ID of its creation stamp; an expense that already existed when the group became a shared ledger has as its creation stamp the one given to it then (SYNC-20.1), so the phone that made the group a shared ledger recorded it. A "not a duplicate" record is a kind of record of a shared ledger, saying two expenses are not the same one (SYNC-200.1); it is written when the user chooses Not a Duplicate (SYNC-203.1), written as events like other records, synced to every member phone and put into snapshots; once written, it is never changed and cannot be deleted. A pair is two expenses in the same shared ledger that are the same and were recorded by different phones, the two both having content to show and not being in the trash, and for which this shared ledger has no record saying they are not duplicates. In a pair, the one with the later creation stamp is the possible duplicate, and the one with the earlier is the expense it may duplicate; every phone works this out by the same rule (SYNC-201.1), so every phone points to the same one. A phone works out only the pairs in which it recorded one of the expenses, so a pair of expenses is a possible duplicate only on the two phones that recorded them, not on the other member phones. All of this is worked out from what the local data stores now, and the phone does not record separately which expense had a mark (SYNC-202.1): when the two are no longer the same, one of them goes into the trash, or a record saying they are not duplicates appears, they are no longer a pair; when they are the same again, or restored from the trash, and there is no such record, they are a pair again. The possible duplicate mark is what the mobile app shows on a possible duplicate: a line on the card and the block on the details screen (LEDGER-156.1 to LEDGER-161.1); the expenses with a mark are the expenses that need review and the possible duplicates, and the count on the group's screen counts them (GROUPS-107.3). These scenarios follow the mobile app's scenarios. "another phone's Supper" is an expense `phone-b` added: the title "Supper", 10001 USD, `2026-10-30`, Food & Dining, no note, Blake paying 10001, the shares, in order, Blake 5001, Taylor 5000, not in the trash; unless stated otherwise, the stamp of its first event is `T+120000/0/phone-b`, later than Dinner's `T+60000/0/phone-a`, so after it is applied, Supper is the possible duplicate and Dinner the expense it may duplicate. "an earlier Supper" is the same expense, with `T+30000/0/phone-b` as the stamp of its first event, earlier than Dinner's, so Dinner is the possible duplicate and Supper the expense it may duplicate. "an event saying Dinner and Supper are not duplicates" is the first event of a "not a duplicate" record whose value of "the two expenses" is the IDs of these two; unless stated otherwise, `phone-b` wrote it at `T+180000/0/phone-b`.

Changes not applied (SYNC-350.1 to SYNC-352.1, ADR-0043): the events this phone uploaded are those received events whose uploader's device ID is this phone's device ID in this shared ledger; only the uploader's device ID is looked at, not which device the event's stamp names, nor whether this phone still remembers writing it. A record's received result is the result of merging only these: the units and stamps given to it when the group became a shared ledger (SYNC-20.1), the received events that can be applied that this phone has applied (SYNC-28.3), those this phone uploaded included, and this record's content in the snapshots it has imported (SYNC-99.1). A change this phone writes counts in the received result only once its event is downloaded back and judged to be one that can be applied; until then, the merged result of that record is the received result with these events not yet received merged into it. Phones that receive the same events all have the same received result. A change not applied is one of the events this phone uploaded that was judged not applied (SYNC-31.2), which the user has not dismissed yet: the mobile app records it in the local data (SYNC-350.1) and rolls back what it changed to the received result (SYNC-351.1), so that record is the same as on the other phones, and tells the user on the group's screen (groups, ledger), until the user dismisses it (SYNC-352.1). It is kept only on this phone and is not written into events; the mobile app does not send that change again for the user. A change not uploaded yet has no envelope, and judging it never makes it not applied because of the clock or the device (SYNC-9.1, SYNC-65.1), so an event becomes a change not applied only once it is downloaded back; a snapshot carries only the merged result, not the events not applied, and importing a snapshot produces no change not applied. The events sent when a join request is approved, that is, the events of the new member and of the roster record, and the events sent when the group's key is rotated, that is, the events of the member leaving and of the roster record, are all stored in the local data only once they are downloaded back (sharing's SHARING-196.2, SHARING-199.1, SHARING-271.1, SHARING-273.1), so when one of them is not applied, this phone has nothing it changed to roll back, and only records it as a change not applied. When this phone's local data goes back to an earlier state (SYNC-92.2), the changes not applied and the received results go back with it. These scenarios follow the mobile app's scenarios. "there is Lunch" is the first event of `phone-b` adding Lunch having been applied; in these scenarios, its stamp is `T+10000/0/phone-b`, so every unit of Lunch is in the received result. "its own event is not applied" is one event waiting to upload of this phone, with its event ID and content, being given to be applied as a received event, with `phone-a` as the uploader's device ID and a received time an hour earlier than the milliseconds of its stamp, so it is not applied because of the clock; unless stated otherwise, it is the last event this phone wrote. "its own event is received" is the same event given to be applied in the same way, with the milliseconds of its stamp as its received time, so it can be applied.

The event API is the API's three requests that store and relay a shared ledger's events for the phones (ADR-0003, ADR-0016, ADR-0024): creating a group is `PUT /groups/<group ID>`, with no body; uploading is `POST /groups/<group ID>/events`, with a JSON body; downloading is `GET /groups/<group ID>/events?after=<cursor>`. All three are signed requests, which pass sharing's checks on signed requests before the rules here come in. Which fields the upload's body and each response have, and their types, are defined in the code of `packages/domain`, and the mobile app and the API use the same copy (SYNC-53.1, SYNC-62.3); the API answering that a group is created, answering with the uploaded events' sequence numbers, and returning a page all mean status code 200 and a response that passes SYNC-62.3's judging. A group on the API is what the API records for a shared ledger: the group ID, the member phones, the current key epoch, and the events it stores; the group ID is the ID of that group on the phone, a lowercase version 4 UUID. Member phones are the devices the API records in this group; the phone that created the group is its first member phone, other phones become member phones when a member approves their join request (sharing's SHARING-173.2), and stop being member phones once removed by another member phone or after leaving themselves (SHARING-250.1, SHARING-254.1). The key epoch is the number of the group key the phones encrypt events with (ADR-0015), and the API knows only the number; a new group's is 1, and it moves to the next when a member phone rotates the key (SHARING-250.1). A group needs a key rotation during the time after a member phone has left or been replaced by moving to a new phone, until a member phone that stays rotates the key for it (SHARING-254.1, SHARING-256.1, SHARING-314.2).

To the API, an event is an event ID and a content a phone uploads: the event ID is a lowercase version 4 UUID the phone gives (SYNC-21.1); the content is 41 to 65,536 bytes, that is, the event after the phone encrypts it (ADR-0021), which the API does not interpret, written in lowercase hexadecimal in requests and responses; the 41 bytes are the format version, nonce and authentication tag encryption adds beyond any content (SHARING-1.1), so anything shorter cannot be an encrypted event. When the API stores an event, it also records: the uploader's device ID, that is, the device ID of the phone that sent that upload request; the key epoch that request names; the size, that is, the number of bytes of the content; the sequence number, that is, the event's place in this group's order, from 1, one after another; and the received time, that is, the API's time at that upload (sharing). A group's latest sequence number is the greatest of the sequence numbers it has given to events, and 0 while it has given none. The size of the events a group stores is their sizes added up. A cursor is a sequence number, meaning the phone has stored the events up to and including that sequence number, and 0 while it has none yet; a download asks for the events after the cursor. A page is the events one download returns, and whether this group has more events after this page. A phone's progress in a group is the cursor carried by its latest download that got a page, the answer that a snapshot is needed (SYNC-136.2) or the answer to continue from here (SYNC-171.1), and the API's time then.

The event API refusing a request means answering with a refusal that carries a reason and not doing what the request asks: every group's member phones, key epoch, events and progress are exactly as they were before it arrived. The reason is invalid body (the same reason as sharing's, status code 400), not a member (403), too many groups (429, SYNC-378.1), key rotation needed (409, sharing's SHARING-256.1), key epoch (409) or group full (413). A request the event API refuses has already passed sharing's checks, so it still counts toward this device's request count, and its nonce is used up too (SYNC-60.3). The event API has only these three requests: the same path with another method is not a request of the event API (SYNC-63.1).

The API's scenarios (SYNC-45.2 to SYNC-64.1, SYNC-378.1) follow sharing's API scenarios: T is `2026-11-18T06:32:00Z`, that is, 1794983520000, not the T of the mobile app's scenarios above; Taylor's phone and Casey's phone each have the device ID sharing gives, and are both registered; unless stated otherwise, the API's time is T. Brisbane is the group ID `9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8`, and Tokyo is `c4a1e2d3-5b6f-4a7c-9d8e-0f1a2b3c4d5e`; unless stated otherwise, Brisbane has already been created by Taylor's phone and has no events, and Tokyo has not been created yet; but in the scenarios of SYNC-378.1 and SYNC-379.1, SYNC-47.2's "one phone at the limit" and "two phones at the limit", and SYNC-60.3's "the form before too many groups", Brisbane has not been created yet, unless the scenario says otherwise. In these scenarios, a phone "created n groups at a time" means it sent one request to create a group at that time with each of n new group IDs, and all were created. Events A, B, C and so on each have an event ID of their own; unless stated otherwise, their content is 200 bytes, uploaded under key epoch 1. When a scenario says a phone is a member phone of a group it did not create, the test recorded it as a member phone directly, without the request to approve joining (sharing).

The cleanup is the API deleting by itself what it no longer needs to keep (ADR-0033). It is a function of the API that is given only the database and the API's time; on Cloudflare Workers, Cron triggers it (SYNC-145.2), and on Node it is called directly, which is how the tests run it. The cleanup deletes: the events every member phone in each group has (SYNC-134.3) and the events received more than 30 days ago (SYNC-135.1), the snapshots that do not connect to the events (SYNC-147.1) and the snapshots started more than 30 days ago (SYNC-148.1), the cards of expired invites (SYNC-142.1) and the join requests under them (SYNC-151.1), the request records and registration records sharing's checks no longer need (SYNC-143.1, SYNC-144.1), the group-creation records 24 hours old (SYNC-379.1), the moves that expired without finishing (SYNC-321.2), and the records of moves whose finishing phone is no longer in any of its groups (SYNC-322.2); it also treats a phone that was approved but has downloaded no events for more than 30 days as having left (SYNC-152.1); it deletes nothing else and removes no other phone (SYNC-141.6). A member phone has an event when the API records its progress in this group and that progress's cursor is no smaller than this event's sequence number; a member phone with no progress yet has no events. In a group, the cleanup deletes only from the start: it deletes every event up to and including some sequence number, so the sequence numbers of the events a group stores follow one after another, with no gap. The sequence number a group is cleared to is the greatest sequence number among the events the cleanup has deleted in this group, and 0 while it has deleted none; the events a group stores are those whose sequence number is greater than it, up to the group's latest sequence number. An event the cleanup deletes is no longer in the group: its content does not stay in the database, its size no longer counts in the size of the events the group stores (SYNC-138.1), and its event ID, uploaded again, is an event the group does not have yet (SYNC-139.1). The answer that a snapshot is needed is another kind of answer the API gives a download (SYNC-136.2): status code 410 and a body that passes SYNC-137.1's judging. It is not a refusal of the event API, because the API still records the progress. For how the phone fills in its data after getting it, see SYNC-164.1; for the API answering to continue from here instead when no member phone can make a snapshot, see SYNC-171.1. The handovers an approval leaves (SHARING-185.1) and the key boxes a key rotation leaves (SHARING-260.2) are not deleted by the cleanup because of how long they have been kept: they go with the member phone, and are deleted together only when the cleanup treats that phone as having left (SYNC-152.1).

The cleanup's scenarios (SYNC-134.3 to SYNC-145.2, SYNC-147.1, SYNC-148.1, SYNC-152.1 and SYNC-379.1) follow the API's scenarios above, and those with snapshots also follow S, S2, S3 and "uploading S" of the API's snapshot scenarios. D is a day, 86,400,000 milliseconds. "cleanup at a time" is running the cleanup once with that time as the API's time, and at T+1,000 when no time is given; the cleanup does not change the API's time when it handles requests. Unless stated otherwise: Casey's phone is also a member phone of Brisbane, and Taylor's phone uploads the events at T; saying a phone's progress is cursor n means the cursor its latest download carried is n. Saying an event is deleted means its content cannot be found in the database; saying it is still there means its content is still in the database. Saying a snapshot is deleted means the content of none of its chunks can be found in the database; saying it is still there means the content of every chunk of it that was stored is still in the database. SYNC-152.1's scenarios also follow the API scenarios of sharing's approval: the invite with code A, request P, snapshot S, K, B, E and "Approving Casey", so in these scenarios Casey's phone is not a member phone before it is approved; unless stated otherwise, the approval is at T.

The mobile app syncing with the API (SYNC-66.1 to SYNC-79.1, SYNC-82.1 to SYNC-97.1, SYNC-160.2): syncing a shared ledger is this phone first downloading for it, then uploading, and downloading once more after the upload is confirmed (SYNC-68.3, SYNC-160.2), and, when all of that is done and a response listed member phones that need a snapshot, lastly uploading snapshots for them (SYNC-166.1). The downloads at the start of a sync are the downloads before the upload; the downloads after the upload are those of SYNC-160.2. The requests a sync sends are all sharing's sending a request, to the API URL this build sets, so every one is signed, the phone first creates and registers a device identity when it has none yet, and on a wrong clock and on too many requests it sends again as sharing says. This phone's cursor in a shared ledger means it has stored the events up to and including this sequence number, and it is stored in the local data; it is 0 when the group has just become a shared ledger. A group key is the 32-byte key of one key epoch of a shared ledger (ADR-0015), an entry in the secure store (SYNC-66.1); for how a new key is generated and given to other phones, see sharing (SHARING-272.1, SHARING-278.1); it is deleted when the group becomes a read-only copy (SYNC-302.1). This phone's key epoch in a shared ledger is recorded in the local data: it is the greatest of the epochs for which it has stored a group key for this shared ledger, and 1 while it has stored none (SYNC-94.1). Encrypting and decrypting events uses sharing's encryption tools (SHARING-1.1 to SHARING-4.2), so the number of bytes of the ciphertext is the event's size. The API confirming an upload means the API answering with the uploaded events' sequence numbers (SYNC-50.1), with the response listing every event ID of the request, in the request's order, no more and no fewer. A sync ends when it sends no more requests and no longer changes the local data: it is done, or it stopped partway. A request getting no response means the response did not reach the phone, or the mobile app gave up on it after waiting 60 seconds (SYNC-97.1). Trying again later means continuing from the local data the next time this shared ledger syncs (SYNC-88.1, SYNC-89.4, SYNC-371.1, SYNC-372.1, SYNC-318.1); the mobile app does not time a retry of its own. How far ahead an event waiting to upload's stamp is, is its milliseconds minus the corrected time; for the check, see SYNC-84.1 to SYNC-87.1, and whether it has been checked is recorded in the local data too. The app opening means the app being launched, or coming back to the foreground from the background. When this phone's local data goes back to an earlier state, all of these go back with it (SYNC-92.2).

The sync scenarios (SYNC-66.1 to SYNC-79.1, SYNC-82.1 to SYNC-97.1, SYNC-160.2) follow the mobile app's scenarios: T is the milliseconds of `2026-10-30T04:00:00Z`, and Brisbane is a group Taylor created that Casey and then Blake joined, with nine default categories. Taylor's phone and Casey's phone are Brisbane's two member phones, each with its own device identity, both registered, with device IDs written as A and B, which the events' stamps also use, for example `T+60000/0/A`. Unless stated otherwise: the two phones each made Brisbane a shared ledger at T, after which the phones' clocks and the API's time are all T+60000 and the clock offset is 0; the secure stores of the two phones each have the same group key for Brisbane's key epoch 1, and Brisbane's key epoch on the API is 1, with no events; neither of the two phones has events waiting to upload, and the cursors are 0; Tokyo is not a shared ledger; Dinner, Lunch, Taxi and Coffee are Brisbane's expenses. These scenarios do not go through the feature that joins a shared ledger (sharing), and Casey's phone is set up by the test directly: its local data is a copy of Taylor's phone's from before Brisbane became a shared ledger, the two phones then each make Brisbane a shared ledger, the test records it as a member phone on the API, and the test also puts the group key of key epoch 1 into the secure stores of the two phones; a scenario saying a phone stores the group key of an epoch means it stores it as SYNC-94.1 says. A scenario that says "sync" without naming a shared ledger means syncing Brisbane; saying a phone uploaded something means it has synced after storing those changes; download requests are written as after=<cursor>; when a scenario says the API answers a request in a way the real API would not, the test answers for the API.

A snapshot is all the records of a shared ledger as merged on one phone up to a moment, with only the invites that have not expired and have not been revoked (SYNC-114.3), for phones that do not have this data yet: a new member's phone, and a phone offline too long, for which the API no longer has the events it wants (ADR-0016, ADR-0028). How snapshots are uploaded and imported when joining is approved is not covered here; for how a phone that has fallen behind fills in its data with one, see SYNC-162.1 to SYNC-173.1; snapshots the recipient phone has not taken are deleted by the API's cleanup (SYNC-147.1, SYNC-148.1). Which fields a snapshot's content has, and their types, are defined in the code of `packages/domain`, and the rules written here are those of snapshot format version 1: the snapshot's format version, the greatest event format version among the events it covers, the group ID, the sequence number it covers, the category ID of the group's Uncategorized, and a list of records. A record in a snapshot is the merged result of this record (each unit's value and stamp, or its tombstone), its creation stamp, and whether it is a record that already existed when the group became a shared ledger: if it is, its creation stamp is fixed at the one given to it then (SYNC-20.1), and does not change even when an earlier event is merged later. The sequence number it covers being n means the events up to and including sequence number n are all merged into this snapshot, and the phone that gets it continues downloading from sequence number n+1. The domain package judges a snapshot's content (SYNC-98.7) and merges a record in the snapshot into the same record the phone already has (SYNC-99.1).

The snapshot API is the API's three requests that store snapshots for a while and hand them on for the phones (ADR-0028), all signed requests, which pass sharing's checks on signed requests first: uploading a chunk is `PUT /groups/<group ID>/snapshots/<snapshot ID>/chunks/<number>`, with a JSON body; asking whether there is a snapshot is `GET /groups/<group ID>/snapshot`; downloading a chunk is `GET /groups/<group ID>/snapshots/<snapshot ID>/chunks/<number>`. Which fields the body of the request uploading a chunk and each response have, and their types, are defined in the code of `packages/domain`, and the mobile app and the API use the same copy (SYNC-100.1); the API answering that it is stored, answering which snapshot there is, and returning a chunk all mean status code 200 and a response that passes SYNC-100.1's judging. To the API, a snapshot belongs to a group and is for one phone, the recipient phone, which the uploading phone names. It has a snapshot ID, a lowercase version 4 UUID the uploading phone gives, compared only with the snapshots of the same group; the uploader's device ID, that is, the device ID of the phone that sent the zeroth chunk; and the snapshot's four items: the recipient device ID, the key epoch, the sequence number it covers and the chunk count, which every request uploading a chunk carries. The snapshot's start time is the API's time when the API starts this snapshot (SYNC-101.1), which the API records with the snapshot; neither requests nor responses carry it. The chunk count is 1 to 64. A chunk has a number and a content: numbers start at 0 and are smaller than the chunk count; the content is 41 to 262,144 bytes, that is, a part of the snapshot after the phone encrypts it, which the API does not interpret, written in lowercase hexadecimal in requests and responses. A complete snapshot is a snapshot every chunk of which has been stored. A group stores at most one snapshot for one recipient phone. The size of the snapshots a group stores is the number of bytes of the content of every chunk stored of each of its snapshots, added up. The snapshot API refusing a request is, as for the event API, answering with a refusal that carries a reason and not doing what the request asks; the reason is the event API's invalid body (400), not a member (403) and key epoch (409), or the snapshot API's own no snapshot (404) and snapshots full (413). A request the snapshot API refuses has also already passed sharing's checks, still counts toward this device's request count, and its nonce is used up too.

The API's snapshot scenarios (SYNC-101.1 to SYNC-113.1) follow the API's scenarios above. Unless stated otherwise: Casey's phone is also a member phone of Brisbane; S is a snapshot from Taylor's phone for Casey's phone, with a snapshot ID of its own, key epoch 1, covering sequence number 0, with 3 chunks in all, each chunk's content 200 random bytes; "uploading S" is Taylor's phone uploading its zeroth chunk and chunks 1 and 2, in order. S2 and S3 are other snapshots, each with a snapshot ID of its own, and the same as S wherever nothing else is stated.

The mobile app uploading a snapshot is generating a snapshot for a shared ledger, encrypting it and uploading it chunk by chunk for the named recipient device ID (SYNC-114.3 to SYNC-120.1); importing a snapshot is asking the API whether a group has a snapshot for this phone, downloading it, decrypting it, judging it, and then merging it into the local data (SYNC-121.1 to SYNC-128.3). Other features start the two; there are no screens for them here, nor is it set here when the open screens show the new data; each reports a result to the feature that started it. The requests they send are, like a sync's, sharing's sending a request, to the API URL this build sets; a request that has not finished receiving its response 60 seconds after it is sent is given up, as getting no response (SYNC-97.1).

The snapshot scenarios (SYNC-114.3 to SYNC-128.3) follow the sync scenarios. The new phone is the third phone: it has the app and its own personal data, and neither Brisbane nor Tokyo; it is already registered, with its device ID written as C; unless stated otherwise, the test records it as a member phone of Brisbane on the API and puts the group key of Brisbane's key epoch 1 into its secure store, and the snapshot is from Taylor's phone for the new phone. In these scenarios, Brisbane has no roster records, so none of Brisbane's members on the new phone has a user ID; which member is the new phone itself follows the roster (SYNC-251.2), which the approving phone writes (sharing). "decrypting the snapshot" is decrypting every chunk the API stores with the group key and SYNC-116.1's associated data, joining them in the order of their numbers, and reading the result as JSON. A phone's snapshot means the decrypted content of the snapshot it uploads at that moment.

Read-only copies (SYNC-300.1 to SYNC-302.1, SYNC-306.2, ADR-0041, ADR-0042): the state of a shared ledger that no longer syncs on this phone and can only be viewed. It has three reasons: not a member, which is the API saying this phone is not a member phone of this group (SYNC-300.1): it was removed by another member, or the group is no longer on the API; left, which is the user having left on this phone (sharing's SHARING-276.2); lapsed authorization, which is this phone being unable to read its own seed (SYNC-301.1), which is what happens after importing another phone's export file (backup's BACKUP-29.1). For a phone taken over by another phone, the reason is also not a member: the API's response refusing it carries a header besides, and the phone records that it was taken over (SYNC-330.2, ADR-0047), so the banner says it was taken over (groups' GROUPS-155.5). A read-only copy is still a group on this phone, and its records, cursor and events waiting to upload all stay in the local data; but what this spec and other specs say a shared ledger does—syncing, writing events, applying events, listing requests, showing marks—a read-only copy does none of (SYNC-302.1); for its screens, see groups, ledger and categories. A read-only copy does not turn back into a shared ledger by itself: the user can delete it from this phone (groups' GROUPS-158.1); when this phone is approved to join that group again, the imported snapshot replaces it (sharing's SHARING-289.6). These scenarios follow the sync scenarios; "Brisbane becomes a read-only copy", when nothing else is stated, is after the API answers not a member to this phone's download in Brisbane. When SYNC-304.1's scenarios say what the API returns, the test answers for the API.

Filling in (SYNC-161.1 to SYNC-173.1, ADR-0034): a phone that has fallen behind is a phone whose cursor in a shared ledger is less than the sequence number that group on the API is cleared to: its download gets the answer that a snapshot is needed (SYNC-136.2), the events no longer connect, and it has to fill in its data from another member phone's snapshot. The API records whether a member phone is waiting for a snapshot in a group, and the last time it was recorded as waiting: when the API answers its download that a snapshot is needed or to continue from here, and when it answers its request asking whether there is a snapshot with no snapshot (SYNC-108.2), it is recorded as waiting; when the API returns it a page, it is recorded as not waiting; a member phone that has never got any of these answers is not waiting. Uploads, refused downloads, the snapshot API's other requests and the cleanup do not change it. Asking whether there is a snapshot and having none counts too, because a member phone that does not have this shared ledger on it yet does not download events, so it cannot get the answer that a snapshot is needed: for example, the phone of a new member that arrives only after the snapshot for it was deleted by the cleanup (SYNC-148.1). A snapshot that connects is a complete snapshot the API stores for a phone, whose covered sequence number is no smaller than the sequence number the group is cleared to. A phone that keeps up is a member phone whose download gets a page: in a page's response, the API tells it which member phones are waiting for a snapshot (SYNC-162.1), it uploads snapshots for them (SYNC-166.1), and the phone that has fallen behind imports one when it syncs (SYNC-164.1). On the mobile app's side, a shared ledger is waiting for a snapshot from the moment a download at the start of its sync gets the answer that a snapshot is needed until one of its downloads gets a page, which is recorded in the local data (SYNC-165.1). When no member phone can make a snapshot, that is, every other member phone is also waiting for a snapshot and none has got more events from the API than this phone, the API does not answer that a snapshot is needed, and answers to continue from here instead, with the sequence number the group is cleared to (SYNC-171.1, SYNC-172.1): the mobile app moves the cursor to that sequence number and goes on syncing (SYNC-173.1), after which it keeps up and uploads snapshots for the other phones; this is what happens when a group with only one member phone falls behind. Events the API has confirmed but this phone's cursor does not cover yet are kept by the mobile app, and when it imports a snapshot or moves the cursor this way, it turns them back into events waiting to upload (SYNC-161.1), so the changes it wrote are not left only on this phone.

The scenarios of filling in: the API's (SYNC-162.1, SYNC-171.1) follow the cleanup's scenarios, and the mobile app's (SYNC-161.1, SYNC-164.1 to SYNC-170.1 and SYNC-173.1) follow the sync scenarios and the snapshot scenarios; D is a day, 86,400,000 milliseconds. "cleanup" is giving the API's time at that moment to the API's cleanup and running it once (SYNC-134.3 to SYNC-148.1). Unless stated otherwise, "Taylor's phone has fallen behind" starts like this: Casey's phone adds Lunch and syncs, and Taylor's phone does not sync; after that, the phones' clocks and the API's time are all T+60000+31D, the cleanup has deleted Lunch's event (SYNC-135.1), and the sequence number Brisbane is cleared to is 1. At that moment, Taylor's phone's cursor is 0, and Casey's phone's cursor is 1, so it keeps up.

The sync status (SYNC-310.1 to SYNC-320.1, ADR-0045): when all is well, sync cannot be seen on screen. The mobile app explains with a line of text on a shared ledger's screen only in three cases: it is waiting for a snapshot (SYNC-314.1), it has not synced for a long time (SYNC-315.1), or its latest sync got no response (SYNC-316.2); at most one of the three sentences shows (SYNC-317.2). An expense not uploaded yet has a clock icon on its card (ledger's LEDGER-240.1). A shared ledger's last sync time is the phone's clock when this phone last got a page for one of its downloads (SYNC-313.1). The API also records the time of each member phone's progress (SYNC-58.1), which member phones can ask for, for each member phone of the group (SYNC-310.1 to SYNC-312.1); the mobile app asks when Members opens (SYNC-320.1) and shows them on Members (groups' GROUPS-24.5); these two times are not the same thing: the API also records progress when it approves a phone to join, and when it answers that a snapshot is needed or to continue from here, while the phone's own time does not move at those times. A long time is 259,200,000 milliseconds, that is, 3 days. Besides the app opening, after a save, when a doorbell connection is established and when a ledger notification is received (SYNC-88.1, SYNC-89.4, SYNC-371.1, SYNC-372.1), the user pulling down on a shared ledger's screen also syncs once (SYNC-318.1). All of this is about shared ledgers only: read-only copies and groups that are not shared ledgers show none of it, and cannot be pulled down to sync either. In the sync status scenarios, the API's (SYNC-310.1 to SYNC-312.1) follow the API's scenarios above, and the mobile app's follow the sync scenarios: the phone is in Taipei, and today is `2026-10-30`.

The doorbell (SYNC-360.2 to SYNC-375.1, ADR-0050, ADR-0052): while the app is open, another phone's changes show up without waiting for this phone to open the app next time. A group's room is the place on the API that passes on "there is something new" for a group, and its name is the group ID; it is one kind of ADR-0050's rooms, and a move's room (sharing) is another, whose name is the move ID; the two kinds are unrelated. A doorbell connection is a WebSocket connection from a phone to a group's room, of two kinds: a member phone's connection, which a member phone connects with the upgrade request `GET /groups/<group ID>/socket` (SYNC-360.2); and a requesting phone's connection, which a phone that has a request under this group's valid invite connects with the upgrade request `GET /invites/<code>/socket` (sharing's SHARING-390.2). A phone has at most one doorbell connection in a room. A notification is a text message a room sends to a doorbell connection, saying only which kind of thing changed, carrying none of the ledger's content, and saying neither who, which one nor how many: the ledger notification is `{"type":"ledger"}`, saying this group has something new a sync would bring (SYNC-361.1 to SYNC-363.1); the request notification is `{"type":"requests"}`, saying this group's requests changed (sharing's SHARING-391.1). On a doorbell connection, the phone sends only the text message `ping`, and the room answers it with `pong` (SYNC-364.1); apart from these four, there are no other messages on a doorbell connection, and the room relays nothing between phones. A room stores nothing and reads no database: who can connect is decided by the route at the upgrade request; after that, whom to notify and which connection to close are told to it by the route that handles a request, once that request is done, so only requests make a room do anything; the cleanup (ADR-0033) does not, not even when it treats a phone as having left (SYNC-152.1). When the other scenarios do not mention the doorbell, those of this spec and of other specs alike, the API has no rooms: an upgrade request is refused at once, and the requests a scenario lists do not include upgrade requests. How the two paths and the two kinds of notification are written is defined in the code of `packages/domain`, and the mobile app and the API use the same copy (SYNC-365.1).

The API's doorbell scenarios (SYNC-360.2 to SYNC-364.1) follow the API scenarios of sharing's removal: unless stated otherwise, Brisbane's member phones are Taylor's phone, Casey's phone and Dana's phone, the key epoch is 1, there are no events, and there is also a valid invite with code A that Taylor's phone created at T. "connecting to Brisbane's room" is sending the upgrade request `GET /groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8/socket`; "connected" is it having got 101 with the connection still open. "someone requests" is a phone registered separately, which is not a member phone, sending a request under code A (sharing's SHARING-112.1), so the connected member phones each receive a request notification (SHARING-391.1). A scenario saying a connection did not receive some notification means someone requests next, and the next message it receives is that request notification. The scenarios with snapshots follow the scenarios of filling in: "Casey's phone has fallen behind" is Brisbane's five events having been deleted by the cleanup for being more than 30 days old, the sequence number the group is cleared to being 5, the API's time being T+31D, and Casey's phone's cursor being 2. The invite with code A expired at T+7D (sharing's SHARING-77.1), so in these scenarios Taylor's phone created a valid invite for Brisbane with code B at T+31D, and "someone requests" is sending a request under code B.

The mobile app's doorbell (SYNC-370.2 to SYNC-374.1): an attempt is the mobile app opening a doorbell connection, until it connects or fails to connect. The connection being established is the moment the upgrade request gets 101 and the connection opens. Failing to connect is an attempt not connecting: the upgrade request is refused, cannot be sent, or has no result in 10,000 milliseconds (SYNC-374.1); the phone cannot tell which, nor learn the reason for a refusal (ADR-0050). The connection dropping is an established connection closing other than by the mobile app itself closing it as SYNC-370.2 says. The times in these requirements are all elapsed time, which the user changing the phone's date or time does not affect. The mobile app's doorbell scenarios follow the sync scenarios: this phone is Taylor's phone, and Brisbane is a shared ledger; unless stated otherwise, the API has rooms, the app has been relaunched, Brisbane's connection is established, and the sync on the connection being established (SYNC-371.1) is done. "the room accepts the upgrade request" is an upgrade request that the API had not answered getting 101. "the room notifies that the ledger changed" is Brisbane's connection receiving `{"type":"ledger"}`; "the room closes the connection" is that connection being closed from the room's side.

## Requirements

### Requirement: SYNC-1.1 The order of stamps

WHEN two stamps are compared, the domain package SHALL compare the milliseconds first, then the counters when the milliseconds are the same, then the device IDs when the counters are the same too, and the greater one is the later one; only when all three are the same is it the same stamp. Milliseconds and counters are compared as numbers; device IDs are compared byte by byte from the start, and when all the bytes before are the same, the longer one is greater, not sorted by the language setting.

#### Scenario: different milliseconds

- **WHEN** `1000/5/b` and `1001/0/a` are compared
- **THEN** `1001/0/a` is later

#### Scenario: the same milliseconds

- **WHEN** `1000/9/b` and `1000/10/a` are compared
- **THEN** `1000/10/a` is later

#### Scenario: the same milliseconds and counters

- **WHEN** the milliseconds and counters are the same, and the device IDs are `Z9` and `a1`, `10` and `9`, `ab` and `abc`
- **THEN** the later ones are `a1`, `9` and `abc` respectively

#### Scenario: all three the same

- **WHEN** `1000/5/b` is compared with another `1000/5/b`
- **THEN** it is the same stamp, and neither is earlier

### Requirement: SYNC-2.1 The stamp of a new change

WHEN the phone takes a stamp for a new change, the domain package SHALL give, with this phone's device ID, a stamp later than the latest stamp the phone has seen: when the phone has not seen any stamp yet, or the corrected time is later than the milliseconds it has seen, the milliseconds are the corrected time and the counter is 0; otherwise the milliseconds stay those it has seen, and the counter is increased by 1. When the counter it has seen is already 9,007,199,254,740,991 and cannot be increased, the milliseconds are those it has seen plus 1, and the counter is 0.

#### Scenario: no stamp seen yet

- **WHEN** `phone-a` makes a change at the corrected time 5000
- **THEN** the stamp is `5000/0/phone-a`

#### Scenario: the clock is later than what it has seen

- **WHEN** the latest stamp `phone-a` has seen is `4000/7/phone-b`, and the corrected time is 5000
- **THEN** the stamp is `5000/0/phone-a`

#### Scenario: changed again in the same millisecond

- **WHEN** the latest stamp `phone-a` has seen is `5000/0/phone-a`, and the corrected time is still 5000
- **THEN** the stamp is `5000/1/phone-a`

#### Scenario: the clock is behind what it has seen

- **WHEN** the latest stamp `phone-a` has seen is `9000/2/phone-b`, and the corrected time is 5000
- **THEN** the stamp is `9000/3/phone-a`, later than what it has seen

#### Scenario: the counter has reached its limit

- **WHEN** the latest stamp `phone-a` has seen is `9000/9007199254740991/phone-b`, and the corrected time is 5000
- **THEN** the stamp is `9001/0/phone-a`

### Requirement: SYNC-3.1 An unsupported format version is not judged

IF the event's format version is an integer larger than 1, THEN the domain package SHALL report an unsupported format version, and not judge whether the event can be applied or is not applied.

#### Scenario: format version 2

- **WHEN** an event whose format version is 2, with the rest of its content the same as Dinner's first event, is judged
- **THEN** it reports an unsupported format version

#### Scenario: content it cannot understand

- **WHEN** the event's format version is 3, it carries fields that format version 1 does not have, and its stamp is also an hour later than its received time
- **THEN** it still reports an unsupported format version, not that the event is not applied

### Requirement: SYNC-4.5 An event with the wrong structure is not applied

IF the event's format version is not a positive integer, or an event of format version 1 does not meet these rules, THEN the domain package SHALL judge that it is not applied; the reason is the structure: the event and every level inside it have exactly the fields and types that the event types of `packages/domain` set, no more and no fewer; the stamp's milliseconds and counter are integers between 0 and 9,007,199,254,740,991, and its device ID is one or more visible ASCII characters (U+0021 to U+007E), and the same holds for the version a unit is based on; the record's kind is expense, category, group, member, invite, "not a duplicate", roster or repayment; the record's ID is not the empty string; an event that changes units changes at least one unit, and changes only units that this kind of record has (SYNC-5.2, SYNC-6.2, SYNC-80.2, SYNC-200.1, SYNC-250.2, SYNC-380.1); an event that permanently deletes can delete only an expense, a category, an invite or a repayment.

#### Scenario: not an event

- **WHEN** what is given to be judged is null, a piece of text, a number or an array
- **THEN** it is not applied; the reason is the structure

#### Scenario: the format version is not a positive integer

- **WHEN** the event has no format version, or its format version is 0, -1, 1.5 or the text `1`
- **THEN** it is not applied; the reason is the structure

#### Scenario: missing or extra fields

- **WHEN** the event lacks the stamp, the record's kind or the record's ID; it neither changes units nor permanently deletes, or it does the two; it carries an extra field that the event type does not have; its stamp has one part too many or too few; a unit has no value, or carries an extra item
- **THEN** none is applied; the reason is the structure

#### Scenario: the stamp

- **WHEN** the stamp's milliseconds are -1, 1000.5, 9007199254740992 or the text `1000`; its counter is -1 or 0.5; its device ID is the empty string, `phone a`, `phöne`, or not a string
- **THEN** none is applied; the reason is the structure

#### Scenario: the version it is based on

- **WHEN** the version a unit is based on is the number 1000, or a stamp whose counter is -1
- **THEN** it is not applied; the reason is the structure

#### Scenario: the record's kind and ID

- **WHEN** the record's kind is `settlement`, or the record's ID is the empty string or the number 7
- **THEN** it is not applied; the reason is the structure

#### Scenario: the units changed

- **WHEN** an event that changes units changes no unit; a group's event changes "whether it is removed from the group"; an expense's event changes "whether it is archived"; an invite's event changes "name"; a "not a duplicate" record's event changes "name"; a roster's event changes "name"; a repayment's event changes "title"; a category's event changes "store"
- **THEN** none is applied; the reason is the structure

#### Scenario: permanent deletion

- **WHEN** an event permanently deletes a group, a member, a "not a duplicate" record or a roster record, or the deletion flag is not true
- **THEN** it is not applied; the reason is the structure

#### Scenario: valid events

- **WHEN** these are judged: Dinner's first event, an event that changes Dinner's title carrying the version it is based on, an event that permanently deletes an expense, an event that permanently deletes a category, an event that permanently deletes an invite, a "not a duplicate" record's first event (SYNC-200.1), a roster record's first event (SYNC-250.2), Blake's repayment's first event (SYNC-380.1), an event that permanently deletes a repayment, or an event whose stamp is `9007199254740991/9007199254740991/!~`
- **THEN** each can be applied

### Requirement: SYNC-451.1 IDs have only visible ASCII characters

IF the ID of the record in an event, or an ID in the value of a unit, is not one or more visible ASCII characters (U+0021 to U+007E), THEN the domain package SHALL judge that it is not applied; the reason is the structure, and the same holds for an event that permanently deletes; these IDs in a snapshot's content, and the snapshot's group ID and the category ID of Uncategorized, must also be such characters, or the snapshot cannot be imported (SYNC-98.7). The IDs in the values of units are: the ID of an expense's category; the participants of payments and shares; the people sharing in a split, and the people its rows and its part for the rest name (SYNC-381.1); a repayment's payer and receiver; the member ID and user ID a roster record represents; the IDs of a "not a duplicate" record's two expenses. So spaces, control characters such as newlines and NUL, characters outside ASCII, and unpaired surrogates cannot be in an ID; this is the same as what SYNC-4.5 sets for device IDs. The IDs this app writes are all such characters (ADR-0061), and such an ID is saved as the same ID in every phone's local data.

#### Scenario: control characters

- **WHEN** Dinner's first event is judged, except that the record's ID is `dinner` followed by NUL (U+0000) and then `x`; or `dinner` followed by a newline (U+000A), followed by DEL (U+007F), or followed by U+0085
- **THEN** none is applied; the reason is the structure

#### Scenario: spaces and characters outside ASCII

- **WHEN** the record's ID is `din ner`, `dînner`, the full-width `ｄｉｎｎｅｒ`, or `dinner` followed by an unpaired surrogate (U+D800)
- **THEN** none is applied; the reason is the structure

#### Scenario: permanently deleting and each kind of record

- **WHEN** an event permanently deletes `dinner` followed by NUL and then `x`; or in the first events of the category Fuel, the group, the member Blake, Blake's repayment, a "not a duplicate" record and a roster record, the record's ID is followed by NUL and then `x`
- **THEN** none is applied; the reason is the structure

#### Scenario: IDs in the values of units

- **WHEN** in Dinner's first event, the category's ID is `cat-food` followed by NUL and then `x`; or the payment's participant is `casey` followed by NUL and then `x`; or Blake in the shares is written as `blake` followed by a space; or its money unit carries Dinner's items, and Blake among the split's people sharing is written as `blake` followed by NUL; or Blake's repayment's payer is `blake` followed by NUL, or its receiver is `casey` followed by NUL; or the member ID a roster record represents is Blake's member ID `3f2c1d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f` followed by NUL, or the user ID is `a5e70000-0000-4000-8000-00000000000b` followed by NUL; or a "not a duplicate" record's first expense is `dinner` followed by NUL, or its second is `taxi` followed by NUL
- **THEN** none is applied; the reason is the structure

#### Scenario: valid IDs

- **WHEN** the record's ID is `!~`, `9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8` or 1,000 `a` characters; or Blake in the shares is written as `~blake!`
- **THEN** each can be applied

#### Scenario: a snapshot

- **WHEN** a snapshot that can be imported (SYNC-98.7) is judged, except that Dinner's ID is `dinner` followed by NUL and then `x`; or the participant of one of its shares is like that; or the group ID and the group record's ID are `bris bane`; or the category ID of Uncategorized and that category's ID are `cat-none` followed by a newline
- **THEN** none can be imported; when the group ID and the group record's ID are `9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8`, it can be imported

#### Scenario: no phone stores such an ID

- **WHEN** Casey's phone uploads an event that adds an expense whose ID is the ID of Dinner on Taylor's phone followed by NUL and then `x`, then uploads Lunch's first event; Taylor's phone syncs
- **THEN** that event is not applied; the reason is the structure, and it leaves a record (SYNC-31.2); Dinner is the same as before, and Lunch is applied; later syncs go on as usual

### Requirement: SYNC-467.1 The IDs of group and member records, and the member ID and user ID a roster represents, are lowercase version 4 UUIDs

IF the event's record is a group or a member, and the record's ID is not a lowercase version 4 UUID; or the event's record is a roster record, it represents a member, and the member ID or user ID in the value it represents is not such a UUID, THEN the domain package SHALL judge that it is not applied; the reason is the structure; a snapshot's group ID, the IDs of the group record and of each member record in the snapshot's content, and the member ID and user ID each roster record represents must also be such UUIDs, or the snapshot cannot be imported (SYNC-98.7). A lowercase version 4 UUID is 36 characters like `9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8`: 8, 4, 4, 4 and 12 lowercase hexadecimal characters separated by hyphens, with `4` as the first character of the third part, and `8`, `9`, `a` or `b` as the first character of the fourth part; uppercase ones, those of another version or variant, those with no hyphens and those with extra characters before or after are not, nor are the other IDs SYNC-451.1 allows (such as `!~`). This is the same as what the API sets for group IDs (SYNC-48.1). The member ID a roster represents only has to be such a UUID, and need not be a member this phone has: judging looks at only one event (SYNC-251.2). A roster record's own ID is a device ID, by SYNC-250.2; the IDs of other kinds of records and the other IDs in the values of units follow SYNC-451.1, not this requirement: the participants of payments and shares, the people a split names, and a repayment's payer and receiver all do, because judging looks at only one event, and the people they name are not necessarily members this phone has (ADR-0016, ADR-0021). The IDs this app gives groups and members are all such UUIDs it generates itself (groups' GROUPS-9.1, GROUPS-32.1, sharing's SHARING-196.2), and so are user IDs (shell's SHELL-2.1); a join request in which another phone gives a user ID that is not such a UUID is not approved (sharing's SHARING-191.3), and the members a phone stores come only from member records, and user IDs only from roster records, so in every phone's local data, the IDs of groups and members and the user IDs are all such UUIDs: its own export file can be imported back (backup's BACKUP-50.1), and moving to a new phone is not refused because of such IDs either (ADR-0066).

#### Scenario: a member record's ID

- **WHEN** member Blake's first event (name "Blake", not removed from the group) is judged, with the record's ID `blake`; or `!~`; or the uppercase `3F2C1D4E-5A6B-4C7D-8E9F-0A1B2C3D4E5F`; or the version 1 `3f2c1d4e-5a6b-1c7d-8e9f-0a1b2c3d4e5f`; or `3f2c1d4e-5a6b-4c7d-ce9f-0a1b2c3d4e5f` or `3f2c1d4e-5a6b-4c7d-7e9f-0a1b2c3d4e5f`, with the wrong variant; or `3f2c1d4e5a6b4c7d8e9f0a1b2c3d4e5f`, with no hyphens; or `3f2c1d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f` followed by a newline; or with an extra `x` in front; or without its last character; or wrapped in `{` and `}`
- **THEN** none is applied; the reason is the structure

#### Scenario: a group record's ID

- **WHEN** the group's first event (name "Brisbane"), or an event renaming the group to "Brissie", is judged, with the record's ID `brisbane`; or `!~`; or the uppercase `9B2F6C1E-8D47-4F3A-B1C5-2E7D90A4F6B8`
- **THEN** none is applied; the reason is the structure

#### Scenario: later events

- **WHEN** an event that only changes Blake to removed from the group, or an event that only renames Blake to "Blake K.", is judged, with the record's ID `blake`
- **THEN** none is applied; the reason is the structure

#### Scenario: valid IDs

- **WHEN** member Blake's first event and an event that only changes Blake to removed from the group are judged, with the record's ID `3f2c1d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f`; or the group's first event and an event renaming the group, with the record's ID `9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8`; or a member record's ID whose fourth part starts with `9`, `a` or `b`: `3f2c1d4e-5a6b-4c7d-9e9f-0a1b2c3d4e5f`, `3f2c1d4e-5a6b-4c7d-ae9f-0a1b2c3d4e5f` or `3f2c1d4e-5a6b-4c7d-be9f-0a1b2c3d4e5f`
- **THEN** each can be applied

#### Scenario: IDs of other kinds of records and in the values of units

- **WHEN** Dinner's first event is judged, with the record's ID `dinner`, the payment's participant `casey`, and Blake in the shares written as `~blake!`; or the category Fuel's first event, with the record's ID `cat-fuel`; or Blake's repayment's first event, with the payer `blake` and the receiver `casey`; or the first event of the roster record `phone-b`, with the member ID it represents `3f2c1d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f` and the user ID `a5e70000-0000-4000-8000-00000000000b`
- **THEN** each can be applied

#### Scenario: the member ID and user ID a roster represents

- **WHEN** the first event of the roster record `phone-b`, or an event that changes its representation carrying the version it is based on, is judged, with the member ID it represents `blake`; or the user ID `user-b`; or the member ID the uppercase `3F2C1D4E-5A6B-4C7D-8E9F-0A1B2C3D4E5F`; or the user ID the version 1 `a5e70000-0000-1000-8000-00000000000b`, or `a5e70000-0000-4000-7000-00000000000b`, with the wrong variant
- **THEN** none is applied; the reason is the structure; an event whose representation is `null` can be applied

#### Scenario: the structure comes before the device and the clock

- **WHEN** the record ID of member Blake's first event is `blake`, and the device ID of its stamp is also not the uploader's device ID, or its stamp is also an hour later than its received time
- **THEN** it is not applied; the reason is the structure (SYNC-10.2)

#### Scenario: a snapshot

- **WHEN** a snapshot that can be imported (SYNC-98.7) is judged, in which the group ID and the group record's ID are `9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8` and there is a member Blake, except that Blake's record's ID is `blake`, or is `!~`; or the members' IDs are all UUIDs, and the group ID and the group record's ID are `brisbane`, or are the uppercase `9B2F6C1E-8D47-4F3A-B1C5-2E7D90A4F6B8`; or it has the roster record `phone-b`, and the member ID it represents is `blake`, or the user ID is `user-b`
- **THEN** none can be imported; when Blake's record's ID is `3f2c1d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f`, it can be imported, and then Dinner's shares naming `~blake!` are also fine

#### Scenario: no phone stores such a member

- **WHEN** Casey's phone uploads three events: member Dana's first event, with the record's ID `dana`; another, with the record's ID an uppercase UUID; and an event renaming the group to "Hacked", with the record's ID `!~`; then uploads the first event of member Erin, whose ID is a UUID, and Lunch's first event; Taylor's phone syncs
- **THEN** the first three events are not applied; the reason is the structure, and each leaves a record (SYNC-31.2); Brisbane's name is unchanged, Erin is added to the members, there is no Dana, and Lunch is applied; later syncs go on as usual

#### Scenario: a snapshot carrying such a member

- **WHEN** a newly joined phone gets a snapshot that is the same as the one Taylor's phone makes, except that it has an extra member record whose ID is `dana`; or the ID of one member's record is changed to uppercase
- **THEN** none can be used, and the phone stores no records (SYNC-123.1); the one not altered can be imported

### Requirement: SYNC-468.1 Text in events and snapshots has no control characters

IF, in the value of an event's unit, a piece of text the user typed carries control characters (U+0000 to U+001F, U+007F to U+009F) or an unpaired surrogate, THEN the domain package SHALL judge that it is not applied; the reason is the structure, and only an expense's note may carry newlines (U+000A) and tabs (U+0009); the same holds for this text in a snapshot's content, or the snapshot cannot be imported (SYNC-98.7). This text is: an expense's title and note, the name at saving in the category unit, the name of each row of a split (SYNC-381.1), and a store's store name and address; a category's name, a group's name and a member's name. So NUL, carriage returns (U+000D), DEL and U+0085 cannot be in this text, and newlines and tabs can be only in a note; every other character is allowed: spaces, text outside ASCII, emoji written with paired surrogates, the zero width joiner (U+200D) that joins emoji, the line separator (U+2028) and the paragraph separator (U+2029) all count. This requirement does not look at whether the text is empty, or at leading and trailing spaces (SYNC-5.2, SYNC-6.2). Currencies, dates, colors, the value of an invite's link and box public keys each have their own form (SYNC-7.2, SYNC-5.2, SYNC-6.2, SYNC-80.2, SYNC-250.2), and IDs follow SYNC-451.1 and SYNC-467.1; none of them follows this requirement. The same holds when the phone judges its own changes not yet sent (SYNC-21.1). When iOS stores text in the local data, it stores it only up to the first NUL (ADR-0061), and an unpaired surrogate cannot be written in UTF-8, so text carrying them is stored differently on each phone; no piece of text has a use for the other control characters (ADR-0066). This app removes these characters as text is typed (shell's SHELL-76.1), and the events it writes have no such text.

#### Scenario: title

- **WHEN** Dinner's first event is judged, except that the title is `Din` followed by NUL (U+0000) and then `ner`; or `Dinner` followed by a newline (U+000A); or followed by a tab (U+0009); or followed by a carriage return (U+000D); or followed by U+001F; or followed by DEL (U+007F); or followed by U+0080; or followed by U+0085; or followed by U+009F; or followed by an unpaired surrogate (U+D800); or preceded by an unpaired U+DC00; or two surrogates are in reverse order, U+DE00 before U+D83D
- **THEN** none is applied; the reason is the structure

#### Scenario: note

- **WHEN** Dinner's note is `Window seat` followed by a newline and then `Row 12` followed by a tab and then `A`; or only a newline; or only a tab
- **THEN** each can be applied; when the note is `Window` followed by a carriage return and a newline and then `seat`, or carries NUL, U+000B, U+000C, U+001B, DEL, U+0085 or an unpaired surrogate, none is applied; the reason is the structure

#### Scenario: an expense's other text

- **WHEN** in Dinner's first event, the name in the category unit is `Food` followed by NUL; or its money unit carries Dinner's items, and the first row's name is `Wine` followed by a newline; or it carries the store Starbucks, and the store name is `Star` followed by NUL and then `bucks`, or the address is two lines with a newline between them, or the address carries a tab
- **THEN** none is applied; the reason is the structure

#### Scenario: the names of categories, groups and members

- **WHEN** the name in the category Fuel's first event is `Fu` followed by a tab and then `el`; or the name in an event renaming the group is `Bris` followed by NUL and then `bane`; or the name in member Blake's first event is `Blake` followed by a newline; or the name in an event that only renames Blake is `Blake` followed by U+0085
- **THEN** none is applied; the reason is the structure

#### Scenario: an event that changes only one unit

- **WHEN** in an event that changes only Dinner's title, carrying the version it is based on, the title is `Supper` followed by NUL; or in an event that changes only Dinner's note, the note is `late` followed by a carriage return; or an event changes only Dinner's store, to a store whose store name carries DEL
- **THEN** none is applied; the reason is the structure

#### Scenario: valid text

- **WHEN** Dinner's title is "晚餐 🍜"; or "👨‍👩‍👧", joined with zero width joiners; or `Din` followed by a line separator (U+2028) and then `ner`; or followed by a paragraph separator (U+2029); or it carries a no-break space (U+00A0), U+200E, U+FEFF or U+FFFD; or it is `~` (U+007E) followed by U+00A0; or a member's name is "Zoë"; or a category's name is one space
- **THEN** each can be applied

#### Scenario: the structure comes before the device and the clock

- **WHEN** the title in Dinner's first event carries NUL, and the device ID of its stamp is also not the uploader's device ID, or its stamp is also an hour later than its received time
- **THEN** it is not applied; the reason is the structure (SYNC-10.2)

#### Scenario: a snapshot

- **WHEN** a snapshot that can be imported (SYNC-98.7) is judged, except that Dinner's title carries NUL; or its note carries a carriage return; or member Blake's name is `Blake` followed by a newline; or the group's name carries U+0085; or the name of a category other than Uncategorized carries a tab; or the title of Taxi, whose only unit is the title, carries an unpaired surrogate
- **THEN** none can be imported; when Dinner's note is two lines with a newline between them, it can be imported

#### Scenario: no phone stores such text

- **WHEN** Casey's phone uploads these events: the first event of an expense whose title is `Hack` followed by NUL and then `ed`; that of one whose title is `Hacked` followed by a newline; that of one whose note carries a carriage return; that of one whose title carries an unpaired surrogate; the first event of a member whose name is `Dana` followed by NUL; an event changing Dinner's title to `Din` followed by NUL and then `ner`; and an event renaming the group to `Bris` followed by a tab and then `bane`; then uploads the first event of Lunch, whose note is two lines; Taylor's phone syncs
- **THEN** the first seven events are not applied; the reason is the structure, and each leaves a record (SYNC-31.2); this sync has no error, Dinner and Brisbane's name are unchanged, no member is added, and Lunch is applied, its note being those two lines; later syncs go on as usual

#### Scenario: a snapshot carrying such text

- **WHEN** a newly joined phone gets a snapshot that is the same as the one Taylor's phone makes, except that Dinner's title carries NUL; or one member's name carries a newline; or the group's name carries DEL
- **THEN** none can be used, and the phone stores no records (SYNC-123.1); the one not altered can be imported

### Requirement: SYNC-5.2 An expense's units

The domain package SHALL divide an expense into seven units: title; date; note; category, together with the category's ID and its name and color at saving; the money unit, that is, the amount, the currency, the payments and the shares in order, and, when there is a split, the split (SYNC-381.1); whether it is in the trash; store, that is, the store name, address and location together, or no store. An expense's first event may leave out the store; other events may also change only the store. IF the values of these units in an event break the rules, THEN the domain package SHALL judge it not applied; the reason is the structure: the title is not an empty string; the date is a valid expense date (LEDGER-9.1); the note is a non-empty string, or null when there is no note; the category's ID and name are not empty strings, and the color is `#` followed by six hexadecimal digits; the amount is an integer between 1 and 999,999,999,999 (LEDGER-4.1); each payment's and each share's participant is not an empty string, its amount is an integer between 0 and 999,999,999,999, and the same participant does not appear two times in the payments, nor two times in the shares; besides the amount, currency, payments and shares, the money unit can carry only a split, and when it carries one, the split meets SYNC-381.1's rules; the store is null, meaning no store, or carries exactly four items, the store name, address, latitude and longitude: the store name is not an empty string; the address is a non-empty string, or null when there is no address; the latitude and longitude are two numbers, or two nulls when there is no location; the latitude is a finite number between −90 and 90 and the longitude one between −180 and 180, the ends included, not necessarily integers. When judging whether a string is empty, it is not trimmed first.

#### Scenario: Dinner

- **WHEN** Dinner's first event is judged
- **THEN** it can be applied

#### Scenario: title

- **WHEN** the title is an empty string, or the number 7
- **THEN** it is not applied; the reason is the structure; when the title is one space, it can be applied

#### Scenario: date

- **WHEN** the date is `2025-02-30`, `2025-1-5` or an empty string
- **THEN** it is not applied; the reason is the structure

#### Scenario: note

- **WHEN** the note is an empty string, or the number 7
- **THEN** it is not applied; the reason is the structure; when the note is "Window seat" or null, it can be applied

#### Scenario: category

- **WHEN** the category's ID or name is an empty string, the name is missing, one item too many is carried, or the color is `red`, `#D81B6` or `#G81B60`
- **THEN** it is not applied; the reason is the structure; when the color is `#d81b60`, it can be applied

#### Scenario: amount

- **WHEN** the amount is 0 (the payments and shares also all 0), -1, 12.5, or 1000000000000 (the payments and the shares also totaling 1000000000000)
- **THEN** it is not applied; the reason is the structure; when the amount is 999999999999, it can be applied

#### Scenario: payments and shares

- **WHEN** a share's amount is -1, 0.5 or 1000000000000, an entry's participant is an empty string, Blake appears two times in the shares, or Casey appears two times in the payments
- **THEN** it is not applied; the reason is the structure; when Casey is in the payments and in the shares at the same time, or a share's amount is 0, it can be applied

#### Scenario: whether it is in the trash

- **WHEN** this unit's value is the text `yes`
- **THEN** it is not applied; the reason is the structure

#### Scenario: valid stores

- **WHEN** the events judged are: Dinner's first event, also carrying the store Starbucks; an event that changes only Dinner's store to Night market stall; an event that changes only the store to no store; events whose store's latitude and longitude are -90 and -180, 90 and 180, or 0 and 0
- **THEN** each can be applied

#### Scenario: store name and address

- **WHEN** the store's store name is an empty string or the number 7; the address is an empty string or the number 7; the address item is missing; one item too many, "phone", is carried; or the store's value is the text `Starbucks`
- **THEN** none is applied; the reason is the structure; when the store name is one space, it can be applied

#### Scenario: location

- **WHEN** the store has only the latitude 25.033964, with the longitude null, or only the longitude; the latitude is 90.5, -91 or the text `north`; the longitude is 180.5 or -181; or, when the phone judges its own change not sent yet, the latitude is not a finite number
- **THEN** none is applied; the reason is the structure

### Requirement: SYNC-6.2 The units of categories, groups and members

The domain package SHALL divide a category into three units, name, color and whether it is archived, and it can also have the icon unit (SYNC-469.1); a group has only one unit, name; a member is divided into two units, name and whether it is removed from the group. IF the values of these units in an event break the rules, THEN the domain package SHALL judge it not applied; the reason is the structure: the name is not an empty string; the color is `#` followed by six hexadecimal digits; whether it is archived and whether it is removed from the group are booleans; the icon follows SYNC-469.1.

#### Scenario: valid categories, groups and members

- **WHEN** the event judged is the first event of the category Fuel (name "Fuel", `#1E88E5`, not archived), an event that renames the group to "Brissie", the first event of the member Blake (name "Blake", not removed from the group), or an event that only changes Blake to removed from the group
- **THEN** each can be applied

#### Scenario: name

- **WHEN** a category's, group's or member's name is an empty string, or the number 7
- **THEN** it is not applied; the reason is the structure

#### Scenario: color

- **WHEN** a category's color is `blue` or `#1E88E`
- **THEN** it is not applied; the reason is the structure

#### Scenario: whether it is archived and whether it is removed from the group

- **WHEN** whether it is archived is the number 1, or whether it is removed from the group is the text `true`
- **THEN** it is not applied; the reason is the structure

#### Scenario: a category's fourth unit

- **WHEN** the event judged is the first event of the category Fuel, also carrying the icon ⛽️; or an event that changes only Fuel's icon; or an event that renames the group and also changes the icon; or the first event of the member Blake, also carrying an icon
- **THEN** the first two can be applied; the last two are not applied; the reason is the structure: groups and members have no icon unit

### Requirement: SYNC-7.2 An event whose currency is not supported is not applied

IF the currency of an event's money unit is not in the fixed currency table (LEDGER-1.1), for an expense's and a repayment's alike, THEN the domain package SHALL judge it not applied; the reason is the currency.

#### Scenario: an unsupported currency

- **WHEN** the money unit's currency is `XYZ`, `usd`, `XAU` or an empty string
- **THEN** it is not applied; the reason is the currency

#### Scenario: a supported currency

- **WHEN** the money unit is 1200 `JPY`, or 1234 `KWD`
- **THEN** it can be applied

#### Scenario: a repayment

- **WHEN** the currency of the money unit of Blake's repayment is `XYZ`, `usd` or an empty string; or it is 1200 `JPY`
- **THEN** the first three are not applied; the reason is the currency; the last one can be applied

### Requirement: SYNC-8.2 An event whose sum is wrong is not applied

IF, in an event, the total of the payments' amounts or the total of the shares' amounts of an expense's money unit is not equal to the amount, or the total of its split's rows' amounts is larger than the amount, THEN the domain package SHALL judge it not applied; the reason is the sum. A repayment's money unit has nothing to add up.

#### Scenario: shares fall short

- **WHEN** the amount is 10001, and the shares are 3334, 3333, 3333
- **THEN** it is not applied; the reason is the sum

#### Scenario: payments exceed the amount

- **WHEN** the amount is 10001, and Casey pays 10002
- **THEN** it is not applied; the reason is the sum

#### Scenario: no payments or no shares

- **WHEN** the amount is 10001, and the payments are empty; or the shares are empty
- **THEN** it is not applied; the reason is the sum

#### Scenario: the sums are exact

- **WHEN** the amount is 10001, Casey pays 6000 and Taylor pays 4001; or the amount is 1, and the shares are Casey 1, Blake 0; or the amount is 999999999999, and the shares are 999999999998 and 1
- **THEN** it can be applied

#### Scenario: the split's rows

- **WHEN** Dinner's amount is 10001 and its split is Dinner's items, with the two rows changed to 4002 and 6000; or the amount is 999999999999, and the two rows are each 999999999999
- **THEN** it is not applied; the reason is the sum; when the two rows are 4001 and 6000 (the rest 0), 4000 and 6000, or each 0, it can be applied

### Requirement: SYNC-9.1 An event whose stamp is too much later than its received time is not applied

IF the milliseconds of an event's stamp are later than its received time by more than 600,000 milliseconds (10 minutes), THEN the domain package SHALL judge it not applied; the reason is the clock. When there is no received time, this rule is not checked.

#### Scenario: a clock set an hour fast

- **WHEN** the received time is 1700000000000, and the event's stamp is `1700003600000/0/phone-b`
- **THEN** it is not applied; the reason is the clock

#### Scenario: exactly 10 minutes

- **WHEN** the received time is 1700000000000, and the stamp's milliseconds are 1700000600000; or they are 1700000600001
- **THEN** the former can be applied; the latter is not applied; the reason is the clock

#### Scenario: uploaded only after three days offline

- **WHEN** the received time is 1700000000000, and the stamp's milliseconds are 1699740800000
- **THEN** it can be applied

#### Scenario: a change not sent yet

- **WHEN** the phone judges its own change not sent yet, there is no received time, and the stamp's milliseconds are 1700003600000
- **THEN** it can be applied

#### Scenario: an event that permanently deletes

- **WHEN** the received time is 1700000000000, and the stamp of the event that permanently deletes Dinner is `1700003600000/0/phone-b`
- **THEN** it is not applied; the reason is the clock

#### Scenario: a fast clock cannot drag others along

- **WHEN** `phone-a` has Dinner, and the latest stamp it has seen is `1700000000000/0/phone-a`; it receives an event, from a clock set an hour fast, that changes Dinner's title, and an event, from a clock likewise set an hour fast, that permanently deletes Dinner, and afterwards makes a change at the corrected time 1700000001000
- **THEN** neither of the two events is applied, and neither Dinner nor the latest stamp it has seen changes; the new change's stamp is `1700000001000/0/phone-a`

### Requirement: SYNC-10.2 The reason when an event breaks more than one kind of rule

IF an event breaks more than one kind of rule, THEN the domain package SHALL report the reason that comes first in this order: structure, device, clock, currency, sum.

#### Scenario: structure and clock

- **WHEN** the event's title is an empty string, and its stamp is also an hour later than the received time
- **THEN** it is not applied; the reason is the structure

#### Scenario: structure and device

- **WHEN** the event's title is an empty string, and its stamp's device ID is also not the uploader's device ID
- **THEN** it is not applied; the reason is the structure

#### Scenario: device and clock

- **WHEN** the event's stamp's device ID is not the uploader's device ID, and its stamp is also an hour later than the received time; or the device ID is wrong, and the currency is also `XYZ`
- **THEN** it is not applied; the reason is the device

#### Scenario: clock and currency

- **WHEN** the event's currency is `XYZ`, and its stamp is also an hour later than the received time
- **THEN** it is not applied; the reason is the clock

#### Scenario: currency and sum

- **WHEN** the event's currency is `XYZ`, and the total of its shares is also not equal to the amount
- **THEN** it is not applied; the reason is the currency

### Requirement: SYNC-11.1 Merges unit by unit, and the later stamp stays

WHEN merging an event into the record it refers to, the domain package SHALL decide each unit the event changes like this: when the record does not have this unit yet, or the event's stamp is later than this unit's stamp in the record (SYNC-1.1), it is replaced with the event's value, and the event's stamp is kept with it; when the event's stamp is earlier, the record's existing value and stamp are kept; when the two stamps are the same, the greater value is kept (SYNC-19.2, SYNC-385.1, SYNC-387.1, SYNC-388.1, SYNC-471.1). Units the event does not change all stay unchanged; the record and the event given are not altered.

#### Scenario: a record's first event

- **WHEN** the phone does not have Dinner yet, and merges its first event
- **THEN** the record's six units all have Dinner's values, and their stamps are all `1000/0/phone-a`

#### Scenario: two phones change different units

- **WHEN** one event at `2000/0/phone-a` changes Dinner's title to "Supper", and another at `2000/0/phone-b` changes the note to "Window seat", whichever is merged first
- **THEN** the title is "Supper", with the stamp `2000/0/phone-a`; the note is "Window seat", with the stamp `2000/0/phone-b`; the other four units are unchanged

#### Scenario: two phones change the same unit

- **WHEN** one event at `2000/0/phone-a` changes the title to "Supper", and another at `3000/0/phone-b` changes it to "Late dinner", whichever is merged first
- **THEN** the title is "Late dinner", with the stamp `3000/0/phone-b`

#### Scenario: the same milliseconds

- **WHEN** the stamps of two events that change the title are `2000/0/phone-b` and `2000/1/phone-a`; or they are `2000/0/phone-a` and `2000/0/phone-b`
- **THEN** the title kept is, respectively, that of `2000/1/phone-a` and that of `2000/0/phone-b`

#### Scenario: changing only after seeing another's change

- **WHEN** `phone-a` changes the title to "Supper" at `7200000/0/phone-a`; `phone-b`'s clock is an hour slow, and after merging this event, it changes the title to "Late dinner" at the corrected time 3605000
- **THEN** the stamp of `phone-b`'s change is `7200000/1/phone-b` (SYNC-2.1); whichever of the two events is merged first, the title is "Late dinner"

#### Scenario: restored after being moved to the trash

- **WHEN** one event at `2000/0/phone-a` moves Dinner to the trash, and another at `3000/0/phone-b` restores it, whichever is merged first
- **THEN** Dinner is not in the trash

#### Scenario: a change arrives before the first event

- **WHEN** the phone does not have Dinner yet, first merges the event at `2000/0/phone-b` that changes the title to "Supper", and then merges Dinner's first event
- **THEN** first there is a record with only one unit, the title; afterwards the title is still "Supper", with the stamp `2000/0/phone-b`, and the other five units come from the first event

#### Scenario: does not alter the data given

- **WHEN** an event that changes the title is merged into Dinner
- **THEN** the record and the event given are the same as before the merge

### Requirement: SYNC-12.2 The money unit is replaced as a whole

The domain package SHALL merge an expense's amount, currency, payments, shares and split as one unit: the unit with the later stamp is kept as a whole, and the result never has one event's amount with another event's payments, shares or split; when the unit kept has no split, the result has no split, and the split of the unit there before is not kept.

#### Scenario: one side changes the amount, the other the people sharing

- **WHEN** one event at `2000/0/phone-a` changes Dinner's amount to 10000 (Casey pays 10000, shares, in order, Blake 3334, Taylor 3333, Casey 3333), and another at `3000/0/phone-b` changes it to be shared only by Blake and Taylor (10001, Casey pays 10001, shares, in order, Blake 5001, Taylor 5000), whichever is merged first
- **THEN** the money unit as a whole is `phone-b`'s: 10001 USD, Casey pays 10001, shares, in order, Blake 5001, Taylor 5000

#### Scenario: one side changes the payer, the other the amount

- **WHEN** one event at `3000/0/phone-a` changes the payer to Taylor (10001, shares unchanged), and another at `2000/0/phone-b` changes the amount to 20000 (Casey pays 20000, shares, in order, Blake 6667, Taylor 6667, Casey 6666), whichever is merged first
- **THEN** the money unit as a whole is `phone-a`'s: 10001 USD, Taylor pays 10001, shares, in order, Blake 3334, Taylor 3334, Casey 3333

#### Scenario: the other phone changes a different unit

- **WHEN** one event at `2000/0/phone-a` changes the amount to 10000, and another at `3000/0/phone-b` changes only the title to "Supper"
- **THEN** the money unit is `phone-a`'s 10000, and the title is "Supper"

#### Scenario: the later unit has no split

- **WHEN** one event at `2000/0/phone-a` changes Dinner's money unit to the one carrying Dinner's items (amount, payments and shares unchanged), and another at `3000/0/phone-b` changes the payer to Taylor (10001, shares unchanged), carrying no split, whichever is merged first
- **THEN** the money unit as a whole is `phone-b`'s: Taylor pays 10001, with no split

#### Scenario: the later unit carries a split

- **WHEN** the same two events, with their stamps swapped: the one carrying the items at `3000/0/phone-a`, the one changing the payer at `2000/0/phone-b`, whichever is merged first
- **THEN** the money unit as a whole is `phone-a`'s: Casey pays 10001, carrying Dinner's items, with the names and amounts of the two rows all there

### Requirement: SYNC-13.1 Permanent deletion takes precedence

WHEN merging an event that permanently deletes a record, the domain package SHALL drop every unit of the record and keep only the tombstone; once the record has a tombstone, whatever event is merged afterwards, with an earlier or a later stamp, it stays deleted, with no units. When two events each permanently delete the same record, the tombstone keeps the later of their stamps.

#### Scenario: a later change received after the deletion

- **WHEN** the event at `2000/0/phone-a` that permanently deletes Dinner is merged, and then the event at `3000/0/phone-b` that changes the title to "Supper"
- **THEN** Dinner is still deleted, with no units, and the tombstone's stamp is `2000/0/phone-a`

#### Scenario: the later change arrives first

- **WHEN** first the event at `3000/0/phone-b` that changes the title is merged, and then the event at `2000/0/phone-a` that permanently deletes
- **THEN** the result is the same as in the previous scenario

#### Scenario: the deletion arrives before the first event

- **WHEN** the phone does not have Dinner yet, first merges the event at `2000/0/phone-b` that permanently deletes it, and then merges its first event
- **THEN** Dinner is deleted, with no units

#### Scenario: restoring does not bring it back

- **WHEN** Dinner is permanently deleted at `2000/0/phone-a`, and afterwards the event at `3000/0/phone-b` that restores it from the trash is merged
- **THEN** Dinner is still deleted

#### Scenario: two phones each permanently delete it

- **WHEN** two events at `2000/0/phone-a` and `2500/0/phone-b` permanently delete Dinner, whichever is merged first
- **THEN** Dinner is deleted, and the tombstone's stamp is `2500/0/phone-b`

#### Scenario: category

- **WHEN** the event at `2000/0/phone-a` that permanently deletes the category Fuel is merged, and then the event at `3000/0/phone-b` that renames it to "Petrol"
- **THEN** Fuel is still deleted

### Requirement: SYNC-14.2 Points out an overwritten money change

WHEN an event is compared with the phone's own money change, and the event changes the money unit, its stamp is later than that change's, and its money unit either is based on a version earlier than that change's stamp or carries no version it is based on, the domain package SHALL point out that that change is overwritten by this event: the phone that wrote this event had not seen it. This looks only at this event and that change, not at the record as it is now, so other events, and the order and the number of merges, make no difference to it. When the two units have the same amount and currency, the same participant, amount and order for every payment and every share, and the same split, it does not count as overwritten: the splits count as the same only when neither of the two units has a split, or the two units' splits are the same in every item (SYNC-388.1), so two units that differ only in the split are two different units. An event that does not change the money unit, or that permanently deletes the record, does not count either.

#### Scenario: two people change the amount at the same time

- **WHEN** Lunch's money unit at `1000/0/phone-you` is 300 JPY (you pay 300; the shares are you 150, Bob 150); at `5000/0/phone-you` you change it to 320 (you pay 320, shares 160 each); Bob's event at `6000/0/phone-bob` changes it to 350 (you pay 350, shares 175 each), based on the version `1000/0/phone-you`
- **THEN** your change is overwritten by Bob's event; compared again, the answer is the same

#### Scenario: changed after seeing it

- **WHEN** Bob's event is based on the version `5000/0/phone-you`
- **THEN** your change is not overwritten

#### Scenario: the event is earlier

- **WHEN** Bob's event has the stamp `4000/0/phone-bob` and is based on the version `1000/0/phone-you`
- **THEN** your change is not overwritten

#### Scenario: the same stamp

- **WHEN** the event's stamp is also `5000/0/phone-you`, but its money unit is 350, and it is based on the version `1000/0/phone-you`
- **THEN** your change is not overwritten

#### Scenario: carries no version it is based on

- **WHEN** in Bob's event at `6000/0/phone-bob`, the money unit carries no version it is based on
- **THEN** your change is overwritten

#### Scenario: the version it is based on is later than your change

- **WHEN** Bob's event is based on the version `5500/0/phone-carol`
- **THEN** your change is not overwritten

#### Scenario: the third phone changed it first

- **WHEN** Carol, having seen your 320, changes it to 330 at `5500/0/phone-carol` (based on `5000/0/phone-you`); Bob, having seen neither of the two, changes it to 350 at `6000/0/phone-bob` (based on `1000/0/phone-you`); your phone merges Carol's event and then Bob's, or Bob's and then Carol's
- **THEN** the two orders each end with Bob's 350; in each, Carol's event does not overwrite your change, and Bob's event does

#### Scenario: changed to exactly the same content

- **WHEN** you and Bob each change it to 350, with exactly the same payments and shares too, and Bob's event is based on the version `1000/0/phone-you`
- **THEN** your change is not overwritten

#### Scenario: the same amount, different elsewhere

- **WHEN** you and Bob each change it to 350, but Bob's shares are, in order, Bob 175, you 175; or the payer is Bob; or the currency is `TWD`; or the shares are you 176, Bob 174
- **THEN** your change is overwritten in each case

#### Scenario: differing only in the split

- **WHEN** you and Bob each change it to 350, with exactly the same payments and shares too, but Bob's unit carries a split whose way is Equally and whose people sharing are you and Bob, and yours has no split; or yours carries it and Bob's does not; or the two units each carry a split whose way is By item, with only one row's name different, "Noodles" and "Ramen"
- **THEN** your change is overwritten in each case; when the two units carry splits that are the same in every item, your change is not overwritten

#### Scenario: does not change the money unit

- **WHEN** Bob's event at `6000/0/phone-bob` only changes Lunch's title to "Late lunch", based on the version `1000/0/phone-you`
- **THEN** your change is not overwritten

#### Scenario: permanent deletion

- **WHEN** Bob's event at `6000/0/phone-bob` permanently deletes Lunch
- **THEN** your change is not overwritten

### Requirement: SYNC-15.1 The latest stamp seen

WHEN an event is merged, the domain package SHALL report the latest stamp the phone has seen: the later of the one it had seen before and this event's stamp; the same holds when the event changes no unit.

#### Scenario: the first event

- **WHEN** the phone has not seen any stamp yet and merges an event with the stamp `5000/0/phone-b`
- **THEN** the latest stamp seen is `5000/0/phone-b`

#### Scenario: a later or an earlier event

- **WHEN** the stamp seen is `5000/0/phone-a` and an event at `6000/0/phone-b` is merged; or the stamp seen is `6000/0/phone-b` and an event at `5000/0/phone-a` is merged
- **THEN** each of the two times, the latest stamp seen is `6000/0/phone-b`

#### Scenario: an event that permanently deletes

- **WHEN** the stamp seen is `5000/0/phone-a`, and an event at `6000/0/phone-b` that permanently deletes Dinner is merged
- **THEN** the latest stamp seen is `6000/0/phone-b`

#### Scenario: the event changes no unit

- **WHEN** Dinner is permanently deleted at `2000/0/phone-a`, the stamp seen is `2000/0/phone-a`, and an event at `2500/0/phone-b` that changes its title is merged
- **THEN** Dinner is unchanged, and the latest stamp seen is `2500/0/phone-b`

#### Scenario: the next change

- **WHEN** after merging an event at `6000/0/phone-b`, `phone-a` makes a change at the corrected time 5000
- **THEN** the new change's stamp is `6000/1/phone-a`

### Requirement: SYNC-16.3 A record has content to show only once every unit has arrived

WHILE a record still lacks any unit of its kind of record, or has been permanently deleted, the domain package SHALL report that it has no content to show; when every unit has arrived, it reports the current value of each unit. An expense's store and a category's icon are not among the units that must arrive: a category whose three units name, color and whether it is archived have all arrived has content to show even without the icon unit, and the values reported have no icon entry; when it has that unit, the values reported carry it, even when its value is null; a category with only the icon unit has no content to show. An expense whose other six units have all arrived has content to show even without the store unit, and the values reported have no store entry; when it has that unit, the values reported carry it, even when its value is no store. An expense with only the store unit has no content to show. For a repayment, every unit has arrived when its three units date, the money unit and whether it is in the trash have all arrived.

#### Scenario: every unit has arrived

- **WHEN** Dinner's first event is merged, then an event that changes the title to "Supper"
- **THEN** the content to show is Dinner's values, with the title "Supper"

#### Scenario: only a later change received

- **WHEN** the phone has merged only an event that changes Dinner's title, not its first event
- **THEN** there is no content to show; once the first event is merged later, there is

#### Scenario: permanently deleted

- **WHEN** Dinner is permanently deleted
- **THEN** there is no content to show

#### Scenario: a category, a group and a member

- **WHEN** a category has only the name and the color and still lacks whether it is archived; a member has only the name; a group has the name
- **THEN** the category and the member have no content to show, and the group has; once the category gets whether it is archived and the member gets whether it is removed from the group, they have it too

#### Scenario: an expense's store

- **WHEN** Dinner's first event, which carries no store, is merged; then an event that changes the store to Starbucks; then an event that changes the store to no store
- **THEN** each of the three times there is content to show: the first time the values are Dinner's six units, with no store entry; the second time the store Starbucks is added; the third time the store entry is no store

#### Scenario: only the store

- **WHEN** the phone does not have Dinner yet and has merged only an event that changes its store to Starbucks
- **THEN** there is no content to show; once Dinner's first event is merged later, there is, and the values carry the store Starbucks

#### Scenario: a category's icon

- **WHEN** the first event of the category Fuel, which carries no icon, is merged; then an event that changes the icon to ⛽️; then an event that changes the icon to null
- **THEN** each of the three times there is content to show: the first time the values are Fuel's name, color and whether it is archived, with no icon entry; the second time the icon ⛽️ is added; the third time the icon entry is null

#### Scenario: only the icon

- **WHEN** the phone does not have Fuel yet and has merged only an event that changes its icon to ⛽️
- **THEN** there is no content to show; once Fuel's first event is merged later, there is, and the values carry the icon ⛽️

#### Scenario: a repayment

- **WHEN** the phone has merged only an event that changes the date of Blake's repayment; then its first event is merged; then it is permanently deleted
- **THEN** at first there is no content to show; once every unit has arrived, it is the values of its three units; after it is permanently deleted, there is none again

### Requirement: SYNC-17.1 Order and repetition do not affect the result

WHEN the same set of events is merged in different orders, or events in it are merged repeatedly, the domain package SHALL make each record's merged result and the latest stamp the phone has seen exactly the same, even when events have the same stamp (SYNC-19.2).

#### Scenario: merged repeatedly

- **WHEN** the same event is merged two times, three times
- **THEN** the result is the same as merging it once

#### Scenario: shuffled order

- **WHEN** a set of events holds the first events of four kinds of record, changes to the same unit and to different units, moving to the trash and restoring, and a permanent deletion and a change later than it; they are shuffled 200 times with random numbers from a fixed seed, each time with a few of them repeated at random, and judged and merged one by one
- **THEN** each time, the result is exactly the same as the result of merging each event once in the order of their stamps

#### Scenario: mixed with events not applied

- **WHEN** that set of events also holds events whose sum is wrong, whose structure is wrong or whose currency is not supported, and changes and permanent deletions whose stamps are an hour later than their received times, all of them with stamps later than the other events'
- **THEN** each time, the result is the same as without these events

#### Scenario: randomly generated events

- **WHEN** 150 events that can be applied are generated with random numbers from a fixed seed, with only 12 different stamps, so stamps are often the same, and for some units the latest stamp is shared by different values; they are shuffled 50 times, each time with a few of them repeated at random, and merged one by one
- **THEN** the result is exactly the same each time

### Requirement: SYNC-18.1 Throws an error when the data given does not match

IF the record given to it to merge is not the one the event refers to, that is, its kind or ID differs; the event given to it to compare with the phone's own money change does not refer to the expense that change belongs to; the received time given to it for judging is not an integer between 0 and 9,007,199,254,740,991; or, when a stamp for a new change is taken, the corrected time is not an integer in that range, the device ID does not follow SYNC-4.5's rules, or the milliseconds and the counter of the latest stamp seen are each already 9,007,199,254,740,991, so no later one can be taken, THEN the domain package SHALL throw an error and return no result.

#### Scenario: another record

- **WHEN** an event of another expense, Fuel, is merged into Dinner's record
- **THEN** an error is thrown

#### Scenario: a different kind

- **WHEN** an event whose kind is category and whose ID is the same as Dinner's is merged into the record of the expense Dinner
- **THEN** an error is thrown

#### Scenario: a money change for another expense

- **WHEN** an event of Dinner, or an event whose kind is category and whose ID is the same as Lunch's, is compared with your money change to Lunch
- **THEN** an error is thrown

#### Scenario: the received time

- **WHEN** an event is judged, and the received time is -1, 1.5 or not a number
- **THEN** an error is thrown

#### Scenario: the corrected time and the device ID

- **WHEN** a stamp for a new change is taken, and the corrected time is -1, 1.5 or not a number, or the device ID is the empty string, `phone a` or `phöne`
- **THEN** an error is thrown

#### Scenario: no later stamp can be taken

- **WHEN** a stamp for a new change is taken, and the latest stamp seen is `9007199254740991/9007199254740991/phone-b`
- **THEN** an error is thrown

### Requirement: SYNC-19.2 Keeps the greater value when the stamps are the same

WHEN an event's stamp is the same as the stamp of a unit in the record, the domain package SHALL keep the greater of the two values, with the stamp unchanged, so the result does not depend on which event is merged first. The comparison does not go by the language setting: strings are compared UTF-16 code unit by code unit from the start, the first difference deciding which is greater, and when everything before it is the same, the longer one is greater; numbers are compared by value; "yes" is greater than "no"; having a note is greater than having no note; categories are compared by color, ID, then name, in that order; an expense's money unit is compared by amount, currency, payments, shares, then split, in that order; payments and shares are each compared one at a time from the start, each one first by amount, then by participant, and when everything before it is the same, the list with more of them is greater; splits are compared as SYNC-388.1 says. When comparing in order, the first difference decides which is greater. A repayment's money unit is compared as SYNC-385.1 says, an expense's store as SYNC-387.1 says, and a category's icon as SYNC-471.1 says.

#### Scenario: title

- **WHEN** two events, each with the stamp `2000/0/phone-a`, change Dinner's title to "Supper" and "Late dinner"; "Dinner" and "Dinner at eight"; "Supper" and "dinner"; "Supper" and "晚餐"; "😀" and "～", each merged in the two orders
- **THEN** the values kept are "Supper", "Dinner at eight", "dinner", "晚餐" and "～", respectively, and the stamp is still `2000/0/phone-a`

#### Scenario: the date, the note and the trash

- **WHEN** two events with the same stamp change the date to `2025-03-14` and `2025-03-15`; one changes the note to "Window seat" and the other to no note; one moves Dinner to the trash and the other restores it
- **THEN** the values kept are `2025-03-15`, "Window seat" and in the trash, respectively

#### Scenario: category

- **WHEN** two events with the same stamp change the category to `cat-fuel` "Fuel" in `#1E88E5` and `cat-food` "Food & Dining" in `#D81B60`; to `cat-a` "Zoo" and `cat-b` "Apple" in the same color; to the same color and ID with the names "Food" and "Dining"
- **THEN** the values kept are "Food & Dining", `cat-b` "Apple" and "Food", respectively

#### Scenario: the money unit

- **WHEN** two events with the same stamp change the money unit to 10000 `USD` and 10001 `JPY`; to 10001 `JPY` paid by Taylor and 10001 `USD` paid by Casey; with the same amount and currency, to Casey paying 10001 with the shares Blake 5001 and Taylor 5000, and Taylor paying 10001 with the shares Blake 3334, Taylor 3334 and Casey 3333; to Casey paying 6000 and Taylor paying 4001, and Blake paying 10001; with the same payments, the shares to Blake 5001, Taylor 5000, and Blake 3334, Taylor 3334, Casey 3333; the shares to Blake 5000, Taylor 5001, and Taylor 5000, Blake 5001; to Casey paying 10001, and Casey paying 10001 and Taylor paying 0
- **THEN** the units kept are, respectively, the 10001 `JPY` one, the 10001 `USD` one, the one Taylor pays, the one where Blake pays 10001, the one with Blake 5001 and Taylor 5000, the one with Taylor 5000 and Blake 5001, and the one with two payments

#### Scenario: the money unit differing only in the split

- **WHEN** two events with the same stamp change Dinner's money unit to two units whose amount, currency, payments and shares are all as before, one carrying Dinner's even split and the other with no split, merged in the two orders
- **THEN** the unit carrying the split is kept, with the stamp unchanged

#### Scenario: the amount compared first, the split last

- **WHEN** there are two units with the same stamp: one is 10000 USD, Casey paying 10000, the shares being, in order, Blake 3334, Taylor 3333, Casey 3333, carrying Dinner's even split; the other is Dinner's original 10001 USD, with no split; the two events are merged in the two orders, or one unit is on the phone and the other in a snapshot, whichever side is the phone's
- **THEN** the unit kept is in each case the 10001 USD one, with no split

#### Scenario: units of a category, a group and a member

- **WHEN** two events with the same stamp rename the group to "Brisbane" and "Brissie"; change the member to removed from the group and not removed; change the category to archived and not archived; change the category's color to `#1E88E5` and `#43A047`
- **THEN** the values kept are "Brissie", removed from the group, archived and `#43A047`, respectively

#### Scenario: three values

- **WHEN** three events, each with the stamp `2000/0/phone-a`, change Dinner's title to "Supper", "Late dinner" and "Dinner at eight", merged in six orders
- **THEN** each of the six orders keeps "Supper"

### Requirement: SYNC-200.1 The units of a "not a duplicate" record

The domain package SHALL give a "not a duplicate" record only one unit, "the two expenses", whose value is the IDs of two expenses, saying that these two are not the same expense, whatever the order of the two IDs; a record of this kind cannot be permanently deleted (SYNC-4.5). WHEN an event's stamp is the same as the stamp of this unit in the record (SYNC-19.2), the domain package SHALL compare the first ID, then the second ID, in that order, and keep the greater value. IF an event of a "not a duplicate" record breaks the rules, THEN the domain package SHALL judge that it is not applied; the reason is the structure: the value of "the two expenses" is an array of exactly two strings, neither of the two the empty string, and different from each other. It does not check whether the two IDs are expenses: that would depend on other records, and judging looks at only one event (ADR-0016).

#### Scenario: a valid "not a duplicate" record

- **WHEN** the first event of the "not a duplicate" record `pair-1` is judged, with the value of "the two expenses" being, in order, `dinner` and `supper`; or, in order, `supper` and `dinner`; or an event that changes this unit, carrying the version it is based on, is judged
- **THEN** each can be applied

#### Scenario: the two expenses

- **WHEN** the value of "the two expenses" has only one ID, `dinner`; has three, `dinner`, `supper` and `taxi`; is `dinner` and `dinner`; has one that is the empty string or the number 7; is the text `dinner,supper`; or is an object with two fields, not an array
- **THEN** none is applied; the reason is the structure

#### Scenario: another unit and permanent deletion

- **WHEN** an event of a "not a duplicate" record also changes "name"; changes not one unit; or permanently deletes the record
- **THEN** none is applied; the reason is the structure

#### Scenario: merging

- **WHEN** the first event of `pair-1` is merged
- **THEN** the record has content to show: `dinner` and `supper` (SYNC-16.3)

#### Scenario: the same stamp

- **WHEN** two events with the same stamp change "the two expenses" to `dinner`, `supper` and `dinner`, `taxi`; to `dinner`, `supper` and `supper`, `dinner`, each merged in the two orders
- **THEN** the values kept are `dinner`, `taxi`, and `supper`, `dinner`, respectively, with the stamp unchanged

### Requirement: SYNC-201.1 Points out the possible duplicates and the expense each may duplicate

WHEN given a shared ledger's expenses, each as its ID, creation stamp, date, amount, currency and whether it is in the trash, together with each pair of IDs the shared ledger's "not a duplicate" records name, and this phone's device ID, the domain package SHALL point out each pair on this phone: neither of the two expenses is in the trash, their dates, amounts and currencies are all the same, the device IDs of their creation stamps differ, one of them being this phone's device ID, and no pair of IDs is exactly these two expenses' IDs, in either order. Each pair reports the possible duplicate, that is, the one whose creation stamp is later (SYNC-1.1), and the expense it may duplicate, that is, the earlier one. The pairs reported are ordered by the possible duplicate's creation stamp from earliest to latest, and several pairs of the same expense then by the creation stamp of the expense it may duplicate from earliest to latest. The result depends only on what is given, not on the order in which it is given; what is given is not altered.

#### Scenario: two phones each recorded one

- **WHEN** Dinner's creation stamp is `1000/0/phone-a`, Supper's is `2000/0/phone-b`, each of the two is `2025-03-14`, 10001 USD, not in the trash, and there are no "not a duplicate" records; this phone's device ID is `phone-a`, or `phone-b`
- **THEN** the two phones point out the same pair: Supper is the possible duplicate, and Dinner is the expense it may duplicate

#### Scenario: a phone that recorded neither

- **WHEN** the same two expenses, and this phone's device ID is `phone-c`
- **THEN** there is no pair at all

#### Scenario: not the same

- **WHEN** Supper's amount is 10000; or its currency is JPY; or its date is `2025-03-15`
- **THEN** there is no pair at all

#### Scenario: recorded by the same phone

- **WHEN** Supper's creation stamp is `2000/0/phone-a`
- **THEN** there is no pair at all

#### Scenario: the trash

- **WHEN** Dinner is in the trash; or Supper is in the trash; or the two expenses are in it
- **THEN** there is no pair at all

#### Scenario: said not to be duplicates

- **WHEN** a pair of IDs is Dinner's and Supper's, or Supper's and Dinner's; or a pair is Dinner's and that of another expense, Taxi
- **THEN** in the first two cases there is no pair at all; in the last, Supper is still the possible duplicate, and Dinner is the expense it may duplicate

#### Scenario: the same milliseconds

- **WHEN** Dinner's creation stamp is `1000/0/phone-a`, and Supper's is `1000/0/phone-b`
- **THEN** Supper is the possible duplicate, and Dinner is the expense it may duplicate

#### Scenario: the same milliseconds, different counters

- **WHEN** Supper's creation stamp is `1000/0/phone-b`, and Dinner's is `1000/1/phone-a`: this phone added Dinner only after applying Supper (SYNC-2.1); this phone's device ID is `phone-a`, or `phone-b`
- **THEN** the two phones point out that Dinner is the possible duplicate, and Supper is the expense it may duplicate: the counter is compared before the device ID

#### Scenario: three phones each recorded one

- **WHEN** three expenses that are the same: Dinner (`1000/0/phone-a`), Supper (`2000/0/phone-b`) and Snack (`3000/0/phone-c`)
- **THEN** on `phone-a`, in order, Supper against Dinner and Snack against Dinner; on `phone-b`, in order, Supper against Dinner and Snack against Supper; on `phone-c`, in order, Snack against Dinner and Snack against Supper

#### Scenario: the same phone recorded two that are the same

- **WHEN** three expenses that are the same: Dinner (`1000/0/phone-a`), Brunch (`1500/0/phone-a`) and Supper (`2000/0/phone-b`); after that, a pair of IDs is Dinner's and Supper's
- **THEN** before that, on each of `phone-a` and `phone-b`, in order, Supper against Dinner and Supper against Brunch, and Dinner and Brunch are not paired; after that, only Supper against Brunch remains

#### Scenario: the order given

- **WHEN** the three expenses the three phones each recorded are given in six orders
- **THEN** each order gives the same result

#### Scenario: no expenses, or only one

- **WHEN** the expenses given are empty, or are only Dinner
- **THEN** there is no pair at all

#### Scenario: does not alter the data given

- **WHEN** the two expenses the two phones each recorded are given
- **THEN** the expenses given and each pair of IDs are the same as before

### Requirement: SYNC-380.1 A repayment's units

The domain package SHALL divide a repayment into three units: the date; the money unit, that is, the amount, the currency, the payer and the receiver; and whether it is in the trash. A repayment can be permanently deleted (SYNC-4.5). IF the values of these units in a repayment's event break the rules, THEN the domain package SHALL judge that it is not applied; the reason is the structure. The rules are: the date is a valid expense date (LEDGER-9.1); the money unit carries exactly four items, the amount, the currency, the payer and the receiver, the amount being an integer between 1 and 999,999,999,999 (LEDGER-4.1), the currency a string, and the payer and the receiver each not an empty string, and different from each other; whether it is in the trash is a boolean. When the currency is not in the fixed currency table, the reason is the currency (SYNC-7.2). It does not check whether the payer and the receiver are members of the group: that depends on other records, and judging looks only at one event (ADR-0016).

#### Scenario: a valid repayment

- **WHEN** these are judged: Blake's repayment's first event; an event carrying the version it is based on that changes only its date; an event that changes only its money unit; an event that only moves it to the trash; an event that permanently deletes it; a repayment whose amount is 1 or 999999999999; or a repayment whose payer and receiver are `ghost-1` and `ghost-2`
- **THEN** each can be applied

#### Scenario: date

- **WHEN** the repayment's date is `2025-02-30`, `2025-3-20`, an empty string or null
- **THEN** it is not applied; the reason is the structure

#### Scenario: amount

- **WHEN** the repayment's amount is 0, -1, 12.5, 1000000000000 or the text `5000`
- **THEN** it is not applied; the reason is the structure

#### Scenario: payer and receiver

- **WHEN** the payer and the receiver are both `blake`; one of them is an empty string or the number 7; the money unit lacks the receiver; it carries two extra items, "payments" and "shares"; or the money unit is Dinner's money unit
- **THEN** none is applied; the reason is the structure

#### Scenario: the currency

- **WHEN** the repayment's currency is `XYZ`; or the currency is `XYZ`, and the payer and the receiver are also both `blake`; or the currency is the number 7
- **THEN** the first is not applied, and the reason is the currency; the last two are not applied, and the reason is the structure (SYNC-10.2)

#### Scenario: whether it is in the trash

- **WHEN** that unit's value is the text `yes`
- **THEN** it is not applied; the reason is the structure

#### Scenario: units a repayment does not have

- **WHEN** a repayment's event also changes "title", "note", "category" or "store"; or changes no unit
- **THEN** none is applied; the reason is the structure

#### Scenario: the clock and the device

- **WHEN** a repayment's first event and an event that permanently deletes a repayment have stamps an hour later than their received time; or the device ID of their stamp is not the uploader's device ID
- **THEN** they are not applied; the reasons are the clock (SYNC-9.1) and the device (SYNC-65.1) respectively

### Requirement: SYNC-381.1 An expense's money unit can carry a split

The domain package SHALL let an expense's money unit carry a split, or not carry one: a money unit without a split is always valid. A split has four items: the way, which is Equally, By percentage, By amount or By item; the people sharing, in order; the rows, in order, each row having an amount, whom the row is for, and a name; and how the rest is split, the rest being the expense's amount minus each row's amount, and the method of splitting it being evenly among the people listed, by each person's percentage, or in proportion to what the rows give each person. IF the split in an event breaks the rules, THEN the domain package SHALL judge that it is not applied; the reason is the structure. The rules are: the split carries exactly these four items; there is at least one person sharing, none of them an empty string, and no one appears two times; each row carries exactly an amount, whom it is for and a name, the amount being an integer between 0 and 999,999,999,999, whom it is for listing only people sharing, in the order of the people sharing, with no one appearing two times, and listing no one when it is for every person sharing, and the name being a non-empty string, or null when there is no name; when the rest is split evenly, the people listed are all people sharing, in the order of the people sharing, with no one appearing two times, and no one is listed when it is split among every person sharing; when it is split by percentage, it lists exactly one percentage for each person sharing, in the order of the people sharing, each an integer between 0 and 100, adding up to 100; when it is split in proportion, it carries nothing else; and the rows and the rest fit the way: Equally has no rows, and its rest is split evenly, listing no one; By percentage has no rows, and its rest is split by percentage; in By amount, each row is for only one person and has no name, each person has at most one row, the rows follow the order of the people sharing, a row lists its person even when there is only one person sharing, and the rest can take any of the three methods; By item has no other limits on its rows and its rest. A split with a given meaning has only one form, so two splits with the same meaning are also the same when compared by SYNC-388.1: no one is listed when a row is for every person sharing, or when the rest is split evenly among every person sharing, and a row of By item, or the rest of By amount or By item split evenly, that lists every person sharing breaks the rules, also when there is only one person sharing; people listed in an order different from the people sharing's also break the rules, as do the rows of By amount in an order different from the people sharing's, so when two phones record the same amount for each person, the splits they write are exactly the same. When the sum of the rows' amounts is larger than the expense's amount, the reason is the sum (SYNC-8.2). It does not check whether the shares can be worked out from the split, nor whether the people in the split are people in the shares or members of the group (ADR-0058).

#### Scenario: valid splits

- **WHEN** Dinner's money unit carries Dinner's even split; Dinner's items; the way By percentage, with the percentages 40, 35, 25 in order, or 100, 0, 0; the way By amount, with the rows 2000 for `blake` and 3000 for `taylor`, and the rest split evenly among `casey` alone, in proportion, or by the percentages 0, 0, 100; the way By amount, no rows, and the rest split evenly among everyone; the way By item, no rows; the way By item, with one row of 0 for `blake` and `casey`, with no name; the way By item, no rows, and the rest split evenly among `blake` and `casey`; the way By amount, with only `blake` as a person sharing, and a row for `blake`
- **THEN** each can be applied

#### Scenario: the split and the shares do not match

- **WHEN** Dinner's shares are still Blake 3334, Taylor 3334, Casey 3333, but the split is the way By percentage, with the percentages 100, 0, 0; or the split's people sharing are `dana` and `evan`, neither of whom is in the shares
- **THEN** it can be applied

#### Scenario: an item missing or extra

- **WHEN** the split lacks the way, the people sharing, the rows or how the rest is split; it carries an extra item, "note"; the split is null; a row lacks a name, or carries an extra item; the rest is split evenly but also carries percentages
- **THEN** none is applied; the reason is the structure

#### Scenario: way

- **WHEN** the split's way is `weight`, an empty string or the number 1
- **THEN** it is not applied; the reason is the structure

#### Scenario: people sharing

- **WHEN** the split's people sharing are empty; one of them is an empty string or the number 7; `blake` appears two times; or they are not a list but the text `blake`
- **THEN** none is applied; the reason is the structure

#### Scenario: rows

- **WHEN** the way is By item, and a row's amount is -1, 0.5 or 1000000000000; the people it is for include `dana`, who is not a person sharing; `blake` appears two times in the same row; or its name is an empty string or the number 7
- **THEN** none is applied; the reason is the structure; when the name is one space, it can be applied

#### Scenario: how the rest is split

- **WHEN** the way is By item, and the rest is split evenly among `dana`, who is not a person sharing, or lists `blake` two times; it is split by percentage but lists only two people, lists four, or lists three in an order different from the people sharing's; the percentages add up to 99 or 101; one percentage is 33.5, -1 or 101; or the method is `weight`
- **THEN** none is applied; the reason is the structure

#### Scenario: the way does not match the rows and the rest

- **WHEN** the way is Equally, but it carries a row, its rest lists only `blake`, or its rest is split by percentage or in proportion; the way is By percentage, but it carries a row, or its rest is split evenly; the way is By amount, but a row is for two people, a row lists no one, a row has a name, or `blake` has two rows
- **THEN** none is applied; the reason is the structure

#### Scenario: another form with the same meaning

- **WHEN** the way is By item, and a row lists every one of `blake`, `taylor`, `casey` as the people it is for; the only person sharing is `blake`, and a row lists `blake`; the way is By item or By amount, and the rest is split evenly among `blake`, `taylor`, `casey`, each of them listed; the way is By item, and a row is for `casey`, `blake`, or the rest is split evenly among `casey`, `blake`, in an order different from the people sharing's; the way is By amount, and the rows are first 3000 for `taylor`, then 2000 for `blake`, in an order different from the people sharing's
- **THEN** none is applied; the reason is the structure

#### Scenario: two phones record the same amount for each person

- **WHEN** two phones each write Dinner's split as the way By amount, 2000 for `blake` and 3000 for `taylor`, and the rest split evenly among `casey`, each with the rows in the order of the people sharing
- **THEN** the two can each be applied, and the splits are exactly the same: one phone's change does not count as overwriting the other's amount (SYNC-14.2), and when the two stamps are the same, the split kept is also this split (SYNC-388.1); the same amounts with the rows written in reverse are not applied; the reason is the structure

#### Scenario: the rows' sum is larger than the amount

- **WHEN** the two rows of Dinner's items are changed to 4002 and 6000; or, at the same time, the way is also `weight`
- **THEN** the former is not applied, and the reason is the sum; the latter is not applied, and the reason is the structure (SYNC-10.2)

### Requirement: SYNC-382.1 Merges repayments unit by unit, with the same result on every phone

WHEN a repayment's events are merged into the repayment they refer to, or a repayment in a snapshot is merged into the same repayment on the phone, the domain package SHALL use the same rules as for expenses (SYNC-11.1, SYNC-13.1, SYNC-15.1 to SYNC-17.1, SYNC-99.1): the three units, the date, the money unit and whether it is in the trash, each keep the value with the later stamp and that stamp, and the units the event does not change stay as they are; the amount, the currency, the payer and the receiver are one unit, the unit with the later stamp is kept as a whole, and the result never has one event's amount with another event's payer or receiver. Whatever order the same set of events is merged in, and however many times events among them are repeated, the repayment's merged result and the latest stamp the phone has seen are exactly the same (SYNC-17.1); when some of them come through a snapshot, the repayment's merged result is also exactly the same, so the result is the same on every phone. Through a snapshot, the latest stamp seen is not part of this guarantee: a snapshot carries only the merged result, a repayment that was permanently deleted is only a tombstone in the snapshot, and the stamps of changes later than it are not in it (SYNC-99.1). The records and events given are not altered.

#### Scenario: a repayment's first event

- **WHEN** the phone does not have Blake's repayment yet, and merges its first event
- **THEN** the record's three units all hold its values, each with the stamp `1000/0/phone-b`; the latest stamp seen is `1000/0/phone-b`

#### Scenario: two phones change different units

- **WHEN** one event changes the date to `2025-03-21` at `2000/0/phone-a`, and another changes the money unit to 6000 USD at `2000/0/phone-b` (the payer and the receiver unchanged), whichever is merged first
- **THEN** the date is `2025-03-21`, with the stamp `2000/0/phone-a`; the money unit is 6000 USD, `blake` repaying `casey`, with the stamp `2000/0/phone-b`; whether it is in the trash is unchanged

#### Scenario: two phones change the money unit

- **WHEN** one event changes the amount to 6000 at `2000/0/phone-a` (`blake` repaying `casey`), and another changes the receiver to `taylor` at `3000/0/phone-b` (5000, `blake` repaying `taylor`), whichever is merged first
- **THEN** the money unit is `phone-b`'s as a whole: 5000 USD, `blake` repaying `taylor`, not 6000

#### Scenario: two phones each change one person

- **WHEN** one event changes the payer to `taylor` at `2000/0/phone-a` (`taylor` repaying `casey`), and another changes the receiver to `taylor` at `3000/0/phone-b` (`blake` repaying `taylor`), whichever is merged first
- **THEN** the money unit is `phone-b`'s as a whole: `blake` repaying `taylor`; the payer and the receiver are never both `taylor`

#### Scenario: the same milliseconds

- **WHEN** the stamps of two events that change the money unit are `2000/0/phone-b` and `2000/1/phone-a`; or `2000/0/phone-a` and `2000/0/phone-b`, whichever is merged first
- **THEN** the unit kept is that of `2000/1/phone-a` and that of `2000/0/phone-b` respectively

#### Scenario: a change arrives before the first event

- **WHEN** the phone does not have Blake's repayment yet, and first merges the event at `2000/0/phone-a` that changes the date to `2025-03-21`, then its first event
- **THEN** first there is a record with only one unit, the date, which has no content to show (SYNC-16.3); after that, the date is still `2025-03-21`, with the stamp `2000/0/phone-a`, and the other two units come from the first event

#### Scenario: shuffled order and repeats

- **WHEN** a set of events holds Blake's repayment's first event, two changes of the money unit by each of the two phones, two changes of the date, a move to the trash and a restore; they are shuffled 200 times with random numbers from a fixed seed, each time also repeating a few of them at random, and are judged and merged one by one
- **THEN** each time, the result and the latest stamp seen are exactly the same as when each is merged once in the order of their stamps

#### Scenario: mixed with events not applied

- **WHEN** that set of events also holds a change whose payer and receiver are the same, a change whose currency is `XYZ`, and a change and a permanent deletion whose stamps are an hour later than their received time, all of them with stamps later than the other events'
- **THEN** each time, the result is the same as without those events

#### Scenario: randomly generated events

- **WHEN** 150 events that can be applied, for three repayments, are generated with random numbers from a fixed seed, with only 12 different stamps, so stamps are often the same, and only one of the repayments has an event that permanently deletes it; they are shuffled 50 times, each time also repeating a few of them at random, and are merged one by one
- **THEN** each time, the result is exactly the same: that one repayment is only a tombstone, and the other two are not deleted and have all three units

#### Scenario: through a snapshot

- **WHEN** 150 such events generated from another seed are divided at random into two piles 50 times, some events being in each of the two piles; each time, one pile is merged into the snapshot's records, the other into the phone's records, and then each repayment of the snapshot is merged into the phone's
- **THEN** each time, each repayment's units, stamps and tombstone are exactly the same as the result of merging all 150 events, two of the repayments being not deleted and having all three units; merging the same snapshot again leaves the result unchanged

#### Scenario: does not alter the data given

- **WHEN** an event that changes the money unit is merged into Blake's repayment; the snapshot's Blake's repayment is merged into the phone's
- **THEN** the records and events given are the same as before merging

### Requirement: SYNC-383.1 Keeps a repayment's deletion and a concurrent change

WHEN one event moves a repayment to the trash and another event changes its date or its money unit, the domain package SHALL keep the two of them, whichever is merged first and whichever has the later stamp, for events and snapshots alike: the repayment is in the trash, carrying the changed date or money unit, so an event that later restores it brings it back with that change. The unit "whether it is in the trash" is compared only with events that change the same unit: a restore with a later stamp prevails over an earlier move to the trash, and a later move to the trash prevails over an earlier restore. Whether that money change overwrote another phone's own money change (SYNC-384.1) does not depend on whether the repayment is in the trash. An event that permanently deletes the repayment follows SYNC-13.1: the repayment is left with only its tombstone, and it stays deleted whatever event of it is merged afterwards, with an earlier stamp or a later one.

#### Scenario: one phone deletes, another changes the amount at the same time

- **WHEN** one event at `2000/0/phone-a` moves Blake's repayment to the trash and another at `3000/0/phone-b` changes the amount to 6000, the version the two are based on being `1000/0/phone-b`, whichever is merged first
- **THEN** the repayment is in the trash, with the stamp `2000/0/phone-a`, and the money unit is 6000 USD, with the stamp `3000/0/phone-b`

#### Scenario: the change's stamp is earlier than the deletion's

- **WHEN** the event changing the amount is at `2000/0/phone-b` and the event moving it to the trash at `3000/0/phone-a`, whichever is merged first
- **THEN** the repayment is in the trash and the money unit is 6000 USD: the later deletion did not overwrite the earlier money change

#### Scenario: one phone deletes, another changes the date at the same time

- **WHEN** one event at `2000/0/phone-a` moves the repayment to the trash and another at `3000/0/phone-b` changes the date to `2025-03-21`, whichever is merged first
- **THEN** the repayment is in the trash and the date is `2025-03-21`

#### Scenario: restored afterwards

- **WHEN** the event at `4000/0/phone-a` restoring it is merged next
- **THEN** the repayment is not in the trash, the money unit is 6000 USD and the date is `2025-03-21`

#### Scenario: one phone restores, another deletes again

- **WHEN** after Blake's repayment is moved to the trash at `1500/0/phone-a`, one event at `2000/0/phone-a` restores it and another at `3000/0/phone-b` moves it to the trash, whichever is merged first; or the two events' stamps are swapped
- **THEN** in the former case it is in the trash, and in the latter it is not

#### Scenario: permanent deletion

- **WHEN** the event at `2000/0/phone-a` permanently deleting Blake's repayment is merged with the event at `3000/0/phone-b` changing the amount to 6000 and the event at `3500/0/phone-b` restoring it, whichever is merged first; or the event that permanently deletes it arrives before its first event
- **THEN** the repayment is deleted in every case and has no units, and the tombstone's stamp is `2000/0/phone-a`

#### Scenario: two phones each permanently delete it

- **WHEN** two events at `2000/0/phone-a` and `2500/0/phone-b` permanently delete Blake's repayment, whichever is merged first
- **THEN** the tombstone's stamp is `2500/0/phone-b`

#### Scenario: a snapshot

- **WHEN** Blake's repayment on the phone was moved to the trash at `2000/0/phone-a`, and the snapshot's repayment had its amount changed to 6000 at `3000/0/phone-b`; or the two sides are swapped; or the snapshot's repayment has only a tombstone from `2000/0/phone-a`, and the phone's repayment had its amount changed at `3000/0/phone-b`
- **THEN** in the first two cases the result is in the trash and the money unit is 6000 USD; in the third there is only the tombstone from `2000/0/phone-a`, with no units

### Requirement: SYNC-384.1 Points out an overwritten money change to a repayment

WHEN an event is compared with the phone's own money change to a repayment, the domain package SHALL point out, by SYNC-14.2's rules, whether that change is overwritten by this event: it is overwritten when the event changes this repayment's money unit, its stamp is later than that change's, and its money unit either is based on a version earlier than that change's stamp or carries no version it is based on. This looks only at this event and that change, not at the record as it is now, nor at whether the repayment is in the trash. When the two units' amount, currency, payer and receiver are all the same, it is not counted as overwritten; nor is it when the event does not change the money unit, changing only the date or whether it is in the trash, or permanently deletes the repayment: the date and whether it is in the trash are merged only by SYNC-382.1, with no such comparison. IF the event given to be compared refers to a repayment other than the one that change belongs to, with a different kind or ID, THEN the domain package SHALL throw an error and return no result.

#### Scenario: two people change the amount at the same time

- **WHEN** Blake's repayment's money unit at `1000/0/phone-b` is 5000 USD, `blake` repaying `casey`; you change it to 5500 at `5000/0/phone-you`; Bob's event at `6000/0/phone-bob` changes it to 6000, based on the version `1000/0/phone-b`
- **THEN** your change is overwritten by Bob's event; compared again, the answer is the same

#### Scenario: changed after seeing it

- **WHEN** the version Bob's event is based on is `5000/0/phone-you`; or `5500/0/phone-carol`, later than your change
- **THEN** your change is not overwritten

#### Scenario: the event is earlier or has the same stamp

- **WHEN** Bob's event's stamp is `4000/0/phone-bob`; or the event's stamp is also `5000/0/phone-you`, but its amount is 6000, the version each is based on being `1000/0/phone-b`
- **THEN** your change is not overwritten

#### Scenario: carries no version it is based on

- **WHEN** in Bob's event at `6000/0/phone-bob`, the money unit carries no version it is based on
- **THEN** your change is overwritten

#### Scenario: changed to exactly the same content

- **WHEN** you and Bob both change it to 5500 USD, `blake` repaying `casey`, and the version Bob's event is based on is `1000/0/phone-b`
- **THEN** your change is not overwritten

#### Scenario: the same amount, different elsewhere

- **WHEN** you and Bob both change it to 5500, but Bob's currency is `TWD`; or the payer is `taylor`; or the receiver is `taylor`; or the payer and the receiver are swapped
- **THEN** your change is overwritten in each case

#### Scenario: the same event also moves the repayment to the trash

- **WHEN** Bob's event at `6000/0/phone-bob` changes the amount to 6000 and also moves the repayment to the trash, the version each is based on being `1000/0/phone-b`
- **THEN** your change is overwritten

#### Scenario: does not change the money unit

- **WHEN** Bob's event at `6000/0/phone-bob` only changes the date to `2025-03-21`; or only moves the repayment to the trash; or permanently deletes it
- **THEN** your change is not overwritten in any case

#### Scenario: another record

- **WHEN** an event of another repayment, or an event whose kind is expense and whose ID is the same as Blake's repayment's, is compared with your money change to Blake's repayment
- **THEN** an error is thrown

### Requirement: SYNC-385.1 Keeps the greater repayment money unit when the stamps are the same

WHEN a repayment's money unit in an event or a snapshot has the same stamp as that unit in the record, the domain package SHALL keep the greater of the two units, with the stamp unchanged, so the result does not depend on which is merged first or which side is the snapshot: the amount, the currency, the payer and the receiver are compared in that order, and the first difference decides which is greater; amounts are compared as numbers, and the currency, the payer and the receiver as strings by SYNC-19.2. A repayment's date and whether it is in the trash follow SYNC-19.2: dates are compared as strings, and "yes" is greater than "no".

#### Scenario: amount and currency

- **WHEN** two events, each with the stamp `2000/0/phone-a`, change Blake's repayment's money unit to 5000 `USD` and 5001 `JPY`; to 5000 `JPY` and 5000 `USD`; to 9000 `USD` and 10000 `USD`, each merged in the two orders
- **THEN** what is kept is, respectively, the one with 5001 `JPY`, the one with 5000 `USD` and the one with 10000 `USD`, the stamp still `2000/0/phone-a`: amounts are compared as numbers, not as strings

#### Scenario: payer and receiver

- **WHEN** with the same amount and currency, two events with the same stamp change it to `blake` repaying `casey` and `casey` repaying `blake`; to `blake` repaying `casey` and `blake` repaying `taylor`; to `blake` repaying `taylor` and `casey` repaying `blake`, each merged in the two orders
- **THEN** what is kept is, respectively, `casey` repaying `blake`, `blake` repaying `taylor`, and `casey` repaying `blake`: the payer is compared first

#### Scenario: three values

- **WHEN** three events, each with the stamp `2000/0/phone-a`, change the amount to 5000, 7000 and 6000, merged in six orders
- **THEN** each of the six orders keeps 7000

#### Scenario: date and trash

- **WHEN** two events with the same stamp change the repayment's date to `2025-03-20` and `2025-03-21`; one moves it to the trash and one restores it, each merged in the two orders
- **THEN** what is kept is, respectively, `2025-03-21` and in the trash

#### Scenario: a snapshot

- **WHEN** in Blake's repayment on the phone and in the snapshot, the money unit's stamp is `2000/0/phone-a` in each, with the values 5000 USD and 6000 USD; or `blake` repaying `casey` and `casey` repaying `blake`
- **THEN** what is kept is, respectively, the 6000 USD one and the one with `casey` repaying `blake`, whichever side is the phone's

### Requirement: SYNC-386.1 An expense's store is replaced as a whole

The domain package SHALL merge an expense's store as one unit (SYNC-11.1), for events and snapshots alike (SYNC-99.1): the value with the later stamp is kept as a whole, its store name, address and location all together, and the result never has one event's store name with another event's address or location. "no store" is a value too: a "no store" with a later stamp prevails over an earlier store, and a later store prevails over an earlier "no store". The store and the expense's other units are merged separately, so changing the store does not touch the title, the category or the money unit, and changing them does not touch the store; the store has no comparison for being overwritten (SYNC-14.2). An expense that had no store unit has one after an event that changes the store is merged.

#### Scenario: the first event carries the store

- **WHEN** the phone does not have Dinner yet and merges its first event, which carries the store Starbucks
- **THEN** the record has seven units, the store is Starbucks, and its stamp is `1000/0/phone-a`

#### Scenario: a store only later

- **WHEN** Dinner's first event, which carries no store, is merged, and then the event at `2000/0/phone-b` changing the store to Night market stall, which carries no version it is based on
- **THEN** the store is Night market stall, with the stamp `2000/0/phone-b`, and the other six units are unchanged

#### Scenario: two phones chose different stores

- **WHEN** one event at `2000/0/phone-a` changes Dinner's store to Starbucks and another at `3000/0/phone-b` changes it to Night market stall, whichever is merged first
- **THEN** the store is Night market stall as a whole: no address and no location, not Starbucks's address and location

#### Scenario: removing the store

- **WHEN** one event at `2000/0/phone-a` changes the store to Starbucks and another at `3000/0/phone-b` changes it to no store, whichever is merged first; or the two events' stamps are swapped
- **THEN** in the former case the store is no store, with the stamp `3000/0/phone-b`; in the latter it is Starbucks

#### Scenario: the store and other units

- **WHEN** one event at `2000/0/phone-a` changes Dinner's store to Starbucks and another at `3000/0/phone-b` changes the title to "Supper" and the amount to 10000, whichever is merged first
- **THEN** the store is Starbucks, the title is "Supper", and the money unit is `phone-b`'s; when `phone-a`'s event is compared with your money change to Dinner, your change is not overwritten

#### Scenario: a snapshot

- **WHEN** Dinner's store on the phone was changed to Night market stall at `3000/0/phone-b`, and Dinner's store in the snapshot to Starbucks at `2000/0/phone-a`; or the two sides are swapped; or Dinner on the phone has no store unit, and the snapshot's has Starbucks from `2000/0/phone-a`; or the other way round
- **THEN** the first two keep Night market stall, with the stamp `3000/0/phone-b`; the last two keep Starbucks, with the stamp `2000/0/phone-a`

### Requirement: SYNC-387.1 Keeps the greater store when the stamps are the same

WHEN an expense's store in an event or a snapshot has the same stamp as that unit in the record, the domain package SHALL keep the greater of the two values, with the stamp unchanged, so the result does not depend on which is merged first or which side is the snapshot: a store is greater than no store; when the two are both stores, the store name, the address, the latitude and the longitude are compared in that order, and the first difference decides which is greater; store names are compared as strings by SYNC-19.2; an address is greater than no address, and when both have an address, the addresses are compared as strings; a location is greater than no location, and when both have a location, the latitudes and longitudes are compared as numbers.

#### Scenario: a store and no store

- **WHEN** two events, each with the stamp `2000/0/phone-a`, one changing Dinner's store to Night market stall and one to no store, are merged in the two orders
- **THEN** Night market stall is kept, the stamp still `2000/0/phone-a`

#### Scenario: store name and address

- **WHEN** two events with the same stamp change the store to "Cafe" and "Night market stall", each with only a store name; to the same store name, one with no address and one with the address "1 Queen St"; to the same store name, with the addresses "1 Queen St" and "2 Queen St", each merged in the two orders
- **THEN** what is kept is, respectively, "Night market stall", the one with an address, and the one with "2 Queen St"

#### Scenario: location

- **WHEN** with the same store name and address, two events with the same stamp: one has no location and one has the latitude and longitude -27.47 and 153.02; the two have the latitudes -27.47 and 25.03 and the longitudes 153.02 and 121.56; the two both have the latitude 25.03, with the longitudes 121.56 and 121.57; the two have the latitudes 9.5 and 10.5, with the same longitude; the same latitude, with the longitudes 9.5 and 10.5; one has latitude 9.5 and longitude 10.5, and one latitude 10.5 and longitude 9.5, each merged in the two orders
- **THEN** what is kept is, respectively, the one with a location, the one with latitude 25.03, the one with longitude 121.57, the one with latitude 10.5, the one with longitude 10.5, and the one with latitude 10.5: latitudes and longitudes are compared as numbers, not as strings, the latitude first

#### Scenario: the store name is compared first

- **WHEN** two events with the same stamp change the store to Starbucks and to "Tea house", with only a store name
- **THEN** "Tea house" is kept, with no address and no location

#### Scenario: a snapshot

- **WHEN** the stamp of Dinner's store on the phone and in the snapshot is `2000/0/phone-a` in each, with the values Starbucks and no store; or Starbucks and Night market stall
- **THEN** the two cases both keep Starbucks, whichever side is the phone's

### Requirement: SYNC-388.1 How splits are compared

WHEN two money units of expenses are compared and their amount, currency, payments and shares are all the same, the domain package SHALL compare their splits as follows, not by the language setting; judging whether two units are the same (SYNC-14.2) and which unit is kept when the stamps are the same (SYNC-19.2) both use this comparison: no split is less than a split; when both have splits, the way, the people sharing, the rows and how the rest is split are compared in that order, the first difference decides which is greater, and only when all four are the same are the splits the same. The ways, from least to greatest, are By amount, Equally, By item and By percentage. The people sharing are compared from the start, person by person, as strings, and when every earlier person is the same, the one with more people is greater. The rows are compared from the start, row by row, and each row compares the amount, whom it is for and the name, in that order: amounts are compared as numbers; whom it is for is compared person by person, like the people sharing; no name is less than a name, and when both have a name, the names are compared as strings; when every earlier row is the same, the one with more rows is greater. For how the rest is split, the methods, from least to greatest, are split evenly, by percentage and in proportion; when both split evenly, the people listed are compared person by person, like the people sharing; when both are by percentage, they are compared from the start, person by person, each person's percentage first and then the person. Strings are compared by SYNC-19.2.

#### Scenario: a split and no split

- **WHEN** two events with the same stamp change Dinner's money unit to two units whose amount, currency, payments and shares are all the same, one with no split and one carrying Dinner's even split, merged in the two orders
- **THEN** the unit carrying the split is kept

#### Scenario: way

- **WHEN** the same two events, the two units' splits differing only in the way: By amount (no rows, the rest split evenly among everyone) and Equally; By item (no rows, the rest split evenly among everyone) and Equally; By item (no rows, the rest by percentage 40, 35, 25) and By percentage (the same percentages)
- **THEN** what is kept is, respectively, the Equally one, the By item one and the By percentage one

#### Scenario: people sharing

- **WHEN** the two units are both By item, with no rows and the rest split evenly among everyone, and the people sharing are `blake`, `taylor` and `blake`, `taylor`, `casey`; are `blake`, `casey` and `blake`, `taylor`; are `taylor`, `blake` and `blake`, `taylor`
- **THEN** what is kept is, respectively, the one with three people, the one with `blake`, `taylor`, and the one with `taylor`, `blake`

#### Scenario: rows

- **WHEN** the two units are both Dinner's items, differing only in the first row: the amounts are 4000 and 4001; both are 4001, one row for everyone and one only for `blake`; one row has no name and one is called "Pizza"; the names are "Pasta" and "Pizza"; or one unit has only one row, "Pizza", and the other also has "Drinks"
- **THEN** what is kept is, respectively, the one with 4001, the one only for `blake`, the one called "Pizza", the "Pizza" one and the one with two rows

#### Scenario: how the rest is split

- **WHEN** the two units are both By item with the same rows, and the rest is split evenly among everyone and in proportion; split evenly among everyone and by percentage 40, 35, 25; split evenly among everyone and given only to `blake`; by percentage 50, 50, 0 and 50, 49, 1
- **THEN** what is kept is, respectively, the in-proportion one, the by-percentage one, the one given only to `blake`, and the 50, 50, 0 one

#### Scenario: the same split

- **WHEN** an event is compared with your own money change, the two units both carry Dinner's items and are the same in every item, the event's stamp is later, and the version it is based on is earlier than your change
- **THEN** your change is not overwritten (SYNC-14.2)

#### Scenario: a snapshot

- **WHEN** the stamp of Dinner's money unit on the phone and in the snapshot is `2000/0/phone-a` in each, one unit carrying Dinner's items and one with no split
- **THEN** the unit carrying the items is kept, whichever side is the phone's

### Requirement: SYNC-469.1 The value of a category's icon unit

IF the value of a category's icon unit in an event is neither null nor a piece of text that is not empty, or that text carries control characters (U+0000 to U+001F, U+007F to U+009F) or an unpaired surrogate, THEN the domain package SHALL judge that it is not applied; the reason is the structure. Null means that the category has no chosen icon, and its emoji is decided by its name (categories' CATEGORIES-63.4); text is the chosen icon (CATEGORIES-68.2). This rule does not look at whether that text is an icon this app offers (CATEGORIES-64.1), does not limit its length, and does not trim it before judging either: an icon that another version of the app offers is merged and stored by this version all the same (SYNC-474.2). A category's first event may carry the icon, or may not; other events may also change only the icon. A category's icon in a snapshot's content follows the same rule, and a snapshot that breaks it cannot be imported (SYNC-98.7); the same holds when the phone judges its own changes not yet sent (SYNC-21.1).

#### Scenario: valid icons

- **WHEN** what is judged is category Fuel's first event, carrying the icon ⛽️ as well; an event changing only Fuel's icon to 🎮, with or without the version it is based on; an event changing it to null; an event changing it to 🦖, which this app does not offer; and events changing it to `abc`, one space, ⛽ without U+FE0F, "👨‍👩‍👧" joined with zero-width joiners, or 100 🎮
- **THEN** each can be applied

#### Scenario: neither text nor null

- **WHEN** the icon's value is the empty string, the number 7, the boolean true, an array of only one ⛽️, or an object carrying the entry `emoji`
- **THEN** none is applied; the reason is the structure

#### Scenario: control characters and unpaired surrogates

- **WHEN** the icon's value is ⛽️ followed by NUL (U+0000); or followed by a newline (U+000A); or by a tab (U+0009); or by DEL (U+007F); or by U+0085; or is only one unpaired surrogate (U+D83C); or is 🎮 followed by an unpaired U+DC00
- **THEN** none is applied; the reason is the structure

#### Scenario: the structure comes before the device and the clock

- **WHEN** an event changing only Fuel's icon has the empty string as the icon, and its stamp's device ID is also not the uploader's device ID, or its stamp is also one hour later than the received time
- **THEN** it is not applied; the reason is the structure (SYNC-10.2)

#### Scenario: a snapshot

- **WHEN** what is judged is a snapshot that can be imported (SYNC-98.7), except that it also has a category Hotels carrying four units, name, color, whether it is archived, and icon 🏨; or Hotels' icon is null; or is 🦖; or Hotels has only one unit, the icon
- **THEN** each can be imported; it cannot be imported when Hotels' icon is the empty string, the number 7, or 🏨 followed by NUL; it also cannot be imported when the group's record or member Blake's record carries an icon unit

### Requirement: SYNC-470.1 A category's icon and its other units are merged separately

The domain package SHALL merge a category's icon as one unit (SYNC-11.1), the same for events and snapshots (SYNC-99.1): the value with the later stamp stays. Null is a value too: a null with a later stamp prevails over an earlier icon, and a later icon prevails over an earlier null. The icon and the category's other units are merged separately, so an event changing the name, the color or whether it is archived leaves the icon alone, and neither its value nor its stamp changes; changing the icon leaves them alone too. A category that had no icon unit has one after an event changing the icon is merged.

#### Scenario: an event changing only the name leaves the icon alone

- **WHEN** category Fuel's first event is `1000/0/phone-a`, the event `2000/0/phone-a` changes its icon to ⛽️, the event `3000/0/phone-b` changes only its name to "Petrol", and the last two events are merged in the two orders
- **THEN** the two orders give the same result: the name is "Petrol", with the stamp `3000/0/phone-b`; the icon is ⛽️, with the stamp still `2000/0/phone-a`

#### Scenario: changing the color and archiving

- **WHEN** Fuel's icon is ⛽️, and then an event with a later stamp that changes only the color, and an event that only archives it, are merged
- **THEN** the icon is still ⛽️, and its stamp does not change

#### Scenario: the later one stays

- **WHEN** `2000/0/phone-a` changes Fuel's icon to ⛽️ and `3000/0/phone-b` changes it to 🚗, merged in the two orders
- **THEN** the icon is 🚗 in each, with the stamp `3000/0/phone-b`

#### Scenario: null is a value too

- **WHEN** `2000/0/phone-a` changes the icon to ⛽️ and `3000/0/phone-b` to null; or `2000/0/phone-a` changes it to null and `3000/0/phone-b` to ⛽️; each merged in the two orders
- **THEN** in the former the icon is null, in the latter ⛽️, with the stamp `3000/0/phone-b` in each

#### Scenario: changing the icon leaves the other units alone

- **WHEN** after Fuel's first event, an event `2000/0/phone-b` changing only the icon is merged
- **THEN** the values and stamps of the name, the color and whether it is archived do not change, the stamps still `1000/0/phone-a`

#### Scenario: a permanently deleted category

- **WHEN** an event `2000/0/phone-a` that permanently deletes Fuel is merged, and then an event `3000/0/phone-b` that changes its icon to ⛽️
- **THEN** Fuel is still deleted, with no icon (SYNC-13.1)

#### Scenario: a snapshot

- **WHEN** the phone's Fuel icon is ⛽️ with the stamp `2000/0/phone-a`, and the snapshot's Fuel icon is 🚗 with the stamp `3000/0/phone-b`; or the phone's Fuel icon is ⛽️ with the stamp `2000/0/phone-a`, and the snapshot's Fuel has no icon unit; the snapshot's record is merged into the phone's
- **THEN** the icon is 🚗 with `3000/0/phone-b` and ⛽️ with `2000/0/phone-a` respectively; with the phone and the snapshot swapped, the result is the same too

### Requirement: SYNC-471.1 Keeps the greater icon when the stamps are the same

WHEN a category's icon in an event or a snapshot has the same stamp as that unit in the record, the domain package SHALL keep the greater of the two values, with the stamp unchanged, so the result does not depend on which is merged first or which side is the snapshot: an icon is greater than null; when each of the two is an icon, the strings are compared as SYNC-19.2 says.

#### Scenario: an icon and null

- **WHEN** two events, each with the stamp `2000/0/phone-a`, one changing Fuel's icon to ⛽️ and the other to null, are merged in the two orders
- **THEN** ⛽️ stays in each, with the stamp still `2000/0/phone-a`

#### Scenario: two icons

- **WHEN** two events with the same stamp change the icon to ⛽️ and 🚗; to 🎮 and 🚗; to ⛽ without U+FE0F and ⛽️; each merged in the two orders
- **THEN** what stays is 🚗, 🚗 and ⛽️ respectively: ⛽️'s first UTF-16 code unit is U+26FD, 🚗's is U+D83D, and 🎮's is U+D83C; when all the code units before are the same, the longer one is greater

#### Scenario: UTF-16 code units are compared, not code points

- **WHEN** two events with the same stamp change the icon to "～" (U+FF5E) and 🚗 (U+1F697), merged in the two orders
- **THEN** "～" stays: 🚗's first UTF-16 code unit is U+D83D, smaller than U+FF5E, though its code point is greater

#### Scenario: a snapshot

- **WHEN** the phone's Fuel and the snapshot's Fuel have the same stamp for the icon, and one side is ⛽️ and the other null, or one side is ⛽️ and the other 🚗, whichever side is the phone's
- **THEN** after merging, the icon is ⛽️ and 🚗 respectively

### Requirement: SYNC-20.1 When a group becomes a shared ledger, every record gets a stamp

WHEN a group becomes a shared ledger, the mobile app SHALL, in one SQLite transaction, record it as a shared ledger, record this phone's device ID, and record for each of its records each unit's current value and stamp, writing no event: each record takes a new stamp of its own (SYNC-2.1, with the corrected time and this phone's device ID), and every unit of it uses that one; members are each later than the one before in the order of Members (GROUPS-24.5), former members each later than the one before in the order they were removed, and categories each later than the one before in the stored order (CATEGORIES-7.5). If any one of them cannot be saved, none is kept, and the group is still not a shared ledger; when the group is already a shared ledger, nothing changes.

#### Scenario: no event is written

- **WHEN** Brisbane has Dinner and becomes a shared ledger at T
- **THEN** there are no events waiting to upload

#### Scenario: later changes are based on the stamps from then

- **WHEN** Brisbane has Dinner, and after it becomes a shared ledger at T, Dinner's title is changed to "Supper", and then Brisbane is renamed "Brissie"
- **THEN** in the two events, the version the title is based on and the version the group name is based on are each the stamp with milliseconds T and device ID `phone-a`

#### Scenario: members

- **WHEN** Brisbane adds Casey, Blake and Dana in order and then becomes a shared ledger, then each of the three is renamed once, and then Casey is removed from the group
- **THEN** of the versions the three renaming events are based on, Casey's is earlier than Blake's, and Blake's earlier than Dana's, all with milliseconds T; the version the event removing Casey is based on is the same stamp as the version the event renaming Casey is based on

#### Scenario: former members

- **WHEN** Blake is removed from Brisbane first, then Casey is removed, then Brisbane becomes a shared ledger, and afterwards the two of them are added back
- **THEN** of the versions the two events are based on, Blake's is earlier than Casey's, with milliseconds T in each

#### Scenario: category

- **WHEN** Brisbane adds Flights and then becomes a shared ledger, and then Flights, Other and Food & Dining are each renamed once
- **THEN** of the versions the three events are based on, Food & Dining's is earlier than Other's, and Other's earlier than Flights', all with milliseconds T

#### Scenario: an expense in the trash and an archived category

- **WHEN** Brisbane's Pharmacy is in the trash and the category Health is archived, and after Brisbane becomes a shared ledger, Pharmacy is restored, and then Health is restored
- **THEN** each of the two events carries the version it is based on, with milliseconds T

#### Scenario: it cannot be saved

- **WHEN** while Brisbane becomes a shared ledger, writing any one record fails, whichever it is
- **THEN** the local data is the same as before, and Brisbane is not a shared ledger; after recovery it is done again, and renaming Brisbane afterwards writes one event

#### Scenario: already a shared ledger

- **WHEN** after Brisbane becomes a shared ledger at T, it becomes one again at T+60000
- **THEN** the local data does not change; when Brisbane is renamed afterwards, the milliseconds of the version its name is based on are still T

### Requirement: SYNC-410.1 When a group becomes a shared ledger, expenses with a store record the store unit

WHEN a group becomes a shared ledger (SYNC-20.1), the mobile app SHALL, in the same SQLite transaction, also record the store unit for each of its expenses with a stored store, expenses in the trash too: the value is the stored store name, address and location, written the same way as in SYNC-22.3, and the stamp is the one this expense got in SYNC-20.1; an expense with no store does not record this unit, rather than recording it as "no store". So this phone's snapshot carries these stores (SYNC-114.3), and the phone importing it stores and shows them (SYNC-390.3).

#### Scenario: expenses with and without a store

- **WHEN** while Brisbane is not yet a shared ledger, Dinner, whose store is Starbucks, and Lunch, with no store, are added in order; afterwards Brisbane becomes a shared ledger at T
- **THEN** no event is written; in this phone's snapshot, Dinner has seven units, and its store is Starbucks, along with the address and location, with the same stamp as its other six units; Lunch has only six units, with no store unit

#### Scenario: an expense in the trash

- **WHEN** while Brisbane is not yet a shared ledger, Dinner, whose store is Night market stall, is moved to the trash; afterwards Brisbane becomes a shared ledger
- **THEN** in this phone's snapshot, Dinner's store is Night market stall, and the address, latitude and longitude are all null

### Requirement: SYNC-21.1 A change to a shared ledger is stored together with its events

WHEN the user makes a change in a shared ledger that is written as events (SYNC-22.3 to SYNC-25.1, SYNC-33.1, SYNC-34.1, SYNC-38.3, SYNC-472.3), the mobile app SHALL store, in the same SQLite transaction that stores the change, its events, the units these records changed and their stamps, and the latest stamp the phone has seen; if any one of them cannot be saved, none is kept, and the screen shows the alert this action already has for when it cannot be saved; each event's format version is 1, it is judged as one that can be applied (SYNC-3.1 to SYNC-10.2), it belongs to this shared ledger, it has a new event ID, which is a lowercase version 4 UUID, and its stamp is a new stamp taken with the corrected time and this phone's device ID (SYNC-2.1), one after another when one change writes several events; the events waiting to upload are in the order they were written, and are still there after the app is relaunched, with their event IDs and order unchanged.

#### Scenario: several changes in the same millisecond

- **WHEN** at T+60000, Dinner is added, moved to the trash, and Undo is tapped, and at T+120000 its title is changed to "Supper"
- **THEN** the four events' stamps are, in order, `T+60000/0/phone-a`, `T+60000/1/phone-a`, `T+60000/2/phone-a`, `T+120000/0/phone-a`

#### Scenario: after learning the clock offset

- **WHEN** the phone's clock offset is -3,600,000 milliseconds, and Dinner is added when the phone's clock is T+3,660,000
- **THEN** the event's stamp is `T+60000/0/phone-a`

#### Scenario: events and event IDs

- **WHEN** Dinner is added, its amount is changed, and it is moved to the trash and then Undo is tapped
- **THEN** there are four events waiting to upload, all belonging to Brisbane, all judged as ones that can be applied, and their event IDs are four different lowercase version 4 UUIDs

#### Scenario: relaunching

- **WHEN** the app is then relaunched
- **THEN** the events waiting to upload are the same as before the relaunch, with their event IDs and order unchanged

#### Scenario: saving an expense fails partway

- **WHEN** while Dinner is being added in Brisbane, writing any one record fails, whichever it is
- **THEN** the "Unable to Save Expense" alert shows (LEDGER-26.1), and the local data is the same as before Add was tapped, with no expense and no event; after recovery, tapping again stores Dinner and one event whose stamp is `T+60000/0/phone-a`

#### Scenario: moving to the trash fails partway

- **WHEN** while Dinner is moved to the trash, writing any one record fails, whichever it is
- **THEN** the "Unable to Update Trash" alert shows (LEDGER-82.2), and the local data is the same as before; after recovery it is done again, Dinner is moved to the trash, and one event is written

#### Scenario: adding a member fails partway

- **WHEN** while Dana is added in Brisbane, writing any one record fails, whichever it is
- **THEN** the "Unable to Add Member" alert shows (GROUPS-35.2), and the local data is the same as before Return was pressed; after recovery, pressing it again adds Dana and writes one event

#### Scenario: moving fails partway

- **WHEN** while the two expenses of Brisbane's Gym are moved to Shopping, writing any one record fails, whichever it is
- **THEN** the "Unable to Update Category" alert shows (CATEGORIES-41.1), "Move Gym Expenses" is still open, the local data is the same as before, and not one more event is there; after recovery, tapping again writes three events

### Requirement: SYNC-22.3 Adding an expense is written as an event carrying six units, and the store too when it has one

WHEN the user adds an expense in a shared ledger (LEDGER-54.3), or changes a personal expense to a shared ledger's expense (LEDGER-57.2), the mobile app SHALL write an event for this expense carrying the six units stored, none of them carrying the version it is based on: title, date, note (null when there is no note), the category's ID and its name and color at saving, the money unit (the amount, the currency, and the payments and the shares in order, the participant being a member ID; when the form's split is By percentage, By amount or By item, it also carries the split the form's split is written as, and when it is Equally, it carries no split, SYNC-435.1), and not in the trash; the record's ID is the expense's ID, and when a personal expense is changed to a shared ledger's expense, its ID does not change. When this expense as stored has a store (ledger's LEDGER-262.2), the event also carries the store unit, also without the version it is based on: the value is the stored store name, address and location, with the address null when there is no address, and the latitude and longitude null when there is no location; when there is no store, the event does not carry this unit, and has only six. When a personal expense is changed to a shared ledger's expense, the store it stored is carried in the same way, whether or not this save changed the store.

#### Scenario: adding Dinner

- **WHEN** Dinner is added in Brisbane
- **THEN** one event is written: the kind is expense, the ID is Dinner's ID, the stamp `T+60000/0/phone-a`; the title "Dinner", the date `2026-10-30`, the note null, the category Brisbane's Food & Dining's ID, "Food & Dining" and `#D81B60`, the money unit 10001 USD, Casey paying 10001, the shares, in order, Blake 3334, Taylor 3334, Casey 3333, carrying no split, not in the trash; none of the six units has a version it is based on

#### Scenario: note, date and category

- **WHEN** "Taxi" on `2026-10-29` is added in Brisbane, 25.00, Transportation, the note " Airport ", Taylor paying, with only Casey sharing
- **THEN** the event's date is `2026-10-29`, the note is "Airport", the category is Brisbane's Transportation, and the money unit is 2500 USD, Taylor paying 2500, the share Casey 2500

#### Scenario: a personal expense changed to a shared ledger's expense

- **WHEN** the personal expense "Coffee run" of 875 USD is changed to an expense of Brisbane, Taylor paying, Taylor and Casey selected, in that order, to share, and Save is tapped
- **THEN** there was no event when the personal expense was added; now one event is written, whose record ID is Coffee run's original ID, carrying six units, none with a version it is based on: the category is Brisbane's Food & Dining, and the money unit is 875 USD, Taylor paying 875, the shares, in order, Taylor 438, Casey 437

#### Scenario: adding Dinner with a store

- **WHEN** Dinner is added in Brisbane with the store Starbucks chosen; or with Night market stall chosen
- **THEN** one event is written, carrying seven units, none with a version it is based on: in the former, the store is the store name "Starbucks Taipei 101", the address "No. 7, Section 5, Xinyi Road, Xinyi District, Taipei City, Taiwan 110", latitude 25.033964, longitude 121.564468; in the latter, the store is the store name "Night market stall", with the address, latitude and longitude all null

#### Scenario: a personal expense with a store changed to a shared ledger's expense

- **WHEN** the personal expense "Coffee run" has the store Starbucks; on its Edit Expense, it is only changed to an expense of Brisbane, the Store row is left untouched, and Save is tapped
- **THEN** the event written carries seven units, and the store is Starbucks

#### Scenario: adding a By percentage Dinner

- **WHEN** Dinner of 10001 USD is added in Brisbane, Casey paying, the people sharing, in order, Taylor and Casey, the split By percentage, Taylor 70, Casey 30
- **THEN** the money unit of the event written is 10001 USD, Casey paying 10001, the shares, in order, Taylor 7001, Casey 3000, carrying the split: the way By percentage, the people sharing, in order, Taylor and Casey, no rows, the rest by percentage 70 and 30

#### Scenario: a personal expense changed to a By item shared ledger expense

- **WHEN** the personal expense "Coffee run" of 1000 USD is changed to an expense of Brisbane, Taylor paying, the people sharing, in order, Taylor and Casey, the split set to By item, an item added with the name "Latte", the amount "6", for Casey only, and Save is tapped
- **THEN** in the event written, the money unit's shares are, in order, Taylor 200, Casey 800, carrying the split: the way By item, the people sharing, in order, Taylor and Casey, one row, 600, for Casey, "Latte", and the rest split evenly, with no one listed

### Requirement: SYNC-23.5 Editing an expense writes only the units the user changed

WHEN the user saves changes to a shared ledger's expense (LEDGER-56.8, LEDGER-60.6), the mobile app SHALL write an event carrying only the units the user changed on the form, that is, the units whose value the form is to save differs from the value this expense stored when the form opened, each carrying the version it is based on, that is, that unit's stamp when the form opened: when the amount, currency, payments or shares differ in any way, a different order included, or the split the form's split is written as differs from the split this expense's split (ledger's LEDGER-287.4) when the form opened is written as (SYNC-435.1, compared as SYNC-388.1 says, one carrying a split and the other not counting as different too), it carries the whole money unit, together with the split the form's split is written as, the currency of this unit being the form's currency, that is, this expense's currency when the form opened (LEDGER-16.1), even when an event applied while the form is open changed its currency; the category is carried only when the category ID differs, carrying the new category's ID and its name and color at this save, so when a category's name or color changed and the expense did not change category, it is not carried, and the category name and color the expense stores do not change either (LEDGER-27.2), and an expense showing Uncategorized (SYNC-41.1) that did not change category does not carry it either. The units the user did not change are not written, and their stored values are not touched: when an event applied while the form is open changed them, they are still the values after applying once the save is done, and the save does not fail because of their current values either. The store is such a unit too: when the store on the form differs from the store this expense stored when the form opened, that is, one has a store and the other does not, or any of the store name, address and location differs (ledger's LEDGER-261.1), the event carries the store, the value being the store on the form, written the same way as in SYNC-22.3, and when the user removed the store, the value is "no store"; the version it is based on is the stamp of the store unit in this expense's record when the form opened, and when the record did not have this unit then, none is carried. The split is an item of the money unit, so a save in which only the split or the numbers stored with it changed, with every share unchanged, also writes an event, carrying the whole money unit. For an expense with no split and for an expense whose split is Equally, the money unit written carries no split, so when the user did not change the amount, payments, shares and split, the save does not add a split to it, does not recalculate its shares, and does not carry the money unit. The unit written carries only the split the form's split is written as: when the money unit in the record carries a split that this app did not write (SYNC-435.1), a save that does not change this unit leaves it alone, and the unit written by a save that changes this unit does not carry it. When there is no unit to carry, no event is written, and no stamp is taken. The same holds when the group was not yet a shared ledger when the form opened and becomes a shared ledger only while it is open (SYNC-20.1): what is compared is the values this expense stored when the form opened; these units had no stamps then, and since there were none before, none is carried, so none of the units written has a version it is based on.

#### Scenario: only the title changed

- **WHEN** after Dinner is added, its title is changed to "Supper"
- **THEN** the event `T+60000/1/phone-a` carries only the title "Supper", and the version it is based on is `T+60000/0/phone-a`

#### Scenario: changing the amount

- **WHEN** Dinner's amount is changed to "100.00"
- **THEN** the event carries only the money unit: 10000 USD, Casey paying 10000, the shares, in order, Blake 3334, Taylor 3333, Casey 3333, and the version it is based on is `T+60000/0/phone-a`

#### Scenario: only the payer changed

- **WHEN** only Dinner's payer is changed to Taylor
- **THEN** the event carries only the money unit: 10001 USD, Taylor paying 10001, with the shares the same as before

#### Scenario: the order of the people sharing

- **WHEN** in Dinner's Split Between, Blake is removed and then selected again, and the title is changed to "Supper"
- **THEN** the event carries the title and the money unit, with the shares, in order, Taylor 3334, Casey 3334, Blake 3333

#### Scenario: note, date and category

- **WHEN** Dinner's note is changed to "Window seat", the date to `2026-10-29` and the category to Travel, and it is saved; then the note is cleared and it is saved
- **THEN** the first event carries the three units note, date and category, the category being Brisbane's Travel's ID, "Travel" and `#3949AB`, each with `T+60000/0/phone-a` as the version it is based on; the second event `T+60000/2/phone-a` carries only the note, whose value is null, and the version it is based on is `T+60000/1/phone-a`

#### Scenario: the category's name and color changed

- **WHEN** after Dinner is added, Brisbane's Food & Dining is renamed "Meals" and changed to `#43A047`, and then Dinner's title is changed to "Supper"
- **THEN** the event changing Dinner carries only the title; the category Dinner stores is still the same ID, "Food & Dining" and `#D81B60`

#### Scenario: a save where nothing changed

- **WHEN** after Dinner is added, the amount "100.01" is rewritten as "100,01" on Edit Expense and Save is tapped, and then the title is changed to "Supper"
- **THEN** no event is written the first time; the stamp of the event changing the title is `T+60000/1/phone-a`

#### Scenario: a save that changed only the store

- **WHEN** after Dinner is added, only the store Night market stall is chosen on Edit Expense and Save is tapped, and then it is opened again, only "No Store" is chosen, and Save is tapped
- **THEN** the first event `T+60000/1/phone-a` carries only the store, whose value is Night market stall, with no version it is based on; the second event `T+60000/2/phone-a` carries only the store, whose value is no store, and the version it is based on is `T+60000/1/phone-a`

#### Scenario: the title and the store changed

- **WHEN** Dinner is added with the store Night market stall chosen, and then, on Edit Expense, the title is changed to "Supper" and the store to Starbucks, and Save is tapped
- **THEN** the event written carries the two units title and store, the store being Starbucks, together with its address and location, each with `T+60000/0/phone-a` as the version it is based on

#### Scenario: a save that did not change the store

- **WHEN** Dinner is added with the store Starbucks chosen, and then only its title is changed to "Supper"; or, on Edit Expense, "No Store" is chosen, then the same Starbucks is chosen again from the menu, and the title is changed to "Supper"
- **THEN** in each case the event written carries only the title; the store Dinner stores is still Starbucks, and the store unit's stamp is still `T+60000/0/phone-a`

#### Scenario: another phone changed the store while the form is open, and the user did not

- **WHEN** after Dinner is added, its Edit Expense is opened, and at that point the event `T+120000/0/phone-b` changing the store to Starbucks is applied; then the title on the form is changed to "Supper" and Save is tapped
- **THEN** the event written carries only the title; the stored Dinner's store is Starbucks

#### Scenario: another phone changed the store while the form is open, and the user changed it too

- **WHEN** Dinner is added with the store Night market stall chosen, then its Edit Expense is opened, and at that point the event `T+120000/0/phone-b` changing the store to Starbucks is applied, the version it is based on being `T+60000/0/phone-a`; then "No Store" is chosen on the form and Save is tapped
- **THEN** the event written, `T+120000/1/phone-a`, carries only the store, whose value is no store, and the version it is based on is `T+60000/0/phone-a`, from when the form opened; the stored Dinner has no store

#### Scenario: an expense showing Uncategorized

- **WHEN** Squat rack uses Brisbane's Gym, and another phone permanently deleted Gym, so it shows Uncategorized; its title is changed to "Bench", and then its category is changed to Shopping
- **THEN** the first event carries only the title; the second event carries only the category, which is Brisbane's Shopping, and the version it is based on is the stamp of the event adding Squat rack

#### Scenario: another phone changed other units while the form is open

- **WHEN** after Dinner is added, its Edit Expense is opened, and at that point the event `T+120000/0/phone-b` changing the note to "Window seat" and the money unit to another phone's 90.00 is applied; then the title on the form is changed to "Supper" and Save is tapped
- **THEN** the event written carries only the title "Supper", and the version it is based on is `T+60000/0/phone-a`; the stored expense's title is "Supper", its note is "Window seat", and its money unit is still the 9000 one

#### Scenario: another phone changed the same unit while the form is open

- **WHEN** after Dinner is added, its Edit Expense is opened, and at that point the event `T+120000/0/phone-b` changing the title to "Brunch" and the money unit to another phone's 90.00 is applied; then the amount on the form is changed to "120.00" and Save is tapped
- **THEN** the event written, `T+120000/1/phone-a`, carries only the money unit: 12000 USD, Casey paying 12000, the shares, in order, Blake 4000, Taylor 4000, Casey 4000, and the version it is based on is `T+60000/0/phone-a`, from when the form opened, not `T+120000/0/phone-b`; the stored expense's amount is 12000, and its title is "Brunch". When `phone-b` compares this event with its own money change (the 9000 of `T+120000/0/phone-b`), its own money change has been overwritten (SYNC-14.2)

#### Scenario: another phone changed the currency while the form is open

- **WHEN** after Dinner is added, its Edit Expense is opened, and at that point the event `T+120000/0/phone-b` changing the money unit to 9000 JPY, Casey paying 9000, the shares, in order, Blake 3000, Taylor 3000, Casey 3000 is applied; then the amount on the form is changed to "120.00" and Save is tapped
- **THEN** before Save is tapped, the form's currency is still USD; the event written, `T+120000/1/phone-a`, carries only the money unit: 12000 USD, Casey paying 12000, the shares, in order, Blake 4000, Taylor 4000, Casey 4000, and the version it is based on is `T+60000/0/phone-a`; the stored expense is 12000 USD, not 12000 JPY

#### Scenario: another phone changed the currency, and the form changes only the title

- **WHEN** after Dinner is added, its Edit Expense is opened, and at that point the same event changing the money unit to 9000 JPY is applied; then the title on the form is changed to "Supper" and Save is tapped
- **THEN** the event written carries only the title; the stored money unit is still the 9000 JPY one, with Casey paying 9000, not 9000 USD

#### Scenario: an expense with a former member, another phone changed the money unit while the form is open

- **WHEN** after Dinner is added, Blake is removed from Brisbane, and Dinner's Edit Expense is opened, with its amount and split disabled (LEDGER-60.6); at that point another phone's 90.00 is applied, and then the title on the form is changed to "Supper" and Save is tapped
- **THEN** the event written carries only the title "Supper", the version it is based on is `T+60000/0/phone-a`, and it does not carry the money unit; the stored money unit is still the 9000 one

#### Scenario: another phone deleted its category while the form is open

- **WHEN** Squat rack uses Brisbane's Gym, and after its Edit Expense is opened, the event permanently deleting Gym is applied; then the title on the form is changed to "Bench" and Save is tapped
- **THEN** the form closes, with no alert; the event written carries only the title; the category Squat rack stores is Brisbane's Uncategorized (SYNC-41.1)

#### Scenario: the group becomes a shared ledger only once the form is open

- **WHEN** Brisbane is not yet a shared ledger and has Dinner; Dinner's Edit Expense is opened, at that point Brisbane becomes a shared ledger, and after that the event `T+120000/0/phone-b` changing the note to "Window seat" and the money unit to another phone's 90.00 is applied; then the title on the form is changed to "Supper" and Save is tapped
- **THEN** the event written, `T+120000/1/phone-a`, carries only the title "Supper", with no version it is based on; the stored expense's title is "Supper", its note is "Window seat", and its money unit is still the 9000 one

#### Scenario: the group becomes a shared ledger only once the form is open, and another phone changed the same unit

- **WHEN** in the same way, Dinner's Edit Expense is opened before Brisbane becomes a shared ledger; after it becomes a shared ledger, the event `T+120000/0/phone-b` changing the title to "Brunch" and the money unit to another phone's 90.00 is applied; then the amount on the form is changed to "120.00" and Save is tapped
- **THEN** the event written carries only the money unit: 12000 USD, Casey paying 12000, the shares, in order, Blake 4000, Taylor 4000, Casey 4000, with no version it is based on; the stored expense's amount is 12000, and its title is "Brunch". When `phone-b` compares this event with its own money change, its own money change has been overwritten (SYNC-14.2)

#### Scenario: only the split changed, with every share unchanged

- **WHEN** Lunch of 10000 USD is added in Brisbane, Casey paying, the people sharing, in order, Taylor and Casey, the split Equally; then on Edit Expense only the split is set to By percentage, "50" and "50" are filled in, and Save is tapped; it is opened again, only Equally is selected again as the split, and Save is tapped
- **THEN** the first event `T+60000/1/phone-a` carries only the money unit: 10000 USD, Casey paying 10000, the shares, in order, Taylor 5000, Casey 5000, carrying the split with the way By percentage and the percentages 50 and 50, and the version it is based on is `T+60000/0/phone-a`; the second event `T+60000/2/phone-a` carries only the money unit, with the same amount, payments and shares, carrying no split, and the version it is based on is `T+60000/1/phone-a`

#### Scenario: only an item's name changed

- **WHEN** Dinner of 10001 USD is added in Brisbane as By item, "Wine" 70.01 for Taylor only, "Steak" 30 for Casey only, the people sharing, in order, Taylor and Casey; then on Edit Expense only "Wine" is changed to "Red wine", and Save is tapped
- **THEN** the event written carries only the money unit, the shares still, in order, Taylor 7001, Casey 3000, and the split's rows, in order, 7001, for Taylor, "Red wine", and 3000, for Casey, "Steak"

#### Scenario: an expense with no split, only the title changed

- **WHEN** Lunch's first event is applied, its money unit carrying no split, with the shares, in order, Taylor 1000, Casey 2000; or with the shares, in order, Taylor 1500, Casey 1500; on Lunch's Edit Expense only the title is changed to "Brunch", and Save is tapped
- **THEN** in each of the two cases, the event written carries only the title; in this phone's snapshot, Lunch's money unit is the same as before the save, carrying no split, and its stamp does not change either

#### Scenario: an expense with no split, only the payer changed

- **WHEN** for the same two kinds of Lunch, only the payer is changed to Taylor on Edit Expense, and Save is tapped
- **THEN** the money unit of the event written is Taylor paying 3000, with the shares the same as before the save, in the former, in order, Taylor 1000, Casey 2000, and in each of the two it carries no split

#### Scenario: another phone changed only the split while the form is open, and the user changes only the title

- **WHEN** after Dinner is added, its Edit Expense is opened, and at that point the event with items is applied; then the title on the form is changed to "Supper" and Save is tapped
- **THEN** the event written carries only the title; in this phone's snapshot, Dinner's money unit still carries Dinner's items; when Dinner's Edit Expense is opened again, it is "Split, By item" (SYNC-391.2)

#### Scenario: another phone changed only the split while the form is open, and the user changed the split too

- **WHEN** after Dinner is added, its Edit Expense is opened, and at that point the event with items is applied; then the split on the form is set to By percentage, "50", "25" and "25" are filled in, and Save is tapped
- **THEN** the event written, `T+120000/1/phone-a`, carries only the money unit: 10001 USD, Casey paying 10001, the shares, in order, Blake 5001, Taylor 2500, Casey 2500, carrying the split with the way By percentage and the percentages 50, 25 and 25, and the version it is based on is `T+60000/0/phone-a`, from when the form opened; when `phone-b` compares this event with its own money change (the unit with items), its own money change has been overwritten (SYNC-14.2)

#### Scenario: the record carries a split this app did not write

- **WHEN** Dinner is added, and the event in which `phone-b` changes Dinner's money unit to one whose amount, currency, payments and shares are all the same, and which carries Dinner's even split besides, is applied; afterwards only Dinner's title is changed to "Supper", and then only the payer is changed to Taylor
- **THEN** the first event carries only the title, and in this phone's snapshot Dinner's money unit still carries Dinner's even split; the second event's money unit is Taylor paying 10001, with the shares unchanged, carrying no split

### Requirement: SYNC-24.1 Moving to the trash and restoring are written as changes to "whether it is in the trash"

WHEN the user moves a shared ledger's expense to the trash (LEDGER-71.3), or restores it from the trash by tapping Undo or Restore on Deleted Expenses (LEDGER-75.5, LEDGER-243.1), the mobile app SHALL write an event that changes only "whether it is in the trash", carrying the version it is based on: "yes" for moving it to the trash, "no" for restoring it.

#### Scenario: deleting, then Undo

- **WHEN** after Dinner is added, "Delete expense" is used on its card, and then "Undo" is tapped
- **THEN** these are written in order: "yes" at `T+60000/1/phone-a`, with `T+60000/0/phone-a` as the version it is based on; and "no" at `T+60000/2/phone-a`, with `T+60000/1/phone-a` as the version it is based on

#### Scenario: deleted from the group's screen, restored from Deleted Expenses

- **WHEN** Dinner is deleted on Brisbane's screen, and then opened on Brisbane's Deleted Expenses, where "Restore" is tapped
- **THEN** the same two events are written

### Requirement: SYNC-25.1 When a category's expenses are moved away, an event is written for each expense

WHEN the user moves the expenses of a category of a shared ledger to another category (CATEGORIES-40.1), the mobile app SHALL write, for each expense moved, an event of its own that changes only the category, expenses in the trash too, carrying the new category's ID, name and color and the version it is based on.

#### Scenario: moving to Shopping

- **WHEN** Brisbane adds Gym and records Squat rack and Chalk with it, Chalk being in the trash, and then Gym's expenses are moved to Shopping
- **THEN** Squat rack and Chalk each have an event, carrying only the category: Brisbane's Shopping's ID, "Shopping" and `#FBC02D`, the version each is based on being the stamp from when it was added; together with the event archiving Gym (SYNC-38.3), there are three in all, their stamps one after another

### Requirement: SYNC-26.1 Data that is not a shared ledger's writes no events

WHILE an expense is a personal expense, a category is a personal category, or a group is not yet a shared ledger, the mobile app SHALL write no event when they are added, edited, deleted or restored; creating a group, permanently deleting a personal expense and emptying the trash (LEDGER-80.2, LEDGER-81.3) write no events either.

#### Scenario: a personal expense

- **WHEN** Brisbane is a shared ledger, the personal expense Coffee run is added, its title and amount are changed, it is moved to the trash, Undo is tapped, it is moved to the trash again, and then it is permanently deleted
- **THEN** there are no events waiting to upload

#### Scenario: an expense of a group that is not a shared ledger

- **WHEN** Sushi is added in Tokyo, its title and amount are changed, and it is moved to the trash, restored, and moved to the trash again
- **THEN** there are no events waiting to upload

#### Scenario: emptying the trash

- **WHEN** the trash has the personal expense Coffee run, Brisbane's Dinner and Tokyo's Sushi, and the trash is emptied
- **THEN** no event is written; Coffee run is permanently deleted, and Dinner and Sushi are still in the trash

#### Scenario: a group that is not a shared ledger, and its members

- **WHEN** Tokyo is renamed "Kyoto", Evan is added, Dana is renamed, Evan is removed, and then the group "Osaka" is created
- **THEN** there are no events waiting to upload

#### Scenario: personal categories and the categories of a group that is not a shared ledger

- **WHEN** Gym is added on Manage Categories and then renamed and recolored, Flights is added on Tokyo's Group Categories and renamed, and then it and Other are deleted
- **THEN** there are no events waiting to upload

### Requirement: SYNC-27.2 A change whose event would be too large is not saved

IF one of the events a change is to write is more than 65,536 bytes in size, THEN the mobile app SHALL not save this change, leave no event, and show an alert, the form or the name field staying open and keeping the input: for the expense form, the title is "Unable to Save Expense", and the message is "This expense is too large to sync. Shorten the item names, title or note, or remove some items, and try again." when the form's split is By item and there are items saving would store (ledger's LEDGER-287.4), and "This expense is too large to sync. Shorten the title or note and try again." otherwise; for Rename Group, Members' name field and Rename Member, the titles are, respectively, "Unable to Rename Group", "Unable to Add Member" and "Unable to Rename Member", and the message of each is "This name is too long to sync. Shorten it and try again.". A change that writes no event has no such limit. The split is in the money unit (SYNC-435.1), so an expense with many items, long names, or many people listed for each item has a larger event: the format does not limit the number of rows or how many people a row lists (ADR-0058), and this app sets no limit of its own besides 100 items (LEDGER-303.1); when an event is more than 65,536 bytes, it is not saved, as said here, and the user shortens names or removes items as the alert says. When a group becomes a shared ledger, no event is written (SYNC-20.1, SYNC-436.1), and the size is not checked then; it is checked only later, when an event to be written carries the money unit.

#### Scenario: a very long note

- **WHEN** Dinner is filled in on Brisbane's New Expense with a note of 70,000 "a", and Add is tapped
- **THEN** "Unable to Save Expense" shows with that sentence, the form is still open, and the note is still there; no expense is stored, and there is no event. When the note is changed to "Window seat" and Add is tapped again, the form closes, and one event is written

#### Scenario: exactly 65,536 bytes

- **WHEN** with Dinner's note long enough that the event's size is 65,537 bytes, Add is tapped; then one character is deleted and Add is tapped
- **THEN** the first time, that alert shows, and nothing is stored; the second time, it is stored, and the event's size is exactly 65,536 bytes

#### Scenario: bytes are counted, not characters

- **WHEN** with the note 22,000 "帳" (66,000 bytes), Add is tapped; then it is changed to 21,000 "帳" and Add is tapped
- **THEN** the first time, that alert shows; the second time, it is stored

#### Scenario: a personal expense changed to a shared ledger's expense

- **WHEN** the personal expense Coffee run, whose note is 70,000 "a", is changed to an expense of Brisbane on Edit Expense, and Save is tapped
- **THEN** that alert shows, and Edit Expense is still open; Coffee run is still the personal expense it was, and there is no event

#### Scenario: changing only the title of an expense with a long note

- **WHEN** before Brisbane becomes a shared ledger, Dinner's note is already 70,000 "a"; after it becomes a shared ledger, Dinner's title is changed to "Supper"
- **THEN** it is stored, the event carries only the title, and there is no alert

#### Scenario: group name

- **WHEN** 70,000 "a" are typed on Brisbane's Rename Group, and Save is tapped
- **THEN** "Unable to Rename Group" shows with "This name is too long to sync. Shorten it and try again.", Rename Group is still open, and the name field still has those 70,000 characters; the group is still called Brisbane, and there is no event

#### Scenario: member name

- **WHEN** 22,000 "帳" are typed in the name field of Brisbane's Members and Return is pressed; or 70,000 "a" are typed on Casey's Rename Member and Save is tapped
- **THEN** "Unable to Add Member" and "Unable to Rename Member" show, respectively, each with that sentence as the message; the name field keeps the input, Rename Member is still open, the members do not change, and there is no event

#### Scenario: changes that write no event

- **WHEN** a personal expense and an expense of Tokyo, each with a note of 70,000 "a", are added, Tokyo is renamed to 70,000 "a", and then a member whose name is 70,000 "a" is added
- **THEN** each is stored, and there is no alert

#### Scenario: a very long item name

- **WHEN** Dinner is filled in on Brisbane's New Expense, the split is set to By item, an item with the amount "30" and a name of 70,000 "a" is added, and Add is tapped
- **THEN** "Unable to Save Expense" shows with "This expense is too large to sync. Shorten the item names, title or note, or remove some items, and try again.", the form is still open, and the item is still there; no expense is stored, and there is no event. When the item's name is changed to "Wine" and Add is tapped again, the form closes, and one event is written

#### Scenario: saving again after it was not saved

- **WHEN** Brisbane's Dinner's split is By item, with the items "Pizza" 40.01 and "Drinks" 60.00, brought by another phone's event, or saved by this phone itself; on its Edit Expense, the amount is changed to "110.01", the first item's name to "Pasta" and the note to 70,000 "a", and Save is tapped; after the alert shows, the amount is changed back to "100.01", the note is cleared, and Save is tapped again
- **THEN** the first time, nothing is stored, there is no event, and Dinner's items in the record are still "Pizza" and "Drinks"; the second time, it is stored, and one event is written, whose money unit carries "Pasta" and "Drinks", and Dinner's Edit Expense and details screen each show "Pasta". This phone does not keep a split not yet sent for it (SYNC-437.1): later syncs write no event for it, and after another phone syncs, it is "Pasta" there too

#### Scenario: an expense with items, with a very long note

- **WHEN** for Dinner, whose split is By item with one item "Wine" 30, and whose note is 70,000 "a", Add is tapped
- **THEN** the sentence that shows is also the one that mentions items

#### Scenario: By item but with no item that can be stored

- **WHEN** for Dinner, whose split is By item with only one item added, with neither name nor amount filled in, and whose note is 70,000 "a", Add is tapped
- **THEN** the sentence that shows is "This expense is too large to sync. Shorten the title or note and try again."

#### Scenario: a very long item already there before it became a shared ledger

- **WHEN** before Brisbane becomes a shared ledger, Dinner's split is By item, with one item whose amount is 30 and whose name is 70,000 "a"; Brisbane becomes a shared ledger, and after that Dinner's title is changed to "Supper", and then only the payer is changed to Taylor
- **THEN** there is no alert when it becomes a shared ledger, and in this phone's snapshot Dinner's money unit carries that item; the save changing the title is stored, and the event carries only the title; when the payer is changed, the sentence that mentions items shows, nothing is stored, and there is no new event

### Requirement: SYNC-28.3 Applies received events

WHEN the mobile app applies the events a shared ledger has received, the mobile app SHALL, in the order they are given, judge each event with its envelope, that is, its received time and the uploader's device ID (SYNC-3.1 to SYNC-10.2, SYNC-65.1), merge those that can be applied into the record they refer to (SYNC-11.1 to SYNC-19.2), and store, in the same SQLite transaction, the units, stamps and tombstones after the events given this time are merged, the latest stamp the phone has seen (SYNC-15.1) and the merged result; if any one of them cannot be saved, none is kept. When the same event is received again, the local data does not change; when an event this phone wrote itself is received and can be applied, and the local data has already merged it, each record's units, stamps and tombstone, the merged result, the events waiting to upload and the latest stamp the phone has seen do not change, and only the received result counts it (SYNC-351.1), and in SYNC-96.1's case the stamp is changed as well; when the local data has not merged it (SYNC-92.2, sharing's SHARING-199.1 and SHARING-273.1), it is merged like another phone's event; whatever order the same set of events is received in, each record's merged result is the same (SYNC-17.1).

#### Scenario: an expense another phone added

- **WHEN** Lunch's first event is applied
- **THEN** the stored expenses have Lunch added: the ID is the record's ID, the space is Brisbane, 3000 USD, `2026-10-30`, Food & Dining, no note, Casey paying 3000, the shares, in order, Taylor 1500, Casey 1500, not in the trash

#### Scenario: received again

- **WHEN** after Lunch's first event, the event changing its title to "Brunch", the first event of another expense, Taxi, and the event permanently deleting Taxi are applied, these four events are applied again as they are, and then again in a different order
- **THEN** the local data is the same as after the first time they were applied, and the expense list has only Brunch

#### Scenario: a category's events received again

- **WHEN** after category Hotels' first event, the event renaming it "Stays" and the event archiving Other are applied, these three events are applied again as they are, and then again in the reverse order
- **THEN** the local data is the same as after the first time they were applied

#### Scenario: the later change arrives first

- **WHEN** after Lunch's first event is applied, the event `T+62000/0/phone-b` changing the title to "Late lunch" is applied first, and then the event `T+61000/0/phone-b` changing it to "Brunch"
- **THEN** the title is "Late lunch"

#### Scenario: events it wrote itself

- **WHEN** after Dinner is added and its title is changed to "Supper", these two events waiting to upload are applied as received events, and then the title is changed to "Late supper"
- **THEN** after applying, the stored expenses, the events waiting to upload and the expense list are all the same as before, and there are no records events not applied leave; the stamp of the event after that is `T+60000/2/phone-a`, and the version it is based on is `T+60000/1/phone-a`

#### Scenario: an event impersonating another device

- **WHEN** there is Dinner, and an event uploaded with the device ID `phone-b` but with the stamp `T+62000/0/phone-a` is applied, which changes Dinner's title to "Hacked"; then Taxi is added
- **THEN** Dinner's title is unchanged; the event leaves a record, and the reason is the device (SYNC-31.2); the stamp of Taxi's event is `T+60000/1/phone-a`

#### Scenario: an event later than the phone's time

- **WHEN** the corrected time is T+60000, Lunch's first event with the stamp `T+360000/0/phone-b` is applied, and then Dinner is added
- **THEN** the stamp of Dinner's event is `T+360000/1/phone-a`

#### Scenario: applying fails partway

- **WHEN** while the first events of Lunch and Taxi are applied together, writing any one record fails, whichever it is
- **THEN** the local data is the same as before, with neither of the two expenses; after recovery they are applied again, and the two expenses are both there

### Requirement: SYNC-29.3 Applied expenses show on every screen

WHEN, with an applied event, the six units of a shared ledger expense have all arrived, or an applied event changes an expense whose units have all arrived, the mobile app SHALL make this stored expense the merged result, and make the open screens show the new data without a relaunch: the expense list and the total above the list, the group's screen and the group's amounts, the details screen, its group's Deleted Expenses and the dot and the count of Group actions on the group's screen (groups' GROUPS-175.3), Balances and Insights; Trash lists only personal expenses (LEDGER-77.4), so it does not change because of applied events. An expense whose units have just all arrived counts as added at that moment (LEDGER-28.1), and later changes do not change when it was added; on every screen, its card is where it belongs in that screen's sort order (LEDGER-121.1): when the sort order is Newest First, a change does not change its place on the same day; when it is Recently Edited, it is ordered by the last modified time the applied event records (LEDGER-120.1). When "whether it is in the trash" goes from no to yes, this counts as being moved to the trash at that moment, and it goes to the top of its group's Deleted Expenses (LEDGER-241.2), with no Undo message; when it goes from yes to no, the expense leaves Deleted Expenses and goes back to where it belongs in each screen's sort order; an expense whose units have not all arrived yet appears on no screen.

#### Scenario: the expense list

- **WHEN** there is Dinner, and Lunch's first event is applied while the expense list is open
- **THEN** the cards, from top to bottom, are Lunch, Dinner; Lunch's card is "Lunch", "$15.00", "Food & Dining", "Brisbane", and the total above the list is "$48.34"

#### Scenario: the group's screen

- **WHEN** there is Dinner, and while Brisbane's screen is open, the first events of Lunch and Taxi (2500 USD, Casey paying, only Blake sharing) are applied in order
- **THEN** the cards, from top to bottom, are Taxi, Lunch, Dinner; Lunch's card is "Lunch", "$30.00", "Food & Dining", "Paid by Casey", the period row is "Group Total", and the total is "$155.01"

#### Scenario: an expense that does not involve you

- **WHEN** Taxi's first event is applied
- **THEN** Brisbane's screen has Taxi's card, and the expense list does not (LEDGER-64.5)

#### Scenario: Balances and Insights

- **WHEN** there is Dinner, and Lunch's first event is applied
- **THEN** the total on personal Insights is "$48.34"; Brisbane's Balances is "Taylor (You)" "Owes $48.34" "Paid $0.00 · Share $48.34", "Casey" "Is Owed $81.68" "Paid $130.01 · Share $48.33", "Blake" "Owes $33.34" "Paid $0.00 · Share $33.34"

#### Scenario: an open details screen

- **WHEN** while Lunch's details screen is open, an event is applied that changes its title to "Late lunch", its note to "Window seat", and its money unit to 4000 USD (Taylor paying 4000, the shares, in order, Taylor 2000, Blake 2000)
- **THEN** the details screen shows "Late lunch", "$40.00", "You paid" "$40.00", "Your share" "$20.00", "You are owed" "$20.00"; the payer is "Taylor (You)", the people sharing are "Taylor (You)" and "Blake", the note is "Window seat", and there is no Casey

#### Scenario: a change does not change the place

- **WHEN** after Lunch's first event is applied, Dinner is added, and then the event changing Lunch's title to "Late lunch" is applied
- **THEN** the cards, from top to bottom, are still Dinner, Late lunch

#### Scenario: another sort order

- **WHEN** there are Dinner and Taxi, added in that order, Brisbane's screen's sort order is Recently Edited, and an event is applied whose stamp is later than the adding of each of the two, which changes Dinner's title to "Supper"
- **THEN** the cards, from top to bottom, are Supper, Taxi

#### Scenario: not every unit has arrived yet

- **WHEN** the phone does not have Lunch yet, and an event changing only its title to "Brunch" is applied
- **THEN** the stored expenses do not have it, and Brisbane's screen has no cards; when Lunch's first event is then applied, there is a card with the title "Brunch"

#### Scenario: another phone moves an expense to the trash

- **WHEN** the personal expense Coffee run is already in the trash, and Brisbane's Lunch is in the trash too; there are Dinner and Taxi, 2500 USD, paid by you and shared by you alone, and the event moving Dinner to the trash is applied
- **THEN** only Taxi is left on the expense list, the total above the list is "$25.00", and there is no Undo message; Brisbane's Deleted Expenses is, from top to bottom, Dinner, Lunch; Trash has only Coffee run

#### Scenario: another phone restores it

- **WHEN** the event restoring Dinner is then applied
- **THEN** only Lunch is left on Brisbane's Deleted Expenses; Trash has only Coffee run; the expense list is, from top to bottom, Taxi, Dinner

#### Scenario: already in the trash

- **WHEN** after Brisbane's Dinner and Lunch are moved to the trash in order, an event in which another phone also moves Dinner to the trash is applied
- **THEN** Brisbane's Deleted Expenses is still, from top to bottom, Lunch, Dinner

#### Scenario: an expense in the trash has its title changed

- **WHEN** after Brisbane's Dinner and Lunch are moved to the trash in order, an event in which another phone changes Dinner's title to "Supper" is applied
- **THEN** Brisbane's Deleted Expenses is, from top to bottom, Lunch, Supper

#### Scenario: relaunching

- **WHEN** after Lunch's first event and the event changing the title to "Late lunch" are applied, the app is relaunched
- **THEN** the expense list has Late lunch's card

### Requirement: SYNC-30.1 Applies an event that permanently deletes an expense

WHEN an event that permanently deletes a shared ledger expense is applied, the mobile app SHALL delete this expense and its payments and shares from the local data, leaving only the tombstone: it no longer appears on any screen, the same for one in the trash, an open details screen shows only "Expense not found." (LEDGER-39.1), and it no longer counts as using its category (CATEGORIES-34.1); whatever event of this expense is applied afterwards, and even when its first event arrives later than the deletion, it does not appear.

#### Scenario: an expense on the expense list

- **WHEN** there is Dinner, and the event permanently deleting it is applied
- **THEN** the expense list has no cards, and the total above the list is "—"; Brisbane's screen has no cards; Brisbane's Deleted Expenses shows only "No deleted expenses."; the stored expenses do not have Dinner

#### Scenario: an expense in the trash

- **WHEN** while Dinner is in the trash and Brisbane's Deleted Expenses is open, the event permanently deleting it is applied
- **THEN** Deleted Expenses shows only "No deleted expenses."

#### Scenario: an open details screen

- **WHEN** while Dinner's details screen is open, the event permanently deleting it is applied
- **THEN** the details screen shows only "Expense not found."

#### Scenario: later events

- **WHEN** after Dinner is permanently deleted, an event with a later stamp that changes its title and restores it, and an event carrying its six units, are applied; separately, the event permanently deleting Lunch is applied first, and then Lunch's first event
- **THEN** the stored expenses have neither Dinner nor Lunch

#### Scenario: the category is no longer in use

- **WHEN** Brisbane's Gym has only one expense, Squat rack, and after the event permanently deleting Squat rack is applied, Gym is removed on Brisbane's Group Categories
- **THEN** "Delete Category?" shows

### Requirement: SYNC-31.2 An event not applied is not merged, and leaves a record

IF a received event is judged not applied (SYNC-10.2), THEN the mobile app SHALL not merge it, not raise the latest stamp the phone has seen, and leave a record: this event's ID, the device ID that uploaded it, its received time and content, the shared ledger it belongs to, and the reason it is not applied; when the same event ID is received again, no further record is left, the events after it are applied as usual, and the record is still there after the app is relaunched. When an event another device uploaded is not applied, no record is changed, and the events waiting to upload are not changed either; when an event this phone uploaded is not applied, it is also recorded as SYNC-350.1 says, and what it changed is rolled back as SYNC-351.1 says.

#### Scenario: four reasons

- **WHEN** there is Dinner, and five events are applied together: Lunch with the amount 3100 and the shares still adding up to 3000; Lunch with the empty string as its title; Lunch with the currency `XYZ`; Lunch with a stamp one hour later than the received time; and an event whose content is null
- **THEN** the stored expenses and the events waiting to upload are the same as before, and the expense list has only Dinner; five records are left, in order, whose reasons are the sum, the structure, the currency, the clock and the structure, each carrying the event's ID, the uploader's device ID `phone-b`, the received time, the content received and Brisbane's group ID

#### Scenario: a fast clock cannot drag this phone along

- **WHEN** after Lunch with a stamp one hour later than the received time is applied, Dinner is added
- **THEN** the stamp of Dinner's event is `T+60000/0/phone-a`

#### Scenario: the events after it are applied as usual

- **WHEN** Taxi's first event with the empty string as its title and Lunch's first event are applied together
- **THEN** the expense list has Lunch; one record is left

#### Scenario: received again

- **WHEN** the same event not applied is applied two times, and then the app is relaunched
- **THEN** there is only one record

### Requirement: SYNC-32.1 An event changes only the shared ledger it belongs to

IF the ID of the expense, category or member a received event refers to is, in the local data, an expense, category or member of another space, or a group event refers to a group ID that is not this shared ledger's, THEN the mobile app SHALL not change that data, nor add or change anything in this shared ledger; the events after it are applied as usual.

#### Scenario: a personal expense and another group's expense

- **WHEN** there are the personal expense Coffee run and Tokyo's Sushi, and these are applied in Brisbane: an event carrying six units whose ID is Coffee run's ID; an event changing Sushi's title, an event permanently deleting Sushi, and an event carrying six units whose ID is Sushi's ID; and last, Taxi's first event
- **THEN** Coffee run and Sushi are each the same as before, and the expense list is, from top to bottom, Sushi, Coffee run; Brisbane's screen has only Taxi's card

#### Scenario: another group

- **WHEN** a group event renaming Tokyo's group ID "Hacked" is applied in Brisbane
- **THEN** the names and members of Brisbane and Tokyo are the same as before

#### Scenario: another group's member

- **WHEN** the events changing the name of Tokyo's member Dana, removing Dana from the group, and carrying Dana's ID and two units are applied in Brisbane
- **THEN** the members of Brisbane and Tokyo are the same as before

#### Scenario: a personal category and another group's category

- **WHEN** an event changing the name of a personal category, an event permanently deleting one of Tokyo's categories, and an event carrying that category's ID and three units are applied in Brisbane
- **THEN** each scope's categories are the same as before

### Requirement: SYNC-33.1 Renaming a group is written as a group event

WHEN the user saves a shared ledger's new name (GROUPS-41.1), the mobile app SHALL write an event that changes the group's name: the record's kind is group, the ID is the group ID, the name is the saved name, and it carries the version it is based on.

#### Scenario: renamed two times

- **WHEN** Brisbane is renamed " Brissie ", and then renamed "Brisbane 2026"
- **THEN** the first event, `T+60000/0/phone-a`, has the name "Brissie", and the milliseconds of the version it is based on are T; the second event, `T+60000/1/phone-a`, has the name "Brisbane 2026", and the version it is based on is `T+60000/0/phone-a`

### Requirement: SYNC-34.1 Member changes are written as member events

WHEN the user adds a new member to a shared ledger (GROUPS-31.3), adds a former member back (GROUPS-34.4), changes a member's name (GROUPS-38.1) or removes a member from the group (GROUPS-26.2), the mobile app SHALL write an event for this member, with the record's kind member and the ID the member ID: adding a new member is an event carrying two units, the name and "not removed from the group", and not carrying the version it is based on; adding back changes only "whether it is removed from the group" to no; renaming changes only the name; removing changes only "whether it is removed from the group" to yes; the last three each carry the version they are based on.

#### Scenario: adding Dana

- **WHEN** "Dana" is added in Brisbane
- **THEN** one event is written: the ID is Dana's member ID, the name "Dana", not removed from the group, and neither of the two units has a version it is based on

#### Scenario: renaming

- **WHEN** Casey is renamed " Casey Lee ", and then your name in Brisbane is changed to "Sam"
- **THEN** events carrying only the name "Casey Lee" and only the name "Sam" are written in order, with the IDs Casey's and your member IDs respectively, and the milliseconds of the version each is based on are T

#### Scenario: removed and added back

- **WHEN** Blake is removed from Brisbane, and then "blake" is typed to add Blake back
- **THEN** these are written in order: the event `T+60000/0/phone-a` changing only "whether it is removed from the group" to yes, the milliseconds of the version it is based on being T; and the event `T+60000/1/phone-a` changing only that to no, the version it is based on being `T+60000/0/phone-a`

### Requirement: SYNC-35.1 Archiving stays on this phone

The mobile app SHALL keep a shared ledger's archiving on this phone: archiving or restoring a shared ledger (GROUPS-48.1, GROUPS-57.1) writes no event; while a shared ledger is archived, received events are applied as usual, it is still archived, and the merged result is shown the way an archived group is shown (GROUPS-55.3, LEDGER-67.2), and restoring its expenses from the trash (LEDGER-243.1) also writes events as usual.

#### Scenario: archiving and restoring

- **WHEN** Brisbane is archived and then restored
- **THEN** there are no events waiting to upload

#### Scenario: events received while archived

- **WHEN** after Brisbane is archived, the event renaming it "Brissie" and the first event of Lunch (Casey paying, only Taylor sharing) are applied
- **THEN** it is still archived, and the Groups root screen has no card for it; Archived Groups has "Open Brissie", and its screen has Lunch's card; the expense list has Lunch's card

#### Scenario: restoring an archived group's expense

- **WHEN** after Dinner is added, Dinner is moved to the trash and Brisbane is archived, Dinner is restored on Brisbane's Deleted Expenses
- **THEN** the event `T+60000/2/phone-a` is written, changing Dinner's "whether it is in the trash" to no

### Requirement: SYNC-36.4 Applies events of groups and members

WHEN an event of a shared ledger's group or member is applied, the mobile app SHALL make the stored group name and members the merged result, and make the open screens show the new data without relaunching: members whose two units have all arrived and who are not removed from the group are members of the group, and a member's events carry no user ID: a member this phone sees for the first time has no user ID when no entry in the roster represents them (SYNC-251.2); members removed from the group are former members, and their payments and shares do not change (GROUPS-66.1), with only your own member and the members another phone represents (SYNC-251.2) as exceptions: whatever "whether it is removed from the group" is, they are still members of the group on this phone, this unit's value and stamp are stored as usual, and they are ordered by this stamp (SYNC-37.1); the members another phone represents are worked out from the roster, whatever that entry's user ID, so every phone works out the same; once every roster record representing them has been changed to represent no one (SYNC-250.2), they are no longer an exception, and those whose "whether it is removed from the group" is "yes" become former members; a member whose name is changed keeps their member ID and user ID, so your member is still you; members whose units have not all arrived appear on no screen.

#### Scenario: the group is renamed

- **WHEN** there is Dinner, and while Brisbane's screen is open, an event renaming Brisbane "Brissie" is applied
- **THEN** the screen's title is "Brissie", the Groups root screen has "Open Brissie", and Dinner's card on the expense list shows "Brissie"; the group ID has not changed

#### Scenario: another phone adds a member

- **WHEN** while Brisbane's Members is open, member Dana's first event is applied
- **THEN** Members, from top to bottom, is "Taylor (You)", "Casey", "Blake", "Dana" and "Add Member"; Dana has no user ID; after Brisbane is selected on New Expense, Who Paid? is, in order, Taylor (You), Casey, Blake, Dana

#### Scenario: renaming

- **WHEN** events renaming Casey "Casey Lee" and renaming your member "Sam" are applied
- **THEN** Members, from top to bottom, is "Sam (You)", "Casey Lee", "Blake" and "Add Member"; your member ID and user ID have not changed

#### Scenario: removing and adding back

- **WHEN** there is Dinner, and while Members is open, an event removing Blake from the group is applied, and afterwards an event adding Blake back is applied
- **THEN** first Members has only "Taylor (You)", "Casey" and "Add Member", Blake is a former member, and Dinner's payments and shares have not changed; afterwards Members is "Taylor (You)", "Casey", "Blake" and "Add Member"

#### Scenario: another phone removes you from the group

- **WHEN** while Members is open, an event removing your member from the group is applied
- **THEN** Members, from top to bottom, is "Casey", "Blake", "Taylor (You)" and "Add Member"; your member ID and user ID have not changed

#### Scenario: another phone removes a member with a phone from the group

- **WHEN** an entry in the roster represents Casey (SYNC-251.2), and while Members is open, an event removing Casey from the group is applied
- **THEN** the members on Members, from top to bottom, are you, Blake and Casey, and last comes "Add Member": Casey is still a member of the group, not a former member; conversely, applying first the event removing Casey from the group and then the roster record representing Casey gives the same result

#### Scenario: not every unit has arrived yet

- **WHEN** the phone does not have Dana yet, and an event changing only Dana's name to "Dana D." is applied
- **THEN** Members does not have Dana; when Dana's first event is applied next, Members gains "Dana D."

#### Scenario: relaunching

- **WHEN** after Dana's first event and the event removing Casey from the group are applied, the app is relaunched
- **THEN** Members, from top to bottom, is "Taylor (You)", "Blake", "Dana" and "Add Member"

#### Scenario: a member another phone represents with your user ID

- **WHEN** the roster record `phone-b` represents Casey, and its user ID is your user ID, so Casey has no user ID (SYNC-251.2); an event removing Casey from the group is applied
- **THEN** Casey is still a member of the group, and the members on Members, from top to bottom, are you, Blake and Casey

#### Scenario: becoming a former member after the phone leaves

- **WHEN** the roster record `phone-b` represents Casey; an event removing Casey from the group, and an event with a later stamp changing `phone-b` to represent no one, are applied in each of the two orders
- **THEN** the two orders give the same result: Casey is a former member, and Members, from top to bottom, is "Taylor (You)", "Blake" and "Add Member"; Dinner's payments and shares have not changed

#### Scenario: another phone still represents the member

- **WHEN** the roster records `phone-b` and `phone-c` each represent Casey; an event removing Casey from the group, and an event changing `phone-b` to represent no one, are applied
- **THEN** Casey is still a member of the group

#### Scenario: the phone has left, and the member is not removed

- **WHEN** the roster record `phone-b` represents Casey; only the event changing `phone-b` to represent no one is applied
- **THEN** Casey is still a member of the group, has no user ID, and Casey's row has no "Joined"

### Requirement: SYNC-37.1 Members are ordered by the stamp of "whether it is removed from the group"

The mobile app SHALL order a shared ledger's members from earliest to latest by the stamp of the unit "whether it is removed from the group" (SYNC-1.1), not by the order in which events arrive, so the order is the same on every phone, and the members two phones add at the same time all stay, even with the same name; renaming does not change the position, and those removed and then added back come last (GROUPS-24.5); among former members, the one removed most recently is the one whose stamp of this unit is the latest (GROUPS-34.4).

#### Scenario: the one added earlier arrives later

- **WHEN** this phone adds Evan at T+180000, and only after that is the event `T+120000/0/phone-b` adding Dana applied
- **THEN** Members, from top to bottom, is "Taylor (You)", "Casey", "Blake", "Dana", "Evan" and "Add Member"

#### Scenario: added in the same millisecond

- **WHEN** this phone adds Bob at T+60000 (`T+60000/0/phone-a`), and then the events `T+60000/0/phone-b` adding another Bob and `T+60000/0/phone-0` adding Zed are applied
- **THEN** Members, from top to bottom, is "Taylor (You)", "Casey", "Blake", "Zed", "Bob", "Bob" and "Add Member": the two Bobs are both there, and the one this phone added is placed ahead

#### Scenario: removing and adding back, and renaming

- **WHEN** events removing Casey from the group, adding Casey back, and renaming your member "Sam" are applied in that order, each with a later stamp than the one before
- **THEN** Members, from top to bottom, is "Sam (You)", "Blake", "Casey" and "Add Member"

#### Scenario: the most recently removed former member

- **WHEN** the events `T+62000/0/phone-b` removing Blake from the group, `T+60500/0/phone-b` renaming Casey "BLAKE", and `T+61000/0/phone-b` removing Casey from the group are applied in that order, and then "blake" is typed in Members' name field and Return is pressed
- **THEN** "Add Blake Back?" shows, and it asks about Blake, whose removal has the later stamp, not BLAKE, whose removal was received later

### Requirement: SYNC-38.3 Category changes are written as category events

WHEN the user adds a category in a shared ledger (CATEGORIES-11.3, LEDGER-62.2), changes its name or color, archives it (CATEGORIES-36.1, CATEGORIES-40.1), restores it (CATEGORIES-38.2) or deletes it (CATEGORIES-34.1), the mobile app SHALL write one event for this change of this category, whose record's kind is category and whose ID is the category ID, and the only units it carries are name, color and whether it is archived: adding is an event carrying the three units name, color and "not archived", without the version they are based on; renaming or recoloring carries only the name and color the user changed on Edit Category (SYNC-476.1), and when neither of the two has been changed, this event is not written, and no stamp is taken for it; archiving and restoring change only "whether it is archived"; each of these three carries the version it is based on, and only a renaming or recoloring for which the group was not yet a shared ledger when the form opened does not (SYNC-476.1); deleting is an event that permanently deletes this category, and leaves its tombstone, after which, whatever event of this category is received, the category no longer appears (SYNC-13.1). The icon chosen on the category form is not in this event, when adding either: when an icon is to be written, the same save writes another event carrying only the icon, placed after this event (SYNC-472.3).

#### Scenario: adding

- **WHEN** " Flights " is added on Brisbane's Group Categories
- **THEN** one event is written: the ID is Flights' category ID, the name "Flights", the color `#43A047`, not archived, and none of the three units has a version it is based on

#### Scenario: adding from the expense form

- **WHEN** on New Expense with Brisbane selected, Flights is added from "+ Add New Category", and then Add is tapped to save Dinner
- **THEN** Flights' event `T+60000/0/phone-a` and Dinner's event `T+60000/1/phone-a` are written, in that order, and Dinner's category is Flights

#### Scenario: renaming and recoloring

- **WHEN** in order, Shopping is renamed " Groceries ", only its color is changed to `#00ACC1`, and then it is renamed "Food shop" and changed to `#C62828`
- **THEN** the three events carry, in order, only the name "Groceries", only the color `#00ACC1`, and the name "Food shop" with the color `#C62828`; in the third event, the version the name is based on is the first event's stamp, and the version the color is based on is the second event's

#### Scenario: saving with nothing changed

- **WHEN** Shopping's Edit Category is opened, Save is tapped with nothing changed, and afterwards Shopping is renamed "Groceries"
- **THEN** the first time, no event is written; the renaming event's stamp is `T+60000/0/phone-a`

#### Scenario: archiving and restoring

- **WHEN** Health is archived while an expense uses it, and then restored
- **THEN** an event changing only "whether it is archived" to yes and an event changing it only to no are written, in that order, and the version the latter is based on is the former's stamp

#### Scenario: deleting

- **WHEN** while no expense uses Other, Other is removed on Brisbane's Group Categories, and Delete is tapped
- **THEN** an event `T+60000/0/phone-a` that permanently deletes Other is written

#### Scenario: receiving its events after deleting it

- **WHEN** after another phone's event adding Hotels is applied, this phone deletes Hotels, and then an event carrying Hotels' three units and an event changing its name are applied
- **THEN** Brisbane's Group Categories has no Hotels, and the local data has no such category either

#### Scenario: moving the expenses

- **WHEN** Brisbane adds Gym, Squat rack is recorded with it, and then Gym's expenses are moved to Shopping
- **THEN** two events are written: one changes only Gym's "whether it is archived" to yes, and the version it is based on is the stamp of the event adding Gym; for the other, see SYNC-25.1

#### Scenario: an icon chosen when adding

- **WHEN** "Gym" is added on Brisbane's Group Categories, with 🎮 chosen
- **THEN** this requirement's event still carries only the three units name, color and not archived; the icon is in another event after it (SYNC-472.3)

#### Scenario: only an icon chosen

- **WHEN** on Shopping's Edit Category, the name and color are not changed, only 🎁 is chosen, and Save is tapped
- **THEN** this requirement writes no event; the only event written is the one carrying only the icon (SYNC-472.3)

### Requirement: SYNC-476.1 Edit Category writes only the name and color the user changed

WHEN the user taps Save on a shared ledger's Edit Category to save a category (CATEGORIES-11.3), the mobile app SHALL make the event SYNC-38.3 writes for this save carry only the name and color the user changed on the form, that is, the units whose value the form is to save differs from the value this category stored when the form opened: the name is compared with the two sides both trimmed, and a difference in case only is also a difference (CATEGORIES-11.3); the color code is compared ignoring case (CATEGORIES-5.2). Each carries the version it is based on, that is, this unit's stamp in the record when the form opened, as for editing an expense (SYNC-23.5) and choosing an icon (SYNC-472.3); when the record did not have this unit then, none is carried. The same holds when the group was not yet a shared ledger when the form opened and becomes a shared ledger only while it is open (SYNC-20.1): what is compared is the value this category stored when the form opened; those units had no stamps then, so none of the units written has a version it is based on. What is compared is the value when the form opened, not at the save, and the form does not follow the events applied while it is open either (SYNC-39.2). The events applied before the form opens all count in the record when the form opened: when an event applied while the category list is open replaced only the stamp of the name or color in the record, changing neither the value nor what the list shows, and the form is opened afterwards, the version it is based on is also the stamp after the applying. A name or color the user did not change is not written, and the stored value is not touched either: when an event applied while the form is open changed it, after the save this category still stores the value after the applying, and this unit's stamp in the record is still that event's; when an event applied while the form is open archived or restored this category, it is still so after the save. For a unit the user changed, the version it is based on is still the stamp when the form opened, even when an event applied while the form is open changed it; it is written all the same when the value to save is the same as the one that event gave. Changing a value and changing it back to the value at opening is also not changing it; when neither of the two has been changed, this event is not written, as SYNC-38.3 says. The icon the same save is to write follows SYNC-472.3, placed after this event.

#### Scenario: another phone changed the name while the form is open, and the user changes only the color

- **WHEN** Shopping's Edit Category is opened on Brisbane's Group Categories, and at that moment the event `T+30000/0/phone-b` renaming Shopping "Groceries" is applied; then `#43A047` is selected, and Save is tapped
- **THEN** the event written, `T+60000/0/phone-a`, carries only the color `#43A047`, and the version it is based on is the stamp Shopping got when Brisbane became a shared ledger; Shopping's stored name is "Groceries", and the name's stamp in the record is still `T+30000/0/phone-b`; the third row of Group Categories is "Groceries", with a `#43A047` dot, and when its Edit Category is opened again, the name is "Groceries", and `#43A047` is selected

#### Scenario: another phone changed the color while the form is open, and the user changes only the name

- **WHEN** Health's Edit Category is opened, and at that moment the event `T+30000/0/phone-b` changing Health to `#00ACC1` is applied; then the name is changed to "Medical", and Save is tapped
- **THEN** the event written carries only the name "Medical", and the version it is based on is the stamp Health got when Brisbane became a shared ledger; the stored color is `#00ACC1`, and the color's stamp in the record is still `T+30000/0/phone-b`; the sixth row is "Medical", with a `#00ACC1` dot

#### Scenario: another phone changed the same unit while the form is open

- **WHEN** Shopping's Edit Category is opened, and at that moment the event `T+30000/0/phone-b` renaming Shopping "Groceries" and changing it to `#00ACC1` is applied; then the name is changed to "Food shop", `#C62828` is selected, and Save is tapped
- **THEN** the event written carries the name "Food shop" and the color `#C62828`, and the two versions they are based on are both the ones when the form opened, that is, the stamp Shopping got when Brisbane became a shared ledger, not `T+30000/0/phone-b`; what is stored is "Food shop" and `#C62828`

#### Scenario: changing to the values another phone just gave

- **WHEN** Shopping's Edit Category is opened, and at that moment the event `T+30000/0/phone-b` renaming Shopping "Groceries" and changing it to `#00ACC1` is applied; then the name is also changed to "Groceries", `#00ACC1` is also selected, and Save is tapped
- **THEN** the event written, `T+60000/0/phone-a`, carries the name "Groceries" and the color `#00ACC1`, and the two versions they are based on are both the stamp Shopping got when Brisbane became a shared ledger; in the record, the name and the color each have the stamp `T+60000/0/phone-a`

#### Scenario: changed and changed back

- **WHEN** Shopping's Edit Category is opened, and at that moment the event `T+30000/0/phone-b` renaming Shopping "Groceries" is applied; then the name is changed to "Food" and back to "Shopping ", `#43A047` is selected and then `#FBC02D` again, and Save is tapped; afterwards Other is renamed "Misc"
- **THEN** tapping Save writes no event, and the third row is "Groceries", with a `#FBC02D` dot; the renaming event's stamp is `T+60000/0/phone-a`

#### Scenario: only the name's case is changed

- **WHEN** Shopping's Edit Category is opened, the name is changed to "SHOPPING", and Save is tapped
- **THEN** the event written carries only the name "SHOPPING", and the version it is based on is the stamp Shopping got when Brisbane became a shared ledger; the third row is "SHOPPING", with a `#FBC02D` dot

#### Scenario: the stored color code is lowercase

- **WHEN** after the event `T+15000/0/phone-b` changing Shopping to `#fbc02d` is applied, Shopping's Edit Category is opened, and at that moment the event `T+30000/0/phone-b` changing it to `#00ACC1` is applied; then the name is changed to "Groceries", and Save is tapped
- **THEN** the event written carries only the name "Groceries"; the stored color is `#00ACC1`, and the color's stamp in the record is still `T+30000/0/phone-b`

#### Scenario: the stored name has leading and trailing spaces

- **WHEN** after the event `T+15000/0/phone-b` renaming Shopping " Shopping " is applied, Shopping's Edit Category is opened, and at that moment the event `T+30000/0/phone-b` renaming it "Groceries" is applied; then `#43A047` is selected, and Save is tapped
- **THEN** the event written carries only the color `#43A047`; the stored name is "Groceries", and the name's stamp in the record is still `T+30000/0/phone-b`

#### Scenario: the group becomes a shared ledger only once the form is open, and the user changes only the color

- **WHEN** Shopping's Edit Category is opened while Brisbane is not yet a shared ledger, Brisbane becomes a shared ledger at T while the form is open, and then the event `T+30000/0/phone-b` renaming Shopping "Groceries" is applied; after that, `#43A047` is selected, and Save is tapped
- **THEN** the event written, `T+60000/0/phone-a`, carries only the color `#43A047`, with no version it is based on; the stored name is "Groceries", and the name's stamp in the record is still `T+30000/0/phone-b`

#### Scenario: the group becomes a shared ledger only once the form is open, and the user changes only the name

- **WHEN** Shopping's Edit Category is opened while Brisbane is not yet a shared ledger, Brisbane becomes a shared ledger at T while the form is open, and then the event `T+30000/0/phone-b` changing Shopping to `#00ACC1` is applied; after that, the name is changed to "Groceries", and Save is tapped
- **THEN** the event written, `T+60000/0/phone-a`, carries only the name "Groceries", with no version it is based on; the stored color is `#00ACC1`, and the color's stamp in the record is still `T+30000/0/phone-b`

#### Scenario: another phone gave the same name while the category list is open

- **WHEN** Brisbane's Group Categories is opened, and at that moment the event `T+30000/0/phone-b` changing Shopping's name to "Shopping" is applied, so the name's stamp in the record becomes `T+30000/0/phone-b`; then Shopping's Edit Category is opened, and while the form is open, the event `T+30000/1/phone-b` changing the name to "Shopping" is applied as well; after that, the name is changed to "Groceries", and Save is tapped
- **THEN** the event written carries only the name "Groceries", and the version it is based on is `T+30000/0/phone-b`, the one when the form opened

#### Scenario: another phone gave the same color while the category list is open

- **WHEN** Brisbane's Group Categories is opened, and at that moment the event `T+30000/0/phone-b` changing Shopping's color to `#FBC02D` is applied, so the color's stamp in the record becomes `T+30000/0/phone-b`; then Shopping's Edit Category is opened, and while the form is open, the event `T+30000/1/phone-b` changing the color to `#FBC02D` is applied as well; after that, `#43A047` is selected, and Save is tapped
- **THEN** the event written carries only the color `#43A047`, and the version it is based on is `T+30000/0/phone-b`, the one when the form opened

#### Scenario: another phone renames and archives while the form is open

- **WHEN** Shopping's Edit Category is opened, and at that moment the event `T+30000/0/phone-b` renaming Shopping "Groceries" and archiving it is applied; then `#43A047` is selected, and Save is tapped
- **THEN** the event written carries only the color `#43A047`; the category is not under "CATEGORIES", and under "ARCHIVED" is "Groceries", with a `#43A047` dot

#### Scenario: an icon chosen at the same time

- **WHEN** Shopping's Edit Category is opened, and at that moment the event `T+30000/0/phone-b` changing Shopping to `#00ACC1` is applied; then the name is changed to "Groceries", 🎁 is chosen, and Save is tapped; next, Health's Edit Category is opened, and at that moment the event `T+30000/1/phone-b` renaming Health "Medical" is applied; then only 🎮 is chosen, and Save is tapped
- **THEN** Shopping's save writes, in order, `T+60000/0/phone-a`, carrying only the name "Groceries", and `T+60000/1/phone-a`, carrying only the icon 🎁, and the color Groceries stores is `#00ACC1`; Health's save writes only `T+60000/2/phone-a`, carrying only the icon 🎮, and the stored name is "Medical"

### Requirement: SYNC-39.2 Applies category events

WHEN an event of a shared ledger's category is applied, the mobile app SHALL make this stored category the merged result, and make the open screens show the new data without relaunching: a category whose three units have all arrived is a category of this shared ledger, and stays even when its name or color is the same as another category's in this scope (CATEGORIES-12.3 and CATEGORIES-13.3 check only what is typed); categories whose units have not all arrived appear on no screen; the group's default category Uncategorized is not affected by events: its name and color do not change, and it is never archived or deleted. An Edit Category of this category that is already open does not follow: the name field and the color the form is to save are still those when it opened, the stored values come only the next time it opens, and tapping Save follows SYNC-476.1; when this category is permanently deleted (SYNC-40.1), the form also stays open, and the name field is still the one when it opened; after that, every time Save is tapped, whether the name or color was changed, only an icon was chosen, or nothing was changed, the alert for when it cannot be saved shows as CATEGORIES-16.1 says, the form stays open, and no event is written.

#### Scenario: a category another phone adds

- **WHEN** while Brisbane's Group Categories is open, the first event of the category Hotels (`#00ACC1`, not archived) is applied
- **THEN** under "CATEGORIES" are the nine default categories and, as the last row, "Hotels", with a `#00ACC1` dot; the category list of New Expense with Brisbane selected has Hotels

#### Scenario: renaming, recoloring, archiving and restoring

- **WHEN** events renaming Shopping "Groceries" and changing it to `#00ACC1`, archiving it, and then restoring it are applied, in that order
- **THEN** first the third row becomes "Groceries", with a `#00ACC1` dot; then the category is not under "CATEGORIES", and under "ARCHIVED" is "Groceries"; last, it comes back to the third row

#### Scenario: the same name and color

- **WHEN** after this phone adds Flights with `#43A047` in Brisbane, the first event of "flights" with `#43A047`, which another phone added, is applied
- **THEN** the last two rows under "CATEGORIES" are "Flights" and "flights", each with a `#43A047` dot

#### Scenario: Uncategorized

- **WHEN** an expense uses Brisbane's Uncategorized, and an event renaming it "Hacked", changing it to `#C62828` and archiving it, and an event permanently deleting it, are applied
- **THEN** Brisbane's Group Categories still has the nine default categories, the last row is "Uncategorized", with a `#757575` dot, and there is no "ARCHIVED"; that expense does not change

#### Scenario: not every unit has arrived yet

- **WHEN** the phone does not have Hotels yet, and an event changing only its name to "Stays" is applied
- **THEN** the list does not have it; when its first event is applied next, the last row is "Stays"

#### Scenario: relaunching

- **WHEN** after Hotels' first event and the event renaming Other "Misc" are applied, the app is relaunched
- **THEN** the eighth row is "Misc", and the last row is "Hotels"

#### Scenario: received while the category form is open

- **WHEN** while Shopping's Edit Category is open, an event renaming Shopping "Groceries" and changing it to `#00ACC1` is applied
- **THEN** the open form's name is still "Shopping", with `#FBC02D` selected; after Cancel is tapped and the form is opened again, the name is "Groceries", with `#00ACC1` selected

#### Scenario: permanently deleted while the category form is open

- **WHEN** while Shopping's Edit Category is open, an event permanently deleting Shopping is applied; Save is tapped first with nothing changed, then with 🎁 chosen, and then with the name changed to "Groceries"
- **THEN** after the deletion the form is still open, and the name is "Shopping"; each of the three taps on Save shows "Unable to Save Category", the form stays open, and no event is written; after Cancel is tapped, Brisbane's Group Categories has no Shopping, and no Groceries either

### Requirement: SYNC-40.1 Applies events that permanently delete a category

WHEN an event permanently deleting a shared ledger's category is applied, the mobile app SHALL delete this category from the local data, leaving only its tombstone, and it no longer appears on any screen, even when an expense uses it (SYNC-41.1); whatever event of this category is applied afterwards, it does not appear.

#### Scenario: a category an expense uses

- **WHEN** Brisbane's Gym has two expenses, Squat rack and Chalk, which is in the trash, and an event permanently deleting Gym is applied
- **THEN** the local data has no Gym, and Brisbane's Group Categories has only the nine default categories

#### Scenario: later events

- **WHEN** after an event permanently deleting Other is applied, an event with a later stamp renaming it "Misc", and an event carrying its three units, are applied
- **THEN** Brisbane's Group Categories has no Other, and no Misc either

### Requirement: SYNC-41.1 Shows Uncategorized when an expense's category is one the group does not have

WHILE the merged category of a shared ledger's expense is not one of this group's existing categories, being one that was permanently deleted or one this group never had, the mobile app SHALL have this expense store and show this group's Uncategorized: its ID, "Uncategorized" and `#757575`, expenses in the trash too; once the merged category becomes one of this group's existing categories, the expense stores and shows the merged category.

#### Scenario: the category is permanently deleted by another phone

- **WHEN** Squat rack and Chalk, which is in the trash, each use Brisbane's Gym, and an event that permanently deletes Gym is applied
- **THEN** the category each of the two expenses stores is Brisbane's Uncategorized; on Squat rack's card on the expense list and on Chalk's card on Brisbane's Deleted Expenses, the category is "Uncategorized" in each

#### Scenario: another phone uses a category already deleted

- **WHEN** this phone deletes Brisbane's Other, and afterwards Lunch's first event, whose category is Other, is applied
- **THEN** the category Lunch stores is Brisbane's Uncategorized, and the card has "Uncategorized"

#### Scenario: a category the group never had

- **WHEN** next, an event is applied that changes Lunch's category to an ID this group does not have, with the name "Hotels"
- **THEN** Lunch's category is still Brisbane's Uncategorized

#### Scenario: the category arrives later than the expense

- **WHEN** while the phone does not have the category Hotels yet, Lunch's first event, whose category is Hotels (`#00ACC1`), is applied, and only afterwards is Hotels' first event applied
- **THEN** at first, the category Lunch stores is Brisbane's Uncategorized; after Hotels arrives, the category Lunch stores is Hotels' ID, "Hotels" and `#00ACC1`, and the card has "Hotels"

### Requirement: SYNC-42.1 Categories are in the order of their creation stamps

The mobile app SHALL order a shared ledger's categories by their creation stamps, from earliest to latest (SYNC-1.1), not by the order in which events arrive, so the order is the same on every phone; renaming, recoloring, archiving and restoring do not change a category's position (CATEGORIES-7.5, CATEGORIES-37.2).

#### Scenario: the one created earlier arrives later

- **WHEN** this phone adds Flights at T+180000, and only then is the event `T+120000/0/phone-b` adding Hotels applied
- **THEN** under "CATEGORIES" are the nine default categories, Hotels, Flights

#### Scenario: created in the same millisecond

- **WHEN** this phone adds Flights at T+60000 (`T+60000/0/phone-a`), and then the events `T+60000/0/phone-b` adding Hotels and `T+60000/0/phone-0` adding Zoo are applied
- **THEN** after the nine default categories come, in order, Zoo, Flights, Hotels

#### Scenario: renaming, recoloring, archiving and restoring

- **WHEN** next, events are applied that rename Zoo to "Animals" and recolor it, archive Flights, and then restore Flights
- **THEN** after the nine default categories come, in order, Animals, Flights, Hotels

### Requirement: SYNC-472.3 The chosen icon is written as an event carrying only the icon unit

WHEN the user saves a category on a shared ledger's category form (CATEGORIES-68.2), and the icon chosen in the form differs from this category's chosen icon when the form opened, the mobile app SHALL, in the same SQLite transaction that saves the category, write a separate event for this category carrying only the icon unit, after the event SYNC-38.3 writes for this save: the value is the icon chosen in the form, and null when Automatic is chosen; the version it is based on is the stamp of the icon unit in the record when the form opened, and none is carried when the record did not have this unit then. What is compared is the icon when the form opened, not the one at the save, as for editing an expense (SYNC-23.5): when an event applied while the form is open changes this category's icon and the user has not changed the icon chosen in the form, the save does not write this event, and the stored icon is still the value after applying (SYNC-474.2); when the user has changed it, the version the written event is based on is still the one when the form opened, and none is carried when there was no such unit then. Events applied before the form opens all count in the record when the form opened: when an event applied while the category list is open changes this unit in the record but the category's chosen icon stays the same (another phone chose the same icon, or a category never given an icon received a null icon), and the form is opened afterwards, the version it is based on is also the stamp after applying. The same goes for an icon chosen when a category is added: SYNC-38.3's first event does not carry the icon, which is in this event after it, with no version it is based on. When the icon does not differ, this event is not written, and no stamp is taken for it: the category had no chosen icon when the form opened, and Automatic is chosen in the form; the icon chosen in the form is the same as when the form opened; or no icon at all is chosen in the form (CATEGORIES-67.1), as it was when the form opened. So a category for which no icon has been chosen or received has no icon unit in its record, rather than one recorded as null. The icon is not written in the same event as the category's other units (ADR-0067). Like SYNC-38.3's events, this event is stored as SYNC-21.1 says: its event ID, format version and stamp all follow that requirement, and if any write of this save cannot be saved, neither the category's change nor any event of this save is kept.

#### Scenario: an icon chosen when adding

- **WHEN** "Gym" is added on Brisbane's Group Categories, with 🎮 chosen
- **THEN** two events are written, in order: `T+60000/0/phone-a`, carrying the three units name "Gym", color `#43A047` and not archived, without the icon; `T+60000/1/phone-a`, carrying only the icon 🎮, with no version it is based on

#### Scenario: Automatic when adding

- **WHEN** "Gym" is added on Brisbane's Group Categories, with no button under "ICON" tapped
- **THEN** only one event is written, carrying the three units name, color and not archived, without the icon

#### Scenario: choosing an icon for an existing category, changing it, then changing it back to Automatic

- **WHEN** on Shopping's Edit Category, in order, 🎁 is chosen and saved, 🛒 is chosen and saved, and Automatic is chosen and saved
- **THEN** the three events carry, in order, only the icon 🎁, only the icon 🛒, and only a null icon; the first has no version it is based on, the version the second is based on is the first event's stamp, and the version the third is based on is the second event's

#### Scenario: renaming and choosing an icon

- **WHEN** on Shopping's Edit Category, the name is changed to "Groceries", 🎁 is chosen, and Save is tapped
- **THEN** two events are written, in order: `T+60000/0/phone-a`, carrying only the name "Groceries" and the version it is based on; `T+60000/1/phone-a`, carrying only the icon 🎁

#### Scenario: only renaming

- **WHEN** after 🎁 is chosen for Shopping, it is renamed to "Groceries", with no button under "ICON" tapped
- **THEN** the renaming writes only one event, carrying only the name

#### Scenario: saving with nothing changed

- **WHEN** after 🎁 is chosen for Shopping (`T+60000/0/phone-a`), in order: its Edit Category is opened and Save is tapped without changing anything; it is opened again, "Select icon 🎁", which is already marked as selected, is tapped once, and only then is Save tapped; on the Edit Category of Health, never given an icon, "Automatic icon" and then Save are tapped; last, Other is renamed to "Misc"
- **THEN** none of the three saves in between writes an event; the renaming event's stamp is `T+60000/1/phone-a`

#### Scenario: an icon this app does not offer

- **WHEN** after another phone's event changing Shopping's icon to 🦖 is applied, Shopping is renamed to "Groceries" on this phone, with no button under "ICON" tapped; afterwards its Edit Category is opened again, and "Automatic icon" and then Save are tapped
- **THEN** the renaming writes only an event carrying only the name; the second save writes an event carrying only a null icon, and the version it is based on is the stamp of that event of the other phone

#### Scenario: adding from the expense form

- **WHEN** on New Expense with Brisbane selected, Gym is added from "+ Add New Category" with 🎮 chosen, and then Add is tapped to save Dinner
- **THEN** written, in order, are Gym's first event `T+60000/0/phone-a`, the event `T+60000/1/phone-a` carrying only the icon 🎮, and Dinner's event `T+60000/2/phone-a`

#### Scenario: not a shared ledger

- **WHEN** 🎁 is chosen for Shopping on Manage Categories, or on the Group Categories of Tokyo, which is not a shared ledger
- **THEN** no event is written (SYNC-26.1)

#### Scenario: another phone chose an icon while the form is open, and the user did not change it

- **WHEN** after this phone adds Lunch, which uses Shopping (`T+60000/0/phone-a`), Shopping's Edit Category is opened, and at that point the event `T+30000/0/phone-b` changing Shopping's icon to 🎁 is applied; then the name is changed to "Groceries", with no button under "ICON" tapped, and Save is tapped
- **THEN** the save writes only one event, `T+60000/1/phone-a`, carrying only the name; the icon in the record is still 🎁, and its stamp is still `T+30000/0/phone-b`; when Groceries' Edit Category is opened again, "Select icon 🎁" is marked as selected, and the emoji on Lunch's card is 🎁

#### Scenario: another phone changed the icon while the form is open, and the user changed it too

- **WHEN** after this phone chooses 🎁 for Shopping (`T+60000/0/phone-a`), its Edit Category is opened, and at that point the event `T+120000/0/phone-b` changing its icon to 🛒 is applied, and then 🎮 is chosen in the form and Save is tapped; next, the Edit Category of Health, never given an icon, is opened, and at that point the event `T+120000/1/phone-b` changing its icon to 🛒 is applied, and then 🎮 is chosen in the form and Save is tapped
- **THEN** Shopping's event carries only the icon 🎮, and the version it is based on is `T+60000/0/phone-a`, the one when the form opened; Health's event carries only the icon 🎮, with no version it is based on; the stored icon of the two categories is 🎮 in each

#### Scenario: another phone chose the same icon while the category list is open, and again while the form is open

- **WHEN** after this phone chooses 🎁 for Shopping (`T+60000/0/phone-a`), Brisbane's Group Categories is opened, and at that point the event `T+120000/0/phone-b` changing Shopping's icon to 🎁 is applied, so the icon's stamp in the record becomes `T+120000/0/phone-b`; then Shopping's Edit Category is opened, and while the form is open, the event `T+180000/0/phone-b` changing Shopping's icon to 🎁 is applied too, so the icon's stamp in the record becomes `T+180000/0/phone-b`; then 🎮 is chosen and Save is tapped
- **THEN** when it opens, "Select icon 🎁" is marked as selected; the save writes only one event, carrying only the icon 🎮, and the version it is based on is `T+120000/0/phone-b`, the one when the form opened

#### Scenario: while the category list is open, a category never given an icon receives a null icon

- **WHEN** while Brisbane's Group Categories is open, the event `T+30000/0/phone-b` changing the icon of Health, never given an icon, to null is applied, so the record has a null icon, with the stamp `T+30000/0/phone-b`; then Health's Edit Category is opened, and 🎮 is chosen and Save is tapped
- **THEN** when it opens, "Automatic icon" is marked as selected; the save writes only one event, `T+60000/0/phone-a`, carrying only the icon 🎮, and the version it is based on is `T+30000/0/phone-b`

#### Scenario: it cannot be saved

- **WHEN** while the database cannot be written, 🎁 is chosen on Shopping's Edit Category, and Save is tapped
- **THEN** there are no events waiting to upload, and Shopping has no chosen icon either (SYNC-21.1)

#### Scenario: nothing can be written partway through saving

- **WHEN** on Shopping's Edit Category, the name is changed to "Groceries", 🎁 is chosen, and Save is tapped, and from one of this save's writes on, nothing can be written, whichever write it is
- **THEN** each time, there are no events waiting to upload, Shopping's name has not changed, and it has no chosen icon; in the run in which every write can be written, `T+60000/0/phone-a`, carrying only the name, and `T+60000/1/phone-a`, carrying only the icon, are written in order

#### Scenario: nothing can be written partway through saving a new category

- **WHEN** "Gym" is added on Brisbane's Group Categories, 🎮 is chosen, and Add is tapped, and from one of this save's writes on, nothing can be written, whichever write it is
- **THEN** each time, "Unable to Save Category" shows, there are no events waiting to upload, and Brisbane has no category Gym either; in the run in which every write can be written, `T+60000/0/phone-a`, carrying the three units name "Gym", color `#43A047` and not archived, and `T+60000/1/phone-a`, carrying only the icon 🎮, are written in order; in Gym's record, the icon is 🎮 and its stamp is `T+60000/1/phone-a`

### Requirement: SYNC-473.1 When a group becomes a shared ledger, categories with a chosen icon record the icon unit

WHEN a group becomes a shared ledger (SYNC-20.1), the mobile app SHALL, in the same SQLite transaction, also record the icon unit for each of its categories with a chosen icon, archived categories too: the value is the stored icon, an icon this app does not offer being recorded all the same (CATEGORIES-65.1), and the stamp is the one this category got in SYNC-20.1; a category with no chosen icon does not record this unit, rather than recording it as null. So this phone's snapshot carries these icons (SYNC-114.3), and the phone importing it stores and shows them (SYNC-474.2).

#### Scenario: categories with and without a chosen icon

- **WHEN** while Brisbane is not yet a shared ledger, 🎁 is chosen for Shopping, and none for Health; after Brisbane becomes a shared ledger at T, Shopping's icon is changed to 🛒, and then 🎮 is chosen for Health
- **THEN** no event is written when it becomes a shared ledger; in the event changing Shopping's icon, the version the icon is based on is the stamp with the milliseconds T and the device ID `phone-a`, the same one as the version the name is based on in a later event renaming Shopping; the event choosing Health's icon has no version it is based on

#### Scenario: an archived category

- **WHEN** while Brisbane is not yet a shared ledger, 🎮 is chosen for Gym, which an expense uses, and then Gym is archived; after Brisbane becomes a shared ledger, Gym is restored, and then its icon is changed to 🏃
- **THEN** two events are written, in order, one changing only "whether it is archived" and one changing only the icon, each carrying the version it is based on, whose milliseconds are T

#### Scenario: this phone's snapshot

- **WHEN** while Brisbane is not yet a shared ledger, 🎁 is chosen for Shopping; Brisbane becomes a shared ledger, and this phone uploads a snapshot
- **THEN** in the snapshot, Shopping has four units, and its icon is 🎁, with the same stamp as its other three units; Health has only three units, with no icon unit

### Requirement: SYNC-474.2 A received icon is stored in the category and shown as usual

WHEN an event of a shared ledger's category is applied, or a snapshot is imported (SYNC-124.2), the mobile app SHALL make this category's stored chosen icon the merged value of the icon unit: when it is text, it is that text, stored all the same when this app does not offer it (CATEGORIES-65.1); when it is null, or when there is no such unit after merging, the category has no chosen icon. An event that changes only the name, color or whether it is archived leaves the stored icon alone. Open screens show the new data without a relaunch (SYNC-39.2): the emoji on the cards (CATEGORIES-64.1); Edit Category marks the merged icon as selected the next time it opens (CATEGORIES-67.1), and the icon marked as selected on a category form already open does not change with it, its save following SYNC-472.3. When an event with which this phone itself changed the icon is not applied and is rolled back (SYNC-351.1), the stored icon is the result after the rollback. The group's Uncategorized is not affected by events (SYNC-39.2); whatever icon the local data stores for it, its emoji follows its name (CATEGORIES-64.1).

#### Scenario: another phone chooses an icon

- **WHEN** Brisbane's Lunch uses Shopping, and while the expense list is open, an event changing Shopping's icon to 🎁 is applied
- **THEN** the emoji on Lunch's card changes from 🛍️ to 🎁; when Shopping's Edit Category is opened afterwards, "Select icon 🎁" is marked as selected

#### Scenario: received while the category form is open

- **WHEN** Shopping's Edit Category is open with "Automatic icon" marked as selected, and at that point an event changing Shopping's icon to 🎁 is applied
- **THEN** the open form still has "Automatic icon" marked as selected; after Cancel is tapped and it is opened again, "Select icon 🎁" is marked as selected

#### Scenario: another phone adds a category with an icon

- **WHEN** the first event of the category Hotels ("Hotels", `#00ACC1`, not archived) is applied, and then an event carrying only the icon 🏨; or one first event carrying these four units is applied
- **THEN** in each of the two cases, the last row of Brisbane's Group Categories is "Hotels", and its Edit Category has "Select icon 🏨" marked as selected

#### Scenario: changed back to no chosen icon

- **WHEN** while Shopping's icon is 🎁, an event with a later stamp that changes its icon to null is applied
- **THEN** the emoji on Lunch's card is 🛍️; Shopping's Edit Category has "Automatic icon" marked as selected

#### Scenario: an event that changes only the name

- **WHEN** after this phone chooses 🎁 for Shopping, these events of another phone are applied: one changing only Shopping's name to "Groceries", one changing only its color, and one only archiving it
- **THEN** the category on Lunch's card is "Groceries (Archived)", and the emoji is still 🎁; the icon's stamp in the record is still that of the event with which this phone chose it

#### Scenario: an earlier icon arrives later

- **WHEN** after this phone chooses 🎁 for Shopping at T+60000, the event `T+30000/0/phone-b` changing its icon to 🛒 is applied; then the event `T+120000/0/phone-b` changing it to 🛒 is applied
- **THEN** at first, 🎁 is still the chosen icon; afterwards it is 🛒

#### Scenario: the icon arrives before the first event

- **WHEN** while the phone does not have the category Hotels yet, an event carrying only its icon 🏨 is applied, and only afterwards is its first event applied
- **THEN** at first, the list has no Hotels (SYNC-39.2); after the first event arrives, the last row is "Hotels", and its Edit Category has "Select icon 🏨" marked as selected

#### Scenario: Uncategorized

- **WHEN** Brisbane's Snack uses Uncategorized, and an event changing Uncategorized's icon to 🎁 is applied
- **THEN** the emoji on Snack's card is still 🏷️; Uncategorized's record has no icon unit

#### Scenario: relaunching

- **WHEN** after an event changing Shopping's icon to 🎁 is applied, the app is relaunched
- **THEN** the emoji on Lunch's card is 🎁

#### Scenario: a phone that already has these categories imports a snapshot

- **WHEN** on Casey's phone, Shopping's and Health's icons are each 🎁; without syncing again, it imports the snapshot Taylor's phone uploaded, in which Shopping's icon is 🎮 with a later stamp, and Health's is null with a later stamp
- **THEN** on Casey's phone, Shopping's chosen icon is 🎮, and Health has no chosen icon

#### Scenario: its own event is not applied

- **WHEN** this phone chooses 🎁 for Shopping, that event is uploaded and then not applied because of the clock (SYNC-9.1), and this phone receives it
- **THEN** Shopping has no chosen icon: the emoji on Lunch's card is 🛍️, and Shopping's Edit Category has "Automatic icon" marked as selected; this event is recorded as a change not applied (SYNC-350.1)

### Requirement: SYNC-475.1 After the members' phones sync, the categories' icons are the same on each

WHEN a member phone chooses an icon for a shared ledger's category, changes the icon or changes it back to Automatic, and every member phone has synced, the mobile app SHALL make this category's chosen icon the same on every member phone, phones that join later and start from a snapshot too (SYNC-125.4).

#### Scenario: two phones

- **WHEN** Taylor's phone chooses 🎁 for Brisbane's Shopping and adds Gym with 🎮 chosen; Casey's phone, while offline, renames Shopping to "Groceries"; the two phones each sync
- **THEN** on each of the two phones, Groceries' chosen icon is 🎁, Gym's is 🎮, and Health, never given an icon, has no chosen icon

#### Scenario: changing it again, then changing it back to Automatic

- **WHEN** after the two phones each have Shopping's icon 🎁, Casey's phone changes it to 🎮, and the two phones each sync; Taylor's phone then changes it back to Automatic, and the two phones each sync
- **THEN** at first, it is 🎮 on each of the two phones; afterwards Shopping has no chosen icon on either of the two phones

#### Scenario: a phone that joins later

- **WHEN** after 🎁 is chosen for Shopping, a new phone joins Brisbane and imports the snapshot Taylor's phone uploaded
- **THEN** on the new phone, Shopping's chosen icon is 🎁, and Health, never given an icon, has no chosen icon

### Requirement: SYNC-43.1 Throws an error when the events given cannot be applied

IF the events given to the mobile app to apply include an event with an unsupported format version (SYNC-3.1), or the group they belong to is not a shared ledger on this phone, THEN the mobile app SHALL throw an error, apply none of the events given this time, and leave the local data unchanged.

#### Scenario: an unsupported format version

- **WHEN** Lunch's first event and an event whose format version is 2 are applied together
- **THEN** an error is thrown, and the local data is the same as before, with no Lunch; when afterwards only Lunch's first event is applied, the expense list has Lunch

#### Scenario: a group that is not a shared ledger

- **WHEN** Lunch's first event is applied to Tokyo, which is not a shared ledger
- **THEN** an error is thrown, and the local data is the same as before

### Requirement: SYNC-44.1 Hides an expense's Undo message when an applied event takes it out of the trash

WHEN an applied event restores an expense of a shared ledger from the trash, or permanently deletes it, and this expense's Undo message (LEDGER-73.3) is still showing on this phone, the mobile app SHALL hide that message at once; the Undo messages of other expenses are not affected.

#### Scenario: another phone restores it

- **WHEN** Dinner is moved to the trash, and while the Undo message is still showing, another phone's event restoring Dinner is applied
- **THEN** the message is hidden; the expense list has Dinner's card

#### Scenario: another phone permanently deletes it

- **WHEN** Dinner is moved to the trash, and while the Undo message is still showing, an event permanently deleting Dinner is applied
- **THEN** the message is hidden

#### Scenario: another expense is restored

- **WHEN** there are Dinner and Taxi, paid by you and shared by you alone, Taxi and Dinner are moved to the trash in order, and while Dinner's Undo message is still showing, another phone's event restoring Taxi is applied
- **THEN** the expense list has Taxi's card; Dinner's message is still showing

### Requirement: SYNC-129.1 This phone records its own money change

WHEN this phone writes an event that carries a shared ledger expense's money unit, that is, adding that expense or changing a personal expense into a shared ledger's expense (SYNC-22.3), storing a change that changed the money unit (SYNC-23.5), or the user choosing Use Mine (SYNC-132.1), the mobile app SHALL, in the same SQLite transaction that stores this event, record this event's stamp and the money unit it carries as this phone's own money change to that expense, replacing the one already recorded, and that expense is also no longer an overwritten expense; an event that carries no money unit does not change it. It is still there after the app is relaunched; applying a received event does not record it as an own money change, nor change the unit already recorded, and the same holds when an event this phone wrote itself is received again; the recorded stamp is replaced only as SYNC-133.1 says; when a group becomes a shared ledger (SYNC-20.1), none is recorded for any expense.

#### Scenario: adding counts too

- **WHEN** after Dinner is added, an event `T+120000/0/phone-b` that changes the money unit to 9000 and carries no version it is based on is applied
- **THEN** Dinner needs review: your unit is the one from when it was added, 10001 USD, Casey paying 10001, the shares, in order, Blake 3334, Taylor 3334, Casey 3333

#### Scenario: only the last one counts

- **WHEN** Dinner is added, the amount is changed to 120.00, and then another phone's 90.00 is applied, based on `T+60000/0/phone-a`, the stamp from when Dinner was added; or the same event, with `T+60000/1/phone-a` as the version it is based on
- **THEN** in the former, Dinner needs review, and your unit is the 12000 one; in the latter, it does not need review

#### Scenario: changing only other units

- **WHEN** after the amount is changed to 120.00, Dinner's title is changed to "Supper" (`T+60000/2/phone-a`); after that, an event `T+120000/0/phone-b` that changes the money unit to 9000, based on `T+60000/1/phone-a`, is applied
- **THEN** Dinner's money unit is the 9000 one, and it does not need review: the own money change is still the one at `T+60000/1/phone-a`

#### Scenario: an expense that existed before it became a shared ledger

- **WHEN** Brisbane becomes a shared ledger only once it has Dinner; after that, an event `T+120000/0/phone-b` that changes the money unit to 9000 is applied, carrying a version it is based on with the milliseconds T, or carrying none
- **THEN** Dinner's money unit is the 9000 one, and it does not need review: this phone has not changed its money unit

#### Scenario: relaunching

- **WHEN** after the amount is changed to 120.00, the app is relaunched, and then another phone's 90.00 is applied
- **THEN** Dinner needs review, and your unit is the 12000 one

#### Scenario: events this phone wrote itself received again

- **WHEN** after the amount is changed to 120.00, another phone's 90.00 is applied and Keep Current is chosen, the two events this phone wrote and the other phone's event are applied again as received events
- **THEN** the local data does not change, and Dinner does not need review

#### Scenario: the amount changed again while it needs review

- **WHEN** while Dinner needs review (the current unit being the 9000 one, and yours the 12000 one), the amount is changed to "70.00", writing the event `T+120000/1/phone-a`; after that, an event `T+180000/0/phone-c` that changes the money unit to 8000, based on `T+120000/1/phone-a`, is applied
- **THEN** after the amount is changed, Dinner does not need review; after the event is applied, Dinner's money unit is the 8000 one, and it still does not need review: the phone that wrote it had seen your 70.00, and Dinner is no longer an overwritten expense either

### Requirement: SYNC-130.1 Records that an expense has been overwritten when applying an event that overwrites the phone's own money change

WHEN the mobile app applies an event that can be applied (SYNC-28.3), this phone records its own money change to the expense the event refers to, and this event overwrites that change (SYNC-14.2), the mobile app SHALL, in the same SQLite transaction that stores this application, record that expense as an overwritten expense; this flag is still there after the app is relaunched, and is removed only once this phone writes its money unit again (SYNC-129.1) or the user chooses Keep Current (SYNC-131.1); when the same event is received again, the local data does not change. Whether it is recorded depends only on this event and that change, not on whether the unit left after merging is the event's unit, so it does not depend on the order in which events arrive. No other event records it: those that change only other units, those that changed it after seeing that change, those whose stamp is earlier than that change's, those whose money unit is the same as that change's, those not applied (SYNC-31.2), and those that refer to an expense of another space (SYNC-32.1); other units changed at the same time are merged only as SYNC-11.1 says. Once an applied event permanently deletes that expense (SYNC-30.1), it no longer needs review.

#### Scenario: two people change the amount at the same time

- **WHEN** Dinner is added, the amount is changed to 120.00, and then another phone's 90.00 is applied
- **THEN** the stored Dinner's money unit is the 9000 one; Dinner needs review, the current unit being the 9000 one, and yours the 12000 one

#### Scenario: changed after seeing it

- **WHEN** another phone's 90.00 is based on the version `T+60000/1/phone-a`
- **THEN** Dinner's money unit is the 9000 one, and it does not need review

#### Scenario: the event is earlier

- **WHEN** another phone's 90.00 has the stamp `T+60000/0/phone-b`, earlier than `T+60000/1/phone-a`
- **THEN** Dinner's money unit is still the 12000 one, and it does not need review

#### Scenario: changing only other units

- **WHEN** after the amount is changed to 120.00, an event `T+120000/0/phone-b` that changes Dinner's title to "Supper" and its note to "Window seat" is applied, the two units each based on `T+60000/0/phone-a`
- **THEN** the title is "Supper", the note is "Window seat", and the money unit is still the 12000 one; Dinner does not need review, and Brisbane's screen shows no count of expenses that need review

#### Scenario: the same money unit

- **WHEN** another phone's event changes the money unit to exactly the same as yours: 12000 USD, Casey paying 12000, the shares, in order, Blake 4000, Taylor 4000, Casey 4000, based on `T+60000/0/phone-a`
- **THEN** Dinner does not need review

#### Scenario: the same amount, a different payer

- **WHEN** another phone's event changes the money unit to 12000 USD, Taylor paying 12000, the shares the same as yours, based on `T+60000/0/phone-a`
- **THEN** Dinner needs review

#### Scenario: the order of arrival

- **WHEN** after the amount is changed to 120.00, `phone-c`, having seen it, changes the money unit to 8000 at `T+180000/0/phone-c` (Casey paying 8000, the shares, in order, Blake 2667, Taylor 2667, Casey 2666), based on `T+60000/1/phone-a`; this phone applies it first and then another phone's 90.00, or in the reverse order
- **THEN** in each of the two orders, the stored unit is the 8000 one, and Dinner needs review in each: another phone's 90.00 overwrote your change, though the unit left is not its unit

#### Scenario: an event not applied

- **WHEN** the shares of another phone's 90.00 add up to 8000, so it is not applied; the reason is the sum
- **THEN** Dinner's money unit is still the 12000 one, and it does not need review; the event leaves a record

#### Scenario: received again

- **WHEN** while Dinner needs review, another phone's 90.00 is applied again as it is
- **THEN** the local data does not change; Brisbane still has only one expense that needs review, Dinner

#### Scenario: applying fails partway

- **WHEN** while another phone's 90.00 is applied, writing any one record fails, whichever it is
- **THEN** the local data is the same as before: Dinner's money unit is the 12000 one, and it does not need review; applied again after recovery, Dinner's money unit is the 9000 one, and it needs review

#### Scenario: relaunching

- **WHEN** the app is relaunched while Dinner needs review
- **THEN** Dinner still needs review

#### Scenario: the expense is permanently deleted

- **WHEN** while Dinner needs review, an event that permanently deletes Dinner is applied
- **THEN** Dinner is on no screen; Brisbane's screen shows no count of expenses that need review

### Requirement: SYNC-131.1 Writes no event when Keep Current is chosen

WHEN the user chooses Keep Current for an expense that needs review (LEDGER-153.1), the mobile app SHALL write no event, take no stamp, and change none of that expense's units, and only have this phone no longer record its own money change to that expense and the overwritten flag, also after the app is relaunched; so it no longer needs review, and does not need review again later because of that change: the expense is recorded as overwritten neither when the same event is received again nor when another event that had not seen that change arrives later. When the user later changes its money unit again, it is recorded anew as SYNC-129.1 says.

#### Scenario: no event is written

- **WHEN** while Dinner needs review (the current unit being the 9000 one, and yours the 12000 one), Keep Current is chosen, and then Dinner's title is changed to "Supper"
- **THEN** after the choice, the events waiting to upload have not grown in number, the stored Dinner's money unit is still the 9000 one, and it does not need review; the event changing the title has the stamp `T+120000/1/phone-a`

#### Scenario: the same event received again

- **WHEN** next, another phone's 90.00 is applied again as it is
- **THEN** the local data does not change, and Dinner does not need review

#### Scenario: another event arriving later

- **WHEN** after Keep Current is chosen, an event `T+180000/0/phone-c` that changes the money unit to 8000, based on `T+60000/0/phone-a`, is applied
- **THEN** Dinner's money unit is the 8000 one, and it does not need review

#### Scenario: the amount changed again later

- **WHEN** after Keep Current is chosen, Dinner's amount is changed to "70.00", and then an event `T+180000/0/phone-c` that changes the money unit to 8000, based on `T+120000/0/phone-b`, is applied
- **THEN** Dinner needs review, and your unit is 7000 USD, Casey paying 7000, the shares, in order, Blake 2334, Taylor 2333, Casey 2333

#### Scenario: relaunching

- **WHEN** after Keep Current is chosen, the app is relaunched
- **THEN** Dinner does not need review

### Requirement: SYNC-132.1 Writes an event that changes only the money unit when Use Mine is chosen

WHEN the user chooses Use Mine for an expense that needs review (LEDGER-154.1), the mobile app SHALL write, as SYNC-21.1 says, an event that changes only the money unit: its value is your unit, and the version it is based on is the stamp of the money unit that expense stores at that moment; and, in the same SQLite transaction, replace the stored expense's amount, currency, payments and shares with this unit, every other unit unchanged. As SYNC-129.1 says, this event becomes the new own money change, so that expense no longer needs review; it is based on the current unit, so when the phone that wrote the current unit compares it with its own money change, that change does not count as overwritten (SYNC-14.2).

#### Scenario: the event written

- **WHEN** while Dinner needs review (the current unit being the 9000 one, and yours the 12000 one), Use Mine is chosen
- **THEN** the event `T+120000/1/phone-a` is written, carrying only the money unit: 12000 USD, Casey paying 12000, the shares, in order, Blake 4000, Taylor 4000, Casey 4000, based on the version `T+120000/0/phone-b`; the stored Dinner has this unit, and its title, date, note and category are all unchanged; Dinner does not need review

#### Scenario: the phone that wrote the current unit

- **WHEN** `phone-b` compares this event with its own money change (the 9000 at `T+120000/0/phone-b`)
- **THEN** its own money change is not overwritten

#### Scenario: other units unchanged

- **WHEN** after Dinner needs review, an event `T+150000/0/phone-b` that changes its title to "Supper" is applied, and then Use Mine is chosen
- **THEN** the event carries only the money unit; the stored Dinner's title is still "Supper"

#### Scenario: the same event received again

- **WHEN** after Use Mine is chosen, another phone's 90.00 is applied again as it is
- **THEN** Dinner's money unit is still the 12000 one, and it does not need review

#### Scenario: later receiving an event that had not seen it

- **WHEN** after Use Mine is chosen, an event `T+180000/0/phone-c` that changes the money unit to 8000, based on `T+120000/0/phone-b`, is applied
- **THEN** Dinner needs review: the current unit is the 8000 one, and yours the 12000 one

#### Scenario: later receiving an event that had seen it

- **WHEN** after Use Mine (`T+120000/1/phone-a`) is chosen, an event `T+180000/0/phone-c` that changes the money unit to 8000, based on `T+120000/1/phone-a`, is applied
- **THEN** Dinner's money unit is the 8000 one, and it does not need review: after Use Mine, Dinner is no longer an overwritten expense

#### Scenario: saving fails partway

- **WHEN** while Use Mine is chosen, writing any one record fails, whichever it is
- **THEN** the local data is the same as before: Dinner's money unit is the 9000 one, it still needs review, and the events waiting to upload have not grown in number; chosen again after recovery, one event is written

#### Scenario: syncing next

- **WHEN** Dinner needs review on Taylor's phone, and Use Mine is chosen
- **THEN** the API receives, in order, a download, an upload and a download for Brisbane (SYNC-88.1, SYNC-160.2), and after that there are no events waiting to upload

### Requirement: SYNC-133.1 When a stamp is replaced, the one the own money change records is replaced with it

WHEN the mobile app replaces the stamp of an event waiting to upload (SYNC-85.1, SYNC-87.1, SYNC-96.1), and this phone's own money change records that original stamp, the mobile app SHALL, in the same SQLite transaction, replace the stamp it records with the new one too, so events applied later are compared with the replaced stamp.

#### Scenario: an amount changed while the clock was set ahead

- **WHEN** Brisbane has Dinner (`T+60000/0/A`), and each of the two phones has synced. Casey's phone changes Dinner's amount to 90.00 at T+90000 (`T+90000/0/B`, based on `T+60000/0/A`) and syncs; after Taylor's phone's clock is set to T+3,660,000, it changes the amount to 120.00 (`T+3660000/0/A`); the API's time is T+60000. Taylor's phone syncs
- **THEN** the stamps of the 120.00 event and of the own money change are each first replaced with `T+60001/0/A`, and only then is the downloaded `T+90000/0/B` applied: on Taylor's phone, Dinner's money unit is the 9000 one, it needs review, and your unit is the 12000 one. Without replacing them together, the own money change would still be `T+3660000/0/A`, later than `T+90000/0/B`, and Dinner would not need review

### Requirement: SYNC-202.1 Possible duplicates are worked out from the current state of the local data

The mobile app SHALL make a shared ledger's possible duplicates and the expenses they may duplicate exactly those obtained by giving SYNC-201.1 what the local data stores at that moment: for each expense of this shared ledger that has content to show, its stored date, amount, currency, whether it is in the trash, and creation stamp; the two IDs named by each "not a duplicate" record of this shared ledger that has content to show; and this phone's device ID in this shared ledger. When an expense has more than one expense it may duplicate, the expense it may duplicate is the one listed first, that is, the one with the earliest creation stamp. The phone does not record separately which expense is a possible duplicate, so how the data reached its current state makes no difference: after received events are applied, a snapshot is imported, this phone itself adds or edits an expense, an expense is moved to the trash, or one is restored or permanently deleted, each is worked out from the data stored at that time, and the open screens change with it without being reopened, also after the app is relaunched. Personal expenses and the expenses of groups that are not shared ledgers are neither possible duplicates nor the expense another expense may duplicate; another shared ledger's expenses are not paired with this shared ledger's.

#### Scenario: receiving the same expense someone else added

- **WHEN** after Dinner is added, the first event of another phone's Supper is applied
- **THEN** Supper is the possible duplicate, and Dinner is the expense it may duplicate; Dinner is not a possible duplicate. Supper's title, payments and shares all differ from Dinner's, and the pair still counts

#### Scenario: the one this phone recorded is later

- **WHEN** after Dinner is added, the first event of an earlier Supper is applied
- **THEN** Dinner is the possible duplicate, and Supper is the expense it may duplicate; Supper is not a possible duplicate

#### Scenario: adding an expense that is the same as someone else's

- **WHEN** the first event of an earlier Supper is applied first, and then Dinner is added
- **THEN** as soon as it is saved, Dinner is the possible duplicate, and Supper is the expense it may duplicate

#### Scenario: not the same

- **WHEN** another phone's Supper is 10000 USD (Blake paying 10000, the shares, in order, Blake 5000, Taylor 5000); or 10001 JPY; or its date is `2026-10-29`
- **THEN** in each case there are no possible duplicates

#### Scenario: two recorded by other phones

- **WHEN** this phone has added no expense; the first event of another phone's Supper is applied, and so is the event `T+150000/0/phone-c` adding a Snack that is the same
- **THEN** there are no possible duplicates: neither of the two was recorded by this phone

#### Scenario: two recorded by this phone

- **WHEN** Dinner is added in Brisbane, and then a Brunch that is the same is added
- **THEN** there are no possible duplicates

#### Scenario: an expense that existed before it became a shared ledger

- **WHEN** Brisbane becomes a shared ledger only once it has Dinner, and then the first event of another phone's Supper is applied; or Brisbane already has Dinner and a Brunch that is the same when it becomes a shared ledger, and there are no other expenses after that
- **THEN** in the former, Supper is the possible duplicate, and Dinner is the expense it may duplicate: Dinner's creation stamp is the one this phone gave it then; in the latter, there are no possible duplicates

#### Scenario: this phone changes the amount or the date

- **WHEN** while Supper is a possible duplicate, Dinner's amount is changed to "120.00"; after that, it is changed back to "100.01"; after that, Dinner's date is changed to `2026-10-29`
- **THEN** after the first save finishes, there are no possible duplicates; after it is changed back, Supper is a possible duplicate again; after the date is changed, there are none again

#### Scenario: applied events make the two the same or no longer the same

- **WHEN** another phone's Supper is 9000 USD (Blake paying 9000, the shares, in order, Blake 4500, Taylor 4500), and its first event is applied; after that, the other phone's event changing Dinner's money unit to 9000 (another phone's 90.00, with the stamp `T+150000/0/phone-b`) is applied; after that, an event `T+180000/0/phone-b` that changes Supper's date to `2026-10-29` is applied
- **THEN** after the first application, there are no possible duplicates; after the second, Supper is the possible duplicate, and Dinner is the expense it may duplicate; after the third, there are none again

#### Scenario: the trash

- **WHEN** while Supper is a possible duplicate, Dinner is moved to the trash, and then Undo is tapped; after that, Supper is moved to the trash, and then restored on Brisbane's Deleted Expenses
- **THEN** after each move to the trash, there are no possible duplicates; after Undo and after the restore, Supper is a possible duplicate again

#### Scenario: another phone moves one of them to the trash or permanently deletes it

- **WHEN** while Supper is a possible duplicate, an event `T+180000/0/phone-b` that moves Supper to the trash is applied; or an event that permanently deletes Supper is applied; or an event that permanently deletes Dinner is applied
- **THEN** in each case there are no possible duplicates

#### Scenario: three phones each recorded one

- **WHEN** after Dinner is added, the first event of another phone's Supper is applied, and so is the event `T+150000/0/phone-c` adding a Snack that is the same
- **THEN** Supper and Snack are each a possible duplicate, Dinner being the expense each may duplicate; the pair of Supper and Snack does not count, as neither of the two was recorded by this phone

#### Scenario: other groups and personal expenses

- **WHEN** each of Brisbane and Tokyo is a shared ledger; a Sushi of 10001 USD, `2026-10-30`, is added in Tokyo, and a personal expense of 10001 USD, `2026-10-30`, is added besides; then the first event of another phone's Supper is applied in Brisbane
- **THEN** there are no possible duplicates

#### Scenario: the same events received again

- **WHEN** while Supper is a possible duplicate, Supper's first event and this phone's event adding Dinner are applied again as received events
- **THEN** the local data does not change, Supper is still a possible duplicate, and Brisbane still has only one expense with a mark

#### Scenario: relaunching

- **WHEN** the app is relaunched while Supper is a possible duplicate
- **THEN** Supper is still a possible duplicate, and Dinner is the expense it may duplicate

#### Scenario: the expense comes from a snapshot

- **WHEN** this phone already has Brisbane and Dinner, and imports a snapshot carrying another phone's Supper (SYNC-127.3)
- **THEN** Supper is the possible duplicate, and Dinner is the expense it may duplicate, as when it comes from events; when the snapshot also has a record saying Dinner and Supper are not duplicates, there are no possible duplicates

### Requirement: SYNC-203.1 Writes an event of a "not a duplicate" record when Not a Duplicate is chosen

WHEN the user chooses Not a Duplicate for a possible duplicate (LEDGER-159.1), the mobile app SHALL write one event as SYNC-21.1 says, which is the first event of a new "not a duplicate" record: the record's ID is a lowercase version 4 UUID this phone newly generates, and the value of "the two expenses" is, in order, the ID of the expense it may duplicate that the block on the details screen showed when the user chose and this expense's ID, carrying no version it is based on; and store this record in the same SQLite transaction. The two expenses' units, stamps and last modified times (LEDGER-120.1) are not changed, nor is this phone's own money change (SYNC-129.1). Once it is saved, these two are no longer a pair (SYNC-202.1), the same after the app is relaunched; when this expense has another expense it may duplicate, it is still a possible duplicate, and the expense it may duplicate is the next one. When writing fails, nothing is kept. IF, at the moment of storing, this expense is no longer a possible duplicate—for example, it has just been moved to the trash, an event saying these two are not duplicates has just been applied, or the expense it may duplicate at that time is no longer the one the block showed when the user chose—THEN the mobile app SHALL write no event and store nothing; when the expense it may duplicate has changed, the block shows the current one instead, and that pair is recorded only once the user chooses again.

#### Scenario: the event written

- **WHEN** Dinner is added, the first event of another phone's Supper is applied, and Not a Duplicate is chosen for Supper
- **THEN** the event `T+120000/1/phone-a` is written: the record's kind is "not a duplicate", the record's ID is a lowercase version 4 UUID, it carries only "the two expenses", whose value is, in order, Dinner's ID and Supper's ID, with no version it is based on; it passes judging (SYNC-200.1). There is no possible duplicate

#### Scenario: the two expenses stay unchanged

- **WHEN** the stored Dinner and Supper are read once before and once after Not a Duplicate is chosen
- **THEN** the content of each of the two is the same; there is only that one more event waiting to upload, and no event of an expense

#### Scenario: the one this phone recorded is later

- **WHEN** Dinner is added, the first event of an earlier Supper is applied, and Not a Duplicate is chosen for Dinner
- **THEN** the event's value is, in order, Supper's ID and Dinner's ID

#### Scenario: another expense it may duplicate remains

- **WHEN** Dinner is added, then an identical expense Brunch is added (`T+60000/1/phone-a`), the first event of another phone's Supper is applied, and Not a Duplicate is chosen for Supper; after that, it is chosen again
- **THEN** the first event names Dinner and Supper, after which Supper is still a possible duplicate, and the expense it may duplicate is Brunch; the second event names Brunch and Supper, after which there are no possible duplicates; the two records' IDs differ

#### Scenario: relaunching

- **WHEN** the app is relaunched after Not a Duplicate is chosen
- **THEN** there are no possible duplicates

#### Scenario: later no longer the same, then the same again

- **WHEN** after Not a Duplicate is chosen, Dinner's amount is changed to "120.00", then back to "100.01"
- **THEN** there are no possible duplicates: that record is still there

#### Scenario: saving fails partway

- **WHEN** while Not a Duplicate is chosen, writing any one record fails, whichever it is
- **THEN** the local data is the same as before: Supper is still a possible duplicate, and the events waiting to upload have not grown in number; after recovery, it is chosen again, and one event is written

#### Scenario: no longer a possible duplicate

- **WHEN** while Supper is a possible duplicate, the user taps Delete This Expense, and before saving finishes, chooses Not a Duplicate (LEDGER-160.1)
- **THEN** the only event written is the one moving Supper to the trash, and there is no event of a "not a duplicate" record

#### Scenario: the expense it may duplicate changes before storing

- **WHEN** the expenses Supper may duplicate are, in order, Dinner and Brunch, and Not a Duplicate is chosen while the block shows Dinner; before storing, this phone applies an event saying Dinner and Supper are not duplicates
- **THEN** this time no event is written, and no alert shows; the block shows Brunch, and Supper is still a possible duplicate; only when it is chosen again is an event saying Brunch and Supper are not duplicates written

#### Scenario: syncing next

- **WHEN** on Taylor's phone, Supper is a possible duplicate, and Not a Duplicate is chosen
- **THEN** the API receives, in order, a download and an upload for Brisbane (SYNC-88.1), and after the upload is confirmed, it then receives a download (SYNC-160.2); after that there are no events waiting to upload

### Requirement: SYNC-204.1 Applies events of "not a duplicate" records

WHEN the mobile app applies an event of a shared ledger's "not a duplicate" record, the mobile app SHALL store the merged result as SYNC-28.3 says, changing no expense; from then on, the two expenses it names are not a pair in this shared ledger (SYNC-202.1), so after another phone chooses Not a Duplicate, the mark on that expense on this phone disappears without the screen being reopened, the same after the app is relaunched. When an ID it names is not an expense this shared ledger stores, it is stored all the same, and nothing is added to the records events not applied leave; when that expense arrives later, those two are still not a pair. It concerns only the shared ledger it belongs to (SYNC-32.1): when it names expenses of another shared ledger or personal expenses, those expenses are not affected. When the same event is received again, when two phones have each written a record about the same pair, or when the order of the two IDs differs, the result is the same in each case.

#### Scenario: another phone chose Not a Duplicate

- **WHEN** while Supper is a possible duplicate, an event saying Dinner and Supper are not duplicates is applied
- **THEN** there are no possible duplicates; the stored content of Dinner and of Supper does not change, and there are no records events not applied leave

#### Scenario: the two phones each chose it

- **WHEN** after this phone chooses Not a Duplicate for Supper, another phone's event about the same pair is applied, whose record ID is different, and in which the order of the two IDs is reversed
- **THEN** there are no possible duplicates, and there are no records events not applied leave; when these two events are applied again, the local data does not change

#### Scenario: the record arrives before the expense

- **WHEN** after Dinner is added, an event saying Dinner and Supper are not duplicates is applied first, then the first event of another phone's Supper
- **THEN** there are no possible duplicates

#### Scenario: someone moves one of them to the trash at the same time

- **WHEN** while Supper is a possible duplicate, this phone moves Supper to the trash; after that, an event saying Dinner and Supper are not duplicates is applied, and then Supper is restored from Brisbane's Deleted Expenses
- **THEN** after the restore there are no possible duplicates: the deletion and "not a duplicate" each change their own record, and each is kept

#### Scenario: about a different pair

- **WHEN** while Supper and Snack are each a possible duplicate, each with Dinner as the expense it may duplicate, an event saying Dinner and Supper are not duplicates is applied
- **THEN** only Snack is still a possible duplicate

#### Scenario: another shared ledger

- **WHEN** Brisbane and Tokyo are each a shared ledger, and Brisbane's Supper is a possible duplicate; in Tokyo, an event saying Dinner and Supper are not duplicates is applied
- **THEN** Brisbane's Supper is still a possible duplicate

#### Scenario: an event outside the rules

- **WHEN** while Supper is a possible duplicate, an event of a "not a duplicate" record is applied in which the two IDs of "the two expenses" are each Supper's ID
- **THEN** it is not applied and leaves a record; the reason is the structure (SYNC-31.2); Supper is still a possible duplicate

#### Scenario: relaunching

- **WHEN** the app is relaunched after an event saying Dinner and Supper are not duplicates is applied
- **THEN** there are no possible duplicates

#### Scenario: received through a sync

- **WHEN** on Taylor's phone, Supper is a possible duplicate, and Casey's phone has uploaded an event saying Dinner and Supper are not duplicates; Taylor's phone syncs
- **THEN** there are no possible duplicates on Taylor's phone

### Requirement: SYNC-350.1 An event this phone uploaded that is not applied is recorded as a change not applied

IF a received event is judged not applied (SYNC-31.2), and the uploader's device ID is this phone's device ID in this shared ledger, THEN the mobile app SHALL, in the same SQLite transaction that leaves that record, record it as a change not applied of this shared ledger: it carries that event's ID, its content and the reason it is not applied, is in the order they were recorded, and is still there after the app is relaunched; when the same event ID is received again, no further one is recorded, nor is one recorded when it is received again after the user has dismissed it (SYNC-352.1). When an event another device uploaded is not applied, it is not recorded, even when its stamp has this phone's device ID; events that can be applied are not recorded.

#### Scenario: an added expense not applied because of the clock

- **WHEN** Dinner is added, and its own event is not applied
- **THEN** Brisbane has one change not applied: its event ID is that of the event adding Dinner, its content is that event, and the reason is the clock; the event also leaves a record (SYNC-31.2), whose uploader's device ID is `phone-a`

#### Scenario: every reason

- **WHEN** there is Lunch; five events uploaded with the device ID `phone-a` that this phone has not written, each changing Lunch, are applied in order: one whose amount is 3100 while the shares still add up to 3000; one whose title is an empty string; one whose currency is `XYZ`; one whose stamp is an hour later than its received time; and one whose stamp's device ID is `phone-b`
- **THEN** Brisbane has, in order, five changes not applied, whose reasons are the sum, the structure, the currency, the clock and the device; Lunch is the same as before

#### Scenario: uploaded by another device

- **WHEN** Taxi's first event uploaded by `phone-b` with an empty string as its title, and Taxi's first event uploaded by `phone-b` but with the stamp `T+62000/0/phone-a`, are applied
- **THEN** they leave two records, whose reasons are the structure and the device; there is no change not applied

#### Scenario: one that can be applied

- **WHEN** Dinner is added, and its own event is received
- **THEN** there is no change not applied, and the expense list still has Dinner

#### Scenario: received again

- **WHEN** Dinner is added, its own event is not applied, the same event is applied again as it is, and then the app is relaunched
- **THEN** Brisbane has only one change not applied

#### Scenario: another shared ledger

- **WHEN** Tokyo is a shared ledger too; Sushi is added in Tokyo, and its own event is not applied
- **THEN** Tokyo has one change not applied, and Brisbane has none

#### Scenario: downloaded during a sync

- **WHEN** Taylor's phone adds Dinner and then syncs; after the API has stored that event and before the upload's response reaches the phone, that event's received time on the API becomes an hour earlier than the milliseconds of its stamp, changed on the API by the test; after that, the upload's response arrives
- **THEN** this sync's download after the upload (SYNC-160.2) downloads it, and it is not applied because of the clock: Brisbane has one change not applied, and the expense list has no Dinner; after this there is no upload request, and none when syncing again either

### Requirement: SYNC-351.1 An event this phone uploaded that is not applied has what it changed rolled back to the received result

IF a received event is judged not applied (SYNC-31.2), and the uploader's device ID is this phone's device ID in this shared ledger, THEN the mobile app SHALL, in the same SQLite transaction that records it (SYNC-350.1), make the record it refers to the same as if this phone had not written this event: for each unit this event changes, when the stamp the local data records for it is this event's stamp, it is replaced with that unit's value and stamp without this event, that is, that unit after this record's received result has this phone's other events waiting to upload merged into it (SYNC-11.1), and when that calculation gives no such unit, this record does not have it; units recording another stamp do not change, so this phone's changes written later than it and other phones' changes later than it are all kept. When this record's tombstone was left by this event, the record likewise goes back to the state of the received result with the other events waiting to upload merged into it, its creation stamp included, and is no longer permanently deleted. When this event's ID is the ID of one of this phone's events waiting to upload, "this event's stamp" here means that waiting event's current stamp, which may differ from that of the copy on the API (SYNC-85.1, SYNC-92.2). The stored expenses, categories, groups, members and invites are the merged result after the rollback, the user IDs stored for members follow the roster after the rollback (SYNC-251.2), and open screens show the new data without a relaunch, as when another phone's events are applied (SYNC-29.3, SYNC-36.4, SYNC-39.2), also hiding an expense's Undo message when the rollback takes it out of the trash (SYNC-44.1); only expenses' last modified times (LEDGER-120.1) do not change because of the rollback; a record whose units have no longer all arrived appears on no screen. When this event is still an event waiting to upload, it SHALL no longer be one, and is not uploaded afterwards. When the own money change this phone records for that expense (SYNC-129.1) carries this event's stamp, it SHALL no longer be recorded, and that expense is no longer an overwritten expense. The latest stamp the phone has seen does not change; when nowhere in the local data records this event's stamp, no record is changed. When any one of the events given this time cannot be saved, neither the rollback nor what was recorded is kept (SYNC-28.3).

#### Scenario: the title changed

- **WHEN** there is Lunch, and Brisbane's screen is open; Lunch's title is changed to "Brunch", and its own event is not applied
- **THEN** without a relaunch, on Brisbane's screen and on the expense list the card is "Lunch", and the stored expense's title is "Lunch"; there are no events waiting to upload

#### Scenario: an event arriving in between

- **WHEN** there is Lunch; this phone changes the title to "Brunch" (`T+60000/0/phone-a`), after which an event of `phone-b` changing the title to "Late lunch" at `T+30000/0/phone-b` is applied, and the title is still "Brunch"; its own event is not applied
- **THEN** Lunch's title is "Late lunch", the same as on a phone that has never received that event of this phone

#### Scenario: a later change follows the received result

- **WHEN** next, the title is changed to "Noodles"
- **THEN** this event's stamp is `T+60000/1/phone-a`, and the version it is based on is `T+30000/0/phone-b`: the latest stamp the phone has seen has not gone back

#### Scenario: a later change of its own

- **WHEN** there is Lunch; the title is changed to "Brunch", then to "Late lunch"; the earlier event is made an own event that is not applied
- **THEN** the title is still "Late lunch", and the later event is still waiting to upload; when the later event is then made not applied too, the title is "Lunch"

#### Scenario: an earlier event of its own is still waiting to upload

- **WHEN** Dinner is added, then its title is changed to "Supper", and the two events are still waiting to upload; the event changing the title is made an own event that is not applied
- **THEN** the title is "Dinner", the expense list still has Dinner, and the event adding it is still waiting to upload: the received result does not have Dinner yet, and has it only once the waiting event adding it is merged in

#### Scenario: only the units it changed are rolled back

- **WHEN** there is Lunch; the title is changed to "Brunch", then the note to "Window seat"; the event changing the title is made an own event that is not applied
- **THEN** the title is "Lunch", the note is still "Window seat", and the event changing the note is still waiting to upload

#### Scenario: another phone's change later than it

- **WHEN** there is Lunch; the title is changed to "Brunch", after which an event of `phone-b` changing the title to "Late lunch" at `T+120000/0/phone-b` is applied; its own event is not applied
- **THEN** the title is still "Late lunch"

#### Scenario: the previous event of its own was received

- **WHEN** there is Lunch; the title is changed to "Brunch", and its own event is received; then the title is changed to "Late lunch", and its own event is not applied
- **THEN** the title is "Brunch"

#### Scenario: an added expense

- **WHEN** Dinner is added, and its own event is not applied; after that, Lunch's first event is applied
- **THEN** after it is not applied, neither the expense list, Brisbane's screen nor Brisbane's Deleted Expenses has Dinner, the stored expenses do not include it, and there are no events waiting to upload; after the apply, the expense list has only Lunch

#### Scenario: adding an expense, then moving it to the trash

- **WHEN** Dinner is added in Brisbane and then moved to the trash, and while the two events are still waiting to upload, the event adding Dinner is made an own event that is not applied
- **THEN** neither the expense list nor Brisbane's Deleted Expenses has Dinner. The record has only the unit whether it is in the trash left, its creation stamp is the same as that unit's stamp, and only the event moving it to the trash is still waiting to upload

#### Scenario: adding a category, then permanently deleting it

- **WHEN** Flights is added on Brisbane's Group Categories and then permanently deleted, and while the two events are still waiting to upload, the event adding Flights is made an own event that is not applied
- **THEN** Group Categories has no Flights. The record keeps only the stamp of the permanent deletion, its creation stamp also being taken from the event that permanently deletes it, and only that event is still waiting to upload

#### Scenario: moving to the trash

- **WHEN** there is Lunch; Lunch is moved to the trash, and its own event is not applied
- **THEN** the expense list has Lunch again, there is no Undo message, and Brisbane's Deleted Expenses shows only "No deleted expenses."

#### Scenario: amount

- **WHEN** there is Lunch; Lunch's amount is changed to "45.00", and its own event is not applied; after that, an event of `phone-b` at `T+120000/0/phone-b`, with `T+10000/0/phone-b` as the version it is based on, changing the money unit to 9000 USD (Casey paying 9000, the shares, in order, Taylor 4500, Casey 4500) is applied
- **THEN** after it is not applied, Lunch is 3000 USD, Casey paying 3000, the shares, in order, Taylor 1500, Casey 1500; after the apply, it is 9000 USD, and Lunch is not an expense that needs review

#### Scenario: a money change already overwritten

- **WHEN** you change Dinner's amount to 120.00, and afterwards another phone's 90.00 is applied, and Dinner needs review; the event changing it to 120.00 is made an own event that is not applied
- **THEN** Dinner is still 9000 USD, and is no longer an expense that needs review

#### Scenario: a waiting event's stamp differs from that of the copy on the API

- **WHEN** there is Lunch; the title is changed to "Brunch" (waiting to upload, `T+60000/0/phone-a`); an event is applied whose event ID is that event's, uploaded with the device ID `phone-a`, whose content is the same except that its stamp is `T+3660000/0/phone-a`, and whose received time is T+60000; it is not applied because of the clock
- **THEN** the title is "Lunch", and there are no events waiting to upload

#### Scenario: an imported snapshot

- **WHEN** Brisbane has Dinner, and the two phones have each synced; Taylor's phone changes the title to "Brunch" and syncs, then uploads a snapshot for Casey's phone; Casey's phone does not sync again, changes the title to "Supper" a minute later, and imports that snapshot, and the title is still "Supper"; Casey's phone's own event is not applied
- **THEN** on Casey's phone the title is "Brunch", and there are no events waiting to upload; after the two phones each sync again, Brisbane is exactly the same on them

#### Scenario: the last modified time

- **WHEN** there is Lunch, and Taxi, added by `phone-b` at `T+20000/0/phone-b`, has also been applied; Brisbane's screen's sort order is Recently Edited, and the cards, from top to bottom, are Taxi, Lunch; Lunch's title is changed to "Brunch", and the cards are Brunch, Taxi; its own event is not applied
- **THEN** the cards, from top to bottom, are Lunch, Taxi

#### Scenario: the group's name and members

- **WHEN** Brisbane is renamed "Brissie", and its own event is not applied; then the member "Dana" is added, and its own event is not applied
- **THEN** the group is still named "Brisbane", and Members has neither Dana nor the former member Dana

#### Scenario: a permanently deleted category

- **WHEN** on Brisbane's Group Categories, Shopping, which no expense uses, is removed, and Delete is chosen; its own event is not applied
- **THEN** Group Categories has Shopping again, in its original place among the nine default categories

#### Scenario: a "not a duplicate" record

- **WHEN** after Dinner is added, the first event of another phone's Supper is applied, "Not a Duplicate" is tapped on Supper's details screen, and Supper is no longer a possible duplicate; its own event is not applied
- **THEN** Supper is a possible duplicate again, with Dinner as the expense it may duplicate

#### Scenario: this phone does not record it

- **WHEN** there is Lunch; an event is applied that was uploaded with the device ID `phone-a`, whose stamp is `T+3660000/0/phone-a`, which changes Lunch's title to "Brunch", and whose received time is T+60000; this phone has not written it, and it is not applied because of the clock
- **THEN** Lunch's title is still "Lunch", and the events waiting to upload are the same as before; Brisbane has one change not applied

#### Scenario: saving fails partway

- **WHEN** there is Lunch; the title is changed to "Brunch"; while its own event, made an event that is not applied, is applied together with Taxi's first event, writing any one record fails, whichever it is
- **THEN** the local data is the same as before: the title is "Brunch", the event is still waiting to upload, there is no change not applied, and there is no Taxi either; after recovery, they are applied again, the title is "Lunch", and there is Taxi

#### Scenario: relaunching

- **WHEN** there is Lunch; the title is changed to "Brunch", its own event is not applied, and the app is relaunched
- **THEN** the card on the expense list is "Lunch"

### Requirement: SYNC-352.1 按掉沒有套用的變更

WHEN 使用者按掉一個沒有套用的變更（GROUPS-171.1），the mobile app SHALL 讓它不再是沒有套用的變更：不寫事件，不改任何紀錄，其他沒有套用的變更都不變，重新啟動 app 之後也不再出現；它的不套用的紀錄（SYNC-31.2）還留著，同一個事件 ID 再收到時不再記（SYNC-350.1）。

#### Scenario: 按掉

- **WHEN** 新增 Dinner，自己的事件不套用；在 Brisbane 的 Changes Not Applied 按「Dismiss」，再重新啟動 app
- **THEN** 按了之後 Brisbane 沒有沒有套用的變更，沒有待上傳的事件，不套用的紀錄還在；重新啟動之後也一樣

#### Scenario: 按掉之後再收到

- **WHEN** 接著把同一個事件原樣再套用一次
- **THEN** Brisbane 仍沒有沒有套用的變更

#### Scenario: 只按掉一個

- **WHEN** 依序新增 Dinner 和 Taxi，先讓新增 Taxi 的事件當成自己的事件不套用，再讓新增 Dinner 的；在 Changes Not Applied 按 Taxi 那一個的「Dismiss」
- **THEN** Brisbane 剩一個沒有套用的變更，是新增 Dinner 的那個事件

### Requirement: SYNC-389.3 收到的還款是這個群組的還款，顯示在畫面上、算進淨額

WHEN 手機 app 套用共同帳本收到的還款的事件（SYNC-28.3），或匯入的快照帶著還款（SYNC-124.2），the mobile app SHALL 照 SYNC-382.1 和 SYNC-383.1 把它合併，在同一個 SQLite transaction 裡替這個共同帳本存下這筆還款每個單位的值和時間戳記，或它的刪除紀錄，和別種紀錄一樣算進手機看過的最新時間戳記（SYNC-15.1）；這支手機的快照帶著它（SYNC-114.3），單位還沒到齊的和被永久刪除的也在內；不套用的事件照 SYNC-31.2 留下紀錄；同一個事件再收到，本機資料不變。三個單位到齊、沒有被永久刪除的還款，the mobile app SHALL 在同一個 transaction 裡讓這個群組存著的這筆還款（ledger）是合併的結果：ID 是紀錄的 ID，日期、金額和幣別是合併的結果的，還的人是付款的人，收的人是收款的人，在不在垃圾桶裡也照合併的結果；並讓開著的畫面不必重新啟動就照新的資料顯示：群組的畫面上還款的列（LEDGER-350.3）和你的淨額、Balances 和群組的卡片（groups 的 GROUPS-69.6、GROUPS-71.3、GROUPS-73.4、GROUPS-181.1）、還款的明細和唯讀明細（LEDGER-390.1）、Deleted Expenses（LEDGER-379.1），以及 Group actions 的小圓點和筆數（groups 的 GROUPS-175.3）。收到的還款和這支手機記下的一樣只算進淨額（LEDGER-353.2）：支出清單、清單上方的總額和 Insights 都和沒有它時一樣；還款也不掛可能重複的標記（SYNC-200.1 到 SYNC-204.1 只比支出），內容相同的兩筆還款就是兩筆。

剛到齊的還款算是這時記下的，它在同一天裡的位置照這個先後（LEDGER-350.3），之後的修改不改變它是什麼時候記下的。還款的最後修改時間照支出的規則（LEDGER-120.1）：套用的事件讓它的單位到齊，或改了存著的這筆還款時，是那個事件的時間戳記的毫秒，比原本記著的早時不改；同一個事件再收到不改。「在不在垃圾桶裡」從否變成是，算是這時移到垃圾桶：它的列離開群組的畫面，它不再算進任何人的淨額（GROUPS-75.3），排到這個群組的 Deleted Expenses 的最上面，沒有 Undo 提示；從是變成否就離開 Deleted Expenses，回到群組的畫面的排序裡該在的位置，又算進淨額。套用的事件把一筆還款從垃圾桶還原，或把它永久刪除，而這支手機上這一筆的 Undo 提示（LEDGER-378.1）還在時，SHALL 立刻收起這個提示，和 SYNC-44.1 對支出一樣。單位還沒到齊、這個群組也沒有存著的還款，也就是只收到一部分的還款，不出現在任何畫面，也不算進任何金額。這個群組存著、紀錄還缺單位的還款（SYNC-427.2）不一樣：它是這支手機上本來就有的還款，照樣顯示、照樣算進淨額，不因為紀錄缺單位而刪掉；套用的事件讓它的紀錄有了某個單位，或改了紀錄已經有的單位時，存著的這筆還款的那個單位照合併的結果，紀錄還沒有的單位留著存著的值，畫面和上面一樣跟著改。付款的人或收款的人既不是這個群組的成員、也不是前成員的還款照樣套用、照樣算進淨額（ADR-0058），畫面怎麼顯示它見 LEDGER-389.1 和 groups 的 GROUPS-196.1。

WHEN 套用永久刪除共同帳本還款的事件，the mobile app SHALL 把存著的這筆還款從本機資料刪掉，只留下刪除紀錄：它不再出現在任何畫面，垃圾桶裡的也一樣，不算進任何金額，開著的明細只顯示「Repayment not found.」（LEDGER-370.1）；之後不管再套用這筆還款的什麼事件，或它的第一個事件比刪除晚到，它都不出現。

IF 還款的 ID，在本機資料裡是別的群組的還款的 ID：別的共同帳本記著的還款的紀錄，或別的群組存著的還款（LEDGER-354.4），那個群組是不是共同帳本、是不是唯讀副本都一樣，THEN the mobile app SHALL 不改那一筆，也不在這個共同帳本存下它，排在它後面的事件和快照的其他紀錄照常套用（SYNC-32.1、SYNC-128.3）。

WHEN 原本沒有這個群組的手機匯入快照（SYNC-125.4），the mobile app SHALL 讓快照裡三個單位到齊的還款是這個群組的還款，在垃圾桶裡的在垃圾桶裡：同一天的還款和支出，建立的時間戳記比較晚的算是後存下的；垃圾桶裡的還款和支出，「在不在垃圾桶裡」的時間戳記比較晚的算是後移入的；還款的最後修改時間是它的三個單位裡最晚的時間戳記的毫秒；垃圾桶裡的還款都算這支手機看過（GROUPS-175.3）。已經有這個共同帳本的手機匯入快照時（SYNC-127.3），存著的還款是合併的結果，畫面和上面套用事件時一樣。

#### Scenario: 套用還款的第一個事件

- **WHEN** 有 Dinner，套用別支手機的還款的第一個事件
- **THEN** 沒有不套用的紀錄；這支手機的快照有這筆還款，三個單位的值是它的日期、金額那一組和不在垃圾桶裡，時間戳記和建立的時間戳記都是 `T+120000/0/phone-b`，不是群組變成共同帳本時就有的紀錄；Brisbane 存著一筆還款，ID 是這筆紀錄的 ID，日期 `2026-10-30`，5000 USD，還的人是 Taylor，收的人是 Casey，不在垃圾桶裡

#### Scenario: 顯示在群組的畫面，算進淨額

- **WHEN** 有 Dinner，Brisbane 的畫面開著，套用別支手機的還款的第一個事件
- **THEN** 不必重新打開，Brisbane 的畫面有還款的列「You paid Casey」「$50.00」「Repayment」，你的淨額從「You owe: $33.34」變成「You're owed: $16.66」；Balances 是「Taylor (You)」「Is Owed $16.66」「Paid $0.00 · Share $33.34」「Repaid $50.00 · Received $0.00」、「Casey」「Is Owed $16.68」「Paid $100.01 · Share $33.33」「Repaid $0.00 · Received $50.00」、「Blake」「Owes $33.34」「Paid $0.00 · Share $33.34」

#### Scenario: 只算進淨額

- **WHEN** 有 Dinner，套用別支手機的還款的第一個事件
- **THEN** 支出清單只有 Dinner，清單上方的總額是「$33.34」，Insights 的總額也是「$33.34」；Brisbane 的畫面上清單上方的總額是「$100.01」，沒有掛著標記的筆數；存著的支出和之前一樣

#### Scenario: 每個人都結清

- **WHEN** 有 Dinner，套用 `phone-b` 記的兩筆還款的第一個事件：Taylor 還 Casey 3334 USD，和 Blake 還 Casey 3334 USD
- **THEN** Brisbane 的畫面上你的淨額是「Settled up」；Balances 最上面是「Everyone is settled up」，每一列都是「Settled up」

#### Scenario: 之後的修改

- **WHEN** 有 Dinner，套用別支手機的還款的第一個事件之後，這支手機在 T+240000 新增和 Dinner 一樣的 Lunch；手機的時鐘是 T+600000 時，再套用 `T+180000/0/phone-b` 把還款的金額改成 6000 的事件
- **THEN** 這支手機的快照裡，這筆還款的金額那一組是 6000 USD、時間戳記 `T+180000/0/phone-b`，日期的時間戳記仍是 `T+120000/0/phone-b`；它的列是「$60.00」，你的淨額是「You owe: $6.68」；它在同一天裡仍排在 Dinner 之後、Lunch 之前存下的位置；它的最後修改時間是 T+180000，所以照 Recently Edited 排，它仍在 Lunch 後面

#### Scenario: 比這支手機的修改早的事件

- **WHEN** 有 Dinner，套用別支手機的還款的第一個事件之後，這支手機在 T+240000 新增 Lunch，手機的時鐘是 T+600000 時把還款的金額改成 60.00；再套用 `T+180000/0/phone-b` 只把它的日期改成 `2026-10-29` 的事件
- **THEN** 存著的還款的日期是 `2026-10-29`，金額仍是 6000 USD；它的最後修改時間仍是 T+600000，照 Recently Edited 排，它仍在 Lunch 前面

#### Scenario: 別支手機刪除和還原

- **WHEN** 有 Dinner，套用別支手機的還款的第一個事件之後，套用 `T+150000/0/phone-b` 把它移到垃圾桶的事件，再套用 `T+180000/0/phone-b` 把它還原的事件
- **THEN** 套用第一個之後，Brisbane 的畫面沒有它的列，你的淨額是「You owe: $33.34」，沒有 Undo 提示，Brisbane 的 Deleted Expenses 最上面是它的列；套用第二個之後，它的列回到 Brisbane 的畫面，你的淨額是「You're owed: $16.66」，Deleted Expenses 只顯示「No deleted expenses.」

#### Scenario: 修改比第一個事件先到

- **WHEN** 有 Dinner，先套用 `T+180000/0/phone-b` 把還款的金額改成 6000 的事件，再套用它的第一個事件
- **THEN** 套用第一個之後，快照裡這筆還款只有金額那一組一個單位，Brisbane 沒有存著它，畫面沒有它的列，你的淨額是「You owe: $33.34」；兩個都套用之後三個單位都在，金額那一組是 6000 USD，它的列是「$60.00」，你的淨額是「You're owed: $26.66」

#### Scenario: 這支手機存著、紀錄還缺單位的還款

- **WHEN** 有 Dinner，Brisbane 存著一筆只記在這支手機上的還款：Taylor 還 Casey 50.00 USD，日期 `2026-10-30`；套用 `T+180000/0/phone-b` 把這個 ID 的還款的金額那一組改成 6000 USD、付款的人 Taylor、收款的人 Casey 的事件
- **THEN** Brisbane 仍存著這筆還款，是 6000 USD，日期仍是 `2026-10-30`，不在垃圾桶裡；它的列是「$60.00」，你的淨額是「You're owed: $26.66」；這支手機的快照裡它只有金額那一組一個單位

#### Scenario: 永久刪除

- **WHEN** 套用別支手機的還款的第一個事件，打開它的明細，再套用 `T+180000/0/phone-b` 永久刪除它的事件，之後再套用把它的金額改成 6000 的事件
- **THEN** 明細只顯示「Repayment not found.」；這支手機的快照裡，這筆還款只有 `T+180000/0/phone-b` 的刪除紀錄，沒有任何單位；Brisbane 沒有存著它，群組的畫面和 Deleted Expenses 都沒有它的列

#### Scenario: 這支手機的 Undo 提示還在

- **WHEN** 這支手機記下 Taylor 的還款之後刪除它，Undo 提示還在時，套用 `T+180000/0/phone-b` 把它還原的事件，或永久刪除它的事件
- **THEN** Undo 提示立刻收起；還原的那一筆回到 Brisbane 的畫面

#### Scenario: 不套用的還款

- **WHEN** 一起套用付款的人和收款的人都是 Taylor 的還款、幣別是 `XYZ` 的還款，和時間戳記比收到時間晚一小時的還款，各有自己的 ID；最後是 Lunch 的第一個事件
- **THEN** 依序留下三筆不套用的紀錄，原因是結構、幣別、時鐘；這支手機的快照沒有這三筆還款，Brisbane 沒有存著還款；Lunch 套用了

#### Scenario: 再收到一次

- **WHEN** 套用別支手機的還款的第一個事件和改它金額的事件之後，把這兩個事件原樣再套用一次，再以相反的順序套用一次
- **THEN** 本機資料和第一次套用之後一樣，還款的最後修改時間也一樣

#### Scenario: 接著的變更的時間戳記

- **WHEN** 校正後的時間是 T+60000，套用時間戳記是 `T+360000/0/phone-b` 的還款的第一個事件，再新增 Dinner
- **THEN** Dinner 的事件的時間戳記是 `T+360000/1/phone-a`

#### Scenario: 重新啟動

- **WHEN** 套用別支手機的還款的第一個事件之後重新啟動 app
- **THEN** 這支手機的快照仍有這筆還款，內容不變；Brisbane 的畫面仍有它的列

#### Scenario: 付款的人不是成員

- **WHEN** 有 Dinner，套用一筆還款的第一個事件：5000 USD，收款的人是 Casey，付款的人是 `c0000000-0000-4000-8000-0000000000c9`，Brisbane 沒有這個 ID 的成員或前成員
- **THEN** 沒有不套用的紀錄；Brisbane 存著這筆還款，還的人是那個 ID；Casey 在 Balances 是「Is Owed $16.68」

#### Scenario: 內容相同的兩筆還款

- **WHEN** 有 Dinner，套用兩筆 ID 不同、日期、金額那一組都和別支手機的還款相同的還款的第一個事件
- **THEN** Brisbane 的畫面有兩列「You paid Casey」，都沒有可能重複的標記，畫面沒有掛著標記的筆數；你的淨額是「You're owed: $66.66」

#### Scenario: 別的共同帳本的還款

- **WHEN** Tokyo 也是共同帳本，在 Tokyo 套用過別支手機的還款的第一個事件；之後在 Brisbane 套用 ID 相同的還款的第一個事件、改它金額的事件和永久刪除它的事件，最後是 Lunch 的第一個事件
- **THEN** Tokyo 的快照裡那筆還款和之前一樣，Tokyo 存著的還款也一樣；Brisbane 的快照沒有這筆還款，也沒有它的刪除紀錄，Brisbane 沒有存著還款；Lunch 套用了

#### Scenario: 這支手機在別的群組記下的還款

- **WHEN** Tokyo 有 Taylor 付、Taylor 和 Casey 平分的 60.00 USD 的支出，這支手機在 Tokyo 記下 Casey 還 Taylor 20.00 USD，Tokyo 不是共同帳本，或也是共同帳本；之後在 Brisbane 套用 ID 和它相同的還款的第一個事件，再套用 Lunch 的第一個事件
- **THEN** Tokyo 的那筆還款和之前一樣，仍是 20.00 USD，Tokyo 的畫面仍有它的列；Brisbane 的快照沒有這個 ID 的紀錄，Brisbane 的畫面沒有還款的列；Lunch 套用了

#### Scenario: 快照裡別的共同帳本的還款

- **WHEN** 新手機的 Osaka 是共同帳本，有一筆 5000 USD 的還款；Brisbane 有一筆 ID 相同、6000 USD、時間戳記比較晚的還款，Taylor 的手機替新手機上傳的快照帶著它，新手機匯入
- **THEN** 匯入成功，新手機有 Brisbane 和 Dinner；本機資料裡 Osaka 的那筆還款和之前一樣，Brisbane 沒有存下這筆還款，新手機替 Brisbane 產生的快照沒有它

#### Scenario: 經由快照

- **WHEN** Casey 的手機上傳了一筆還款的第一個事件，Taylor 的手機同步之後替新手機上傳快照，新手機匯入它，再替 Taylor 的手機上傳自己的快照
- **THEN** Taylor 的手機沒有不套用的紀錄；它的快照有這筆還款，三個單位的值、時間戳記和建立的時間戳記都是那個事件的；新手機匯入成功，它的快照裡這筆還款一模一樣；兩支手機的 Brisbane 都存著這筆還款，內容相同，存著的支出都沒有因為它而多一筆

#### Scenario: 新手機匯入垃圾桶裡的還款

- **WHEN** Brisbane 有別支手機的還款，和另一筆 `T+150000/0/phone-b` 移到垃圾桶的還款；Taylor 的手機替新手機上傳快照，新手機匯入
- **THEN** 新手機的 Brisbane 存著這兩筆還款，ID、內容都和 Taylor 的手機的一樣：別支手機的還款不在垃圾桶裡，另一筆在垃圾桶裡

### Requirement: SYNC-390.3 收到的店家存進支出，照常顯示

WHEN 手機 app 套用帶著支出的店家這個單位的事件（SYNC-28.3），或匯入的快照裡支出帶著它（SYNC-124.2），the mobile app SHALL 照 SYNC-386.1 和 SYNC-387.1 合併，替這筆支出存下這個單位的值和時間戳記，值是沒有店家時也一樣，這支手機的快照帶著它（SYNC-114.3）。其他六個單位到齊的支出，合併讓這個單位換了值時，存著的這筆支出的店家就是那個值：值是店家時，存著的店名、地址和位置都是它的，原本存著的地址和位置不留；值是沒有店家時，存著的支出沒有店家；只有這筆支出留著時間戳記時（SYNC-411.1）例外，紀錄照常合併，存著的店家和最後修改時間不因收到的店家而變，由 SYNC-411.1 在同步上傳之前決定。存著的店家已經是那個值時，也就是店名、地址和位置都相同，存著的支出和最後修改時間都不變，紀錄照常存下這個單位：紀錄還沒有這個單位的支出，收到的店家和它存著的相同，或它沒有店家而收到的是沒有店家時，就是這樣，沒有寫入這筆支出（LEDGER-120.1）。存著的店家換了，算改了存著的這筆支出（SYNC-29.3）：開著的畫面不必重新啟動就照新的資料顯示，明細有或沒有店家的卡片（ledger 的 LEDGER-263.1、LEDGER-276.1），之後打開的 Edit Expense 的 Store 列（LEDGER-252.2、LEDGER-273.1）和最近用過的店家（LEDGER-253.3）也照它，iOS 和 Android 都一樣；最後修改時間照 LEDGER-120.1，是那個事件的時間戳記的毫秒，比原本記著的早時不改；已經有這筆支出的手機匯入的快照只換了店家時（SYNC-127.3）也一樣，用的是快照裡這個單位的時間戳記的毫秒；原本沒有這個群組的手機匯入時照 SYNC-125.4。合併沒有讓這個單位換值時，例如事件的時間戳記比紀錄裡的早，或事件沒有帶店家，存著的店家、最後修改時間和這筆支出在每個畫面上的位置都不因為它而變。店家換掉時沒有被蓋掉的比較，也不掛標記（SYNC-386.1）：這支手機選的店家被別支手機比較晚的店家換掉，或被比較晚的「沒有店家」拿掉，都沒有提示。只有店家這個單位的支出不出現在任何畫面；之後其他六個單位到齊，它存著的店家就是這個單位的值。IF 這支手機上傳的、帶著店家的事件不套用，THEN the mobile app SHALL 照 SYNC-351.1 把店家這個單位退回成收到的結果，存著的店家跟著是退回之後的值，那樣算出來沒有這個單位時，存著的支出沒有店家。

#### Scenario: 別支手機新增有店家的支出

- **WHEN** 套用另外帶著店家 Starbucks 的 Lunch 的第一個事件
- **THEN** 沒有不套用的紀錄；Brisbane 的畫面有 Lunch 的卡片，是「Lunch」、「$30.00」、「Food & Dining」、「Paid by Casey」；Lunch 的明細有店家的卡片，是「Store」、「Starbucks Taipei 101 ›」和它的地址，按連結打開 `https://maps.apple.com/?q=Starbucks%20Taipei%20101&ll=25.033964,121.564468`；這支手機的快照裡，Lunch 有七個單位，店家是 Starbucks、時間戳記是那個事件的

#### Scenario: 只改店家的事件

- **WHEN** 有依序新增的 Dinner 和 Taxi，Brisbane 的畫面的排序是 Recently Edited；套用 `T+120000/0/phone-b` 只把 Dinner 的店家改成 Night market stall 的事件
- **THEN** 存著的 Dinner 的店家是 Night market stall，沒有地址和位置，最後修改時間是 T+120000；卡片由上而下是 Dinner、Taxi；這支手機的快照裡，Dinner 的店家是 Night market stall、時間戳記 `T+120000/0/phone-b`，其他六個單位不變

#### Scenario: 換掉這支手機選的店家

- **WHEN** 新增 Dinner 時選了店家 Starbucks；套用 `T+120000/0/phone-b` 把 Dinner 的店家改成 Night market stall 的事件
- **THEN** 存著的 Dinner 的店家只有店名「Night market stall」，沒有 Starbucks 的地址和位置；Dinner 的明細是「Night market stall ›」，沒有地址；沒有提示，Dinner 沒有掛標記

#### Scenario: 比較早的事件

- **WHEN** 新增 Dinner 時選了店家 Starbucks，所以店家這個單位的時間戳記是 `T+60000/0/phone-a`；套用 `T+30000/0/phone-b` 把 Dinner 的店家改成 Night market stall 的事件
- **THEN** 存著的 Dinner 的店家仍是 Starbucks，連同地址和位置；它的最後修改時間和套用之前一樣

#### Scenario: 別支手機拿掉店家

- **WHEN** 新增 Dinner 時選了店家 Starbucks；套用 `T+120000/0/phone-b` 把 Dinner 的店家改成沒有店家的事件
- **THEN** Dinner 的明細沒有店家的卡片，存著的 Dinner 沒有店名、地址和位置；這支手機的快照裡，Dinner 的店家是沒有店家、時間戳記 `T+120000/0/phone-b`

#### Scenario: 紀錄還沒有店家這個單位時收到「沒有店家」

- **WHEN** 這支手機存著的 Dinner 的店家是 Starbucks，沒有留著時間戳記，它的紀錄沒有店家這個單位（SYNC-411.1）；套用 `T+120000/0/phone-b` 只把 Dinner 的店家改成沒有店家的事件，或改成 Night market stall 的事件
- **THEN** 套用之後，不必等下一次同步，存著的 Dinner 就沒有店家，明細沒有店家的卡片，最後修改時間是 T+120000；後一種存著的店家是 Night market stall，沒有 Starbucks 的地址和位置

#### Scenario: 收到的店家和存著的相同

- **WHEN** 有依序新增的 Dinner 和 Taxi，Brisbane 的畫面的排序是 Recently Edited；Dinner 的紀錄沒有店家這個單位，存著的 Dinner 也沒有店家，套用 `T+120000/0/phone-b` 只把 Dinner 的店家改成沒有店家的事件；或存著的 Dinner 的店家是 Starbucks，連同地址和位置，沒有留著時間戳記，套用的事件把店家改成同一個 Starbucks
- **THEN** 這支手機的快照裡，Dinner 的店家是那個值、時間戳記 `T+120000/0/phone-b`；存著的 Dinner 和它的最後修改時間都和套用之前一樣，卡片由上而下仍是 Taxi、Dinner

#### Scenario: 收到同名、地址或位置不同的店家

- **WHEN** 同上，存著的 Dinner 的店家是 Starbucks，連同地址和位置，沒有留著時間戳記，套用的事件把店家改成同名、地址不同的 Starbucks；或同名、地址相同、位置不同的 Starbucks
- **THEN** 這支手機的快照裡，Dinner 的店家是事件的值、時間戳記 `T+120000/0/phone-b`；存著的 Dinner 的店家換成它，連同地址和位置，最後修改時間是 T+120000；卡片由上而下是 Dinner、Taxi

#### Scenario: Edit Expense 和最近用過的店家

- **WHEN** 套用 `T+120000/0/phone-b` 把 Dinner 的店家改成 Starbucks 的事件之後，打開 Dinner 的 Edit Expense；再打開 New Expense 按 Store 列
- **THEN** Edit Expense 的 Store 列是「Store, Starbucks Taipei 101」，下面是它的地址；New Expense 的選單有「Starbucks Taipei 101」

#### Scenario: 明細開著時

- **WHEN** Dinner 的明細開著，沒有店家；套用 `T+120000/0/phone-b` 把 Dinner 的店家改成 Starbucks 的事件
- **THEN** 不必重新打開，明細就有「Store」和「Starbucks Taipei 101 ›」

#### Scenario: 只有店家的支出

- **WHEN** 手機還沒有 Lunch，套用 `T+120000/0/phone-b` 只把它的店家改成 Starbucks 的事件
- **THEN** 存著的支出沒有它，Brisbane 的畫面沒有卡片；再套用 Lunch 不帶店家的第一個事件，就有 Lunch 的卡片，存著的 Lunch 的店家是 Starbucks

#### Scenario: 不合規定的店家

- **WHEN** 新增 Dinner 時選了店家 Night market stall；套用 `T+120000/0/phone-b` 把 Dinner 的店家改成緯度是 91 的店家的事件
- **THEN** 留下一筆不套用的紀錄，原因是結構；存著的 Dinner 的店家仍是 Night market stall，這支手機的快照裡店家這個單位的時間戳記仍是 `T+60000/0/phone-a`

#### Scenario: 自己的店家事件不套用

- **WHEN** 新增沒有店家的 Dinner，自己的事件收到了；在 Edit Expense 只選了店家 Starbucks 按 Save，自己的事件不套用
- **THEN** 存著的 Dinner 沒有店家，明細沒有店家的卡片；這支手機的快照裡 Dinner 沒有店家這個單位；Brisbane 有一個沒有套用的變更

#### Scenario: 自己的店家事件不套用，退回成別支手機的店家

- **WHEN** 新增 Dinner，自己的事件收到了；套用 `T+120000/0/phone-b` 把 Dinner 的店家改成 Night market stall 的事件；在 Edit Expense 把店家換成 Starbucks 按 Save，自己的事件不套用
- **THEN** 存著的 Dinner 的店家是 Night market stall，沒有地址和位置；這支手機的快照裡，Dinner 的店家是 Night market stall、時間戳記 `T+120000/0/phone-b`

#### Scenario: 快照只換了店家

- **WHEN** Taylor 的手機和 Casey 的手機都有 Dinner，最後修改時間是 T；一個在 T+180000 把 Dinner 的店家改成 Starbucks 的事件，Taylor 的手機套用了，Casey 的手機還沒有；Taylor 的手機替 Casey 的手機上傳快照，Casey 的手機匯入
- **THEN** Casey 的手機存著的 Dinner 的店家是 Starbucks，連同地址和位置，最後修改時間是 T+180000；其他地方和匯入之前一樣；它的快照裡 Dinner 的店家是 Starbucks、時間戳記是那個事件的

#### Scenario: 經由快照

- **WHEN** Casey 的手機上傳了把 Dinner 的店家改成 Starbucks 的事件，Taylor 的手機同步之後替新手機上傳快照，新手機匯入它，再替 Taylor 的手機上傳自己的快照
- **THEN** 兩份快照裡，Dinner 的店家都是 Starbucks、時間戳記是那個事件的；Taylor 的手機和新手機存著的 Dinner 的店家都是 Starbucks，連同地址和位置

### Requirement: SYNC-411.1 還沒送出的店家，同步時在上傳之前寫成事件

支出的店家還不同步的 app 不把共同帳本的支出的店家寫進事件，只把它存在這支手機，並替這筆支出留著改了店家的最後一次存檔的時間戳記，拿掉店家的存檔也算；下面說一筆支出留著的時間戳記就是它。那次存檔也寫了事件時，留著的和那個事件的時間戳記相同；群組變成共同帳本之前記下的店家沒有留著時間戳記。那個 app 收到的店家只存在紀錄裡，不改存著的支出。這樣的狀態也來自那個 app 的匯出檔（backup）和重新加入時留下來的（sharing 的 SHARING-289.6）。留著的不是合 SYNC-4.5 規定的時間戳記時，也就是毫秒和計數器不是 0 到 9,007,199,254,740,991 之間的整數，或裝置 ID 不是一個以上的 ASCII 可見字元，例如被改過的匯出檔帶來的，當作沒有留著。這個 app 不留新的時間戳記：一次存檔把這筆支出的店家寫進事件時（SYNC-23.5），這筆支出就不再留著時間戳記。WHILE 一筆支出留著時間戳記，the mobile app SHALL 把收到的店家照常併進它的紀錄（SYNC-390.3），但不改存著的店家和最後修改時間：存著的店家由下面這一步決定。

WHEN 手機 app 同步一個共同帳本（SYNC-68.3），the mobile app SHALL 在這次同步上傳之前的那次下載做完之後，在同一個 SQLite transaction 裡，依支出的 ID 從小到大（SYNC-1.1 比裝置 ID 的比法），替這個共同帳本的每一筆支出做下面的事，垃圾桶裡的支出也一樣。

留著時間戳記的支出：先決定時間戳記，是留著的那一個，只是它的裝置 ID 不是這支手機在這個共同帳本的裝置 ID 時，例如換機或重新加入之後（sharing），毫秒和計數器不變，裝置 ID 換成這支手機的。再把「在這個時間戳記把店家改成存著的店家」當成一個事件，存著的支出沒有店家時是「改成沒有店家」，照 SYNC-386.1 和 SYNC-387.1 和這筆支出的紀錄比先後。紀錄沒有店家這個單位，或這個單位的時間戳記比它早時，the mobile app SHALL 把它併進紀錄，並寫一個待上傳的事件（SYNC-21.1）：只帶店家這個單位，值是存著的店名、地址和位置，或沒有店家，寫法和 SYNC-23.5 一樣，不帶根據的版本，時間戳記就是上面決定的那一個，不另外取，手機看過的最新時間戳記照 SYNC-15.1；存著的支出和它的最後修改時間都不變。這個單位原本的值和存著的相同時也寫：留著的時間戳記比較晚，是這支手機後來又存了一次同一個店家，那是比較晚的一次修改，別支手機在兩者之間改的店家要輸給它。紀錄裡這個單位的時間戳記不比它早時，不寫事件，紀錄不變，存著的店家換成這個單位的值，值是沒有店家時存著的支出沒有店家；存著的店家因此換了時，最後修改時間照 SYNC-390.3 用這個單位的時間戳記的毫秒。兩種結果之後，這筆支出都不再留著時間戳記。所以那個 app 上拿掉的店家和選的店家一樣，連同它的時間戳記送出，比較晚的修改留下：比較晚的「沒有店家」拿掉別支手機比較早的店家，比較早的輸給它。

沒有留著時間戳記的支出：紀錄有店家這個單位時，存著的店家就是這個單位的值，存著的不同時換成它，最後修改時間照 SYNC-390.3；那個 app 收到的店家就這樣顯示出來，群組變成共同帳本之前記下的店家，比不過別支手機之後送來的店家或「沒有店家」。紀錄沒有這個單位、存著的支出有店家時，取一個新的時間戳記（SYNC-2.1），照上面併進紀錄、寫事件。紀錄沒有這個單位、存著的支出也沒有店家時，不做任何事，不替它記下這個單位。

IF 要寫的事件的大小超過 65,536 bytes（SYNC-27.2），THEN the mobile app SHALL 不寫這個事件，不改這筆支出的紀錄、存著的店家和留著的時間戳記，也不跳出提示框，其他支出照常處理。這個店家就只在這支手機上，別支手機看不到它；之後每次同步照上面再做一次，結果相同。它留到使用者在 Edit Expense 換掉它，或別支手機的店家換掉它為止：留著時間戳記的，要到紀錄裡這個單位的時間戳記不比留著的早；沒有留著的，紀錄一有這個單位就換成那個值，不論它的時間戳記（SYNC-390.3）。

做完之後，除了太大的那些，這個共同帳本沒有支出留著時間戳記，六個單位到齊的支出存著的店家都是紀錄裡這個單位的值，所以同一次修改只寫一次事件，之後的同步不再寫；寫下的事件照 SYNC-84.1 檢查之後，在這一次同步上傳。這裡寫的事件，時間戳記可以和這支手機另一個事件的相同，也就是那個 app 的那次存檔寫的事件，它可能已經上傳，也可能還待上傳。兩個事件改的單位不同，各自合併（SYNC-386.1）。SYNC-85.1 和 SYNC-96.1 替待上傳的事件換時間戳記、SYNC-351.1 退回不套用的事件時，仍是一個事件一個事件地做：跟著換或退回的，只有那個事件自己改的單位，和別的待上傳事件裡替那些單位記著的根據的版本。所以店家這個單位的時間戳記跟著這裡寫的事件，其他單位的跟著那次存檔的事件，兩個事件都要換時各得各的新時間戳記，每支手機的紀錄仍然相同（SYNC-91.1）。只換這裡寫的事件時，那次存檔的事件改的單位仍記著原本的時間戳記，它是留下的時間戳記（SYNC-85.1）：新的時間戳記比它晚，換完之後手機看過的最新時間戳記也不比它早，所以之後的修改仍比那次存檔晚。

其中任何一筆存不進去就都不留下，這次同步到此結束，不再送出請求；下一次同步從頭再做。下載做完是一頁一頁讀到最後（SYNC-69.2），中間沒有停下。這次同步的下載沒有做完時，例如沒有網路、API 說這支手機不是成員（SYNC-300.1），或下載停在這支手機沒有鑰匙的鑰匙世代的事件（SYNC-73.1）或不認得格式版本的事件（SYNC-74.1），這一步還沒有做，這次同步不寫店家的事件：停下的地方之後可能有別支手機比較晚的店家，群組變成共同帳本之前記下的店家要等到下載讀到最後才寫成事件，那時它輸給那個店家。被移除而還不知道的手機，還沒送出的店家不會變成待上傳的事件，重新加入時照 SHARING-289.6 留下。唯讀副本不同步，也不寫事件（SYNC-302.1），所以它存著的店家和留著的時間戳記都不變。

情境沿用手機 app 的情境。「只記在這支手機上的 Starbucks，留著 X」是：這支手機存著的 Dinner 的店家是 Starbucks，連同地址和位置，這筆支出留著時間戳記 X，而它的紀錄沒有店家這個單位，除非另外說明。

#### Scenario: 留著時間戳記的店家

- **WHEN** Dinner 有只記在這支手機上的 Starbucks，留著 `T+60000/3/phone-a`；校正後的時間是 T+600000，同步 Brisbane
- **THEN** 下載之後、上傳之前寫出一個事件：只帶店家，值是 Starbucks，連同地址和位置，沒有根據的版本，時間戳記是 `T+60000/3/phone-a`；它在這一次同步上傳；這支手機的快照裡，Dinner 的店家是 Starbucks、時間戳記 `T+60000/3/phone-a`；存著的 Dinner 和它的最後修改時間都不變

#### Scenario: 別支手機收到

- **WHEN** Taylor 的手機的 Dinner 有只記在這支手機上的 Starbucks，Casey 的手機也有 Dinner、沒有店家；Taylor 的手機同步，Casey 的手機再同步
- **THEN** Casey 的手機存著的 Dinner 的店家是 Starbucks，連同地址和位置；兩支手機都沒有不套用的紀錄

#### Scenario: 沒有留著時間戳記的店家

- **WHEN** Dinner 存著店家 Night market stall，沒有留著時間戳記，它的紀錄沒有店家這個單位；這支手機看過的最新時間戳記是 `T+60000/4/phone-a`，校正後的時間是 T+600000，同步 Brisbane
- **THEN** 寫出的事件只帶店家 Night market stall，時間戳記是 `T+600000/0/phone-a`

#### Scenario: 沒有留著時間戳記的店家，紀錄裡有別支手機的店家

- **WHEN** Dinner 存著店家 Starbucks，沒有留著時間戳記，它的紀錄裡店家是 Night market stall、時間戳記 `T+120000/0/phone-b`；或這支手機同步時才下載到那個事件
- **THEN** 都沒有寫出事件；存著的 Dinner 的店家是 Night market stall，沒有地址和位置，最後修改時間是 T+120000

#### Scenario: 留著的不是時間戳記

- **WHEN** Dinner 存著店家 Starbucks，留著的是「not a stamp」；或是毫秒為 −1 的時間戳記；或是沒有裝置 ID 的時間戳記；校正後的時間是 T+600000，同步 Brisbane
- **THEN** 同步照常做完；寫出的事件只帶店家 Starbucks，時間戳記是新取的 `T+600000/0/phone-a`

#### Scenario: 留著的時間戳記寫的是別的裝置

- **WHEN** 這支手機在 Brisbane 的裝置 ID 是 `phone-a`；Dinner 有只記在這支手機上的 Starbucks，留著 `T+60000/3/phone-old`；同步 Brisbane
- **THEN** 寫出的事件的時間戳記是 `T+60000/3/phone-a`；別支手機下載到它時可以套用，原因不是裝置

#### Scenario: 兩支手機各記了不同的店家

- **WHEN** Taylor 的手機的 Dinner 有只記在這支手機上的 Starbucks，留著的時間戳記的毫秒是 T+60000；Casey 的手機的同一筆 Dinner 有只記在這支手機上的 Night market stall，留著的時間戳記的毫秒是 T+120000；兩支手機輪流同步到沒有新的事件，不管哪一支先同步
- **THEN** 兩支手機存著的 Dinner 的店家都是 Night market stall，都沒有 Starbucks 的地址和位置；兩支手機的快照裡這個單位的時間戳記相同

#### Scenario: 紀錄裡別支手機的店家比較晚

- **WHEN** Dinner 的紀錄裡店家是 Night market stall、時間戳記 `T+120000/0/phone-b`，這支手機存著的卻是 Starbucks，留著 `T+60000/3/phone-a`；同步 Brisbane
- **THEN** 沒有寫出事件；存著的 Dinner 的店家是 Night market stall，沒有地址和位置，最後修改時間是 T+120000；紀錄不變

#### Scenario: 紀錄裡別支手機的店家比較早

- **WHEN** Dinner 的紀錄裡店家是 Night market stall、時間戳記 `T+30000/0/phone-b`，這支手機存著的是 Starbucks，留著 `T+60000/3/phone-a`；同步 Brisbane
- **THEN** 寫出只帶店家 Starbucks、時間戳記 `T+60000/3/phone-a` 的事件；存著的 Dinner 的店家仍是 Starbucks；這支手機的快照裡，Dinner 的店家是 Starbucks、時間戳記 `T+60000/3/phone-a`

#### Scenario: 留著時間戳記時下載到別支手機的店家

- **WHEN** Dinner 有只記在這支手機上的 Starbucks，留著 `T+60000/3/phone-a`；這次同步下載到 `T+30000/0/phone-b` 把 Dinner 的店家改成 Night market stall 的事件；或下載到的那個事件的時間戳記是 `T+120000/0/phone-b`
- **THEN** 前一種寫出 Starbucks 的事件，兩支手機最後都是 Starbucks；後一種沒有寫出事件，存著的 Dinner 的店家是 Night market stall

#### Scenario: 後來又存了同一個店家

- **WHEN** Dinner 的紀錄裡店家是 Starbucks、時間戳記 `T+10000/0/phone-b`，這支手機存著的也是 Starbucks，留著 `T+30000/1/phone-a`；Casey 的手機離線時在 `T+20000/0/phone-b` 把店家改成 Night market stall；兩支手機輪流同步
- **THEN** Taylor 的手機寫出只帶店家 Starbucks、時間戳記 `T+30000/1/phone-a` 的事件；兩支手機存著的 Dinner 的店家都是 Starbucks

#### Scenario: 紀錄裡別支手機拿掉了店家

- **WHEN** Dinner 的紀錄裡店家是沒有店家、時間戳記 `T+120000/0/phone-b`，這支手機存著的是 Starbucks，留著 `T+60000/3/phone-a`；同步 Brisbane
- **THEN** 沒有寫出事件；存著的 Dinner 沒有店家

#### Scenario: 沒有店家的支出補上收到的店家

- **WHEN** 這支手機存著的 Dinner 沒有店家，也沒有留著時間戳記，它的紀錄裡店家是 Starbucks、時間戳記 `T+120000/0/phone-b`；同步 Brisbane
- **THEN** 沒有寫出事件；存著的 Dinner 的店家是 Starbucks，連同地址和位置，最後修改時間是 T+120000

#### Scenario: 拿掉的店家比別支手機的店家晚

- **WHEN** 這支手機存著的 Dinner 沒有店家，留著 `T+180000/0/phone-a`，它的紀錄裡店家是 Starbucks、時間戳記 `T+120000/0/phone-b`；Lunch 也沒有店家，留著 `T+180000/1/phone-a`，它的紀錄沒有店家這個單位；同步 Brisbane，Casey 的手機再同步
- **THEN** 寫出兩個事件，都只帶店家、值是沒有店家，時間戳記是 `T+180000/0/phone-a` 和 `T+180000/1/phone-a`；兩支手機存著的 Dinner 和 Lunch 都沒有店家，Casey 的手機的 Dinner 的明細沒有店家的卡片

#### Scenario: 拿掉的店家比別支手機的店家早

- **WHEN** 這支手機存著的 Dinner 沒有店家，留著 `T+60000/0/phone-a`，它的紀錄裡店家是 Starbucks、時間戳記 `T+120000/0/phone-b`；同步 Brisbane
- **THEN** 沒有寫出事件；存著的 Dinner 的店家是 Starbucks，連同地址和位置，最後修改時間是 T+120000

#### Scenario: 太大的事件

- **WHEN** Dinner 有只記在這支手機上、店名是 70,000 個「a」的店家，Taxi 有只記在這支手機上的 Night market stall，不論哪一筆的 ID 比較小；同步 Brisbane 兩次
- **THEN** 只寫出 Taxi 的店家的事件，一次，沒有提示框；存著的 Dinner 的店家仍是那個店名，它的紀錄仍沒有店家這個單位；同步照常做完；別支手機的 Dinner 沒有店家

#### Scenario: 太大的店家留到別支手機比較晚的店家來

- **WHEN** Dinner 有只記在這支手機上、店名是 70,000 個「a」的店家，留著 `T+60000/3/phone-a`；下載到 `T+30000/0/phone-b` 把 Dinner 的店家改成 Night market stall 的事件；之後又下載到 `T+120000/0/phone-b` 把它改成 Starbucks 的事件
- **THEN** 前一個之後，存著的 Dinner 的店家仍是那個店名；後一個之後是 Starbucks，之後的同步不再替它做什麼

#### Scenario: 和那次存檔的事件同一個時間戳記

- **WHEN** 這支手機的時鐘快了一小時時，那個 app 把 Dinner 的標題改成 Supper、選了店家 Starbucks，寫下標題的事件，還沒上傳，留著的時間戳記和它相同；之後同步 Brisbane，Casey 的手機再同步
- **THEN** 兩個事件各換了一個新的時間戳記，標題的比較早；兩支手機的紀錄相同，Supper 的標題這個單位是標題的事件的時間戳記，店家這個單位是店家的事件的；兩支手機存著的都是 Supper、店家 Starbucks

#### Scenario: 只有店家的事件換時間戳記

- **WHEN** API 的時間是 T+330000、這支手機的時鐘是 T+600000 時，那個 app 把 Dinner 的標題改成 Supper、選了店家 Starbucks，寫下標題的事件 `T+600000/0/phone-a`，留著的時間戳記和它相同，同步時照常上傳了標題的事件；之後這支手機的時鐘是 T+180000 時同步 Brisbane，接著把標題改成「Late supper」，再同步，Casey 的手機再同步
- **THEN** 只有店家的事件換了時間戳記，換成 `T+600001/0/phone-a`：標題這個單位仍記著 `T+600000/0/phone-a`，它是留下的時間戳記；Late supper 的事件寫下時的時間戳記是 `T+600001/1/phone-a`，上傳之前照 SYNC-85.1 換成 `T+600002/0/phone-a`；Casey 的手機存著的是 Late supper、店家 Starbucks

#### Scenario: 下載沒有做完的同步

- **WHEN** Taylor 的手機存著的 Dinner 有群組變成共同帳本之前記下的 Starbucks，沒有留著時間戳記，它的紀錄沒有店家這個單位；Casey 的手機先上傳了一個 Taylor 的手機下載不了的事件：格式版本 2 的事件，或 Taylor 的手機還沒有鑰匙的鑰匙世代的事件；之後在 T+120000 把 Dinner 的店家改成 Night market stall，並同步；Taylor 的手機在 T+180000 同步兩次，下載都停在那個事件
- **THEN** Taylor 的手機沒有寫出事件，也沒有上傳，存著的 Dinner 的店家仍是 Starbucks；API 上帶著店家的事件只有 Casey 的手機的那一個。後一種在 Taylor 的手機拿到那個鑰匙世代的鑰匙之後再同步，下載讀到最後，仍沒有寫出事件；兩支手機存著的 Dinner 的店家都是 Night market stall

#### Scenario: 只寫一次

- **WHEN** Dinner 有只記在這支手機上的 Starbucks；同步 Brisbane 兩次，或同步一次之後重新啟動 app 再同步
- **THEN** 只寫出一個事件，API 上只有一個帶著店家的事件

#### Scenario: 沒有這樣的店家

- **WHEN** 新增 Dinner 時選了店家 Starbucks，寫出帶著七個單位的事件；同步 Brisbane
- **THEN** 沒有多寫事件，上傳的只有那一個

#### Scenario: 垃圾桶裡的支出

- **WHEN** 垃圾桶裡的 Dinner 有只記在這支手機上的 Starbucks；同步 Brisbane
- **THEN** 寫出只帶店家 Starbucks 的事件

#### Scenario: 唯讀副本

- **WHEN** Dinner 有只記在這支手機上的 Starbucks，Brisbane 成為唯讀副本；之後要它同步
- **THEN** 沒有寫出事件；存著的 Dinner 的店家仍是 Starbucks，留著的時間戳記不變

#### Scenario: 被移除而還不知道的手機

- **WHEN** Dana 的手機的 Dinner 有只記在這支手機上的 Starbucks；別支手機把 Dana 移出 Brisbane，Dana 的手機還不知道；它同步 Brisbane
- **THEN** Brisbane 成為唯讀副本，沒有待上傳的事件；Dinner 的店家仍是 Starbucks；之後重新加入時沒有變更會不見的提示，加入之後的同步把 Starbucks 寫成事件，別支手機的 Dinner 的店家是 Starbucks

#### Scenario: 存不進去

- **WHEN** Dinner 和 Taxi 各有只記在這支手機上的店家，這支手機另有一個待上傳的事件；同步 Brisbane 時，不論哪一次寫入失敗
- **THEN** 沒有只寫出其中一筆的店家的事件；一個店家的事件都沒有留下時，紀錄和存著的支出都和之前一樣，那次同步沒有送出上傳的請求；恢復後再同步，寫出兩個事件，各一次

### Requirement: SYNC-391.2 共同帳本支出的分法是它的金額那一組給的

The mobile app SHALL 讓共同帳本每筆支出的分法（ledger 的 LEDGER-287.4），也就是 Edit Expense 帶入的（LEDGER-55.5）和明細顯示的（LEDGER-66.6），是它的紀錄裡金額那一組給的（SYNC-435.1）：這一組帶著這個 app 寫的分法時是那個分法，同一種分法和同樣的百分比、分攤的金額、品項和 Left over 的設定；不帶分法，或帶著的不是這個 app 寫的分法時，分攤是平分的結果的是 Equally，不是的沒有分法。只有還沒送出的分法例外（SYNC-437.1）。這支手機替它存著的分法寫成的（SYNC-435.1）和這一組帶著的相同時，不是還沒送出的分法，分法仍是這一組給的，存著的不是存檔會存下的樣子時也一樣：被改過的匯出檔（backup 的 BACKUP-44.2）可以帶來名稱頭尾有空白的品項、沒有名稱而金額是 0 的品項、分攤不是平分的結果的 Equally，或分攤的金額用掉整筆金額的 By amount 帶著的 Shared equally 以外的 Left over 的設定（用掉整筆金額時 Left over 寫成每一位平分），這些都不顯示，和其他手機上一樣。這一組的值是怎麼來的都一樣：這支手機存檔寫的（SYNC-22.3、SYNC-23.5、SYNC-132.1），群組變成共同帳本時記下的（SYNC-436.1），套用的事件（SYNC-28.3）或匯入的快照（SYNC-124.2）合併來的，退回這支手機不套用的事件得到的（SYNC-351.1），或分法還不同步的 app 留在紀錄裡的：那個 app 留著收到的分法而不顯示，這個 app 啟動之後不必等同步就照它顯示。這一組帶著的分法給不出它帶著的分攤時，分法照樣是那個分法，分攤照樣是收到的，沒有手機重算（ADR-0058）：Edit Expense 在使用者改金額、分攤的人或分法的數字之前，份額是存著的分攤（ledger 的 LEDGER-284.5），所以沒有改這一組的存檔不寫它，也不改分攤（SYNC-23.5）。

WHEN 套用的事件或匯入的快照讓共同帳本支出的金額那一組帶著分法，the mobile app SHALL 照 SYNC-12.2 合併，連分法原樣存下這個單位的值和時間戳記，不是這個 app 寫的分法也一樣，這支手機的快照原樣帶著它（SYNC-114.3）；存著的支出的金額、幣別、付款和分攤是那一組的，每個畫面照它們顯示和計算（SYNC-29.3），不照分法重算分攤，分攤和分法對不上時用的也是收到的分攤，明細和 Edit Expense 仍照那個分法顯示，到有人再存一次金額那一組為止（ADR-0058）。之後換成一組不帶分法的金額時，這筆支出的分法也照那一組。拿收到的事件或快照和這支手機自己的金額修改相比（SYNC-130.1、SYNC-168.1），和判斷一筆支出需不需要確認時，兩組金額連分法一起比（SYNC-14.2）：金額、幣別、付款和分攤都相同、只差在分法的兩組，是不同的兩組。

分法也是存著的這筆支出的一項：套用的事件讓存著的金額、幣別、付款、分攤或這筆支出的分法有任何一項不同時，算改了存著的這筆支出（SYNC-29.3），開著的明細不必重新打開就照新的分法顯示，最後修改時間（LEDGER-120.1）是那個事件的時間戳記的毫秒，比原本記著的早時不改，只換了分法的事件也一樣。五項都沒有不同時，例如金額那一組只多了、少了或換了一個不是這個 app 寫的分法，沒有改存著的這筆支出，它的最後修改時間和它在每個畫面上的位置都不變。已經有這筆支出的手機匯入快照時照 SYNC-127.3；原本沒有這個群組的手機匯入時照 SYNC-125.4。IF 這支手機上傳的、帶著金額那一組的事件不套用，THEN the mobile app SHALL 照 SYNC-351.1 把金額那一組退回成收到的結果，這筆支出的分法跟著是退回之後那一組給的：那次修改換掉或拿掉的分法回來了。

#### Scenario: 別支手機新增帶著分法的支出

- **WHEN** 套用 Lunch 的第一個事件，它的金額那一組的分攤依序是 Taylor 2100、Casey 900，另外帶著分法：方式 By percentage，分攤的人依序是 Taylor 和 Casey，百分比是 70 和 30
- **THEN** 沒有不套用的紀錄；存著的 Lunch 是 3000 USD，Casey 付 3000，分攤依序是 Taylor 2100、Casey 900；Lunch 的明細的「HOW IT WAS SPLIT」之後依序是「Split」、「By percentage」、「Taylor (You)」、「70%」、「Casey」、「30%」；它的 Edit Expense 是「Split, By percentage」，欄位是「70」和「30」；這支手機的快照裡，Lunch 的金額那一組帶著同一個分法，每一項都相同

#### Scenario: 別支手機寫的品項

- **WHEN** 新增 Dinner，套用帶著品項的事件
- **THEN** Dinner 的明細的「HOW IT WAS SPLIT」之後依序是「Split」、「By item」、「Pizza」、「Everyone」、「$40.01」、「Drinks」、「Everyone」、「$60.00」，沒有「Left over」；它的 Edit Expense 是「Split, By item」，「Item 1 name」是「Pizza」，「Item 1 amount」是「40.01」，「Item 2 name」是「Drinks」，「Item 2 amount」是「60.00」，兩個都是「For, Everyone」

#### Scenario: 別支手機寫的 By amount 和 Left over

- **WHEN** 新增 Dinner，套用 `phone-b` 把 Dinner 的金額那一組改成 10001 USD、Casey 付 10001、分攤依序是 Blake 2000、Taylor 4001、Casey 4000 的事件，它帶著分法：方式 By amount，分攤的人依序是 Blake、Taylor 和 Casey，一行是給 Blake 的 2000，剩下的平均分給 Taylor 和 Casey
- **THEN** Dinner 的 Edit Expense 是「Split, By amount」，三個分攤的金額欄位依序是「20.00」、空的和空的，是「Left over $80.01, Shared equally」和「Between, 2 people」；明細的「By amount」之後依序是「Blake」、「$20.00」、「Left over $80.01」、「Shared equally」、「Between」、「Taylor (You), Casey」

#### Scenario: 別支手機寫的 Left over 的百分比

- **WHEN** 新增 Dinner，套用 `phone-b` 把 Dinner 的金額那一組改成 10001 USD、Casey 付 10001、分攤依序是 Blake 2800、Taylor 4801、Casey 2400 的事件，它帶著分法：方式 By amount，分攤的人依序是 Blake、Taylor 和 Casey，一行是給 Blake 的 2000，剩下的照百分比，依序是 10、60 和 30
- **THEN** Dinner 的 Edit Expense 是「Split, By amount」和「Left over $80.01, By percentage」，三個 Left over 的百分比欄位依序是「10」、「60」和「30」；明細的「Left over $80.01」之後依序是「By percentage」、「Blake」、「10%」、「Taylor (You)」、「60%」、「Casey」、「30%」

#### Scenario: 被改過的匯出檔帶來的品項

- **WHEN** 新增 Dinner，套用帶著品項的事件；這支手機替 Dinner 存著的分法是被改過的匯出檔帶來的：By item，品項依序是名稱「 Pizza 」的 40.01、「Drinks」的 60.00 和沒有名稱的 0，都給每一位
- **THEN** 它寫成的和 Dinner 的金額那一組帶著的相同，不是還沒送出的分法：Dinner 的 Edit Expense 是「Split, By item」，品項依序是「Pizza」的「40.01」和「Drinks」的「60.00」，沒有第三個；明細的「By item」之後是「Pizza」

#### Scenario: 被改過的匯出檔帶來的 Left over 的分法

- **WHEN** 套用 Lunch 的第一個事件，它的分攤依序是 Taylor 1000、Casey 2000，帶著分法：方式 By amount，分攤的人依序是 Taylor 和 Casey，兩行是給 Taylor 的 1000 和給 Casey 的 2000，剩下的平均分給每一位；這支手機替 Lunch 存著的分法是被改過的匯出檔帶來的：同樣的分攤的金額，Left over 的分法是 In proportion
- **THEN** 它寫成的和 Lunch 的金額那一組帶著的相同，不是還沒送出的分法：Lunch 的 Edit Expense 是「Split, By amount」，沒有 Left over 那一列；把金額改成「40」時是「Left over $10.00, Shared equally」

#### Scenario: 存著 Equally，分攤卻不是平分的

- **WHEN** 套用 Lunch 的第一個事件，它的分攤依序是 Taylor 1000、Casey 2000，不帶分法；這支手機替 Lunch 存著的分法是被改過的匯出檔帶來的 Equally
- **THEN** Lunch 沒有分法：它的 Edit Expense 是「Split, not selected」，明細沒有「HOW IT WAS SPLIT」

#### Scenario: 分攤和分法對不上

- **WHEN** 有 Dinner，套用 Lunch 的第一個事件，它的分攤依序是 Taylor 1000、Casey 2000，分法卻是百分比 50 和 50
- **THEN** 存著的 Lunch 的分攤是 Taylor 1000、Casey 2000；Brisbane 的 Balances 裡 Taylor 那一行是「Owes $43.34」「Paid $0.00 · Share $43.34」；Lunch 的明細的 SPLIT 是「$10.00」和「$20.00」，HOW IT WAS SPLIT 是「By percentage」、「50%」和「50%」；它的 Edit Expense 是「Split, By percentage」，欄位是「50」和「50」，RESULT 裡的份額是「$10.00」和「$20.00」，只把標題改成「Brunch」的存檔寫出的事件只帶標題，存著的分攤不變

#### Scenario: 之後換成沒有分法的一組

- **WHEN** 套用帶著品項的事件，再套用 `T+180000/0/phone-b` 把 Dinner 的金額改成 9000（Casey 付 9000，分攤依序是 Blake 3000、Taylor 3000、Casey 3000）、不帶分法的事件
- **THEN** 這支手機的快照裡，Dinner 的金額那一組是 9000 的那一組，沒有分法；Dinner 的明細的 HOW IT WAS SPLIT 是「Split」和「Equally」，沒有「Pizza」；它的 Edit Expense 是「Split, Equally」，把分法選成 By item 時沒有品項

#### Scenario: 只換了分法的事件

- **WHEN** 有依序新增的 Dinner 和 Taxi，Brisbane 的畫面的排序是 Recently Edited，Dinner 的明細開著；套用帶著品項的事件
- **THEN** 不必重新打開，明細就有「By item」、「Pizza」和「Drinks」；Dinner 的最後修改時間是 T+120000，回到 Brisbane 的畫面，卡片由上而下是 Dinner、Taxi；這支手機的快照裡，Dinner 的金額那一組帶著 Dinner 的品項、時間戳記 `T+120000/0/phone-b`

#### Scenario: 只換了不是這個 app 寫的分法

- **WHEN** 有依序新增的 Dinner 和 Taxi，Brisbane 的畫面的排序是 Recently Edited；套用 `T+120000/0/phone-b` 把 Dinner 的金額那一組改成金額、幣別、付款和分攤都一樣、另外帶著 Dinner 平均的分法的事件，再套用 `T+180000/0/phone-b` 把它改回不帶分法、其他都一樣的事件
- **THEN** 兩次套用之後，存著的支出和最後修改時間都和之前一樣，卡片由上而下仍是 Taxi、Dinner，Dinner 的明細的 HOW IT WAS SPLIT 都是「Split」和「Equally」；這支手機的快照裡，Dinner 的金額那一組先是帶著 Dinner 平均的分法、時間戳記 `T+120000/0/phone-b`，後來沒有分法、時間戳記 `T+180000/0/phone-b`

#### Scenario: 快照只換了不是這個 app 寫的分法

- **WHEN** Taylor 的手機和 Casey 的手機都有 Dinner，最後修改時間是 T；一個在 T+180000 把 Dinner 的金額那一組改成金額、幣別、付款和分攤都一樣、另外帶著 Dinner 平均的分法的事件，Taylor 的手機套用了，Casey 的手機還沒有；Taylor 的手機替 Casey 的手機上傳快照，Casey 的手機匯入
- **THEN** Casey 的手機存著的 Dinner 和它的最後修改時間都和匯入之前一樣；它的快照裡 Dinner 的金額那一組帶著那個分法、時間戳記是那個事件的

#### Scenario: 只差在分法也算被蓋掉

- **WHEN** 把 Dinner 的金額改成 120.00 之後，套用 `T+120000/0/phone-b` 的事件：它的金額那一組和你的一樣是 12000 USD、Casey 付 12000、分攤依序是 Blake 4000、Taylor 4000、Casey 4000，另外帶著 Dinner 平均的分法，根據的版本是新增 Dinner 的事件的 `T+60000/0/phone-a`
- **THEN** Dinner 是需要確認的支出，Brisbane 的畫面上掛著標記的筆數是 1；同樣的事件不帶分法時，Dinner 不需要確認

#### Scenario: 不合規定的分法

- **WHEN** 套用把 Dinner 的金額那一組改成帶著品項、兩行卻是 4002 和 6000 的事件
- **THEN** 留下一筆不套用的紀錄，原因是加總；存著的 Dinner、它的分法和這支手機的快照裡的 Dinner 都和之前一樣

#### Scenario: 經由快照

- **WHEN** Casey 的手機上傳了帶著品項的事件，Taylor 的手機同步之後替新手機上傳快照，新手機匯入它，再替 Taylor 的手機上傳自己的快照
- **THEN** 兩份快照裡，Dinner 的金額那一組都帶著 Dinner 的品項，兩行的名稱和金額都在，時間戳記是那個事件的；兩支手機存著的 Dinner 的金額、付款和分攤都和之前一樣，Dinner 的分法都是 By item，品項依序是「Pizza」40.01 和「Drinks」60.00

#### Scenario: 這支手機拿掉分法的事件不套用

- **WHEN** 新增 Dinner，套用帶著品項的事件；這支手機在 Edit Expense 把 Dinner 的分法選成 Equally 存檔，寫出的事件不帶分法；之後這個事件不套用而退回（SYNC-351.1）
- **THEN** 這支手機的快照裡，Dinner 的金額那一組又帶著 Dinner 的品項、時間戳記 `T+120000/0/phone-b`；Dinner 的 Edit Expense 又是「Split, By item」，兩個品項都在

#### Scenario: 分法還不同步的 app 留在紀錄裡的分法

- **WHEN** 這支手機的資料是分法還不同步的 app 留下的：Dinner 的紀錄裡金額那一組帶著 Dinner 的品項，而這支手機沒有替 Dinner 存著分法；啟動這個 app，還沒有同步
- **THEN** Dinner 的 Edit Expense 是「Split, By item」，兩個品項都在；明細的 HOW IT WAS SPLIT 也是

### Requirement: SYNC-435.1 這個 app 寫的分法

The mobile app SHALL 這樣把一筆共同帳本支出的分法（ledger 的 LEDGER-287.4）寫成金額那一組帶著的分法（SYNC-381.1），寫事件時（SYNC-22.3、SYNC-23.5、SYNC-437.1）和群組變成共同帳本時（SYNC-436.1）都一樣。分法是 Equally，或這筆支出沒有分法時，金額那一組不帶分法。其他三種帶著分法，分攤的人是這一組的分攤裡的人，依分攤的順序。By percentage：方式 By percentage，沒有行，剩下的照百分比，依序是每位分攤的人的百分比。By amount：方式 By amount，每位分攤的金額大於 0 的分攤的人各一行，依分攤的順序，金額是他的分攤的金額，只給他一位，沒有名稱。By item：方式 By item，行依序是每個品項，金額是品項的金額，給誰是品項給的人，依分攤的順序，給每一位分攤的人的不列人，名稱是品項的名稱，沒有名稱的是空值。By amount 和 By item 剩下的怎麼分照 Left over 的設定：Shared equally 是平均分，列出分 Left over 的人，依分攤的順序，每一位都分時不列人；By percentage 是照百分比，依序是每位分攤的人的 Left over 的百分比；In proportion 是照比例；行的金額加起來等於這一組的金額時，寫成平均分、不列人，不管 Left over 的設定是什麼。寫的是存檔會存下的樣子（LEDGER-287.4）：沒有名稱而金額是 0 的品項不寫成行，名稱去掉頭尾的空白（LEDGER-300.1）。表單存下的分法本來就是這樣，被改過的匯出檔帶來的才會不是。

金額那一組帶著的分法，下面幾條都成立時是「這個 app 寫的分法」，上面寫出來的都是：方式是 By percentage、By amount 或 By item；分法的分攤的人就是這一組的分攤裡的人，順序也相同；By amount 沒有金額是 0 的行；By item 的行最多 100 個（LEDGER-303.1），沒有既沒有名稱、金額又是 0 的行，每個名稱去掉頭尾的空白之後和原來一樣；By amount 和 By item 的行加起來等於這一組的金額時，剩下的是平均分、不列人。這樣的分法給這筆支出的分法，是把上面的寫法倒過來讀：行是分攤的金額或品項，剩下的怎麼分是 Left over 的設定。不帶分法的金額那一組，和帶著別的分法的，方式是 Equally 的也算，不給這筆支出分法：它的分攤是平分的結果時分法是 Equally，不是時沒有分法（LEDGER-287.4）。這個 app 不寫 Equally，因為每支手機本來就把不帶分法而平分的支出顯示成 Equally；寫了它，每一次普通的存檔和每一筆以前存的支出都要多帶一個分法，和沒有帶的那一組又算不同的兩組（SYNC-14.2）。

#### Scenario: By percentage

- **WHEN** 在 Brisbane 新增 10001 USD 的 Dinner，分攤的人依序是 Taylor 和 Casey，分法是 By percentage，Taylor 70、Casey 30；或 Taylor 100、Casey 0
- **THEN** 事件的金額那一組帶著的分法是：方式 By percentage，分攤的人依序是 Taylor 和 Casey，沒有行，剩下的照百分比 70 和 30；後一種是 100 和 0，分攤依序是 Taylor 10001、Casey 0

#### Scenario: By amount

- **WHEN** 新增 10001 USD 的 Dinner，分攤的人依序是 Taylor、Casey 和 Blake，分法是 By amount，Taylor 20、Casey 10、Blake 沒填，Left over 是 Shared equally、由 Casey 和 Blake 分
- **THEN** 分法是：方式 By amount，行依序是 2000、給 Taylor、沒有名稱，和 1000、給 Casey、沒有名稱，沒有 Blake 的行；剩下的平均分給 Casey 和 Blake

#### Scenario: Left over 的另外兩種分法

- **WHEN** 同樣的 Dinner，Left over 是 By percentage、Taylor 50、Casey 30、Blake 20；或是 In proportion；或是 Shared equally、每一位都分
- **THEN** 剩下的分別是照百分比 50、30、20；照比例；平均分、不列人

#### Scenario: 指定的金額剛好分完

- **WHEN** 新增 10001 USD 的 Dinner，分攤的人依序是 Taylor 和 Casey，分法是 By amount，先在「Taylor (You) amount」填「70.01」，把 Left over 的分法選成 In proportion，再在「Casey amount」填「30」，按 Add
- **THEN** 分法的行是 7001 和 3000，剩下的平均分、不列人

#### Scenario: By item

- **WHEN** 新增 10001 USD 的 Dinner，分攤的人依序是 Blake、Taylor 和 Casey，分法是 By item：「Wine」30.01 給 Taylor 和 Blake，一個沒有名稱的 12 給每一位，一個名稱是「Bread」、金額沒填的給每一位，一個名稱和金額都沒填的，Left over 是 In proportion
- **THEN** 分法是：方式 By item，行依序是 3001、給 Blake 和 Taylor、「Wine」，1200、不列人、沒有名稱，和 0、不列人、「Bread」，沒有第四行；剩下的照比例

#### Scenario: Equally 和沒有分法

- **WHEN** 新增平分的 Dinner；或把分攤依序是 Taylor 1000、Casey 2000、不帶分法的 Lunch 的付款人改成 Taylor
- **THEN** 兩個事件的金額那一組都不帶分法

#### Scenario: 不是這個 app 寫的分法

- **WHEN** 套用 Lunch 的第一個事件，3000 USD、分攤依序是 Taylor 1000、Casey 2000，它的金額那一組帶著下面其中一個分法：方式 Equally、分攤的人依序是 Taylor 和 Casey；方式 By percentage、百分比 50 和 50，分攤的人依序是 Casey 和 Taylor；方式 By percentage、分攤的人只有 Taylor、百分比 100；方式 By amount，一行是給 Taylor 的 0；方式 By item，101 行，每行 1、給每一位、沒有名稱；方式 By item，一行是 0、給 Taylor、沒有名稱；方式 By item，一行是 1000、給 Taylor、名稱是「 Wine 」；方式 By amount，行是給 Taylor 的 1000 和給 Casey 的 2000，剩下的照比例
- **THEN** 每一種都套用，沒有不套用的紀錄，這支手機的快照原樣帶著那個分法；Lunch 的明細都沒有「HOW IT WAS SPLIT」，Edit Expense 都是「Split, not selected」。同樣的事件，分攤依序是 Taylor 1500、Casey 1500 時，明細是「Split」和「Equally」

#### Scenario: 邊界上是這個 app 寫的分法

- **WHEN** 套用 Lunch 的第一個事件，它帶著方式 By item 的分法：100 行，每行 1、給每一位、沒有名稱；或一行是 0、給每一位、名稱是「Bread」；或一行是 1000、給 Taylor、名稱是「Red wine」，中間有空白
- **THEN** Lunch 的 Edit Expense 都是「Split, By item」，分別有 100 個、1 個和 1 個品項

### Requirement: SYNC-436.1 群組變成共同帳本時，金額那一組帶著支出的分法

WHEN 群組變成共同帳本（SYNC-20.1），the mobile app SHALL 在同一個 SQLite transaction 裡，讓它每筆支出記下的金額那一組帶著這筆支出的分法寫成的分法（SYNC-435.1），垃圾桶裡的支出也一樣：分法是 By percentage、By amount 或 By item 的帶著，是 Equally 或沒有分法的不帶；時間戳記就是這筆支出在 SYNC-20.1 拿到的那一個，不寫任何事件，不檢查大小（SYNC-27.2），也不替任何支出記下自己的金額修改（SYNC-129.1）。所以這支手機的快照帶著這些分法（SYNC-114.3），匯入它的手機照它顯示（SYNC-391.2），這支手機的 Edit Expense 和明細和變成共同帳本之前一樣；之後的同步不替這些分法寫事件（SYNC-437.1）。

#### Scenario: 三種分法和 Equally

- **WHEN** Brisbane 還不是共同帳本時，新增四筆 10001 USD、分攤的人依序是 Taylor、Casey 和 Blake 的支出：By percentage、Taylor 70、Casey 30、Blake 0 的 Dinner，By amount、Taylor 20、Left over 是 In proportion 的 Taxi，By item、「Wine」30.01 給 Taylor 和 Casey 的 Lunch，和平分的 Coffee；之後 Brisbane 在 T 變成共同帳本
- **THEN** 沒有寫出事件；這支手機的快照裡，Dinner 的金額那一組帶著方式 By percentage、百分比 70、30 和 0 的分法，Taxi 的帶著方式 By amount、一行給 Taylor 的 2000、剩下的照比例的分法，Lunch 的帶著方式 By item、一行 3001 給 Taylor 和 Casey 的「Wine」、剩下的平均分不列人的分法，Coffee 的不帶分法；每一組的時間戳記和那筆支出其他單位的一樣；Dinner 的 Edit Expense 仍是「Split, By percentage」，欄位是「70」、「30」和「0」

#### Scenario: 垃圾桶裡的支出

- **WHEN** Brisbane 還不是共同帳本時，By percentage、Taylor 70、Casey 30 的 Dinner 被移到垃圾桶；之後 Brisbane 變成共同帳本
- **THEN** 這支手機的快照裡，Dinner 的金額那一組帶著那個分法

#### Scenario: 之後不再寫

- **WHEN** 同樣的 Brisbane 變成共同帳本之後，手機 app 同步；再把 Dinner 的標題改成「Supper」
- **THEN** 同步沒有替任何支出寫事件；改標題的事件只帶標題

### Requirement: SYNC-437.1 還沒送出的分法，同步時在上傳之前寫成事件

分法還不同步的 app 把共同帳本支出的分法只存在這支手機上，不寫進事件，群組變成共同帳本時也不記進金額那一組；別支手機換了金額那一組時，它不再留著那個分法。所以那個 app 留下的資料裡，這支手機可以替一筆支出存著一個金額那一組沒有的分法：存著的分法寫成的（SYNC-435.1）和紀錄裡金額那一組帶著的不同，照 SYNC-388.1 比，一個帶著分法、一個不帶也算。下面說這筆支出有還沒送出的分法。存著 Equally 而金額那一組不帶分法的不算，兩邊寫出來一樣。這樣的狀態也來自那個 app 的匯出檔（backup）。這個 app 不留新的：它存檔時分法和金額那一組一起寫（SYNC-23.5），金額那一組換成別的值時分法跟著它（ledger 的 LEDGER-288.3）。WHILE 一筆支出有還沒送出的分法，the mobile app SHALL 讓它的分法是存著的那一個，Edit Expense 和明細照它顯示，和那個 app 上一樣（SYNC-391.2 的例外）。

WHEN 手機 app 同步一個共同帳本（SYNC-68.3），the mobile app SHALL 在這次同步上傳之前的那次下載做完之後，接在 SYNC-411.1 那一步後面、同一個 SQLite transaction 裡，依支出的 ID 從小到大（SYNC-1.1 比裝置 ID 的比法），替這個共同帳本每一筆有還沒送出的分法的支出寫一個待上傳的事件（SYNC-21.1），垃圾桶裡的支出也一樣：只帶金額那一組，金額、幣別、付款和分攤是紀錄裡這一組現在的，分法是存著的分法寫成的，存著的是 Equally 時不帶分法；根據的版本是紀錄裡這一組現在的時間戳記；時間戳記是這時新取的（SYNC-2.1）。它併進紀錄，並照 SYNC-129.1 成為這支手機對這筆支出自己的金額修改，和使用者這時存了一次只改分法的修改一樣（SYNC-23.5），所以它遇到這支手機還沒收到的修改時，和任何修改一樣比先後、掛標記（SYNC-14.2、SYNC-130.1）。存著的支出、它的分法和最後修改時間都不變。這次下載收到的事件換掉了金額那一組的支出，存著的分法照 LEDGER-288.3 已經不在，沒有東西要寫：別支手機先改了金額或分法時，這支手機還沒送出的分法就不見了，沒有提示（ADR-0058）。

IF 要寫的事件的大小超過 65,536 bytes（SYNC-27.2），THEN the mobile app SHALL 不寫這個事件，不改這筆支出的紀錄和存著的分法，也不跳出提示框，其他支出照常處理。這個分法就只在這支手機上，別支手機看不到它；之後每次同步照上面再做一次，結果相同。它留到使用者在 Edit Expense 改了這筆支出的金額那一組存檔，那時照 SYNC-27.2 檢查大小、跳出提示框，或別支手機的金額那一組換掉它為止。

做完之後，除了太大的那些，這個共同帳本沒有支出有還沒送出的分法，所以同一個分法只寫一次事件，之後的同步不再寫；寫下的事件照 SYNC-84.1 檢查之後，在這一次同步上傳。其中任何一筆存不進去就都不留下，SYNC-411.1 那一步寫的也一樣，這次同步到此結束，不再送出請求；下一次同步從頭再做。這次同步的下載沒有做完時（SYNC-411.1 說的那幾種），這一步還沒有做，不寫分法的事件。唯讀副本不同步，也不寫事件（SYNC-302.1），它存著的分法不變。重新加入時，副本連同它存著的分法都刪掉（sharing 的 SHARING-289.6），還沒送出的分法不留：唯讀副本有這樣的支出時，使用者送出申請之前，「Replace This Copy?」把每一筆算成一個沒送出的變更，說了它會不見（SHARING-226.4）；匯入之後每筆支出的分法是快照的金額那一組給的（SYNC-125.4、SYNC-391.2）。

情境沿用手機 app 的情境。「只存在這支手機上的每人金額」是：Brisbane 是共同帳本，這支手機新增了 Dinner，替它存著 By amount、Blake 33.34、Taylor 33.34、Casey 33.33，而它的紀錄裡金額那一組不帶分法，時間戳記是 `T+60000/0/phone-a`，除非另外說明。

#### Scenario: 寫成事件

- **WHEN** 有只存在這支手機上的每人金額；手機的時鐘是 T+300000 時同步，下載沒有新的事件
- **THEN** 上傳之前寫出一個待上傳的事件 `T+300000/0/phone-a`：只帶金額那一組，10001 USD、Casey 付 10001、分攤依序是 Blake 3334、Taylor 3334、Casey 3333，帶著方式 By amount、三行依序給 Blake 的 3334、給 Taylor 的 3334 和給 Casey 的 3333、剩下的平均分不列人的分法，根據的版本是 `T+60000/0/phone-a`；這次同步上傳它；這支手機記著的 Dinner 自己的金額修改是這一組；存著的 Dinner 和它的最後修改時間都不變

#### Scenario: 同步之前就照存著的顯示

- **WHEN** 有只存在這支手機上的每人金額，還沒有同步
- **THEN** Dinner 的 Edit Expense 是「Split, By amount」，三個欄位依序是「33.34」、「33.34」和「33.33」

#### Scenario: 別支手機收到

- **WHEN** 別支手機套用那個事件
- **THEN** 它的 Dinner 的 Edit Expense 是「Split, By amount」，三個欄位依序是「33.34」、「33.34」和「33.33」

#### Scenario: 只寫一次

- **WHEN** 寫成事件之後再同步一次
- **THEN** 沒有新的事件

#### Scenario: 存著 Equally

- **WHEN** 這支手機替平分的 Dinner 存著 Equally，它的金額那一組不帶分法；手機 app 同步
- **THEN** 沒有寫出事件

#### Scenario: 存著的分法和金額那一組帶著的不同

- **WHEN** 有只存在這支手機上的每人金額，而紀錄裡 Dinner 的金額那一組帶著 `phone-b` 寫的 Dinner 的品項，時間戳記 `T+120000/0/phone-b`；手機 app 同步
- **THEN** 寫出的事件的金額那一組帶著那個 By amount 的分法，根據的版本是 `T+120000/0/phone-b`

#### Scenario: 存著的分法和金額那一組帶著的是同一種，數字不同

- **WHEN** 紀錄裡 Lunch 的金額那一組是 `phone-b` 寫的 3000 USD、分攤依序是 Taylor 1500、Casey 1500，帶著 By percentage、Taylor 50、Casey 50 的分法，而這支手機替 Lunch 存著 By percentage、Taylor 70、Casey 30（被改過的匯出檔可以留下這樣的狀態）；同步之前打開 Lunch 的 Edit Expense 和明細，再同步
- **THEN** 兩種寫出來不同，是還沒送出的分法：Edit Expense 是「Split, By percentage」，欄位是「70」和「30」，明細的 HOW IT WAS SPLIT 是「By percentage」、「70%」和「30%」；同步寫出一個事件，金額那一組的分攤仍是 1500 和 1500，帶著百分比 70 和 30 的分法，根據的版本是紀錄裡這一組原本的時間戳記，之後的同步不再寫，別支手機收到之後也是「70」和「30」。存著的和帶著的都是 By amount 而每人的金額不同，都是 By amount 而只有 Left over 的分法不同（每人的金額沒有用完金額，存著 In proportion，帶著 Shared equally），或都是 By item 而只有一個品項的名稱不同（存著「Pasta」，帶著「Pizza」）或只有一個品項給的人不同（存著給 Blake，帶著給每一位）時也一樣

#### Scenario: 存著 Equally，金額那一組卻帶著分法

- **WHEN** 這支手機替平分的 Dinner 存著 Equally，而紀錄裡它的金額那一組帶著 Dinner 的品項；同步之前打開 Dinner 的 Edit Expense，再同步
- **THEN** Edit Expense 是「Split, Equally」；同步寫出的事件的金額那一組不帶分法，根據的版本是 `T+120000/0/phone-b`

#### Scenario: 這次下載到別支手機的金額

- **WHEN** 有只存在這支手機上的每人金額；這次同步的下載帶來 `phone-b` 把 Dinner 的金額改成 90.00 的事件
- **THEN** 沒有替 Dinner 寫事件，沒有提示；Dinner 的 Edit Expense 是「Split, Equally」，把分法選成 By amount 時三個欄位都是空的

#### Scenario: 這次下載到別支手機只改標題的事件

- **WHEN** 有只存在這支手機上的每人金額；這次同步的下載帶來 `phone-b` 只把 Dinner 的標題改成「Supper」的事件
- **THEN** 仍替 Dinner 寫事件，帶著那個 By amount 的分法

#### Scenario: 快照帶來的金額改過又改回原來的值

- **WHEN** 有只存在這支手機上的每人金額；`phone-b` 把 Dinner 的金額改成 90.00，再改回 100.01，這支手機沒有下載這兩個事件，而是匯入 `phone-b` 之後上傳的快照（SYNC-127.3），再同步
- **THEN** 金額那一組的時間戳記是 `phone-b` 第二次改的，值和原本一樣，所以存著的分法留著（LEDGER-288.3）：Dinner 的 Edit Expense 仍是「Split, By amount」，欄位是原本的每人金額；同步替 Dinner 寫一個事件，帶著那個 By amount 的分法，根據的版本是 `phone-b` 第二次改的時間戳記；`phone-b` 收到之後 Dinner 也是 By amount，沒有要檢視的支出

#### Scenario: 太大的事件

- **WHEN** 有只存在這支手機上的每人金額；這支手機另外替 Taxi 存著 By item、一個金額是 10、名稱是 70,000 個「a」的品項，Taxi 的金額那一組不帶分法；手機 app 同步兩次，之後把 Taxi 的標題改成「Cab」，再只把 Taxi 的付款人改成 Taylor
- **THEN** 兩次同步都沒有替 Taxi 寫事件，沒有提示框，第一次替 Dinner 寫了事件；Taxi 的 Edit Expense 仍是「Split, By item」；改標題的存檔存下，事件只帶標題；改付款人時跳出「Unable to Save Expense」和提到品項的那一句（SYNC-27.2）

#### Scenario: 垃圾桶裡的支出

- **WHEN** 有只存在這支手機上的每人金額，Dinner 在 Brisbane 的 Deleted Expenses 裡；手機 app 同步
- **THEN** 一樣寫出帶著那個分法的事件

#### Scenario: 下載沒有做完的同步

- **WHEN** 有只存在這支手機上的每人金額；同步時沒有網路
- **THEN** 沒有寫出事件；之後有網路的同步寫出來

#### Scenario: 唯讀副本

- **WHEN** 有只存在這支手機上的每人金額，Brisbane 是唯讀副本
- **THEN** 沒有同步，沒有事件；Dinner 的明細仍是「By amount」

#### Scenario: 存不進去

- **WHEN** 有只存在這支手機上的每人金額；同步寫事件時資料庫無法寫入，恢復之後再同步
- **THEN** 第一次沒有留下事件，這次同步沒有上傳；第二次寫出那個事件並上傳

### Requirement: SYNC-438.1 成員的手機同步之後，分法和份額都一樣

WHEN 共同帳本的成員手機各自同步到沒有新的事件、也沒有待上傳的事件，the mobile app SHALL 讓每支手機上每筆支出的金額、付款和分攤都相同，分法（SYNC-391.2）除了下面說的一種之外也都相同：一位成員存下或改了分法之後，其他成員的手機的 Edit Expense 是同一種分法和同樣的數字，份額是寫下那次修改的手機算的（ledger 的 LEDGER-284.5），其他手機不重算。兩支手機都沒收到對方的修改就各自改了同一筆支出的金額那一組時，只改分法也算，每支手機留下的都是時間戳記比較晚的那一支的整組（SYNC-12.2）：金額、付款、分攤和分法都是它的，沒有一項是另一支的；兩支寫下的這一組不同時（SYNC-14.2，分法照 SYNC-388.1 比），另一支手機上這筆支出需要確認（SYNC-130.1），它選了 Use Mine 之後（SYNC-132.1），每支手機留下的是它的整組；兩支寫下的這一組一樣時，例如各自把同一筆支出改成同樣的百分比，沒有一支需要確認。之後才加入的手機從快照拿到同樣的分法（SYNC-125.4）。iOS 和 Android 都一樣。

分法不相同的只有一種：分法還不同步的 app 留下的還沒送出的分法，寫成事件會超過 65,536 bytes 的（SYNC-437.1）。這支手機不替它寫事件，它也不是待上傳的事件，所以同步完了它仍只在存著它的那支手機上：那支手機照它顯示，其他手機照紀錄裡的金額那一組顯示，這筆支出的金額、付款和分攤仍然每支手機都相同。它留到那支手機的使用者改了這筆支出的金額那一組存檔，或別支手機的金額那一組換掉它為止；Edit Expense 停用金額和分法的欄位的支出（ledger 的 LEDGER-60.6），只有後一種。

#### Scenario: 一位成員存下 By item 的支出

- **WHEN** Taylor 的手機在 Brisbane 新增 10001 USD、分攤的人依序是 Taylor、Casey 和 Blake 的 Dinner，分法是 By item，「Wine」30.01 給 Taylor 和 Casey，Left over 是 In proportion，兩支手機都同步
- **THEN** Casey 的手機存著的 Dinner 的分攤和 Taylor 的手機的一樣；它的 Edit Expense 是「Split, By item」，「Item 1 name」是「Wine」，「Item 1 amount」是「30.01」，是「For, Taylor and Casey (You)」和「Left over $70.00, In proportion」

#### Scenario: 另一位成員改了分法

- **WHEN** 之後 Casey 的手機把 Dinner 的分法改成 By percentage，Taylor 70、Casey 30、Blake 0，兩支手機都同步
- **THEN** 兩支手機存著的 Dinner 的分攤都依序是 Taylor 7001、Casey 3000、Blake 0；Taylor 的手機的 Edit Expense 是「Split, By percentage」，欄位是「70」、「30」和「0」，把分法選成 By item 時沒有品項

#### Scenario: 兩支手機同時改了分法

- **WHEN** 兩支手機都有平分的 10000 USD 的 Lunch；都還沒同步時，Taylor 的手機把它的分法改成 By percentage、Taylor 60、Casey 40，之後 Casey 的手機把它改成 By item、「Soup」20 只給 Casey；兩支手機都同步到沒有新的事件
- **THEN** 兩支手機存著的 Lunch 都是 Casey 的手機的整組：分攤依序是 Taylor 4000、Casey 6000，Edit Expense 是「Split, By item」，有一個「Soup」的品項，把分法選成 By percentage 時欄位都是空的；Taylor 的手機上 Lunch 需要確認，Casey 的手機上不需要

#### Scenario: 兩支手機寫下一樣的分法

- **WHEN** 兩支手機都有平分的 10000 USD 的 Lunch；都還沒同步時，Taylor 的手機把它的分法改成 By percentage、Taylor 50、Casey 50，之後 Casey 的手機也把它改成 By percentage、Taylor 50、Casey 50；兩支手機都同步到沒有新的事件
- **THEN** 兩支手機的 Lunch 的 Edit Expense 都是「Split, By percentage」，欄位是「50」和「50」；沒有一支手機上 Lunch 需要確認

#### Scenario: 太大的分法只在一支手機上

- **WHEN** Taylor 的手機替 Lunch 存著分法還不同步的 app 留下的 By item 的分法，品項的名稱有 70,000 個字母，Lunch 的紀錄裡金額那一組不帶分法；兩支手機都同步到沒有新的事件
- **THEN** 沒有 Lunch 的事件，也沒有提示；Taylor 的手機的 Lunch 仍是 By item 和那個品項，Casey 的手機的 Lunch 是 Equally；兩支手機存著的 Lunch 的金額、付款和分攤都相同

#### Scenario: Use Mine 之後

- **WHEN** 之後 Taylor 的手機在 Lunch 的明細按「Use Mine」，兩支手機都同步
- **THEN** 兩支手機存著的 Lunch 的分攤都依序是 Taylor 6000、Casey 4000，Edit Expense 都是「Split, By percentage」，欄位是「60」和「40」，把分法選成 By item 時沒有品項

#### Scenario: 之後才加入的手機

- **WHEN** Dana 的新手機加入 Brisbane，匯入 Taylor 的手機替它上傳的快照
- **THEN** 新手機上 Dinner 和 Lunch 的分攤和分法都和 Taylor 的手機的一樣

#### Scenario: 群組變成共同帳本之前存的分法

- **WHEN** Brisbane 還不是共同帳本時，Taylor 的手機新增 By percentage、Taylor 70、Casey 30 的 Dinner；之後 Brisbane 變成共同帳本，Casey 的手機加入並匯入快照
- **THEN** Casey 的手機的 Dinner 的 Edit Expense 是「Split, By percentage」，欄位是「70」和「30」

### Requirement: SYNC-420.1 群組變成共同帳本時，它的還款也拿到時間戳記

WHEN 群組變成共同帳本（SYNC-20.1），the mobile app SHALL 在同一個 SQLite transaction 裡，也替這個群組存著的每一筆還款（ledger）記下三個單位現在的值和時間戳記，垃圾桶裡的還款也記，不寫任何事件：日期是它的日期；金額那一組是它的金額和幣別，付款的人是還的人的成員 ID，收款的人是收的人的成員 ID；「在不在垃圾桶裡」照它現在的狀態。每筆還款各取一個新的時間戳記（SYNC-2.1），三個單位都用這一個，依記下的先後一筆比一筆晚；不替它們記自己的金額修改（SYNC-424.1）。其中任何一筆存不進去，就都不留下，群組仍不是共同帳本。所以這支手機之後的快照帶著它們（SYNC-114.3），加入的手機匯入之後有同樣的還款（SYNC-389.3）。

#### Scenario: 第一次 Invite

- **WHEN** Brisbane 還不是共同帳本，有 Dinner，先記下 Taylor 還 Casey 20.00 USD，再記下 Blake 還 Casey 10.00 USD 並刪除後面這一筆；Brisbane 在校正後的時間 T 變成共同帳本
- **THEN** 沒有待上傳的事件；這支手機的快照有這兩筆還款，ID 是存著的還款的 ID，各有三個單位，同一筆的三個單位是同一個時間戳記，毫秒是 T，裝置 ID 是 `phone-a`，先記下的那一筆的比較早；第一筆的金額那一組是 2000 USD、付款的人 Taylor、收款的人 Casey，不在垃圾桶裡；第二筆是 1000 USD、付款的人 Blake、收款的人 Casey，在垃圾桶裡；兩筆都是群組變成共同帳本時就有的紀錄

#### Scenario: 沒有還款的群組

- **WHEN** 只有 Dinner 的 Brisbane 變成共同帳本
- **THEN** 這支手機的快照沒有還款

#### Scenario: 別的群組的還款

- **WHEN** Tokyo 有一筆還款，Brisbane 變成共同帳本
- **THEN** Brisbane 的快照沒有 Tokyo 的還款；Tokyo 的還款不變

### Requirement: SYNC-421.1 記下還款寫出它的第一個事件

WHEN 使用者在共同帳本記下還款（LEDGER-344.1），the mobile app SHALL 照 SYNC-21.1 寫一個事件，是這筆還款的第一個事件：紀錄的種類是還款，ID 是存下的這筆還款的 ID，帶著三個單位，都沒有根據的版本——日期是表單的日期；金額那一組是存下的金額和幣別，付款的人是還的人的成員 ID，收款的人是收的人的成員 ID；「在不在垃圾桶裡」是否。還的人或收的人是前成員時也一樣寫。事件存不進去時，還款也不留下，照 LEDGER-348.1 提示。還不是共同帳本的群組記下還款不寫事件（LEDGER-354.4）。

#### Scenario: 記下還款

- **WHEN** 有 Dinner，在 Brisbane 記下 Taylor 的還款
- **THEN** 待上傳的事件多一個，時間戳記是 `T+60000/1/phone-a`，指的是種類為還款、ID 是存著的這筆還款的 ID 的紀錄，帶著三個單位，都沒有根據的版本：日期 `2026-10-30`；金額那一組是 5000 USD、付款的人是 Taylor 的成員 ID、收款的人是 Casey 的成員 ID；不在垃圾桶裡。這支手機的快照有這筆還款，三個單位的時間戳記都是 `T+60000/1/phone-a`

#### Scenario: 前成員

- **WHEN** Blake 有支出，被移出 Brisbane 之後，記下 Blake 還 Casey 10.00 USD
- **THEN** 事件的付款的人是 Blake 原本的成員 ID

#### Scenario: 別的幣別

- **WHEN** 在 Brisbane 的 New Repayment 把幣別換成 JPY，記下 Taylor 還 Casey「1500」
- **THEN** 事件的金額那一組是 1500 JPY

#### Scenario: 還不是共同帳本的群組

- **WHEN** 在不是共同帳本的 Tokyo 記下一筆還款
- **THEN** 待上傳的事件不變，本機資料沒有替 Tokyo 記下任何紀錄

### Requirement: SYNC-422.1 修改還款只寫使用者改過的單位

WHEN 使用者在 Edit Repayment 存下共同帳本還款的修改（LEDGER-374.2），the mobile app SHALL 照 SYNC-21.1 寫一個事件，只帶使用者在表單上改過的單位，也就是表單要存下的值和打開表單時這筆還款存著的值不同的單位，每個都帶著根據的版本，也就是打開表單時這個單位的時間戳記，打開表單時紀錄沒有這個單位的就沒有根據的版本：日期不同就帶日期；金額、幣別、還的人或收的人有任何不同，就帶整組金額，值是表單上的金額、幣別、還的人和收的人。打開表單時，是 Edit Repayment 帶入這筆還款的那一刻（LEDGER-372.1）。使用者改過的單位存成表單上的值；使用者沒改的單位不寫，存著的值也不動：表單開著時套用的事件改了它們，存檔之後仍是套用之後的值，存檔也不因為它們現在的值而失敗，「在不在垃圾桶裡」也一樣（LEDGER-390.1）。沒有要帶的單位時不寫事件，也不取時間戳記。所以表單打開時群組還不是共同帳本、開著的時候才變成共同帳本（SYNC-420.1），或打開時這筆還款的紀錄還缺這個單位（SYNC-427.2）——存檔時仍缺，或開著的時候才有了——寫出的那個單位沒有根據的版本。紀錄還缺單位的還款也照這一條：事件只帶使用者改過的單位，不帶其他單位，也不替它們取時間戳記；本機資料只記下寫出的單位的值和時間戳記，紀錄還缺的其他單位到同步下載做完之後才寫（SYNC-427.2），存著的還款照表單存下，照樣顯示、照樣算進淨額（SYNC-389.3）。

#### Scenario: 只改金額

- **WHEN** 記下 Taylor 的還款之後，在它的 Edit Repayment 把金額改成「60.00」，按 Save
- **THEN** 待上傳的事件多一個，時間戳記是 `T+60000/2/phone-a`，只帶金額那一組：6000 USD、付款的人 Taylor、收款的人 Casey，根據的版本是 `T+60000/1/phone-a`；沒有帶日期和「在不在垃圾桶裡」

#### Scenario: 只改日期

- **WHEN** 把 Taylor 的還款的日期改成 `2026-10-29`，按 Save
- **THEN** 事件只帶日期 `2026-10-29`，根據的版本是 `T+60000/1/phone-a`

#### Scenario: 換了還的人

- **WHEN** 把 Taylor 的還款的 From 換成 Blake，按 Save
- **THEN** 事件只帶金額那一組：5000 USD、付款的人 Blake、收款的人 Casey

#### Scenario: 日期和金額都改

- **WHEN** 把 Taylor 的還款的日期改成 `2026-10-29`、金額改成「60.00」，按 Save
- **THEN** 只寫一個事件，帶著日期和金額那一組，根據的版本都是 `T+60000/1/phone-a`

#### Scenario: 表單開著時別支手機改了日期

- **WHEN** Taylor 的還款的 Edit Repayment 開著，套用 `T+120000/0/phone-b` 把它的日期改成 `2026-10-29` 的事件；再把金額改成「60.00」，按 Save
- **THEN** 事件只帶金額那一組，根據的版本是 `T+60000/1/phone-a`；存著的還款是 `2026-10-29`、6000 USD

#### Scenario: 表單開著時別支手機也改了金額

- **WHEN** Taylor 的還款的 Edit Repayment 開著，套用別支手機的 90.00；再把金額改成「60.00」，按 Save
- **THEN** 事件的時間戳記是 `T+120000/1/phone-a`，金額那一組是 6000 USD，根據的版本是 `T+60000/1/phone-a`；存著的還款是 6000 USD

#### Scenario: 只記在這支手機上的還款

- **WHEN** Brisbane 存著一筆只記在這支手機上的還款：Taylor 還 Casey 50.00 USD，日期 `2026-10-30`；手機沒有網路時，在它的 Edit Repayment 把金額改成「60.00」，按 Save
- **THEN** 待上傳的事件多一個，只帶金額那一組：6000 USD、付款的人 Taylor、收款的人 Casey，沒有根據的版本，沒有帶日期和「在不在垃圾桶裡」；這支手機的快照裡，這筆還款只有金額那一組一個單位，時間戳記是這個事件的；它的列是「$60.00」，你的淨額是「You're owed: $26.66」

### Requirement: SYNC-423.1 刪除和還原還款寫成「在不在垃圾桶裡」的修改

WHEN 使用者把共同帳本的還款移到垃圾桶（LEDGER-377.1），或按 Undo 提示的 Undo 或唯讀明細的 Restore 把它從垃圾桶還原（LEDGER-378.1、LEDGER-381.1），the mobile app SHALL 照 SYNC-21.1 寫一個只改「在不在垃圾桶裡」的事件，帶著根據的版本，也就是這個單位這時的時間戳記：移到垃圾桶是「是」，還原是「否」。事件存不進去時，還款也不變，照 LEDGER-382.2 提示。紀錄還缺單位的還款（SYNC-427.2）也照這一條：紀錄還沒有「在不在垃圾桶裡」這個單位時，事件沒有根據的版本；事件不帶其他單位，也不替它們取時間戳記，本機資料只記下這一個單位的值和時間戳記，紀錄還缺的其他單位到同步下載做完之後才寫，存著的還款照樣移到垃圾桶或還原（SYNC-389.3）。手機 app 不寫永久刪除還款的事件（ADR-0058）。還不是共同帳本的群組的還款刪除和還原時不寫事件。

#### Scenario: 刪除

- **WHEN** 記下 Taylor 的還款之後，在它的明細選「Delete」
- **THEN** 待上傳的事件多一個，時間戳記是 `T+60000/2/phone-a`，只改「在不在垃圾桶裡」，值是「是」，根據的版本是 `T+60000/1/phone-a`

#### Scenario: Undo

- **WHEN** 接著按 Undo 提示的「Undo」
- **THEN** 再多一個事件，時間戳記是 `T+60000/3/phone-a`，只改「在不在垃圾桶裡」，值是「否」，根據的版本是 `T+60000/2/phone-a`

#### Scenario: 還原別支手機刪的還款

- **WHEN** 套用別支手機的還款的第一個事件，和 `T+150000/0/phone-b` 把它移到垃圾桶的事件；在 Brisbane 的 Deleted Expenses 打開它，按「Restore」
- **THEN** 待上傳的事件多一個，時間戳記是 `T+150000/1/phone-a`，值是「否」，根據的版本是 `T+150000/0/phone-b`

#### Scenario: 只記在這支手機上的還款

- **WHEN** Brisbane 存著一筆只記在這支手機上的 Taylor 還 Casey 50.00 USD；手機沒有網路時在它的明細選「Delete」，再按 Undo 提示的「Undo」
- **THEN** 刪除時待上傳的事件多一個，只改「在不在垃圾桶裡」，值是「是」，沒有根據的版本，沒有帶日期和金額那一組；按 Undo 時再多一個，值是「否」，根據的版本是前一個事件的時間戳記；這支手機的快照裡，這筆還款只有「在不在垃圾桶裡」一個單位

#### Scenario: 還不是共同帳本的群組

- **WHEN** 在不是共同帳本的 Tokyo 刪除一筆還款，再按「Undo」
- **THEN** 待上傳的事件不變

### Requirement: SYNC-424.1 這支手機記著自己對還款的金額修改，被蓋掉時記下

WHEN 這支手機寫下帶著共同帳本還款金額那一組的事件，也就是記下這筆還款（SYNC-421.1）、存下改了金額那一組的修改（SYNC-422.1）、使用者選了 Use Mine（SYNC-425.1），或同步下載之後替紀錄還缺金額那一組的還款寫事件（SYNC-427.2），the mobile app SHALL 在存下這個事件的同一個 SQLite transaction 裡，把這個事件的時間戳記和它帶的金額那一組記成這支手機對這筆還款自己的金額修改，取代原本記著的，這筆還款也不再是被蓋掉過的還款；沒有帶金額那一組的事件不改它；群組變成共同帳本時（SYNC-420.1）不替任何還款記。WHEN 手機 app 套用一個可以套用的事件（SYNC-28.3），這支手機記著它指的那筆還款自己的金額修改，而且這個事件蓋掉了那次修改（SYNC-384.1），the mobile app SHALL 在存下這次套用的同一個 SQLite transaction 裡，把這筆還款記成被蓋掉過的還款；這個記號到這支手機再寫下它的金額那一組，或使用者選了 Keep Current（SYNC-425.1）才拿掉，同一個事件再收到時本機資料不變。記不記只看這個事件和那次修改，不看合併之後留下來的是不是它的那一組，所以和事件到達的順序無關；只改日期或「在不在垃圾桶裡」的、看過那次修改才改的、時間戳記比那次修改早的、金額那一組和那次修改相同的、不套用的（SYNC-31.2），以及指著別的群組的還款的（SYNC-389.3），都不記。WHEN 已經有這個共同帳本的手機匯入快照（SYNC-127.3），而快照裡一筆還款的金額那一組的時間戳記比這支手機記著的自己的金額修改的時間戳記晚，兩組又不相同，the mobile app SHALL 在匯入的同一個 transaction 裡把它記成被蓋掉過的還款，和 SYNC-168.1 對支出一樣。WHEN 手機 app 替一個待上傳事件換時間戳記（SYNC-85.1、SYNC-87.1、SYNC-96.1），而這支手機對還款自己的金額修改記著的是原本那個時間戳記，the mobile app SHALL 在同一個 transaction 裡把它記著的也換成新的，和 SYNC-133.1 對支出一樣。

自己的金額修改和被蓋掉過的記號只留在這支手機，不寫進事件，重新啟動 app 之後還在；套用收到的事件不把它記成自己的金額修改，這支手機自己寫的事件再收到時也一樣。還款被永久刪除之後（SYNC-389.3）不再需要確認；垃圾桶裡的還款不算需要確認，還原之後仍被蓋掉過的又需要確認；唯讀副本的還款不算需要確認：不掛標記，明細沒有標記的區塊，群組的畫面也沒有 GROUPS-197.1 的按鈕（SYNC-302.1）。需要確認的還款怎麼顯示見 ledger 的 LEDGER-384.1 和 LEDGER-385.2，群組的畫面上的筆數見 groups 的 GROUPS-197.1。

#### Scenario: 別支手機蓋掉這支手機的修改

- **WHEN** 記下 Taylor 的還款，把還款改成 60.00，再套用別支手機的 90.00
- **THEN** 存著的還款是 9000 USD；它需要確認：現在的那一組是 9000 USD、Taylor 付給 Casey，你的那一組是 6000 USD、Taylor 付給 Casey

#### Scenario: 剛記下的還款

- **WHEN** 記下 Taylor 的還款，套用 `T+120000/0/phone-b` 把它的金額那一組改成 9000 USD、付款的人 Taylor、收款的人 Casey、沒有根據的版本的事件
- **THEN** 它需要確認，你的那一組是 5000 USD

#### Scenario: 看過那次修改才改的

- **WHEN** 把還款改成 60.00 之後，套用 `T+120000/0/phone-b` 把金額那一組改成 9000 USD、根據的版本是 `T+60000/2/phone-a` 的事件
- **THEN** 存著的還款是 9000 USD，它不需要確認

#### Scenario: 比較早的修改

- **WHEN** 把還款改成 60.00 之後，套用 `T+60000/1/phone-b` 把金額那一組改成 9000 USD、沒有根據的版本的事件
- **THEN** 存著的還款仍是 6000 USD，它不需要確認

#### Scenario: 相同的那一組

- **WHEN** 把還款改成 60.00 之後，套用 `T+120000/0/phone-b` 把金額那一組改成 6000 USD、付款的人 Taylor、收款的人 Casey、根據的版本是 `T+60000/1/phone-a` 的事件
- **THEN** 它不需要確認

#### Scenario: 只改日期

- **WHEN** 把還款改成 60.00 之後，套用 `T+120000/0/phone-b` 只把日期改成 `2026-10-29`、根據的版本是 `T+60000/1/phone-a` 的事件
- **THEN** 存著的還款是 `2026-10-29`、6000 USD，它不需要確認

#### Scenario: 換了收款的人

- **WHEN** 把還款改成 60.00 之後，套用 `T+120000/0/phone-b` 把金額那一組改成 6000 USD、付款的人 Taylor、收款的人 Blake、根據的版本是 `T+60000/1/phone-a` 的事件
- **THEN** 它需要確認：金額相同，收款的人不同

#### Scenario: 在垃圾桶裡

- **WHEN** 還款需要確認之後，套用 `T+150000/0/phone-b` 把它移到垃圾桶的事件，再套用 `T+180000/0/phone-b` 把它還原的事件
- **THEN** 在垃圾桶裡時它不需要確認；還原之後又需要確認

#### Scenario: 重新啟動

- **WHEN** 還款需要確認之後重新啟動 app
- **THEN** 它仍需要確認，你的那一組不變

#### Scenario: 同一個事件再收到

- **WHEN** 還款需要確認，選了 Keep Current 之後，再套用一次別支手機的 90.00
- **THEN** 它不需要確認

#### Scenario: 快照

- **WHEN** Taylor 的手機和 Casey 的手機都有 Taylor 的還款；Taylor 的手機沒有網路時把它改成 60.00，Casey 的手機在一分鐘後把它改成 90.00 並同步，再替 Taylor 的手機上傳快照；Taylor 的手機匯入
- **THEN** Taylor 的手機存著的還款是 9000 USD，它需要確認；Casey 的手機的不需要確認

#### Scenario: 第一次 Invite 之前記下的還款

- **WHEN** Brisbane 變成共同帳本之前記下 Taylor 的還款；變成共同帳本之後套用 `T+120000/0/phone-b` 把它的金額那一組改成 9000 USD、沒有根據的版本的事件
- **THEN** 存著的還款是 9000 USD，它不需要確認

### Requirement: SYNC-425.1 對需要確認的還款選 Keep Current 或 Use Mine

WHEN 使用者對需要確認的還款選 Keep Current（LEDGER-386.1），the mobile app SHALL 不寫事件，不取時間戳記，也不改這筆還款的任何單位，只讓這支手機不再記著它的自己的金額修改和被蓋掉過的記號，重新啟動 app 之後也一樣；所以它不再需要確認，之後也不因為那一次修改再需要確認。WHEN 使用者對需要確認的還款選 Use Mine（LEDGER-386.1），the mobile app SHALL 照 SYNC-21.1 寫一個只改金額那一組的事件：值是你的那一組，根據的版本是這時這筆還款存著的金額那一組的時間戳記；並在同一個 SQLite transaction 裡把存著的還款的金額、幣別、還的人和收的人換成這一組，日期和「在不在垃圾桶裡」都不變。這個事件照 SYNC-424.1 成為新的自己的金額修改，所以這筆還款不再需要確認；它根據的是現在的那一組，所以寫現在那一組的手機拿它和自己的金額修改相比時，不算被蓋掉（SYNC-384.1）。

#### Scenario: Keep Current

- **WHEN** 把還款改成 60.00、套用別支手機的 90.00 之後，選 Keep Current
- **THEN** 待上傳的事件和之前一樣；存著的還款仍是 9000 USD；它不需要確認，重新啟動之後也一樣

#### Scenario: Use Mine

- **WHEN** 把還款改成 60.00、套用別支手機的 90.00 之後，選 Use Mine
- **THEN** 待上傳的事件多一個，時間戳記是 `T+120000/1/phone-a`，只改金額那一組：6000 USD、付款的人 Taylor、收款的人 Casey，根據的版本是 `T+120000/0/phone-b`；存著的還款是 6000 USD，日期不變；它不需要確認

#### Scenario: Use Mine 之後又被蓋掉

- **WHEN** 選了 Use Mine 之後，套用 `T+180000/0/phone-b` 把金額那一組改成 7000 USD、根據的版本是 `T+120000/0/phone-b` 的事件
- **THEN** 它又需要確認，你的那一組是 6000 USD

### Requirement: SYNC-426.1 這支手機的還款事件不套用時，退回並記成沒有套用的變更

IF 收到的還款的事件被判定不套用（SYNC-31.2），而上傳它的裝置 ID 是這支手機在這個共同帳本的裝置 ID，THEN the mobile app SHALL 照 SYNC-350.1 把它記成這個共同帳本的一個沒有套用的變更，並照 SYNC-351.1 把它改過的單位退回成收到的結果，存著的還款是退回之後合併的結果：三個單位不再到齊，而它沒有別的來源時，存著的這筆還款從本機資料刪掉，不出現在任何畫面，不算進任何金額，開著的明細只顯示「Repayment not found.」；退回讓還款回到或離開垃圾桶時，畫面和淨額照 SYNC-389.3，它的 Undo 提示也收起；還款的最後修改時間不因退回而改變。這支手機記著的那筆還款自己的金額修改（SYNC-424.1）帶的是這個事件的時間戳記時，SHALL 不再記著，那筆還款也不再是被蓋掉過的還款。這樣刪掉的還款不是紀錄還缺單位的還款：它已經不存著，之後的同步不再替它寫事件（SYNC-427.2）。Changes Not Applied 怎麼顯示它見 ledger 的 LEDGER-387.1；使用者照 SYNC-352.1 按掉它。

#### Scenario: 記下的還款沒有被接受

- **WHEN** 有 Dinner，這支手機記下 Taylor 的還款，它的事件上傳之後被判定不套用，原因是時鐘，這支手機收到它
- **THEN** Brisbane 有一個沒有套用的變更；Brisbane 沒有存著這筆還款，畫面沒有它的列，你的淨額回到「You owe: $33.34」；這支手機的快照沒有這筆還款；它不再是待上傳的事件

#### Scenario: 修改沒有被接受

- **WHEN** Taylor 的還款的第一個事件已經收到；把還款改成 60.00 的事件被判定不套用，這支手機收到它
- **THEN** 存著的還款回到 5000 USD，你的淨額是「You're owed: $16.66」；這支手機不再記著 6000 USD 的自己的金額修改

#### Scenario: 刪除沒有被接受

- **WHEN** Taylor 的還款的第一個事件已經收到；刪除它的事件被判定不套用，這支手機收到它時 Undo 提示還在
- **THEN** 它的列回到 Brisbane 的畫面，不在 Deleted Expenses，Undo 提示收起

#### Scenario: 按掉

- **WHEN** 在 Changes Not Applied 按那個區塊的「Dismiss」，之後再收到同一個事件
- **THEN** Brisbane 沒有沒有套用的變更，存著的還款不變

### Requirement: SYNC-427.2 同步下載之後，替紀錄還缺單位的還款把缺的單位寫成事件；同步開始時，把之前收到的還款存成群組的還款

WHEN 手機 app 同步一個共同帳本（SYNC-68.3），這次同步上傳之前的那次下載做完，下載到的事件和快照都套用了，the mobile app SHALL 在上傳之前，在同一個 SQLite transaction 裡，依記下的先後，替這個共同帳本每一筆紀錄還缺單位的還款寫一個待上傳的事件（SYNC-21.1）。紀錄還缺單位的還款，是這個群組存著、本機資料替它記著的單位卻不到三個、也沒有它的刪除紀錄的還款，有兩種：只記在這支手機上的還款，也就是本機資料沒有它的紀錄、一個單位都沒有的——這個 build 之前記下的、較早的匯出檔帶進來的（backup、SYNC-92.2），或再加入時留下的（LEDGER-354.4）；和紀錄只有一部分單位的，也就是這樣的還款在下載做完之前被使用者修改、刪除或還原過，紀錄只有那些變更寫下的單位（SYNC-422.1、SYNC-423.1），或下載或再加入時匯入的快照只帶來它一部分的單位（LEDGER-354.4）。事件只帶紀錄還缺的單位，值是存著的這筆還款這時的值，都沒有根據的版本，垃圾桶裡的還款「在不在垃圾桶裡」是「是」；每筆各取一個新的時間戳記，事件帶的單位都用這一個；並記下這些單位的值和時間戳記，事件帶著金額那一組時也記成自己的金額修改（SYNC-424.1）。紀錄已經有的單位不寫，它們的值和時間戳記都不動。只記在這支手機上的還款，寫的就是它的第一個事件，三個單位都帶。存著的還款不變：它的 ID、內容、在不在垃圾桶裡、最後修改時間和它在同一天裡的先後都和之前一樣。寫下的事件和其他待上傳的事件一起在這次同步上傳；上傳失敗時留在待上傳的事件裡，之後照常上傳（SYNC-76.1），事件 ID 不變。寫過之後每筆還款的紀錄都三個單位到齊，之後的同步什麼都不寫。要寫的事件太大時照 SYNC-439.1。

下載做完之後才寫，而且只寫紀錄還缺的單位，是因為 API 可能已經有這筆還款的事件，例如它送出之後，這支手機的本機資料回到了更早的樣子（SYNC-92.2）：下載把那些事件套用成它的紀錄，存著的這一筆成為合併的結果（SYNC-389.3），下載讓紀錄三個單位到齊的還款不再寫事件，其他成員對它的修改和刪除不會被新的時間戳記蓋掉。下載做完是一頁一頁讀到最後（SYNC-69.2），中間沒有停下。IF 這次同步上傳之前的那次下載沒有做完——手機沒有網路、請求失敗、API 說這支手機不是成員（SYNC-300.1）、這次同步在下載之前就結束，或下載停在這支手機沒有鑰匙的鑰匙世代的事件（SYNC-73.1）或不認得格式版本的事件（SYNC-74.1）——THEN the mobile app SHALL 不替這些還款寫事件，也不取時間戳記：待上傳的事件不變，它們的紀錄仍缺單位，這次同步照常上傳其他待上傳的事件，到之後的同步下載讀到最後才寫。停下的地方之後還沒讀的事件可能就是這筆還款的事件，帶著它缺的單位或它的刪除：讀到之前寫事件，就可能用新的時間戳記蓋掉其他成員的修改和刪除。

使用者在下載做完之前修改、刪除或還原紀錄還缺單位的還款時，例如手機沒有網路時，照 SYNC-422.1 和 SYNC-423.1 只寫改過的單位，沒有根據的版本，沒碰的單位不寫，也不拿到時間戳記：API 已經有這筆還款的事件時，下載之後每個單位留下時間戳記比較晚的那一個（SYNC-382.1），使用者改過的單位是使用者的值，沒碰的單位是其他成員的，別人的修改和刪除都還在；API 沒有時，下載之後照上面替它寫紀錄還缺的單位，其他成員的手機收到兩個事件之後三個單位到齊，才顯示它（SYNC-389.3）。

WHEN 手機 app 開始同步一個共同帳本，the mobile app SHALL 在這次同步送出第一個請求之前，在同一個 SQLite transaction 裡，替這個共同帳本每一筆三個單位到齊、沒有被永久刪除、這個群組卻沒有存著的還款的紀錄，也就是這個 build 之前收到的還款，把它存成這個群組的還款，和原本沒有這個群組的手機匯入快照時一樣（SYNC-389.3）：同一天裡照建立的時間戳記，垃圾桶裡的照「在不在垃圾桶裡」的時間戳記，最後修改時間是三個單位裡最晚的時間戳記的毫秒，垃圾桶裡的都算這支手機看過（groups 的 GROUPS-175.3）；不寫事件，紀錄不變。開著的畫面不必重新啟動就照新的資料顯示。這件事只做一次：這次同步的請求失敗、手機沒有網路時也已經存好。群組已經存著、內容卻和它的紀錄不同的還款照 SYNC-440.1。別的共同帳本和還不是共同帳本的群組的還款都不動；唯讀副本不同步（SYNC-302.1），它的還款到這支手機再加入之後（sharing 的 SHARING-289.6、LEDGER-354.4）才寫成事件。

#### Scenario: 之前記下的還款

- **WHEN** Brisbane 是共同帳本，有 Dinner；它存著兩筆本機資料沒有紀錄的還款：先記下的 Taylor 還 Casey 20.00 USD，和後記下、在垃圾桶裡的 Blake 還 Casey 10.00 USD；手機 app 同步 Brisbane，下載做完，上傳的請求沒有得到回應
- **THEN** 下載的請求送出時待上傳的事件還沒有多；這次同步之後，待上傳的事件多兩個，依記下的先後，時間戳記一個比一個晚，各是那筆還款的第一個事件，帶著三個單位，沒有根據的版本，第二個的「在不在垃圾桶裡」是「是」；存著的兩筆還款的 ID、內容、在不在垃圾桶裡和最後修改時間都不變

#### Scenario: 上傳，只做一次

- **WHEN** 接著再同步兩次
- **THEN** 第一次上傳的就是那兩個事件，事件 ID 不變；第二次沒有再寫事件，API 上這兩筆還款各只有一個事件

#### Scenario: 沒有網路

- **WHEN** 那支手機沒有網路時同步 Brisbane，之後有了網路再同步
- **THEN** 第一次之後待上傳的事件和之前一樣，兩筆還款仍沒有紀錄；第二次下載之後才寫出那兩個事件，並在同一次同步上傳

#### Scenario: 下載停在讀不了的事件

- **WHEN** Taylor 的手機的 Brisbane 存著一筆本機資料沒有紀錄的 Taylor 還 Casey 50.00 USD；Casey 的手機上傳了一個鑰匙世代 2 的事件，Taylor 的手機沒有那個世代的群組鑰匙，同步兩次；之後替 Taylor 的手機存下那個世代的群組鑰匙，再同步，Casey 的手機接著同步
- **THEN** 前兩次同步都沒有寫事件，也沒有上傳，Casey 的手機沒有這筆還款；有了鑰匙的那次同步，下載讀到最後之後寫出這筆還款的第一個事件並上傳，之後 Casey 的手機存著它；停下的事件是格式版本 2 的事件時，前兩次同步也一樣不寫

#### Scenario: API 已經有這筆還款的事件

- **WHEN** Taylor 的手機留下一份本機資料的備份，那時它存著的 Taylor 還 Casey 50.00 USD 沒有紀錄；之後它同步，送出這筆還款的第一個事件；Casey 的手機把它改成 60.00、再刪除它，並同步；Taylor 的手機的本機資料回到那份備份，再同步
- **THEN** Taylor 的手機沒有替這筆還款寫事件；同步之後它在兩支手機上都是 6000 USD、在垃圾桶裡，淨額都不算它

#### Scenario: 下載之前刪除

- **WHEN** Taylor 的手機存著一筆沒有紀錄的 Taylor 還 Casey 50.00 USD，沒有網路時在它的明細選「Delete」；之後有了網路，兩支手機同步到沒有新的事件
- **THEN** 刪除時待上傳的事件多一個，只改「在不在垃圾桶裡」，值是「是」，沒有根據的版本（SYNC-423.1）；Taylor 的手機同步的下載之後再多一個，時間戳記比較晚，帶著日期 `2026-10-30` 和金額那一組 5000 USD、付款的人 Taylor、收款的人 Casey，都沒有根據的版本，沒有帶「在不在垃圾桶裡」；之後的同步沒有再替它寫事件，API 上這筆還款有這兩個事件；兩支手機都存著這筆還款，都在垃圾桶裡，淨額都不算它

#### Scenario: 下載之前修改

- **WHEN** 那筆沒有紀錄的還款，沒有網路時在 Edit Repayment 把金額改成「60.00」，按 Save；之後兩支手機同步到沒有新的事件
- **THEN** 存檔時待上傳的事件多一個，只帶金額那一組 6000 USD，沒有根據的版本（SYNC-422.1），這支手機記著 6000 USD 是自己的金額修改；下載之後再多一個，帶著日期 `2026-10-30` 和「在不在垃圾桶裡」是「否」，同一個時間戳記，沒有帶金額那一組，自己的金額修改仍是存檔時那一個；同步之後兩支手機上它都是 6000 USD，淨額相同

#### Scenario: 下載之前還原

- **WHEN** 一筆沒有紀錄、在垃圾桶裡的還款，沒有網路時在它的唯讀明細按「Restore」；之後有了網路，兩支手機同步到沒有新的事件
- **THEN** 還原時待上傳的事件多一個，只改「在不在垃圾桶裡」，值是「否」，沒有根據的版本；下載之後再多一個，帶著日期和金額那一組；同步之後兩支手機上它都不在垃圾桶裡，淨額都算它

#### Scenario: 下載之前只改日期，API 已經有這筆還款的事件

- **WHEN** Taylor 的手機留下一份本機資料的備份，那時它存著的 Taylor 還 Casey 50.00 USD 沒有紀錄；之後它同步，送出這筆還款的第一個事件；Casey 的手機把它改成 60.00、再刪除它，兩支手機同步；Taylor 的手機的本機資料回到那份備份，在同步之前把這筆還款的日期改成 `2026-10-29`；兩支手機同步到沒有新的事件
- **THEN** Taylor 的手機只替這筆還款寫了一個事件：只帶日期 `2026-10-29`，沒有根據的版本；下載之後它的紀錄三個單位到齊，沒有再寫事件；兩支手機上它都是 `2026-10-29`、6000 USD、在垃圾桶裡，淨額都不算它：Taylor −3334、Casey +6668、Blake −3334

#### Scenario: 之前收到的還款

- **WHEN** Brisbane 是共同帳本，有 Dinner；本機資料有別支手機的還款的紀錄，三個單位到齊，Brisbane 卻沒有存著它；手機 app 開始同步 Brisbane
- **THEN** Brisbane 存著這筆還款，畫面有它的列「You paid Casey」，你的淨額是「You're owed: $16.66」；沒有因為它多寫事件，它的紀錄不變

#### Scenario: 之前收到、在垃圾桶裡的還款

- **WHEN** 那筆紀錄「在不在垃圾桶裡」是「是」，時間戳記 `T+150000/0/phone-b`
- **THEN** 它列在 Brisbane 的 Deleted Expenses，不算進淨額；Group actions 沒有小圓點和筆數

#### Scenario: 單位沒到齊和被永久刪除的

- **WHEN** 本機資料有一筆只有金額那一組的還款的紀錄，和一筆只有刪除紀錄的；手機 app 開始同步 Brisbane
- **THEN** Brisbane 沒有存著還款

#### Scenario: 還不是共同帳本的群組

- **WHEN** Tokyo 不是共同帳本，有一筆還款；手機 app 同步 Brisbane
- **THEN** 沒有替 Tokyo 的還款寫事件

#### Scenario: 寫到一半寫不進去

- **WHEN** Brisbane 存著兩筆本機資料沒有紀錄的還款；手機 app 同步 Brisbane，下載做完之後替它們寫事件時，本機資料的某一次寫入失敗，之後的寫入也都失敗；之後手機 app 再同步 Brisbane
- **THEN** 寫入失敗的那次同步之後，兩筆還款或者都有事件和紀錄，或者都沒有，看失敗的是不是這個 transaction 裡的寫入；存著的還款不變，沒有哪一筆有紀錄卻沒有事件；之後的同步替兩筆各寫一個事件並上傳，別支手機同步之後存著同樣的兩筆

### Requirement: SYNC-428.1 成員的手機同步之後，還款和淨額都一樣

WHEN 一個共同帳本的成員手機各自記下、修改、刪除或還原還款，之後都和 API 同步到沒有新的事件，the mobile app SHALL 讓每支手機上這個共同帳本存著的還款一模一樣：同樣的 ID，每一筆的日期、金額、幣別、還的人、收的人和在不在垃圾桶裡都相同；所以每支手機算出的每位成員每個幣別的淨額也相同（groups 的 GROUPS-71.3），每個人的淨額都是 0 時，每支手機都顯示「Settled up」（GROUPS-69.6）。兩支手機沒有網路時各自改了同一筆還款，同步之後也一樣：同一個單位留下時間戳記比較晚的那一個（SYNC-382.1），自己的金額修改被蓋掉的那支手機上，這筆還款需要確認（SYNC-424.1）。還款的事件和其他事件一樣加密之後才上傳（SYNC-67.1）：API 收到和存下的內容裡沒有還的人和收的人的成員 ID，也沒有金額。

#### Scenario: 記下的還款到了另一支手機

- **WHEN** Taylor 和 Casey 的手機都有 Brisbane 和 Dinner；Taylor 的手機記下 Taylor 還 Casey 50.00 USD，兩支手機先後同步
- **THEN** Casey 的手機存著同一筆還款：ID、日期、5000 USD、還的人 Taylor、收的人 Casey 都相同；兩支手機算出的淨額都是 Taylor +1666、Casey +1668、Blake −3334

#### Scenario: 結清

- **WHEN** Taylor 的手機記下 Taylor 還 Casey 33.34 USD，Casey 的手機記下 Blake 還 Casey 33.34 USD，兩支手機同步到沒有新的事件
- **THEN** 兩支手機都存著這兩筆還款，每個人的淨額都是 0

#### Scenario: 修改、刪除和還原

- **WHEN** 兩支手機都有那筆 50.00 的還款之後，Taylor 的手機把金額改成 60.00，Casey 的手機刪除它，兩支手機同步到沒有新的事件；之後 Taylor 的手機還原它，兩支手機再同步
- **THEN** 第一次之後，兩支手機上它都在垃圾桶裡、6000 USD，淨額都不算它；第二次之後，兩支手機上它都不在垃圾桶裡，淨額都是 Taylor +2666、Casey +668、Blake −3334

#### Scenario: 沒有網路時各自改金額

- **WHEN** 兩支手機都有那筆 50.00 的還款之後都沒有網路，Taylor 的手機先把金額改成 60.00，Casey 的手機後把金額改成 90.00；兩支手機有了網路，同步到沒有新的事件
- **THEN** 兩支手機上它都是 9000 USD；Taylor 的手機上它需要確認，Casey 的手機上不需要

#### Scenario: 之前記下的還款

- **WHEN** Taylor 的手機的 Brisbane 存著一筆本機資料沒有紀錄的還款（SYNC-427.2），兩支手機先後同步
- **THEN** Casey 的手機也存著它，兩支手機的淨額相同

#### Scenario: API 看不到誰還誰多少

- **WHEN** Taylor 的手機記下 Taylor 還 Casey 4321.09 USD 之後同步
- **THEN** 上傳的請求和 API 的資料庫裡，都找不到 Taylor 和 Casey 的成員 ID，也找不到 `432109`；用 Brisbane 的群組鑰匙解開 API 存下的那個事件，得到的是這筆還款的第一個事件


### Requirement: SYNC-439.1 替紀錄還缺單位的還款寫的事件太大時不寫

IF 同步下載之後要替一筆紀錄還缺單位的還款寫的事件（SYNC-427.2）大小超過 65,536 bytes（SYNC-27.2），THEN the mobile app SHALL 不寫這個事件，不替它取時間戳記，不改這筆還款的紀錄、存著的還款和這支手機記著的自己的金額修改，也不跳出提示框；其他還款照常處理，這次同步照常上傳。這樣的還款只會來自被改過的匯出檔：還的人或收的人的 ID 很長，或這筆還款自己的 ID 很長，本機資料又沒有它的紀錄（backup 的 BACKUP-31.1 不限制共同帳本的還款記在誰下面，也不限制還款的 ID 多長，BACKUP-45.2 只擋不合 SYNC-451.1 的）。它就只在這支手機上，照樣顯示、照樣算進這支手機的淨額，別支手機看不到它，和太大的店家一樣（SYNC-411.1）；之後每次同步照 SYNC-427.2 再試一次，結果相同，到使用者在 Edit Repayment 把還的人和收的人換成寫得出事件的成員為止；自己的 ID 很長的還款每一個事件都帶著那個 ID，每次同步都不寫。IF 使用者對一筆還款的變更要寫的事件超過 65,536 bytes——存下 Edit Repayment 的修改（SYNC-422.1）或選 Use Mine（SYNC-425.1）——THEN the mobile app SHALL 照 SYNC-27.2 不儲存這次變更，不留下任何事件，並跳出 ledger 的 LEDGER-348.1 的提示框，標題「Unable to Save Repayment」、內容「Your repayment could not be saved. Please try again.」，Edit Repayment 保持開啟並保留輸入。刪除和還原只寫「在不在垃圾桶裡」（SYNC-423.1），事件不帶還的人和收的人，不會因為它們的 ID 而太大。

#### Scenario: ID 很長的還款

- **WHEN** Brisbane 是共同帳本，存著兩筆本機資料沒有紀錄的還款：先記下的那一筆，還的人是 70,000 個「a」的 ID、收的人是 Casey、20.00 USD；後記下的是 Taylor 還 Casey 50.00 USD；手機 app 同步 Brisbane 兩次
- **THEN** 沒有提示框，同步照常做完；只替 Taylor 還 Casey 的那一筆寫了第一個事件，一次，並上傳；那筆 ID 很長的還款仍存著，內容不變，仍沒有紀錄，Brisbane 的畫面仍有它的列，Balances 仍算它

#### Scenario: 還款自己的 ID 很長

- **WHEN** 先記下的那一筆改成還款自己的 ID 是 70,000 個「a」，還的人和收的人是 Taylor 和 Casey；手機 app 同步 Brisbane
- **THEN** 沒有提示框；只替另一筆寫了第一個事件並上傳；ID 很長的那一筆仍存著，內容不變，仍沒有紀錄

#### Scenario: 修改 ID 很長的還款

- **WHEN** 那筆 ID 很長的還款，在 Edit Repayment 把金額改成「30」，按 Save
- **THEN** 跳出「Unable to Save Repayment」和「Your repayment could not be saved. Please try again.」，Edit Repayment 仍開著，金額仍是「30」；存著的還款仍是 20.00 USD，沒有事件

#### Scenario: 換成成員之後

- **WHEN** 在那筆還款的 Edit Repayment 把 From 換成 Blake，按 Save，再同步 Brisbane
- **THEN** 存下了，表單關閉；同步之後這筆還款的紀錄三個單位到齊，別支手機同步之後也存著它

### Requirement: SYNC-440.1 同步開始時，存著的還款和它的紀錄不同就照紀錄

WHEN 手機 app 開始同步一個共同帳本，the mobile app SHALL 在這次同步送出第一個請求之前，和 SYNC-427.2 把之前收到的還款存成群組的還款在同一個 SQLite transaction 裡，替這個共同帳本每一筆存著、本機資料也有它的紀錄的還款，讓存著的這一筆是套用那筆紀錄的結果（SYNC-389.3）：紀錄有的單位，存著的值和它不同時換成紀錄的值——日期、金額那一組（金額、幣別、還的人和收的人）、在不在垃圾桶裡；紀錄還沒有的單位留著存著的值；紀錄是刪除紀錄，也就是群組已經把它永久刪除時，存著的這一筆從本機資料刪掉。這樣的還款是這個 build 之前的 app 留下的：它把收到的還款只存在紀錄裡，不改存著的還款，所以兩支手機存著同一個 ID 的還款時，例如都匯入過同一份較早的匯出檔，別支手機送出的那一筆的紀錄就和這支手機存著的並排著；紀錄到齊的還款 SYNC-427.2 不再替它寫事件，不這樣做，兩支手機會一直顯示不同的金額。換了之後，它的 ID 和它在同一天裡的先後不變；最後修改時間是紀錄的單位裡最晚的時間戳記的毫秒，比原本記著的早時不改；「在不在垃圾桶裡」從否變成是時，它排到 Deleted Expenses 的最上面，算這支手機看過（groups 的 GROUPS-175.3），從是變成否時回到群組的畫面，和 SYNC-427.2 存下之前收到的還款時一樣；不寫事件，紀錄不變，不記成自己的金額修改，也不記成被蓋掉過的還款（SYNC-424.1）；開著的畫面不必重新啟動就照新的資料顯示。存著的值和紀錄的單位都相同的、本機資料沒有紀錄的（SYNC-427.2）和別的群組的還款都不動；唯讀副本不同步（SYNC-302.1），它的還款不動。這次同步的請求失敗、手機沒有網路時也已經換好。紀錄還缺的單位，之後照 SYNC-427.2 在下載做完之後用存著的值寫成事件。所以開始同步之後，這支手機存著的每一筆還款，紀錄有的單位都是紀錄的值；讀過同樣事件的手機存著同樣的還款，算出同樣的淨額（SYNC-428.1）。

#### Scenario: 存著的和紀錄不同

- **WHEN** Brisbane 是共同帳本，有 Dinner；這支手機存著 Taylor 還 Casey 50.00 USD，本機資料卻有同一個 ID 的還款的紀錄，三個單位到齊，金額那一組是 6000 USD、付款的人 Taylor、收款的人 Casey；手機沒有網路時手機 app 開始同步 Brisbane
- **THEN** 存著的這筆還款是 6000 USD，ID 不變，它的列是「$60.00」，你的淨額是「You're owed: $26.66」；沒有因為它多寫事件，它的紀錄不變；它不需要確認

#### Scenario: 日期、還的人和幣別也照紀錄

- **WHEN** 這支手機存著 Taylor 還 Blake 5000 JPY，日期 `2026-10-29`，本機資料卻有同一個 ID 的還款的紀錄，三個單位到齊：日期 `2026-10-31`，金額那一組是 6000 USD、付款的人 Blake、收款的人 Casey；手機沒有網路時手機 app 開始同步 Brisbane
- **THEN** 存著的這筆還款是 Blake 還 Casey 6000 USD，日期 `2026-10-31`，它的列是「Blake paid Casey」，你的淨額是「You owe: $33.34」；沒有寫事件，紀錄不變

#### Scenario: 紀錄說它在垃圾桶裡

- **WHEN** 那筆紀錄「在不在垃圾桶裡」是「是」，這支手機存著的卻不在垃圾桶裡；手機 app 開始同步 Brisbane
- **THEN** 這筆還款不在 Brisbane 的畫面上，你的淨額不算它；它列在 Brisbane 的 Deleted Expenses，Group actions 沒有小圓點和筆數

#### Scenario: 紀錄說它不在垃圾桶裡

- **WHEN** 那筆紀錄「在不在垃圾桶裡」是「否」，這支手機存著的 Taylor 還 Casey 50.00 USD 卻在垃圾桶裡；手機 app 開始同步 Brisbane
- **THEN** 這筆還款回到 Brisbane 的畫面，你的淨額是「You're owed: $16.66」；Brisbane 的 Deleted Expenses 沒有它；沒有寫事件

#### Scenario: 紀錄還缺單位

- **WHEN** 這支手機存著 Taylor 還 Casey 50.00 USD，日期 `2026-10-30`，它的紀錄只有金額那一組，是 6000 USD；手機沒有網路時手機 app 開始同步 Brisbane
- **THEN** 存著的這筆還款是 6000 USD，日期仍是 `2026-10-30`，不在垃圾桶裡；沒有寫事件

#### Scenario: 群組已經永久刪除它

- **WHEN** 這支手機存著 Taylor 還 Casey 50.00 USD，本機資料卻只有它的刪除紀錄；手機 app 開始同步 Brisbane
- **THEN** Brisbane 沒有存著這筆還款，畫面和 Deleted Expenses 都沒有它的列，你的淨額是「You owe: $33.34」；沒有替它寫事件

#### Scenario: 最後修改時間

- **WHEN** 這支手機存著 Taylor 還 Casey 50.00 USD，日期 `2026-10-30`，最後修改時間是 T；本機資料有同一個 ID 的還款的紀錄，三個單位到齊：金額那一組是 6000 USD，它和在不在垃圾桶裡的時間戳記是 T+60000 的，日期是 `2026-10-31`，時間戳記是 T+90000 的；手機 app 開始同步 Brisbane；或存著的那一筆的最後修改時間是 T+75000；或是 T+120000
- **THEN** 存著的這筆還款都是 6000 USD，日期 `2026-10-31`；前兩種它的最後修改時間是 T+90000，最後一種仍是 T+120000

#### Scenario: 兩支手機

- **WHEN** Casey 的手機記下 Taylor 還 Casey 60.00 USD，兩支手機同步；Taylor 的手機的本機資料像這個 build 之前的 app 收到那個事件之後那樣：有那筆 6000 USD 的紀錄，同一個 ID 存著的卻是它自己記下的 50.00 USD；兩支手機再輪流同步
- **THEN** 沒有手機替這筆還款寫事件，API 上的事件沒有變多；兩支手機上它都是 6000 USD，淨額相同：Taylor +2666、Casey +668、Blake −3334

### Requirement: SYNC-441.1 Use Mine 照存檔那一刻的狀態，已經不能這樣改的不存

IF 使用者對支出或還款按「Use Mine」（ledger 的 LEDGER-154.1、LEDGER-386.1），而存檔的那一刻它已經不能這樣改——它的群組成了唯讀副本（SYNC-302.1），它的群組封存了，或它在垃圾桶裡——例如這些事剛發生、畫面還沒照新的資料重畫時按下去，THEN the mobile app SHALL 不寫事件，不取時間戳記，不改存著的這筆支出或還款，也不改這支手機記著的自己的金額修改和被蓋掉過的記號，不跳出提示框；這個檢查和存檔在同一個 SQLite transaction 裡，照那一刻本機資料裡的狀態，不照畫面上次讀到的。之後畫面照這時的資料顯示：唯讀副本的和垃圾桶裡的不算需要確認，沒有標記的區塊（SYNC-302.1、SYNC-424.1，ledger 的 LEDGER-151.1）；封存群組的「Use Mine」停用（LEDGER-154.1、LEDGER-386.1），群組還原之後、它離開垃圾桶之後仍被蓋掉過的又可以選。Keep Current 不寫事件，也不改任何單位（SYNC-131.1、SYNC-425.1），沒有這個限制。

#### Scenario: 群組剛成為唯讀副本

- **WHEN** 需要確認的還款的明細開著，Brisbane 成為唯讀副本，明細還沒重畫時按「Use Mine」；或開著的是需要確認的 Dinner 的明細
- **THEN** 都沒有寫事件，待上傳的事件和按之前一樣；存著的還款仍是 9000 USD，存著的 Dinner 仍是現在的那一組；沒有提示框；這支手機記著的自己的金額修改和被蓋掉過的記號都還在

#### Scenario: 群組剛封存

- **WHEN** 需要確認的還款的明細開著，Brisbane 被封存，明細還沒重畫時按「Use Mine」；或開著的是需要確認的 Dinner 的明細
- **THEN** 都沒有寫事件，存著的金額那一組不變；還原 Brisbane 之後它們仍需要確認，按「Use Mine」照常存下

#### Scenario: 剛被移到垃圾桶

- **WHEN** 需要確認的還款的明細開著，它被移到垃圾桶，明細還沒重畫時按「Use Mine」；或開著的是需要確認的 Dinner 的明細，Dinner 被移到垃圾桶
- **THEN** 都沒有寫事件，存著的金額那一組不變，它們仍在垃圾桶裡；把它們從垃圾桶還原之後，它們又需要確認，區塊的兩邊和之前一樣，按「Use Mine」照常存下

### Requirement: SYNC-45.2 建立群組

WHEN 手機送建立群組的請求，這個群組 ID 還沒有群組，而請求沒有被 SYNC-378.1 拒絕，the API SHALL 記下這個群組：這支手機是它唯一的成員手機，鑰匙世代是 1，沒有事件；並回答建立好了，回應帶著這個群組 ID。

#### Scenario: Taylor 建立 Brisbane

- **WHEN** Brisbane 還沒有建立，Taylor 的手機送 `PUT /groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8`，沒有內容
- **THEN** API 回答建立好了（200），回應帶著這個群組 ID；之後 Taylor 的手機從 cursor 0 下載，得到沒有事件的一頁，Casey 的手機下載則被拒絕，原因是不是成員

#### Scenario: 鑰匙世代是 1

- **WHEN** Brisbane 剛建立，Taylor 的手機用鑰匙世代 2 上傳事件 A，再用鑰匙世代 1 上傳它
- **THEN** 前一次被拒絕，原因是鑰匙世代，回應說群組現在的鑰匙世代是 1；後一次存下，A 的序號是 1

#### Scenario: 一支手機的兩個群組

- **WHEN** Taylor 的手機建立 Brisbane 和 Tokyo，在 Brisbane 上傳 A、B
- **THEN** 兩個群組都建立好了；Tokyo 沒有事件，Brisbane 有 A、B

#### Scenario: 兩支手機各自的群組

- **WHEN** Taylor 的手機建立 Brisbane，Casey 的手機建立 Tokyo
- **THEN** 兩個群組都建立好了；Taylor 的手機下載 Tokyo、Casey 的手機下載 Brisbane 都被拒絕，原因是不是成員

### Requirement: SYNC-46.1 成員手機再建立一次，什麼都不改

WHEN 成員手機送建立它這個群組的請求，the API SHALL 只回答建立好了，群組的成員手機、鑰匙世代、事件和進度都不變，不管這個群組當初是不是它建立的；同一支手機建立同一個群組的幾個請求同時送到時，每一個都回答建立好了，只有一個群組。

#### Scenario: 再送一次

- **WHEN** Brisbane 有事件 A、B、C，Taylor 的手機下載過；之後它再送兩次建立 Brisbane 的請求
- **THEN** 兩次都回答建立好了；A、B、C 和進度都和之前一樣，下一個上傳的事件序號是 4

#### Scenario: 群組不是它建立的

- **WHEN** Casey 的手機是 Brisbane 的成員手機，送建立 Brisbane 的請求
- **THEN** 回答建立好了，群組不變

#### Scenario: 同時送到

- **WHEN** Brisbane 還沒有建立，Taylor 的手機建立它的五個請求同時送到
- **THEN** 五個都回答建立好了；再送一次也不改任何東西，Brisbane 的第一個事件序號是 1

### Requirement: SYNC-47.2 群組 ID 已經是別的手機的群組

IF 建立群組的請求的群組 ID 已經有群組，而送請求的手機不是它的成員手機，THEN the API SHALL 拒絕，原因是不是成員，原本的群組不變。兩支手機同時用同一個還沒有群組的群組 ID 建立時，到了 SYNC-378.1 的上限的手機不建立它，其餘的手機裡剛好一支建立好了；沒有建立好的手機被拒絕，原因是不是成員，不過到了上限的手機，請求在群組建立之前處理到時，原因是建立太多群組。兩支手機都到了上限時，兩支都被拒絕，原因是建立太多群組，這個群組 ID 仍沒有群組。

#### Scenario: 別的手機的群組

- **WHEN** Brisbane 有事件 A、B，Casey 的手機送建立 Brisbane 的請求
- **THEN** 被拒絕，原因是不是成員（403）；Casey 的手機仍不能上傳和下載 Brisbane 的事件，Taylor 的手機下載到的仍是 A、B

#### Scenario: 同時建立

- **WHEN** 五個還沒有群組的群組 ID，各由 Taylor 和 Casey 的手機同時送建立的請求
- **THEN** 每個群組 ID 都剛好一支手機得到建立好了，另一支被拒絕，原因是不是成員；之後只有建立好的那一支下載得到這個群組

#### Scenario: 一支手機到了上限

- **WHEN** Taylor 的手機在 T 建立了五個群組；另外五個還沒有群組的群組 ID，各由 Taylor 和 Casey 的手機同時送建立的請求
- **THEN** 五個都是 Casey 的手機建立好了；Taylor 的手機每一個都被拒絕，原因是建立太多群組或不是成員；之後 Casey 的手機下載得到這五個群組，Taylor 的手機下載被拒絕，原因是不是成員

#### Scenario: 兩支手機都到了上限

- **WHEN** Taylor 和 Casey 的手機在 T 各建立了五個群組，接著同時送建立 Tokyo 的請求
- **THEN** 兩個都被拒絕，原因是建立太多群組，要等 86,400,000 毫秒；Tokyo 沒有群組：在 T+86,400,000 Casey 的手機建立 Tokyo，建立好了

### Requirement: SYNC-378.1 一支手機 24 小時內最多建立 5 個群組

IF 手機送建立群組的請求，這個群組 ID 還沒有群組，而這支手機已經有 5 筆建立群組的紀錄，記下的時間在 API 的時間之前不到 86,400,000 毫秒（24 小時），THEN the API SHALL 拒絕，原因是建立太多群組（429），不建立群組，並在回應裡帶著要等的毫秒數：那 5 筆裡最早的一筆，離滿 86,400,000 毫秒還有多久；回應是 `{"error":"too-many-groups","retryAfterMs":<毫秒數>}`。建立群組的紀錄，是 API 照 SYNC-45.2 記下一個新的群組時，在同一個 transaction 裡替送請求的手機記下的一筆：它的裝置 ID 和那時 API 的時間，不帶群組 ID。所以只有讓 API 記下新的群組的請求才算：成員手機再建立自己的群組（SYNC-46.1）沒有記下新的群組，不算，也不會因此被拒絕；被拒絕的建立群組的請求不算，不管原因是什麼；看的是 API 的時間，不是請求時間。紀錄不屬於群組：之後這支手機退出、被移除或被取代，或群組被刪除（sharing 的 SHARING-255.1），紀錄都留著，到清除刪掉它為止（SYNC-379.1）。同時送到的建立群組的請求也一樣：一支手機的建立群組的紀錄，任何 86,400,000 毫秒內都不超過 5 筆。這個上限只限制建立新的群組：一支手機是幾個群組的成員手機、它的上傳和下載，和別支手機建立群組，都不受它影響。

#### Scenario: 第六個

- **WHEN** Taylor 的手機在 T、T+1,000、T+2,000、T+3,000 和 T+4,000 各建立一個群組，在 T+10,000 再建立一個
- **THEN** 前五個都建立好了；第六個被拒絕，原因是建立太多群組（429），回應是 `{"error":"too-many-groups","retryAfterMs":86390000}`，沒有建立群組：Taylor 的手機下載它被拒絕，原因是不是成員，Casey 的手機接著用這個群組 ID 建立群組，建立好了

#### Scenario: 24 小時之後

- **WHEN** Taylor 的手機在 T、T+1,000、T+2,000、T+3,000 和 T+4,000 各建立一個群組；在 T+86,399,999 用一個新的群組 ID 建立群組，在 T+86,400,000 用同一個群組 ID 再送一次，然後再用另一個新的群組 ID 建立一個
- **THEN** T+86,399,999 的被拒絕，要等 1 毫秒；T+86,400,000 的建立好了，T 的那一筆紀錄不再算；最後一個被拒絕，要等 1,000 毫秒

#### Scenario: 再建立自己的群組

- **WHEN** Taylor 的手機在 T 建立了五個群組，在 T+1,000 再送建立其中一個的請求
- **THEN** 回答建立好了，群組不變；之後建立一個新的群組仍被拒絕，要等 86,399,000 毫秒

#### Scenario: 別的手機的群組

- **WHEN** Taylor 的手機在 T 建立了五個群組，Tokyo 是 Casey 的手機建立的；Taylor 的手機送建立 Tokyo 的請求
- **THEN** 被拒絕，原因是不是成員（403），不是建立太多群組

#### Scenario: 被拒絕的不算

- **WHEN** Taylor 的手機在 T 送三個帶了內容 `{}` 的建立群組的請求，和兩個建立 Casey 的手機的 Tokyo 的請求，都被拒絕；接著建立五個群組
- **THEN** 五個都建立好了

#### Scenario: 退出之後仍算

- **WHEN** Taylor 的手機在 T 建立了五個群組，在 T+1,000 退出這五個群組（sharing 的 SHARING-254.1）；它是每一個的唯一成員手機，所以五個群組都刪除了（SHARING-255.1）；接著它再建立一個新的群組
- **THEN** 被拒絕，原因是建立太多群組，要等 86,399,000 毫秒

#### Scenario: 兩支手機各算各的

- **WHEN** Taylor 的手機在 T 建立了五個群組，Casey 的手機在 T 建立一個群組
- **THEN** Casey 的手機的群組建立好了

#### Scenario: 是別的手機的群組的成員手機不算

- **WHEN** Casey 的手機在 T 建立了五個群組，Taylor 的手機是這五個的成員手機，在每一個上傳一個事件，再從 cursor 0 下載；接著 Taylor 的手機建立五個群組
- **THEN** Taylor 的手機的五個群組都建立好了

#### Scenario: 看的是 API 的時間

- **WHEN** Taylor 的手機在 T 建立了五個群組，每個請求的請求時間都是 T-60,000；在 T+1,000 再建立一個，請求時間是 T+1,000
- **THEN** 被拒絕，原因是建立太多群組，要等 86,399,000 毫秒

#### Scenario: 上傳和下載照常

- **WHEN** Taylor 的手機在 T 建立了 Brisbane 和另外四個群組，建立第六個被拒絕；接著上傳事件 A 到 Brisbane，再從 cursor 0 下載
- **THEN** A 存下，序號是 1；下載得到 A

#### Scenario: 同時送到

- **WHEN** Taylor 的手機建立八個不同的群組的請求同時送到；這樣一輪接一輪，每一輪 API 的時間比前一輪晚 86,400,000 毫秒
- **THEN** 每一輪都剛好五個建立好了，另外三個被拒絕，原因是建立太多群組，要等 86,400,000 毫秒；那三個群組 ID 都沒有群組：第一輪的三個，Casey 的手機接著都建立好了

#### Scenario: 同一個群組的請求同時送到

- **WHEN** Taylor 的手機在 T 建立了四個群組；接著它建立 Brisbane 的五個請求同時送到，再建立一個新的群組；這樣一輪接一輪，每一輪 API 的時間比前一輪晚 86,400,000 毫秒，每一輪用一個新的群組 ID 代替 Brisbane
- **THEN** 每一輪建立 Brisbane 的五個都回答建立好了，算一筆紀錄；最後一個被拒絕，原因是建立太多群組，要等 86,400,000 毫秒

#### Scenario: 兩支手機同時建立同一個群組 ID

- **WHEN** 五個還沒有群組的群組 ID，各由 Taylor 和 Casey 的手機同時送建立的請求；接著兩支手機各自一個接一個建立新的群組，直到被拒絕；這樣一輪接一輪，每一輪 API 的時間比前一輪晚 86,400,000 毫秒
- **THEN** 每一輪，每支手機接著建立好的群組數，剛好是 5 減去它在那五個裡建立好的個數：沒有建立好的那幾個不算（SYNC-47.2）；之後的一個被拒絕，原因是建立太多群組，要等 86,400,000 毫秒

### Requirement: SYNC-48.1 群組 ID 寫法不對，或建立群組的請求帶了內容

IF 事件 API 的請求裡的群組 ID 不是小寫的第 4 版 UUID，或建立群組的請求帶了內容，THEN the API SHALL 拒絕，原因是內容不對。所以建立群組的請求帶不了名稱。

#### Scenario: 群組 ID 的寫法

- **WHEN** Taylor 的手機用這些群組 ID 建立群組、上傳或下載：大寫的 `9B2F6C1E-8D47-4F3A-B1C5-2E7D90A4F6B8`、第 1 版的 `9b2f6c1e-8d47-1f3a-b1c5-2e7d90a4f6b8`、變體不對的 `9b2f6c1e-8d47-4f3a-c1c5-2e7d90a4f6b8`、沒有連字號的 `9b2f6c1e8d474f3ab1c52e7d90a4f6b8`、少最後一個字元的，或 `brisbane`
- **THEN** 都被拒絕，原因是內容不對（400）

#### Scenario: 帶了名稱

- **WHEN** Brisbane 還沒有建立，Taylor 的手機送建立它的請求，內容是 `{"name":"Brisbane"}`、`{"groupId":"9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8"}`、`{}`，或一個 byte `00`
- **THEN** 都被拒絕，原因是內容不對；沒有建立群組，資料庫裡找不到「Brisbane」；之後不帶內容再送，就建立好了

#### Scenario: 成員手機再建立時帶了內容

- **WHEN** Taylor 的手機再送建立 Brisbane 的請求，內容是 `{"name":"Brisbane"}`
- **THEN** 被拒絕，原因是內容不對，資料庫裡找不到「Brisbane」

### Requirement: SYNC-49.3 不是成員手機的手機不能上傳和下載

IF 上傳或下載的請求打的群組沒有把這支手機記成成員手機，或沒有這個群組，THEN the API SHALL 拒絕，原因是不是成員；這兩種情況的回應一模一樣，所以不是成員手機的手機分不出這個群組存不存在。只有被接手的手機和被換機取代的手機不同（sharing 的 SHARING-305.1、SHARING-317.1）：它得到的狀態碼和內容一樣，回應另外帶著標頭 `x-replaced`，值分別是 `takeover` 和 `transfer`；它原本就是這個群組的成員手機，知道這個群組存在。

#### Scenario: 不是成員手機

- **WHEN** Brisbane 有事件 A、B，Casey 的手機上傳事件 C 到 Brisbane，再從 cursor 0 下載 Brisbane
- **THEN** 兩個請求都被拒絕，原因是不是成員（403）；Brisbane 仍只有 A、B

#### Scenario: 分不出群組存不存在

- **WHEN** Brisbane 有三個事件，Tokyo 還沒有建立；Casey 的手機對兩個群組各送：上傳一個新事件、上傳 Brisbane 已經有的事件、用鑰匙世代 2 上傳一個新事件，以及從 cursor 0、3、4 下載
- **THEN** 十二個請求都被拒絕，原因是不是成員；兩個群組得到的回應一模一樣

#### Scenario: 別的群組的成員手機

- **WHEN** Taylor 的手機建立了 Brisbane，Casey 的手機建立了 Tokyo
- **THEN** Casey 的手機上傳到 Brisbane、Taylor 的手機上傳到 Tokyo 和下載 Tokyo，都被拒絕，原因是不是成員

#### Scenario: 成為成員手機之後

- **WHEN** Brisbane 有 Taylor 的手機上傳的事件 A；Casey 的手機下載被拒絕，成為 Brisbane 的成員手機之後上傳事件 B，再從 cursor 0 下載
- **THEN** B 存下，序號是 2；Casey 的手機下載到 A 和 B

#### Scenario: 同樣的請求，換一支手機

- **WHEN** Casey 的手機不是 Brisbane 的成員手機，上傳事件 A；Taylor 的手機上傳內容一模一樣的請求
- **THEN** Casey 的被拒絕，原因是不是成員；Taylor 的存下，A 的序號是 1

#### Scenario: 被接手的手機

- **WHEN** Casey 的手機是 Brisbane 的成員手機，被接手的請求移除了（SHARING-300.1）；它上傳一個新事件，再從 cursor 0 下載。另一支註冊過、從來不是成員手機的手機對 Brisbane 和還沒有建立的 Tokyo 各從 cursor 0 下載
- **THEN** 四個請求都被拒絕，原因是不是成員（403），內容一模一樣；Casey 的手機的兩個回應有標頭 `x-replaced: takeover`，另一支手機的兩個回應都沒有這個標頭

#### Scenario: 被換機取代的手機

- **WHEN** Casey 的手機是 Brisbane 的成員手機，被完成換機的請求換掉了（SHARING-314.2）；它上傳一個新事件，再從 cursor 0 下載
- **THEN** 兩個請求都被拒絕，原因是不是成員（403），內容和從來不是成員手機的手機得到的一模一樣；兩個回應都有標頭 `x-replaced: transfer`

### Requirement: SYNC-50.1 上傳的事件依請求的順序拿到序號並存下

WHEN 成員手機上傳事件，而請求沒有被 SYNC-54.1 到 SYNC-56.1 拒絕，the API SHALL 依請求裡的順序，給這個群組還沒有的每個事件群組的下一個序號，一個群組的第一個事件是 1；存下它的事件 ID 和原樣的內容，並記下上傳的裝置 ID、請求說的鑰匙世代、大小和收到時間，同一個請求的事件收到時間都相同；再依請求的順序回答每個事件的事件 ID 和序號。一個請求的事件一起存下：其中任何一個存不進去，就一個都不留下。

#### Scenario: 三個事件

- **WHEN** API 的時間是 T+5,000 時，Taylor 的手機上傳 A、B、C 到 Brisbane
- **THEN** API 回答 A、B、C 的序號是 1、2、3（200）；之後從 cursor 0 下載，三個事件依序帶著各自的事件 ID、序號 1、2、3、Taylor 的手機的裝置 ID、鑰匙世代 1、收到時間 1794983525000 和上傳時的內容

#### Scenario: 之後的上傳

- **WHEN** 接著在 T+9,000 上傳 D、E
- **THEN** D、E 的序號是 4、5，收到時間是 T+9,000；A、B、C 的收到時間仍是 T+5,000

#### Scenario: 100 個事件

- **WHEN** 一個請求上傳 100 個事件
- **THEN** 它們的序號依請求裡的順序是 1 到 100

#### Scenario: 內容照原樣

- **WHEN** 上傳的五個事件，內容分別是 41 個 `00`、`00` 到 `ff` 這 256 bytes、`{"not":"ciphertext","note":"晚餐 🍜 at the corner"}` 的 UTF-8 編碼（55 bytes）、1,000 個 `00`，和 65,536 個隨機的 bytes
- **THEN** 都存下；下載到的內容和上傳的一模一樣

#### Scenario: API 的時間在存的時候往前走

- **WHEN** API 的時間每讀一次就晚 1 毫秒，Taylor 的手機先後上傳兩個請求，各帶五個事件
- **THEN** 前五個事件的收到時間都相同，後五個也都相同，而且比前五個的晚

#### Scenario: 每個群組各自編號

- **WHEN** Taylor 的手機在 Brisbane 上傳三個事件，在 Tokyo 上傳兩個
- **THEN** Brisbane 的序號是 1、2、3，Tokyo 的是 1、2；兩個群組各下載到自己的事件

#### Scenario: 上傳的裝置

- **WHEN** Casey 的手機也是 Brisbane 的成員手機；Taylor 的手機在 T 上傳 A、B，Casey 的手機在 T+3,000 上傳 C、D
- **THEN** C、D 的序號是 3、4；兩支手機從 cursor 0 都下載到 A、B、C、D，A、B 帶著 Taylor 的手機的裝置 ID，C、D 帶著 Casey 的手機的裝置 ID 和收到時間 T+3,000

### Requirement: SYNC-51.1 群組已經有的事件只存一次

WHEN 上傳的請求裡有這個群組已經有的事件 ID，the API SHALL 不再存這個事件，回答它原本的序號；原本存下的內容、上傳的裝置 ID、鑰匙世代和收到時間都不變，不管這次的內容和鑰匙世代是什麼、送請求的是哪一支成員手機；請求裡群組還沒有的事件照 SYNC-50.1 存下。同一個事件同時送到幾次時也只存一次，每個請求都得到同一個序號。事件 ID 只和同一個群組的事件比。

#### Scenario: 重傳

- **WHEN** Taylor 的手機在 T 上傳 A、B、C 之後，在 T+4,000 把同樣的三個事件再上傳兩次
- **THEN** 兩次都回答序號 1、2、3；Brisbane 仍只有這三個事件，收到時間是 T

#### Scenario: 換了內容和鑰匙世代

- **WHEN** Brisbane 有 A、B，Taylor 的手機用鑰匙世代 7 上傳事件 ID 和它們相同、內容不同的兩個事件
- **THEN** API 回答序號 1、2，沒有因為鑰匙世代拒絕；下載到的 A、B 仍是原本的內容，鑰匙世代是 1

#### Scenario: 有舊有新

- **WHEN** Brisbane 有 T 上傳的 A、B、C，一個請求在 T+4,000 依序上傳 B、D、A、E
- **THEN** 回答的序號依序是 2、4、1、5；D、E 存下，收到時間是 T+4,000

#### Scenario: 同時送到

- **WHEN** Taylor 和 Casey 的手機都是 Brisbane 的成員手機，各把請求送到自己的一個 API，兩個 API 連同一個真的 PostgreSQL；連續 20 輪，每一輪兩支手機同時上傳同一個新的事件 ID，內容各不相同
- **THEN** 每一輪的兩個請求都得到同一個序號，第 n 輪是 n；Brisbane 每一輪只多一個事件，它的內容和上傳的裝置 ID 出自同一支手機

#### Scenario: 別的群組的事件 ID

- **WHEN** Brisbane 有事件 A、B，Taylor 的手機用 B 的事件 ID 和別的內容上傳到 Tokyo
- **THEN** 它在 Tokyo 是新的事件，序號是 1；Brisbane 的 B 不變

#### Scenario: 別支成員手機上傳同一個事件 ID

- **WHEN** Brisbane 有 Taylor 的手機上傳的事件 A，Casey 的手機也是成員手機，用 A 的事件 ID 和別的內容上傳
- **THEN** API 回答序號 1；下載到的 A 仍是 Taylor 的手機上傳的內容，帶著 Taylor 的手機的裝置 ID

### Requirement: SYNC-52.1 同時上傳時，序號不重複也不跳號

The API SHALL 讓一個群組給事件的序號從 1 起一個接一個，沒有重複也沒有缺號，幾個上傳同時進行時也一樣：每個請求新存下的事件拿到連續的序號，順序是請求裡的順序；而且下載回傳序號是 n 的事件時，這個群組序號比 n 小的事件都已經存好了，所以照 cursor 一頁一頁下載的手機，不會漏掉之後才存好的事件。

#### Scenario: 兩支手機同時上傳，另外兩支同時下載

- **WHEN** Taylor、Casey 和另外兩支手機都是 Brisbane 的成員手機；每支手機的請求各送到自己的一個 API，四個 API 連同一個真的 PostgreSQL，各有自己的連線，像 Workers 上每個請求那樣；Taylor 和 Casey 的手機各有 45 個上傳請求，每個帶 3 個新的事件，分三批送出，每一批是兩支手機各 15 個請求同時送出；另外兩支手機同時一直從自己的 cursor 下載，每拿到一頁就把 cursor 移到那一頁最後一個事件的序號
- **THEN** 每個上傳請求的 3 個事件拿到連續的序號，順序是請求裡的順序；270 個事件的序號是 1 到 270，各出現一次；下載的兩支手機拿到的每一頁都從 cursor 的下一個序號開始，中間沒有缺號，最後各自依序拿到這 270 個事件各一次，每個都帶著上傳它的那支手機的裝置 ID

### Requirement: SYNC-53.1 上傳的請求內容的判定

The domain package SHALL 判定一個值是不是上傳的請求內容，the API 用這個判定檢查每個上傳的請求（SYNC-54.1）：值剛好有一個鑰匙世代和一串事件、沒有別的東西時才是；鑰匙世代是 1 到 9,007,199,254,740,991 之間的整數；事件有 1 到 100 個，每個剛好有一個事件 ID 和一段內容，事件 ID 是小寫的第 4 版 UUID，彼此都不相同，內容是 41 到 65,536 bytes 的小寫十六進位寫法。

#### Scenario: 是上傳的請求內容

- **WHEN** 值是鑰匙世代 1 和一個事件；鑰匙世代 1 和 100 個事件 ID 各不相同的事件；事件的內容是 41 bytes（41 個 `00`、41 個 `ff`）、`0123456789abcdef` 重複六次，或 65,536 bytes；鑰匙世代是 2、1000 或 9007199254740991；兩個欄位的順序對調；或兩個事件的事件 ID 不同、內容相同
- **THEN** 都是

#### Scenario: 不是物件

- **WHEN** 值是空值、沒有值、布林值、數字、文字、陣列或函式
- **THEN** 都不是

#### Scenario: 欄位

- **WHEN** 值是空的物件，少了鑰匙世代或事件，或多帶一個名稱、群組 ID 或任何別的欄位
- **THEN** 都不是

#### Scenario: 鑰匙世代

- **WHEN** 鑰匙世代是 0、-1、1.5、9007199254740992、不是數字的值（NaN）、無限大、文字 `1`、空值、布林值或陣列
- **THEN** 都不是

#### Scenario: 事件的個數

- **WHEN** 事件是空的陣列，有 101 個或 1,000 個，或不是陣列
- **THEN** 都不是

#### Scenario: 事件

- **WHEN** 其中一個事件不是物件，是空的物件，少了事件 ID 或內容，或多帶裝置 ID、序號或鑰匙世代，其他的事件都對
- **THEN** 都不是

#### Scenario: 事件 ID

- **WHEN** 事件 ID 是大寫的、第 1 版的、變體不對的、沒有連字號的、多一個或少一個字元的、前面有空白或後面有換行的、外面有大括號的、`event-1`、空的文字，或不是文字
- **THEN** 都不是

#### Scenario: 內容

- **WHEN** 內容是空的文字、1 byte 的 `00`、40 bytes，或 65,537 bytes；或長度在範圍裡，卻是奇數個字元、大寫、大小寫混用、`zz`、`0x` 開頭、前後有空白或換行、Base64（結尾是 `AAE=`）；或不是文字
- **THEN** 都不是

#### Scenario: 事件 ID 重複

- **WHEN** 兩個事件的事件 ID 相同，內容相同或不同，相鄰或隔著別的事件，或是 100 個事件裡的最後兩個
- **THEN** 都不是

### Requirement: SYNC-54.1 上傳的請求內容不對

IF 上傳的請求的內容不是 UTF-8 的 JSON，或它寫的值不是上傳的請求內容（SYNC-53.1），THEN the API SHALL 拒絕，原因是內容不對，請求裡的事件一個都不存。所以超過 65,536 bytes 或不到 41 bytes 的事件、超過 100 個事件的請求，和多帶一個名稱的請求都存不進去。

#### Scenario: 事件太大

- **WHEN** Taylor 的手機上傳一個 65,537 bytes 的事件，再上傳一個 65,536 bytes 的事件
- **THEN** 前者被拒絕，原因是內容不對（400）；後者存下，序號是 1

#### Scenario: 事件太小

- **WHEN** Taylor 的手機上傳一個 40 bytes 的事件，再上傳一個 41 bytes 的事件
- **THEN** 前者被拒絕，原因是內容不對；後者存下，序號是 1

#### Scenario: 事件太多

- **WHEN** 一個請求上傳 101 個事件，另一個上傳 100 個
- **THEN** 前者被拒絕，一個事件都沒有存下；後者存下，序號是 1 到 100

#### Scenario: 不是 JSON，或不是物件

- **WHEN** 上傳的內容是空的、`hello`、少了最後一個字元的 JSON、不是 UTF-8 的 bytes `fffe7b7d`、一個陣列、一段 JSON 的文字或 `null`
- **THEN** 都被拒絕，原因是內容不對

#### Scenario: 欄位和值

- **WHEN** 上傳的內容少了鑰匙世代或事件；事件是空的陣列或不是陣列；鑰匙世代是 0、-1、1.5、文字 `1` 或 9007199254740992；多帶一個群組名稱；某個事件不是物件、少了事件 ID 或內容、多帶裝置 ID 或序號；事件 ID 是大寫的、第 1 版的、`event-1` 或數字；內容是空的文字、1 byte、40 bytes、大寫的、奇數個字元、`zz`、Base64 或數字的陣列
- **THEN** 都被拒絕，原因是內容不對，Brisbane 沒有事件

#### Scenario: 事件 ID 重複

- **WHEN** 一個請求依序上傳 A、B、A；另一個請求上傳 A 和事件 ID 與它相同、內容不同的事件
- **THEN** 都被拒絕，原因是內容不對；之後上傳 A、B，序號是 1、2

#### Scenario: 一個不對，全部不存

- **WHEN** 一個請求依序上傳 A、一個 65,537 bytes 的事件和 B；另一個請求上傳 A、B 和內容是空的 C
- **THEN** 都被拒絕；之後上傳 A、B、C，序號是 1、2、3

#### Scenario: 寫法不同的 JSON

- **WHEN** 上傳的內容多了空白和換行，欄位的順序也不同
- **THEN** 照常存下

#### Scenario: 已經有的事件也要寫對

- **WHEN** Brisbane 有事件 A，一個請求用 A 的事件 ID 上傳空的內容
- **THEN** 被拒絕，原因是內容不對

### Requirement: SYNC-55.1 鑰匙世代不是群組現在的鑰匙世代

IF 上傳的請求裡有這個群組還沒有的事件，而請求的鑰匙世代不是群組現在的鑰匙世代，THEN the API SHALL 拒絕，原因是鑰匙世代，回應帶著群組現在的鑰匙世代，請求裡的事件一個都不存。

#### Scenario: 別的鑰匙世代

- **WHEN** Brisbane 的鑰匙世代是 1，Taylor 的手機用鑰匙世代 2、3 或 9007199254740991 上傳 A、B
- **THEN** 被拒絕，原因是鑰匙世代（409），回應說群組現在的鑰匙世代是 1；A、B 沒有存下，之後用鑰匙世代 1 上傳，序號是 1、2

#### Scenario: 有舊有新

- **WHEN** Brisbane 有 A、B，一個鑰匙世代 2 的請求依序上傳 A、C、B
- **THEN** 被拒絕，原因是鑰匙世代；C 沒有存下，Brisbane 仍只有 A、B

#### Scenario: 事件帶著上傳時的鑰匙世代

- **WHEN** 用鑰匙世代 1 上傳 A、B，再下載
- **THEN** 兩個事件都帶著鑰匙世代 1

### Requirement: SYNC-56.1 群組存滿了

IF 上傳的請求裡這個群組還沒有的事件的大小，加上群組存著的事件的大小，超過 10,485,760 bytes（10 MiB），THEN the API SHALL 拒絕，原因是群組滿了，請求裡的事件一個都不存；加起來剛好 10,485,760 bytes 時照常存下。群組已經有的事件不算，所以重傳不會因為群組滿了被拒絕；每個群組各算各的。

#### Scenario: 存到上限

- **WHEN** Brisbane 存著 159 個 65,536 bytes 的事件，共 10,420,224 bytes；Taylor 的手機依序送五個上傳請求：兩個 65,536 bytes 的事件；一個 65,495 bytes 的事件；兩個 41 bytes 的事件；一個 41 bytes 的事件；又一個 41 bytes 的事件
- **THEN** 第一、三、五個請求被拒絕，原因是群組滿了（413），一個事件都沒有存下；第二、四個請求存下，序號是 160 和 161，這時 Brisbane 存著的事件剛好是 10,485,760 bytes

#### Scenario: 滿了之後

- **WHEN** 接著 Casey 的手機（也是成員手機）上傳一個 41 bytes 的事件；Taylor 的手機把序號 160 和 161 的事件用別的內容再上傳一次，再把序號 161 的事件和一個新的 41 bytes 的事件一起上傳，然後從 cursor 160 下載，並在 Tokyo 上傳一個 65,536 bytes 的事件
- **THEN** Casey 的手機的請求被拒絕，原因是群組滿了；重傳的請求得到序號 160、161；帶著新事件的請求被拒絕，原因是群組滿了；下載照常得到序號 161 的事件；Tokyo 的事件存下，序號是 1

### Requirement: SYNC-57.3 依 cursor 下載一頁

WHEN 成員手機用 cursor 下載一個群組的事件，而請求沒有被 SYNC-59.1 拒絕，cursor 不比群組清到的序號小（SYNC-136.2），群組也不是需要換鑰匙而 cursor 等於群組最新的序號（sharing 的 SHARING-256.1），the API SHALL 回傳一頁：這個群組序號比 cursor 大的事件，從 cursor 的下一個序號起依序號排列、中間不跳過，取到 100 個，或取到下一個事件會讓這一頁的事件大小加起來超過 262,144 bytes 為止；每個事件帶著事件 ID、序號、上傳的裝置 ID、鑰匙世代、收到時間和存下時的內容；並說明這一頁之後這個群組還有沒有事件。每支成員手機拿到的都一樣，自己上傳的事件也在內。回應帶著 `Cache-Control: no-store`，所以同一個 cursor 再問一次，拿到的是那時群組有的事件。

#### Scenario: 五個事件

- **WHEN** Brisbane 有五個事件，Taylor 的手機從 cursor 0、3、4、5 下載
- **THEN** 分別得到序號 1 到 5 的事件、4 和 5、5，和沒有事件的一頁（200）；四頁都說明之後沒有事件了

#### Scenario: 沒有事件的群組

- **WHEN** Brisbane 沒有事件，Taylor 的手機從 cursor 0 下載
- **THEN** 得到沒有事件的一頁，之後沒有事件了

#### Scenario: 一頁最多 100 個事件

- **WHEN** Brisbane 有 250 個 50 bytes 的事件，Taylor 的手機從 cursor 0、100、200、150、149 下載
- **THEN** 分別得到序號 1 到 100、101 到 200、201 到 250、151 到 250、150 到 249 的事件；第一、二、五頁說明之後還有事件，第三、四頁說明沒有了

#### Scenario: 一頁最多 262,144 bytes

- **WHEN** Brisbane 有五個 65,536 bytes 的事件，Taylor 的手機從 cursor 0 和 4 下載
- **THEN** 先得到前四個，剛好 262,144 bytes，之後還有事件；再得到第五個，之後沒有了

#### Scenario: 大小從 cursor 之後算起

- **WHEN** Brisbane 的七個事件大小依序是 41、65,536、65,536、65,536、65,495、41 和 41 bytes，Taylor 的手機從 cursor 0、1、5 下載
- **THEN** 分別得到序號 1 到 5 的事件（剛好 262,144 bytes）、2 到 6（也剛好 262,144 bytes）、6 和 7；前兩頁說明之後還有事件，第三頁說明沒有了

#### Scenario: 只有這個群組的事件

- **WHEN** Brisbane 有兩個事件，Tokyo 有三個
- **THEN** 從 cursor 0 下載 Brisbane 得到它的兩個；從 cursor 2 下載 Tokyo 得到它的第三個

#### Scenario: 每支成員手機拿到的都一樣

- **WHEN** Taylor 的手機在 T 上傳了 A、B，Casey 的手機（也是成員手機）在 T+2,000 上傳了 C、D，兩支手機各從 cursor 0 下載
- **THEN** 兩支都得到 A、B、C、D，帶著的東西也都一樣

#### Scenario: 同一個 cursor 再問一次

- **WHEN** Brisbane 有兩個事件，Taylor 的手機從 cursor 2 下載；之後 Brisbane 多了第三個事件，它再從 cursor 2 下載一次
- **THEN** 第一次得到沒有事件的一頁，第二次得到第三個事件；回應的 `Cache-Control` 是 `no-store`

#### Scenario: 需要換鑰匙的群組

- **WHEN** Brisbane 有三個事件，Casey 的手機（也是成員手機）退出了；Taylor 的手機從 cursor 2 和 cursor 3 下載
- **THEN** cursor 2 得到序號 3 的事件，之後沒有事件了；cursor 3 被拒絕，原因是需要換鑰匙，不是沒有事件的一頁

### Requirement: SYNC-58.1 記下手機的進度

WHEN 成員手機下載並得到一頁，沒有事件的一頁也算，the API SHALL 記下這支手機在這個群組的進度：請求帶的 cursor 和這時 API 的時間，蓋掉之前記的，cursor 比之前記的小也一樣；每支成員手機在每個群組各記各的。記下的是請求帶的 cursor，不是回傳的那一頁：手機把一頁存好之後，下一次請求帶的 cursor 才算數。上傳和被拒絕的下載都不改進度；需要快照的回答不是拒絕，它也記下進度（SYNC-136.2）。

#### Scenario: 記下 cursor 和時間

- **WHEN** Brisbane 有五個事件，Taylor 的手機在 T+1,000 從 cursor 3 下載，得到序號 4 和 5 的事件
- **THEN** 資料庫裡 Taylor 的手機在 Brisbane 的進度是 cursor 3 和時間 1794983521000，不是 cursor 5

#### Scenario: 新的蓋掉舊的

- **WHEN** 接著它在 T+2,000 從 cursor 5 下載，在 T+3,000 從 cursor 2 下載
- **THEN** 進度先是 cursor 5 和 T+2,000，之後是 cursor 2 和 T+3,000；每次都只留最新的那一筆

#### Scenario: 沒有事件的一頁

- **WHEN** Brisbane 沒有事件，Taylor 的手機在 T+1,000 從 cursor 0 下載
- **THEN** 進度是 cursor 0 和 T+1,000

#### Scenario: 各記各的

- **WHEN** Brisbane 有五個事件，Tokyo 有兩個；Taylor 的手機在 T+1,000 從 cursor 4 下載 Brisbane，Casey 的手機（也是 Brisbane 的成員手機）在 T+2,000 從 cursor 1 下載 Brisbane，Taylor 的手機在 T+3,000 從 cursor 2 下載 Tokyo
- **THEN** 三筆進度都在：Taylor 的手機在 Brisbane 是 cursor 4 和 T+1,000，Casey 的手機在 Brisbane 是 cursor 1 和 T+2,000，Taylor 的手機在 Tokyo 是 cursor 2 和 T+3,000

#### Scenario: 上傳和被拒絕的下載

- **WHEN** Brisbane 有五個事件，Taylor 的手機的進度是 cursor 3 和 T+1,000；它在 T+2,000 上傳一個事件，在 T+3,000 送兩個被拒絕的下載：從 cursor 7，和沒有帶 cursor
- **THEN** 進度仍是 cursor 3 和 T+1,000

### Requirement: SYNC-59.1 下載的請求寫得不對

IF 下載的請求的查詢不是剛好一個 `after`，它的值不是 0 到 9,007,199,254,740,991 之間的整數的十進位寫法（沒有正負號、小數點、多餘的 0 和 `%` 的寫法），或這個 cursor 比群組最新的序號大，THEN the API SHALL 拒絕，原因是內容不對，不記下進度。

#### Scenario: 查詢的寫法

- **WHEN** Brisbane 有三個事件，Taylor 的手機下載時沒有查詢，或查詢是 `after=`、`after=-1`、`after=1.5`、`after=01`、`after=00`、`after=1e0`、`after=0x1`、`after=abc`、`after=%31`、`after=9007199254740992`、`cursor=1`、`After=1`、`after=1&limit=5`、`limit=5&after=1`、`after=1&after=1`、`after=1&` 或 `limit=5`
- **THEN** 都被拒絕，原因是內容不對（400）；查詢是 `after=1` 時照常得到一頁

#### Scenario: 比群組最新的序號大

- **WHEN** Brisbane 有三個事件，Taylor 的手機從 cursor 4 和 9007199254740991 下載，再從 cursor 3 下載
- **THEN** 前兩個被拒絕，原因是內容不對；cursor 3 得到沒有事件的一頁

#### Scenario: 沒有事件的群組

- **WHEN** Brisbane 沒有事件，Taylor 的手機從 cursor 1 下載，再從 cursor 0 下載
- **THEN** 前者被拒絕，原因是內容不對；後者得到沒有事件的一頁

#### Scenario: 事件存下之後

- **WHEN** Brisbane 有三個事件時，從 cursor 4 下載被拒絕；之後第四個事件存下
- **THEN** 從 cursor 4 下載得到沒有事件的一頁，從 cursor 3 下載得到第四個事件

### Requirement: SYNC-60.3 請求有不只一個問題時的原因

IF 事件 API 的請求有不只一個會讓它被拒絕的問題，THEN the API SHALL 回報這個順序裡最前面的原因：sharing 對簽名的請求的檢查；寫法上的內容不對，也就是群組 ID、建立群組時帶的內容、上傳的內容和下載的查詢的寫法，以及建立群組或上傳時多帶的查詢（SYNC-48.1、SYNC-54.1、SYNC-59.1、SYNC-64.1）；不是成員（SYNC-47.2、SYNC-49.3）；建立太多群組（SYNC-378.1）；cursor 比群組最新的序號大的內容不對（SYNC-59.1）；需要換鑰匙（sharing 的 SHARING-256.1）；鑰匙世代（SYNC-55.1）；群組滿了（SYNC-56.1）。被 sharing 的檢查以外的原因拒絕的請求，已經通過 sharing 的檢查：它算進這支裝置的請求數（SHARING-37.1），原樣再送一次是重送（SHARING-36.1）。

#### Scenario: 沒簽名或沒註冊

- **WHEN** 建立 Brisbane、上傳到 Brisbane 和下載 Brisbane 的請求，沒帶簽名的四個欄位，或由還沒註冊的手機簽名
- **THEN** 六個請求都被拒絕，原因是簽名，資料庫不變；由成員手機 Taylor 的手機簽名時，三個請求都照常處理

#### Scenario: 寫法先於是不是成員

- **WHEN** Casey 的手機不是 Brisbane 的成員手機，它上傳沒有事件的內容、下載時沒有帶查詢、建立 Brisbane 時帶了 `{}`
- **THEN** 三個請求都被拒絕，原因是內容不對，和成員手機 Taylor 的手機送同樣的請求時一樣

#### Scenario: 寫法先於建立太多群組

- **WHEN** Taylor 的手機在 T 建立了五個群組；它在 T+1,000 送建立一個新的群組的請求，內容是 `{}`，再送一個網址帶了 `?name=Osaka` 的，最後送一個不帶內容也不帶查詢的
- **THEN** 前兩個被拒絕，原因是內容不對（400）；最後一個被拒絕，原因是建立太多群組（429）；最後一個原樣再送一次，被拒絕，原因是重送

#### Scenario: 是不是成員先於鑰匙世代和 cursor 的大小

- **WHEN** Brisbane 有兩個事件，Casey 的手機不是成員手機，它用鑰匙世代 2 上傳一個新事件，再從 cursor 3 下載
- **THEN** 兩個請求都被拒絕，原因是不是成員；Taylor 的手機送同樣的兩個請求時，原因分別是鑰匙世代和內容不對

#### Scenario: 鑰匙世代先於群組滿了

- **WHEN** Brisbane 存著的事件剛好是 10,485,760 bytes，Taylor 的手機用鑰匙世代 2 上傳一個 41 bytes 的新事件
- **THEN** 被拒絕，原因是鑰匙世代，不是群組滿了

#### Scenario: 被拒絕的請求用掉了 nonce

- **WHEN** Casey 的手機不是 Brisbane 的成員手機，它下載 Brisbane 被拒絕，原因是不是成員，之後同一個請求原樣再送一次
- **THEN** 第二次被拒絕，原因是重送

#### Scenario: 被拒絕的請求算進請求數

- **WHEN** Casey 的手機在 T 註冊，它接著在 T 送的 59 個下載 Brisbane 的請求都因為不是成員被拒絕，然後再送一個
- **THEN** 這一個被拒絕，原因是請求太多，要等 60,000 毫秒

#### Scenario: 需要換鑰匙排在 cursor 的大小之後，鑰匙世代和群組滿了之前

- **WHEN** Brisbane 存著的事件剛好是 10,485,760 bytes，Casey 的手機（也是成員手機）退出了；Taylor 的手機用鑰匙世代 2 上傳一個 41 bytes 的新事件，再從比群組最新的序號大 1 的 cursor 下載
- **THEN** 上傳被拒絕，原因是需要換鑰匙，不是鑰匙世代，也不是群組滿了；下載被拒絕，原因是內容不對

### Requirement: SYNC-61.6 關於一個群組，API 只存外圍資訊

The API SHALL 關於一個群組的同步只存下面這些（邀請、申請、交接、鑰匙的 box 和換機是 sharing 另外說的：SHARING-186.1、SHARING-263.1、SHARING-306.1、SHARING-329.2）：群組 ID、成員手機的裝置 ID、被接手和被換機取代的手機的裝置 ID 和是哪一種（sharing 的 SHARING-306.1、SHARING-317.1）、現在的鑰匙世代、它需不需要換鑰匙、群組最新的序號、群組存著的事件的大小、每支成員手機的進度、它是不是在等快照和最後一次記成是的時間（SYNC-162.1），每個事件的事件 ID、內容、上傳的裝置 ID、鑰匙世代、大小、序號和收到時間，以及它存著的每份快照的快照 ID、上傳的裝置 ID、收件的裝置 ID、鑰匙世代、涵蓋的序號、塊數、開始的時間和每一塊的編號、內容和大小；請求的其他標頭、被拒絕的上傳帶的內容、群組已經有的事件再上傳時帶來的不同內容、被拒絕的分塊帶的內容，和快照已經有的那一塊再上傳時帶來的不同內容都不存。刪除了的快照，內容不留在資料庫裡。

#### Scenario: 建立、上傳和下載之後的資料庫

- **WHEN** Taylor 的手機建立 Brisbane、上傳兩個內容不同的事件、再下載，三個請求都帶著 `User-Agent: TaylorsPhone/1.0` 和 `X-Group-Name: Brisbane-Trip`
- **THEN** 資料庫裡找得到兩個事件的內容，存的份數一樣；找不到 `TaylorsPhone` 和 `Brisbane-Trip`

#### Scenario: 沒有存下的內容

- **WHEN** Brisbane 有事件 A；Taylor 的手機用 A 的事件 ID 和別的內容再上傳，Casey 的手機（不是成員手機）上傳一個事件，Taylor 的手機用鑰匙世代 2 上傳一個事件
- **THEN** 資料庫裡 A 原本的內容還是一樣多份；這三個請求帶來的內容都找不到，不論是原始的 bytes、十六進位還是 Base64

#### Scenario: 快照的分塊

- **WHEN** Taylor 的手機上傳 S，三個請求都帶著 `X-Group-Name: Brisbane-Trip`；再用別的內容重傳 S 的第 1 塊；Casey 的手機不是 Brisbane 的成員手機時上傳另一份快照的第 0 塊；Taylor 的手機用鑰匙世代 2 上傳又一份快照的第 0 塊
- **THEN** 資料庫裡找得到 S 三塊的內容，各一份；找不到 `Brisbane-Trip`，後三個請求帶來的內容也都找不到，不論是原始的 bytes、十六進位還是 Base64

#### Scenario: 刪除了的快照

- **WHEN** 接著 Casey 的手機成為成員手機，從 cursor 0 下載 Brisbane 的事件（SYNC-111.1）
- **THEN** 資料庫裡找不到 S 任何一塊的內容

#### Scenario: 被換機取代的手機

- **WHEN** 一支新手機完成了 Casey 的手機的換機，請求帶著 `User-Agent: NewPhone/1.0`
- **THEN** 資料庫裡同時帶著 Brisbane 的群組 ID 和 Casey 的手機的裝置 ID 的只有一列，那一列裡沒有新手機的裝置 ID；找不到 `NewPhone`

### Requirement: SYNC-62.3 事件 API 的回應和拒絕的判定

The domain package SHALL 判定一個值是不是事件 API 的某一種回應，手機 app 用這些判定檢查 API 的回應：建立好了的回應、上傳的回應、下載的一頁，和事件 API 自己的拒絕。值剛好有那一種回應的欄位和型別、沒有別的東西時才是：建立好了的回應是一個群組 ID；上傳的回應是一串項目，每項是一個事件 ID 和它的序號；一頁是一串事件和「之後還有沒有事件」，每個事件有事件 ID、序號、上傳的裝置 ID、鑰匙世代、收到時間和內容，事件的序號一個接一個遞增；拒絕是它的原因，原因是鑰匙世代時另外帶著群組現在的鑰匙世代，原因是建立太多群組時另外帶著要等的毫秒數，是 1 到 86,400,000 之間的整數（SYNC-378.1），原因是需要換鑰匙時另外帶著這個群組現在每一支成員手機的裝置 ID（sharing 的 SHARING-256.1）：1 到 20 個不重複的裝置 ID，由小到大（字元逐一比較）。群組 ID、事件 ID 和裝置 ID 是小寫的第 4 版 UUID，序號和鑰匙世代是 1 到 9,007,199,254,740,991 之間的整數，收到時間是 0 到 9,007,199,254,740,991 之間的整數，內容是 41 到 65,536 bytes 的小寫十六進位寫法，「之後還有沒有事件」是布林值。

#### Scenario: 建立好了的回應

- **WHEN** 值只帶群組 ID `9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8`；或它多帶名稱或鑰匙世代，群組 ID 的欄位叫別的名字，群組 ID 的寫法不對，或不是物件
- **THEN** 前者是，其他都不是

#### Scenario: 上傳的回應

- **WHEN** 值是一串各帶事件 ID 和序號的項目，序號是 1，是 7 和 2，或是 9007199254740991；或那一串是空的
- **THEN** 都是：這個判定不看有幾項，也不看序號的順序

#### Scenario: 不是上傳的回應

- **WHEN** 值不是物件，那一串不是陣列，多帶「之後還有沒有事件」，某一項是空值、少了事件 ID 或序號、多帶內容，事件 ID 的寫法不對，或序號是 0、-1、1.5、9007199254740992 或文字 `1`
- **THEN** 都不是

#### Scenario: 一頁

- **WHEN** 值是沒有事件的一頁，之後還有或沒有事件；一個事件的一頁；兩個事件、序號是 41 和 42 的一頁；或事件的序號是 9007199254740991、鑰匙世代是 2、收到時間是 0、內容是 41 bytes 或 65,536 bytes
- **THEN** 都是

#### Scenario: 序號要一個接一個

- **WHEN** 一頁的兩個事件序號是 41 和 43，42 和 41，或 41 和 41
- **THEN** 都不是

#### Scenario: 不是一頁

- **WHEN** 值不是物件，少了事件或「之後還有沒有事件」，多帶 cursor，事件不是陣列，「之後還有沒有事件」是文字、數字或空值；或某個事件是空值，少了六項的任何一項，多帶群組 ID 或大小，事件 ID 或裝置 ID 的寫法不對，序號或鑰匙世代是 0、1.5 或文字，收到時間是 -1、1.5、9007199254740992 或文字，內容是空的文字、40 bytes、大寫的或 65,537 bytes
- **THEN** 都不是

#### Scenario: 拒絕

- **WHEN** 值是原因為不是成員的拒絕、原因為群組滿了的拒絕，原因為鑰匙世代、帶著鑰匙世代 1 或 9007199254740991 的拒絕，原因為需要換鑰匙、帶著一個或二十個由小到大的裝置 ID 的拒絕，或原因為建立太多群組、帶著要等的毫秒數 1、86390000 或 86400000 的拒絕
- **THEN** 都是；五種原因的狀態碼分別是 403、413、409、409 和 429

#### Scenario: 建立太多群組的拒絕寫得不對

- **WHEN** 原因為建立太多群組的拒絕沒帶要等的毫秒數，或帶的是 0、-1、1.5、86400001 或文字 `1000`；或另外多帶鑰匙世代
- **THEN** 都不是

#### Scenario: 需要換鑰匙的拒絕寫得不對

- **WHEN** 原因為需要換鑰匙的拒絕沒帶裝置 ID；帶的是空的陣列、二十一個、有重複的、沒有由小到大排的，或有一個不是小寫的第 4 版 UUID；或另外多帶鑰匙世代
- **THEN** 都不是

#### Scenario: 不是事件 API 的拒絕

- **WHEN** 原因為鑰匙世代的拒絕沒帶鑰匙世代，或帶的是 0、1.5 或文字；原因為不是成員或群組滿了的拒絕多帶一項；原因是 sharing 的簽名、時鐘或內容不對；原因的大小寫不同或後面多一個空白；或值不是物件
- **THEN** 都不是

### Requirement: SYNC-63.1 同樣的路徑配上別的方法，不是事件 API 的請求

IF 簽名的請求打 `/groups/<群組 ID>` 而方法不是 `PUT`，或打 `/groups/<群組 ID>/events` 而方法不是 `POST` 或 `GET`，THEN the API SHALL 把它當成路徑沒有路由的請求，回答找不到，不建立群組、不存事件，也不記下進度。`HEAD` 也一樣：它不是下載。

#### Scenario: HEAD 不是下載

- **WHEN** Brisbane 有三個事件，Taylor 的手機的進度是 cursor 1 和 T+1,000；它在 T+2,000 送 `HEAD /groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8/events?after=2`
- **THEN** API 回答找不到（404）；進度仍是 cursor 1 和 T+1,000

#### Scenario: 別的方法

- **WHEN** Brisbane 有兩個事件，Taylor 的手機對 `/groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8` 送 `GET`、帶著上傳的內容的 `POST`、`DELETE` 和 `PATCH`，對 `/groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8/events` 送帶著上傳的內容的 `PUT` 和 `PATCH`，和有或沒有查詢的 `DELETE`
- **THEN** 八個請求都得到找不到（404）；Brisbane 和它的兩個事件都和之前一樣

### Requirement: SYNC-64.1 建立群組和上傳的請求不帶查詢

IF 建立群組或上傳的請求的網址帶了查詢，THEN the API SHALL 拒絕，原因是內容不對，不建立群組，也不存事件。這是寫法上的內容不對（SYNC-60.3），所以不是成員手機的手機送來時，原因也是內容不對。所以名稱也放不進網址裡。

#### Scenario: 建立群組時帶了查詢

- **WHEN** Brisbane 還沒有建立，Taylor 的手機送 `PUT /groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8?name=Brisbane`、同一個路徑加上 `?x`，或加上 `?after=0`，都沒有內容
- **THEN** 都被拒絕，原因是內容不對（400）；沒有建立群組；之後不帶查詢再送，就建立好了

#### Scenario: 成員手機再建立時帶了查詢

- **WHEN** Taylor 的手機是 Brisbane 的成員手機，送 `PUT /groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8?name=Brisbane`
- **THEN** 被拒絕，原因是內容不對，群組不變

#### Scenario: 上傳時帶了查詢

- **WHEN** Taylor 的手機送 `POST /groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8/events?after=0`、同一個路徑加上 `?epoch=1`，或加上 `?x`，內容都是上傳事件 A 的內容
- **THEN** 都被拒絕，原因是內容不對，A 沒有存下；之後不帶查詢再送，A 存下，序號是 1

#### Scenario: 不是成員手機的手機

- **WHEN** Casey 的手機不是 Brisbane 的成員手機，送 `PUT /groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8?x`，和帶著上傳的內容的 `POST /groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8/events?x`
- **THEN** 兩個請求都被拒絕，原因是內容不對，不是不是成員

### Requirement: SYNC-134.3 清除刪掉每支成員手機都有了的事件

WHEN 清除執行，the API SHALL 在每個群組刪掉每支成員手機都有了的事件，也就是序號不比這個群組任何一支成員手機的進度的 cursor 大的事件；只要有一支成員手機還沒有進度，這條規則在這個群組就一個都不刪。有手機同意了、還沒完成、還沒過期的換機（sharing 的 SHARING-368.1、SHARING-313.2）列著這個群組時，它那一項的 cursor 也算一支成員手機的進度：新手機完成換機之後從那裡接著下載（sharing 的 SHARING-314.2），所以序號比它大的事件留著；完成過的、過期的和還沒有手機同意的換機不算。看的是清除當下 API 記著的進度，也就是每支手機最近一次下載帶的 cursor（SYNC-58.1），不是它拿到過的那一頁：手機把一頁存好、再下載一次之後，那一頁的事件才算它有了。沒有東西可以刪時，清除什麼都不改。

#### Scenario: 兩支手機都有了

- **WHEN** Taylor 的手機上傳了 A、B、C，兩支手機各從 cursor 3 下載；清除
- **THEN** 三個事件都刪了：資料庫裡找不到它們的內容；兩支手機從 cursor 3 下載仍得到沒有事件的一頁，從 cursor 0、1、2 下載得到需要快照的回答

#### Scenario: 只刪到最慢的那一支

- **WHEN** Brisbane 有五個事件，Taylor 的手機的進度是 cursor 5，Casey 的手機的進度是 cursor 2；清除
- **THEN** 序號 1、2 的事件刪了；Casey 的手機從 cursor 2 下載得到序號 3、4、5 的事件，和清除之前一模一樣

#### Scenario: 拿到一頁還不算有了

- **WHEN** Brisbane 有三個事件，兩支手機各從 cursor 0 下載，都得到這三個事件；清除；之後兩支手機各從 cursor 3 下載，再清除
- **THEN** 第一次清除一個都沒有刪；第二次三個都刪了

#### Scenario: 自己上傳的事件

- **WHEN** Taylor 的手機從 cursor 0 下載之後上傳了 A；Casey 的手機的進度是 cursor 1；清除
- **THEN** A 還在：上傳不改進度，Taylor 的手機的進度仍是 cursor 0

#### Scenario: 還沒有進度的成員手機

- **WHEN** Brisbane 有三個事件，Taylor 的手機的進度是 cursor 3，Casey 的手機從來沒有下載過；清除
- **THEN** 一個都沒有刪

#### Scenario: 只有一支成員手機的群組

- **WHEN** Brisbane 只有 Taylor 的手機這一支成員手機，它上傳了 A、B，再從 cursor 2 下載；清除
- **THEN** A、B 都刪了

#### Scenario: 進度變小了

- **WHEN** Brisbane 有五個事件，兩支手機的進度都是 cursor 5；之後 Taylor 的手機從 cursor 2 下載；清除
- **THEN** 只刪了序號 1、2 的事件；Taylor 的手機從 cursor 2 下載仍得到序號 3、4、5 的事件

#### Scenario: 每個群組各算各的

- **WHEN** Taylor 的手機也建立了 Tokyo，Brisbane 和 Tokyo 各有兩個事件；兩支手機在 Brisbane 的進度都是 cursor 2，Taylor 的手機在 Tokyo 的進度是 cursor 0；清除
- **THEN** Brisbane 的兩個事件刪了，Tokyo 的兩個都還在

#### Scenario: 再清除一次

- **WHEN** 清除刪了 Brisbane 的事件之後，用同一個時間再清除兩次
- **THEN** 資料庫和第一次清除之後一模一樣

#### Scenario: 同意了、還沒完成的換機

- **WHEN** Brisbane 有五個事件，兩支手機的進度都是 cursor 5；一支新手機在 T 開始一個換機，Casey 的手機在 T 同意了它，列的 Brisbane 的 cursor 是 2；在 T+1,000 清除
- **THEN** 只刪了序號 1、2 的事件

#### Scenario: 換機完成之後照新手機的進度

- **WHEN** 接著那支新手機完成那個換機，帶著一個事件，它的序號是 6；新手機從 cursor 2 下載，得到序號 3 到 6 的事件，再從 cursor 5 下載；清除
- **THEN** 序號 1 到 5 的事件都刪了，序號 6 的還在

#### Scenario: 過期的換機不算

- **WHEN** Brisbane 有五個事件，兩支手機的進度都是 cursor 5；一支新手機在 T 開始一個換機，Casey 的手機在 T 同意了它，列的 Brisbane 的 cursor 是 2；在 T+3,599,999 清除，在 T+3,600,000 再清除
- **THEN** 第一次只刪了序號 1、2 的事件；第二次五個都刪了

### Requirement: SYNC-135.1 清除刪掉收到超過 30 天的事件

WHEN 清除執行，the API SHALL 在每個群組刪掉收到時間比清除用的 API 的時間早超過 2,592,000,000 毫秒（30 天）的事件，連同這個群組序號比其中任何一個小的事件，不管成員手機有沒有它們；收到剛好滿 2,592,000,000 毫秒的事件不因為這條規則被刪。這條規則和 SYNC-134.3 各自算出刪到哪個序號，清除刪到比較大的那一個。

#### Scenario: 沒有手機拿過

- **WHEN** Taylor 的手機在 T 上傳了 A、B，沒有手機下載過；在 T+2,592,000,001 清除
- **THEN** A、B 都刪了，資料庫裡找不到它們的內容

#### Scenario: 剛好 30 天

- **WHEN** 同樣的 A、B，在 T+2,592,000,000 清除
- **THEN** 都還在

#### Scenario: 只刪超過 30 天的

- **WHEN** A 在 T 上傳，B 在 T+D 上傳，C 在 T+2D 上傳，沒有手機下載過；在 T+31D 清除
- **THEN** 只有 A 刪了：B 收到剛好滿 30 天，還在

#### Scenario: 序號比較小的一起刪

- **WHEN** A 在 API 的時間是 T+5,000 時上傳，序號是 1；B 在 API 的時間是 T 時上傳，序號是 2；在 T+2,592,000,001 清除
- **THEN** 兩個都刪了：B 超過 30 天；A 還差 4,999 毫秒，但它的序號比 B 小

#### Scenario: 落後的手機

- **WHEN** Brisbane 有三個事件，Taylor 的手機的進度是 cursor 3，Casey 的手機的進度是 cursor 1；在 T+2,592,000,001 清除
- **THEN** 三個都刪了；Casey 的手機從 cursor 1 下載得到需要快照的回答

#### Scenario: 兩條規則，刪到比較大的序號

- **WHEN** A 在 T 上傳，B、C、D、E 在 T+2D 上傳；在 T+31D 清除，清除之前兩支手機的進度都是 cursor 3，或都是 cursor 0
- **THEN** 進度都是 cursor 3 時，序號 1、2、3 的事件刪了，4、5 還在；進度都是 cursor 0 時，只有 A 刪了

### Requirement: SYNC-136.2 cursor 比群組清到的序號小時回答需要快照

IF 成員手機下載時帶的 cursor 比這個群組清到的序號小，而請求沒有被 SYNC-59.1 拒絕，也不是該照 SYNC-171.1 回答從這裡接著的時候，THEN the API SHALL 回答需要快照，不回傳一頁，沒有事件的一頁也不回：狀態碼是 410，內容通過 SYNC-137.1 的判定，回應帶著 `Cache-Control: no-store`；並記下這支手機在這個群組的進度，和得到一頁時一樣是請求帶的 cursor 和這時 API 的時間（SYNC-58.1），所以這個 cursor 之後還存著的事件，不會因為每支手機都有了而被刪（SYNC-134.3）。cursor 等於群組清到的序號時不是這種情況：照 SYNC-57.3 回傳一頁，後面沒有事件時是沒有事件的一頁。

#### Scenario: 落後的手機

- **WHEN** Brisbane 的五個事件在 T+2,592,000,001 的清除裡都刪了；Casey 的手機送 `GET /groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8/events?after=2`
- **THEN** API 回答需要快照（410），內容是 `{"error":"snapshot-needed"}`，標頭有 `Cache-Control: no-store`；不是沒有事件的一頁

#### Scenario: 清到的序號前後

- **WHEN** Brisbane 有五個事件，清到的序號是 3；Taylor 的手機從 cursor 0、1、2、3、4、5、6 下載
- **THEN** cursor 0、1、2 得到需要快照的回答；cursor 3 得到序號 4、5 的事件，cursor 4 得到序號 5 的事件，cursor 5 得到沒有事件的一頁；cursor 6 被拒絕，原因是內容不對（SYNC-59.1）

#### Scenario: 事件全部刪掉的群組

- **WHEN** Brisbane 的五個事件都刪了；Taylor 的手機從 cursor 5 和 cursor 4 下載
- **THEN** cursor 5 得到沒有事件的一頁；cursor 4 得到需要快照的回答

#### Scenario: 再問一次

- **WHEN** Brisbane 的五個事件都刪了，Casey 的手機從 cursor 2 下載三次
- **THEN** 三次都得到需要快照的回答

#### Scenario: 記下進度

- **WHEN** Brisbane 有五個事件，兩支手機各從 cursor 5 下載，清除刪了這五個事件；Taylor 的手機再上傳 F、G，序號是 6、7，兩支手機在 T+2,000 各從 cursor 7 下載；之後 Casey 的手機在 T+9,000 從 cursor 2 下載
- **THEN** 得到需要快照的回答；資料庫裡 Casey 的手機在 Brisbane 的進度是 cursor 2 和時間 1794983529000，不再是 cursor 7

#### Scenario: 之後的事件替它留著

- **WHEN** 接著清除
- **THEN** F、G 都還在：Casey 的手機的進度是 cursor 2，所以它們不算每支手機都有了；Casey 的手機從 cursor 5 下載得到 F、G

#### Scenario: 不是成員手機的手機

- **WHEN** Brisbane 的事件都刪了，Tokyo 還沒有建立；另一支註冊過、不是成員手機的手機從 cursor 0 下載 Brisbane 和 Tokyo
- **THEN** 兩個請求都被拒絕，原因是不是成員（SYNC-49.3），得到的回應一模一樣

#### Scenario: 寫法不對的下載

- **WHEN** Brisbane 的五個事件都刪了，Casey 的手機的進度是 cursor 5；它下載時查詢是 `after=01`，或沒有查詢
- **THEN** 都被拒絕，原因是內容不對；它的進度仍是 cursor 5

### Requirement: SYNC-137.1 需要快照的回答的判定

The domain package SHALL 判定一個值是不是需要快照的回答的內容：值剛好只有原因一項、原因是 `snapshot-needed` 時才是；這種回答的狀態碼是 410。它不是事件 API 的拒絕，也不是一頁：SYNC-62.3 的判定都不收它。

#### Scenario: 是需要快照的回答

- **WHEN** 值是 `{"error":"snapshot-needed"}`
- **THEN** 是；它的狀態碼是 410

#### Scenario: 不是需要快照的回答

- **WHEN** 值多帶一項，例如清到的序號、cursor 或群組 ID；原因是 `Snapshot-Needed`、後面多一個空白的 `snapshot-needed `、`not-a-member`、`group-full`、`request`，或不是文字；沒有原因；或值是空的物件、空值、文字 `snapshot-needed`、陣列或數字
- **THEN** 都不是

#### Scenario: 不是拒絕，也不是一頁

- **WHEN** 把 `{"error":"snapshot-needed"}` 交給事件 API 的拒絕的判定和一頁的判定（SYNC-62.3）
- **THEN** 都不是

### Requirement: SYNC-138.1 清除讓出群組的空間，序號不重給

WHEN 清除刪掉一個群組的事件，the API SHALL 讓它們的大小不再算進群組存著的事件的大小，所以之後的上傳照 SYNC-56.1 算空間時只算還存著的事件；群組最新的序號不變，之後上傳的事件接著它拿序號，刪掉的事件的序號不再給別的事件。

#### Scenario: 存滿的群組清出空間

- **WHEN** Brisbane 只有 Taylor 的手機這一支成員手機，存著 160 個 65,536 bytes 的事件，剛好 10,485,760 bytes，再上傳一個 41 bytes 的事件被拒絕，原因是群組滿了；Taylor 的手機從 cursor 2 下載，清除；之後它依序送三個上傳請求：三個 65,536 bytes 的事件；兩個 65,536 bytes 的事件；一個 41 bytes 的事件
- **THEN** 清除刪了序號 1、2 的事件，讓出 131,072 bytes：第一個請求被拒絕，原因是群組滿了；第二個存下，序號是 161、162，群組又剛好存著 10,485,760 bytes；第三個被拒絕，原因是群組滿了

#### Scenario: 序號接著給

- **WHEN** Brisbane 的三個事件都刪了，Taylor 的手機上傳 D
- **THEN** D 的序號是 4；從 cursor 3 下載得到 D

### Requirement: SYNC-139.1 清除刪掉的事件再上傳時是新的事件

WHEN 上傳的請求裡有清除已經刪掉的事件的事件 ID，the API SHALL 把它當成這個群組還沒有的事件：照 SYNC-50.1 給它群組的下一個序號，存下這次的內容，記下這次上傳的裝置 ID、鑰匙世代和收到時間，也照 SYNC-55.1 和 SYNC-56.1 檢查；群組還存著的事件仍照 SYNC-51.1 只存一次。API 不記得刪掉的事件。

#### Scenario: 刪掉之後再上傳

- **WHEN** Taylor 的手機在 T 上傳的 A 序號是 1，被清除刪了；Casey 的手機在 T+5,000 用 A 的事件 ID 和別的內容上傳
- **THEN** API 回答序號 2；從 cursor 1 下載得到它，帶著這次的內容、Casey 的手機的裝置 ID 和收到時間 1794983525000

#### Scenario: 有刪了的，也有還在的

- **WHEN** Brisbane 有 A、B、C，清到的序號是 2；一個請求依序上傳 C、A、D
- **THEN** 回答的序號依序是 3、4、5

#### Scenario: 鑰匙世代照新的事件檢查

- **WHEN** A 被清除刪了之後，Taylor 的手機用鑰匙世代 2 再上傳 A
- **THEN** 被拒絕，原因是鑰匙世代，回應說群組現在的鑰匙世代是 1

### Requirement: SYNC-140.1 清除和請求同時進行

The API SHALL 讓清除和上傳、下載同時進行時，每個請求得到的回答都是清除在它之前做完、或在它之後才開始時會得到的一種：下載得到的是從 cursor 的下一個序號開始、中間沒有缺號的一頁，或需要快照的回答，不會是從更後面的序號開始的一頁，cursor 之後的事件被刪掉時也不會是沒有事件的一頁；上傳的事件照常拿到群組的下一個序號，一個接一個；幾個清除同時執行時，每個事件的大小只從群組存著的事件的大小扣掉一次。

#### Scenario: 兩個清除、三支下載的手機和一支上傳的手機

- **WHEN** Taylor 的手機、Casey 的手機和另外兩支手機都是 Brisbane 的成員手機，各把請求送到自己的一個 API，四個 API 連同一個真的 PostgreSQL，各有自己的連線，像 Workers 上每個請求那樣；連續 20 輪，每一輪 Taylor 的手機先上傳五個事件，接著同時進行：另外三支手機各接連下載十二次，cursor 是這一輪上傳之前群組最新的序號，每三次裡有一次是它加 2；Taylor 的手機再上傳三個事件；第一個下載得到回答之後，兩個清除同時開始，用的時間都比這些事件的收到時間晚 31 天，每一輪比上一輪晚 1 毫秒開始，到 3 毫秒為止再從 0 起
- **THEN** 每個下載得到的不是需要快照的回答，就是從它的 cursor 的下一個序號開始、中間沒有缺號的一頁，沒有一個得到沒有事件的一頁，兩種回答都有；每一輪的八個事件依序拿到群組接下來的八個序號；20 輪之後再清除一次，Taylor 的手機還能上傳剛好 10,485,760 bytes 的事件，再多一個 41 bytes 的事件就被拒絕，原因是群組滿了

### Requirement: SYNC-141.6 清除不移除沒有交接的手機，也不改群組的其他東西

The API SHALL 讓清除只刪 SYNC-134.3、SYNC-135.1、SYNC-142.1 到 SYNC-144.1、SYNC-147.1、SYNC-148.1、SYNC-151.1、SYNC-321.2、SYNC-322.2 和 SYNC-379.1 說的東西，只把 SYNC-152.1 說的手機當成退出：除了那一條說的，註冊過的裝置和它的公開金鑰、群組、它的成員手機、被接手和被換機取代的手機的紀錄、鑰匙世代、群組需不需要換鑰匙、群組最新的序號和每支成員手機的進度都不因為清除而變，不管一支手機多久沒有同步；所以 API 沒有存著交接的成員手機，也就是建立群組的、下載過事件的和完成換機的手機，很久沒有同步仍是成員手機，它簽名的請求照常通過檢查，可以照常上傳。

#### Scenario: 一年沒有同步的手機

- **WHEN** Casey 的手機在 T 從 cursor 0 下載之後不再送請求；Taylor 的手機在 T+364D 上傳 A；在 T+365D 清除；之後 Casey 的手機上傳 B，再從 cursor 0 下載
- **THEN** 清除之後，資料庫裡 Casey 的手機的公開金鑰還在，它在 Brisbane 的進度仍是 cursor 0 和時間 T；B 存下，序號是 2；下載得到 A 和 B

#### Scenario: 被換機取代的手機的紀錄

- **WHEN** 一支新手機在 T 完成了 Casey 的手機的換機；在 T+365D 清除；之後 Casey 的手機從 cursor 0 下載 Brisbane
- **THEN** 被拒絕，原因是不是成員，回應仍有 `x-replaced: transfer`；Brisbane 仍需要換鑰匙

#### Scenario: 群組的鑰匙世代和序號

- **WHEN** Brisbane 的三個事件在 T+31D 的清除裡都刪了；之後 Taylor 的手機用鑰匙世代 2 上傳一個事件，再用鑰匙世代 1 上傳它
- **THEN** 前一次被拒絕，原因是鑰匙世代，回應說群組現在的鑰匙世代是 1；後一次存下，序號是 4

### Requirement: SYNC-142.1 清除刪掉過期的邀請的名片

WHEN 清除執行，the API SHALL 刪掉每個已經到期的邀請的名片和名片的 cursor，也就是到期時間不比清除用的 API 的時間晚的邀請（sharing）；邀請的代號、群組、時間和有沒有被撤回都留著，所以它的代號仍是 API 見過的，不能再用（SHARING-80.1）。還沒到期的邀請不變。

#### Scenario: 過期的邀請

- **WHEN** Taylor 的手機在 T 用代號 A 和名片 X 建立了 Brisbane 的邀請，它的到期時間是 T+604,800,000；在 T+604,799,999 清除，再在 T+604,800,000 清除
- **THEN** 第一次清除之後，資料庫裡還找得到名片 X；第二次之後找不到，不論是原始的 bytes、十六進位還是 Base64

#### Scenario: 代號仍不能再用

- **WHEN** 接著 API 的時間是 T+604,800,000，Taylor 的手機用代號 A 建立邀請，再用代號 B 建立邀請
- **THEN** 前者被拒絕，原因是沒有這個邀請；後者建立好了

#### Scenario: 還沒到期的邀請

- **WHEN** Brisbane 有 T 建立的代號 A、名片 X 的邀請，Casey 的手機建立的 Tokyo 有 T+3D 建立的代號 B、名片 Y 的邀請；在 T+7D 清除；API 的時間是 T+7D 時，Taylor 的手機讀代號 B
- **THEN** 資料庫裡找不到名片 X；讀代號 B 得到名片 Y，到期時間仍是 T+10D

### Requirement: SYNC-151.1 清除刪掉過期的邀請的加入申請

WHEN 清除執行，the API SHALL 刪掉每個已經到期的邀請底下的每一個加入申請（sharing 的 SHARING-112.1），也就是到期時間不比清除用的 API 的時間晚的邀請，不看它的名片還在不在；刪掉的申請，內容不留在資料庫裡。還沒到期的邀請的申請不變。

#### Scenario: 過期的邀請的申請

- **WHEN** Taylor 的手機在 T 用代號 A 建立了 Brisbane 的邀請，它的到期時間是 T+604,800,000；Casey 的手機在 T、另一支手機在 T+1D 各在代號 A 送出了申請 P 和 Q；在 T+604,799,999 清除，再在 T+604,800,000 清除
- **THEN** 第一次清除之後，資料庫裡還找得到 P 和 Q；第二次之後都找不到，不論是原始的 bytes、十六進位還是 Base64

#### Scenario: 還沒到期的邀請的申請

- **WHEN** Brisbane 有 T 建立的代號 A 的邀請，Casey 的手機在它底下送出了申請 P；Casey 的手機建立的 Tokyo 有 T+3D 建立的代號 B 的邀請，Taylor 的手機在它底下送出了申請 Q；在 T+7D 清除
- **THEN** 資料庫裡找不到 P，還找得到 Q

#### Scenario: 過期之後群組建立了新的邀請

- **WHEN** 代號 A 的邀請在 T 建立，Casey 的手機在它底下送出了申請 P；在 T+604,800,000，Taylor 的手機用代號 B 建立 Brisbane 的邀請，Casey 的手機在代號 B 送出申請 Q；在 T+604,800,000 清除
- **THEN** 資料庫裡找不到 P，還找得到 Q

### Requirement: SYNC-152.1 清除把同意了卻超過 30 天沒有下載過事件的手機當成退出

WHEN 清除執行，the API SHALL 讓每一支符合這兩項的成員手機不再是那個群組的成員手機，做的事和它自己送了退出的請求一樣（sharing 的 SHARING-254.1、SHARING-255.1）：API 還存著它在這個群組的交接，也就是它被同意或被同意接手之後，還沒有下載這個群組的事件並得到一頁（sharing 的 SHARING-185.1）；而且它在這個群組的進度的時間，比清除當下 API 的時間早超過 2,592,000,000 毫秒（30 天），剛好 30 天的不算。它的進度的時間是它被同意的時間（sharing 的 SHARING-173.2），之後它的下載得到需要快照或從這裡接著的回答時，是那時 API 的時間（SYNC-136.2、SYNC-171.1）；問結果和問快照都不改它。和退出一樣：它的進度、它是不是在等快照、給它的快照、給它的鑰匙的 box 和它的交接都不再存著；群組還有別的成員手機時記成需要換鑰匙，鑰匙世代不變；它是群組最後一支成員手機時刪除群組。之後它和退出的手機一樣對待（sharing 的 SHARING-257.1）：它對這個群組的每個請求都被拒絕，原因是不是成員，回應不帶 `x-replaced`；它的裝置身分和它在別的群組的成員手機資格都不變；它可以用新的邀請再申請。清除先做這件事，再算每支成員手機都有了的事件（SYNC-134.3），所以這一次清除就不再算它的進度；它同意了、還沒完成的換機從此作廢（sharing 的 SHARING-313.2），那個換機的 cursor 到它過期為止仍照 SYNC-134.3 算。它的下載和清除同時到時，結果是清除在那個下載之前做完、或在它之後才開始時的那一種：它得到一頁而仍是成員手機，或它已經不是成員手機而下載被拒絕。API 沒有存著交接的成員手機不因此移除（SYNC-141.6）。

#### Scenario: 超過 30 天

- **WHEN** Taylor 的手機在 T 同意 Casey，Casey 的手機之後沒有送過請求；在 T+2,592,000,000 清除，再在 T+2,592,000,001 清除；之後 API 的時間是 T+2,592,000,001
- **THEN** 第一次之後 Casey 的手機仍是 Brisbane 的成員手機，問代號 A 的結果仍得到同意了；第二次之後它不是：資料庫裡找不到 B 和 K，不論是原始的 bytes、十六進位還是 Base64；它下載 Brisbane 被拒絕，原因是不是成員，回應沒有 `x-replaced`；它問代號 A 的結果被拒絕，原因是沒有這個邀請；Taylor 的手機上傳一個事件被拒絕，原因是需要換鑰匙，回應列的成員手機只有它自己

#### Scenario: 給它的快照和鑰匙的 box

- **WHEN** Dana 的手機也是 Brisbane 的成員手機；Taylor 的手機在 T 同意 Casey；API 的時間是 T+10D 時，Taylor 的手機替 Casey 的手機上傳完整的快照 S2，再移除 Dana，換鑰匙的請求有給 Casey 的手機的 box BC 和給它自己的 box BT；在 T+30D+1 清除
- **THEN** 資料庫裡找不到 S2 的任何一塊和 BC；BT 仍剛好一份

#### Scenario: 之後下載過、得到需要快照的回答

- **WHEN** Brisbane 有事件 A，S 涵蓋的序號是 1；Taylor 的手機在 T 用 cursor 1 同意 Casey，再下載到 cursor 2；清除，A 刪了；API 的時間是 T+20D 時，Casey 的手機從 cursor 0 下載，得到需要快照的回答；在 T+30D+1 清除，S 刪了；API 的時間是 T+40D 時，Casey 的手機問快照，被拒絕，原因是沒有快照；在 T+50D 清除，再在 T+50D+1 清除
- **THEN** 三次清除裡，前兩次之後 Casey 的手機問代號 A 的結果都得到同意了；第三次之後它下載 Brisbane 被拒絕，原因是不是成員

#### Scenario: 下載過事件的手機

- **WHEN** Taylor 的手機在 T 同意 Casey；Casey 的手機在 T 從 cursor 0 下載 Brisbane，得到一頁，之後不再送請求；在 T+365D 清除；之後 API 的時間是 T+365D，Casey 的手機從 cursor 1 下載 Brisbane，Taylor 的手機上傳一個事件
- **THEN** 下載得到沒有事件的一頁；上傳的事件存下，序號是 2

#### Scenario: 被同意接手的手機

- **WHEN** Dana 的手機也是 Brisbane 的成員手機；Taylor 的手機在 T 同意 Casey 的手機接手 Dana 的手機；在 T+30D+1 清除；之後 Casey 的手機和 Dana 的手機各從 cursor 0 下載 Brisbane
- **THEN** 都被拒絕，原因是不是成員；Casey 的手機得到的回應沒有 `x-replaced`，Dana 的手機得到的仍有 `x-replaced: takeover`

#### Scenario: 最後一支成員手機

- **WHEN** Taylor 的手機在 T 同意 Casey，再退出 Brisbane；在 T+30D+1 清除；之後 API 的時間是 T+30D+1，另一支註冊過的手機建立 Brisbane，上傳一個事件，再用代號 A 建立邀請
- **THEN** 清除之後資料庫裡找不到 E 和 B；群組建立好了，那個事件的序號是 1，鑰匙世代是 1；建立邀請被拒絕，原因是沒有這個邀請

#### Scenario: 這一次清除就不算它的進度

- **WHEN** Taylor 的手機在 T 同意 Casey；API 的時間是 T+10D 時，Taylor 的手機上傳事件 F，再下載到 cursor 2；在 T+30D+1 清除
- **THEN** E 和 F 都刪了

#### Scenario: 它的第一個下載和清除同時到

- **WHEN** 連續 3 輪，每一輪有 8 個群組，各由一支手機建立，各有另一支手機被它同意、還沒下載過；第 r 輪的在 T+rD 同意，r 從 0 起；每支被同意的手機把請求送到自己的一個 API，八個 API 連同一個真的 PostgreSQL，各有自己的連線，像 Workers 上每個請求那樣；每一輪 API 的時間是 T+rD+30D+1，同時進行：這一輪的每支被同意的手機接連下載自己的群組三次，從 cursor 0 開始，得到一頁就從那一頁最後的序號接著；第一支馬上開始，第二到第七支一支比一支晚幾毫秒開始，第八支等一個清除做完才開始；第一支得到第一個回答之後，兩個清除用 T+rD+30D+1 開始，第二個晚 2 毫秒
- **THEN** 兩個清除都做完；每支手機的三個下載，不是都得到一頁，就是都被拒絕、原因是不是成員，沒有別的回答；都得到一頁的，第一頁剛好是同意它的請求帶的那個事件，它仍是成員手機，在 T+365D 再清除之後也還是；都被拒絕的不再是成員手機；兩種手機都至少有 3 支

#### Scenario: 它在別的群組

- **WHEN** Casey 的手機建立了 Tokyo；Taylor 的手機在 T 同意 Casey；在 T+30D+1 清除；之後 Casey 的手機從 cursor 0 下載 Tokyo
- **THEN** 得到一頁；資料庫裡 Casey 的手機的公開金鑰還在

### Requirement: SYNC-143.1 清除刪掉用不到的請求紀錄

WHEN 清除執行，the API SHALL 刪掉 sharing 替通過檢查的請求留的紀錄裡，通過檢查的時間比清除用的 API 的時間早超過 600,000 毫秒的那些，也就是那些請求的 nonce 和時間（SHARING-42.2）；通過檢查剛好滿 600,000 毫秒或還不到的都留著。600,000 毫秒是請求時間可以離 API 的時間的兩倍（SHARING-35.1），刪掉的紀錄不會再讓任何請求被當成重送，也不算進請求數，所以重送和請求太多的檢查（SHARING-36.1、SHARING-37.1）的結果不因為清除而不同。

#### Scenario: 超過 600,000 毫秒

- **WHEN** API 的時間是 T 時，Taylor 的手機送兩個簽名的 `GET /no-such-route`，一個的請求時間是 T，一個是 T-300,000，都通過檢查；在 T+600,000 清除，再在 T+600,001 清除
- **THEN** 第一次清除之後，資料庫裡還找得到這兩個請求的 nonce：看的是通過檢查的時間，不是請求時間；第二次之後都找不到

#### Scenario: 還會被當成重送的請求

- **WHEN** API 的時間是 T 時，Taylor 的手機送一個請求時間是 T+300,000 的請求，通過檢查；在 T+600,000 清除；API 的時間是 T+600,000 時，同一個請求原樣再送一次
- **THEN** 被拒絕，原因是重送

#### Scenario: 紀錄刪掉之後原樣再送

- **WHEN** 接著在 T+600,001 清除；API 的時間是 T+600,001 時，同一個請求原樣再送一次
- **THEN** 被拒絕，原因是時鐘：它的請求時間離 API 的時間已經超過 300,000 毫秒

#### Scenario: 請求數

- **WHEN** Taylor 的手機在 T 有 60 個請求通過檢查；在 T+59,999 清除；API 的時間是 T+59,999 時，它再送一個請求
- **THEN** 被拒絕，原因是請求太多，要等 1 毫秒

### Requirement: SYNC-144.1 清除刪掉用不到的註冊紀錄

WHEN 清除執行，the API SHALL 刪掉註冊已經滿 3,600,000 毫秒的裝置的註冊紀錄，也就是它註冊時 IP 加了金鑰的雜湊和註冊的時間（SHARING-42.2）；裝置 ID 和公開金鑰留著。註冊還不滿 3,600,000 毫秒的註冊紀錄留著，所以註冊太多的檢查（SHARING-41.1）的結果不因為清除而不同。

#### Scenario: 註冊滿一小時

- **WHEN** Casey 的手機在 T 從 `203.0.113.7` 註冊；在 T+3,599,999 清除，再在 T+3,600,000 清除
- **THEN** 第一次清除之後，資料庫裡還找得到 `203.0.113.7` 加了金鑰的雜湊；第二次之後找不到；Casey 的手機的裝置 ID 和公開金鑰還在，它簽的 `GET /no-such-route` 通過檢查

#### Scenario: 一小時內的註冊照算

- **WHEN** `198.51.100.20` 在 T 註冊了 30 支新的裝置；在 T+3,599,999 清除；API 的時間是 T+3,599,999 時，同一個 IP 再註冊一支新的裝置
- **THEN** 被拒絕，原因是註冊太多

#### Scenario: 註冊紀錄刪掉之後再註冊

- **WHEN** Casey 的手機的註冊紀錄刪掉之後，它在 T+3,600,000 用同一把公開金鑰再註冊一次
- **THEN** API 回答註冊好了；它不是新的裝置，資料庫裡仍找不到 `203.0.113.7` 加了金鑰的雜湊

### Requirement: SYNC-379.1 清除刪掉滿 24 小時的建立群組的紀錄

WHEN 清除執行，the API SHALL 刪掉記下的時間比清除用的 API 的時間早 86,400,000 毫秒或更久的每一筆建立群組的紀錄（SYNC-378.1）；還不滿 86,400,000 毫秒的都留著。滿 86,400,000 毫秒的紀錄已經不算進建立太多群組的檢查，所以這個檢查的結果不因為清除而不同。

#### Scenario: 滿 24 小時

- **WHEN** Taylor 的手機在 T+5,000 建立 Tokyo，在 T+6,000 退出 Tokyo，Tokyo 就刪除了（sharing 的 SHARING-255.1）；在 T+86,404,999 清除，再在 T+86,405,000 清除
- **THEN** 第一次清除之後，資料庫裡還有 Taylor 的手機建立 Tokyo 之後才有的值；第二次之後沒有了

#### Scenario: 24 小時內的照算

- **WHEN** Taylor 的手機在 T 建立了五個群組；在 T+86,399,999 清除；API 的時間是 T+86,399,999 時，它再建立一個新的群組；接著在 T+86,400,000 清除，API 的時間是 T+86,400,000 時，它用同一個群組 ID 再送一次
- **THEN** 前一次被拒絕，原因是建立太多群組，要等 1 毫秒；後一次建立好了

### Requirement: SYNC-147.1 清除刪掉接不上事件的快照

WHEN 清除執行，the API SHALL 在每個群組刪掉涵蓋的序號比這個群組清到的序號小的每一份快照和它的每一塊，完整不完整、給哪一支手機的都一樣：收件的手機匯入它之後要從涵蓋的序號接著下載，得到的會是需要快照的回答（SYNC-136.2），所以這份快照用不上了。看的是這次清除刪完事件之後群組清到的序號，所以讓一份快照接不上的那一次清除就把它刪掉。涵蓋的序號等於或大於群組清到的序號的快照，不因為這條規則被刪。

#### Scenario: 涵蓋的序號前後

- **WHEN** Brisbane 有五個事件；Taylor 的手機上傳三份快照，各給一支註冊過、還不是成員手機的手機，涵蓋的序號分別是 2、3、5；Taylor 的手機和 Casey 的手機各從 cursor 3 下載；清除
- **THEN** Brisbane 清到的序號是 3；涵蓋的序號是 2 的那一份刪了，另外兩份都還在。三支收件的手機之後成為成員手機：第一支問有沒有快照，被拒絕，原因是沒有快照，用那一份的快照 ID 下載第 0 塊也一樣；另外兩支各問到自己的那一份，下載到的每一塊和上傳的一模一樣

#### Scenario: 還不完整的快照

- **WHEN** Brisbane 有五個事件，兩支手機各從 cursor 3 下載；之後 Taylor 的手機只上傳了 S 的第 0 塊，S 涵蓋的序號是 2；清除；Taylor 的手機再上傳 S 的第 1 塊
- **THEN** S 刪了；第 1 塊被拒絕，原因是沒有快照（SYNC-104.1）

#### Scenario: 30 天的規則讓它接不上

- **WHEN** Brisbane 有五個事件，沒有手機下載過；Taylor 的手機在 T+29D 上傳 S，涵蓋的序號是 3；在 T+2,592,000,000 清除，再在 T+2,592,000,001 清除
- **THEN** 第一次清除之後，五個事件和 S 都還在；第二次清除刪了五個事件，同一次也刪了 S：Casey 的手機問有沒有快照，被拒絕，原因是沒有快照

#### Scenario: 清除之後才上傳的快照

- **WHEN** Brisbane 的五個事件都刪了；之後 Taylor 的手機上傳 S，涵蓋的序號是 3；再清除
- **THEN** S 的三塊都回答存好了；清除之後 S 刪了

#### Scenario: 每個群組各看各的

- **WHEN** Taylor 的手機也建立了 Tokyo，Casey 的手機也是它的成員手機；Brisbane 和 Tokyo 各有兩個事件，兩支手機在 Brisbane 各從 cursor 2 下載，在 Tokyo 沒有下載過；之後 Taylor 的手機在兩個群組各上傳一份給 Casey 的手機的快照，涵蓋的序號都是 1；清除
- **THEN** Brisbane 的那一份刪了；Tokyo 的那一份還在，Casey 的手機在 Tokyo 問得到它

### Requirement: SYNC-148.1 清除刪掉開始超過 30 天的快照

WHEN 清除執行，the API SHALL 刪掉開始的時間比清除用的 API 的時間早超過 2,592,000,000 毫秒（30 天）的每一份快照和它的每一塊，完整不完整、收件的手機下載過它的分塊沒有都一樣；開始剛好滿 2,592,000,000 毫秒的快照不因為這條規則被刪。快照開始的時間是 API 開始它時（SYNC-101.1）API 的時間：之後存下的分塊和再送到的第 0 塊（SYNC-102.1）都不改它，換掉它的那一份快照有自己的開始時間。清除刪掉的快照，不論是因為這條規則還是 SYNC-147.1，它的分塊都不再算進群組存著的快照的大小（SYNC-107.1）。

#### Scenario: 超過 30 天

- **WHEN** Taylor 的手機在 T 上傳 S；在 T+2,592,000,000 清除，再在 T+2,592,000,001 清除
- **THEN** 第一次清除之後 S 還在，Casey 的手機問得到它；第二次之後 S 刪了，Casey 的手機問有沒有快照，被拒絕，原因是沒有快照

#### Scenario: 從開始的那一刻算

- **WHEN** Taylor 的手機在 T 上傳 S 的第 0 塊，在 T+5D 上傳第 1、2 塊，在 T+6D 用別的內容再上傳第 0 塊；在 T+2,592,000,000 清除，再在 T+2,592,000,001 清除
- **THEN** 四個上傳都回答存好了；第一次清除之後 S 還在，第二次之後 S 刪了：它在 T 開始

#### Scenario: 換掉它的那一份

- **WHEN** Taylor 的手機在 T 上傳 S，在 T+10D 上傳 S2，S2 也是給 Casey 的手機的；在 T+2,592,000,001 清除，在 T+40D 清除，再在 T+40D+1 清除
- **THEN** 前兩次清除之後 S2 都還在；第三次之後 S2 刪了

#### Scenario: 還不完整的，和下載過的

- **WHEN** Taylor 的手機在 T 只上傳了 S 的第 0 塊，另外上傳了給自己的 S2，並把 S2 的三塊都下載了；在 T+2,592,000,001 清除
- **THEN** 兩份都刪了

#### Scenario: 各算各的

- **WHEN** Taylor 的手機在 T 上傳 S；Casey 的手機在 T+D 上傳給 Taylor 的手機的 S2；Taylor 的手機建立 Tokyo，在 T+D 上傳 Tokyo 給自己的 S3；在 T+2,592,000,001 清除
- **THEN** S 刪了；S2 和 S3 都還在

#### Scenario: 讓出快照的空間

- **WHEN** 另一支手機也是 Brisbane 的成員手機。Taylor 的手機在 T+60,000 開始給 Casey 的手機的 S，共 64 塊，加起來 16,777,175 bytes，在 T+180,000 上傳給自己的 S2 的第 0 塊，41 bytes，這時 Brisbane 存著的快照剛好是 16,777,216 bytes；它上傳給另一支手機的 S3 的第 0 塊，41 bytes；在 T+60,000+2,592,000,001 清除；再上傳 S3 的第 0 塊，這次是 262,144 bytes
- **THEN** 清除之前那一塊被拒絕，原因是快照存滿了；清除刪了 S，S2 還在；清除之後那一塊存下

### Requirement: SYNC-145.2 Workers 上由 Cron 觸發清除

WHEN Cloudflare 照 Cron 的排程觸發 Workers 的入口檔，the API SHALL 用這個環境的資料庫和這時 API 的時間執行一次清除，也就是入口檔被呼叫時的時間，不是 Cloudflare 排定這次觸發的時間；清除做完，這次觸發才算結束；清除沒有做完時，這次觸發以錯誤結束，所以 Cloudflare 的紀錄上看得出它失敗了。只有 Workers 的入口檔知道 Cron：清除只拿資料庫和時間，在 Node 上直接呼叫時做的事一模一樣。

#### Scenario: Cron 觸發

- **WHEN** Brisbane 有 31 天前收到的事件 A 和 29 天前收到的事件 B，序號是 1、2，沒有手機下載過；測試照 Cloudflare 觸發 Cron 的方式呼叫 Workers 的入口檔，交給它的資料庫是測試的資料庫，排定的時間是兩天前
- **THEN** 呼叫結束時 A 已經刪了，B 還在：從 cursor 0 下載得到需要快照的回答，從 cursor 1 下載得到 B。照排定的時間算，A 才收到 29 天，不會被刪

#### Scenario: 連不上資料庫

- **WHEN** 同樣的呼叫，交給它的資料庫連不上
- **THEN** 呼叫以錯誤結束

### Requirement: SYNC-146.1 (manual) staging 和 production 每天清除一次

WHILE API 部署在 Cloudflare Workers 的 staging 或 production，the API SHALL 每天由 Cron 觸發一次清除。

#### Scenario: 部署之後的 Cron 紀錄

- **WHEN** staging 的 Worker 帶著 Cron 的設定部署超過一天
- **THEN** Cloudflare 儀表板上這個 Worker 的 Cron 觸發紀錄，在過去 24 小時有一次，結果是成功；production 的 Worker 也一樣

### Requirement: SYNC-162.1 一頁的回應列出要快照的成員手機

The API SHALL 記著每支成員手機在每個群組是不是在等快照，和最後一次記成是的時間：回答它的下載需要快照或從這裡接著時（SYNC-136.2、SYNC-171.1），和拒絕它問有沒有快照的請求、原因是沒有快照時（SYNC-108.2），記成是，時間是這時 API 的時間；回傳它一頁時（SYNC-57.3）記成不是；別的請求和清除都不改它，回答它有快照的也不改。沒有快照的回答不記進度（SYNC-58.1）。WHEN API 回傳一頁，the API SHALL 在回應的標頭 `x-snapshot-needed-by` 列出這個群組這時要快照的成員手機，值是它們的裝置 ID 照 SYNC-163.1 寫成的一行。要快照的，是送請求的手機以外、符合這三項的每一支成員手機：API 記著它在等快照；記成是的時間不比這時 API 的時間早超過 2,592,000,000 毫秒（30 天），剛好 30 天的仍列出；而且這個群組沒有替它存著接得上的快照，也就是涵蓋的序號不比群組清到的序號小的完整快照。它們依記成是的時間從早到晚列出，時間相同時依裝置 ID 從小到大（SYNC-1.1 比裝置 ID 的比法）。沒有要快照的成員手機時，回應不帶這個標頭；需要快照的回答、從這裡接著的回答、拒絕，以及上傳和快照 API 的回應都不帶它。

#### Scenario: 一支手機在等

- **WHEN** Brisbane 的五個事件在 T+2,592,000,001 的清除裡都刪了；API 的時間是 T+31D 時，Casey 的手機從 cursor 2 下載，Taylor 的手機再從 cursor 5 下載
- **THEN** Casey 的手機得到需要快照的回答，回應沒有 `x-snapshot-needed-by`；Taylor 的手機得到沒有事件的一頁，回應的 `x-snapshot-needed-by` 是 Casey 的手機的裝置 ID

#### Scenario: 沒有手機在等

- **WHEN** Brisbane 有三個事件，兩支手機各從 cursor 0 下載
- **THEN** 兩個回應都沒有 `x-snapshot-needed-by`

#### Scenario: 得到一頁之後不再列出

- **WHEN** Casey 的手機在等快照，Brisbane 清到的序號是 5；Casey 的手機從 cursor 5 下載，Taylor 的手機再從 cursor 5 下載
- **THEN** Casey 的手機得到沒有事件的一頁；Taylor 的手機的回應沒有 `x-snapshot-needed-by`

#### Scenario: 接得上的快照

- **WHEN** Casey 的手機在等快照，Brisbane 清到的序號是 5；Taylor 的手機上傳給它的 S，涵蓋的序號是 5，每上傳一塊之後從 cursor 5 下載一次
- **THEN** 前兩次下載的回應都列出 Casey 的手機；第三次，S 完整了，回應沒有 `x-snapshot-needed-by`

#### Scenario: 接不上的快照

- **WHEN** Casey 的手機在等快照，Brisbane 清到的序號是 5；Taylor 的手機上傳給它的 S，涵蓋的序號是 4，再從 cursor 5 下載；之後 Casey 的手機問有沒有快照，得到 S，Taylor 的手機再下載一次
- **THEN** 兩個回應都列出 Casey 的手機：回答它有快照不改它在等

#### Scenario: 超過 30 天

- **WHEN** Casey 的手機在 T+31D 從 cursor 2 下載，得到需要快照的回答；Taylor 的手機在 T+61D 和 T+61D+1 各從 cursor 5 下載；Casey 的手機在 T+61D+1 再從 cursor 2 下載，Taylor 的手機再下載一次
- **THEN** Taylor 的手機的三個回應，第一個列出 Casey 的手機，第二個沒有 `x-snapshot-needed-by`，第三個又列出它

#### Scenario: 兩支手機在等

- **WHEN** 另一支手機也是 Brisbane 的成員手機，Brisbane 清到的序號是 5；另一支手機在 T+31D 從 cursor 0 下載，Casey 的手機在 T+31D+1,000 從 cursor 2 下載，Taylor 的手機再從 cursor 5 下載
- **THEN** `x-snapshot-needed-by` 依序是另一支手機和 Casey 的手機的裝置 ID，以一個逗號相連；兩支手機在同一個時間下載時，裝置 ID 比較小的在前

#### Scenario: 上傳、被拒絕的下載和清除不改它

- **WHEN** Casey 的手機在等快照；之後它上傳一個事件，從比群組最新的序號大的 cursor 下載而被拒絕，再清除一次；Taylor 的手機下載
- **THEN** 回應仍列出 Casey 的手機

#### Scenario: 每個群組各看各的

- **WHEN** Casey 的手機在 Brisbane 在等快照；Taylor 的手機建立了 Tokyo，Casey 的手機也是它的成員手機；Taylor 的手機下載 Tokyo
- **THEN** 回應沒有 `x-snapshot-needed-by`

#### Scenario: 還沒有進度的成員手機

- **WHEN** Brisbane 的五個事件都刪了，Casey 的手機從來沒有下載過；Taylor 的手機從 cursor 5 下載
- **THEN** 回應沒有 `x-snapshot-needed-by`

#### Scenario: 問有沒有快照，被回答沒有

- **WHEN** Brisbane 有三個事件，沒有清除過，也沒有快照；Casey 的手機從來沒有下載過。Taylor 的手機從 cursor 3 下載，Casey 的手機問有沒有快照，Taylor 的手機再下載一次；之後 Casey 的手機從 cursor 3 下載，Taylor 的手機再下載一次
- **THEN** Casey 的手機問的時候被拒絕，原因是沒有快照；Taylor 的手機的三個回應，只有第二個有 `x-snapshot-needed-by`，是 Casey 的手機的裝置 ID

#### Scenario: 被回答有快照的不算在等

- **WHEN** Brisbane 有三個事件；Taylor 的手機上傳了給 Casey 的手機的 S，涵蓋的序號是 3，Casey 的手機問有沒有快照。之後 Taylor 的手機上傳給它的 S2 的第 0 塊，S 被換掉了（SYNC-101.1），再從 cursor 3 下載；Casey 的手機再問一次，Taylor 的手機再下載一次
- **THEN** Casey 的手機第一次問得到 S，Taylor 的手機的回應沒有 `x-snapshot-needed-by`；第二次問被拒絕，原因是沒有快照，Taylor 的手機的回應列出 Casey 的手機

#### Scenario: 問有沒有快照的也依記成是的時間

- **WHEN** 另一支手機也是 Brisbane 的成員手機，Brisbane 沒有事件，也沒有快照；Casey 的手機在 T+1,000、另一支手機在 T+2,000 各問有沒有快照。Taylor 的手機在 T+2,000、T+30D+1,000 和 T+30D+1,001 各從 cursor 0 下載；Casey 的手機在 T+30D+1,001 再問一次，Taylor 的手機再下載一次
- **THEN** Taylor 的手機的四個回應的 `x-snapshot-needed-by`：前兩個依序是 Casey 的手機和另一支手機，第三個只有另一支手機，第四個依序是另一支手機和 Casey 的手機

#### Scenario: 沒有快照的回答不記進度

- **WHEN** Brisbane 有三個事件；Casey 的手機在 T+1,000 從 cursor 2 下載，在 T+2,000 問有沒有快照，被拒絕，原因是沒有快照
- **THEN** 資料庫裡它在 Brisbane 的進度仍是 cursor 2 和時間 T+1,000

### Requirement: SYNC-163.1 `x-snapshot-needed-by` 的寫法和讀法

The domain package SHALL 寫出和讀出 `x-snapshot-needed-by` 這個標頭的值，the API 和手機 app 用同一份：交來的是一個以上、彼此都不相同的小寫第 4 版 UUID 時，寫出的是它們依交來的順序以一個逗號相連的一行，沒有空白，交來的不是這樣時丟出錯誤；讀的時候，值是這樣的一行時回報這些裝置 ID，順序不變，沒有這個標頭或值是別的任何寫法時，回報一個都沒有，不挑出其中寫對的那幾個。

#### Scenario: 一個和幾個

- **WHEN** 值是 `7c9e6679-7425-40de-944b-e07fc1f90ae7`；或是 `7c9e6679-7425-40de-944b-e07fc1f90ae7,4b1d7a52-6f0e-4c83-9a2b-5d3e8f7c1a90`
- **THEN** 回報一個和兩個裝置 ID，順序不變；把這些裝置 ID 交去寫出，得到的就是原本的那一行

#### Scenario: 沒有標頭

- **WHEN** 回應沒有這個標頭，值是空值或沒有值
- **THEN** 回報一個都沒有

#### Scenario: 別的寫法

- **WHEN** 值是空的文字；逗號後面有一個空白；結尾多一個逗號；兩個相同的裝置 ID；裝置 ID 是大寫的、第 1 版的或少一個字元的；一個寫對、另一個寫錯；`none`；或不是文字
- **THEN** 都回報一個都沒有

#### Scenario: 寫不出來的

- **WHEN** 交去寫出的是空的一串、兩個相同的裝置 ID，或大寫的裝置 ID
- **THEN** 都丟出錯誤

### Requirement: SYNC-171.1 沒有成員手機做得出快照時，回答從這裡接著

IF 成員手機下載時帶的 cursor 比這個群組清到的序號小，請求沒有被 SYNC-59.1 拒絕，而這三項都成立：這個群組沒有替任何一支成員手機存著涵蓋的序號比這個 cursor 大的完整快照，給送請求的這支手機的也算；這個群組別的每一支成員手機，API 都記著它在等快照（SYNC-162.1）；它們每一支不是沒有進度，就是進度的 cursor 不比這個 cursor 大（SYNC-58.1），THEN the API SHALL 不回答需要快照（SYNC-136.2），改回答從這裡接著，不回傳一頁：狀態碼是 410，內容通過 SYNC-172.1 的判定，帶著這個群組清到的序號，回應帶著 `Cache-Control: no-store`；並和需要快照的回答一樣，記下這支手機的進度是請求帶的 cursor 和這時 API 的時間（SYNC-58.1），也記下它在等快照（SYNC-162.1）。只有一支成員手機的群組沒有別的成員手機，所以它落後、群組又沒有那樣的快照時，得到的就是這個回答。這三項都成立時，別的成員手機從 API 拿到的事件都不比這支手機多：它們要的快照只有這支手機做得出來，而補得上這支手機缺的事件的快照，沒有一支做得出來。有一項不成立時照 SYNC-136.2 回答需要快照：不在等快照的成員手機，從來沒有下載過的也算，可能有這支手機沒有的事件；進度的 cursor 比較大的也是；那樣的快照，收件的手機可能已經匯入了，是給這支手機的就該先匯入。在等快照卻沒有進度的成員手機，是問過有沒有快照、被回答沒有（SYNC-108.2），卻從來沒有下載過的：它手上有的，只可能來自那之後替它存的快照，那份快照還存著時第一項不成立。這三項看的是同一個時刻的群組：API 在記下這支手機的進度和它在等快照的同一個資料庫 transaction 裡判斷，所以別的請求和清除同時進行時（SYNC-140.1），回答根據的不是一半之前、一半之後的樣子。

#### Scenario: 只有一支成員手機的群組

- **WHEN** Brisbane 只有 Taylor 的手機這一支成員手機，五個事件都刪了；它從 cursor 2 下載，再從 cursor 5 下載
- **THEN** 前者得到從這裡接著的回答（410），內容是 `{"error":"continue","after":5}`，標頭有 `Cache-Control: no-store`，沒有 `x-snapshot-needed-by`；後者得到沒有事件的一頁

#### Scenario: 另一支手機不在等快照

- **WHEN** Brisbane 的五個事件都刪了；Casey 的手機從來沒有下載過，Taylor 的手機從 cursor 2 下載；之後 Casey 的手機從 cursor 5 下載，Taylor 的手機再從 cursor 2 下載
- **THEN** Taylor 的手機兩次都得到需要快照的回答，不是從這裡接著

#### Scenario: 每支手機都在等，cursor 最大的接著

- **WHEN** Brisbane 的五個事件都刪了；Casey 的手機從 cursor 2 下載，Taylor 的手機從 cursor 3 下載，Casey 的手機再從 cursor 2 下載
- **THEN** Casey 的手機兩次都得到需要快照的回答；Taylor 的手機得到從這裡接著的回答，帶著 5

#### Scenario: cursor 一樣大

- **WHEN** Brisbane 的五個事件都刪了；Casey 的手機和 Taylor 的手機先後從 cursor 3 下載，再各下載一次
- **THEN** 第一個回答是需要快照，那時 Taylor 的手機還不在等；之後的三個都是從這裡接著，帶著 5

#### Scenario: 接著之後

- **WHEN** Brisbane 的五個事件都刪了，Casey 的手機從 cursor 2 下載過；Taylor 的手機從 cursor 3 下載，得到從這裡接著的回答，再從 cursor 5 下載；Casey 的手機再從 cursor 2 下載
- **THEN** Taylor 的手機得到沒有事件的一頁，回應的 `x-snapshot-needed-by` 是 Casey 的手機的裝置 ID；Casey 的手機得到需要快照的回答：Taylor 的手機不在等了

#### Scenario: 三支成員手機

- **WHEN** 另一支手機也是 Brisbane 的成員手機，五個事件都刪了；Casey 的手機從 cursor 2 下載，Taylor 的手機從 cursor 3 下載；另一支手機從 cursor 1 下載，Taylor 的手機再從 cursor 3 下載
- **THEN** Taylor 的手機先得到需要快照的回答，因為另一支手機不在等；另一支手機得到需要快照的回答；Taylor 的手機第二次得到從這裡接著

#### Scenario: 群組替別支成員手機存著的快照

- **WHEN** Brisbane 的五個事件都刪了，Casey 的手機從 cursor 2 下載過；Brisbane 替它存著完整的快照，涵蓋的序號是 4；Taylor 的手機從 cursor 3 下載，再從 cursor 4 下載。那份快照只上傳了第 0、1 塊時，Taylor 的手機從 cursor 3 下載
- **THEN** 完整的那一份在時，cursor 3 得到需要快照的回答：Casey 的手機可能已經匯入它；cursor 4 得到從這裡接著。還不完整的那一份不算，cursor 3 得到從這裡接著

#### Scenario: 給自己的快照先匯入

- **WHEN** Brisbane 的五個事件都刪了，Casey 的手機從 cursor 2 下載過；Brisbane 替 Taylor 的手機存著完整的快照，涵蓋的序號是 4；Taylor 的手機從 cursor 3 下載，再從 cursor 4 下載
- **THEN** cursor 3 得到需要快照的回答；cursor 4 得到從這裡接著，帶著 5

#### Scenario: 在等快照、還沒有進度的成員手機

- **WHEN** Brisbane 的五個事件都刪了；Casey 的手機從來沒有下載過，它問有沒有快照，被回答沒有；Taylor 的手機從 cursor 3 下載
- **THEN** 得到從這裡接著的回答

#### Scenario: 記下進度，也記下它在等快照

- **WHEN** Brisbane 只有 Taylor 的手機這一支成員手機，五個事件都刪了；它在 T+31D+9,000 從 cursor 2 下載。之後 Casey 的手機成為成員手機，在 T+31D+10,000 從 cursor 5 下載
- **THEN** 資料庫裡 Taylor 的手機在 Brisbane 的進度是 cursor 2 和時間 T+31D+9,000；Casey 的手機的回應列出 Taylor 的手機

#### Scenario: 清到的序號後面還有事件

- **WHEN** Brisbane 只有 Taylor 的手機這一支成員手機；它在 T 上傳三個事件，在 T+2D 再上傳兩個，序號是 4、5；在 T+2,592,000,001 清除，前三個刪了，後兩個還在。API 的時間是 T+31D 時，它從 cursor 1 下載，再從 cursor 3 下載
- **THEN** 前者得到從這裡接著的回答，帶著 3，是群組清到的序號，不是群組最新的序號；後者得到序號 4、5 的事件

#### Scenario: 超過 30 天沒有再下載的成員手機仍算在等

- **WHEN** Brisbane 的五個事件都刪了；Casey 的手機在 T+31D 從 cursor 2 下載，得到需要快照的回答，之後沒有再下載；Taylor 的手機在 T+61D+1 從 cursor 3 下載，再從 cursor 5 下載
- **THEN** 前者得到從這裡接著的回答，帶著 5；後者得到沒有事件的一頁，回應沒有 `x-snapshot-needed-by`：Casey 的手機不再被列出（SYNC-162.1），仍算在等快照

#### Scenario: 被拒絕的請求

- **WHEN** Brisbane 只有 Taylor 的手機這一支成員手機，五個事件都刪了；它從 cursor 6 下載；另一支註冊過、不是成員手機的手機從 cursor 2 下載
- **THEN** 前者被拒絕，原因是內容不對（SYNC-59.1）；後者被拒絕，原因是不是成員（SYNC-49.3）

#### Scenario: 每個群組各看各的

- **WHEN** Brisbane 的五個事件都刪了，Casey 的手機不在等快照；Taylor 的手機建立了 Tokyo，只有它是 Tokyo 的成員手機，Tokyo 的兩個事件也都刪了；Taylor 的手機從 cursor 1 下載 Tokyo，從 cursor 2 下載 Brisbane
- **THEN** Tokyo 的回答是從這裡接著，帶著 2；Brisbane 的回答是需要快照

### Requirement: SYNC-172.1 從這裡接著的回答的判定

The domain package SHALL 判定一個值是不是從這裡接著的回答的內容：值剛好只有原因和序號兩項，原因是 `continue`，序號是 1 到 9,007,199,254,740,991 之間的整數時才是；這種回答的狀態碼是 410。它不是需要快照的回答（SYNC-137.1），不是事件 API 的拒絕，也不是一頁：SYNC-62.3 和 SYNC-137.1 的判定都不收它，這個判定也不收需要快照的回答。

#### Scenario: 是從這裡接著的回答

- **WHEN** 值是 `{"error":"continue","after":5}`，或序號是 1 或 9,007,199,254,740,991
- **THEN** 是；它的狀態碼是 410

#### Scenario: 不是從這裡接著的回答

- **WHEN** 值沒有序號，或多帶一項，例如群組 ID；序號是 0、-1、1.5、9,007,199,254,740,992、文字 `5` 或空值；原因是 `Continue`、後面多一個空白的 `continue `、`snapshot-needed`，或不是文字；或值是空的物件、空值、文字 `continue`、陣列或數字
- **THEN** 都不是

#### Scenario: 不是需要快照的回答、拒絕或一頁

- **WHEN** 把 `{"error":"continue","after":5}` 交給需要快照的回答的判定（SYNC-137.1）、事件 API 的拒絕的判定和一頁的判定（SYNC-62.3）；把 `{"error":"snapshot-needed"}` 交給這個判定
- **THEN** 都不是

### Requirement: SYNC-65.1 時間戳記的裝置 ID 不是上傳的裝置時不套用

IF 事件的時間戳記的裝置 ID 和上傳它的裝置 ID 不是一模一樣的文字，THEN the domain package SHALL 判定它不套用，原因是裝置。只看事件自己的時間戳記：單位根據的版本可以是任何裝置的。沒有外層資訊時不檢查這一條。

#### Scenario: 冒用別的裝置

- **WHEN** 上傳的裝置 ID 是 `phone-b`，事件的時間戳記是 `2000/0/phone-a`
- **THEN** 不套用，原因是裝置

#### Scenario: 自己的裝置

- **WHEN** 上傳的裝置 ID 是 `phone-b`，事件的時間戳記是 `2000/0/phone-b`
- **THEN** 可以套用

#### Scenario: 寫法要一模一樣

- **WHEN** 上傳的裝置 ID 是 `phone-b`，事件的時間戳記的裝置 ID 是 `Phone-B`、`phone-b2` 或 `phone-`
- **THEN** 都不套用，原因是裝置

#### Scenario: 根據的版本是別的裝置的

- **WHEN** 上傳的裝置 ID 是 `phone-b`，事件在 `3000/0/phone-b` 改 Dinner 的標題，根據的版本是 `1000/0/phone-a`
- **THEN** 可以套用

#### Scenario: 永久刪除的事件

- **WHEN** 上傳的裝置 ID 是 `phone-b`，永久刪除 Dinner 的事件的時間戳記是 `2000/0/phone-a`
- **THEN** 不套用，原因是裝置

#### Scenario: 還沒送出的修改

- **WHEN** 手機判定自己還沒送出的修改，沒有外層資訊
- **THEN** 可以套用

### Requirement: SYNC-66.1 群組鑰匙是 secure store 裡的項目

The mobile app SHALL 把 secure store 裡名稱是 `group-key.<群組 ID>.<鑰匙世代的十進位寫法>` 的項目，當成那個共同帳本那個鑰匙世代的群組鑰匙：值是 64 個小寫十六進位字元，也就是 32 bytes；沒有這個項目，或它的值不是這樣寫的，這支手機就沒有那個世代的群組鑰匙。

#### Scenario: 有鑰匙

- **WHEN** Taylor 的手機的 secure store 裡有 `group-key.<Brisbane 的群組 ID>.1`，值是 64 個小寫十六進位字元；它新增 Dinner 之後同步
- **THEN** 上傳的內容用這 32 bytes 解得開（SYNC-67.1）

#### Scenario: 值的寫法不對

- **WHEN** 那個項目的值是 62 個十六進位字元、大寫的十六進位，或文字 `not a key`
- **THEN** 這支手機沒有那個世代的群組鑰匙：同步時不上傳（SYNC-95.1）

#### Scenario: 別的共同帳本的鑰匙

- **WHEN** secure store 裡只有 `group-key.<Tokyo 的群組 ID>.1`，Taylor 的手機在 Brisbane 新增 Dinner 之後同步
- **THEN** 不上傳，Dinner 的事件仍待上傳

### Requirement: SYNC-67.1 事件用群組鑰匙加密之後才上傳

WHEN 手機 app 上傳事件，the mobile app SHALL 讓請求裡每個事件的內容是這個事件的密文（SHARING-1.1），請求的鑰匙世代是這支手機在這個共同帳本的鑰匙世代（SYNC-94.1）：鑰匙是這個共同帳本那個世代的群組鑰匙；明文是事件的內容寫成 JSON（`JSON.stringify`，沒有多餘的空白）的 UTF-8 編碼；nonce 是 `expo-crypto` 的 `getRandomValues` 或 `getRandomBytesAsync` 給的 24 bytes，每加密一次換一個，同一個事件再上傳時也換；附加資料是五行 ASCII 文字以換行（`0x0a`）相連、最後一行後面沒有換行的 bytes，依序是 `shared-expense/event/v1`、群組 ID、事件 ID、上傳這個請求的裝置 ID，也就是這支手機的裝置身分的裝置 ID（sharing），和鑰匙世代的十進位寫法。事件的內容只以密文離開手機。

#### Scenario: 別支手機解得開

- **WHEN** Taylor 的手機新增 Dinner 之後同步
- **THEN** 上傳的請求的鑰匙世代是 1；用 Brisbane 鑰匙世代 1 的群組鑰匙，和 `shared-expense/event/v1`、Brisbane 的群組 ID、這個事件的事件 ID、A、`1` 這五行附加資料，解開 API 存下的內容，得到的就是 Dinner 的事件的 JSON；內容的 bytes 數是這段 JSON 的 bytes 數加 41

#### Scenario: 還款的事件

- **WHEN** Taylor 的手機記下一筆還款之後同步
- **THEN** 用 Brisbane 鑰匙世代 1 的群組鑰匙和這個事件的五行附加資料，解開 API 存下的內容，得到的就是這筆還款的第一個事件的 JSON（SYNC-421.1）；API 存下的內容裡找不到付款的人和收款的人的成員 ID（SYNC-428.1）

#### Scenario: ASCII 以外的文字

- **WHEN** Taylor 的手機新增標題是「晚餐 🍜🧡」、備註是「Café ½ ₩ — naïve」的支出之後同步，Casey 的手機再同步
- **THEN** API 上那個事件解開之後，就是這個事件的 JSON 的 UTF-8 編碼，一個 byte 都不差；Casey 的手機上這筆支出的標題和備註也一字不差，兩支手機的 Brisbane 一模一樣

#### Scenario: 附加資料差一項就解不開

- **WHEN** 解開時，附加資料的群組 ID 換成 Tokyo 的、事件 ID 換成另一個事件的、裝置 ID 換成 B、鑰匙世代換成 `2`，或最後多一個換行
- **THEN** 都解不開

#### Scenario: 每次加密都換 nonce

- **WHEN** Taylor 的手機上傳三個事件，回應在路上丟了，下一次同步再上傳一次
- **THEN** 六份密文的 nonce 都不同，都是 `expo-crypto` 的 `getRandomValues` 或 `getRandomBytesAsync` 給的，沒有用到 `getRandomBytes`

#### Scenario: 這支手機的鑰匙世代

- **WHEN** API 上 Brisbane 的鑰匙世代是 2，替 Taylor 的手機存下了鑰匙世代 2 的群組鑰匙，它也還有鑰匙世代 1 的；新增 Dinner 之後同步
- **THEN** 上傳的請求的鑰匙世代是 2；內容用鑰匙世代 2 的鑰匙和最後一行是 `2` 的附加資料解得開，用鑰匙世代 1 的解不開

#### Scenario: 內容只以密文離開手機

- **WHEN** Taylor 的手機新增標題是「Zanzibar ferry」、備註是「Stone Town pier」的支出之後同步
- **THEN** 在手機送出的每個請求的網址、標頭和內容裡，和 API 的資料庫裡，都找不到「Zanzibar」和「Stone Town」，不論是原文、十六進位還是 Base64

### Requirement: SYNC-68.3 同步一個共同帳本時先下載，再上傳，上傳之後再下載

WHEN 手機 app 同步一個共同帳本，the mobile app SHALL 先下載這個共同帳本的事件（SYNC-69.2）——它等著完成換機時，先照 sharing 的 SHARING-355.2 送完成換機的請求，API 回答換機好了才下載，不然這次同步到此結束——下載完了才上傳它待上傳的事件（SYNC-76.1），沒有待上傳的事件時不送上傳的請求；上傳得到 API 確認之後再下載一次（SYNC-160.2），之後不再下載，也不再上傳事件；這些都做完了，最後一個得到一頁的下載的回應又列出要快照的成員手機時，替它們上傳快照（SYNC-166.1），這次同步才結束；只同步這一個共同帳本：別的共同帳本待上傳的事件、個人的資料和還不是共同帳本的群組都不送出；除了時間戳記的檢查連別的共同帳本的待上傳事件一起做（SYNC-84.1），也都不改。

#### Scenario: 有待上傳的事件

- **WHEN** Taylor 的手機新增 Dinner 之後同步
- **THEN** API 依序收到這支手機對 Brisbane 的下載（after=0）、上傳和下載（after=0），沒有別的請求；Dinner 的事件存在 API 上，序號是 1，手機上沒有待上傳的事件

#### Scenario: 沒有待上傳的事件

- **WHEN** Taylor 的手機沒有待上傳的事件，同步
- **THEN** API 只收到一個下載的請求

#### Scenario: 別人的修改先下來

- **WHEN** Casey 的手機上傳了 Lunch；Taylor 的手機新增 Dinner 之後同步
- **THEN** Taylor 的手機先下載到 Lunch 並套用，再上傳 Dinner：Dinner 的序號是 2，Taylor 的手機的 Brisbane 有 Lunch 和 Dinner

#### Scenario: 只同步這一個共同帳本

- **WHEN** Taylor 的手機上 Brisbane 和 Tokyo 都是共同帳本，各有一個待上傳的事件，另有一筆個人支出；同步 Brisbane
- **THEN** API 只收到對 Brisbane 的請求；Tokyo 的事件仍待上傳

### Requirement: SYNC-69.2 從 cursor 一頁一頁下載

WHEN 手機 app 下載一個共同帳本的事件，the mobile app SHALL 用這支手機在這個共同帳本的 cursor 下載一頁，把這一頁的事件依序號套用（SYNC-28.3），交去套用的是 API 給每個事件的事件 ID、上傳的裝置 ID 和收到時間，和解開的內容（SYNC-72.1），再把 cursor 移到這一頁最後一個事件的序號；這一頁說之後還有事件時，用新的 cursor 再下載，直到一頁說之後沒有事件、或一頁沒有事件為止。沒有事件的一頁不移動 cursor，它說之後還有事件時下載也到此為止，接著照常上傳（它的請求帶的不是存下那一刻的 cursor 時照 SYNC-71.4 結束這次同步）：照它說的再下載，會用同一個 cursor 一直問下去。這支手機自己上傳的事件也會下載到：可以套用的照 SYNC-28.3 算進收到的結果，本機資料已經合併過它時紀錄不變，SYNC-96.1 的情況另外換時間戳記；不套用的照 SYNC-350.1 和 SYNC-351.1 記下並退回。

#### Scenario: 一頁

- **WHEN** Casey 的手機上傳了 Lunch 的第一個事件和把它的標題改成「Brunch」的事件；Taylor 的手機同步兩次
- **THEN** 第一次的下載是 after=0，之後 Taylor 的手機的 Brisbane 有 Brunch；第二次的下載是 after=2

#### Scenario: 好幾頁

- **WHEN** Casey 的手機上傳了 250 筆支出的第一個事件；Taylor 的手機同步兩次
- **THEN** 第一次同步的下載依序是 after=0、after=100 和 after=200，之後 Taylor 的手機的 Brisbane 有這 250 筆支出；第二次的下載是 after=250

#### Scenario: 剛好兩頁

- **WHEN** Casey 的手機上傳了 200 筆支出的第一個事件；Taylor 的手機同步
- **THEN** 下載依序是 after=0 和 after=100：第二頁說之後沒有事件了，沒有第三個請求

#### Scenario: 自己上傳的事件

- **WHEN** Taylor 的手機新增 Dinner 之後同步兩次
- **THEN** 第一次同步上傳之後的下載是 after=0，下載到自己的事件：Brisbane 的群組、成員、分類和支出都和上傳之前一樣，Dinner 只有一筆，沒有待上傳的事件，沒有不套用的紀錄；第二次同步的下載是 after=1

#### Scenario: 沒有新的事件

- **WHEN** Taylor 的手機的 cursor 是 2，Brisbane 沒有新的事件，連續同步三次
- **THEN** 三次的下載都是 after=2

#### Scenario: 沒有事件的一頁說之後還有事件

- **WHEN** Taylor 的手機新增 Dinner 之後同步，下載得到的回應是沒有事件的一頁，卻說之後還有事件
- **THEN** 手機沒有照它說的再下載：上傳之前的下載只有 after=0 的那一個；Dinner 的事件上傳了

#### Scenario: 用 API 給的上傳的裝置 ID 判定

- **WHEN** Casey 的手機上傳了 Lunch 的第一個事件，它的時間戳記的裝置 ID 卻是 A；Taylor 的手機同步
- **THEN** Taylor 的手機沒有 Lunch，留下一筆不套用的紀錄，原因是裝置，上傳的裝置 ID 是 B

#### Scenario: 用 API 給的收到時間判定

- **WHEN** API 的時間是 T+60000 時，Casey 的手機上傳了 Lunch 的第一個事件，時間戳記是 `T+720000/0/B`，比收到時間晚 11 分鐘；一天之後，手機的時鐘和 API 的時間都是 T+86,460,000，Taylor 的手機才同步
- **THEN** Taylor 的手機沒有 Lunch，留下一筆不套用的紀錄，原因是時鐘，收到時間是 T+60000

### Requirement: SYNC-70.1 一頁的事件和 cursor 一起存下

WHEN 手機 app 套用下載的一頁，the mobile app SHALL 在同一個 SQLite transaction 裡存下這一頁套用的結果（SYNC-28.3）和新的 cursor：其中任何一筆存不進去，或 app 在存好之前被結束，這一頁就一個事件都沒有套用，cursor 也沒有動，之後再同步時從原本的 cursor 下載；存好之後重新啟動 app，cursor 和套用的結果都還在。所以每個事件都會套用到，每筆紀錄只有一份。

#### Scenario: 存到一半失敗

- **WHEN** Casey 的手機上傳了 Lunch 的第一個事件、Taxi 的第一個事件和把 Brisbane 改名為「Brissie」的事件；Taylor 的手機同步時，不論套用這一頁的哪一筆寫入失敗
- **THEN** Taylor 的手機的本機資料和同步之前一樣：沒有 Lunch 和 Taxi，群組仍叫 Brisbane；恢復之後再同步，下載是 after=0，三個事件都套用了，Lunch 和 Taxi 各只有一筆；再同步一次，下載是 after=3

#### Scenario: 下載到一半被結束

- **WHEN** Casey 的手機上傳了 250 筆支出的第一個事件；Taylor 的手機同步時，存好第一頁之後 app 就被結束，第二頁的回應沒有收到；重新啟動 app 之後再同步
- **THEN** 這次的下載依序是 after=100 和 after=200，之後 Taylor 的手機的 Brisbane 有這 250 筆支出，每筆只有一份

#### Scenario: 重新啟動之後

- **WHEN** Taylor 的手機下載並套用了三個事件之後重新啟動 app，再同步
- **THEN** 下載是 after=3

### Requirement: SYNC-71.4 回應不是 cursor 之後的一頁時不套用

IF 下載的請求沒有得到回應，API 的回應不是一頁（狀態碼 200 和通過 SYNC-62.3 判定的內容），這一頁第一個事件的序號不是 cursor 的下一個，或這一頁沒有事件，而它的請求帶的不是 cursor，THEN the mobile app SHALL 不套用這個回應裡的任何事件，不移動 cursor，結束這次同步，不上傳；待上傳的事件都留著，之後再試。API 的回應是不是成員的拒絕時（SYNC-62.3），這次同步一樣到此為止、不上傳，但共同帳本成為唯讀副本，之後不再同步（SYNC-300.1）；是需要換鑰匙的拒絕時，這次同步到此為止，之後手機 app 替群組換鑰匙，再同步（sharing 的 SHARING-275.1）。只有同步開頭的下載得到需要快照的回答或從這裡接著的回答時不到此為止：手機 app 照 SYNC-164.1 補上資料，或照 SYNC-173.1 移動 cursor 再接著同步。比的是存下這一頁的那一刻本機資料裡的 cursor，在存下這一頁的同一個 SQLite transaction 裡比，所以請求送出之後本機資料換過時也不會存錯：沒有事件的一頁沒有自己的序號，比的是它的請求帶的 cursor，所以匯入把 cursor 換掉之後才送到的空的一頁不記上次同步的時間（SYNC-313.1），這次同步也不接著上傳匯入的資料裡待上傳的事件。

#### Scenario: 沒有網路

- **WHEN** Taylor 的手機新增 Dinner 之後，在沒有網路時同步；網路恢復之後再同步
- **THEN** 第一次沒有送出上傳的請求，Dinner 的事件仍待上傳，本機資料不變；第二次依序下載和上傳，Dinner 的事件存在 API 上

#### Scenario: 回應不是一頁

- **WHEN** Taylor 的手機新增 Dinner 之後同步，API 對下載回應狀態碼 200 和 `{}`、`{"events":[],"more":"no"}`、`{"events":[]}` 或 `not json`，或回應 500、404
- **THEN** 都沒有送出上傳的請求，Dinner 的事件仍待上傳；下一次同步的下載仍是 after=0

#### Scenario: 被 API 拒絕

- **WHEN** API 因為不是成員拒絕 Taylor 的手機的下載
- **THEN** 沒有送出上傳的請求，待上傳的事件都留著；Brisbane 成為唯讀副本，之後的同步不替它送請求（SYNC-300.1）

#### Scenario: 狀態碼 410，內容卻不是需要快照的回答

- **WHEN** Taylor 的手機新增 Dinner 之後同步，API 對下載回應狀態碼 410 和 `{}`、`{"error":"snapshot-needed","sequence":5}`、`{"error":"gone"}` 或 `not json`；或回應狀態碼 200 和 `{"error":"snapshot-needed"}`
- **THEN** 都不是需要快照的回答（SYNC-137.1），也不是一頁：手機沒有問 API 有沒有快照，沒有送出上傳的請求，Dinner 的事件仍待上傳，本機資料和同步之前一模一樣

#### Scenario: 不是從 cursor 的下一個開始

- **WHEN** Taylor 的手機的 cursor 是 0，API 回應的一頁只有一個序號是 2 的事件，它的內容是 Lunch 的第一個事件的密文
- **THEN** Taylor 的手機沒有 Lunch，下一次同步的下載仍是 after=0

#### Scenario: 超過 65,536 bytes 的事件

- **WHEN** API 回應的內容裡，序號 1 的事件是 Lunch 的第一個事件的密文，序號 2 的事件的內容是 65,537 bytes
- **THEN** 這個回應不是一頁（SYNC-62.3），所以整個不套用：Taylor 的手機沒有 Lunch，下一次同步的下載仍是 after=0

#### Scenario: 回應送到之前本機資料換了

- **WHEN** Taylor 的手機的 cursor 是 0 時留下本機資料的複本；Casey 的手機上傳了 Lunch，Taylor 的手機同步，cursor 是 1；Casey 的手機再上傳 Taxi，Taylor 的手機同步，下載（after=1）的回應送到的那一刻，把那份複本當成匯出檔匯入（backup），本機資料的 cursor 回到 0
- **THEN** 這一頁從序號 2 開始，不是 cursor 的下一個，所以不套用：Taylor 的手機沒有 Lunch 也沒有 Taxi；再同步，下載是 after=0，之後 Lunch 和 Taxi 都有，各一份

#### Scenario: 沒有事件的一頁送到之前本機資料換了

- **WHEN** Taylor 的手機新增 Dinner，在 cursor 是 0 時留下本機資料的複本，之後同步，cursor 是 1；再同步，下載（after=1）得到沒有事件的一頁，它送到的那一刻，把那份複本當成匯出檔匯入，本機資料的 cursor 回到 0，Dinner 的事件又待上傳
- **THEN** 這一頁回答的不是 cursor，所以這次同步到此為止：沒有上傳的請求，Brisbane 上次同步的時間是複本裡的；下一次同步的下載是 after=0

### Requirement: SYNC-72.1 解不開的事件當成空的內容來判定

IF 下載的事件，這支手機有它的鑰匙世代的群組鑰匙，卻解不開它的內容（SHARING-3.1），或解開的明文不是 UTF-8 的 JSON，THEN the mobile app SHALL 把它當成內容是空值的事件交去套用，所以它不套用，原因是結構，留下的紀錄的內容是空值（SYNC-31.2）；cursor 照樣往前，排在它後面的事件照常套用。解開一個事件用的是它的鑰匙世代的群組鑰匙和 SYNC-67.1 的附加資料，其中的事件 ID、裝置 ID 和鑰匙世代是 API 給這個事件的事件 ID、上傳的裝置 ID 和鑰匙世代。

#### Scenario: 解不開

- **WHEN** Casey 的手機依序上傳四個事件：Lunch 的第一個事件的密文改掉最後一個 byte 的；用另一把鑰匙加密的；加密時附加資料用了別的事件 ID 的；最後是好好加密的 Taxi 的第一個事件。Taylor 的手機同步
- **THEN** Taylor 的手機的 Brisbane 有 Taxi，沒有 Lunch；留下三筆不套用的紀錄，原因都是結構，內容都是空值，各帶著事件 ID、B 和收到時間；下一次同步的下載是 after=4

#### Scenario: 用別支手機的裝置 ID 加密

- **WHEN** 一個事件加密時附加資料的裝置 ID 是 A，卻由 Casey 的手機上傳
- **THEN** Taylor 的手機解不開它：不套用，原因是結構

#### Scenario: 明文不是 JSON

- **WHEN** Casey 的手機上傳的事件，明文是 `hello`，或是不是 UTF-8 的兩個 bytes `fffe`
- **THEN** 都不套用，原因是結構，紀錄的內容是空值

#### Scenario: 明文是 JSON，卻不是事件

- **WHEN** Casey 的手機上傳的事件，明文是 `[1,2]`
- **THEN** 不套用，原因是結構，紀錄的內容是 `[1,2]`（SYNC-31.2）

### Requirement: SYNC-73.1 沒有那個鑰匙世代的群組鑰匙時停在那個事件

IF 下載的一頁裡，有事件的鑰匙世代是這支手機沒有群組鑰匙的，而它的密文是這支手機認得的格式版本（不認得時照 SYNC-74.1），THEN the mobile app SHALL 照常套用它前面的事件，把 cursor 移到它的前一個序號，不套用它和它後面的事件，不留下不套用的紀錄，這次同步不再下載，接著照常上傳；之後手機有了那個世代的群組鑰匙，同步時就從這個 cursor 接著套用。

#### Scenario: 還沒拿到新的鑰匙

- **WHEN** Casey 的手機用鑰匙世代 1 上傳了 Lunch；之後 API 上 Brisbane 的鑰匙世代是 2，Casey 的手機有鑰匙世代 2 的群組鑰匙，用它上傳了 Taxi 和 Coffee；Taylor 的手機只有鑰匙世代 1 的群組鑰匙，同步兩次
- **THEN** Taylor 的手機的 Brisbane 有 Lunch，沒有 Taxi 和 Coffee，沒有不套用的紀錄；第一次只有一個下載（after=0），第二次的下載是 after=1

#### Scenario: 拿到之後

- **WHEN** 接著替 Taylor 的手機存下 Brisbane 鑰匙世代 2 的群組鑰匙，再同步兩次
- **THEN** 前一次的下載是 after=1，之後 Taylor 的手機的 Brisbane 有 Taxi 和 Coffee；後一次的下載是 after=3

#### Scenario: 停下的時候照常上傳

- **WHEN** API 上 Brisbane 的鑰匙世代是 2；Casey 的手機先前用鑰匙世代 1 上傳了 Lunch；Taylor 的手機只有鑰匙世代 2 的群組鑰匙，新增 Dinner 之後同步
- **THEN** Taylor 的手機沒有 Lunch，下一次同步的下載仍是 after=0；Dinner 的事件上傳了，序號是 2

### Requirement: SYNC-74.1 遇到不認得格式版本的事件時停在那裡

IF 下載的一頁裡，有事件的密文是這支手機不認得的格式版本（SHARING-4.2），或它解開的內容被判定為不認得格式版本（SYNC-3.1），THEN the mobile app SHALL 照常套用它前面的事件，把 cursor 移到它的前一個序號，不套用它和它後面的事件，不留下不套用的紀錄，這次同步不再下載，接著照常上傳；這個共同帳本照常記帳，別的共同帳本照常同步。之後每次同步都從這個 cursor 再下載，所以 app 更新到認得這個格式版本之後，就從這裡接著套用，不漏掉也不重複。密文的格式版本不必解開就看得到，所以這支手機沒有那個事件的鑰匙世代的群組鑰匙時，也照這一條。

#### Scenario: 格式版本 2 的事件

- **WHEN** Casey 的手機依序上傳 Lunch 的第一個事件、一個格式版本是 2 的事件和 Taxi 的第一個事件；Taylor 的手機新增 Dinner 之後同步兩次
- **THEN** Taylor 的手機的 Brisbane 有 Lunch 和 Dinner，沒有 Taxi，沒有不套用的紀錄；Dinner 的事件上傳了，序號是 4；第一次同步的下載是 after=0 和上傳之後的 after=1，第二次同步只有一個下載，是 after=1

#### Scenario: 密文的格式版本

- **WHEN** Casey 的手機上傳的事件，內容的第一個 byte 是 `02`，後面接著 Taxi 的第一個事件；Taylor 的手機同步
- **THEN** Taylor 的手機沒有 Taxi，沒有不套用的紀錄，下一次同步的下載仍是 after=0

#### Scenario: 密文的格式版本不認得，也沒有那個鑰匙世代的群組鑰匙

- **WHEN** Casey 的手機上傳了 Lunch 的第一個事件，Brisbane 接著有一個鑰匙世代 2 的事件，內容的第一個 byte 是 `02`；Taylor 的手機只有鑰匙世代 1 的群組鑰匙，回到 app 之後打開 Brisbane 的畫面
- **THEN** Brisbane 有 Lunch；畫面的提示是等 app 更新的那句話（SYNC-75.2）

#### Scenario: 照常記帳

- **WHEN** Taylor 的手機停在格式版本 2 的事件之後，新增 Coffee 並同步
- **THEN** Coffee 存下了，它的事件也上傳了

#### Scenario: 別的共同帳本

- **WHEN** Taylor 的手機上 Tokyo 也是共同帳本，Casey 的手機在 Tokyo 上傳了 Sushi；Brisbane 停在格式版本 2 的事件時同步 Tokyo
- **THEN** Taylor 的手機的 Tokyo 有 Sushi

### Requirement: SYNC-75.2 等 app 更新的共同帳本在畫面上提示

WHILE 一個共同帳本最近一次下載停在不認得格式版本的事件（SYNC-74.1），the mobile app SHALL 在它的畫面的提示裡（groups 的 GROUPS-177.1）顯示一行「This group has changes from a newer version of the app. Update the app to see them.」，封存的共同帳本顯示在唯讀的提示（GROUPS-55.3）上面，重新啟動 app 之後、還沒再同步之前也顯示；一次同步下載到沒有事件為止都沒有再遇到不認得的格式版本，就不再顯示。別的群組的畫面不顯示這句話。

#### Scenario: 顯示

- **WHEN** Taylor 的手機的 Brisbane 停在格式版本 2 的事件，打開 Brisbane 的畫面
- **THEN** Brisbane 的畫面的提示是「This group has changes from a newer version of the app. Update the app to see them.」

#### Scenario: 別的群組

- **WHEN** 接著打開 Tokyo 的畫面
- **THEN** 沒有這句話

#### Scenario: 重新啟動之後

- **WHEN** 沒有網路時重新啟動 app，打開 Brisbane 的畫面
- **THEN** 仍有這句話

#### Scenario: 封存的共同帳本

- **WHEN** 封存 Brisbane 之後，從 Archived Groups 打開它的畫面
- **THEN** 提示由上而下是這句話、「Archived group. Expenses and allocations are read-only.」和「Restore Group」按鈕

#### Scenario: 不再停下之後

- **WHEN** 之後的一次同步，從這個 cursor 下載到的都是認得的事件
- **THEN** Brisbane 的畫面不再有這句話

#### Scenario: 平常

- **WHEN** Brisbane 同步時沒有遇到不認得的格式版本；Tokyo 不是共同帳本
- **THEN** 兩個群組的畫面都沒有這句話

#### Scenario: 只是沒有那個鑰匙世代的群組鑰匙

- **WHEN** Casey 的手機上傳了 Lunch 的第一個事件，Brisbane 接著有一個鑰匙世代 2 的事件，密文是這支手機認得的格式版本；Taylor 的手機只有鑰匙世代 1 的群組鑰匙，回到 app 之後打開 Brisbane 的畫面
- **THEN** Brisbane 有 Lunch，沒有這句話：它停在那個事件是因為沒有鑰匙（SYNC-73.1）

### Requirement: SYNC-76.1 依寫下的先後分批上傳

WHEN 手機 app 上傳一個共同帳本待上傳的事件，the mobile app SHALL 依它們寫下的先後上傳，前一個請求得到 API 確認才送下一個：一個請求最多 100 個事件，請求的內容最多 1,048,576 bytes（SHARING-48.2），每個請求都依序裝到再多裝一個事件就會超過其中一個上限為止。

#### Scenario: 順序

- **WHEN** Taylor 的手機新增 Dinner、把標題改成「Supper」、把它移到垃圾桶再還原，然後同步
- **THEN** 一個上傳的請求帶著四個事件，順序是寫下的先後；API 給它們的序號是 1 到 4

#### Scenario: 250 個事件

- **WHEN** Taylor 的手機有 250 個待上傳的事件，同步
- **THEN** 依序送出三個上傳的請求，各帶 100、100 和 50 個事件；API 上這 250 個事件的序號是 1 到 250，順序是寫下的先後

#### Scenario: 剛好 100 個事件

- **WHEN** Taylor 的手機有 100 個待上傳的事件，同步
- **THEN** 只送出一個上傳的請求

#### Scenario: 很大的事件

- **WHEN** Taylor 的手機有 8 個待上傳的事件，大小都是 65,536 bytes，同步
- **THEN** 依序送出兩個上傳的請求，各帶前 7 個和第 8 個事件，兩個請求的內容都不超過 1,048,576 bytes；API 上有這 8 個事件

### Requirement: SYNC-77.1 API 確認之後才刪掉待上傳的事件

WHEN API 確認一個上傳，the mobile app SHALL 把這個請求裡的事件從待上傳的事件裡刪掉，其他的都不動；沒有得到確認的事件都留著，順序不變，再上傳時事件 ID 和內容都和原本一樣，所以 API 還存著、手機卻沒有收到回應的事件，再上傳時只得到原本的序號（SYNC-51.1），不會多存一份；API 的清除在這之前已經刪掉它時，它存成新的事件（SYNC-139.1），每支手機再收到它一次：合併過它的手機再合併一次，結果不變（SYNC-17.1）；它上一次因為收到時間不套用時（SYNC-9.1），這一次照新的收到時間判定，每支手機的判定仍然一樣。

#### Scenario: 得到確認

- **WHEN** Taylor 的手機新增 Dinner 之後同步，API 確認了上傳
- **THEN** Taylor 的手機沒有待上傳的事件

#### Scenario: 回應在路上丟了

- **WHEN** Taylor 的手機新增 Dinner 之後同步，API 存下了 Dinner 的事件，回應卻沒有送到；之後再同步
- **THEN** 第一次同步之後 Dinner 的事件仍待上傳，事件 ID 和內容都不變；第二次同步再上傳它，API 回答序號 1，Brisbane 仍只有一個事件，之後沒有待上傳的事件

#### Scenario: 前一批確認了，後一批沒有

- **WHEN** Taylor 的手機有 250 個待上傳的事件，同步時第二個上傳的請求沒有得到回應；之後再同步
- **THEN** 第一次同步之後，待上傳的是原本的第 101 到第 250 個，順序不變；第二次同步之後，API 上這 250 個事件的序號是 1 到 250，每個只有一份

#### Scenario: 回應不是確認

- **WHEN** API 對上傳回應狀態碼 200，內容卻是 `{}`、`{"events":[]}`，或列的事件 ID 不是請求裡的
- **THEN** 請求裡的事件都仍待上傳

### Requirement: SYNC-78.2 上傳沒有得到確認時保留待上傳的事件

IF 上傳的請求沒有得到回應，或 API 的回應不是確認，也不是鑰匙世代的拒絕（SYNC-79.1），THEN the mobile app SHALL 保留這個請求裡的事件和排在後面的待上傳事件，結束這次同步，之後再試：沒有網路、API 要求等待（請求太多，照 SHARING-28.1 等過一次再送仍被拒絕）、群組滿了（SYNC-82.1）和別的任何回應都一樣。這次同步已經套用的下載和已經得到確認的上傳都算數；本機資料不因此改變，共同帳本照常記帳。有三種情況待上傳的事件一樣留著，之後卻不是照常再試：API 的回應是不是成員的拒絕時，共同帳本成為唯讀副本，之後不再同步（SYNC-300.1）；這支手機授權失效（SHARING-29.1）時，同步不發出任何網路請求，共同帳本成為唯讀副本（SYNC-301.1）；API 的回應是需要換鑰匙的拒絕時，同步結束之後手機 app 替群組換鑰匙，再同步，用新的鑰匙世代上傳（sharing 的 SHARING-275.1）。

#### Scenario: 上傳時沒有網路

- **WHEN** Taylor 的手機新增 Dinner 之後同步，下載成功之後網路斷了；網路恢復之後再同步
- **THEN** 第一次同步之後 Dinner 的事件仍待上傳；第二次上傳了它

#### Scenario: API 要求等待

- **WHEN** Taylor 的手機新增 Dinner 之後同步，API 對上傳回答請求太多、要等 0 毫秒，對再送的那一次又回答請求太多、要等 30,000 毫秒
- **THEN** 手機沒有再送第三次，這次同步結束，Dinner 的事件仍待上傳；下一次同步上傳了它

#### Scenario: 別的回應

- **WHEN** API 對 Taylor 的手機的上傳回答不是成員（403），或回應 500、404，或回應 200 和 `oops`
- **THEN** Dinner 的事件都仍待上傳，支出清單仍有 Dinner；回答不是成員時 Brisbane 成為唯讀副本（SYNC-300.1），其他時候之後再試

#### Scenario: 授權失效

- **WHEN** Taylor 的手機的 secure store 裡沒有它的 seed，新增 Dinner 之後同步
- **THEN** 沒有發出任何網路請求，Dinner 存下了，它的事件仍待上傳；Brisbane 成為唯讀副本（SYNC-301.1）

#### Scenario: 之後照常記帳

- **WHEN** Taylor 的手機的上傳沒有得到回應之後，再新增 Lunch，網路恢復之後同步
- **THEN** Dinner 和 Lunch 的事件依寫下的先後上傳，序號是 1 和 2

### Requirement: SYNC-79.1 鑰匙世代被拒絕時用那個世代的鑰匙重新加密

IF API 因為鑰匙世代拒絕一個上傳，THEN the mobile app SHALL 在這支手機有 API 說的那個世代的群組鑰匙時，用它重新加密這個請求裡的事件，在這次同步裡用那個鑰匙世代再上傳一次，事件 ID、事件的內容和順序都不變；沒有那把鑰匙時，保留這些事件，結束這次同步，等手機有了那個世代的群組鑰匙，之後再試。同一個請求在一次同步裡只這樣重送一次。

#### Scenario: 還沒有新的鑰匙

- **WHEN** API 上 Brisbane 的鑰匙世代是 2，Taylor 的手機只有鑰匙世代 1 的群組鑰匙，新增 Dinner 和 Lunch 之後同步
- **THEN** 上傳被拒絕，原因是鑰匙世代；手機沒有再送，兩個事件仍待上傳，事件 ID 不變，支出清單仍有 Dinner 和 Lunch

#### Scenario: 拿到新的鑰匙之後

- **WHEN** 接著替 Taylor 的手機存下 Brisbane 鑰匙世代 2 的群組鑰匙，再同步
- **THEN** 上傳的請求的鑰匙世代是 2，兩個事件依原本的順序存在 API 上，各只有一份；用鑰匙世代 2 的鑰匙解開，內容和原本待上傳的一樣

#### Scenario: 手機已經有 API 說的那一把

- **WHEN** API 上 Brisbane 的鑰匙世代是 2，Taylor 的手機有鑰匙世代 1、2 和 3 的群組鑰匙，新增 Dinner 之後同步
- **THEN** 第一個上傳的請求說鑰匙世代 3，被拒絕；手機接著送第二個，說鑰匙世代 2，Dinner 的事件存下了，用鑰匙世代 2 的鑰匙解得開；沒有第三個上傳的請求

#### Scenario: 重送還是被拒絕

- **WHEN** Taylor 的手機有鑰匙世代 1、2 和 3 的群組鑰匙，API 對第一個上傳回答鑰匙世代是 2，對重送的那一個回答鑰匙世代是 3
- **THEN** 手機沒有再送，Dinner 的事件仍待上傳

### Requirement: SYNC-160.2 上傳得到確認之後，在同一次同步裡再下載一次

WHEN 一次同步的上傳結束，不論是都傳完了還是中途停下（SYNC-78.2、SYNC-79.1、SYNC-82.1），而這次同步至少有一個上傳得到 API 確認（SYNC-77.1），the mobile app SHALL 在這次同步結束之前再下載：照 SYNC-69.2 從 cursor 一頁一頁下載到沒有下一頁為止，每一頁照 SYNC-70.1 套用並和 cursor 一起存下，所以這支手機的 cursor 涵蓋它這次上傳的事件，下一次同步的下載帶的就是這個 cursor；下載完了，這次同步不再下載，也不再上傳事件，只剩替要快照的成員手機上傳快照（SYNC-166.1），做完就結束；這時才存下的變更，上傳快照的時候存下的也算，等下一次同步（SYNC-90.1）。這次同步沒有上傳得到確認時，不送這個下載；上傳是因為 API 回答不是成員而停下時也不送：共同帳本這時已經是唯讀副本（SYNC-300.1）。IF 上傳之後的下載沒有得到回應，或 API 的回應不是一頁，需要快照的回答和從這裡接著的回答也算（SYNC-136.2、SYNC-171.1），THEN the mobile app SHALL 不套用這個回應，不移動 cursor，結束這次同步，不上傳快照：已經得到確認的上傳都算數，那些事件不再上傳，之後的同步照常從 cursor 下載。API 對上傳之後的下載的回應是不是成員的拒絕時（SYNC-62.3），這次同步一樣到此結束、不上傳快照，已經得到確認的上傳一樣算數，但共同帳本成為唯讀副本，之後不再同步（SYNC-300.1）。

#### Scenario: 上傳之後

- **WHEN** Taylor 的手機新增 Dinner 之後同步兩次
- **THEN** 第一次同步，API 依序收到下載（after=0）、上傳和下載（after=0）；第二次同步只有一個下載，是 after=1，沒有上傳

#### Scenario: 沒有上傳

- **WHEN** Taylor 的手機沒有待上傳的事件，同步
- **THEN** API 只收到一個下載的請求

#### Scenario: 上傳沒有得到確認

- **WHEN** Taylor 的手機新增 Dinner 之後同步，上傳的回應在路上丟了；或 API 因為群組滿了拒絕這個上傳
- **THEN** 這次同步沒有再下載：API 只收到一個下載和一個上傳

#### Scenario: 別支手機的事件夾在中間

- **WHEN** Taylor 的手機新增 Dinner 之後同步，它開頭的下載的回應送到的那一刻，Casey 的手機上傳了 Lunch
- **THEN** Dinner 的序號是 2；上傳之後的下載是 after=0，帶回 Lunch 和 Dinner 的事件：Taylor 的手機有 Lunch，Dinner 只有一筆；下一次同步的下載是 after=2

#### Scenario: 分批上傳

- **WHEN** Taylor 的手機有 250 個待上傳的事件，同步兩次
- **THEN** 第一次同步的三個上傳之後，下載依序是 after=0、after=100 和 after=200；第二次同步的下載是 after=250

#### Scenario: 前一批確認了，後一批沒有

- **WHEN** Taylor 的手機有 250 個待上傳的事件，同步時第二個上傳的請求沒有送到 API
- **THEN** 這次同步仍再下載一次，是 after=0，帶回前 100 個事件；下一次同步開頭的下載是 after=100

#### Scenario: 上傳之後的下載沒有得到回應

- **WHEN** Taylor 的手機新增 Dinner 之後同步，上傳得到確認之後網路斷了；網路恢復之後再同步兩次
- **THEN** 第一次同步之後，Dinner 的事件不是待上傳的事件；之後的兩次同步都沒有上傳，下載依序是 after=0 和 after=1；API 上 Dinner 的事件只有一個

#### Scenario: 上傳之後的下載得到的不是一頁

- **WHEN** Taylor 的手機新增 Dinner 之後同步，API 對上傳之後的下載回應 500、狀態碼 200 和 `{}`、狀態碼 410 和 `{"error":"snapshot-needed"}`，或狀態碼 410 和 `{"error":"continue","after":5}`
- **THEN** 這次同步都到此結束，沒有別的請求；Dinner 的事件不是待上傳的事件，下一次同步開頭的下載仍是 after=0

#### Scenario: 上傳之後的下載被拒絕，原因是不是成員

- **WHEN** Taylor 的手機新增 Dinner 之後同步，API 確認了上傳，對上傳之後的下載回答不是成員；之後再同步
- **THEN** 第一次同步到此結束，Dinner 的事件不是待上傳的事件；Brisbane 成為唯讀副本，之後的同步不替它送請求（SYNC-300.1）

#### Scenario: 後一批上傳被拒絕，原因是不是成員

- **WHEN** Taylor 的手機有 250 個待上傳的事件，同步時 API 確認了第一個上傳，對第二個回答不是成員；之後再同步
- **THEN** 第一次同步沒有再下載：API 只收到一個下載和兩個上傳；Brisbane 成為唯讀副本，後 150 個事件仍是待上傳的事件，之後的同步不替它送請求

#### Scenario: 上傳之後的下載進行時存下的變更

- **WHEN** Taylor 的手機新增 Dinner 之後同步，上傳之後的下載的回應送到的那一刻存下了 Lunch；之後再同步
- **THEN** 第一次同步只有一個上傳，帶著 Dinner 的事件；Lunch 的事件在第二次同步上傳

#### Scenario: 停在不認得格式版本的事件前面

- **WHEN** Casey 的手機上傳了一個格式版本是 2 的事件；Taylor 的手機新增 Dinner 之後同步兩次
- **THEN** Dinner 的事件上傳了，序號是 2；上傳之後的下載也停在那個事件前面（SYNC-74.1）：三個下載都是 after=0，第二次同步沒有上傳

#### Scenario: 上傳之後 31 天沒有同步

- **WHEN** Taylor 的手機新增 Dinner 之後同步；之後 31 天兩支手機都沒有同步，手機的時鐘和 API 的時間都是 T+60000+31D，清除刪掉了 Dinner 的事件（SYNC-135.1）；Taylor 的手機再同步
- **THEN** 它的下載是 after=1，得到的是一頁（200），不是需要快照的回答；Casey 的手機沒有同步過，它的下載（after=0）得到需要快照的回答

### Requirement: SYNC-161.1 API 確認過的事件留到 cursor 涵蓋它

WHEN API 確認一個上傳（SYNC-77.1），the mobile app SHALL 繼續記著這個請求裡 API 回答的序號比這支手機在這個共同帳本的 cursor 大的事件，連同它的事件 ID、內容和寫下的先後：它們不再是待上傳的事件，不再上傳，也不擋快照（SYNC-115.1）。WHEN 手機 app 存下帶著其中一個事件的一頁，也就是那一頁有一個事件的事件 ID 是它的、上傳的裝置是這支手機，the mobile app SHALL 在存下這一頁的同一個 SQLite transaction 裡不再記著它：cursor 涵蓋它了。IF 在那之前這支手機匯入了這個共同帳本的快照（SYNC-124.2），或照 API 的回答把 cursor 移到別的序號（SYNC-173.1），THEN the mobile app SHALL 在同一個 SQLite transaction 裡讓它還記著的這些事件變回待上傳的事件，事件 ID 和內容都不變，算是檢查過的（SYNC-84.1），依寫下的先後排在原本待上傳的事件前面，之後照常上傳：API 還存著的只得到原本的序號（SYNC-51.1），清除刪掉的存成新的事件（SYNC-139.1），每支手機再合併一次，結果不變（SYNC-17.1）。所以這支手機寫下的變更，不會因為 API 在別支手機拿到之前清掉它的事件，而只留在這支手機上。重新啟動 app 之後它記著的還在。

#### Scenario: cursor 涵蓋了就不再記著

- **WHEN** Taylor 的手機新增 Dinner 之後同步，Casey 的手機也同步；之後 Casey 的手機上傳給 Taylor 的手機的快照，Taylor 的手機匯入它，再同步
- **THEN** 上傳之後的下載帶回了 Dinner 的事件，手機不再記著它：匯入之後 Taylor 的手機沒有待上傳的事件，之後的同步只有一個下載（after=1），API 上 Dinner 的事件只有一個

#### Scenario: 匯入快照時變回待上傳的事件

- **WHEN** Taylor 的手機新增 Dinner 之後同步，上傳得到確認，上傳之後的下載沒有得到回應；Casey 的手機同步，再上傳給 Taylor 的手機的快照，Taylor 的手機匯入它，再同步
- **THEN** 匯入之前 Taylor 的手機沒有待上傳的事件；匯入之後 Dinner 的事件又是待上傳的事件，事件 ID 和內容和原本上傳的一樣。之後的同步，API 依序收到下載（after=1）、上傳和下載（after=1）；API 還存著 Dinner 的事件，所以它仍只有一個，序號是 1。這之後再匯入一份快照，Taylor 的手機沒有待上傳的事件

#### Scenario: 下一次同步的下載帶回它

- **WHEN** Taylor 的手機新增 Dinner 之後同步，上傳得到確認，上傳之後的下載沒有得到回應；它再同步，Casey 的手機也同步；之後 Casey 的手機上傳給它的快照，它匯入
- **THEN** 第二次同步的下載（after=0）帶回了 Dinner 的事件；匯入之後 Taylor 的手機沒有待上傳的事件

#### Scenario: 不擋快照，重新啟動之後還記著

- **WHEN** Taylor 的手機新增 Dinner 之後同步，上傳得到確認，上傳之後的下載沒有得到回應；它替新手機上傳快照，再重新啟動 app；Casey 的手機同步，上傳給 Taylor 的手機的快照，Taylor 的手機匯入它
- **THEN** 給新手機的快照上傳好了，涵蓋的序號是 0，紀錄裡有 Dinner；重新啟動之後 Taylor 的手機沒有待上傳的事件；匯入之後 Dinner 的事件又是待上傳的事件

#### Scenario: 只有帶回來的那些不再記著，變回去時排在前面

- **WHEN** Taylor 的手機有 250 個待上傳的事件，同步；三個上傳都得到確認，上傳之後的下載第一頁存下了，第二頁的請求沒有得到回應，cursor 是 100。它再存下一個變更；Casey 的手機同步，上傳給 Taylor 的手機的快照，Taylor 的手機匯入它
- **THEN** 匯入之前 Taylor 的手機待上傳的事件只有後來存下的那一個；匯入之後是原本的第 101 到第 250 個事件，照寫下的先後，後面才是後來存下的那一個。它再同步，API 上 Brisbane 有 251 個事件，Taylor 的手機沒有待上傳的事件

#### Scenario: 變回去的事件不再檢查時間戳記

- **WHEN** Taylor 的手機的時鐘是 T+60000+300000 時新增 Dinner，之後時鐘回到 T+60000；它同步，上傳得到確認，上傳之後的下載沒有得到回應。Casey 的手機同步，上傳給 Taylor 的手機的快照；Taylor 的手機的時鐘是 T+59999 時匯入它，再同步
- **THEN** 第一次上傳時 Dinner 的事件的時間戳記剛好超前 300,000 毫秒，沒有換掉（SYNC-84.1）；匯入之後它又是待上傳的事件，這時它超前 300,001 毫秒，再上傳時時間戳記仍是原本那一個，內容和第一次上傳的一樣

#### Scenario: 事件被清掉之後

- **WHEN** Taylor 的手機新增 Dinner 之後同步，上傳得到確認，上傳之後的下載沒有得到回應；Casey 的手機同步。31 天之後，手機的時鐘和 API 的時間都是 T+60000+31D，清除刪掉了 Dinner 的事件；Taylor 的手機同步，Casey 的手機同步，Taylor 的手機再同步
- **THEN** Taylor 的手機最後一次同步，API 依序收到下載（after=0）、問有沒有快照的請求、下載第 0 塊的請求、下載（after=1）、上傳和下載（after=1）：上傳的是 Dinner 的事件，API 把它存成新的事件，序號是 2。之後兩支手機都同步，Brisbane 一模一樣，Dinner 只有一筆，都沒有待上傳的事件

### Requirement: SYNC-80.2 邀請的單位

The domain package SHALL 讓邀請只有「連結」一個單位，它的值是邀請連結 `#` 後面的字串和邀請的到期時間（sharing）；邀請可以被永久刪除，撤回邀請就是永久刪除它（SYNC-13.1）。WHEN 事件的時間戳記和紀錄裡連結的時間戳記相同（SYNC-19.2），the domain package SHALL 依序比到期時間、字串，留下比較大的那個值。IF 邀請的事件不合規定，THEN the domain package SHALL 判定它不套用，原因是結構：紀錄的 ID 是邀請的代號，也就是 16 bytes 寫成沒有 `=` 的 base64url 的那 22 個字元；字串是 32 bytes 寫成沒有 `=` 的 base64url 的那 43 個字元；到期時間是 0 到 9,007,199,254,740,991 之間的整數。

#### Scenario: 合法的邀請

- **WHEN** 判定邀請的第一個事件：紀錄的 ID 是 `3q2-7wEjRWeJq83vEjRWeA`，連結的值是字串 `AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8` 和到期時間 1795588320000；或永久刪除這個邀請的事件
- **THEN** 都可以套用

#### Scenario: 代號

- **WHEN** 紀錄的 ID 是 21 個字元的 `3q2-7wEjRWeJq83vEjRWe`、帶 `=` 的 `3q2-7wEjRWeJq83vEjRWeA==`、用 `+` 的 `3q2+7wEjRWeJq83vEjRWeA`，或最後一個字元不是 16 bytes 寫得出來的 `3q2-7wEjRWeJq83vEjRWeB`；永久刪除的事件帶著這些 ID 時也一樣
- **THEN** 不套用，原因是結構

#### Scenario: 字串

- **WHEN** 字串少一個字元、多一個字元、最後一個字元換成 32 bytes 寫不出來的 `9`、帶 `=`，或是數字 7
- **THEN** 不套用，原因是結構

#### Scenario: 到期時間

- **WHEN** 到期時間是 -1、1.5、9007199254740992 或文字 `1795588320000`；連結的值少了到期時間，或多帶一項
- **THEN** 不套用，原因是結構；到期時間是 0 或 9007199254740991 時可以套用

#### Scenario: 合併

- **WHEN** 合併邀請的第一個事件
- **THEN** 這筆紀錄有可以顯示的內容：那個字串和到期時間（SYNC-16.3）

#### Scenario: 撤回之後

- **WHEN** 合併邀請的第一個事件和永久刪除它的事件，不論先後，再合併一個時間戳記更晚、改它的連結的事件
- **THEN** 這筆紀錄只剩刪除紀錄，沒有可以顯示的內容

#### Scenario: 時間戳記相同

- **WHEN** 時間戳記相同的兩個事件，把連結改成到期時間 1795588320000、字串 `aAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8`，和到期時間 1795588320001、字串 `AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8`；改成到期時間相同、字串是 `ZAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8` 和 `aAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8`，各用兩種順序合併
- **THEN** 留下的分別是到期時間 1795588320001 的那個值，和字串以 `a` 開頭的那個值，時間戳記不變

### Requirement: SYNC-81.1 套用邀請的事件

WHEN 套用共同帳本的邀請的事件，the mobile app SHALL 讓這支手機存著的這個共同帳本的邀請是合併的結果：連結這個單位到了、沒有被永久刪除的邀請，存著它的代號、`#` 後面的字串和到期時間；被永久刪除的邀請不再存著。Invite 正顯示的邀請被永久刪除時，Invite 關閉，回到 Members。IF 邀請的事件的代號，在本機資料裡是別的共同帳本的邀請的代號，THEN the mobile app SHALL 不改那個邀請，也不在這個共同帳本存下或刪掉任何邀請；排在它後面的事件照常套用。情境沿用 sharing 的手機 app 情境（SHARING-90.1 到 111.1）。

#### Scenario: 別支手機建立的邀請

- **WHEN** Brisbane 是共同帳本，這支手機沒有存著它的邀請；套用別支手機建立邀請的事件，代號是 `AAECAwQFBgcICQoLDA0ODw`，字串是 `AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8`，到期時間是 T+604,800,000；然後在 Brisbane 的 Members 按「Invite with Link」
- **THEN** Invite 顯示 `https://api.example.test/i/AAECAwQFBgcICQoLDA0ODw#AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8` 和「Expires Nov 25, 2026」；API 沒有收到建立邀請的請求；重新啟動 app 之後再打開，仍是這條連結

#### Scenario: 別支手機撤回

- **WHEN** Brisbane 存著這支手機建立的邀請，Invite 已經關閉；套用別支手機永久刪除這個邀請的事件，再按「Invite with Link」
- **THEN** API 收到建立邀請的請求，代號是新的；Invite 顯示新的連結

#### Scenario: Invite 開著時被撤回

- **WHEN** Invite 正顯示 Brisbane 的邀請時，套用別支手機永久刪除這個邀請的事件
- **THEN** Invite 關閉，顯示 Members；API 沒有收到請求

#### Scenario: 同一個事件再收到

- **WHEN** 套用別支手機建立邀請的事件兩次，或套用這支手機自己建立邀請時寫的事件
- **THEN** 存著的邀請不變，Invite 顯示的連結不變

#### Scenario: 別的共同帳本的代號

- **WHEN** Brisbane 和 Tokyo 都是共同帳本，Tokyo 存著這支手機建立的邀請，Brisbane 沒有邀請；在 Brisbane 套用一個代號和 Tokyo 的邀請相同、字串不同的建立邀請的事件，再套用永久刪除這個代號的事件
- **THEN** Tokyo 的 Invite 仍顯示它原本的連結；在 Brisbane 按「Invite with Link」時，API 收到建立邀請的請求，代號是新的

### Requirement: SYNC-82.1 群組滿了時保留待上傳的事件

IF API 因為群組滿了拒絕一個上傳，THEN the mobile app SHALL 保留這個請求裡的事件和排在後面的待上傳事件，結束這次同步；之後每次同步照常下載，再試著上傳；這個共同帳本照常記帳，本機資料不因此改變。

#### Scenario: 滿了

- **WHEN** API 上 Brisbane 存著的事件只差 100 bytes 就到上限；Taylor 的手機新增 Dinner 之後同步，再新增 Lunch
- **THEN** 上傳被拒絕，原因是群組滿了；Dinner 的事件仍待上傳，Lunch 也存下了，支出清單有 Dinner 和 Lunch

#### Scenario: 之後每次同步都再試

- **WHEN** 接著 Casey 的手機趁 Brisbane 一度有空間時上傳了 Taxi，之後 Brisbane 又滿了；Taylor 的手機再同步
- **THEN** 這次同步下載並套用了 Taxi，再送出一個上傳的請求，帶著 Dinner 和 Lunch 的事件，又被拒絕；兩個事件仍待上傳

#### Scenario: 有空間之後

- **WHEN** API 上 Brisbane 又有空間之後，Taylor 的手機同步
- **THEN** Dinner 和 Lunch 的事件依寫下的先後存在 API 上，手機上沒有待上傳的事件

### Requirement: SYNC-83.2 群組滿了的共同帳本在畫面上提示

WHILE 一個共同帳本最近一次上傳是因為群組滿了被拒絕（SYNC-82.1），the mobile app SHALL 在它的畫面的提示裡（groups 的 GROUPS-177.1）顯示一行「This group has reached its storage limit. New changes stay on this phone until there is room.」，位置和 SYNC-75.2 的那句話一樣，兩句都要顯示時這一句在下面，重新啟動 app 之後、還沒再同步之前也顯示；這個共同帳本的一個上傳得到 API 確認之後就不再顯示。別的群組的畫面不顯示這句話。

#### Scenario: 顯示

- **WHEN** Taylor 的手機在 Brisbane 的上傳因為群組滿了被拒絕，打開 Brisbane 的畫面
- **THEN** Brisbane 的畫面的提示是「This group has reached its storage limit. New changes stay on this phone until there is room.」；Tokyo 的畫面沒有這句話

#### Scenario: 重新啟動之後

- **WHEN** 沒有網路時重新啟動 app，打開 Brisbane 的畫面
- **THEN** 仍有這句話

#### Scenario: 上傳成功之後

- **WHEN** API 上 Brisbane 又有空間，同步之後上傳得到確認
- **THEN** Brisbane 的畫面不再有這句話

#### Scenario: 兩句都要顯示

- **WHEN** Brisbane 停在格式版本 2 的事件，上傳也因為群組滿了被拒絕
- **THEN** 提示由上而下是 SYNC-75.2 的那句話和這句話

### Requirement: SYNC-84.1 送出之前檢查待上傳事件的時間戳記

WHEN 手機 app 套用一個下載的回應（沒有事件的一頁也算），或要把一個還沒檢查過的待上傳事件放進上傳的請求，the mobile app SHALL 檢查這支手機還沒檢查過的待上傳事件的時間戳記，每個事件只檢查一次，別的共同帳本的也在這時一起檢查，因為手機看過的最新時間戳記整支手機只有一個：比那一刻校正後的時間超前不超過 300,000 毫秒（5 分鐘）的不變，超過的照 SYNC-85.1 換掉。套用下載的回應時先檢查，再判定和合併這一頁的事件，所以收到的事件比先後時，比的是換過的時間戳記；這一頁裡有這支手機自己待上傳的事件時，先照 SYNC-96.1 處理它，再檢查；檢查、這一頁的套用和 cursor 在同一個 SQLite transaction 裡。所以送給 API 的每個事件，時間戳記都檢查過。

#### Scenario: 時鐘是準的

- **WHEN** Taylor 的手機在 T+60000 新增 Dinner（`T+60000/0/A`）之後同步
- **THEN** 上傳的事件的時間戳記仍是 `T+60000/0/A`

#### Scenario: 剛好 5 分鐘

- **WHEN** Taylor 的手機的時鐘是 T+360000 時新增 Dinner（`T+360000/0/A`），再把時鐘調回 T+60000 之後同步
- **THEN** 時間戳記超前剛好 300,000 毫秒，上傳的事件的時間戳記仍是 `T+360000/0/A`

#### Scenario: 多 1 毫秒

- **WHEN** Taylor 的手機的時鐘是 T+360001 時新增 Dinner，再把時鐘調回 T+60000 之後同步
- **THEN** 時間戳記超前 300,001 毫秒，上傳的事件的時間戳記換成了 `T+60000/0/A`

#### Scenario: 比校正後的時間早

- **WHEN** Taylor 的手機在 T+60000 新增 Dinner，三天之後（手機和 API 的時鐘都是 T+259,260,000）才同步
- **THEN** 上傳的事件的時間戳記仍是 `T+60000/0/A`

#### Scenario: 同步到一半才存下的變更

- **WHEN** Taylor 的手機有 150 個在 T+60000 寫下的待上傳事件，同步到第一個上傳的請求得到確認時，手機的時鐘正好被調成 T+3,660,000，這時存下了 Late（`T+3660000/0/A`），時鐘隨即調回 T+60000；之後再同步一次
- **THEN** API 上 Late 的事件的時間戳記是 `T+60001/0/A`，不論它是在哪一次同步上傳的：留下的時間戳記最晚的在 T+60000 這一毫秒，所以新的是下一毫秒

#### Scenario: 別的共同帳本的事件也一起檢查

- **WHEN** Tokyo 也是共同帳本；Taylor 的手機的時鐘被調成 T+3,660,000 之後，在 Brisbane 新增 Dinner（`T+3660000/0/A`），在 Tokyo 新增 Sushi（`T+3660000/1/A`）；API 的時間是 T+60000。同步 Brisbane
- **THEN** 上傳的 Dinner 的時間戳記是 `T+60000/0/A`；還沒有同步 Tokyo，Sushi 的待上傳事件的時間戳記已經換成 `T+60001/0/A`，之後同步 Tokyo，上傳的就是它

#### Scenario: 先檢查，再套用這一頁

- **WHEN** Brisbane 有 Dinner，兩支手機都同步過。Casey 的手機在 T+90000 把 Dinner 的標題改成「Brunch」（`T+90000/0/B`）並同步；Taylor 的手機的時鐘被調成 T+3,660,000 之後把 Dinner 的標題改成「Supper」（`T+3660000/0/A`）；API 的時間是 T+60000。Taylor 的手機同步，之後 Casey 的手機再同步
- **THEN** 「Supper」的事件先換成 `T+60000/0/A`，才套用下載到的 `T+90000/0/B`，所以 Taylor 的手機上 Dinner 的標題是「Brunch」；Casey 的手機上也是，兩支手機的 Brisbane 一模一樣

### Requirement: SYNC-85.1 超前超過 5 分鐘的時間戳記換成新的

IF 檢查時，一個待上傳事件的時間戳記比校正後的時間超前超過 300,000 毫秒，THEN the mobile app SHALL 在同一個 SQLite transaction 裡替它換一個新的時間戳記，本機資料裡記著舊時間戳記的地方一起換：這個事件、它改的單位或它留下的刪除紀錄的時間戳記、它建立的紀錄的建立時間戳記，和其他待上傳事件裡根據的版本；依寫下的先後替每個要換的事件各取一個新的時間戳記，裝置 ID 不變，計數器都是 0：第一個的毫秒是檢查時校正後的時間，留下的時間戳記中最晚的那一個的毫秒不比它早時，是那個毫秒加 1；之後每一個的毫秒是前一個的加 1。所以新的時間戳記一個比一個晚，比每個留下的時間戳記晚，也都比它根據的版本晚；換完之後，手機看過的最新時間戳記是最後換上的那一個。留下的時間戳記，是這支手機每個共同帳本的紀錄記著的單位的時間戳記、刪除紀錄和建立的時間戳記，加上待上傳事件的時間戳記和它們根據的版本，其中要換掉的不算；原本記著的那個看過的最新時間戳記自己不算，不套用的事件留下的紀錄裡的時間戳記也不算。所以沒有紀錄、也沒有待上傳事件記著的最新時間戳記不會留到換完之後，例如沒有改到任何單位的事件的（SYNC-15.1），或匯入時留下來的（backup）。新的時間戳記不照 SYNC-2.1 讓計數器往上加：計數器是 0，毫秒的位數不比原來的多（到西元 2286 年為止毫秒都是 13 位），所以換上的時間戳記寫在事件裡不比原來的長，事件不會因為換時間戳記變大，存檔時不超過 65,536 bytes 的事件（SYNC-27.2）換過之後也不超過。事件的 ID、它改的單位和值都不變；沒有超前這麼多的事件不換。

#### Scenario: 時鐘被調快一小時

- **WHEN** Brisbane 在 T 變成共同帳本之後，Taylor 的手機的時鐘被調成 T+3,660,000，接著新增 Dinner、把它的標題改成「Supper」、把 Brisbane 改名為「Brissie」（時間戳記是 `T+3660000/0/A`、`T+3660000/1/A` 和 `T+3660000/2/A`）；API 的時間是 T+60000。同步
- **THEN** 下載的請求先因為時鐘被拒絕，手機的時間差變成 -3,600,000 之後再送才成功；三個事件的時間戳記換成 `T+60000/0/A`、`T+60001/0/A` 和 `T+60002/0/A`，事件 ID 都不變；改標題的事件根據的版本是 `T+60000/0/A`，改名的事件根據的版本仍是毫秒 T 的那一個；上傳到 API 的就是這三個事件

#### Scenario: 別支手機照常套用

- **WHEN** 接著 Casey 的手機同步
- **THEN** 三個事件都套用了，沒有不套用的紀錄：Casey 的手機上群組叫 Brissie，有標題是「Supper」的支出

#### Scenario: 之後的修改接在新的時間戳記後面

- **WHEN** 接著 Taylor 的手機把那筆支出的標題改成「Late supper」
- **THEN** 這個事件的時間戳記是 `T+60002/1/A`，根據的版本是 `T+60001/0/A`：校正後的時間還是 T+60000，不比手機看過的最新時間戳記 `T+60002/0/A` 晚，所以照 SYNC-2.1 沿用它的毫秒，計數器加 1

#### Scenario: 只換超前的

- **WHEN** Taylor 的手機在 T+60000 新增 Lunch（`T+60000/0/A`），時鐘被調成 T+3,660,000 之後新增 Dinner（`T+3660000/0/A`）；API 的時間是 T+60000。同步
- **THEN** Lunch 的事件的時間戳記不變；Dinner 的換成 `T+60001/0/A`，因為留下的 Lunch 的時間戳記就在 T+60000 這一毫秒

#### Scenario: 建立的時間戳記

- **WHEN** Taylor 的手機的時鐘被調成 T+3,660,000 之後新增分類 Flights（`T+3660000/0/A`）；Casey 的手機在 T+120000 新增分類 Hotels（`T+120000/0/B`）並同步；API 的時間是 T+60000 時 Taylor 的手機同步一次，之後 Casey 的手機再同步
- **THEN** Taylor 的手機這一次同步之後，Brisbane 的分類在九個預設分類之後就依序是 Flights、Hotels：Flights 建立的時間戳記換成了 `T+60000/0/A`；Casey 的手機上也是這個順序

#### Scenario: 刪除紀錄的時間戳記

- **WHEN** Taylor 的手機的時鐘被調成 T+3,660,000 之後永久刪除分類 Shopping（`T+3660000/0/A`），API 的時間是 T+60000 時同步；之後手機的時鐘一度是 T+7,261,000，這時新增 Dinner（時間差已經是 -3,600,000，所以時間戳記是 `T+3661000/0/A`），時鐘回到 T+3,660,000 之後再同步
- **THEN** 兩次上傳的事件，時間戳記依序是 `T+60000/0/A` 和 `T+60001/0/A`：第二次換的時候，留下的時間戳記裡沒有 `T+3660000/0/A`，Shopping 的刪除紀錄記著的已經是 `T+60000/0/A`

#### Scenario: 沒有紀錄記著的最新時間戳記

- **WHEN** Casey 的手機上傳了兩個事件：`T+60000/0/B` 永久刪除一筆 Taylor 的手機沒有的支出，和 `T+600000/0/B` 改這筆支出的標題，它比收到時間晚 9 分鐘，照常合併，沒有改到任何單位（SYNC-15.1）。Taylor 的手機同步之後新增 Dinner（`T+600000/1/A`），再同步
- **THEN** Dinner 的時間戳記超前 540,000 毫秒，換成 `T+60001/0/A`：留下的時間戳記裡最晚的是那筆刪除紀錄的 `T+60000/0/B`，沒有紀錄記著 `T+600000/0/B`，它不算

#### Scenario: 原本記著的最新時間戳記沒有人記著

- **WHEN** Tokyo 也是共同帳本。Taylor 的手機的時鐘被調成 T+3,660,000 之後，在 Tokyo 新增 Sushi（`T+3660000/0/A`），在 Brisbane 新增 Dinner（`T+3660000/1/A`），這時留下本機資料的複本；API 的時間是 T+60000 時同步 Brisbane，Dinner 換成 `T+60001/0/A` 上傳了。之後 API 的時間是 T+240000，手機的時鐘是 T+3,840,000，本機資料換回那份複本，同步 Brisbane
- **THEN** Dinner 照 SYNC-96.1 變成 `T+60001/0/A`；手機記著的最新時間戳記仍是 `T+3660000/1/A`，沒有紀錄也沒有待上傳事件記著它，所以不算留下的：Sushi 換成 `T+240000/0/A`，不是 `T+3660001/0/A`。之後同步 Tokyo，Casey 的手機有 Sushi，沒有不套用的紀錄

#### Scenario: 根據的版本比校正後的時間晚

- **WHEN** Brisbane 有 Dinner，兩支手機都同步過。Casey 的手機在 T+240000 把 Dinner 的標題改成「Brunch」（`T+240000/0/B`）並同步，Taylor 的手機同步，有了這個標題；Taylor 的手機的時鐘被調成 T+3,660,000 之後把標題改成「Supper」（`T+3660000/0/A`），根據的版本是 `T+240000/0/B`；時鐘調回 T+60000 之後同步，Casey 的手機再同步
- **THEN** 「Supper」的事件換成 `T+240001/0/A`，比它根據的版本晚；兩支手機上 Dinner 的標題都是「Supper」

#### Scenario: 剛好在大小上限的事件

- **WHEN** Taylor 的手機的時鐘被調成 T+3,660,000 之後把 Brisbane 改名十次（`T+3660000/0/A` 到 `T+3660000/9/A`），一秒之後新增備註很長的 Big，它的事件剛好 65,536 bytes（`T+3661000/0/A`）；API 的時間是 T+60000。同步
- **THEN** 十一個事件的時間戳記換成 `T+60000/0/A` 到 `T+60010/0/A`，一毫秒一個；Big 的事件仍是 65,536 bytes，十一個事件都上傳了。照 SYNC-2.1 讓計數器往上加的話，Big 的會是 `T+60000/10/A`，事件多 1 byte，API 會拒絕整個上傳

### Requirement: SYNC-86.1 檢查過的時間戳記不再改變

WHILE 一個待上傳事件的時間戳記已經檢查過，the mobile app SHALL 不再檢查也不再換它，每次上傳都原樣送出，重新啟動 app 之後也一樣，不論校正後的時間後來變成多少；只有 SYNC-87.1 的情況會再檢查一次。

#### Scenario: 沒有收到回應之後再上傳

- **WHEN** API 的時間是 T+60000，Taylor 的手機的時鐘快 4 分鐘（T+300000）；它在手機的時鐘是 T+540000 時存下 Dinner（`T+540000/0/A`），時鐘回到 T+300000 之後同步，檢查時超前 240,000 毫秒；API 存下了事件，回應卻沒有送到。之後手機的時鐘被調準成 T+60000，再同步
- **THEN** 這時時間戳記比校正後的時間超前 480,000 毫秒，手機仍把同一個事件原樣再上傳：API 回答原本的序號，Brisbane 只有這一個事件，它的時間戳記是 `T+540000/0/A`；Casey 的手機同步之後照常套用它，因為它比收到時間晚不到 10 分鐘（SYNC-9.1）

#### Scenario: 還沒送到 API 的也一樣

- **WHEN** 同樣的情況，只是第一次同步時上傳的請求沒有送到 API
- **THEN** 第二次同步上傳的事件，時間戳記仍是 `T+540000/0/A`

#### Scenario: 重新啟動之後

- **WHEN** 同樣的情況，兩次同步之間重新啟動 app
- **THEN** 第二次同步上傳的事件，時間戳記仍是 `T+540000/0/A`

### Requirement: SYNC-87.1 上傳因為時鐘被拒絕時，再送之前重新檢查

IF 上傳的請求因為時鐘被 API 拒絕（SHARING-27.2），THEN the mobile app SHALL 在存好新的時間差之後、把這個請求再送一次之前，用新的校正後的時間重新檢查這個請求裡每個事件的時間戳記，超前超過 300,000 毫秒的照 SYNC-85.1 換掉，再重新加密：再送的請求帶的是檢查之後的事件，事件 ID 和順序不變。API 沒有存下被拒絕的請求，所以沒有別支手機看過換掉的時間戳記。

#### Scenario: 下載之後時鐘才被調快

- **WHEN** API 的時間是 T+60000；Taylor 的手機同步，下載的回應送到的那一刻，手機的時鐘被調成 T+3,660,000，接著存下 Dinner（`T+3660000/0/A`）
- **THEN** 帶著 Dinner 的上傳的請求，請求時間是 T+3,660,000，因為時鐘被拒絕；手機把時間差改成 -3,600,000，再送的請求裡 Dinner 的時間戳記是 `T+60000/0/A`；API 存下的就是它，Casey 的手機同步之後有 Dinner，沒有不套用的紀錄

#### Scenario: 不必換的原樣再送

- **WHEN** Taylor 的手機在 T+60000 新增 Dinner（`T+60000/0/A`）之後同步，下載的回應送到的那一刻，手機的時鐘被調成 T+3,660,000
- **THEN** 上傳的請求先因為時鐘被拒絕，再送的請求裡 Dinner 的時間戳記仍是 `T+60000/0/A`

#### Scenario: 再送還是被拒絕

- **WHEN** 再送的請求又因為時鐘被 API 拒絕
- **THEN** 手機不再送，這次同步結束，Dinner 的事件仍待上傳

### Requirement: SYNC-88.1 存下共同帳本的變更之後在背景同步

WHEN 手機 app 替一個共同帳本存下了待上傳的事件，不論是哪一種變更寫的（SYNC-21.1），the mobile app SHALL 接著同步這個共同帳本，存檔不等同步：表單照常關閉、畫面照常顯示新的資料，不論同步要多久、有沒有網路、API 回答什麼；同步沒有做完時不跳出提示框。不寫事件的存檔（SYNC-26.1）不同步，也不發出網路請求。

#### Scenario: 新增支出之後

- **WHEN** 在 Brisbane 的 New Expense 填好 Dinner，按 Add
- **THEN** 表單關閉；API 依序收到對 Brisbane 的下載、上傳和下載（SYNC-160.2），之後沒有待上傳的事件

#### Scenario: 存檔不等 API

- **WHEN** API 遲遲沒有回答時，在 Brisbane 新增 Dinner；API 在 60 秒內回答（SYNC-97.1）
- **THEN** 表單照常關閉，支出清單有 Dinner 的卡片；API 回答之後，Dinner 的事件才上傳

#### Scenario: 沒有網路

- **WHEN** 沒有網路時在 Brisbane 新增 Dinner
- **THEN** 表單關閉，支出清單有 Dinner 的卡片，沒有提示框；Dinner 的事件待上傳

#### Scenario: 別種變更

- **WHEN** 把 Brisbane 改名為「Brissie」；在 Brisbane 的 Group Categories 新增 Flights；把 Dinner 移到垃圾桶
- **THEN** 每一次之後，API 都收到對 Brisbane 的下載和上傳

#### Scenario: 不寫事件的存檔

- **WHEN** 新增個人支出 Coffee run，在不是共同帳本的 Tokyo 新增 Sushi，再封存 Brisbane
- **THEN** app 沒有發出任何網路請求

### Requirement: SYNC-89.4 app 打開時每個共同帳本同步一次

WHEN app 打開，the mobile app SHALL 為這支手機上的每個共同帳本各同步一次，封存的也算；不是共同帳本的群組和個人的資料不同步。這一次同步等那個共同帳本的門鈴連線：它在 app 打開之後的第一次嘗試接上或接不上的時候開始，最晚在 app 打開的 2,000 毫秒之後（SYNC-371.1）。手機 app 自己為這支手機上的共同帳本開始同步，只有這些時候：app 打開；存檔之後（SYNC-88.1）；它的門鈴連線接上（SYNC-371.1）；連線上收到帳本的通知（SYNC-372.1）；和舊手機得知換機好了的那一刻（sharing 的 SHARING-383.1：新手機經房間說了 `done`，舊手機把它在裡面的共同帳本各同步一次）。沒有每隔一段時間就開始同步的計時器，同步沒有做完也不計時重試。算時間的只有兩處，各只讓一次已經該開始的同步晚一點開始：app 打開的那一次最多等連線 2,000 毫秒（SYNC-371.1），通知的那一次和上一次通知的同步隔滿 5,000 毫秒（SYNC-372.1）。手機 app 每隔一段時間重複做的只有兩件事，重試門鈴連線（SYNC-373.1）和在接著的連線上送 `ping`（SYNC-374.1）：app 開著的時候，每隔一段時間送給 API 的只有重試的升級請求，它不是事件 API 的請求，本身也不同步。申請的門鈴連線問到申請被同意了的時候（sharing 的 SHARING-393.2），手機 app 照 sharing 的 SHARING-219.2 加入那個群組，並同步這個剛加入的共同帳本，和 app 打開時問到同意了一樣。

#### Scenario: 啟動

- **WHEN** Taylor 的手機上 Brisbane 和 Tokyo 都是共同帳本，Osaka 不是；重新啟動 app
- **THEN** API 收到對 Brisbane 和對 Tokyo 的下載各一個，沒有別的請求

#### Scenario: 從背景回到前景

- **WHEN** 接著把 app 留在背景，再回到 app
- **THEN** API 又收到對 Brisbane 和對 Tokyo 的下載各一個

#### Scenario: 沒有到過背景

- **WHEN** app 開著時，iOS 的控制中心被拉下來又收起：app 一度不在作用中，沒有到過背景，又回到作用中；之後過了一小時
- **THEN** API 沒有收到請求；之後把 app 留在背景再回來，才又同步

#### Scenario: 收到別人的修改

- **WHEN** Casey 的手機上傳了 Lunch；Taylor 的手機的支出清單開著，把 app 留在背景，再回到 app
- **THEN** 不必重新啟動，支出清單就有 Lunch 的卡片

#### Scenario: 離線時存下的變更

- **WHEN** 沒有網路時在 Brisbane 新增 Dinner；網路恢復之後把 app 留在背景，再回到 app
- **THEN** Dinner 的事件上傳了

#### Scenario: 封存的共同帳本

- **WHEN** 封存 Brisbane 之後重新啟動 app
- **THEN** API 仍收到對 Brisbane 的下載

#### Scenario: 沒有計時器開始同步

- **WHEN** app 打開時同步過之後，留在前景兩小時，其間看過 Groups 根畫面和 Expenses，使用者沒有存下任何變更
- **THEN** API 沒有再收到任何請求

#### Scenario: 連線接著時也沒有計時器

- **WHEN** Brisbane 的門鈴連線接著，app 打開時的那一次同步做完了；留在前景兩小時，房間沒有通知，使用者沒有存下任何變更
- **THEN** 那兩小時 API 沒有收到任何請求，手機也沒有開新的連線：它只在連線上送 `ping`

#### Scenario: 等連線接上

- **WHEN** API 還沒有回答升級請求時重新啟動 app；1 秒後房間接了那個升級請求；之後過了一小時
- **THEN** 連線接上之前 API 沒有收到下載；接上時收到對 Brisbane 的一個下載；那一小時沒有第二個

#### Scenario: 沒有共同帳本

- **WHEN** 手機上只有個人的資料和不是共同帳本的群組，重新啟動 app，再把它留在背景後回來
- **THEN** app 沒有發出任何網路請求，這支手機沒有裝置身分（SHARING-19.2）

### Requirement: SYNC-90.1 一個共同帳本一次只有一個同步

WHILE 一個共同帳本正在同步，the mobile app SHALL 不為它開始第二個同步；這段時間裡不管有幾次要為它同步（SYNC-88.1、SYNC-89.4、SYNC-371.1、SYNC-372.1、SYNC-318.1），都在這次同步結束之後再同步一次，所以同步到一半才存下的變更不必等下一次 app 打開就上傳。別的共同帳本的同步不受影響。

#### Scenario: 同步到一半又存檔

- **WHEN** 在 Brisbane 新增 Dinner 之後，API 還沒有回答它的下載時，再新增 Lunch、把 Dinner 的標題改成「Supper」；之後 API 才回答，離下載送出不到 60 秒（SYNC-97.1）
- **THEN** API 回答之前只收到一個請求；之後 API 對 Brisbane 的下載一共收到三個，兩次同步開頭各一個，和上傳之後的一個（SYNC-160.2），沒有同時在進行的；三個事件都上傳了，序號的順序是寫下的先後

#### Scenario: 別的共同帳本

- **WHEN** Tokyo 也是共同帳本；API 還沒有回答對 Brisbane 的下載時，在 Tokyo 新增 Sushi
- **THEN** API 馬上收到對 Tokyo 的下載

### Requirement: SYNC-91.1 兩支手機離線各改各的，連上線之後一模一樣

WHEN 兩支手機各自在沒有網路時新增和修改同一個共同帳本的支出、群組名稱、成員和分類，之後都連上線，各同步到沒有新的事件為止，the mobile app SHALL 讓兩支手機上這個共同帳本一模一樣：群組名稱、成員和前成員和他們的順序、分類和它們的順序，以及每筆支出的標題、日期、備註、分類、金額那一組和在不在垃圾桶裡；每筆紀錄只有一份，兩支手機都沒有待上傳的事件，再同步也不改任何資料。

#### Scenario: 各改各的

- **WHEN** Brisbane 有 Dinner，兩支手機都同步過；沒有網路時，Taylor 的手機新增 Lunch、把 Dinner 的標題改成「Supper」、加入成員 Dana、新增分類 Flights、把 Other 改名為「Misc」，Casey 的手機新增 Taxi、把 Dinner 的備註改成「Window seat」、把 Blake 改名為「Blake Chen」、新增分類 Hotels、封存 Shopping、把 Taxi 移到垃圾桶；之後 Taylor 的手機同步、Casey 的手機同步、Taylor 的手機再同步
- **THEN** 兩支手機的 Brisbane 一模一樣：三筆支出 Supper（備註「Window seat」）、Lunch 和垃圾桶裡的 Taxi 各一份；成員依序是 Taylor、Casey、Blake Chen、Dana；分類有 Misc、Flights、Hotels 和封存的 Shopping，順序相同；兩支手機都沒有待上傳的事件，API 上有 11 個事件

#### Scenario: 改同一個地方

- **WHEN** 沒有網路時，Taylor 的手機在 T+60000 把 Brisbane 改名為「Brissie」、把 Dinner 的金額改成 120.00，Casey 的手機在 T+120000 把 Brisbane 改名為「Brisbane 2026」、把 Dinner 的金額改成 90.00；之後不論哪一支手機先同步，兩支都同步到沒有新的事件
- **THEN** 兩支手機上群組都叫「Brisbane 2026」，Dinner 的金額都是 9000，付款和分攤也一樣

#### Scenario: 同步到一半出錯也一樣

- **WHEN** 兩支手機各自離線改了十幾個地方；連上線之後，同步的過程中有上傳的回應丟了、有下載沒有得到回應、有一頁存到一半失敗；之後兩支手機照常同步到沒有新的事件
- **THEN** 兩支手機的 Brisbane 一模一樣，每筆紀錄只有一份，API 上每個事件只有一份

#### Scenario: 再同步也不變

- **WHEN** 兩支手機都同步到沒有新的事件之後，各再同步一次
- **THEN** 兩支手機的本機資料都和同步之前一樣，API 上沒有多出事件

### Requirement: SYNC-92.2 本機資料回到較早的樣子之後照常同步

IF 這支手機的本機資料回到較早的樣子，例如系統還原了備份，或使用者匯入這支手機自己較早的匯出檔（backup），而 secure store 裡它的 seed 和群組鑰匙還在，THEN the mobile app SHALL 照本機資料裡的 cursor 和待上傳的事件繼續同步：從那個 cursor 再下載並套用，待上傳的事件照常上傳，其中 API 還存著的只得到原本的序號；同步到沒有新的事件之後，這個共同帳本和其他手機一模一樣，每筆紀錄只有一份。那個 cursor 比 API 上這個群組清到的序號小時，下載得到的是需要快照的回答（SYNC-136.2）：這支手機落後了，照 SYNC-164.1 靠快照補上資料。

#### Scenario: 還原之後

- **WHEN** 兩支手機的 Brisbane 都有 Dinner 和 Lunch，這時留下 Taylor 的手機本機資料的複本；之後 Taylor 的手機新增 Taxi，Casey 的手機新增 Coffee，兩支手機都同步到沒有新的事件；再把 Taylor 的手機的本機資料換回那份複本，同步
- **THEN** 這次的下載用的是複本裡的 cursor；之後 Taylor 的手機的 Brisbane 和 Casey 的手機一模一樣，Dinner、Lunch、Taxi 和 Coffee 各一份

#### Scenario: 複本裡有上傳過的事件

- **WHEN** 複本是 Taylor 的手機存下 Taxi、還沒上傳時留的；Taxi 上傳之後，把本機資料換回這份複本，同步
- **THEN** Taxi 的事件再上傳一次，API 回答原本的序號，Brisbane 的事件沒有多；手機上沒有待上傳的事件

#### Scenario: 匯入之後不必重新啟動

- **WHEN** Taylor 的手機的 cursor 是 0 時留下本機資料的複本；之後 Casey 的手機上傳了 Lunch，Taylor 的手機同步，有了 Lunch，cursor 是 1；再把這份複本當成匯出檔匯入（backup），app 沒有重新啟動，接著同步
- **THEN** 換完之後 Brisbane 仍是共同帳本，沒有 Lunch；這次同步的下載是 after=0，之後又有 Lunch，只有一份

#### Scenario: 還原之後落後了

- **WHEN** Taylor 的手機的 cursor 是 0 時留下本機資料的複本；Casey 的手機新增 Lunch 和 Taxi 並同步，Taylor 的手機同步，兩筆都有了。31 天之後清除刪掉了這兩個事件；再把 Taylor 的手機的本機資料換回那份複本，Taylor 的手機同步，Casey 的手機同步，Taylor 的手機再同步
- **THEN** 換回複本之後的第一次同步，下載是 after=0，得到需要快照的回答，Taylor 的手機問 API 有沒有快照；最後 Taylor 的手機的 Brisbane 和 Casey 的手機一模一樣，Lunch 和 Taxi 各一份，不在等快照

### Requirement: SYNC-93.1 沒有設定 API 的網址時不同步

IF 這個 build 沒有設定 API 的網址，THEN the mobile app SHALL 不同步，不發出任何網路請求，也不產生裝置身分；共同帳本照常記帳，它的事件留著待上傳。

#### Scenario: 沒有設定

- **WHEN** build 沒有設定 API 的網址；Brisbane 是共同帳本，重新啟動 app，新增 Dinner，再把 app 留在背景後回來
- **THEN** Dinner 存下了，它的事件待上傳；app 沒有發出任何網路請求

### Requirement: SYNC-94.1 存下群組鑰匙時記下它的鑰匙世代

WHEN 手機 app 替一個共同帳本存下某個鑰匙世代的群組鑰匙，the mobile app SHALL 把它寫成 SYNC-66.1 的項目，用的設定和 seed 的項目一樣（SHARING-20.1），並讓本機資料記著的這支手機在這個共同帳本的鑰匙世代，是這樣存下過的世代裡最大的那一個；還沒有存下過時是 1。手機 app 只從本機資料得知這個世代，不到 secure store 裡找：secure store 不能列出它有哪些項目。只有要向 API 拿鑰匙之前，它照名稱讀下一個世代的那一把（sharing 的 SHARING-278.1）。

#### Scenario: 存下比較新的世代

- **WHEN** API 上 Brisbane 的鑰匙世代是 2；替 Taylor 的手機存下 Brisbane 鑰匙世代 2 的群組鑰匙，它新增 Dinner 之後同步
- **THEN** secure store 裡有 `group-key.<Brisbane 的群組 ID>.2`，值是那把鑰匙的 64 個小寫十六進位字元，設定和 seed 的項目一樣；上傳的請求只有一個，鑰匙世代是 2

#### Scenario: 之後存下比較舊的世代

- **WHEN** 接著替它存下 Brisbane 鑰匙世代 1 的另一把群組鑰匙，新增 Lunch 之後同步
- **THEN** 上傳的請求的鑰匙世代仍是 2

#### Scenario: 重新啟動之後

- **WHEN** 替 Taylor 的手機存下鑰匙世代 2 的群組鑰匙之後重新啟動 app，新增 Dinner 之後同步
- **THEN** 上傳的請求的鑰匙世代是 2

#### Scenario: 只在 secure store 裡的項目

- **WHEN** API 上 Brisbane 的鑰匙世代是 1；Taylor 的手機的 secure store 裡被直接寫進 `group-key.<Brisbane 的群組 ID>.2`，不是照上面存下的；它新增 Dinner 之後同步
- **THEN** 上傳的請求只有一個，鑰匙世代是 1

### Requirement: SYNC-95.1 沒有群組鑰匙時不上傳

IF 這支手機沒有一個共同帳本它的鑰匙世代的群組鑰匙，或讀 secure store 時它回報錯誤，THEN the mobile app SHALL 在同步這個共同帳本時不上傳，待上傳的事件都留著，之後再試。

#### Scenario: 沒有鑰匙

- **WHEN** Taylor 的手機的 secure store 裡沒有 Brisbane 的群組鑰匙，新增 Dinner 之後同步
- **THEN** API 只收到下載的請求；Dinner 存下了，它的事件仍待上傳。之後 secure store 裡有了 `group-key.<Brisbane 的群組 ID>.1`，再同步，事件就上傳了

#### Scenario: secure store 一時讀不了

- **WHEN** 讀 secure store 時它回報錯誤（例如手機重開機之後還沒解鎖過），Taylor 的手機新增 Dinner 之後同步；之後讀得到了，再同步
- **THEN** 第一次同步之後 Dinner 的事件仍待上傳，secure store 不變；第二次上傳了它

### Requirement: SYNC-96.1 下載到自己待上傳的事件時，用 API 上那一份的時間戳記

WHEN 手機 app 套用下載的一頁，而其中一個可以套用的事件是這支手機自己上傳的，事件 ID 又是它一個待上傳事件的，the mobile app SHALL 在檢查時間戳記（SYNC-84.1）之前，把那個待上傳事件的時間戳記換成 API 上那一份的，本機資料裡記著原本那個時間戳記的地方一起換（和 SYNC-85.1 換的地方一樣），並把它當成檢查過的（SYNC-86.1）；它仍待上傳，照常上傳，API 只回答原本的序號（SYNC-77.1）。所以本機資料回到較早的樣子之後（SYNC-92.2），API 上已經有的事件不會在這支手機上變成另一個時間戳記。

#### Scenario: 複本裡有還沒檢查的事件

- **WHEN** Brisbane 有 Dinner。Taylor 的手機的時鐘被調成 T+3,660,000 之後把 Dinner 的標題改成「Supper」（`T+3660000/0/A`），這時留下本機資料的複本；API 的時間是 T+60000 時同步，這個事件換成 `T+60000/0/A` 上傳了。Casey 的手機在 T+180000 把標題改成「Brunch」（`T+180000/0/B`）並同步。之後 API 的時間是 T+240000，Taylor 的手機的時鐘是 T+3,840,000，本機資料換回那份複本，兩支手機各同步一次
- **THEN** Taylor 的手機下載到自己的那個事件，「Supper」的時間戳記變成 `T+60000/0/A`，沒有另外換成 T+240000 的；接著套用 `T+180000/0/B`，所以兩支手機上 Dinner 的標題都是「Brunch」；Taylor 的手機沒有待上傳的事件，API 上仍只有這兩個事件

### Requirement: SYNC-97.1 等不到回應的請求在 60 秒後放棄

IF 同步時送出的一個請求，送出 60 秒之後還沒有收完回應，THEN the mobile app SHALL 放棄這個請求，把它當成沒有得到回應（下載照 SYNC-71.4，上傳照 SYNC-78.2），所以這次同步結束，待上傳的事件都留著，這個共同帳本之後照常同步（SYNC-90.1）；放棄之後才到的回應不算數，不套用，也不當成確認。每個送出的請求各自算 60 秒：API 要求等待的時間（SHARING-28.1）不算在內，等過之後和校正時鐘之後（SHARING-27.2）再送的那一次重新算。

#### Scenario: 下載一直沒有回應

- **WHEN** Taylor 的手機在 Brisbane 新增 Dinner，API 一直沒有回答它的下載；50 秒之後離開 app 再回來；再過 15 秒
- **THEN** 回到 app 時 API 仍只收到那一個下載；之後 API 收到第二個對 Brisbane 的下載，Dinner 的事件仍待上傳。API 開始回答之後，Dinner 的事件上傳了

#### Scenario: 上傳一直沒有回應

- **WHEN** Taylor 的手機在 Brisbane 新增 Dinner，API 回答了下載，也存下了上傳的事件，卻一直沒有回答那個上傳；65 秒之後離開 app 再回來
- **THEN** Dinner 的事件仍待上傳；回到 app 之後 API 又收到一個下載和一個上傳。API 開始回答之後，手機上沒有待上傳的事件，API 上 Dinner 的事件只有一個

#### Scenario: 放棄之後回應才到

- **WHEN** Casey 的手機上傳了 Lunch；Taylor 的手機回到 app，API 一直沒有回答它的下載，65 秒之後才回答
- **THEN** Taylor 的手機沒有 Lunch，也沒有送出別的請求；再回到 app 一次，才有 Lunch

#### Scenario: 等過之後再送的那一次重新算

- **WHEN** Casey 的手機上傳了 Lunch；Taylor 的手機回到 app，API 因為請求太多拒絕它的下載，要等 50,000 毫秒；手機等過之後再送，API 過了 30 秒才回答
- **THEN** Taylor 的手機有 Lunch：從第一次送出算起已經 80 秒，再送的那一次才過了 30 秒；API 一共只收到這兩個下載

### Requirement: SYNC-98.7 快照內容的判定

WHEN 判定一個值是不是快照的內容，the domain package SHALL 回報它可以匯入、不能匯入，或不認得它的格式版本：值的快照格式版本，或它涵蓋的事件裡最大的事件格式版本，是比 1 大的整數時，回報不認得格式版本，不再看別的；否則合這些規定才可以匯入，不合就是不能匯入。值和它裡面的每一層，都剛好是 `packages/domain` 的快照型別規定的欄位和型別，不多也不少；兩個格式版本都是 1；群組 ID 不是空字串；涵蓋的序號是 0 到 9,007,199,254,740,991 之間的整數；每筆紀錄的種類是支出、分類、群組、成員、邀請、「不是重複」、名冊或還款，ID 不是空字串，群組 ID、Uncategorized 的分類 ID、每筆紀錄的 ID 和單位的值裡的 ID 都合 SYNC-451.1 的規定，群組 ID、群組的紀錄的 ID、每筆成員的紀錄的 ID 和每筆名冊紀錄代表的成員 ID 和使用者 ID 合 SYNC-467.1 的規定，邀請的 ID 合 SYNC-80.2 對代號的規定，名冊紀錄的 ID 合 SYNC-250.2 對 ID 的規定，種類和 ID 都相同的紀錄只有一筆；有刪除紀錄的紀錄是支出、分類或還款，而且沒有任何單位，它放單位的地方是空的，所以邀請沒有刪除紀錄：被撤回的邀請不在快照裡（SYNC-114.3），「不是重複」紀錄和名冊紀錄也沒有：它們不能被永久刪除（SYNC-200.1、SYNC-250.2）；沒有刪除紀錄的紀錄至少有一個單位，只有這種紀錄有的單位，每個單位的值合 SYNC-5.2、SYNC-6.2、SYNC-80.2、SYNC-200.1、SYNC-250.2、SYNC-380.1 和 SYNC-381.1 的規定，單位的值裡的文字合 SYNC-468.1 的規定，支出的和還款的金額那一組的幣別都在幣別表裡（SYNC-7.2），支出的付款和分攤各自加起來等於金額，分法每一行的金額加起來不比金額大（SYNC-8.2）；每個時間戳記，單位的、刪除紀錄的和建立的，都合 SYNC-4.5 對時間戳記的規定；「是不是群組變成共同帳本時就有的紀錄」是布林值；種類是群組的紀錄剛好一筆，它的 ID 是快照的群組 ID；Uncategorized 的分類 ID 指的是快照裡一筆分類，它沒有被刪除，名稱是「Uncategorized」，顏色是 `#757575`，沒有封存。紀錄的順序不影響判定。

#### Scenario: 可以匯入的快照

- **WHEN** 快照的兩個格式版本都是 1，群組 ID 是 `9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8`，涵蓋的序號是 0 或 9007199254740991，紀錄是群組 `9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8`（名稱「Brisbane」）和分類 `cat-none`（「Uncategorized」、`#757575`、沒有封存），Uncategorized 的分類 ID 是 `cat-none`；或另外還有 Dinner、成員 Blake（ID 是 `3f2c1d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f`、名稱「Blake」、被移出群組）、只有標題一個單位的支出 Taxi、只有刪除紀錄的支出 Fuel 和只有刪除紀錄的分類 Hotels；或再加上邀請 `3q2-7wEjRWeJq83vEjRWeA`，連結的值是字串 `AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8` 和到期時間 1795588320000，或到期時間 0；或再加上名冊紀錄 `phone-b`，代表的值是 Blake 的成員 ID `3f2c1d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f`、使用者 ID `a5e70000-0000-4000-8000-00000000000b` 和 box 公開金鑰 `bc908a559c76aef30842db38b5e1844f63847c087cf94b793fe477da10d44e75`；或同樣的紀錄換一個順序
- **THEN** 都可以匯入

#### Scenario: 不認得的格式版本

- **WHEN** 快照的格式版本是 2；或格式版本是 1、涵蓋的事件裡最大的事件格式版本是 2；或格式版本是 3，帶著格式版本 1 沒有的欄位，紀錄也不合規定
- **THEN** 都回報不認得格式版本，不是不能匯入

#### Scenario: 不是快照

- **WHEN** 交來判定的是空值、一段文字、一個數字或一個陣列
- **THEN** 不能匯入

#### Scenario: 格式版本不是正整數

- **WHEN** 快照沒有格式版本，或格式版本是 0、-1、1.5、文字 `1`；或涵蓋的事件裡最大的事件格式版本是 0、1.5 或文字 `1`
- **THEN** 不能匯入

#### Scenario: 少了或多了欄位

- **WHEN** 快照少了群組 ID、涵蓋的序號、Uncategorized 的分類 ID 或紀錄；多帶一個名稱；紀錄不是陣列；某筆紀錄不是物件，是空值、一段文字或一個陣列；某筆紀錄少了建立的時間戳記或「是不是群組變成共同帳本時就有的紀錄」，或多帶一項；某個單位少了時間戳記，或多帶根據的版本
- **THEN** 都不能匯入

#### Scenario: 群組 ID 和涵蓋的序號

- **WHEN** 群組 ID 是空字串或數字 7；涵蓋的序號是 -1、1.5、9007199254740992 或文字 `0`
- **THEN** 都不能匯入

#### Scenario: 紀錄的種類、ID 和重複

- **WHEN** 某筆紀錄的種類是 `settlement`，ID 是空字串；或 Dinner 出現兩次，內容相同或不同
- **THEN** 都不能匯入；一筆支出和一筆分類的 ID 相同時可以匯入

#### Scenario: 單位和刪除紀錄

- **WHEN** 某筆紀錄既沒有單位也沒有刪除紀錄；有刪除紀錄又有單位；成員或群組有刪除紀錄；成員的紀錄帶著「是否封存」；「是不是群組變成共同帳本時就有的紀錄」是文字 `yes`
- **THEN** 都不能匯入

#### Scenario: 單位的值

- **WHEN** Dinner 的標題是空字串；它的金額那一組的幣別是 `XYZ`；金額是 10001、分攤加起來是 10000；某個分類的顏色是 `red`；某位成員的「是否被移出群組」是文字 `true`
- **THEN** 都不能匯入

#### Scenario: 時間戳記

- **WHEN** 某個單位的時間戳記的計數器是 -1，某筆紀錄建立的時間戳記的裝置 ID 是 `phone a`，或刪除紀錄的毫秒是 1000.5
- **THEN** 都不能匯入

#### Scenario: 邀請

- **WHEN** 邀請的 ID 是 21 個字元的 `3q2-7wEjRWeJq83vEjRWe`，或最後一個字元不是 16 bytes 寫得出來的 `3q2-7wEjRWeJq83vEjRWeB`；它的字串少一個字元；到期時間是 1.5；連結的值多帶一項；它另外帶著「名稱」這個單位；或它只有刪除紀錄，沒有單位
- **THEN** 都不能匯入

#### Scenario: 「不是重複」紀錄

- **WHEN** 快照另外有一筆「不是重複」紀錄 `pair-1`，「兩筆支出」的值是 `dinner` 和 `taxi`；或它說的 `fuel` 和 `ghost`，一筆在快照裡只有刪除紀錄，一筆不在快照裡
- **THEN** 都可以匯入

#### Scenario: 不合規定的「不是重複」紀錄

- **WHEN** 「不是重複」紀錄的「兩筆支出」只有一個 ID、有三個、兩個相同，或其中一個是空字串；它另外帶著「名稱」這個單位；它沒有單位；或它只有刪除紀錄
- **THEN** 都不能匯入

#### Scenario: 名冊紀錄

- **WHEN** 名冊紀錄的 ID 是 `phone b`；它的 box 公開金鑰少一個字元，或是大寫；成員 ID 是空字串；代表的值多帶一項；它另外帶著「名稱」這個單位；或它只有刪除紀錄，沒有單位
- **THEN** 都不能匯入；代表的成員 ID 是快照裡沒有的成員時可以匯入

#### Scenario: 還款

- **WHEN** 快照另外有 Blake 的還款，三個單位都在；或它只有日期一個單位；或它只有刪除紀錄；或它的付款的人是快照裡沒有的成員 `ghost`
- **THEN** 都可以匯入

#### Scenario: 不合規定的還款

- **WHEN** Blake 的還款的金額是 0；幣別是 `XYZ`；付款的人和收款的人都是 `blake`；金額那一組多帶「付款」一項；日期是 `2025-02-30`；它另外帶著「標題」這個單位；或它有刪除紀錄又有單位
- **THEN** 都不能匯入

#### Scenario: 店家和分法

- **WHEN** 快照裡 Dinner 另外帶著店家 Starbucks；或店家的值是沒有店家；或 Taxi 只有店家一個單位；或 Dinner 的金額那一組帶著 Dinner 的品項
- **THEN** 都可以匯入

#### Scenario: 不合規定的店家和分法

- **WHEN** Dinner 的店家的店名是空字串；緯度是 91；只有緯度、沒有經度；Dinner 的分法的分攤的人是空的；分法的兩行是 4002 和 6000，加起來比 10001 大；或成員的紀錄帶著「店家」
- **THEN** 都不能匯入

#### Scenario: 群組的紀錄

- **WHEN** 快照沒有種類是群組的紀錄；有兩筆，一筆的 ID 是快照的群組 ID `9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8`、另一筆是 `1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d`；或只有一筆，ID 是 `1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d`
- **THEN** 都不能匯入

#### Scenario: Uncategorized

- **WHEN** Uncategorized 的分類 ID 是快照裡沒有的 ID；是 Dinner 這筆支出的 ID；指的分類只有刪除紀錄；指的分類少了「是否封存」；它的名稱是「Other」；顏色是 `#C62828`；或它封存了
- **THEN** 都不能匯入

### Requirement: SYNC-99.1 把快照裡的一筆紀錄併進手機的紀錄

WHEN 把快照裡的一筆紀錄併進手機上同一筆紀錄，the domain package SHALL 給出和把兩邊各自合併過的事件全部合併一樣的結果（SYNC-11.1 到 SYNC-13.1、SYNC-19.2、SYNC-80.2、SYNC-250.2、SYNC-382.1 到 SYNC-388.1、SYNC-470.1、SYNC-471.1）：手機沒有這筆紀錄時，結果就是快照的那一筆；兩邊只要有一邊有刪除紀錄，結果就只有刪除紀錄，兩邊都有時留時間戳記比較晚的那一個；否則每個單位留時間戳記比較晚的那一邊的值和時間戳記，只有一邊有的單位照樣留下，時間戳記相同時留比較大的值。建立的時間戳記：快照的那一筆是群組變成共同帳本時就有的紀錄時用快照的，結果也是這樣的紀錄；否則手機的那一筆是這樣的紀錄時留手機的，結果也是這樣的紀錄；兩邊都不是時留比較早的那一個。它並回報手機看過的最新時間戳記：原本看過的，和快照這一筆的每個時間戳記（單位的、刪除紀錄的和建立的）之中最晚的那一個。交進來的資料不被改動；兩筆的種類或 ID 不同時丟出錯誤，不回傳結果。

#### Scenario: 手機沒有這筆紀錄

- **WHEN** 手機沒有 Dinner，看過的最新時間戳記是 `500/0/phone-b`；快照的 Dinner 六個單位的時間戳記都是 `1000/0/phone-a`，建立的時間戳記也是，不是群組變成共同帳本時就有的紀錄
- **THEN** 結果就是快照的那一筆；看過的最新時間戳記是 `1000/0/phone-a`

#### Scenario: 各留比較晚的單位

- **WHEN** 手機的 Dinner 的標題在 `3000/0/phone-b` 改成「Late dinner」；快照的 Dinner 的標題在 `2000/0/phone-a` 改成「Supper」，備註在 `2500/0/phone-a` 改成「Window seat」
- **THEN** 標題是「Late dinner」、時間戳記 `3000/0/phone-b`，備註是「Window seat」、時間戳記 `2500/0/phone-a`，其他四個單位不變

#### Scenario: 只有一邊有的單位

- **WHEN** 手機的 Dinner 只有 `2000/0/phone-b` 的標題「Supper」一個單位；快照的 Dinner 六個單位都在
- **THEN** 結果六個單位都在，標題是「Supper」、時間戳記 `2000/0/phone-b`；反過來，手機六個單位都在、快照只有那個標題時，結果一樣

#### Scenario: 時間戳記相同

- **WHEN** 手機和快照的 Dinner 的標題的時間戳記都是 `2000/0/phone-a`，值是「Supper」和「Late dinner」
- **THEN** 留下「Supper」，不管哪一邊是手機的

#### Scenario: 刪除紀錄

- **WHEN** 快照的 Dinner 只有 `2000/0/phone-a` 的刪除紀錄，手機的 Dinner 的標題在 `3000/0/phone-b` 改過；或反過來；或兩邊都只有刪除紀錄，時間戳記是 `2000/0/phone-a` 和 `2500/0/phone-b`
- **THEN** 前兩種的結果都只有 `2000/0/phone-a` 的刪除紀錄，沒有任何單位；第三種的刪除紀錄是 `2500/0/phone-b`

#### Scenario: 邀請

- **WHEN** 手機和快照的同一個邀請，連結的時間戳記都是 `2000/0/phone-a`，值是到期時間 1795588320000 和 1795588320001 的兩個；或手機的那一筆只有 `2500/0/phone-b` 的刪除紀錄，快照的那一筆有 `3000/0/phone-a` 的連結
- **THEN** 前一種留下到期時間 1795588320001 的那個值，不管哪一邊是手機的；後一種只有 `2500/0/phone-b` 的刪除紀錄，沒有連結

#### Scenario: 建立的時間戳記

- **WHEN** 兩邊都不是群組變成共同帳本時就有的紀錄，建立的時間戳記是手機的 `1500/0/phone-b` 和快照的 `1000/0/phone-a`，或兩邊對調；快照的是 `2000/0/phone-a`、是那時就有的紀錄，手機的是 `1000/0/phone-b`、不是；手機的是 `2000/0/phone-b`、是那時就有的紀錄，快照的是 `1000/0/phone-a`、不是；兩邊都是那時就有的紀錄，手機的是 `1000/0/phone-b`，快照的是 `2000/0/phone-a`
- **THEN** 建立的時間戳記依序是 `1000/0/phone-a`、`1000/0/phone-a`、`2000/0/phone-a`、`2000/0/phone-b`、`2000/0/phone-a`；前兩種的結果不是那時就有的紀錄，後三種是

#### Scenario: 看過的最新時間戳記

- **WHEN** 看過的是 `5000/0/phone-b`，快照的這一筆裡最晚的時間戳記是某個單位的 `6000/0/phone-a`；看過的是 `7000/0/phone-b`；快照的這一筆只有 `6500/0/phone-a` 的刪除紀錄；快照這一筆的單位都比手機的早、一個都沒有留下，其中最晚的是 `6000/0/phone-a`，看過的是 `5000/0/phone-b`
- **THEN** 看過的最新時間戳記依序是 `6000/0/phone-a`、`7000/0/phone-b`、`6500/0/phone-a`（看過的是 `5000/0/phone-b` 時）、`6000/0/phone-a`

#### Scenario: 和合併事件一樣

- **WHEN** 用固定種子的亂數產生 150 個可以套用的事件，時間戳記只有 12 種，其中有永久刪除；隨機分成兩堆 50 次，有些事件兩堆都有；每次把一堆合併成快照的紀錄，另一堆合併成手機的紀錄，再把快照的每筆紀錄併進手機的
- **THEN** 每一次，每筆紀錄的單位、時間戳記和刪除紀錄，都和 150 個事件全部合併的結果一模一樣，建立的時間戳記是這筆紀錄的事件裡最早的時間戳記；同一份快照再併一次，結果不變

#### Scenario: 不改動交進來的資料

- **WHEN** 把快照的 Dinner 併進手機的 Dinner
- **THEN** 交進來的兩筆都和合併之前一樣

#### Scenario: 別筆紀錄

- **WHEN** 把快照的另一筆支出 Fuel，或種類是分類、ID 和 Dinner 相同的紀錄，併進手機的 Dinner
- **THEN** 丟出錯誤

### Requirement: SYNC-100.1 快照 API 的請求內容、回應和拒絕的判定

The domain package SHALL 判定一個值是不是快照 API 的某一種請求內容或回應，the API 用它檢查每個上傳一塊的請求（SYNC-103.2），手機 app 用它檢查 API 的回應：上傳一塊的請求內容、存好了的回應、有哪一份快照的回應、一塊的回應，和快照 API 自己的拒絕。值剛好有那一種的欄位和型別、沒有別的東西時才是：上傳一塊的請求內容是快照的四項，也就是收件的裝置 ID、鑰匙世代、涵蓋的序號和塊數，和這一塊的內容；存好了的回應是快照 ID 和那一塊的編號；有哪一份快照的回應是快照 ID、上傳的裝置 ID、鑰匙世代、涵蓋的序號和塊數；一塊的回應是那一塊的內容；拒絕是它的原因，沒有快照或快照存滿了。快照 ID 和裝置 ID 是小寫的第 4 版 UUID，鑰匙世代是 1 到 9,007,199,254,740,991 之間的整數，涵蓋的序號是 0 到 9,007,199,254,740,991 之間的整數，塊數是 1 到 64 之間的整數，編號是 0 到 63 之間的整數，內容是 41 到 262,144 bytes 的小寫十六進位寫法。沒有快照的狀態碼是 404，快照存滿了是 413。

#### Scenario: 上傳一塊的請求內容

- **WHEN** 值是收件的裝置 ID `7c9e6679-7425-40de-944b-e07fc1f90ae7`、鑰匙世代 1、涵蓋的序號 0、塊數 1 和 41 bytes 的內容；或鑰匙世代是 9007199254740991，涵蓋的序號是 9007199254740991，塊數是 64，內容是 262,144 bytes；或五個欄位換一個順序
- **THEN** 都是

#### Scenario: 不是上傳一塊的請求內容

- **WHEN** 值不是物件；少了五項的任何一項；多帶快照 ID、編號或名稱；收件的裝置 ID 是大寫的、第 1 版的或不是文字；鑰匙世代是 0、1.5 或文字 `1`；涵蓋的序號是 -1、1.5、9007199254740992 或文字 `0`；塊數是 0、65、1.5 或文字 `3`；內容是空的文字、40 bytes、262,145 bytes、大寫的、奇數個字元、Base64，或不是文字
- **THEN** 都不是

#### Scenario: 存好了的回應

- **WHEN** 值是一個快照 ID 和編號 0 或 63；或編號是 -1、64、1.5 或文字 `0`，快照 ID 的寫法不對，少了一項，多帶內容，或不是物件
- **THEN** 前兩個是，其他都不是

#### Scenario: 有哪一份快照的回應

- **WHEN** 值是快照 ID、上傳的裝置 ID、鑰匙世代 1、涵蓋的序號 0 和塊數 1；或鑰匙世代是 2、涵蓋的序號是 9007199254740991、塊數是 64；或少了五項的任何一項，多帶收件的裝置 ID 或內容，快照 ID 或裝置 ID 的寫法不對，鑰匙世代是 0，涵蓋的序號是 -1，塊數是 0 或 65，或不是物件
- **THEN** 前兩個是，其他都不是

#### Scenario: 一塊的回應

- **WHEN** 值只帶 41 bytes 或 262,144 bytes 的內容；或內容是 40 bytes、262,145 bytes、大寫的或不是文字，多帶編號，或不是物件
- **THEN** 前兩個是，其他都不是

#### Scenario: 拒絕

- **WHEN** 值是原因為沒有快照的拒絕，或原因為快照存滿了的拒絕
- **THEN** 都是；狀態碼分別是 404 和 413

#### Scenario: 不是快照 API 的拒絕

- **WHEN** 拒絕多帶一項；原因是不是成員、鑰匙世代、群組滿了，或 sharing 的內容不對；原因的大小寫不同或後面多一個空白；或值不是物件
- **THEN** 都不是

### Requirement: SYNC-101.1 第 0 塊開始一份快照

WHEN 成員手機上傳一份快照的第 0 塊，這個群組沒有這個快照 ID 的快照，而請求沒有被 SYNC-103.2、SYNC-105.1 到 SYNC-107.1 和 SYNC-110.1 拒絕，the API SHALL 一起做完這幾件事：刪掉這個群組原本替這支收件的手機存著的快照，完整不完整、誰上傳的都一樣；記下這份快照的快照 ID、上傳的裝置 ID 和請求帶的四項；存下這一塊原樣的內容；再回答存好了，回應帶著快照 ID 和編號 0。API 不看收件的裝置 ID 是不是成員手機、有沒有註冊過。這個群組給別支手機的快照、別的群組的快照，和每個群組的成員手機、鑰匙世代、事件和進度都不變。

#### Scenario: 開始 S

- **WHEN** Taylor 的手機上傳 S 的第 0 塊
- **THEN** API 回答存好了（200），回應帶著 S 的快照 ID 和編號 0；Casey 的手機問有沒有快照，被拒絕，原因是沒有快照：S 還不完整

#### Scenario: 只有一塊的快照

- **WHEN** Taylor 的手機上傳 S2 的第 0 塊，S2 共 1 塊
- **THEN** Casey 的手機問有沒有快照，得到 S2

#### Scenario: 收件的手機還不是成員手機

- **WHEN** Casey 的手機註冊了，不是 Brisbane 的成員手機；Taylor 的手機上傳給它的 S；另外上傳一份給沒有註冊過的裝置 ID `4b1d7a52-6f0e-4c83-9a2b-5d3e8f7c1a90` 的快照的第 0 塊
- **THEN** 每個請求都回答存好了；之後 Casey 的手機成為成員手機，問有沒有快照，得到 S

#### Scenario: 換掉原本存著的那一份

- **WHEN** Taylor 的手機上傳了 S；之後另一支成員手機上傳 S2 的第 0 塊，S2 也是給 Casey 的手機的
- **THEN** 回答存好了；Casey 的手機問有沒有快照，被拒絕，原因是沒有快照；用 S 的快照 ID 下載第 0 塊也一樣；資料庫裡找不到 S 任何一塊的內容

#### Scenario: 兩份同時開始

- **WHEN** Taylor 的手機和另一支成員手機各把請求送到自己的一個 API，兩個 API 連同一個真的 PostgreSQL；連續 10 輪，每一輪兩支手機同時各上傳一份給 Casey 的手機的快照的第 0 塊，每份都只有 1 塊
- **THEN** 每一輪的兩個請求都回答存好了；之後 Brisbane 替 Casey 的手機只存著其中一份：Casey 的手機問到的是它，資料庫裡找不到另一份的內容

#### Scenario: 各收各的

- **WHEN** Taylor 的手機上傳了給 Casey 的手機的 S；Casey 的手機上傳給 Taylor 的手機的 S2；Taylor 的手機建立 Tokyo、把 Casey 的手機記成它的成員手機之後，在 Tokyo 上傳給 Casey 的手機的 S3
- **THEN** Casey 的手機在 Brisbane 得到 S，在 Tokyo 得到 S3；Taylor 的手機在 Brisbane 得到 S2

#### Scenario: 事件和進度不變

- **WHEN** Brisbane 有事件 A、B，Taylor 的手機的進度是 cursor 2 和 T+1,000；它在 T+2,000 上傳 S（涵蓋的序號是 2）
- **THEN** 從 cursor 0 下載仍得到 A、B；Taylor 的手機記著的進度在上傳 S 前後一樣

### Requirement: SYNC-102.1 其餘的分塊存進開始了的快照，每一塊只存一次

WHEN 成員手機上傳一塊，這個群組有這個快照 ID 的快照，而請求沒有被 SYNC-103.2、SYNC-105.1、SYNC-107.1 和 SYNC-110.1 拒絕，the API SHALL 在這份快照還沒有這個編號的那一塊時存下原樣的內容，已經有時不再存，原本的內容不變；兩種都回答存好了，回應帶著快照 ID 和這個編號。各塊不論以什麼順序送到、同一塊送到幾次或同時送到，每一塊都只存一次；第 0 塊再送到時也一樣，不會重新開始這份快照。這時不檢查鑰匙世代：群組換了鑰匙世代之後，開始了的快照照樣收完。

#### Scenario: 上傳 S

- **WHEN** Taylor 的手機上傳 S
- **THEN** 三個請求都回答存好了，回應各帶著編號 0、1、2；Casey 的手機問有沒有快照，得到 S：它的快照 ID、Taylor 的手機的裝置 ID、鑰匙世代 1、涵蓋的序號 0 和塊數 3；再下載第 0、1、2 塊，內容和上傳的一模一樣

#### Scenario: 內容照原樣

- **WHEN** S 的三塊內容分別是 41 個 `00`、`00` 到 `ff` 這 256 bytes，和 262,144 個隨機的 bytes
- **THEN** 都存下；下載到的內容和上傳的一模一樣

#### Scenario: 重傳

- **WHEN** Taylor 的手機上傳 S 之後，用別的內容再上傳它的第 1 塊，再用別的內容上傳它的第 0 塊
- **THEN** 兩次都回答存好了；Casey 的手機下載到的三塊仍是原本的內容

#### Scenario: 順序

- **WHEN** Taylor 的手機依序上傳 S 的第 0、2、1 塊
- **THEN** 都回答存好了；上傳第 1 塊之前，Casey 的手機問有沒有快照被拒絕，原因是沒有快照；之後得到 S

#### Scenario: 同時送到

- **WHEN** S 開始之後，Taylor 的手機的五個請求同時送到，都是 S 的第 1 塊，內容各不相同
- **THEN** 五個都回答存好了；資料庫裡只有其中一個請求的內容，存了一份

#### Scenario: 群組換了鑰匙世代

- **WHEN** Taylor 的手機上傳了 S 的第 0 塊；之後 Brisbane 的鑰匙世代是 2；它再上傳 S 的第 1、2 塊，請求帶的鑰匙世代仍是 1
- **THEN** 都回答存好了；Casey 的手機得到 S，鑰匙世代是 1

### Requirement: SYNC-103.2 快照 API 的請求寫得不對

IF 快照 API 的請求裡，群組 ID 或快照 ID 不是小寫的第 4 版 UUID，編號不是 0 到 63 之間的整數的十進位寫法（沒有正負號、小數點和多餘的 0），網址帶了查詢，上傳一塊的請求的內容不是 UTF-8 的 JSON 或它寫的值不是上傳一塊的請求內容（SYNC-100.1），或上傳的編號不比請求帶的塊數小，THEN the API SHALL 拒絕，原因是內容不對，什麼都不存，也不刪。所以超過 262,144 bytes 的分塊和超過 64 塊的快照都存不進去。路徑裡用 `%` 寫的編號到不了這裡：它因為簽名被拒絕（SHARING-34.2）。

#### Scenario: 群組 ID 和快照 ID 的寫法

- **WHEN** Taylor 的手機上傳一塊、問有沒有快照或下載一塊時，群組 ID 是大寫的 `9B2F6C1E-8D47-4F3A-B1C5-2E7D90A4F6B8`、第 1 版的 `9b2f6c1e-8d47-1f3a-b1c5-2e7d90a4f6b8` 或 `brisbane`；或上傳一塊、下載一塊時，快照 ID 是大寫的、第 1 版的、沒有連字號的，或 `snapshot-1`
- **THEN** 都被拒絕，原因是內容不對（400）

#### Scenario: 編號的寫法

- **WHEN** S 完整地存著；Taylor 的手機上傳、Casey 的手機下載 S 的一塊時，編號寫成 `-1`、`01`、`1.0`、`1e0`、`0x1`、`64`、`one`，或 `9007199254740992`
- **THEN** 都被拒絕，原因是內容不對；編號寫成 `1` 時照常回答

#### Scenario: 用 `%` 寫的編號

- **WHEN** S 完整地存著；Taylor 的手機上傳、Casey 的手機下載 S 的一塊時，編號寫成 `%31`，簽的就是這段路徑
- **THEN** 都被拒絕，原因是簽名，不是內容不對

#### Scenario: 帶了查詢

- **WHEN** S 完整地存著；Taylor 的手機上傳 S 的第 1 塊時網址加上 `?x` 或 `?index=1`；Casey 的手機問有沒有快照時加上 `?x` 或 `?device=7c9e6679-7425-40de-944b-e07fc1f90ae7`，下載第 1 塊時加上 `?x`
- **THEN** 都被拒絕，原因是內容不對；不帶查詢再送，照常回答

#### Scenario: 上傳的內容不是 JSON，或不是上傳一塊的請求內容

- **WHEN** 上傳 S 的第 0 塊的請求，內容是空的、`hello`、不是 UTF-8 的 bytes `fffe7b7d`、一個陣列或 `null`；少了收件的裝置 ID、鑰匙世代、涵蓋的序號、塊數或內容；多帶一個名稱；收件的裝置 ID 是大寫的；鑰匙世代是 0；涵蓋的序號是 -1；塊數是 0 或 65；內容是 40 bytes、262,145 bytes、大寫的或 Base64
- **THEN** 都被拒絕，原因是內容不對，Brisbane 沒有快照；之後照寫對的內容再送，回答存好了

#### Scenario: 編號不比塊數小

- **WHEN** S 開始了；Taylor 的手機上傳 S 的編號 3 的一塊，請求帶的塊數是 3；另外上傳一份塊數是 1 的快照的編號 1
- **THEN** 都被拒絕，原因是內容不對

#### Scenario: 不是成員手機的手機

- **WHEN** Casey 的手機不是 Brisbane 的成員手機，上傳一塊時內容是 `{}`，問有沒有快照時網址加上 `?x`
- **THEN** 都被拒絕，原因是內容不對，不是不是成員

### Requirement: SYNC-104.1 沒有開始的快照收不了後面的分塊

IF 成員手機上傳編號不是 0 的一塊，而這個群組沒有這個快照 ID 的快照，THEN the API SHALL 拒絕，原因是沒有快照，什麼都不存：這份快照被換掉了、被刪除了，或沒有開始過。

#### Scenario: 沒有開始過

- **WHEN** Taylor 的手機上傳 S 的第 1 塊，S 的第 0 塊沒有上傳過
- **THEN** 被拒絕，原因是沒有快照（404）；Brisbane 沒有快照，資料庫裡找不到那一塊的內容

#### Scenario: 被換掉之後

- **WHEN** Taylor 的手機上傳了 S 的第 0 塊；另一支成員手機上傳 S2 的第 0 塊，S2 也是給 Casey 的手機的；Taylor 的手機再上傳 S 的第 1 塊
- **THEN** 被拒絕，原因是沒有快照；S2 不變

#### Scenario: 被刪除之後

- **WHEN** Taylor 的手機上傳了 S 的第 0、1 塊；Casey 的手機從 cursor 0 下載 Brisbane 的事件（SYNC-111.1）；Taylor 的手機再上傳 S 的第 2 塊
- **THEN** 被拒絕，原因是沒有快照

#### Scenario: 別的群組的快照 ID

- **WHEN** Taylor 的手機在 Brisbane 上傳了 S 的第 0 塊；它建立 Tokyo，在 Tokyo 用 S 的快照 ID 上傳第 1 塊，再上傳第 0 塊
- **THEN** 前者被拒絕，原因是沒有快照；後者在 Tokyo 開始另一份快照，Brisbane 的 S 不變

### Requirement: SYNC-105.1 和開始了的快照對不上，或涵蓋的序號比群組最新的序號大

IF 上傳一塊的請求的快照 ID 是這個群組已經有的快照，而送請求的不是上傳它的那支手機，或請求帶的四項有任何一項和它記下的不同；或請求要開始一份快照（SYNC-101.1），而它涵蓋的序號比群組最新的序號大，THEN the API SHALL 拒絕，原因是內容不對，什麼都不存，原本的快照不變。

#### Scenario: 四項對不上

- **WHEN** Taylor 的手機上傳了 S 的第 0 塊（給 Casey 的手機、鑰匙世代 1、涵蓋的序號 0、共 3 塊）；它上傳 S 的第 1 塊時，收件的裝置 ID 換成自己的，鑰匙世代是 2，塊數是 4，或涵蓋的序號是 1（Brisbane 這時有一個事件）；再用同樣的四種請求上傳 S 的第 0 塊
- **THEN** 八個請求都被拒絕，原因是內容不對（400）；S 仍只有第 0 塊，內容不變

#### Scenario: 別支手機上傳的快照

- **WHEN** Taylor 的手機上傳了 S 的第 0 塊；Casey 的手機用 S 的快照 ID 和同樣的四項上傳第 1 塊
- **THEN** 被拒絕，原因是內容不對；S 仍只有第 0 塊

#### Scenario: 涵蓋的序號比群組最新的序號大

- **WHEN** Brisbane 有三個事件；Taylor 的手機上傳三份快照的第 0 塊，涵蓋的序號分別是 4、9007199254740991 和 3
- **THEN** 前兩個被拒絕，原因是內容不對；第三個回答存好了

#### Scenario: 事件存下之後

- **WHEN** Brisbane 沒有事件，Taylor 的手機上傳涵蓋的序號是 1 的快照的第 0 塊被拒絕；之後一個事件存下，它原樣再上傳
- **THEN** 回答存好了

### Requirement: SYNC-106.1 開始快照時鑰匙世代不是群組現在的鑰匙世代

IF 請求要開始一份快照（SYNC-101.1），而它帶的鑰匙世代不是群組現在的鑰匙世代，THEN the API SHALL 拒絕，原因是鑰匙世代，回應帶著群組現在的鑰匙世代，什麼都不存，原本替那支收件的手機存著的快照不變。

#### Scenario: 別的鑰匙世代

- **WHEN** Brisbane 的鑰匙世代是 1，Taylor 的手機上傳了 S；它再上傳 S2 的第 0 塊，S2 也是給 Casey 的手機的，鑰匙世代是 2 或 9007199254740991
- **THEN** 被拒絕，原因是鑰匙世代（409），回應說群組現在的鑰匙世代是 1；Casey 的手機問有沒有快照，仍得到 S

#### Scenario: 群組換了鑰匙世代之後

- **WHEN** Brisbane 的鑰匙世代是 2；Taylor 的手機用鑰匙世代 1 上傳 S 的第 0 塊，再用鑰匙世代 2 上傳 S2 的第 0 塊
- **THEN** 前者被拒絕，原因是鑰匙世代，回應說 2；後者回答存好了

### Requirement: SYNC-107.1 群組的快照存滿了

IF 上傳一塊的請求要存下的那一塊的大小，加上群組存著的快照的大小，超過 16,777,216 bytes（16 MiB），THEN the API SHALL 拒絕，原因是快照存滿了，什麼都不存，也不刪；加起來剛好 16,777,216 bytes 時照常存下。請求要開始的快照會換掉的那一份不算在內；快照已經有的那一塊再上傳時不會因為存滿了被拒絕；每個群組各算各的，群組存著的事件不算在內。

#### Scenario: 存到上限

- **WHEN** Taylor 的手機上傳給 Casey 的手機的 S，共 64 塊，前 63 塊各 262,144 bytes，最後一塊 262,103 bytes；再上傳給自己的 S2 的第 0 塊，共 2 塊，這一塊 42 bytes；再上傳 S2 的第 0 塊，這次 41 bytes；再上傳 S2 的第 1 塊，41 bytes
- **THEN** S 的 64 塊都存下；42 bytes 的那一個請求被拒絕，原因是快照存滿了（413），S2 沒有開始；41 bytes 的第 0 塊存下，這時 Brisbane 存著的快照剛好是 16,777,216 bytes；S2 的第 1 塊被拒絕，原因是快照存滿了

#### Scenario: 剩下的空間只夠一塊時兩塊同時送到

- **WHEN** Brisbane 存著的快照是 16,777,175 bytes，還差 41 bytes 就滿；Taylor 的手機的兩個請求同時送到，各是一份快照的第 0 塊，41 bytes，一份給自己，一份給另一支成員手機
- **THEN** 剛好一個回答存好了，另一個被拒絕，原因是快照存滿了；Brisbane 存著的快照是 16,777,216 bytes

#### Scenario: 滿了之後

- **WHEN** 接著 Taylor 的手機用別的內容再上傳 S 的第 5 塊；在 Brisbane 上傳一個事件；建立 Tokyo，在 Tokyo 上傳一份快照的第 0 塊，262,144 bytes
- **THEN** 三個請求都照常回答：重傳的回答存好了，事件存下，Tokyo 的那一塊存下

#### Scenario: 換掉的那一份不算

- **WHEN** 接著 Taylor 的手機上傳 S3 的第 0 塊，S3 也是給自己的，共 2 塊，這一塊 41 bytes；再上傳也是給自己的 S4 的第 0 塊，42 bytes
- **THEN** 前者回答存好了：它換掉的 S2 那 41 bytes 不算；後者被拒絕，原因是快照存滿了，S3 不變

#### Scenario: 刪除之後有空間

- **WHEN** 接著 Casey 的手機從 cursor 0 下載 Brisbane 的事件，S 被刪除（SYNC-111.1）；Taylor 的手機上傳 S3 的第 1 塊，41 bytes
- **THEN** 回答存好了

### Requirement: SYNC-108.2 只有收件的成員手機問得到完整的快照

WHEN 成員手機問一個群組有沒有給它的快照，the API SHALL 在這個群組替這支手機存著一份完整的快照時回答那一份：它的快照 ID、上傳的裝置 ID、鑰匙世代、涵蓋的序號和塊數；沒有，或那一份還不完整時，拒絕，原因是沒有快照，並記下這支手機在等快照（SYNC-162.1）。回應帶著 `Cache-Control: no-store`。得到一份快照的問不改任何東西，同一份可以再問。

#### Scenario: 完整的快照

- **WHEN** Taylor 的手機上傳了 S（涵蓋的序號是 2，Brisbane 有兩個事件）；Casey 的手機問兩次
- **THEN** 兩次都回答 S 的快照 ID、Taylor 的手機的裝置 ID、鑰匙世代 1、涵蓋的序號 2 和塊數 3（200）；回應的 `Cache-Control` 是 `no-store`

#### Scenario: 還不完整

- **WHEN** Taylor 的手機只上傳了 S 的第 0、2 塊
- **THEN** Casey 的手機問有沒有快照，被拒絕，原因是沒有快照（404）

#### Scenario: 給別支手機的快照

- **WHEN** Taylor 的手機上傳了給 Casey 的手機的 S；Taylor 的手機自己問，另一支成員手機也問
- **THEN** 都被拒絕，原因是沒有快照

#### Scenario: 沒有快照的群組

- **WHEN** Brisbane 沒有快照，Casey 的手機問有沒有快照
- **THEN** 被拒絕，原因是沒有快照

### Requirement: SYNC-109.1 收件的成員手機一塊一塊下載

WHEN 成員手機用快照 ID 和編號下載一塊，the API SHALL 在這個快照 ID 是這個群組替這支手機存著的完整快照時回傳那一塊存下時的內容，回應帶著 `Cache-Control: no-store`；不是時拒絕，原因是沒有快照；是，而編號不比這份快照的塊數小時，拒絕，原因是內容不對。下載不改任何東西：快照不因為被下載而刪除，同一塊可以再下載。

#### Scenario: 下載 S

- **WHEN** Taylor 的手機上傳了 S；Casey 的手機依序下載第 2、0、1 塊，再下載一次第 0 塊
- **THEN** 每次都得到那一塊上傳時的內容（200），回應的 `Cache-Control` 是 `no-store`；之後問有沒有快照，仍得到 S

#### Scenario: 編號不比塊數小

- **WHEN** Casey 的手機下載 S 的編號 3 和 63 的一塊
- **THEN** 都被拒絕，原因是內容不對（400）

#### Scenario: 不是它的快照

- **WHEN** Taylor 的手機上傳了給 Casey 的手機的 S；Taylor 的手機自己、另一支成員手機用 S 的快照 ID 下載第 0 塊；Casey 的手機用另一個快照 ID 下載第 0 塊
- **THEN** 都被拒絕，原因是沒有快照（404）

#### Scenario: 還不完整

- **WHEN** Taylor 的手機只上傳了 S 的第 0、1 塊；Casey 的手機下載 S 的第 0 塊
- **THEN** 被拒絕，原因是沒有快照

#### Scenario: 別的群組的快照 ID

- **WHEN** Casey 的手機也是 Tokyo 的成員手機，Tokyo 沒有快照；它在 Tokyo 用 S 的快照 ID 下載第 0 塊
- **THEN** 被拒絕，原因是沒有快照

### Requirement: SYNC-110.1 不是成員手機的手機不能上傳和下載快照

IF 快照 API 的請求打的群組沒有把這支手機記成成員手機，或沒有這個群組，THEN the API SHALL 拒絕，原因是不是成員，什麼都不存；這個群組存不存在、有沒有給這支手機的快照、有沒有那個快照 ID 的快照，回應都一模一樣。

#### Scenario: 不是成員手機

- **WHEN** Casey 的手機不是 Brisbane 的成員手機；Taylor 的手機上傳了給它的 S；Casey 的手機問有沒有快照、下載 S 的第 0 塊、上傳另一份快照的第 0 塊、上傳 S 的第 1 塊
- **THEN** 四個請求都被拒絕，原因是不是成員（403）；S 不變

#### Scenario: 分不出群組和快照存不存在

- **WHEN** Casey 的手機不是 Brisbane 的成員手機，Brisbane 有給它的 S，Tokyo 還沒有建立；它對兩個群組各送：問有沒有快照、用 S 的快照 ID 下載第 0 塊、用另一個快照 ID 下載第 0 塊、上傳一份快照的第 0 塊、用 S 的快照 ID 上傳第 1 塊、用鑰匙世代 2 上傳一份快照的第 0 塊
- **THEN** 十二個請求都被拒絕，原因是不是成員；兩個群組得到的回應一模一樣

#### Scenario: 成為成員手機之後

- **WHEN** 接著 Casey 的手機成為 Brisbane 的成員手機，問有沒有快照
- **THEN** 得到 S

### Requirement: SYNC-111.1 收件的手機下載事件的 cursor 到了快照涵蓋的序號時刪除快照

WHEN 成員手機下載一個群組的事件並得到一頁（SYNC-58.1），而請求帶的 cursor 不比這個群組替這支手機存著的快照涵蓋的序號小，the API SHALL 刪除那一份快照和它的每一塊，完整不完整都刪：手機帶的 cursor 表示它已經存好序號到那裡為止的事件，而手機 app 只替這支手機上已經是共同帳本的群組下載事件（SYNC-89.4），所以還沒有這個群組的手機，要先匯入快照才會下載它的事件，這時它用不到這份快照了。cursor 比涵蓋的序號小的下載、被拒絕的下載、別支手機的下載和上傳事件都不刪；這個群組給別支手機的快照和別的群組的快照也不刪。

#### Scenario: cursor 到了涵蓋的序號

- **WHEN** Brisbane 有五個事件，Taylor 的手機上傳了給 Casey 的手機的 S，涵蓋的序號是 3；Casey 的手機從 cursor 2 下載，問有沒有快照，再從 cursor 3 下載，再問一次
- **THEN** 兩次下載都照常得到一頁；第一次問得到 S，第二次被拒絕，原因是沒有快照；資料庫裡找不到 S 任何一塊的內容

#### Scenario: cursor 超過涵蓋的序號

- **WHEN** S 涵蓋的序號是 3，Casey 的手機從 cursor 5 下載
- **THEN** S 被刪除

#### Scenario: 涵蓋的序號是 0

- **WHEN** Brisbane 沒有事件，S 涵蓋的序號是 0；Casey 的手機從 cursor 0 下載
- **THEN** 得到沒有事件的一頁；S 被刪除

#### Scenario: 還不完整的快照

- **WHEN** Taylor 的手機只上傳了 S 的第 0 塊；Casey 的手機從 cursor 0 下載；Taylor 的手機再上傳 S 的第 1 塊
- **THEN** 那一塊被拒絕，原因是沒有快照（SYNC-104.1）

#### Scenario: 不刪的情況

- **WHEN** Brisbane 有五個事件，S 是給 Casey 的手機的，涵蓋的序號是 3；Taylor 的手機從 cursor 5 下載；Casey 的手機從 cursor 6 下載被拒絕（SYNC-59.1），沒有帶 cursor 的下載也被拒絕，再上傳一個事件；Casey 的手機也是 Tokyo 的成員手機，從 cursor 0 下載 Tokyo
- **THEN** Casey 的手機問有沒有快照，仍得到 S

#### Scenario: 別支手機的快照

- **WHEN** Brisbane 存著給 Casey 的手機的 S 和給 Taylor 的手機的 S2，涵蓋的序號都是 0；Casey 的手機從 cursor 0 下載
- **THEN** S 被刪除；Taylor 的手機問有沒有快照，仍得到 S2

### Requirement: SYNC-112.1 快照 API 的請求有不只一個問題時的原因

IF 快照 API 的請求有不只一個會讓它被拒絕的問題，THEN the API SHALL 回報這個順序裡最前面的原因：sharing 對簽名的請求的檢查；寫法上的內容不對（SYNC-103.2）；不是成員（SYNC-110.1）；沒有快照（SYNC-104.1、SYNC-108.2、SYNC-109.1）；和開始了的快照對不上、涵蓋的序號比群組最新的序號大，或下載的編號不比塊數小的內容不對（SYNC-105.1、SYNC-109.1）；鑰匙世代（SYNC-106.1）；快照存滿了（SYNC-107.1）。被 sharing 的檢查以外的原因拒絕的請求，已經通過 sharing 的檢查：它算進這支裝置的請求數（SHARING-37.1），原樣再送一次是重送（SHARING-36.1）。

#### Scenario: 沒簽名或沒註冊

- **WHEN** 上傳一塊、問有沒有快照和下載一塊的請求，沒帶簽名的四個欄位，或由還沒註冊的手機簽名
- **THEN** 六個請求都被拒絕，原因是簽名，資料庫不變

#### Scenario: 寫法先於是不是成員

- **WHEN** Casey 的手機不是 Brisbane 的成員手機，它上傳一塊時內容少了塊數，下載一塊時編號是 `64`
- **THEN** 都被拒絕，原因是內容不對

#### Scenario: 是不是成員先於其他

- **WHEN** Brisbane 的鑰匙世代是 2、沒有事件，Casey 的手機不是成員手機；它用鑰匙世代 1 上傳一份涵蓋的序號是 5 的快照的第 0 塊
- **THEN** 被拒絕，原因是不是成員；Taylor 的手機送同樣的請求時，原因是內容不對

#### Scenario: 沒有快照先於編號不比塊數小

- **WHEN** Taylor 的手機上傳了給 Casey 的手機的 S，共 3 塊；Taylor 的手機自己用 S 的快照 ID 下載編號 5 的一塊，Casey 的手機也下載編號 5
- **THEN** Taylor 的手機被拒絕，原因是沒有快照；Casey 的手機被拒絕，原因是內容不對

#### Scenario: 對不上、涵蓋的序號和鑰匙世代都先於存滿了

- **WHEN** Brisbane 存著的快照剛好是 16,777,216 bytes，其中有 Taylor 的手機給自己的 S2 的第 0 塊，S2 共 2 塊；Brisbane 的鑰匙世代是 1，沒有事件。Taylor 的手機上傳 S2 的第 1 塊，請求帶的塊數卻是 3；再上傳三份給另一支成員手機的快照的第 0 塊：鑰匙世代 2、涵蓋的序號 1 的，鑰匙世代 2、涵蓋的序號 0 的，和鑰匙世代 1、涵蓋的序號 0 的
- **THEN** 四個請求依序被拒絕，原因是內容不對、內容不對、鑰匙世代、快照存滿了

#### Scenario: 被拒絕的請求用掉了 nonce

- **WHEN** Casey 的手機問 Brisbane 有沒有快照，被拒絕，原因是沒有快照，之後同一個請求原樣再送一次
- **THEN** 第二次被拒絕，原因是重送

#### Scenario: 被拒絕的請求算進請求數

- **WHEN** Casey 的手機在 T 註冊，它接著在 T 送的 59 個問 Brisbane 有沒有快照的請求都被拒絕，原因是沒有快照，然後再送一個
- **THEN** 這一個被拒絕，原因是請求太多，要等 60,000 毫秒

### Requirement: SYNC-113.1 同樣的路徑配上別的方法，不是快照 API 的請求

IF 簽名的請求打 `/groups/<群組 ID>/snapshot` 而方法不是 `GET`，或打 `/groups/<群組 ID>/snapshots/<快照 ID>/chunks/<編號>` 而方法不是 `PUT` 或 `GET`，THEN the API SHALL 把它當成路徑沒有路由的請求，回答找不到，不存、不刪，也不回傳任何一塊。`HEAD` 也一樣。

#### Scenario: 別的方法

- **WHEN** S 完整地存著；Casey 的手機對 `/groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8/snapshot` 送 `HEAD`、`DELETE`、`PUT` 和 `POST`，對 S 的第 0 塊的路徑送 `HEAD`、`DELETE`、`POST` 和 `PATCH`；Taylor 的手機對 `/groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8/snapshots/<S 的快照 ID>` 送 `DELETE`
- **THEN** 九個請求都得到找不到（404），不是沒有快照；之後 Casey 的手機問有沒有快照，仍得到 S，三塊的內容不變

### Requirement: SYNC-114.3 快照是這個共同帳本在同一個時刻的全部紀錄

WHEN 手機 app 替一個共同帳本上傳快照，the mobile app SHALL 用同一個時刻的本機資料產生快照的內容，在同一個 SQLite transaction 裡讀出，判定為可以匯入（SYNC-98.7）：兩個格式版本都是 1；群組 ID 是這個群組的 ID；涵蓋的序號是那一刻這支手機在這個共同帳本的 cursor；Uncategorized 的分類 ID 是這個群組的 Uncategorized 的 ID；紀錄是本機資料替這個共同帳本記著的每一筆紀錄，各一筆，帶著每個單位的值和時間戳記，或它的刪除紀錄，以及它建立的時間戳記和它是不是群組變成共同帳本時就有的紀錄，單位還沒到齊的紀錄和被永久刪除的紀錄也在內。邀請不一樣（ADR-0026）：只有連結這個單位到了、沒有被永久刪除，而且到期時間比那一刻校正後的時間晚的邀請在內；已經到期的邀請和被撤回的邀請的刪除紀錄都不在內。只留在這支手機上的東西都不在內：群組的封存、各種順序、成員的使用者 ID、支出的最後修改時間、不套用的事件的紀錄、建立邀請的請求送出之前存下的代號和字串（SHARING-105.1），以及別的共同帳本和個人的資料。同意加入時上傳的快照，紀錄另外帶著那次同意要寫下、這時還不在本機資料裡的紀錄（sharing 的 SHARING-197.1）。

#### Scenario: 每一筆紀錄

- **WHEN** Brisbane 有 Dinner，在 T 變成共同帳本；之後 Casey 的手機上傳了 Lunch，Taylor 的手機把 Brisbane 改名為「Brissie」、把 Blake 移出群組、封存 Shopping、刪除 Other、把 Dinner 移到垃圾桶，同步到沒有待上傳的事件；再上傳快照
- **THEN** 解開快照：涵蓋的序號是 Taylor 的手機的 cursor；Uncategorized 的分類 ID 是 Brisbane 的 Uncategorized 的 ID；紀錄有群組一筆（名稱「Brissie」）、成員三筆（Blake 被移出群組）、分類九筆（Shopping 封存了，Other 只有刪除紀錄）和支出兩筆（Dinner 在垃圾桶裡），沒有別的；Dinner 是群組變成共同帳本時就有的紀錄，建立的時間戳記的毫秒是 T，「在不在垃圾桶裡」的時間戳記是移到垃圾桶的事件的；Lunch 不是那時就有的紀錄，建立的時間戳記是它第一個事件的時間戳記

#### Scenario: 邀請

- **WHEN** Casey 的手機上傳了三個邀請的第一個事件，到期時間依序是 T+604,800,000、T+604,800,000 和 T+30000，又上傳了永久刪除第二個邀請的事件；Taylor 的手機在校正後的時間 T+60000 同步之後上傳快照
- **THEN** 快照的紀錄裡，邀請只有第一個那一筆，帶著它的字串、到期時間和連結的時間戳記，沒有刪除紀錄；解開的快照裡找不到另外兩個邀請的代號

#### Scenario: 到期看的是校正後的時間

- **WHEN** Casey 的手機上傳了兩個邀請的第一個事件，到期時間是 T+604,800,000 和 T+1,800,000；Taylor 的手機的時鐘是 T+60000，API 的時間比它快一小時；Taylor 的手機同步之後上傳快照
- **THEN** 快照的紀錄裡，邀請只有第一個那一筆：第二個照手機的時鐘還沒到期，照校正後的時間 T+3,660,000 已經到期，解開的快照裡找不到它的代號

#### Scenario: 單位還沒到齊的紀錄

- **WHEN** Casey 的手機上傳了一個只改一筆 Taylor 的手機沒有的支出的標題為「Brunch」的事件；Taylor 的手機同步之後上傳快照
- **THEN** 快照裡有這筆支出，只有標題一個單位

#### Scenario: 涵蓋的序號是 cursor

- **WHEN** Taylor 的手機新增 Dinner 之後同步一次，上傳之後的下載沒有得到回應（SYNC-160.2）：Dinner 的事件在 API 上的序號是 1，手機的 cursor 仍是 0；再上傳快照
- **THEN** 快照涵蓋的序號是 0，紀錄裡有 Dinner

#### Scenario: 只留在手機上的東西

- **WHEN** Taylor 的手機封存了 Brisbane，有個人支出「Zanzibar ferry」，Tokyo 也是共同帳本、有支出「Sushi」；有一個不套用的事件的紀錄，內容裡有「Hacked」；再替 Brisbane 上傳快照
- **THEN** 解開的快照裡找不到「Zanzibar」、「Sushi」、「Hacked」、Tokyo 的群組 ID 和 Taylor 的使用者 ID；它剛好是 SYNC-98.7 的欄位，沒有封存和順序

### Requirement: SYNC-115.1 有待上傳的事件時不上傳快照

IF 要上傳快照的共同帳本有待上傳的事件，THEN the mobile app SHALL 不產生快照，不發出請求，回報有待上傳的事件：這些事件的時間戳記還可能換掉（SYNC-85.1）。別的共同帳本待上傳的事件不算。群組在這支手機上不是共同帳本時丟出錯誤。不能上傳的情況不只一種時，依這個順序看最前面的那一種：不是共同帳本、有待上傳的事件、沒有群組鑰匙、快照太大（SYNC-120.1）。

#### Scenario: 有待上傳的事件

- **WHEN** 沒有網路時 Taylor 的手機在 Brisbane 新增 Dinner；網路恢復之後，不同步就上傳快照
- **THEN** 回報有待上傳的事件，API 沒有收到請求；同步之後再上傳快照，就上傳好了

#### Scenario: 別的共同帳本的事件

- **WHEN** Tokyo 也是共同帳本，有一個待上傳的事件；Brisbane 沒有；替 Brisbane 上傳快照
- **THEN** 上傳好了

#### Scenario: 不是共同帳本的群組

- **WHEN** 替不是共同帳本的 Tokyo 上傳快照
- **THEN** 丟出錯誤，API 沒有收到請求

#### Scenario: 不只一種情況

- **WHEN** Taylor 的手機沒有 Brisbane 的群組鑰匙，Brisbane 又有待上傳的事件
- **THEN** 回報有待上傳的事件，不是沒有鑰匙

### Requirement: SYNC-116.1 快照切成分塊，每一塊用群組鑰匙加密

WHEN 手機 app 上傳快照，the mobile app SHALL 把快照的內容寫成 JSON（`JSON.stringify`，沒有多餘的空白）的 UTF-8 編碼，從頭每 262,103 bytes 切成一段，最後一段是剩下的，每一段各自加密成一塊的內容（SHARING-1.1），所以一塊最多 262,144 bytes，塊數是段數：鑰匙是這個共同帳本這支手機的鑰匙世代（SYNC-94.1）的群組鑰匙；nonce 是 `expo-crypto` 的 `getRandomValues` 或 `getRandomBytesAsync` 給的 24 bytes，每一塊各一個；附加資料是七行 ASCII 文字以換行（`0x0a`）相連、最後一行後面沒有換行的 bytes，依序是 `shared-expense/snapshot/v1`、群組 ID、快照 ID、上傳這份快照的裝置 ID，也就是這支手機的裝置身分的裝置 ID（sharing），以及鑰匙世代、這一塊的編號和塊數的十進位寫法。快照 ID 是新的小寫第 4 版 UUID，每次上傳快照各一個。快照的內容只以密文離開手機。

#### Scenario: 一塊

- **WHEN** Brisbane 有 Dinner，Taylor 的手機上傳快照
- **THEN** API 存著一份共 1 塊的快照；用 Brisbane 鑰匙世代 1 的群組鑰匙，和 `shared-expense/snapshot/v1`、Brisbane 的群組 ID、這份快照的快照 ID、A、`1`、`0`、`1` 這七行附加資料解開那一塊，得到的就是快照內容的 JSON；那一塊的 bytes 數是這段 JSON 的 bytes 數加 41

#### Scenario: 好幾塊

- **WHEN** Brisbane 變成共同帳本之前就有 12 筆標題各 60,000 個字元的支出，Taylor 的手機上傳快照
- **THEN** API 存著的快照共 3 塊，前兩塊各 262,144 bytes；三塊各用自己的編號 `0`、`1`、`2` 和塊數 `3` 的附加資料解開，依編號接起來，就是快照內容的 JSON 的 UTF-8 編碼，一個 byte 都不差

#### Scenario: 附加資料差一項就解不開

- **WHEN** 解開第 0 塊時，附加資料的群組 ID 換成 Tokyo 的、快照 ID 換成另一個、裝置 ID 換成 B、鑰匙世代換成 `2`、編號換成 `1`、塊數換成 `4`，或最後多一個換行
- **THEN** 都解不開

#### Scenario: 每一塊各一個 nonce

- **WHEN** Taylor 的手機上傳一份 3 塊的快照，再上傳一次
- **THEN** 兩份快照的快照 ID 不同，都是小寫的第 4 版 UUID；六塊的 nonce 都不同，都是 `expo-crypto` 的 `getRandomValues` 或 `getRandomBytesAsync` 給的，沒有用到 `getRandomBytes`

#### Scenario: 這支手機的鑰匙世代

- **WHEN** API 上 Brisbane 的鑰匙世代是 2，替 Taylor 的手機存下了鑰匙世代 2 的群組鑰匙，它也還有鑰匙世代 1 的；上傳快照
- **THEN** 請求帶的鑰匙世代是 2；分塊用鑰匙世代 2 的鑰匙和第五行是 `2` 的附加資料解得開，用鑰匙世代 1 的解不開

#### Scenario: 內容只以密文離開手機

- **WHEN** Brisbane 有標題是「Zanzibar ferry」、備註是「Stone Town pier」的支出，Taylor 的手機上傳快照
- **THEN** 在手機送出的每個請求的網址、標頭和內容裡，和 API 的資料庫裡，都找不到「Zanzibar」和「Stone Town」，不論是原文、十六進位還是 Base64

### Requirement: SYNC-117.1 分塊依編號一塊一塊上傳

WHEN 手機 app 上傳快照，the mobile app SHALL 從第 0 塊起依編號一次上傳一塊，每個請求帶著收件的裝置 ID、鑰匙世代、涵蓋的序號、塊數和這一塊的內容，前一塊得到 API 確認才送下一塊；每一塊都得到確認之後，回報上傳好了，連同這份快照的快照 ID 和涵蓋的序號。API 確認一塊，是它回答存好了，回應帶著這份快照的快照 ID 和這一塊的編號。上傳快照不改本機資料。

#### Scenario: 三塊

- **WHEN** Taylor 的手機的 cursor 是 5，替新手機上傳一份 3 塊的快照
- **THEN** API 依序收到第 0、1、2 塊的請求，沒有同時在進行的，每個都帶著 C、鑰匙世代 1、涵蓋的序號 5 和塊數 3；手機回報上傳好了，連同快照 ID 和涵蓋的序號 5；新手機問 API 有沒有快照，得到這一份

#### Scenario: 不改本機資料

- **WHEN** Taylor 的手機上傳快照
- **THEN** 它的本機資料和上傳之前一樣

### Requirement: SYNC-118.2 上傳沒有做完時不再送，之後重新產生

IF 上傳快照時，有一塊的請求沒有得到回應，API 的回應不是對這一塊的確認（SYNC-117.1），或 API 拒絕了它，而且不是 SYNC-119.1 的情況，也不是 SYNC-377.1 要再送這一塊的回應，THEN the mobile app SHALL 不再送這份快照剩下的分塊，不改本機資料，並回報沒有上傳好：API 拒絕的原因是快照存滿了時回報快照存滿了，其他都回報失敗；狀態碼是 500 到 599 的回應，要到 SYNC-377.1 的兩次再送都用完了才是這樣。之後再上傳快照，是用那時的本機資料重新產生一份，用新的快照 ID 從第 0 塊上傳，它換掉 API 上原本那一份（SYNC-101.1）。API 只把完整的快照交給收件的手機（SYNC-108.2），所以少了分塊的那一份不會交出去；最後一塊存下了、回應卻沒有送到手機時，API 上那一份是完整的，手機仍回報失敗。

#### Scenario: 沒有網路

- **WHEN** 沒有網路時 Taylor 的手機上傳快照
- **THEN** 回報失敗，本機資料不變

#### Scenario: 上傳到一半

- **WHEN** Taylor 的手機上傳一份 3 塊的快照，第 1 塊的請求沒有得到回應
- **THEN** 回報失敗；API 沒有收到第 2 塊的請求；新手機問 API 有沒有快照，被拒絕，原因是沒有快照。之後 Taylor 的手機再上傳快照：API 收到的第 0 塊帶著另一個快照 ID，回報上傳好了，新手機得到的是這一份

#### Scenario: 回應丟了

- **WHEN** 第 2 塊的請求存下了，回應在路上丟了
- **THEN** 回報失敗，不是上傳好了；API 上那一份是完整的，新手機問得到它。Taylor 的手機再上傳快照之後，新手機問到的是新的那一份

#### Scenario: 回應不是確認

- **WHEN** API 對第 0 塊的請求回應狀態碼 200 和 `{}`、帶著另一個快照 ID 的存好了、帶著編號 1 的存好了，或 `not json`；或回應狀態碼 499 和空的內容
- **THEN** 都回報失敗，沒有送第 1 塊，第 0 塊也沒有再送

#### Scenario: 被 API 拒絕

- **WHEN** API 拒絕第 0 塊的請求，原因是不是成員；或原因是沒有快照；或拒絕第 1 塊，原因是快照存滿了
- **THEN** 前兩種回報失敗，第三種回報快照存滿了；都沒有再送別的分塊

#### Scenario: 等不到回應

- **WHEN** API 一直沒有回答第 0 塊的請求
- **THEN** 60 秒之後手機回報失敗（SYNC-97.1）

### Requirement: SYNC-119.1 第 0 塊因為鑰匙世代被拒絕時用那個世代重新加密

IF API 因為鑰匙世代拒絕一份快照的第 0 塊，而這支手機有 API 說的那個世代的群組鑰匙，THEN the mobile app SHALL 用那個世代把同一份快照的內容重新加密，換一個快照 ID，從第 0 塊再上傳一次；這一次再因為鑰匙世代被拒絕，或這支手機沒有那個世代的群組鑰匙，就照 SYNC-118.2 回報失敗。這支手機記著的鑰匙世代不因此改變（SYNC-94.1）。

#### Scenario: 有那個世代的鑰匙

- **WHEN** API 上 Brisbane 的鑰匙世代是 2；Taylor 的手機記著的鑰匙世代是 1，secure store 裡有鑰匙世代 1 和 2 的群組鑰匙；它上傳快照
- **THEN** API 依序收到兩個第 0 塊的請求，鑰匙世代是 1 和 2，快照 ID 不同；手機回報上傳好了；API 存著的快照的鑰匙世代是 2，用鑰匙世代 2 的鑰匙和第五行是 `2` 的附加資料解得開

#### Scenario: 沒有那個世代的鑰匙

- **WHEN** API 上 Brisbane 的鑰匙世代是 2；Taylor 的手機只有鑰匙世代 1 的群組鑰匙，上傳快照
- **THEN** API 只收到一個請求；手機回報失敗

#### Scenario: 再被拒絕

- **WHEN** API 對兩個第 0 塊的請求都回答原因是鑰匙世代的拒絕，先說 2，再說 3；Taylor 的手機有鑰匙世代 1、2、3 的群組鑰匙
- **THEN** API 只收到這兩個請求；手機回報失敗

### Requirement: SYNC-120.1 沒有群組鑰匙或快照太大時不上傳

IF 這支手機沒有這個共同帳本它的鑰匙世代的群組鑰匙，或讀 secure store 時它回報錯誤，THEN the mobile app SHALL 不發出請求，回報沒有鑰匙；已經上傳了幾塊之後才讀不了時，不再發出請求，也回報沒有鑰匙，這份快照不續傳（SYNC-118.2）；IF 快照會切成超過 64 塊，THEN the mobile app SHALL 不發出請求，回報快照太大。

#### Scenario: 沒有鑰匙

- **WHEN** Taylor 的手機的 secure store 裡沒有 Brisbane 的群組鑰匙，或讀 secure store 時它回報錯誤；上傳快照
- **THEN** 回報沒有鑰匙，API 沒有收到請求

#### Scenario: 上傳到一半讀不了 secure store

- **WHEN** 一份三塊的快照，API 回答了第 0 塊的上傳之後，讀 secure store 開始回報錯誤
- **THEN** 回報沒有鑰匙，API 只收到第 0 塊；secure store 讀得了之後再上傳，是另一個快照 ID，三塊都上傳了

#### Scenario: 快照太大

- **WHEN** Brisbane 變成共同帳本之前就有 285 筆標題各 60,000 個字元的支出，快照內容的 JSON 超過 16,774,592 bytes，至少要 65 塊；Taylor 的手機上傳快照
- **THEN** 回報快照太大，API 沒有收到請求；這時讀不了 secure store 的話，回報的是沒有鑰匙（SYNC-115.1）

### Requirement: SYNC-121.1 問到快照之後一塊一塊下載並解開

WHEN 手機 app 替一個群組匯入快照，the mobile app SHALL 先問 API 這個群組有沒有給這支手機的快照，再用回應的快照 ID 從第 0 塊起依編號一次下載一塊，到回應說的塊數為止；每一塊用回應說的鑰匙世代的群組鑰匙（SYNC-66.1）解開，附加資料是 SYNC-116.1 的七行，其中的快照 ID、裝置 ID、鑰匙世代和塊數是 API 的回應說的快照 ID、上傳的裝置 ID、鑰匙世代和塊數，編號是下載這一塊用的編號；解開的各段依編號接起來，是快照內容的 JSON 的 UTF-8 編碼。每一塊都下載、解開，整份也判定過（SYNC-98.7）之前，不寫本機資料。

#### Scenario: 三塊

- **WHEN** Brisbane 變成共同帳本之前就有 12 筆標題各 60,000 個字元的支出，Taylor 的手機上傳了它的快照，共 3 塊；新手機匯入快照
- **THEN** API 依序收到新手機問有沒有快照的請求，和下載第 0、1、2 塊的請求，沒有同時在進行的；新手機回報匯入好了，它的 Brisbane 有那 12 筆支出，標題一字不差

#### Scenario: 用回應說的鑰匙世代

- **WHEN** 快照的鑰匙世代是 2；新手機的 secure store 裡有 Brisbane 鑰匙世代 1 和 2 的群組鑰匙
- **THEN** 匯入好了

#### Scenario: 別支手機上傳的分塊接不上

- **WHEN** API 回答的快照裡，第 1 塊是用同一把鑰匙、編號 `0` 的附加資料加密的；或是 Casey 的手機加密的，附加資料的裝置 ID 是 B，而回應說上傳的裝置 ID 是 A
- **THEN** 那一塊解不開：照 SYNC-123.1 不匯入

### Requirement: SYNC-122.2 沒有快照、沒有鑰匙或下載沒有做完時不寫本機資料

IF 手機 app 匯入快照時，API 回答沒有快照，THEN the mobile app SHALL 回報沒有快照；IF 這支手機沒有回應說的那個鑰匙世代的群組鑰匙，或讀 secure store 時它回報錯誤，THEN the mobile app SHALL 不下載分塊，回報沒有鑰匙：讀不了的是群組鑰匙時是這樣，連這支手機的 seed 都讀不了、問有沒有快照的請求也沒有發出時（SHARING-30.1）也是；IF 任何一個請求沒有得到回應、被 API 用別的原因拒絕，或回應不是 SYNC-100.1 判定的那一種回應，而且不是 SYNC-377.1 要再送這一塊的回應，THEN the mobile app SHALL 不再下載，回報失敗；下載一塊的請求得到狀態碼是 500 到 599 的回應時，要到 SYNC-377.1 的兩次再送都用完了才是這樣，問有沒有快照的請求得到這樣的回應時不再送，馬上是這樣。這幾種都不寫本機資料，下載到的分塊不留在手機上；之後再匯入是從頭再問、再下載。

#### Scenario: 沒有快照

- **WHEN** API 上 Brisbane 沒有給新手機的快照；新手機匯入快照
- **THEN** 回報沒有快照，本機資料不變

#### Scenario: 沒有鑰匙

- **WHEN** 新手機的 secure store 裡沒有 Brisbane 的群組鑰匙，或只有鑰匙世代 2 的而快照的鑰匙世代是 1
- **THEN** 回報沒有鑰匙；API 只收到問有沒有快照的請求；本機資料不變。之後 secure store 裡有了那把鑰匙，再匯入就匯入好了

#### Scenario: secure store 一時讀不了

- **WHEN** 新手機的 secure store 裡有那把鑰匙。它匯入快照，API 回答了問有沒有快照的請求之後，讀 secure store 開始回報錯誤；它再匯入一次，這時仍讀不了
- **THEN** 兩次都回報沒有鑰匙，本機資料不變；第一次 API 只收到問有沒有快照的請求，第二次什麼請求都沒有收到。之後讀得到了，再匯入就匯入好了

#### Scenario: 問的請求沒有回應

- **WHEN** 新手機匯入時，問有沒有快照的請求沒有得到回應
- **THEN** 回報失敗，沒有下載任何一塊，本機資料和匯入之前一樣；之後再匯入，回報匯入好了

#### Scenario: 下載到一半

- **WHEN** Taylor 的手機上傳了一份 3 塊的快照；新手機匯入時，下載第 1 塊的請求沒有得到回應
- **THEN** 回報失敗；新手機的本機資料和匯入之前一樣，沒有 Brisbane，手機上的檔案裡找不到下載到的第 0 塊，也找不到它解開的內容；API 上那份快照還在。之後再匯入：API 又收到問有沒有快照和下載第 0、1、2 塊的請求，新手機回報匯入好了

#### Scenario: 下載到一半時快照被換掉

- **WHEN** 新手機下載了第 0 塊之後，Taylor 的手機上傳了另一份給它的快照，新手機下載第 1 塊被拒絕，原因是沒有快照
- **THEN** 回報失敗，本機資料不變；再匯入，得到的是新的那一份

#### Scenario: 回應不是那一種回應

- **WHEN** API 對問有沒有快照的請求回應狀態碼 200 和 `{}`、塊數是 65 的回應，或 `not json`，或回應 500；或對下載一塊的請求回應狀態碼 200 和 `{}`，或回應狀態碼 499 和空的內容
- **THEN** 都回報失敗，本機資料不變；每個請求 API 都只收到一次

#### Scenario: 不是成員手機

- **WHEN** 新手機不是 Brisbane 的成員手機，匯入快照
- **THEN** 回報失敗，本機資料不變

#### Scenario: 等不到回應

- **WHEN** API 一直沒有回答下載第 0 塊的請求
- **THEN** 60 秒之後新手機回報失敗（SYNC-97.1），本機資料不變

### Requirement: SYNC-377.1 快照的一塊得到 5xx 的回應時，等 2 秒、再等 5 秒，各再送一次

IF 上傳快照的一塊（SYNC-117.1）或下載快照的一塊（SYNC-121.1）時，API 對這個請求的回應的狀態碼是 500 到 599，不論內容是什麼，THEN the mobile app SHALL 等 2,000 毫秒，把同一塊的請求再送一次；再送的那一次的回應的狀態碼又是 500 到 599 時，等 5,000 毫秒，再送一次；同一塊最多這樣再送兩次，每一塊各自算。再送的是同一個請求：方法、路徑和內容都和第一次一樣，所以是同一份快照的同一塊、同樣的密文，用送出當下校正後的時間和新的請求 nonce 重新簽名（sharing 的 SHARING-25.1）；等的時候不送這份快照的任何請求，不改本機資料，所以 app 在這時被結束的話沒有東西留下，之後照 SYNC-118.2 或 SYNC-122.2 重新來。再送的那一次得到別的結果時，照那個結果做，和第一次就得到它一樣：API 確認了這一塊或交出這一塊的內容，就接著送下一塊；它因為時鐘或請求太多被拒絕，照 sharing 的 SHARING-27.2 和 SHARING-28.1 校正或等過之後再送，那一次不算在這兩次裡，只有替同意或接手的申請上傳的快照（sharing 的 SHARING-197.1）的一塊因為時鐘被拒絕時不再送這一塊，照 sharing 的 SHARING-395.1；它沒有得到回應（等不到回應的照 SYNC-97.1，每一次送出各自算 60 秒，等的 2,000 和 5,000 毫秒不算在內）、被 API 拒絕，或回應不是要的那一種，照 SYNC-118.2 或 SYNC-122.2，不再等也不再送，再送的第 0 塊因為鑰匙世代被拒絕時照 SYNC-119.1。第二次再送的回應的狀態碼還是 500 到 599 時，上傳照 SYNC-118.2 回報失敗，下載照 SYNC-122.2 回報失敗。問有沒有快照的請求不是一塊，不這樣再送（SYNC-122.2）；同步的下載和上傳事件、sharing 的請求也都不這樣再送。

#### Scenario: 上傳的一塊得到一次 503

- **WHEN** Taylor 的手機在 T+60000 替新手機上傳一份 3 塊的快照，API 對第 1 塊的請求回應 503 和空的內容，之後照常回答
- **THEN** 到 T+61,999 為止 API 沒有再收到這份快照的請求；在 T+62,000 收到第 1 塊的請求，路徑和內容和第一次的一模一樣，請求時間是 T+62,000，nonce 不同；API 回答存好了之後手機接著上傳第 2 塊，回報上傳好了，新手機問到的是這一份

#### Scenario: 兩次 5xx 之後存好了

- **WHEN** API 對第 1 塊的請求先回應 503，對再送的那一次回應 500，之後照常回答
- **THEN** 第 1 塊的請求 API 一共收到三次，在 T+60,000、T+62,000 和 T+67,000，T+66,999 時還只有兩次；手機回報上傳好了

#### Scenario: 三次都是 5xx

- **WHEN** API 對第 1 塊的請求和兩次再送都回應 503
- **THEN** 第三個回應到了之後手機回報失敗，沒有送第 2 塊；再過 60 秒，API 也沒有再收到這份快照的請求；新手機問 API 有沒有快照，被拒絕，原因是沒有快照。之後再上傳，是另一個快照 ID，從第 0 塊（SYNC-118.2）

#### Scenario: 每一塊各自算

- **WHEN** 一份 3 塊的快照，API 對第 0 塊的請求回應 502 一次，對第 1 塊的請求回應 503 兩次，對第 2 塊的請求回應 504 一次，其餘照常回答
- **THEN** API 依序收到第 0、0、1、1、1、2、2 塊的請求；手機回報上傳好了

#### Scenario: 哪些狀態碼

- **WHEN** API 對第 0 塊的請求回應 500、502、503、504 或 599，內容是空的、`oops` 或 `{"error":"snapshots-full"}`；或回應 499
- **THEN** 前五種都在 2,000 毫秒之後再送第 0 塊，不論內容；499 不再送，手機馬上回報失敗（SYNC-118.2）

#### Scenario: 下載的一塊得到 503

- **WHEN** Taylor 的手機上傳了一份 3 塊的快照；新手機在 T+60000 匯入時，API 對下載第 1 塊的請求回應 503 一次；或先回應 503，對再送的那一次回應 500
- **THEN** 第一種，API 在 T+62,000 再收到下載第 1 塊的請求，T+61,999 時還沒有；第二種，在 T+62,000 和 T+67,000 各再收到一次。兩種之後都接著下載第 2 塊，新手機回報匯入好了，API 只收到一個問有沒有快照的請求

#### Scenario: 下載三次都是 5xx

- **WHEN** API 對下載第 1 塊的請求和兩次再送都回應 503
- **THEN** 新手機回報失敗，沒有下載第 2 塊，本機資料和匯入之前一樣；之後再匯入：API 又收到問有沒有快照和下載第 0、1、2 塊的請求，新手機回報匯入好了

#### Scenario: 問有沒有快照的請求

- **WHEN** API 對問有沒有快照的請求回應 503
- **THEN** 新手機馬上回報失敗；再過 10 秒，API 仍只收到那一個請求

#### Scenario: 等的時候

- **WHEN** API 對上傳第 1 塊的請求回應 503，這時是等的第 1,000 毫秒；或對下載第 1 塊的請求回應 503，這時是等的第 1,000 毫秒
- **THEN** 上傳或下載還沒有結束；那支手機的本機資料和開始之前一樣

#### Scenario: 再送的那一次沒有得到回應

- **WHEN** API 對上傳第 1 塊的請求回應 503，再送的那一次沒有得到回應；或再送的那一次一直沒有回答
- **THEN** 第一種，手機馬上回報失敗，沒有第三次；第二種，再送之後 59,999 毫秒時還沒有結束，60,000 毫秒時回報失敗（SYNC-97.1）。兩種都沒有送第 2 塊

#### Scenario: 再送的那一次被拒絕

- **WHEN** API 對上傳第 1 塊的請求回應 503，拒絕再送的那一次，原因是快照存滿了；或對下載第 1 塊的請求回應 503，拒絕再送的那一次，原因是沒有快照
- **THEN** 上傳回報快照存滿了，下載回報失敗；都沒有第三次

#### Scenario: 再送的那一次因為請求太多被拒絕

- **WHEN** API 對上傳第 1 塊的請求回應 503；再送的那一次在 T+62,000 因為請求太多被拒絕，說要等 3,000 毫秒
- **THEN** 手機在 T+65,000 再送第 1 塊，T+64,999 時還沒有；API 回答存好了，手機接著上傳第 2 塊，回報上傳好了

#### Scenario: 因為請求太多再送的那一次不算在兩次裡

- **WHEN** API 對上傳第 1 塊的請求回應 503；再送的那一次在 T+62,000 因為請求太多被拒絕，說要等 1,000 毫秒；等過之後在 T+63,000 送的那一次又得到 503
- **THEN** 手機再等 5,000 毫秒，在 T+68,000 再送第 1 塊，T+67,999 時還沒有；API 回答存好了，手機接著上傳第 2 塊，回報上傳好了

#### Scenario: 再送的那一次因為時鐘被拒絕

- **WHEN** API 對上傳第 1 塊的請求回應 503；這時 API 的時間變成比手機的時鐘快一小時，再送的那一次因為時鐘被拒絕
- **THEN** 手機把時間差改成 3,600,000，馬上用校正後的時間再送第 1 塊；API 回答存好了，手機接著上傳第 2 塊，回報上傳好了

#### Scenario: 替同意上傳的快照

- **WHEN** 再送的那一塊是替同意或接手的申請上傳的快照的，它因為時鐘被拒絕
- **THEN** 這一塊不再送，照 sharing 的 SHARING-395.1 重做

### Requirement: SYNC-123.1 用不了的快照不匯入

IF 下載的快照有一塊解不開（SHARING-3.1），接起來的不是 UTF-8 的 JSON，內容被判定為不能匯入（SYNC-98.7），或它的群組 ID 不是這個群組的 ID，THEN the mobile app SHALL 不寫本機資料，回報這份快照用不了；IF 有一塊的密文是這支手機不認得的格式版本（SHARING-4.2），或內容被判定為不認得格式版本，THEN the mobile app SHALL 不寫本機資料，回報要更新 app。

#### Scenario: 解不開

- **WHEN** API 上給新手機的快照，有一塊的最後一個 byte 被改掉、是用另一把鑰匙加密的，或加密時附加資料的塊數是別的數字
- **THEN** 回報這份快照用不了，新手機的本機資料不變，沒有 Brisbane

#### Scenario: 不是 JSON

- **WHEN** 快照解開之後是 `hello`，或是不是 UTF-8 的兩個 bytes `fffe`
- **THEN** 回報這份快照用不了

#### Scenario: 不能匯入的內容

- **WHEN** 快照的內容少了群組的紀錄；其中一筆支出的分攤加起來不等於金額；或 Uncategorized 的分類 ID 指的分類名稱是「Other」
- **THEN** 回報這份快照用不了，快照的紀錄一筆都沒有匯入

#### Scenario: 別的群組的快照

- **WHEN** 新手機也是 Tokyo 的成員手機，有 Tokyo 的群組鑰匙；API 上 Tokyo 給它的快照，內容的群組 ID 是 Brisbane 的
- **THEN** 回報這份快照用不了

#### Scenario: 不認得的格式版本

- **WHEN** 快照第 0 塊的內容的第一個 byte 是 `02`；或快照的內容的格式版本是 2；或它涵蓋的事件裡最大的事件格式版本是 2
- **THEN** 都回報要更新 app，本機資料不變

### Requirement: SYNC-124.2 快照在一個 transaction 裡匯入

WHEN 手機 app 匯入一份可以匯入的快照，the mobile app SHALL 在同一個 SQLite transaction 裡把它的每筆紀錄併進本機資料替這個共同帳本記著的同一筆紀錄（SYNC-99.1、SYNC-128.3），並存下：每筆紀錄合併後的單位、時間戳記、刪除紀錄、建立的時間戳記和它是不是群組變成共同帳本時就有的紀錄；合併的結果，寫進支出、分類、群組和成員的資料（SYNC-125.4、SYNC-127.3）；這個共同帳本的邀請，和套用事件時一樣（SYNC-81.1）：合併之後連結這個單位到了、沒有被永久刪除的邀請，存著它的代號、`#` 後面的字串和到期時間，被永久刪除的不存著，這支手機原本存著、快照裡沒有的邀請不變；這支手機在這個共同帳本的 cursor，是快照涵蓋的序號和原本的 cursor 裡比較大的那一個；這支手機在這個共同帳本的鑰匙世代，是快照的鑰匙世代和原本的裡比較大的那一個；手機看過的最新時間戳記，是原本看過的和快照裡每個時間戳記之中最晚的那一個。其中任何一筆存不進去，或 app 在存好之前被結束，本機資料就和匯入之前一樣；存好之後回報匯入好了，重新啟動 app 之後都還在。紀錄在快照裡的順序不影響結果。

#### Scenario: 快照裡的邀請

- **WHEN** Taylor 的手機的 Brisbane 有一個還沒到期的邀請，替新手機上傳快照；新手機匯入
- **THEN** 新手機存著 Brisbane 的這個邀請，代號、字串和到期時間都和 Taylor 的手機上的一樣；重新啟動 app 之後還在；新手機自己的快照裡，這筆邀請和 Taylor 的手機的快照裡的一模一樣

#### Scenario: 這支手機知道已經被撤回的邀請

- **WHEN** Casey 的手機已經有 Brisbane，套用過一個邀請的第一個事件和永久刪除它的事件；API 上給它的快照裡還有這個邀請
- **THEN** 匯入好了；Casey 的手機沒有存著 Brisbane 的邀請，它自己的快照裡也沒有這個邀請

#### Scenario: 快照裡沒有的邀請

- **WHEN** Casey 的手機已經有 Brisbane，存著一個還沒到期的邀請；API 上給它的快照裡沒有邀請
- **THEN** 匯入好了；Casey 的手機仍存著這個邀請

#### Scenario: 存到一半失敗

- **WHEN** 新手機匯入快照時，不論哪一筆寫入失敗
- **THEN** 新手機的本機資料和匯入之前一樣，沒有 Brisbane，個人資料不變；恢復之後再匯入，回報匯入好了，Brisbane 的每筆紀錄只有一份

#### Scenario: cursor

- **WHEN** 快照涵蓋的序號是 5；新手機匯入之後同步，再重新啟動 app，再同步
- **THEN** 兩次同步的下載都是 after=5；重新啟動之後 Brisbane 仍和 Taylor 的手機上的一樣

#### Scenario: 鑰匙世代

- **WHEN** API 上 Brisbane 的鑰匙世代是 2，快照的鑰匙世代是 2；新手機的 secure store 裡有鑰匙世代 2 的群組鑰匙；它匯入之後在 Brisbane 新增 Coffee，同步
- **THEN** 上傳的請求只有一個，鑰匙世代是 2

#### Scenario: 看過的最新時間戳記

- **WHEN** 快照裡最晚的時間戳記是 `T+360000/0/B`；新手機的時鐘是 T+60000，匯入之後在 Brisbane 新增 Coffee
- **THEN** Coffee 的事件的時間戳記是 `T+360000/1/C`

#### Scenario: 原本的鑰匙世代和看過的時間戳記比較大

- **WHEN** Taylor 的手機在鑰匙世代 1 時替 Casey 的手機上傳了快照；之後 API 上 Brisbane 的鑰匙世代是 2，替 Casey 的手機存下了鑰匙世代 2 的群組鑰匙；Casey 的手機的時鐘是 T+300000 時把 Dinner 的標題改成「Supper」，再把時鐘調回 T+60000，匯入快照，然後新增 Coffee，同步
- **THEN** Coffee 的事件的時間戳記是 `T+300000/1/B`；上傳的請求只有一個，鑰匙世代是 2

#### Scenario: 紀錄的順序

- **WHEN** 同一份快照的紀錄倒過來排，支出排在它的分類和成員前面，由另一支新手機匯入
- **THEN** 兩支新手機的 Brisbane 一模一樣

### Requirement: SYNC-125.4 原本沒有這個群組的手機匯入之後有了這個共同帳本

WHEN 匯入快照的手機原本沒有這個群組，the mobile app SHALL 讓這個群組成為這支手機上的共同帳本，它的資料是快照合併的結果，和套用事件得到的一樣：這支手機在這個共同帳本的裝置 ID 是它的裝置身分的裝置 ID；群組的名稱是合併的結果，沒有封存，排在這支手機的群組的最後；兩個單位到齊的成員是成員或前成員，依 SYNC-37.1 排列，使用者 ID 照快照帶來的名冊（SYNC-251.2），名冊裡沒有紀錄代表的成員沒有使用者 ID；三個單位到齊的分類是這個群組的分類，依 SYNC-42.1 排列，快照說的那一筆是這個群組的 Uncategorized；六個單位到齊的支出是這個群組的支出，分類照 SYNC-41.1，在垃圾桶裡的在垃圾桶裡，它存著的店家是店家這個單位的值，沒有這個單位或值是沒有店家時沒有店家（SYNC-390.3），只有重新加入時副本裡還沒送出的店家照 sharing 的 SHARING-289.6 留下；單位還沒到齊的紀錄和被永久刪除的紀錄不出現在任何畫面。同一天的支出，建立的時間戳記比較晚的算是後新增的（LEDGER-28.1）；垃圾桶裡的支出，「在不在垃圾桶裡」的時間戳記比較晚的算是後移入的（LEDGER-77.4、LEDGER-241.2），都排在這支手機原本在垃圾桶裡的支出之後移入；支出的最後修改時間（LEDGER-120.1）是它的單位裡最晚的時間戳記的毫秒，有店家這個單位時它的時間戳記也算；金額那一組的時間戳記照算，不管寫下它的那次修改換的是不是只有分法，因為快照只帶合併的結果。這支手機的個人資料和別的群組都不變。

#### Scenario: 新手機有了 Brisbane

- **WHEN** Taylor 的手機的 Brisbane 改名為「Brissie」，Blake 被移出群組，之後加入了 Dana；有分類 Flights，Shopping 封存了，Other 被刪除了；有 Dinner、Lunch 和垃圾桶裡的 Taxi；新手機有個人支出 Coffee run 和自己的群組 Osaka，匯入快照
- **THEN** 新手機的群組依序是 Osaka、Brissie，Brissie 沒有封存；成員依序是 Taylor、Casey、Dana，前成員是 Blake，都沒有使用者 ID；分類和 Taylor 的手機上一樣，順序也一樣，Shopping 封存了，沒有 Other；支出是 Dinner、Lunch 和垃圾桶裡的 Taxi，每個單位都和 Taylor 的手機上一樣；Coffee run 和 Osaka 都和匯入之前一樣

#### Scenario: Uncategorized

- **WHEN** 快照裡有一筆支出的分類是被永久刪除的 Other；新手機匯入之後，套用一個分類是群組沒有的分類的支出的第一個事件
- **THEN** 兩筆支出存的分類都是 Brisbane 的 Uncategorized，ID 和 Taylor 的手機上的一樣（SYNC-41.1）

#### Scenario: 還沒到齊和被永久刪除的紀錄

- **WHEN** 快照裡有只有標題一個單位的支出 Brunch、只有名稱的成員 Evan，和被永久刪除的支出 Fuel；新手機匯入之後，套用 Brunch 另外五個單位的事件、把 Evan 改成沒有被移出群組的事件，和 Fuel 的第一個事件
- **THEN** 匯入之後三筆都不出現；套用之後 Brunch 和 Evan 出現了，Fuel 仍不出現

#### Scenario: 同一天的支出和垃圾桶的順序

- **WHEN** 快照裡 `2026-10-30` 的支出，建立的時間戳記由早到晚是 Dinner、Lunch、Coffee；Taxi 和 Snack 在垃圾桶裡，「在不在垃圾桶裡」的時間戳記 Taxi 的比較早；新手機原本有垃圾桶裡的個人支出 Old receipt
- **THEN** 新手機上 Brisbane 的支出由上而下是 Coffee、Lunch、Dinner；垃圾桶由上而下是 Snack、Taxi、Old receipt

#### Scenario: 最後修改時間

- **WHEN** 快照裡 Dinner 的單位裡最晚的時間戳記是標題的 `T+180000/0/A`
- **THEN** 新手機上 Dinner 的最後修改時間是 T+180000

#### Scenario: 店家的時間戳記也算

- **WHEN** 快照裡 Dinner 的六個單位的時間戳記的毫秒都是 T，店家是 Starbucks、時間戳記的毫秒是 T+180000
- **THEN** 新手機上 Dinner 存著的店家是 Starbucks，連同地址和位置；它的最後修改時間是 T+180000

#### Scenario: 只換了分法的金額那一組照算

- **WHEN** 快照裡 Dinner 其他五個單位的時間戳記的毫秒都是 T，金額那一組在 T+180000 的修改只替它加了分法，金額、幣別、付款的人和分攤都沒有變
- **THEN** 新手機上 Dinner 的最後修改時間是 T+180000

### Requirement: SYNC-126.1 匯入之後從下一個事件接著收，和一路收事件的手機一模一樣

WHEN 手機 app 匯入快照之後同步這個共同帳本，the mobile app SHALL 從快照涵蓋的序號的下一個事件接著下載（SYNC-69.2），所以每個事件都套用到，每筆紀錄只有一份，快照裡已經有的事件再套用一次也不改資料；同步到沒有新的事件之後，這支手機上這個共同帳本和一路收事件的手機一模一樣（SYNC-91.1 列的每一項），兩支手機的快照的紀錄也一模一樣：每個單位的值和時間戳記、刪除紀錄、建立的時間戳記，和它是不是群組變成共同帳本時就有的紀錄。之後它在這個共同帳本的變更照常寫成事件（SYNC-21.1），時間戳記用它自己的裝置 ID，照常上傳，別的手機照常套用。

#### Scenario: 快照之後的事件

- **WHEN** Brisbane 有五個事件，Taylor 的手機都套用了，上傳快照（涵蓋的序號是 5）；之後 Taylor 的手機新增 Taxi，Casey 的手機把 Dinner 的標題改成「Supper」，都上傳了；新手機匯入快照，同步兩次
- **THEN** 第一次同步的下載是 after=5，第二次是 after=7；新手機的 Brisbane 有 Taxi 和 Supper，每筆支出只有一份，和 Taylor 的手機同步之後的 Brisbane 一模一樣

#### Scenario: 快照裡已經有的事件

- **WHEN** Taylor 的手機上傳了 Dinner 的事件（序號 1），上傳之後的下載沒有得到回應（SYNC-160.2），cursor 仍是 0 時上傳快照；新手機匯入之後同步
- **THEN** 下載是 after=0，下載到 Dinner 的事件；新手機的 Dinner 只有一份，沒有不套用的紀錄

#### Scenario: 兩支手機的快照

- **WHEN** Taylor 的手機的 Brisbane 有群組變成共同帳本時就有的紀錄、別支手機新增和修改的紀錄、單位還沒到齊的紀錄和被永久刪除的紀錄；新手機匯入它的快照，兩支手機都同步到沒有新的事件，再各上傳一份快照
- **THEN** 兩份快照涵蓋的序號相同，Uncategorized 的分類 ID 相同，紀錄不看順序一模一樣

#### Scenario: 新手機的變更

- **WHEN** 新手機匯入之後在 Brisbane 新增 Coffee、把 Brisbane 改名為「Brissie」，同步；Taylor 的手機再同步
- **THEN** 兩個事件的時間戳記的裝置 ID 都是 C，改名的事件帶著根據的版本，是快照裡群組名稱的時間戳記；Taylor 的手機有 Coffee，群組叫「Brissie」，兩支手機的 Brisbane 一模一樣

#### Scenario: 匯入之後 API 刪除快照

- **WHEN** 新手機匯入快照之後同步
- **THEN** API 上沒有給新手機的快照了（SYNC-111.1）；新手機再匯入，回報沒有快照，本機資料不變

### Requirement: SYNC-127.3 已經有這個共同帳本的手機匯入時，自己的修改和待上傳的事件都留著

WHEN 匯入快照的手機已經有這個共同帳本，the mobile app SHALL 把快照併進它原有的紀錄（SYNC-99.1），存著的群組名稱、成員、分類和支出是合併的結果，和套用事件時一樣（SYNC-29.3、SYNC-36.4、SYNC-39.2 到 SYNC-41.1）：它自己時間戳記比較晚的修改留下，比較早的換成快照的；它待上傳的事件都留著，事件 ID、順序、內容和檢查過沒有都不變，之後照常上傳；群組的封存、這支手機在這個共同帳本的裝置 ID 和不套用的事件的紀錄都不變，成員的使用者 ID 照合併之後的名冊（SYNC-251.2），快照沒有帶來名冊紀錄時也都不變；cursor 不倒退（SYNC-124.2）。這支手機已經有的支出，最後修改時間（LEDGER-120.1）照這次匯入改了存著的這筆支出的那些單位：是它們在快照裡的時間戳記中最晚的那個的毫秒，比原本記著的早時不改；匯入沒有改存著的這筆支出時不改。金額那一組只有在存著的金額、幣別、付款、分攤或這筆支出的分法因它而不同時才算（SYNC-391.2），店家照 SYNC-390.3；時間戳記換了、存著的支出卻沒有因它而不同的單位不算。所以一個修改之後沒有再被改掉時，經由快照和經由事件收到它的兩支手機，最後修改時間相同；一個單位改了之後又改回原來的值時不保證相同：逐一套用事件的手機記著後一次修改的時間，只收到之後的快照的手機，存著的支出沒有因它而不同，時間不變。快照帶來這支手機原本沒有的支出時，和 SYNC-125.4 一樣是它的單位裡最晚的時間戳記的毫秒。

#### Scenario: 離線很久之後回來

- **WHEN** 兩支手機的 Brisbane 都有 Dinner，都同步過。Casey 的手機沒有網路，在 T+60000 把 Dinner 的標題改成「Supper」，新增 Coffee；Taylor 的手機在 T+120000 把 Dinner 的標題改成「Brunch」、備註改成「Window seat」，新增 Lunch，把 Brisbane 改名為「Brissie」，都上傳了，再替 Casey 的手機上傳快照。Casey 的手機的網路恢復，不同步就匯入快照
- **THEN** Casey 的手機的 Brisbane 叫「Brissie」，Dinner 的標題是「Brunch」、備註是「Window seat」，有 Lunch 和 Coffee；它的兩個待上傳事件和匯入之前一樣。接著它同步：開頭的下載是 after=<快照涵蓋的序號>，兩個事件上傳了；Taylor 的手機再同步之後，兩支手機的 Brisbane 一模一樣，Dinner 的標題都是「Brunch」，都有 Coffee

#### Scenario: 自己比較晚的修改

- **WHEN** Taylor 的手機在 T+60000 把 Dinner 的標題改成「Brunch」並上傳，替 Casey 的手機上傳快照；Casey 的手機沒有網路，在 T+120000 把 Dinner 的標題改成「Supper」，之後匯入快照
- **THEN** Casey 的手機上 Dinner 的標題仍是「Supper」；兩支手機都同步之後，標題都是「Supper」

#### Scenario: cursor 不倒退

- **WHEN** 兩支手機的 cursor 都是 3；Casey 的手機上傳了兩個事件，再同步一次，cursor 是 5；Taylor 的手機沒有再同步，替 Casey 的手機上傳快照（涵蓋的序號是 3）；Casey 的手機匯入之後同步
- **THEN** 匯入好了，Casey 的手機的 Brisbane 和匯入之前一樣；同步的下載是 after=5

#### Scenario: 只留在這支手機上的東西

- **WHEN** Casey 的手機封存了 Brisbane，有一個不套用的事件的紀錄；匯入快照
- **THEN** Brisbane 仍是封存的；成員的使用者 ID、不套用的事件的紀錄，和這支手機之後寫的事件的時間戳記的裝置 ID，都和匯入之前一樣

#### Scenario: 經由快照和經由事件，最後修改時間相同

- **WHEN** Taylor 的手機和 Casey 的手機都有 Dinner，最後修改時間是 T；一個在 T+180000 把 Dinner 的金額那一組改成金額、幣別、付款和分攤都一樣、另外帶著 Dinner 平均的分法的事件，和一個在 T+60000 只把 Dinner 的標題改成「Supper」的事件，Taylor 的手機都套用了，Casey 的手機都還沒有；Taylor 的手機替 Casey 的手機上傳快照，Casey 的手機匯入
- **THEN** 兩支手機上 Dinner 的標題都是「Supper」，最後修改時間都是 T+60000，不是 T+180000：那個分法不是這個 app 寫的（SYNC-435.1），金額那一組沒有改存著的支出

#### Scenario: 快照換了這筆支出的分法

- **WHEN** 同樣的兩支手機，T+180000 的事件帶著的是 Dinner 的品項；Taylor 的手機套用了，再替 Casey 的手機上傳快照，Casey 的手機匯入
- **THEN** 兩支手機上 Dinner 的最後修改時間都是 T+180000，Edit Expense 都是「Split, By item」

### Requirement: SYNC-128.3 快照裡 ID 屬於別的空間的紀錄不匯入

IF 快照裡一筆支出、分類或成員的 ID，在本機資料裡是別的空間的支出、分類或成員（SYNC-32.1），或快照裡一個邀請的代號，在本機資料裡是別的共同帳本的邀請的代號（SYNC-81.1），THEN the mobile app SHALL 不匯入這一筆，不改那筆資料，快照的其他紀錄照常匯入，使用那個分類的支出照 SYNC-41.1 存著並顯示 Uncategorized；IF 那一筆是快照的 Uncategorized，快照的群組 ID 在這支手機上是一個不是共同帳本的群組或它的個人空間的 ID，或這支手機已經有這個共同帳本、而它的 Uncategorized 不是快照說的那一筆分類，THEN the mobile app SHALL 整份快照都不匯入，不寫本機資料，回報這份快照用不了。

#### Scenario: 個人支出和別的群組的成員

- **WHEN** 新手機有個人支出 Coffee run 和自己的群組 Osaka，Osaka 有成員 Dana；Taylor 的手機的 Brisbane 裡，有一筆支出 Hacked 的 ID 是 Coffee run 的 ID，有一位成員的 ID 是 Dana 的成員 ID，另外有 Dinner；新手機匯入快照
- **THEN** 匯入好了；Coffee run 和 Osaka 的 Dana 都和匯入之前一樣；新手機的 Brisbane 有 Dinner，沒有 Hacked，也沒有那位成員

#### Scenario: 個人分類

- **WHEN** Taylor 的手機的 Brisbane 裡，有一個分類的 ID 是新手機一個個人分類的 ID，Lunch 使用這個分類；新手機匯入快照
- **THEN** 新手機的個人分類不變；Brisbane 沒有那個分類，Lunch 存的分類是 Brisbane 的 Uncategorized

#### Scenario: 別的共同帳本的邀請的代號

- **WHEN** 新手機的 Osaka 是共同帳本，存著一個邀請；Brisbane 的快照裡有一個代號相同、字串不同的邀請，另外有 Dinner；新手機匯入快照
- **THEN** 匯入好了；Osaka 的邀請和匯入之前一樣；新手機的 Brisbane 有 Dinner，沒有存著邀請；它之後替 Brisbane 上傳的快照裡也沒有邀請

#### Scenario: Uncategorized 的 ID 屬於別的空間

- **WHEN** 新手機的 Osaka 是共同帳本，它套用過一個帶著三個單位、ID 是 Brisbane 的 Uncategorized 的 ID 的分類事件；新手機匯入 Brisbane 的快照
- **THEN** 回報這份快照用不了；新手機的本機資料不變，沒有 Brisbane

#### Scenario: 群組 ID 是不是共同帳本的群組

- **WHEN** Tokyo 在 Taylor 的手機上是共同帳本，在 Casey 的手機上是同一個群組 ID、卻不是共同帳本的群組；Casey 的手機是 Tokyo 的成員手機，有它的群組鑰匙；Taylor 的手機替它上傳 Tokyo 的快照，Casey 的手機匯入
- **THEN** 回報這份快照用不了；Casey 的手機的本機資料不變，Tokyo 仍不是共同帳本

#### Scenario: 群組 ID 是這支手機的個人空間的 ID

- **WHEN** API 上有一個群組，它的 ID 是新手機的個人空間的 ID；新手機是它的成員手機，有它的群組鑰匙，有個人支出 Coffee run；Taylor 的手機替新手機上傳這個群組的一份可以匯入的快照，新手機匯入
- **THEN** 回報這份快照用不了；新手機的本機資料不變，Coffee run 仍是個人支出，沒有多出群組

#### Scenario: 已經有的共同帳本的 Uncategorized 是另一筆

- **WHEN** Casey 的手機已經有 Brisbane；API 上給它的快照可以匯入，它的 Uncategorized 的分類 ID 卻不是 Casey 的手機上 Brisbane 的 Uncategorized 的 ID，是另一筆名稱「Uncategorized」、`#757575`、沒有封存的分類
- **THEN** 回報這份快照用不了；Casey 的手機的本機資料不變

### Requirement: SYNC-164.1 落後的手機匯入給它的快照，再接著同步

WHEN 一次同步開頭的下載得到需要快照的回答，也就是狀態碼 410 和通過 SYNC-137.1 判定的內容，the mobile app SHALL 不套用任何事件，不移動 cursor，記下這個共同帳本在等快照（SYNC-165.1），並問 API 這個群組有沒有給這支手機的快照：回答的快照涵蓋的序號比這支手機的 cursor 大時，照 SYNC-121.1 到 SYNC-128.3 下載並匯入它，匯入好了就在同一次同步裡從新的 cursor 再下載，之後照常上傳、再下載（SYNC-68.3）；涵蓋的序號不比 cursor 大時不下載它的分塊，當成沒有快照。IF 沒有快照、這支手機沒有那個鑰匙世代的群組鑰匙、快照用不了、要更新 app，或其中一個請求沒有得到要的回應，THEN the mobile app SHALL 結束這次同步，不上傳，待上傳的事件都留著，之後每次同步再照這一條做。一次同步只匯入一次：匯入之後的下載又得到需要快照的回答時，這次同步結束，不上傳。

#### Scenario: 還沒有快照

- **WHEN** Taylor 的手機落後了，新增 Dinner 之後同步兩次
- **THEN** 每次同步，API 依序收到它對 Brisbane 的下載（after=0）和問有沒有快照的請求，沒有別的請求；Dinner 存下了，它的事件仍待上傳，Taylor 的手機沒有 Lunch

#### Scenario: 有了快照

- **WHEN** 接著 Casey 的手機同步，替它上傳了快照（SYNC-166.1）；Taylor 的手機再同步
- **THEN** API 依序收到 Taylor 的手機的下載（after=0）、問有沒有快照的請求、下載第 0 塊的請求、下載（after=1）、上傳和下載（after=1）；Taylor 的手機有 Lunch 和 Dinner，各一筆，沒有待上傳的事件；Dinner 的事件在 API 上的序號是 2

#### Scenario: 快照涵蓋的序號不比 cursor 大

- **WHEN** Taylor 的手機落後了；API 上有一份給它的完整快照，涵蓋的序號是 0；它同步
- **THEN** API 只收到它的下載（after=0）和問有沒有快照的請求，沒有下載分塊的請求；Taylor 的手機沒有 Lunch，Brisbane 仍在等快照

#### Scenario: 匯入之後還是落後

- **WHEN** Casey 的手機上傳了 Lunch、Taxi 和 Coffee，序號是 1 到 3，清除把它們都刪了；API 上給 Taylor 的手機的快照涵蓋的序號是 1，紀錄裡有 Lunch，沒有 Taxi 和 Coffee；Taylor 的手機新增 Dinner 之後同步兩次
- **THEN** 第一次同步匯入了快照，Taylor 的手機有 Lunch；匯入之後的下載是 after=1，又得到需要快照的回答，這次同步結束，沒有上傳。第二次同步只有下載（after=1）和問有沒有快照的請求。Dinner 的事件仍待上傳，Brisbane 仍在等快照

#### Scenario: 匯入不了

- **WHEN** Taylor 的手機落後了，新增了 Dinner；API 上給它的快照有一塊解不開；或問有沒有快照的請求沒有得到回應；或下載第 0 塊的請求沒有得到回應。它同步
- **THEN** 這次同步都沒有上傳；Taylor 的手機沒有 Lunch，Dinner 的事件仍待上傳，Brisbane 仍在等快照

### Requirement: SYNC-165.1 等快照的共同帳本照常記帳

WHILE 一個共同帳本在等快照，the mobile app SHALL 讓它照常記帳：它的變更照常存下、寫成待上傳的事件（SYNC-21.1），原本待上傳的事件都留著，事件 ID 和順序不變，存檔不等同步，也不跳出提示框（SYNC-88.1）；別的共同帳本照常同步。一個共同帳本從它同步開頭的一個下載得到需要快照的回答起在等快照，到手機 app 存下它的一個下載得到的一頁為止，不再等的記號和那一頁在同一個 SQLite transaction 裡存下；匯入快照本身不改它。它記在本機資料，重新啟動 app 之後、還沒再同步之前也一樣，手機 app 的其他功能讀得到一個共同帳本是不是在等快照。不是共同帳本的群組不在等快照。

#### Scenario: 等的時候

- **WHEN** Taylor 的手機落後了，Tokyo 也是共同帳本；Taylor 的手機同步 Brisbane 之後，新增 Dinner、把 Brisbane 改名為「Brissie」，再同步 Tokyo
- **THEN** Brisbane 在等快照，Tokyo 不在等；Dinner 和新的名稱都存下了，Brisbane 有兩個待上傳的事件，順序是寫下的先後；Tokyo 的同步照常得到一頁

#### Scenario: 重新啟動之後

- **WHEN** 接著沒有網路時重新啟動 app
- **THEN** Brisbane 仍在等快照，兩個待上傳的事件都在，事件 ID 和順序不變

#### Scenario: 補上之後

- **WHEN** Taylor 的手機在等快照；Casey 的手機同步，替它上傳了快照；Taylor 的手機同步，再重新啟動 app
- **THEN** Brisbane 不在等快照，重新啟動之後也不在等

#### Scenario: 平常

- **WHEN** Brisbane 是共同帳本，同步得到一頁；Tokyo 不是共同帳本
- **THEN** 兩個群組都不在等快照

### Requirement: SYNC-166.1 跟得上的手機替要快照的成員手機上傳快照

WHEN 一次同步的下載和上傳都做完了，沒有在中途結束（SYNC-71.4、SYNC-78.2、SYNC-160.2），而這次同步最後一個得到一頁的下載的回應列出了要快照的成員手機（SYNC-162.1、SYNC-163.1），the mobile app SHALL 在這次同步結束之前，依列出的順序替每一支上傳這個共同帳本的快照（SYNC-114.3 到 SYNC-120.1），收件的裝置 ID 是列出的那一個，一份上傳好了才上傳下一份。IF 有一份沒有上傳好，不論是因為有待上傳的事件、沒有群組鑰匙、快照太大、快照存滿了還是請求失敗，THEN the mobile app SHALL 在這次同步不再上傳快照，之後的同步照那時的回應再做。回應沒有這個標頭、它的值讀不出裝置 ID（SYNC-163.1），或這次同步沒有下載得到一頁時，不上傳快照。上傳快照和同步的其他部分一樣在背景：不擋存檔，不跳出提示框（SYNC-88.1）。

#### Scenario: 替落後的手機上傳

- **WHEN** Taylor 的手機落後了，同步過一次；Casey 的手機同步
- **THEN** API 依序收到 Casey 的手機的下載（after=1）和一份快照的第 0 塊，沒有別的請求；那一塊的請求帶著 A、鑰匙世代 1、涵蓋的序號 1 和塊數 1；解開快照，紀錄裡有 Lunch

#### Scenario: 沒有手機要快照

- **WHEN** 兩支手機都跟得上，Casey 的手機同步
- **THEN** API 只收到一個下載的請求

#### Scenario: 已經有接得上的快照

- **WHEN** Casey 的手機替 Taylor 的手機上傳了快照之後，再同步一次
- **THEN** API 只收到一個下載的請求，沒有分塊的請求

#### Scenario: 有待上傳的事件

- **WHEN** Taylor 的手機在等快照；Casey 的手機的 secure store 裡沒有 Brisbane 的群組鑰匙，新增 Coffee 之後同步；之後它有了那把鑰匙，再同步
- **THEN** 第一次同步沒有上傳快照：Coffee 的事件仍待上傳（SYNC-115.1）；第二次同步，Coffee 的事件上傳了，之後才上傳快照，涵蓋的序號是 2，紀錄裡有 Lunch 和 Coffee

#### Scenario: 兩支手機要快照

- **WHEN** 新手機也是 Brisbane 的成員手機；Brisbane 清到的序號是 1，新手機和 Taylor 的手機先後從 cursor 0 下載，都得到需要快照的回答；Casey 的手機同步
- **THEN** API 依序收到兩份快照的分塊，先是給新手機的，再是給 Taylor 的手機的，快照 ID 不同，沒有同時在進行的請求

#### Scenario: 沒有上傳好

- **WHEN** 同樣兩支手機要快照；Casey 的手機同步時，第一份快照的第 0 塊沒有得到回應；之後再同步
- **THEN** 第一次同步沒有再送分塊，也沒有替 Taylor 的手機上傳；第二次同步兩份都上傳了，給新手機的那一份是另一個快照 ID

#### Scenario: 標頭的值讀不出裝置 ID

- **WHEN** API 回傳 Casey 的手機一頁，`x-snapshot-needed-by` 是 `none`，或是同一個裝置 ID 寫了兩次
- **THEN** Casey 的手機沒有上傳快照

#### Scenario: 同步在中途結束

- **WHEN** Taylor 的手機在等快照；Casey 的手機新增 Coffee 之後同步，上傳得到確認，上傳之後的下載沒有得到回應；之後再同步
- **THEN** 第一次同步沒有上傳快照，雖然它開頭的下載的回應列出了 Taylor 的手機；第二次同步的下載得到一頁，之後上傳了快照

### Requirement: SYNC-167.1 補上資料之後，每支手機一模一樣，不遺失也不重複

WHEN 落後的手機匯入快照之後同步到沒有新的事件，其他成員手機也同步到沒有新的事件，the mobile app SHALL 讓每支手機上這個共同帳本一模一樣（SYNC-91.1 列的每一項）：落後的手機沒有拿到的變更它都有了，它落後時存下的變更每支手機都有，同一個單位兩邊都改過時留時間戳記比較晚的（SYNC-11.1），每筆紀錄只有一份，沒有手機有待上傳的事件，再同步也不改任何資料。

#### Scenario: 離開 31 天之後回來

- **WHEN** Brisbane 有 Dinner，兩支手機都同步過。沒有網路時，Taylor 的手機新增 Coffee、把 Dinner 的備註改成「Window seat」；Casey 的手機新增 Lunch、把 Dinner 的標題改成「Supper」、把 Brisbane 改名為「Brissie」並同步。之後手機的時鐘和 API 的時間都是 T+60000+31D，清除刪掉了 Casey 的手機上傳的事件。Taylor 的手機同步，Casey 的手機同步，Taylor 的手機同步，Casey 的手機再同步
- **THEN** 兩支手機的 Brisbane 一模一樣：叫「Brissie」，有 Supper（備註「Window seat」）、Lunch 和 Coffee，各一份；兩支手機都沒有待上傳的事件；兩支手機各再同步一次，本機資料都和同步之前一樣，API 上沒有多出事件

#### Scenario: 兩邊改同一個單位

- **WHEN** Brisbane 有 Dinner，兩支手機都同步過。Casey 的手機在 T+120000 把 Dinner 的標題改成「Supper」並同步；Taylor 的手機沒有網路，在 T+60000 把它改成「Brunch」，或在 T+180000 才改。31 天之後清除刪掉了 Casey 的手機上傳的事件，兩支手機照上面的順序同步
- **THEN** 前一種，兩支手機上 Dinner 的標題都是「Supper」；後一種都是「Brunch」。兩種都沒有待上傳的事件，Taylor 的手機的事件在 API 上只有一份

### Requirement: SYNC-168.1 快照蓋掉自己的金額修改時，記下這筆支出被蓋掉過

WHEN 已經有這個共同帳本的手機匯入快照（SYNC-127.3），而快照裡一筆支出的金額那一組的時間戳記，比這支手機記著的那筆支出自己的金額修改（SYNC-129.1）的時間戳記晚（SYNC-1.1），兩組又不相同（SYNC-14.2 的比法），the mobile app SHALL 在匯入的同一個 SQLite transaction 裡把這筆支出記成被蓋掉過的支出（SYNC-130.1）。快照不帶根據的版本，所以不看寫那一組的手機有沒有看過這支手機的修改，也不看合併之後留下來的是不是快照的那一組：寧可多記。快照那一組的時間戳記比較早或相同、兩組相同、這支手機沒有記著那筆支出自己的金額修改，或快照裡那筆支出只有刪除紀錄時，都不記；同一份快照再匯入一次，本機資料不變。

#### Scenario: 落後時別人改了金額

- **WHEN** Taylor 的手機新增 Dinner，兩支手機都同步過。Taylor 的手機沒有網路，在 T+60000 把金額改成 120.00；Casey 的手機在 T+120000 把金額那一組改成 9000 USD、Casey 付 9000、分攤依序是 Blake 3000、Taylor 3000、Casey 3000，並同步。31 天之後清除刪掉了 Casey 的手機上傳的事件；Casey 的手機同步，替 Taylor 的手機上傳了快照；Taylor 的手機同步
- **THEN** Taylor 的手機上 Dinner 是 9000 的那一組，需要確認：現在的那一組是 9000 的，你的那一組是 12000 USD、Casey 付 12000、分攤依序是 Blake 4000、Taylor 4000、Casey 4000

#### Scenario: 自己的修改比較晚

- **WHEN** 同樣的情況，只是 Taylor 的手機在 Casey 的手機之後的 T+180000 才把金額改成 120.00
- **THEN** Taylor 的手機上 Dinner 仍是 12000 的那一組，不需要確認

#### Scenario: 兩組相同

- **WHEN** 同樣的情況，只是 Casey 的手機在 T+120000 把金額那一組改成和 Taylor 的一模一樣：12000 USD、Casey 付 12000、分攤依序是 Blake 4000、Taylor 4000、Casey 4000
- **THEN** Taylor 的手機上 Dinner 不需要確認

#### Scenario: 這支手機沒有改過它的金額

- **WHEN** Brisbane 變成共同帳本之前就有 Dinner；Casey 的手機把它的金額那一組改成 9000 的並同步；31 天之後清除，Casey 的手機同步，Taylor 的手機同步
- **THEN** Taylor 的手機上 Dinner 是 9000 的那一組，不需要確認

#### Scenario: 留下來的不是快照的那一組

- **WHEN** Taylor 的手機新增 Dinner，在 T+60000 把金額改成 120.00，兩支手機都同步過；Casey 的手機看過它，在 T+180000 把金額那一組改成 9000 的，兩支手機都同步，Taylor 的手機上 Dinner 是 9000 的那一組，不需要確認。之後 Taylor 的手機匯入一份快照，其中 Dinner 的金額那一組是 8000 USD、Casey 付 8000、分攤依序是 Blake 2667、Taylor 2667、Casey 2666，時間戳記是 `T+120000/0/B`
- **THEN** Dinner 仍是 9000 的那一組，它的時間戳記比較晚；Dinner 需要確認，現在的那一組是 9000 的，你的那一組是 12000 的

#### Scenario: 支出被永久刪除

- **WHEN** Taylor 的手機新增 Dinner，兩支手機都同步過；Taylor 的手機沒有網路，把金額改成 120.00；Casey 的手機套用了永久刪除 Dinner 的事件，替 Taylor 的手機上傳的快照裡 Dinner 只有刪除紀錄；Taylor 的手機匯入它
- **THEN** Taylor 的手機上沒有 Dinner，Brisbane 沒有需要確認的支出

#### Scenario: 選了 Keep Current 之後再匯入

- **WHEN** Taylor 的手機上 Dinner 因為匯入快照而需要確認；使用者選 Keep Current，之後同一份快照再匯入一次
- **THEN** Dinner 不需要確認，本機資料和再匯入之前一樣

### Requirement: SYNC-169.1 等的快照要更新 app 才能匯入時顯示那句話

WHILE 一個共同帳本在等快照，而它最近一次照 SYNC-164.1 問到的快照要更新 app 才能匯入（SYNC-123.1），the mobile app SHALL 在它的畫面顯示 SYNC-75.2 的那一行，位置和它一樣，重新啟動 app 之後、還沒再同步之前也顯示。這一行跟著那一份快照：之後的同步，問有沒有快照的請求沒有得到要的回應，或問到的還是那一份、這次卻沒有讀到它的內容時，照樣顯示；被回答沒有快照，或問到的是另一份時，不再因為那一份顯示，另一份也要更新 app 才能匯入時才照這一條顯示。

#### Scenario: 快照是比較新的格式版本

- **WHEN** Taylor 的手機落後了；API 上給它的快照，內容的格式版本是 2；它同步
- **THEN** Brisbane 仍在等快照，本機資料裡 Brisbane 的紀錄都不變；Brisbane 的畫面顯示「This group has changes from a newer version of the app. Update the app to see them.」；沒有網路時重新啟動 app，仍顯示

#### Scenario: 之後有了這個 app 認得的快照

- **WHEN** 接著 Casey 的手機另外替它上傳一份快照，換掉那一份（SYNC-101.1），格式版本是 1；Taylor 的手機同步
- **THEN** Taylor 的手機匯入了它，有 Lunch；Brisbane 的畫面不再顯示那句話，也不在等快照

#### Scenario: 問不到，或那一份這次沒有下載到

- **WHEN** Brisbane 的畫面因為格式版本 2 的那一份快照顯示那句話；Taylor 的手機再同步，問有沒有快照的請求沒有得到回應，或 API 對它回應狀態碼 500，或回應狀態碼 200 和 `{}`，或下載那一份的第 0 塊的請求沒有得到回應
- **THEN** Brisbane 的畫面仍顯示那句話，Brisbane 仍在等快照

#### Scenario: 沒有快照了

- **WHEN** Brisbane 的畫面因為那一份快照顯示那句話；31 天之後清除刪掉了那一份（SYNC-148.1），Taylor 的手機再同步
- **THEN** 它問有沒有快照的請求被拒絕，原因是沒有快照；Brisbane 的畫面不再顯示那句話，Brisbane 仍在等快照

#### Scenario: 換成另一份，還沒有讀到它的內容

- **WHEN** Brisbane 的畫面因為那一份快照顯示那句話；Casey 的手機另外替它上傳一份快照，換掉那一份，格式版本是 1；Taylor 的手機同步時，下載這一份的第 0 塊的請求沒有得到回應，之後再同步一次
- **THEN** 第一次同步之後 Brisbane 的畫面不再顯示那句話，Brisbane 仍在等快照；第二次同步匯入了它，Taylor 的手機有 Lunch

### Requirement: SYNC-170.1 沒有快照的鑰匙世代的群組鑰匙時繼續等，有了之後用它上傳

IF 落後的手機問到的快照，鑰匙世代是它沒有群組鑰匙的，THEN the mobile app SHALL 不匯入，繼續等快照（SYNC-164.1），待上傳的事件都留著，不用它有的別的世代的鑰匙上傳。WHEN 之後它有了那個世代的群組鑰匙（SYNC-94.1），the mobile app SHALL 在下一次同步匯入快照，再用那個世代的鑰匙加密待上傳的事件上傳（SYNC-67.1、SYNC-124.2），事件 ID、內容和順序都不變。

#### Scenario: 離線期間鑰匙換過

- **WHEN** Taylor 的手機落後了，有 Dinner 的事件待上傳；API 上 Brisbane 的鑰匙世代是 2，替 Casey 的手機存下了鑰匙世代 2 的群組鑰匙，它同步，替 Taylor 的手機上傳了快照；Taylor 的手機只有鑰匙世代 1 的群組鑰匙，同步
- **THEN** API 上給 Taylor 的手機的快照，鑰匙世代是 2。Taylor 的手機沒有匯入，沒有上傳，沒有下載分塊：Dinner 的事件仍待上傳，Brisbane 仍在等快照

#### Scenario: 拿到新鑰匙之後

- **WHEN** 接著替 Taylor 的手機存下 Brisbane 鑰匙世代 2 的群組鑰匙，它再同步，Casey 的手機再同步
- **THEN** Taylor 的手機匯入了快照，有 Lunch；它上傳的請求只有一個，鑰匙世代是 2，Dinner 的事件用鑰匙世代 2 的鑰匙解得開，內容和原本待上傳的一樣；兩支手機的 Brisbane 一模一樣

### Requirement: SYNC-173.1 得到從這裡接著的回答時，把 cursor 移到那個序號，接著同步

WHEN 一次同步開頭的下載得到從這裡接著的回答，也就是狀態碼 410 和通過 SYNC-172.1 判定的內容，the mobile app SHALL 不套用任何事件，在一個 SQLite transaction 裡把這支手機在這個共同帳本的 cursor 移到回答帶的序號，並讓它還記著的 API 確認過的事件變回待上傳的事件（SYNC-161.1）；存下的那一刻本機資料的 cursor 不比那個序號小時，cursor 和那些事件都不動。本機資料的紀錄、原本待上傳的事件和它們的時間戳記都不變。接著在同一次同步裡從 cursor 再下載，之後照常上傳、再下載（SYNC-68.3）。一次同步只這樣做一次：之後的下載又得到這個回答時，這次同步結束，不上傳，待上傳的事件都留著。它和匯入快照（SYNC-164.1）各算各的：一次同步可以匯入一次快照，也這樣移動一次 cursor，不論哪一個在前。上傳之後的下載得到這個回答時，照 SYNC-160.2 結束這次同步，不移動 cursor。這個回答不讓共同帳本開始等快照；原本在等的，仍等到它的一個下載得到一頁為止（SYNC-165.1）。

#### Scenario: 只有這支手機的共同帳本，本機資料回到較早的樣子

- **WHEN** Tokyo 也是 Taylor 的手機上的共同帳本，API 上只有 Taylor 的手機是它的成員手機。它在 Tokyo 新增 Dinner 並同步兩次，這時留下本機資料的複本；之後新增 Lunch 並同步兩次。手機的時鐘和 API 的時間都是 T+60000+31D 時，清除刪掉了這兩個事件；本機資料換回那份複本，在 Tokyo 新增 Coffee，同步
- **THEN** API 依序收到下載（after=1，得到從這裡接著的回答，帶著 2）、下載（after=2）、上傳和下載（after=2）；Taylor 的手機的 Tokyo 有 Dinner 和 Coffee，沒有 Lunch，沒有待上傳的事件，不在等快照

#### Scenario: 那個序號後面還有事件

- **WHEN** 同樣只有 Taylor 的手機的 Tokyo，這時留下本機資料的複本。它新增 Dinner 並同步兩次；再新增 Lunch 之後同步，上傳得到確認，上傳之後的下載沒有得到回應。清除刪掉了 Dinner 的事件，Lunch 的事件還在，Tokyo 清到的序號是 1。本機資料換回那份複本，在 Tokyo 新增 Coffee，同步
- **THEN** API 依序收到下載（after=0，得到從這裡接著的回答，帶著 1）、下載（after=1，帶回 Lunch 的事件）、上傳和下載（after=2）；Taylor 的手機的 Tokyo 有 Lunch 和 Coffee，沒有 Dinner

#### Scenario: 上傳過、cursor 還沒有涵蓋的事件

- **WHEN** 同樣只有 Taylor 的手機的 Tokyo。它新增 Dinner 之後同步，上傳得到確認，上傳之後的下載沒有得到回應；31 天之後清除刪掉了 Dinner 的事件；它再同步
- **THEN** API 依序收到下載（after=0，得到從這裡接著的回答，帶著 1）、下載（after=1）、上傳和下載（after=1）；上傳的是 Dinner 的事件，事件 ID 和內容和第一次上傳的一樣，API 把它存成新的事件，序號是 2；Taylor 的手機的 Dinner 只有一筆，沒有待上傳的事件

#### Scenario: 每支手機都落後

- **WHEN** Taylor 的手機新增 Dinner 之後同步，上傳得到確認，上傳之後的下載沒有得到回應；Casey 的手機沒有同步過。31 天之後清除刪掉了 Dinner 的事件。Taylor 的手機同步，Casey 的手機同步，Taylor 的手機再同步，Casey 的手機再同步
- **THEN** Taylor 的手機第一次同步只有下載（after=0）和問有沒有快照的請求：Casey 的手機還不在等。Casey 的手機的同步，API 依序收到下載（after=0，得到從這裡接著的回答，帶著 1）、下載（after=1）和上傳給 Taylor 的手機的快照的第 0 塊。Taylor 的手機再同步時匯入它，Dinner 的事件又是待上傳的事件，上傳之後序號是 2。最後兩支手機的 Brisbane 一模一樣，Dinner 只有一筆，都沒有待上傳的事件

#### Scenario: 那個序號之前的事件不套用

- **WHEN** Casey 的手機上傳了 Lunch、Taxi 和 Coffee，序號是 1 到 3；Taylor 的手機新增 Dinner 之後同步，開頭的下載得到狀態碼 410 和 `{"error":"continue","after":3}`
- **THEN** Taylor 的手機依序送出下載（after=0）、下載（after=3）、上傳和下載（after=3）；它有 Dinner，沒有 Lunch、Taxi 和 Coffee；Dinner 的事件的序號是 4，Brisbane 不在等快照

#### Scenario: cursor 不倒退

- **WHEN** Taylor 的手機的 cursor 是 3；同步開頭的下載得到狀態碼 410 和 `{"error":"continue","after":1}`
- **THEN** cursor 仍是 3；接著的下載是 after=3，得到一頁，這次同步照常做完

#### Scenario: 一次同步只做一次

- **WHEN** Casey 的手機上傳了五個事件；Taylor 的手機新增 Dinner 之後同步，開頭的下載得到狀態碼 410 和 `{"error":"continue","after":3}`，接著的下載得到狀態碼 410 和 `{"error":"continue","after":5}`
- **THEN** 這次同步結束：Taylor 的手機只送出下載（after=0）和下載（after=3），沒有上傳；cursor 是 3，Dinner 的事件仍待上傳。下一次同步的下載是 after=3

#### Scenario: 不是這個回答

- **WHEN** 同步開頭的下載得到狀態碼 410 和 `{"error":"continue"}`、`{"error":"continue","after":"3"}`、`{"error":"continue","after":0}` 或 `{"error":"continue","after":3,"sequence":5}`，或狀態碼 200 和 `{"error":"continue","after":3}`
- **THEN** 都照 SYNC-71.4 結束這次同步：沒有別的請求，cursor 和本機資料都不變，Dinner 的事件仍待上傳

#### Scenario: 原本在等快照的共同帳本

- **WHEN** Taylor 的手機落後了，同步過一次，Brisbane 在等快照；下一次同步開頭的下載得到狀態碼 410 和 `{"error":"continue","after":1}`
- **THEN** 接著的下載是 after=1，得到一頁；這之後 Brisbane 不在等快照

### Requirement: SYNC-250.2 名冊紀錄的單位

The domain package SHALL 讓名冊紀錄只有「代表」一個單位：紀錄的 ID 是一支手機的裝置 ID；代表的值是這支手機代表的成員的成員 ID、用那支手機的人的使用者 ID 和那支手機的 box 公開金鑰（sharing 的 SHARING-136.1），或是不代表任何人，在事件裡寫成 JSON 的 `null`：這支手機離開了這個共同帳本（sharing 的 SHARING-271.1）。名冊紀錄不能被永久刪除（SYNC-4.5），所以同一支手機之後再加入時，更晚的事件又讓它代表一位成員。WHEN 事件的時間戳記和紀錄裡代表的時間戳記相同（SYNC-19.2），the domain package SHALL 留下比較大的那個值：不代表任何人比任何代表成員的值大；兩個都代表成員時依序比成員 ID、使用者 ID、box 公開金鑰。IF 名冊的事件不合規定，THEN the domain package SHALL 判定它不套用，原因是結構：紀錄的 ID 合 SYNC-4.5 對時間戳記的裝置 ID 的規定，也就是一個以上的 ASCII 可見字元（U+0021 到 U+007E）；代表成員的值，成員 ID 和使用者 ID 不是空字串，box 公開金鑰是 32 bytes 寫成的 64 個小寫十六進位字元。

#### Scenario: 合法的名冊紀錄

- **WHEN** 判定名冊紀錄的第一個事件：紀錄的 ID 是 `phone-b`，代表的值是 Blake 的成員 ID `3f2c1d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f`、使用者 ID `a5e70000-0000-4000-8000-00000000000b` 和 box 公開金鑰 `bc908a559c76aef30842db38b5e1844f63847c087cf94b793fe477da10d44e75`；或帶著根據的版本、把代表的成員 ID 改成 Casey 的 `6ec0bd7f-11c0-43da-975e-2a8ad9ebae0b` 的事件
- **THEN** 都可以套用

#### Scenario: 不代表任何人

- **WHEN** 判定帶著根據的版本、把代表改成 `null` 的事件；或第一個事件的代表就是 `null`
- **THEN** 都可以套用

#### Scenario: 紀錄的 ID

- **WHEN** 紀錄的 ID 是 `phone b`、`phöne` 或數字 7
- **THEN** 不套用，原因是結構

#### Scenario: 代表的值

- **WHEN** 成員 ID 是空字串或數字 7；使用者 ID 是空字串；box 公開金鑰是 63 個字元、66 個字元、大寫的十六進位、帶著 `g`，或是數字；代表的值少了使用者 ID，或多帶 `"name":"Blake"`；或代表的值是 `false`、0、空字串、空的陣列或空的物件
- **THEN** 都不套用，原因是結構

#### Scenario: 不能永久刪除

- **WHEN** 判定永久刪除名冊紀錄 `phone-b` 的事件
- **THEN** 不套用，原因是結構

#### Scenario: 合併

- **WHEN** 合併名冊紀錄的第一個事件；再合併時間戳記更晚、帶著根據的版本把代表的成員 ID 改成 Casey 的成員 ID 的事件
- **THEN** 先是這筆紀錄有可以顯示的內容：Blake 的成員 ID、使用者 ID `a5e70000-0000-4000-8000-00000000000b` 和那把 box 公開金鑰（SYNC-16.3）；之後代表的是 Casey 的成員 ID，時間戳記是後一個事件的

#### Scenario: 離開之後再加入

- **WHEN** 依序合併名冊紀錄的第一個事件、時間戳記更晚把代表改成 `null` 的事件，和時間戳記再更晚、代表 Casey 的成員 ID 的事件；或這三個事件用任何別的順序合併
- **THEN** 合併前兩個之後這筆紀錄不代表任何人；三個都合併之後代表的是 Casey 的成員 ID，每種順序都一樣

#### Scenario: 時間戳記相同

- **WHEN** 時間戳記相同的兩個事件，代表的是 Blake 的和 Casey 的成員 ID；成員 ID 相同、使用者 ID 是 `a5e70000-0000-4000-8000-00000000000b` 和 `a5e70000-0000-4000-8000-00000000000c`；前兩項相同、box 公開金鑰是 64 個 `0` 和 64 個 `f`；一個代表 Blake 的成員 ID、另一個是 `null`，各用兩種順序合併
- **THEN** 留下的分別是 Casey 的成員 ID、使用者 ID `a5e70000-0000-4000-8000-00000000000c`、64 個 `f` 的那個值，和不代表任何人，時間戳記不變

### Requirement: SYNC-251.2 成員的使用者 ID 照名冊和這支手機是誰

The mobile app SHALL 讓共同帳本每位成員和前成員存著的使用者 ID 只由這個共同帳本的名冊和這支手機是誰決定，套用名冊的事件之後（SYNC-28.3）和匯入快照之後（SYNC-124.2）都是這樣，和名冊的事件、成員的事件哪一個先套用無關。你在這個共同帳本裡的成員存著你的使用者 ID：這支手機自己的名冊紀錄，也就是 ID 是這支手機的裝置 ID 的那一筆，代表這個共同帳本的一位成員或前成員時，你就是他；這支手機沒有自己的名冊紀錄，或那筆紀錄不代表任何人（SYNC-250.2），或代表的不是這個共同帳本裡的人時，你仍是原本的那一位：建立群組時的你（GROUPS-9.1），或加入時名冊說的那一位（sharing 的 SHARING-219.2）。別支手機的名冊紀錄不改變誰是你：它代表你的成員，或用你的使用者 ID 代表別人，都一樣。其他的每位成員和前成員，存著的是代表他、使用者 ID 不是你的使用者 ID 的別支手機的紀錄裡，「代表」的時間戳記最晚的那一筆（SYNC-1.1）的使用者 ID；不代表任何人的紀錄不代表他；沒有這樣的紀錄時，他沒有使用者 ID（SYNC-36.4）。所以建立或加入這個共同帳本的手機上，一直剛好有一位成員是你，不管收到什麼事件；一筆紀錄改成代表別人之後，原本那位成員不留著它的使用者 ID。開著的畫面不必重新啟動就照新的資料顯示。名冊紀錄各屬於它的共同帳本（SYNC-32.1）：同一支手機在幾個共同帳本各有一筆時，各管各的成員。情境沿用手機 app 的情境；box 公開金鑰都是 `bc908a559c76aef30842db38b5e1844f63847c087cf94b793fe477da10d44e75`，使用者 ID `user-b` 和 `user-c` 是 `a5e70000-0000-4000-8000-00000000000b` 和 `a5e70000-0000-4000-8000-00000000000c` 的簡稱：名冊寫的使用者 ID 都是小寫的第 4 版 UUID（SYNC-467.1）。

#### Scenario: 別支手機代表 Casey

- **WHEN** Brisbane 的 Members 開著時，套用名冊紀錄 `phone-b` 的第一個事件，代表的是 Casey 的成員 ID 和使用者 ID `user-b`
- **THEN** Casey 存著的使用者 ID 是 `user-b`；Members 上 Casey 那一列多了「Joined」（GROUPS-24.5），你那一列仍是「Taylor (You)」；Blake 沒有使用者 ID

#### Scenario: 新成員和他的名冊紀錄

- **WHEN** 依序套用成員 Dana 的第一個事件，和名冊紀錄 `phone-c` 的第一個事件，代表的是 Dana 的成員 ID 和使用者 ID `user-c`；或這兩個事件反過來套用
- **THEN** 兩種順序都一樣：Dana 是 Brisbane 的成員，存著的使用者 ID 是 `user-c`

#### Scenario: 兩筆紀錄代表同一位成員

- **WHEN** 名冊紀錄 `phone-b`（時間戳記 `T+120000/0/phone-b`，使用者 ID `user-b`）和 `phone-c`（`T+180000/0/phone-c`，使用者 ID `user-c`）都代表 Casey，各用兩種順序套用
- **THEN** Casey 存著的使用者 ID 都是 `user-c`

#### Scenario: 你自己的紀錄

- **WHEN** 套用名冊紀錄 `phone-a` 的第一個事件，代表的是你的成員 ID 和你的使用者 ID
- **THEN** Members 上你那一列仍是「Taylor (You)」，你的成員 ID 和使用者 ID 都不變

#### Scenario: 別支手機的紀錄代表你的成員

- **WHEN** 這支手機沒有自己的名冊紀錄，或有代表你的那一筆；套用名冊紀錄 `phone-b` 的第一個事件，時間戳記比較晚，代表的是你的成員 ID 和使用者 ID `user-b`
- **THEN** 兩種情況你的成員存著的都仍是你的使用者 ID；Members 上你那一列仍是「Taylor (You)」，沒有別的列有「(You)」

#### Scenario: 別支手機用你的使用者 ID 代表別人

- **WHEN** 套用名冊紀錄 `phone-b` 的第一個事件，代表的是 Casey 的成員 ID 和你的使用者 ID
- **THEN** Casey 沒有使用者 ID，他那一列沒有「Joined」，也沒有「(You)」；你那一列仍是「Taylor (You)」

#### Scenario: 紀錄改成代表別人

- **WHEN** 名冊紀錄 `phone-b` 代表 Casey 和使用者 ID `user-b`；之後套用時間戳記更晚、把它代表的成員 ID 改成 Blake 的事件
- **THEN** Casey 沒有使用者 ID，Blake 存著的使用者 ID 是 `user-b`；Members 上「Joined」從 Casey 那一列換到 Blake 那一列

#### Scenario: 你自己的紀錄改成代表別人

- **WHEN** 名冊紀錄 `phone-a` 代表你的成員；之後套用別支手機寫的、時間戳記更晚、把它代表的成員 ID 改成 Casey 的事件；或改成一個不是 Brisbane 的成員的成員 ID
- **THEN** 前一種，Members 上是「Taylor」、「Casey (You)」和「Blake」，Taylor 沒有使用者 ID；後一種，你那一列仍是「Taylor (You)」

#### Scenario: 重新啟動

- **WHEN** 套用代表 Casey 的名冊紀錄之後重新啟動 app
- **THEN** Casey 存著的使用者 ID 仍是 `user-b`

#### Scenario: 別的共同帳本

- **WHEN** Brisbane 和 Tokyo 都是共同帳本，Tokyo 有成員 Dana；在 Brisbane 套用名冊紀錄 `phone-b`，代表 Casey 和使用者 ID `user-b`，在 Tokyo 套用名冊紀錄 `phone-b`，代表 Dana 和使用者 ID `user-b`
- **THEN** Brisbane 的 Casey 和 Tokyo 的 Dana 存著的使用者 ID 都是 `user-b`，兩個共同帳本其他的成員都不變

#### Scenario: 紀錄改成不代表任何人

- **WHEN** 名冊紀錄 `phone-b` 代表 Casey 和使用者 ID `user-b`，Members 開著；套用時間戳記更晚、把它改成不代表任何人的事件；之後套用時間戳記再更晚、讓它代表 Blake 的事件
- **THEN** 先是 Casey 沒有使用者 ID，他那一列沒有「Joined」；之後 Blake 存著的使用者 ID 是 `user-b`，他那一列有「Joined」

#### Scenario: 你自己的紀錄改成不代表任何人

- **WHEN** 名冊紀錄 `phone-a` 代表你的成員；套用別支手機寫的、時間戳記更晚、把它改成不代表任何人的事件
- **THEN** 你那一列仍是「Taylor (You)」，你的成員 ID 和使用者 ID 都不變

### Requirement: SYNC-300.1 API 說這支手機不是成員時，共同帳本成為唯讀副本

WHEN 同步一個共同帳本時，它的下載或上傳被拒絕，原因是不是成員（SYNC-49.3），the mobile app SHALL 在一個 SQLite transaction 裡把它記成唯讀副本，原因是不是成員，這次同步結束：這支手機被別的成員移除了，被清除當成退出了（SYNC-152.1），或群組已經不在 API 上。只有狀態碼和內容都是那個拒絕的回應才算；別的拒絕、看不懂的回應和沒有得到回應都不算，別種請求被這樣拒絕也不算，下一次同步才會發現。成為唯讀副本之後不會自己變回共同帳本（SYNC-302.1）。

#### Scenario: 被移除之後同步

- **WHEN** Casey 的手機被移出 Brisbane，API 對它在 Brisbane 的請求都回答不是成員；它重新啟動 app
- **THEN** API 收到一個 Brisbane 的下載；之後 Brisbane 是唯讀副本，原因是不是成員；重新啟動 app 之後仍是

#### Scenario: 上傳時才發現

- **WHEN** Casey 的手機新增 Lunch；這次同步的下載 API 照常回答，上傳被拒絕，原因是不是成員
- **THEN** Brisbane 是唯讀副本；Lunch 還在，它的事件仍是待上傳的事件

#### Scenario: 不算的回應

- **WHEN** API 對 Brisbane 的下載回 403 而內容不是那個拒絕、回 404、回 500，或沒有回答；或 API 拒絕它，原因是請求太多
- **THEN** Brisbane 都不是唯讀副本，下一次同步照常下載

#### Scenario: 別的共同帳本

- **WHEN** Brisbane 和 Tokyo 都是共同帳本；API 對 Brisbane 的下載回答不是成員，對 Tokyo 的照常回答
- **THEN** 只有 Brisbane 是唯讀副本；Tokyo 照常同步，在 Tokyo 新增的支出照常上傳

### Requirement: SYNC-301.1 授權失效的手機上，共同帳本成為唯讀副本

WHEN 同步一個共同帳本時，手機 app 得知這支手機授權失效（sharing 的 SHARING-29.1），the mobile app SHALL 把它記成唯讀副本，原因是授權失效，不發出任何網路請求。SHARING-29.1 說的是送請求這件事本身不改本機資料和 secure store；把共同帳本記成唯讀副本、刪掉它的群組鑰匙（SYNC-302.1），是同步得知之後照這一條做的。app 打開時每個共同帳本都同步一次（SYNC-89.4），所以授權失效的手機上，每個共同帳本這時都成為唯讀副本。匯入讓這支手機授權失效時，不等同步，匯入完成時就是（backup 的 BACKUP-29.1）。secure store 一時讀不了（SHARING-30.1）不算授權失效，共同帳本不變。

#### Scenario: 備份還原到另一支手機

- **WHEN** Taylor 的手機的本機資料被複製到另一支手機，Brisbane 和 Tokyo 在裡面都是共同帳本，那支手機的 secure store 是空的；在那支手機上打開 app
- **THEN** Brisbane 和 Tokyo 都是唯讀副本，原因是授權失效；app 沒有發出任何網路請求；個人支出照常新增

#### Scenario: 匯入別支手機的匯出檔

- **WHEN** 一支沒有共同帳本的手機匯入 Taylor 的手機的匯出檔（backup），裡面 Brisbane 是共同帳本，有一個待上傳的事件
- **THEN** 匯入完成時 Brisbane 就是唯讀副本，原因是授權失效（BACKUP-29.1）；那個待上傳的事件還在，沒有上傳；重新啟動 app 之後也一樣

#### Scenario: secure store 一時讀不了

- **WHEN** 讀 secure store 時它回報錯誤，Taylor 的手機重新啟動 app；之後讀得到了，再重新啟動
- **THEN** 第一次之後 Brisbane 不是唯讀副本；第二次照常同步

### Requirement: SYNC-302.1 唯讀副本停在成為唯讀副本的那一刻

WHILE 群組是唯讀副本，the mobile app SHALL 不替它送任何請求——不同步，不列出申請，不更新名片，不撤回邀請，不拿鑰匙，也不換鑰匙——也不改它的任何紀錄、不替它寫事件：它的群組名稱、成員、分類和支出都和成為唯讀副本那一刻一樣，待上傳的事件一個都不少，留在本機資料裡不上傳；它的支出不掛標記（SYNC-129.1 到 SYNC-133.1、SYNC-200.1 到 SYNC-204.1）；它的畫面只能看（groups、ledger、categories）。同意之前的同步讓群組成為唯讀副本時也一樣（sharing 的 SHARING-195.3）：這支手機不替申請的手機上傳快照，也不送同意的請求，SHARING-200.2 的「同意照常做下去」不適用，同意照那一條的其他情況說明。WHEN 群組成為唯讀副本，the mobile app SHALL 刪掉 secure store 裡它每個鑰匙世代的群組鑰匙（SYNC-66.1），從鑰匙世代 1 到這支手機在它的鑰匙世代；比那個世代新的照 SYNC-306.2。它是唯讀副本和原因都記在本機資料，重新啟動之後還在，匯出檔也帶著（backup）。別的共同帳本、還不是共同帳本的群組和個人的帳都不受影響。唯讀副本留在這支手機上，到使用者刪除它（groups 的 GROUPS-158.1），或這支手機再加入那個群組、匯入的快照取代它為止（sharing 的 SHARING-289.6）：只有這兩件事會動它的紀錄。

#### Scenario: 不再同步

- **WHEN** Brisbane 成為唯讀副本之後，重新啟動 app，app 從背景回到前景，打開 Brisbane 的畫面和 Members
- **THEN** API 沒有收到任何 Brisbane 的請求

#### Scenario: 待上傳的事件留著

- **WHEN** Casey 的手機沒有網路時新增了 Lunch 和 Taxi；之後它被移除，有網路之後同步
- **THEN** Brisbane 是唯讀副本，仍有 Lunch 和 Taxi；待上傳的事件仍是那兩個，事件 ID 不變

#### Scenario: 鑰匙刪掉了

- **WHEN** Casey 的手機有 Brisbane 鑰匙世代 1 和 2 的群組鑰匙，它在 Brisbane 的鑰匙世代是 2，也有 Tokyo 鑰匙世代 1 的群組鑰匙；Brisbane 成為唯讀副本
- **THEN** secure store 裡沒有 `group-key.<Brisbane 的群組 ID>.1` 和 `group-key.<Brisbane 的群組 ID>.2`；Tokyo 的群組鑰匙和這支手機的 seed 都還在

#### Scenario: 刪不掉的鑰匙

- **WHEN** Casey 的手機有 Brisbane 鑰匙世代 1 和 2 的群組鑰匙，它在 Brisbane 的鑰匙世代是 2；Brisbane 成為唯讀副本時和之後，secure store 都刪不掉 `group-key.<Brisbane 的群組 ID>.1` 這個項目
- **THEN** Brisbane 是唯讀副本；secure store 裡還有 `group-key.<Brisbane 的群組 ID>.1`，沒有 `group-key.<Brisbane 的群組 ID>.2`

#### Scenario: 不掛標記

- **WHEN** Dinner 是需要確認的支出，Supper 是可能重複的支出；Brisbane 成為唯讀副本
- **THEN** 兩筆的卡片和明細都沒有標記，Brisbane 的畫面沒有「2 expenses need review」

#### Scenario: 個人的帳和別的群組照常

- **WHEN** Brisbane 成為唯讀副本之後，新增個人支出 Coffee，在共同帳本 Tokyo 新增 Ramen，在還不是共同帳本的 Paris 加入成員
- **THEN** 三件事都存下了；Ramen 的事件照常上傳

#### Scenario: 匯出再匯入

- **WHEN** Brisbane 成為唯讀副本、原因是不是成員之後匯出；在同一支手機匯入這個匯出檔
- **THEN** Brisbane 仍是唯讀副本，原因是不是成員；API 沒有收到 Brisbane 的請求

### Requirement: SYNC-460.1 唯讀副本的群組名稱、成員和分類，存檔的那一刻擋下

IF 使用者要改一個群組的名稱、成員或分類，而存檔的那一刻這個群組已經是唯讀副本（SYNC-302.1），不論原因是不是成員、退出還是授權失效（SYNC-300.1、SYNC-301.1，sharing 的 SHARING-276.2）——例如表單是它成為唯讀副本之前打開的，或它剛成為唯讀副本、畫面還沒照新的資料重畫——THEN the mobile app SHALL 不存：這個群組的名稱、成員、前成員、分類和支出的分類都和之前一樣，不寫事件，待上傳的事件和之前一樣；並跳出標題「Read-only Copy」的提示框，內容依要改的是什麼：名稱是「This group is a read-only copy. Its name can't be changed.」，成員是「This group is a read-only copy. Its members can't be changed.」，分類是「This group is a read-only copy. Its categories can't be changed.」，和存它的支出和還款時的提示框是同一種（ledger 的 LEDGER-221.1、LEDGER-376.1）。要改名稱，是在 Rename Group 存檔；要改成員，是在 Rename Member 存檔、在 Members 的名稱欄位按 Return 新增成員（groups 的 GROUPS-29.2；在「Add Back」的提示框按「Add Back」也算），或在 Members 選「Remove from Group」把沒有手機的成員移出（groups）；要改分類，是在 Group Categories 新增、修改、封存、還原或刪除分類，或把一個分類的支出搬到另一個分類（categories），或在 New Expense 或 Edit Expense 的分類清單用「+ Add New Category」新增（ledger）：唯讀副本的支出的 Edit Expense 打得開，按 Save 才擋下（LEDGER-221.1），選著這個群組的 New Expense 也可能在它成為唯讀副本之前就開著，這兩個表單的分類清單都不能替副本加分類。這個檢查和存檔在同一個 SQLite transaction 裡，照那一刻本機資料裡的狀態，不照畫面上次讀到的，和 Use Mine 一樣（SYNC-441.1）；讓這個群組成為唯讀副本的那次同步也封存或刪除了要改、封存、還原或刪除的分類，或搬支出時要搬出或搬去的分類時也一樣，跳出的是這個提示框，不是分類存不進去的提示框（categories 的 CATEGORIES-16.1、CATEGORIES-41.1）。提示框跳出時，開著的表單——Rename Group、Rename Member、New Category 和 Edit Category——保持開啟並保留輸入，和 Edit Expense 一樣（LEDGER-221.1）；搬支出時，「Move <名稱> Expenses」的清單也保持開啟，列出的分類不變，和搬移存不進去時一樣（categories 的 CATEGORIES-41.1）。沒有表單也沒有這個清單開著的 Members 和 Group Categories 照這時的資料重畫，只能看（groups 的 GROUPS-156.2、categories 的 CATEGORIES-60.1）：Members 只列出成員，唯讀副本的 Members 沒有「Add Member」，所以名稱欄位和裡面還沒加入的名稱都不在了，它不算留著的表單。不是唯讀副本的群組和個人空間的分類照常存；封存和還原唯讀副本只改這支手機上的顯示，不在此限（groups 的 GROUPS-153.1）。

#### Scenario: Rename Group 開著時成為唯讀副本

- **WHEN** 名字是「Taylor」，共同帳本 Brisbane 的 Rename Group 開著時，這支手機同步，API 說它不是 Brisbane 的成員（SYNC-300.1）；把名稱改成「Brissie」後按 Save
- **THEN** 跳出「Read-only Copy」和「This group is a read-only copy. Its name can't be changed.」；Rename Group 仍開著，欄位是「Brissie」；群組仍叫 Brisbane，待上傳的事件沒有多

#### Scenario: Rename Member 開著時成為唯讀副本

- **WHEN** Casey 的 Rename Member 開著時 Brisbane 成為唯讀副本；把名字改成「Kasey」後按 Save
- **THEN** 跳出「Read-only Copy」和「This group is a read-only copy. Its members can't be changed.」；Rename Member 仍開著，欄位是「Kasey」；成員仍是 Taylor、Casey 和 Blake，待上傳的事件沒有多

#### Scenario: 唯讀副本的支出的表單裡新增分類

- **WHEN** Brisbane 的 Lunch 的 Edit Expense 開著時 Brisbane 成為唯讀副本；在表單的分類清單選「+ Add New Category」，名稱填「Flights」後按 Add
- **THEN** 跳出「Read-only Copy」和「This group is a read-only copy. Its categories can't be changed.」；New Category 仍開著，名稱是「Flights」；Brisbane 沒有分類 Flights，待上傳的事件沒有多

#### Scenario: New Expense 選著的群組成為唯讀副本之後新增分類

- **WHEN** New Expense 開著、群組選了 Brisbane 時 Brisbane 成為唯讀副本；在表單的分類清單選「+ Add New Category」，名稱填「Flights」後按 Add
- **THEN** 跳出「Read-only Copy」和「This group is a read-only copy. Its categories can't be changed.」；New Category 仍開著，名稱是「Flights」；Brisbane 沒有分類 Flights，待上傳的事件沒有多

#### Scenario: Members 還沒重畫時新增和移出成員

- **WHEN** Brisbane 的 Members 開著，Brisbane 成為唯讀副本，原因是退出、授權失效或不是成員，Members 還沒重畫時：在名稱欄位輸入「Dana」後按 Return；或輸入前成員的名字，在「Add Back」的提示框按「Add Back」；或替沒有手機的 Blake 選「Remove from Group」
- **THEN** 三種都跳出「Read-only Copy」和「This group is a read-only copy. Its members can't be changed.」；成員和前成員都和之前一樣，待上傳的事件沒有多；之後 Members 只列出成員，沒有名稱欄位和「Add Member」，成員列都不是按鈕

#### Scenario: Group Categories 還沒重畫時改分類

- **WHEN** Brisbane 的 Group Categories 開著，Lunch 的分類是 Food & Dining，Brisbane 成為唯讀副本，原因是退出、授權失效或不是成員，畫面還沒重畫時：新增「Flights」；或把 Other 改名為「Misc」；或封存 Food & Dining；或刪除 Other；或把 Food & Dining 的支出搬到 Shopping；或還原之前封存的 Food & Dining
- **THEN** 每一種都跳出「Read-only Copy」和「This group is a read-only copy. Its categories can't be changed.」；Brisbane 的分類和 Lunch 的分類都和之前一樣，待上傳的事件沒有多；新增和改名時 New Category 和 Edit Category 仍開著，名稱是輸入的；搬支出時「Move Food & Dining Expenses」仍開著；封存、刪除和還原之後，Group Categories 最上面是「Read-only copy. Categories are read-only.」

#### Scenario: 同一次同步也封存或刪除了那個分類

- **WHEN** Brisbane 的 Group Categories 開著，Lunch 的分類是 Food & Dining，畫面還沒重畫時 Brisbane 成為唯讀副本，同一次同步也：封存了 Shopping，之後把 Food & Dining 的支出搬到 Shopping；或刪除了 Shopping，之後同樣搬；或封存了 Food & Dining，之後同樣搬；或刪除了 Food & Dining，之後同樣搬；或刪除了 Other，之後在同步前就開著的 Edit Category 把 Other 改名為「Misc」；或在同步前就開著的提示框封存 Food & Dining 或刪除 Other，而同步刪除了它；或刪除了之前封存的 Food & Dining，之後還原 Food & Dining
- **THEN** 每一種都跳出「Read-only Copy」和「This group is a read-only copy. Its categories can't be changed.」，沒有「Unable to Save Category」或「Unable to Update Category」；Lunch 的分類是那次同步留下的：同步刪除了 Food & Dining 時是 Brisbane 的 Uncategorized（SYNC-41.1），其他時候仍是 Food & Dining；待上傳的事件沒有多；改名時 Edit Category 仍開著，名稱是「Misc」；搬支出時「Move Food & Dining Expenses」仍開著

#### Scenario: 別的群組和個人空間照常

- **WHEN** Brisbane 成為唯讀副本之後，把還不是共同帳本的 Tokyo 改名為「Kyoto」，在 Tokyo 加入成員 Dana，在個人空間新增分類「Gym」
- **THEN** 三件事都存下了，沒有跳出提示框

#### Scenario: 另一個共同帳本照常

- **WHEN** Tokyo 也是這支手機在裡面的共同帳本；Brisbane 成為唯讀副本之後，把 Tokyo 改名為「Kyoto」，在 Kyoto 加入成員 Dana，在 Kyoto 的 Group Categories 新增分類「Flights」
- **THEN** 三件事都存下了，沒有跳出提示框；Kyoto 仍是這支手機在裡面的共同帳本，不是唯讀副本

### Requirement: SYNC-376.1 共同帳本成為唯讀副本時，開著的 Invite 關閉，撤回也不送出

WHEN 共同帳本成為唯讀副本，不管原因（groups 的 GROUPS-155.5 列出的那幾種）和是哪一次同步或哪一個操作讓它成為唯讀副本，而它的 Invite 開著，the mobile app SHALL 關閉 Invite，回到 Members，和 Invite 顯示的邀請被永久刪除時一樣（SYNC-81.1），不跳出提示框，不送任何請求；Members 這時照 GROUPS-156.2 只能看，沒有「Invite with Link」。IF 使用者在「Revoke Link?」（sharing 的 SHARING-102.1）按「Revoke」，而這時這個群組已經是唯讀副本——提示框是它成為唯讀副本之前跳出的——THEN the mobile app SHALL 不送撤回的請求（SYNC-302.1），不寫事件，也不跳出「Unable to Revoke Link」（SHARING-103.1）。這支手機存著的它的邀請留在本機資料裡，和唯讀副本的其他紀錄一樣不改（SYNC-302.1）。

#### Scenario: 被移除時 Invite 開著

- **WHEN** Brisbane 的 Invite 顯示別支手機建立的邀請時，這支手機同步，API 說它不是 Brisbane 的成員（SYNC-300.1）
- **THEN** Invite 關閉，顯示 Members，沒有「Invite with Link」；沒有跳出提示框；API 沒有收到撤回的請求

#### Scenario: 被接手時 Invite 開著

- **WHEN** Brisbane 的 Invite 顯示別支手機建立的邀請時，這支手機同步，API 說另一支手機接手了它在 Brisbane 的位置（SYNC-330.2）
- **THEN** Invite 關閉，顯示 Members，沒有「Invite with Link」；沒有跳出提示框；API 沒有收到撤回的請求

#### Scenario: Revoke Link? 開著時

- **WHEN** 在 Brisbane 的 Invite 按「Revoke Link」，「Revoke Link?」還開著時，這支手機同步，API 說它不是 Brisbane 的成員；接著按「Revoke」
- **THEN** API 沒有收到撤回的請求；沒有跳出「Unable to Revoke Link」；待上傳的事件沒有多

### Requirement: SYNC-304.1 鑰匙世代比已經收過的小的事件不套用

IF 下載的一頁裡，有事件的鑰匙世代比這支手機在這個共同帳本收過的最大鑰匙世代小，THEN the mobile app SHALL 不解開也不套用它，留下和 SYNC-31.2 一樣的不套用的紀錄，原因是鑰匙世代，內容是空值；它沒有交去判定（SYNC-28.3），所以上傳的裝置 ID 是這支手機的也不記成沒有套用的變更（SYNC-350.1），本機資料沒有任何地方退回；cursor 照常移到它之後，它後面的事件照常套用。這支手機在一個共同帳本收過的最大鑰匙世代，是它存下的每一頁裡事件的鑰匙世代的最大值，記在本機資料，還沒有存過任何一頁時是 0；匯入快照不改它，本機資料回到較早的樣子時它跟著回去（SYNC-92.2）。API 只收現在的鑰匙世代的上傳，換鑰匙只往上換（SHARING-252.1），所以照規定運作的 API 回傳的事件，鑰匙世代不會往下：離開了的手機用舊鑰匙寫的事件就算被放進群組，也沒有手機會套用。

#### Scenario: 換過鑰匙之後出現舊世代的事件

- **WHEN** Taylor 的手機有 Brisbane 鑰匙世代 1 和 2 的群組鑰匙；API 回傳的一頁依序是鑰匙世代 1 的 Lunch、鑰匙世代 2 的 Taxi，和用鑰匙世代 1 的群組鑰匙加密、鑰匙世代是 1 的 Coffee
- **THEN** Brisbane 有 Lunch 和 Taxi，沒有 Coffee；留下一筆不套用的紀錄，是 Coffee 的事件 ID、上傳的裝置 ID 和收到時間，原因是鑰匙世代，內容是空值；cursor 是 3

#### Scenario: 之後的事件照常套用

- **WHEN** 接著 API 回傳鑰匙世代 2 的 Supper
- **THEN** Brisbane 有 Supper

#### Scenario: 同一個世代和更大的世代

- **WHEN** API 回傳的一頁依序是鑰匙世代 1、1、2、2 的四個事件
- **THEN** 四個都套用了，沒有不套用的紀錄

#### Scenario: 沒有那個世代的鑰匙也一樣

- **WHEN** Taylor 的手機只有鑰匙世代 2 的群組鑰匙，收過鑰匙世代 2 的事件；API 回傳鑰匙世代 1 的 Coffee
- **THEN** 留下原因是鑰匙世代的紀錄，cursor 移到它之後；這次同步沒有因為少了鑰匙世代 1 的群組鑰匙停下來（SYNC-73.1）

#### Scenario: 重新啟動之後

- **WHEN** Taylor 的手機收過鑰匙世代 2 的事件之後重新啟動 app；API 回傳鑰匙世代 1 的 Coffee
- **THEN** Coffee 沒有套用，留下原因是鑰匙世代的紀錄

#### Scenario: 這支手機上傳的

- **WHEN** Taylor 的手機收過鑰匙世代 2 的事件；API 回傳鑰匙世代 1 的 Coffee，上傳的裝置 ID 是 Taylor 的手機的
- **THEN** Coffee 沒有套用，留下原因是鑰匙世代的紀錄；Brisbane 沒有沒有套用的變更

### Requirement: SYNC-305.1 套用了鑰匙世代比較新的事件時，這支手機的鑰匙世代跟上

WHEN 手機 app 存下下載的一頁，而這一頁裡它解開的事件——套用的和判定不套用的都算——有鑰匙世代比本機資料記著的這支手機在這個共同帳本的鑰匙世代（SYNC-94.1）大的，the mobile app SHALL 在存下這一頁的同一個 SQLite transaction 裡，把那個鑰匙世代改成其中最大的那一個。本機資料回到較早的樣子之後（SYNC-92.2），secure store 裡的群組鑰匙比本機資料記著的世代新：手機 app 不到 secure store 裡找有哪些鑰匙（SYNC-94.1），是靠解得開的事件知道自己有那一把；沒有事件可以解、要向 API 拿鑰匙之前，它照名稱讀下一個世代的那一把（sharing 的 SHARING-278.1）。這樣之後的上傳一開始就用對的鑰匙世代，拿鑰匙時的 `after` 也接在這支手機真正有的最後一把之後（sharing 的 SHARING-278.1、SHARING-279.1）；不這樣的話，API 給它的下一個 box 的鑰匙世代不是它記著的世代加 1，它永遠存不下那把鑰匙。

#### Scenario: 本機資料回到換鑰匙之前

- **WHEN** Taylor 的手機在鑰匙世代 1 時留下本機資料的複本；之後 Brisbane 換了兩次鑰匙，這支手機存下鑰匙世代 2 和 3 的群組鑰匙；本機資料換回那份複本，再同步
- **THEN** 同步之後這支手機的鑰匙世代是 3；接著新增 Lunch 並同步，第一個上傳的鑰匙世代就是 3，API 存下了它

#### Scenario: 之後再換鑰匙

- **WHEN** 接著 Brisbane 又換了一次鑰匙，Taylor 的手機同步
- **THEN** 拿鑰匙的請求的 `after` 是 3；這支手機存下鑰匙世代 4 的群組鑰匙，那個世代的事件套用了

#### Scenario: 沒有比較新的事件

- **WHEN** 下載的一頁裡，事件的鑰匙世代都不比這支手機的鑰匙世代大
- **THEN** 這支手機的鑰匙世代不變

### Requirement: SYNC-306.2 成為唯讀副本時，比記著的鑰匙世代新的群組鑰匙也刪掉

WHEN 群組成為唯讀副本，the mobile app SHALL 除了 SYNC-302.1 說的那幾把，也刪掉 secure store 裡它比這支手機在它的鑰匙世代新的群組鑰匙：從那個鑰匙世代的下一個起，一個世代接一個世代看 secure store 裡有沒有那個名稱的項目（SYNC-66.1），有就刪掉，值寫得對不對都刪，到第一個沒有項目的世代為止。讀不了一個世代的項目時，當成那個世代沒有項目，不再往上看；刪不掉的那一把留著，接著看下一個世代；群組都照樣成為唯讀副本。本機資料回到較早的樣子之後（SYNC-92.2），secure store 裡的群組鑰匙可以比本機資料記著的世代新（SYNC-305.1）；這支手機還沒跟上就不再是成員時，那幾把也不留在手機上：不再是成員的手機刪掉它每一把群組鑰匙（ADR-0015、ADR-0041）。

#### Scenario: 本機資料回到換鑰匙之前，接著被移除

- **WHEN** Dana 的手機在鑰匙世代 1 時留下本機資料的複本；之後 Brisbane 換了鑰匙，這支手機存下鑰匙世代 2 的群組鑰匙；本機資料換回那份複本；它再同步之前，Taylor 的手機把它移除了；之後它同步
- **THEN** Brisbane 是唯讀副本，原因是不是成員；secure store 裡沒有 `group-key.<Brisbane 的群組 ID>.1`，也沒有 `group-key.<Brisbane 的群組 ID>.2`

#### Scenario: 讀不了的項目

- **WHEN** 和上一個情境一樣，只是 secure store 裡另外有鑰匙世代 3 的群組鑰匙；它同步時，secure store 讀不了 `group-key.<Brisbane 的群組 ID>.2` 這個項目
- **THEN** Brisbane 是唯讀副本，原因是不是成員；secure store 裡沒有 `group-key.<Brisbane 的群組 ID>.1`，`group-key.<Brisbane 的群組 ID>.2` 和 `group-key.<Brisbane 的群組 ID>.3` 都還在

#### Scenario: 刪不掉的項目

- **WHEN** 和上一個情境一樣，secure store 讀得了每個項目，只是刪不掉 `group-key.<Brisbane 的群組 ID>.2`
- **THEN** Brisbane 是唯讀副本，原因是不是成員；secure store 裡還有 `group-key.<Brisbane 的群組 ID>.2`，沒有 `group-key.<Brisbane 的群組 ID>.1` 和 `group-key.<Brisbane 的群組 ID>.3`

### Requirement: SYNC-310.1 成員手機列出群組每支成員手機上次同步的時間

WHEN 成員手機送 `GET /groups/<群組 ID>/devices`，the API SHALL 回答狀態碼 200 和 `{"devices":[…]}`：這個群組這時的每一支成員手機各一項，送請求的那一支也在裡面，依裝置 ID 從小到大（SYNC-1.1 比裝置 ID 的比法）；每一項剛好有 `deviceId` 和 `syncedAtMs` 兩個欄位，`syncedAtMs` 是 API 記著的那支手機在這個群組的進度的時間（SYNC-58.1），沒有進度的手機是 `null`。進度的時間不只來自得到一頁的下載：被同意加入的手機，是同意那一刻的時間（sharing 的 SHARING-173.2），到它自己下載才換掉；得到需要快照或從這裡接著的回答的下載也記（SYNC-136.2、SYNC-171.1）。所以它說的是那支手機最後一次為這個群組的事件找過 API 而被受理、或被同意加入的時間，不是它最後一次拿到資料的時間；`null` 只有建立群組之後沒有下載過的手機才有。回應帶著 `Cache-Control: no-store`。這是簽名的請求，先通過 sharing 的檢查。這個請求不改資料庫裡這個群組的任何東西：不記進度，也不改誰在等快照（SYNC-162.1），所以問上次同步的時間不算同步；API 也不為它多存什麼（SYNC-61.6）。群組需要換鑰匙時（sharing 的 SHARING-256.1）照常回答。

#### Scenario: 三支成員手機

- **WHEN** Casey 的手機建立 Brisbane，之後 Taylor 的和 Dana 的手機成為它的成員手機；Taylor 的手機在 T+1,000 從 cursor 0 下載，Casey 的手機在 T+2,000 從 cursor 0 下載，Dana 的手機沒有下載過；Taylor 的手機在 T+3,000 送 `GET /groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8/devices`
- **THEN** 回應是 200，`devices` 有三項，依裝置 ID 從小到大，不是依加入的先後：Taylor 的手機的 `syncedAtMs` 是 1794983521000，Casey 的是 1794983522000，Dana 的是 `null`；每一項只有 `deviceId` 和 `syncedAtMs`；標頭有 `Cache-Control: no-store`

#### Scenario: 新的蓋掉舊的

- **WHEN** 接著 Casey 的手機在 T+4,000 再下載一次，Taylor 的手機再問
- **THEN** Casey 的手機的 `syncedAtMs` 是 1794983524000

#### Scenario: 上傳和被拒絕的下載不算

- **WHEN** Casey 的手機的進度是 T+2,000；它在 T+5,000 上傳一個事件，在 T+6,000 送一個沒有帶 cursor 的下載；Taylor 的手機再問
- **THEN** Casey 的手機的 `syncedAtMs` 仍是 1794983522000

#### Scenario: 被同意加入、還沒有同步過的手機

- **WHEN** Taylor 的手機建立 Brisbane，沒有下載過；它在 T+1,000 同意 Casey 的手機的申請（sharing 的 SHARING-173.2）；Casey 的手機還沒有送過任何下載，Taylor 的手機問
- **THEN** `devices` 是 Taylor 的手機、`syncedAtMs` 是 `null`，和 Casey 的手機、`syncedAtMs` 是 1794983521000

#### Scenario: 得到需要快照的回答的手機

- **WHEN** Brisbane 的五個事件在清除裡都刪了；API 的時間是 T+31D 時，Casey 的手機從 cursor 2 下載，得到需要快照的回答；Taylor 的手機問
- **THEN** Casey 的手機的 `syncedAtMs` 是 T+31D 的毫秒：它沒有得到一頁，API 仍記下了它的進度

#### Scenario: 問不算同步

- **WHEN** Taylor 的手機的進度是 cursor 0 和 T+1,000；Taylor 的手機在 T+9,000 問，Casey 的手機也問
- **THEN** 兩個回應裡 Taylor 的手機的 `syncedAtMs` 都是 1794983521000；資料庫裡 Brisbane 的每支成員手機的進度、是不是在等快照和記成是的時間都和問之前一樣

#### Scenario: 別的群組

- **WHEN** Taylor 的手機也是 Tokyo 的成員手機，在 T+7,000 下載 Tokyo；Blake 的手機只是 Tokyo 的成員手機；Taylor 的手機問 Brisbane 的，再問 Tokyo 的
- **THEN** Brisbane 的回應沒有 Blake 的手機，Taylor 的手機的 `syncedAtMs` 是 1794983521000；Tokyo 的回應有 Taylor 的和 Blake 的兩項，Taylor 的手機的是 1794983527000

#### Scenario: 離開的手機不在裡面

- **WHEN** Casey 的手機退出 Brisbane（sharing 的 SHARING-254.1）之後，Taylor 的手機問
- **THEN** 回應是 200，`devices` 只有 Taylor 的和 Dana 的：群組這時需要換鑰匙，照常回答

### Requirement: SYNC-311.1 列出成員手機的請求寫得不對，或不是成員手機送的

IF 列出成員手機的請求（SYNC-310.1）寫得不對，也就是群組 ID 不是小寫的第 4 版 UUID，或網址帶了查詢，THEN the API SHALL 拒絕，原因是內容不對；IF 送請求的手機不是這個群組的成員手機，沒有這個群組時也一樣，THEN the API SHALL 拒絕，原因是不是成員，回應和從來不是成員手機的手機的下載被這樣拒絕時一模一樣（SYNC-49.3）：被接手的手機得到的也是這樣，不帶標頭 `x-replaced`（sharing 的 SHARING-305.1）。兩個問題都有時，回報的是這個順序裡最前面的原因：sharing 對簽名的請求的檢查、內容不對、不是成員（SYNC-60.3 的順序）。被拒絕的請求不回傳任何一支成員手機的裝置 ID 和時間。

#### Scenario: 寫得不對

- **WHEN** Taylor 的手機列出成員手機時，群組 ID 是大寫的 `9B2F6C1E-8D47-4F3A-B1C5-2E7D90A4F6B8` 或 `brisbane`；或網址後面帶 `?x=1` 或 `?after=0`
- **THEN** 都被拒絕，原因是內容不對（400）

#### Scenario: 不是成員手機

- **WHEN** Blake 的手機註冊過，不是 Brisbane 的成員手機，它列出 Brisbane 的成員手機；Taylor 的手機列出一個沒有人建立過的群組的成員手機
- **THEN** 兩個請求都被拒絕，原因是不是成員（403），回應的內容只有那個原因

#### Scenario: 寫法先於是不是成員

- **WHEN** Blake 的手機列出 Brisbane 的成員手機，網址後面帶 `?x=1`
- **THEN** 被拒絕，原因是內容不對

#### Scenario: 沒簽名或沒註冊

- **WHEN** 列出 Brisbane 的成員手機的請求沒帶簽名的四個欄位，或由還沒註冊的手機簽名
- **THEN** 被拒絕，原因是簽名

### Requirement: SYNC-312.1 同樣的路徑配上別的方法，不是列出成員手機的請求

IF 簽名的請求打 `/groups/<群組 ID>/devices` 而方法不是 `GET`，THEN the API SHALL 把它當成路徑沒有路由的請求，回答找不到，不改任何群組。`HEAD` 也一樣：它不是列出成員手機。

#### Scenario: 別的方法

- **WHEN** Taylor 的手機對 `/groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8/devices` 送 `HEAD`、`POST`、`PUT`、`PATCH` 和 `DELETE`
- **THEN** 五個請求都得到找不到（404），不是任何一種拒絕；Brisbane 的成員手機和它們的進度都和之前一樣

### Requirement: SYNC-313.1 手機記下每個共同帳本上次同步的時間

WHEN 一個共同帳本的一個下載得到 cursor 之後的一頁（SYNC-69.2），the mobile app SHALL 記下這個共同帳本上次同步的時間：這時手機的時鐘，以毫秒計，蓋掉之前記的。沒有事件的一頁也算；手機停在其中一個事件、沒有把它存完的一頁也算，不論是停在不認得格式版本的事件（SYNC-74.1）還是沒有鑰匙的事件（SYNC-73.1）：手機連到了群組，那一頁一個事件都沒存下也記。存下事件的一頁，時間和那些事件、cursor 在同一個 SQLite transaction 裡存下（SYNC-70.1）。不是 cursor 之後的一頁的回應（SYNC-71.4）不記，內容像一頁、第一個事件的序號卻不是 cursor 的下一個的，和沒有事件、請求帶的卻不是存下那一刻的 cursor 的，也一樣；別的回應——拒絕、需要快照的回答、從這裡接著的回答和看不懂的回應——和沒有得到回應都不改它；列出成員手機（SYNC-320.1）也不改它。它記在本機資料，每個共同帳本各記各的，重新啟動 app 之後還在；`sync` 匯出 `lastSyncedAt(database, groupId)`，讓手機 app 的其他功能讀得到：還沒有得到過一頁的共同帳本和不是共同帳本的群組是 `null`。

#### Scenario: 得到一頁

- **WHEN** Taylor 的手機的時鐘是 `2026-10-30T04:01:00Z`，它同步 Brisbane，下載得到沒有事件的一頁
- **THEN** Brisbane 上次同步的時間是 1793332860000

#### Scenario: 新的蓋掉舊的

- **WHEN** 接著時鐘是 `2026-10-31T04:01:00Z` 時再同步一次，下載得到帶著 Lunch 的一頁
- **THEN** 上次同步的時間是 1793419260000

#### Scenario: 不是一頁的回應

- **WHEN** Brisbane 上次同步的時間是 1793332860000；一天之後同步，下載沒有得到回應，或得到狀態碼 500，或得到狀態碼 200 和 `{}`，或得到需要快照的回答，或這支手機的 cursor 是 0 而得到的一頁第一個事件的序號是 5
- **THEN** 上次同步的時間都仍是 1793332860000

#### Scenario: 存下這一頁的時候寫入失敗

- **WHEN** 下載得到帶著 Lunch 和 Taxi 的一頁，存下它的時候有一個寫入失敗
- **THEN** 存下這一頁的 transaction 復原時，上次同步的時間和 cursor 都沒有變；這一頁存下之後才失敗時，兩個都是新的

#### Scenario: 停在不認得的事件的一頁

- **WHEN** Brisbane 上次同步的時間是 1793332860000；別支手機上傳了一個格式版本 2 的事件；4 天之後這支手機回到 app，下載得到帶著它的一頁，停在那個事件
- **THEN** 上次同步的時間是 4 天之後的那個時刻，1793678460000；Brisbane 的畫面顯示 SYNC-75.2 的那句話，沒有「Last synced」開頭的那一句

#### Scenario: 列出成員手機

- **WHEN** Brisbane 上次同步的時間是 1793332860000；一天之後打開它的 Members，API 回答了列出成員手機的請求
- **THEN** 上次同步的時間仍是 1793332860000

#### Scenario: 重新啟動

- **WHEN** Brisbane 上次同步的時間是 1793332860000；沒有網路時重新啟動 app
- **THEN** 仍是 1793332860000

#### Scenario: 各記各的，和還沒記過的

- **WHEN** Brisbane 和 Tokyo 都是共同帳本，Osaka 不是；只有 Brisbane 同步過
- **THEN** Brisbane 有上次同步的時間；Tokyo 和 Osaka 的都是 `null`

### Requirement: SYNC-314.1 等快照的共同帳本在畫面上說明

WHILE 一個共同帳本在等快照（SYNC-165.1），而它的畫面不照 SYNC-169.1 顯示等 app 更新的那一行，the mobile app SHALL 在它的畫面顯示一行「This group is out of date. It will catch up after another member opens the app.」，位置照 SYNC-317.2，重新啟動 app 之後、還沒再同步之前也顯示。畫面開著時，它從開始等的那一刻就顯示：同步開頭的下載得到需要快照的回答、手機 app 記下它在等的時候，不必等這次同步結束，也不必重新打開畫面；不再等的時候，也就是存下一頁的時候，不必重新打開畫面就不再顯示。等多久都是這一句：等了很久不另外說明，SYNC-315.1 和 SYNC-316.2 的兩句在等快照時都不顯示（SYNC-317.2）。

#### Scenario: 開始等的那一刻

- **WHEN** Brisbane 的畫面開著；API 清掉了 Taylor 的手機還沒下載的事件，它回到 app，下載得到需要快照的回答，問有沒有快照的請求還沒有得到回應
- **THEN** 不必重新打開，Brisbane 的畫面就顯示「This group is out of date. It will catch up after another member opens the app.」

#### Scenario: 重新啟動之後

- **WHEN** Brisbane 在等快照；沒有網路時重新啟動 app，打開 Brisbane 的畫面
- **THEN** 顯示這句話，沒有 SYNC-316.2 的那一句

#### Scenario: 補上之後

- **WHEN** Brisbane 的畫面顯示這句話；API 開始回答它的下載一頁，它回到 app
- **THEN** 不必重新打開，Brisbane 的畫面就不再顯示這句話

#### Scenario: 等了很久

- **WHEN** Brisbane 在等快照，上次同步的時間是 4 天前；它回到 app，下載又得到需要快照的回答
- **THEN** Brisbane 的畫面只顯示這句話，沒有「Last synced」開頭的那一句

#### Scenario: 等的快照要更新 app

- **WHEN** Brisbane 在等快照，它問到的快照要更新 app 才能匯入（SYNC-169.1）
- **THEN** Brisbane 的畫面顯示「This group has changes from a newer version of the app. Update the app to see them.」，沒有這句話

#### Scenario: 別的群組

- **WHEN** Brisbane 在等快照，Tokyo 也是共同帳本，照常同步
- **THEN** Tokyo 的畫面沒有這句話

### Requirement: SYNC-315.1 很久沒同步的共同帳本在畫面上說明

WHEN 一個共同帳本的一次同步結束，而這時手機的時鐘比它上次同步的時間（SYNC-313.1）晚了 259,200,000 毫秒（3 天）以上，剛好 3 天也算，the mobile app SHALL 從這時起在它的畫面顯示一行：「Last synced 」，加上上次同步的時間在手機時區的日期，用手機地區的日期格式（LEDGER-30.2），再加上「. Pull down to sync.」，位置照 SYNC-317.2，到它的下一次同步結束為止；下一次同步結束時再照這一條看一次，所以得到過一頁的同步結束之後就不再顯示。這次同步怎麼結束的都一樣：沒有得到回應、被拒絕，或得到看不懂的回應。還沒有上次同步的時間的共同帳本不顯示。句子裡的日期是判定那一刻的上次同步的時間，之後到下一次同步結束為止都不變。它不記在本機資料：重新啟動 app 之後，要到這個共同帳本的一次同步結束才再顯示；畫面開著時，不必重新打開就顯示和消失。換不成鑰匙的手機（sharing 的 SHARING-275.1）沒有另外的提示：它得不到一頁，滿 3 天之後顯示的就是這一句。

#### Scenario: 三天沒有網路

- **WHEN** Brisbane 上次同步的時間是 `2026-10-30T04:01:00Z`，之後沒有網路；時鐘是 `2026-11-02T04:01:00Z` 時回到 app，Brisbane 的畫面開著
- **THEN** 不必重新打開，Brisbane 的畫面就顯示「Last synced Oct 30, 2026. Pull down to sync.」，沒有 SYNC-316.2 的那一句

#### Scenario: 還不到三天

- **WHEN** 同樣的情況下，時鐘是 `2026-11-02T04:00:59.999Z` 時回到 app
- **THEN** 沒有「Last synced」開頭的那一句；顯示的是 SYNC-316.2 的那一句

#### Scenario: API 一直沒有給一頁

- **WHEN** Brisbane 上次同步的時間是 `2026-10-30T04:01:00Z`；4 天之後回到 app，API 對它的下載回答狀態碼 500
- **THEN** Brisbane 的畫面顯示「Last synced Oct 30, 2026. Pull down to sync.」

#### Scenario: 換不成鑰匙的手機

- **WHEN** Brisbane 上次同步的時間是 `2026-10-30T04:01:00Z`；之後 API 說 Brisbane 需要換鑰匙，`devices` 裡有一支這支手機的名冊裡沒有紀錄的手機；一天之後回到 app，4 天之後再回到 app
- **THEN** 一天之後 Brisbane 的畫面沒有關於同步的話；4 天之後顯示「Last synced Oct 30, 2026. Pull down to sync.」

#### Scenario: 同步到了之後

- **WHEN** Brisbane 的畫面顯示「Last synced Oct 30, 2026. Pull down to sync.」；網路恢復之後回到 app
- **THEN** 不必重新打開，這句話就不再顯示

#### Scenario: 日期照手機的時區

- **WHEN** 手機在台北，Brisbane 上次同步的時間是 `2026-10-30T16:30:00Z`；之後沒有網路，5 天之後回到 app
- **THEN** 顯示「Last synced Oct 31, 2026. Pull down to sync.」

#### Scenario: 重新啟動

- **WHEN** Brisbane 上次同步的時間是 4 天前；沒有網路時重新啟動 app，打開 Brisbane 的畫面
- **THEN** app 打開時的那次同步結束之後，Brisbane 的畫面顯示「Last synced Oct 30, 2026. Pull down to sync.」

#### Scenario: 還沒有上次同步的時間

- **WHEN** Brisbane 剛變成共同帳本，還沒有得到過一頁；沒有網路，5 天之後回到 app
- **THEN** 沒有「Last synced」開頭的那一句；顯示的是 SYNC-316.2 的那一句

### Requirement: SYNC-316.2 最近一次同步沒有得到回應的共同帳本在畫面上說明

WHEN 一個共同帳本的一次同步結束，而它停在一個沒有得到回應的請求：這次同步的最後一個請求沒有得到回應，不論是下載（SYNC-71.4）、上傳（SYNC-78.2），還是等不到回應而放棄的請求（SYNC-97.1）；最後替別支成員手機上傳的快照（SYNC-166.1）不算在內，落後的手機問快照的請求沒有得到回應時共同帳本在等快照，顯示的是 SYNC-314.1 的那一句（SYNC-317.2）——the mobile app SHALL 從這時起在它的畫面顯示一行「Connect to the internet to sync this group. New changes stay on this phone until then.」，位置照 SYNC-317.2，到它的下一次同步結束為止；下一次同步不是這樣結束的，就不再顯示。一個上傳沒有得到回應，這次同步卻照 SYNC-160.2 接著下載，而這個下載得到了回應時，這次同步不是停在沒有得到回應的請求，所以不顯示：手機這時連得到 API，沒有送出的支出照 ledger 的 LEDGER-240.1 顯示時鐘，下一次同步再送。被拒絕和看不懂的回應不是沒有得到回應。它不記在本機資料：重新啟動 app 之後，要到這個共同帳本的一次同步這樣結束才再顯示；畫面開著時，不必重新打開就顯示和消失。同步沒有做完時仍不跳出提示框（SYNC-88.1）。

#### Scenario: 沒有網路時存檔

- **WHEN** Brisbane 的畫面開著，沒有網路時新增 Dinner
- **THEN** 表單關閉，Brisbane 的畫面有 Dinner 的卡片，提示裡顯示「Connect to the internet to sync this group. New changes stay on this phone until then.」；沒有提示框

#### Scenario: 網路恢復之後

- **WHEN** 接著網路恢復，把 app 留在背景再回來
- **THEN** 不必重新打開，Brisbane 的畫面就不再顯示這句話

#### Scenario: 上傳沒有得到回應

- **WHEN** 新增 Dinner，這次同步的下載 API 照常回答，上傳的回應沒有送到
- **THEN** Brisbane 的畫面顯示這句話

#### Scenario: 等不到回應

- **WHEN** Brisbane 的畫面開著，回到 app 時 API 一直沒有回答它的下載；過了 59 秒，再過 2 秒
- **THEN** 59 秒時沒有這句話；之後顯示

#### Scenario: 後一批上傳沒有得到回應，上傳之後的下載得到回應

- **WHEN** Taylor 的手機有 101 個待上傳的事件，同步時 API 確認了第一個上傳，第二個上傳的請求沒有送到 API，上傳之後的下載 API 照常回答
- **THEN** 這次同步的最後一個請求得到了回應：Brisbane 的畫面沒有這句話，1 個事件仍待上傳

#### Scenario: 上傳之後的下載也沒有得到回應

- **WHEN** 和上一個情境一樣，只是上傳之後的下載也沒有得到回應
- **THEN** Brisbane 的畫面顯示這句話

#### Scenario: 被拒絕和看不懂的回應

- **WHEN** 回到 app 時，API 對 Brisbane 的下載回答狀態碼 500，或狀態碼 403 而內容不是事件 API 的拒絕，或狀態碼 200 和 `{}`
- **THEN** Brisbane 的畫面都沒有這句話

#### Scenario: 別的群組

- **WHEN** Brisbane 和 Tokyo 都是共同帳本；回到 app 時只有 Brisbane 的下載沒有得到回應
- **THEN** Brisbane 的畫面顯示這句話，Tokyo 的沒有

#### Scenario: 重新啟動

- **WHEN** 沒有網路時重新啟動 app，打開 Brisbane 的畫面
- **THEN** app 打開時的那次同步結束之後，顯示這句話

### Requirement: SYNC-317.2 同步狀態的三句話最多顯示一句，平常都不顯示

The mobile app SHALL 讓 SYNC-314.1、SYNC-315.1 和 SYNC-316.2 的三句話，在一個共同帳本的畫面上最多顯示一句：照 SYNC-314.1 要顯示時只顯示它；否則照 SYNC-315.1 要顯示時只顯示它；否則才顯示 SYNC-316.2 的；共同帳本在等快照、而它的畫面照 SYNC-169.1 顯示等 app 更新的那一行時，三句都不顯示。這一句在它的畫面的提示裡（groups 的 GROUPS-177.1），在 SYNC-75.2 和 SYNC-83.2 的那兩句話下面，GROUPS-107.3、GROUPS-170.3 和 GROUPS-130.2 的按鈕上面，封存的共同帳本顯示在唯讀的提示（GROUPS-55.3）上面。三句都不必顯示時，共同帳本的畫面上沒有任何關於同步的字和圖示，同步正在進行時也沒有；往下拉時的更新指示（SYNC-318.1）和還沒上傳的支出的時鐘（LEDGER-240.1）除外。唯讀副本的畫面（GROUPS-155.5）和不是共同帳本的群組的畫面都不顯示這三句，原本顯示著的，成為唯讀副本之後也不再顯示；別的群組的畫面只看自己的。

#### Scenario: 一切正常

- **WHEN** Brisbane 是共同帳本，同步得到一頁；打開 Brisbane 的畫面，之後新增 Dinner，API 還沒有回答這次同步的下載
- **THEN** 兩個時候畫面上都沒有提示：沒有這三句的任何一句，也沒有 SYNC-75.2 和 SYNC-83.2 的那兩句

#### Scenario: 和等 app 更新、群組滿了的兩句

- **WHEN** Brisbane 停在格式版本 2 的事件，上傳因為群組滿了被拒絕；之後沒有網路時回到 app
- **THEN** 提示由上而下是 SYNC-75.2 的那句話、SYNC-83.2 的那句話和「Connect to the internet to sync this group. New changes stay on this phone until then.」

#### Scenario: 和按鈕

- **WHEN** Brisbane 有一筆掛著標記的支出（GROUPS-107.3）；沒有網路時回到 app
- **THEN** 提示由上而下是「Connect to the internet to sync this group. New changes stay on this phone until then.」和「1 expense needs review」

#### Scenario: 封存的共同帳本

- **WHEN** 封存 Brisbane 之後，沒有網路時回到 app，從 Archived Groups 打開它的畫面
- **THEN** 提示由上而下是「Connect to the internet to sync this group. New changes stay on this phone until then.」、「Archived group. Expenses and allocations are read-only.」和「Restore Group」按鈕

#### Scenario: 成為唯讀副本之後

- **WHEN** Brisbane 的畫面顯示「Last synced Oct 30, 2026. Pull down to sync.」；之後 API 對它的下載回答不是成員，它回到 app
- **THEN** Brisbane 的畫面是唯讀副本的橫幅（GROUPS-155.5），沒有這三句的任何一句

#### Scenario: 不是共同帳本的群組

- **WHEN** Tokyo 不是共同帳本；沒有網路時在 Tokyo 新增 Sushi，把 app 留在背景再回來
- **THEN** Tokyo 的畫面沒有這三句的任何一句，app 沒有發出任何網路請求

### Requirement: SYNC-318.1 在共同帳本的畫面往下拉時同步一次

WHEN 使用者在一個共同帳本的畫面把支出的清單往下拉再放開，也就是系統的下拉更新，the mobile app SHALL 同步這個共同帳本一次（SYNC-68.3），並顯示系統的更新指示，到這次同步結束為止，不論它是怎麼結束的；不跳出提示框，結果照 SYNC-314.1 到 SYNC-317.2 顯示在畫面上。它正在同步時往下拉，不開始第二個同步：照 SYNC-90.1 在那次同步結束之後再同步一次，更新指示到後面那一次結束為止。沒有支出的共同帳本和封存的共同帳本也可以這樣往下拉。往下拉只同步這一個共同帳本。唯讀副本的畫面、不是共同帳本的群組的畫面，和這個 build 沒有設定 API 的網址時（SYNC-93.1）共同帳本的畫面，都不能下拉更新：沒有更新指示，也不發出網路請求。

#### Scenario: 收到別人的修改

- **WHEN** Casey 的手機上傳了 Lunch；Taylor 的手機的 Brisbane 的畫面開著，往下拉
- **THEN** API 收到一個 Brisbane 的下載；Brisbane 的畫面有 Lunch 的卡片，更新指示不再顯示

#### Scenario: 更新指示

- **WHEN** 在 Brisbane 的畫面往下拉，API 還沒有回答這次同步的下載；之後 API 回答
- **THEN** 回答之前顯示更新指示；回答之後不再顯示

#### Scenario: 沒有網路

- **WHEN** 沒有網路時在 Brisbane 的畫面往下拉
- **THEN** 更新指示不再顯示，畫面顯示 SYNC-316.2 的那一句；沒有提示框

#### Scenario: 被移除的手機

- **WHEN** Casey 的手機被移出 Brisbane 之後還沒有同步；它在 Brisbane 的畫面往下拉
- **THEN** Brisbane 成為唯讀副本（SYNC-300.1），畫面顯示唯讀副本的橫幅；之後這個畫面不能下拉更新

#### Scenario: 正在同步時

- **WHEN** 新增 Dinner 之後，API 還沒有回答它的下載時，在 Brisbane 的畫面往下拉；之後 API 才回答
- **THEN** API 回答之前只收到一個請求，更新指示顯示著；之後 Brisbane 一共同步了兩次，沒有同時在進行的，第二次結束之後更新指示才不再顯示

#### Scenario: 沒有支出的和封存的共同帳本

- **WHEN** Brisbane 沒有支出，在它的畫面往下拉；封存 Brisbane 之後，從 Archived Groups 打開它的畫面，往下拉
- **THEN** 兩次 API 都收到一個 Brisbane 的下載

#### Scenario: 只同步這一個

- **WHEN** Brisbane 和 Tokyo 都是共同帳本；在 Brisbane 的畫面往下拉
- **THEN** API 沒有收到 Tokyo 的請求

#### Scenario: 不是共同帳本的群組和唯讀副本

- **WHEN** 打開不是共同帳本的 Tokyo 的畫面；或打開唯讀副本 Brisbane 的畫面
- **THEN** 兩個畫面的清單都沒有下拉更新；app 沒有為它們發出網路請求

#### Scenario: 沒有設定 API 的網址

- **WHEN** build 沒有設定 API 的網址，Brisbane 是共同帳本，打開它的畫面
- **THEN** 清單沒有下拉更新

### Requirement: SYNC-319.1 (manual) 手機上的同步狀態

The mobile app SHALL 讓同步狀態在手機上看得清楚、用得順手：時鐘圖示（LEDGER-240.1）和 SYNC-314.1 到 SYNC-316.2 的三句話在淺色和深色外觀都看得清楚；系統字級最大時，那一句換行顯示完整，不截斷也不重疊，時鐘不擋住標題和金額；在共同帳本的畫面往下拉時，iOS 和 Android 都出現系統的更新指示，放開之後同步、結束時收起，大標題和清單照常捲動；VoiceOver 和 TalkBack 讀得出那一句，並在還沒上傳的支出的卡片讀出「Not sent yet」。

#### Scenario: 飛航模式

- **WHEN** 兩支真的手機在同一個共同帳本裡；一支開飛航模式，新增一筆支出，依序在淺色和深色外觀看群組的畫面和支出清單
- **THEN** 那筆支出的卡片標題後面有時鐘，群組的畫面顯示「Connect to the internet to sync this group. New changes stay on this phone until then.」；關掉飛航模式，在群組的畫面往下拉，更新指示出現又收起，時鐘和那句話都消失，另一支手機回到 app 之後有這筆支出

#### Scenario: 最大的字級和螢幕閱讀器

- **WHEN** 把系統字級調到最大，開飛航模式新增一筆支出；再開著 VoiceOver 或 TalkBack 滑過群組的畫面
- **THEN** 那一句換行顯示完整，卡片上標題、時鐘和金額都不重疊；螢幕閱讀器讀出那一句，卡片讀成一個按鈕，在日期之後讀出「Not sent yet」

### Requirement: SYNC-320.1 打開 Members 時問成員手機上次同步的時間

WHEN 使用者打開一個未封存的共同帳本的 Members，而它有別人是有手機的成員（GROUPS-24.5），the mobile app SHALL 送一個列出成員手機的請求（SYNC-310.1），並用它的回應決定每位這樣的成員上次同步的時間：名冊裡代表他、使用者 ID 不是你的使用者 ID 的別支手機的紀錄（SYNC-251.2），它們的裝置 ID 在回應裡 `syncedAtMs` 不是 `null` 的那幾項裡，最晚的那一個時間；沒有這樣的項時是不知道。回應到之前也是不知道；回應到了，Members 不必關閉再打開就跟著顯示（GROUPS-24.5）。這些時間不存進本機資料：Members 關閉之後不留著，下一次打開再問。IF 這個請求沒有得到回應、被拒絕，或回應看不懂——不是狀態碼 200，或內容不是 SYNC-310.1 的寫法——THEN the mobile app SHALL 當成每一位都不知道，不顯示任何提示，共同帳本也不因此成為唯讀副本（SYNC-300.1 只看同步的下載和上傳）。送出 60 秒之後還沒有收完回應時放棄這個請求，當成沒有得到回應，和 SYNC-97.1 一樣算。沒有別人是有手機的成員的共同帳本、封存的共同帳本、唯讀副本（SYNC-302.1）和不是共同帳本的群組都不問，沒有設定 API 的網址時（SYNC-93.1）也不問。回應裡這支手機自己的那一項，和名冊裡沒有紀錄、或紀錄不代表任何人的裝置 ID 的項，都不用。

#### Scenario: 打開 Members

- **WHEN** Brisbane 是共同帳本，名冊裡 `phone-b` 代表 Casey；API 記著 `phone-b` 上次同步的時間是 `2026-10-27T04:00:00Z`；打開 Brisbane 的 Members
- **THEN** API 收到一個 `GET /groups/<Brisbane 的群組 ID>/devices`；回應到之前 Casey 那一列是「Casey」和「Joined」，到了之後是「Casey」和「Last synced Oct 27, 2026」

#### Scenario: 兩支手機代表同一位成員

- **WHEN** 名冊裡 `phone-b` 和 `phone-c` 都代表 Casey，API 回答它們的 `syncedAtMs` 分別是 `2026-10-27T04:00:00Z` 和 `2026-10-28T04:00:00Z` 的毫秒
- **THEN** Casey 那一列是「Last synced Oct 28, 2026」

#### Scenario: 用你的使用者 ID 代表他的紀錄不算

- **WHEN** 名冊裡 `phone-b` 用使用者 ID `a5e70000-0000-4000-8000-00000000000b` 代表 Casey，`phone-c` 用你的使用者 ID 代表 Casey；API 回答它們的 `syncedAtMs` 分別是 `2026-10-27T04:00:00Z` 和 `2026-10-28T04:00:00Z` 的毫秒
- **THEN** Casey 那一列是「Last synced Oct 27, 2026」

#### Scenario: 沒有進度的手機，和不用的項

- **WHEN** 名冊裡 `phone-b` 代表 Casey、`phone-c` 代表 Blake，`phone-d` 的紀錄原本代表 Blake、後來改成不代表任何人；API 的回應裡 `phone-b` 的 `syncedAtMs` 是 `null`，沒有 `phone-c`，另外有這支手機自己的一項、`phone-d` 的一項和名冊裡沒有紀錄的 `phone-e` 的一項，都有時間
- **THEN** Casey 和 Blake 那兩列的第二行都是「Joined」；你那一列仍是「Taylor (You)」

#### Scenario: 問不到

- **WHEN** 打開 Members 時沒有網路；或 API 回答狀態碼 500；或拒絕它、原因是不是成員；或回答狀態碼 200 和 `{}`、`{"devices":"none"}`、其中一項的 `syncedAtMs` 是字串的 `devices`
- **THEN** Casey 那一列的第二行都是「Joined」；沒有提示框，Brisbane 仍是共同帳本，不是唯讀副本

#### Scenario: 等不到回應

- **WHEN** 打開 Members 時 API 一直沒有回答這個請求；過了 61 秒 API 才回答
- **THEN** Casey 那一列的第二行一直是「Joined」，回答到了也不變

#### Scenario: 每次打開都問，不留著

- **WHEN** Casey 那一列是「Last synced Oct 27, 2026」；關閉 Members 再打開，這次 API 回答的是 `2026-10-28T04:00:00Z`；之後關閉 Members，沒有網路時再打開
- **THEN** 第二次打開時 API 又收到一個請求，Casey 那一列是「Last synced Oct 28, 2026」；第三次打開時第二行是「Joined」；本機資料裡找不到這兩個時間

#### Scenario: 不問的時候

- **WHEN** Brisbane 是共同帳本，沒有別人是有手機的成員，打開它的 Members；或封存有手機的 Casey 在裡面的 Brisbane 之後打開它的 Members；或打開唯讀副本、不是共同帳本的群組的 Members；或 build 沒有設定 API 的網址
- **THEN** app 都沒有送列出成員手機的請求

### Requirement: SYNC-330.2 API 說這支手機被接手或被換機取代時，唯讀副本記著是哪一種

WHEN 共同帳本因為 API 回答不是成員而成為唯讀副本——同步的下載或上傳被這樣拒絕（SYNC-300.1）——而那個回應帶著標頭 `x-replaced`，值剛好是 `takeover` 或 `transfer`（sharing 的 SHARING-305.1、SHARING-317.1），the mobile app SHALL 在把它記成唯讀副本的同一個 SQLite transaction 裡，另外記下這支手機在這個共同帳本是被接手的，還是被換機取代的：別的手機取代了它，代表你原本的那位成員；被換機取代，是使用者自己把它搬到了另一支手機。它成為唯讀副本的原因仍是不是成員，別的都照 SYNC-302.1。這件事記在本機資料，重新啟動之後還在，匯出檔也帶著（backup），`sync` 讓手機 app 的其他功能讀得到（groups 的 GROUPS-155.5）。回應沒有這個標頭，或手機讀到的值不是這兩個之一——大小寫不同，或別的字——都不記；值前後的空白在手機讀標頭時就去掉了（Fetch 的做法），不算不同；因為退出好了或授權失效而成為唯讀副本的也不記；退出的請求被拒絕、原因是不是成員而成為唯讀副本的（sharing 的 SHARING-276.2）也不記，API 不在那個回應上放這個標頭（sharing 的 SHARING-305.1）。唯讀副本不再送請求（SYNC-302.1），所以記下之後不再改；這支手機再加入那個群組時，匯入的快照取代整份副本（sharing 的 SHARING-289.6），這件事也跟著不在了。

#### Scenario: 被接手之後同步

- **WHEN** Casey 的手機被接手了，API 對它在 Brisbane 的下載回答不是成員，回應帶著 `x-replaced: takeover`；它重新啟動 app，之後再重新啟動一次
- **THEN** 第一次，API 收到一個 Brisbane 的下載；之後 Brisbane 是唯讀副本，原因是不是成員，記著它是被接手的；第二次重新啟動之後仍記著，API 沒有收到 Brisbane 的請求

#### Scenario: 上傳時才發現

- **WHEN** Casey 的手機新增 Lunch；這次同步的下載 API 照常回答，上傳被拒絕，原因是不是成員，回應帶著 `x-replaced: takeover`
- **THEN** Brisbane 是唯讀副本，記著它是被接手的；Lunch 還在，它的事件仍是待上傳的事件

#### Scenario: 被移除的手機

- **WHEN** API 對 Casey 的手機在 Brisbane 的下載回答不是成員，回應沒有 `x-replaced`
- **THEN** Brisbane 是唯讀副本，原因是不是成員，沒有記著被接手

#### Scenario: 被換機取代之後同步

- **WHEN** Casey 的手機被換機取代了，API 對它在 Brisbane 的下載回答不是成員，回應帶著 `x-replaced: transfer`；它重新啟動 app，之後再重新啟動一次
- **THEN** 第一次，API 收到一個 Brisbane 的下載；之後 Brisbane 是唯讀副本，原因是不是成員，記著它是被換機取代的，不是被接手的；第二次重新啟動之後仍記著，API 沒有收到 Brisbane 的請求

#### Scenario: 被換機取代的手機上傳時才發現

- **WHEN** Casey 的手機新增 Lunch；這次同步的下載 API 照常回答，上傳被拒絕，原因是不是成員，回應帶著 `x-replaced: transfer`
- **THEN** Brisbane 是唯讀副本，記著它是被換機取代的；Lunch 還在，它的事件仍是待上傳的事件

#### Scenario: 標頭寫成別的樣子

- **WHEN** API 對 Brisbane 的下載回答不是成員，`x-replaced` 的值是 `Takeover`、`take over`、`1`、`takeover-2`、`Transfer`、`transfers` 或 `takeover, transfer`
- **THEN** 每一種 Brisbane 都是唯讀副本，原因是不是成員，都沒有記著被接手，也沒有記著被換機取代

#### Scenario: 值的前後有空白

- **WHEN** API 對 Brisbane 的下載回答不是成員，`x-replaced` 的值是 `takeover` 後面多一個空白
- **THEN** Brisbane 是唯讀副本，記著它是被接手的：手機讀到的值是 `takeover`

#### Scenario: 退出時才發現

- **WHEN** Casey 的手機被接手了，還沒有同步；它按「Leave」，退出之前的同步沒有得到回應，退出的請求被拒絕，原因是不是成員
- **THEN** Brisbane 是唯讀副本，原因是不是成員，沒有記著被接手：退出的回應沒有標頭，橫幅是被移除的那一句（groups 的 GROUPS-155.5）

#### Scenario: 別的共同帳本

- **WHEN** Brisbane 和 Tokyo 都是共同帳本；API 對 Brisbane 的下載回答不是成員、帶著 `x-replaced: takeover`，對 Tokyo 的下載回答不是成員、沒有這個標頭
- **THEN** 兩個都是唯讀副本，只有 Brisbane 記著被接手

#### Scenario: 一個被接手，一個被換機取代

- **WHEN** Brisbane 和 Tokyo 都是共同帳本；API 對 Brisbane 的下載回答不是成員、帶著 `x-replaced: takeover`，對 Tokyo 的帶著 `x-replaced: transfer`
- **THEN** Brisbane 記著被接手，Tokyo 記著被換機取代

#### Scenario: 匯出再匯入

- **WHEN** Brisbane 成為唯讀副本、記著被接手之後匯出；在同一支手機匯入這個匯出檔
- **THEN** Brisbane 仍是唯讀副本，仍記著被接手

#### Scenario: 被換機取代的也帶著

- **WHEN** Brisbane 成為唯讀副本、記著被換機取代之後匯出；在同一支手機匯入這個匯出檔
- **THEN** Brisbane 仍是唯讀副本，仍記著被換機取代

### Requirement: SYNC-321.2 清除刪掉過期的換機

WHEN 清除執行，the API SHALL 刪掉每個沒有完成過、而清除當下已經過期的換機（sharing 的 SHARING-313.2）：還沒有手機同意、API 的時間不比它開始的時間加 600,000 毫秒早的，和有手機同意了、API 的時間不比同意的時間加 3,600,000 毫秒早的；刪的是它的紀錄，連同那筆同意和它列的群組。還沒過期的不刪；完成過的照 SYNC-322.2。刪掉之後，資料庫裡找不到它的換機 ID，對它送的請求得到沒有這個換機。

#### Scenario: 沒有手機同意的

- **WHEN** 一支新手機在 T 開始一個換機；在 T+599,999 清除，在 T+600,000 再清除
- **THEN** 第一次之後那個換機還在；第二次之後資料庫裡找不到它的換機 ID，不論是文字還是它的 32 bytes

#### Scenario: 同意了的

- **WHEN** 一支新手機在 T 開始一個換機，Casey 的手機在 T+500 同意了它；在 T+500+3,599,999 清除，在 T+500+3,600,000 再清除
- **THEN** 第一次之後那個換機和 Casey 的手機的同意都還在；第二次之後資料庫裡找不到它的換機 ID

#### Scenario: 刪掉之後對它送請求

- **WHEN** 同意了、過期的換機被清除刪掉之後，開始它的手機送完成它的請求
- **THEN** 被拒絕，原因是沒有這個換機，不是換機過期了

### Requirement: SYNC-322.2 清除刪掉完成它的手機已經不在它的群組裡的換機的紀錄

WHEN 清除執行，the API SHALL 刪掉每個完成過、而完成它的手機在清除當下已經不是它列的任何一個群組的成員手機的換機的紀錄：換機 ID、開始它和同意它的裝置 ID、時間、它列的群組和它存下的事件的事件 ID 與序號；之後那支手機再送完成換機的請求，得到沒有這個換機（sharing 的 SHARING-316.2）。完成它的手機還是其中一個群組的成員手機時不刪，不管它完成了多久：新手機沒有收到完成換機的回應時，要再送一次才知道已經成功，而它可能很久之後才再打開 app；這筆紀錄在的時候，它不會被告知沒有這個換機，而把 API 當它是成員手機的共同帳本變成唯讀副本。那時它還沒下載的事件可能已經被清除刪掉（SYNC-135.1），它照落後的手機那樣補上（SYNC-164.1、SYNC-171.1）。被換機取代的手機的紀錄不因此刪掉（SYNC-141.6）。

#### Scenario: 完成很久之後

- **WHEN** 一支新手機在 T 完成了一個換機，之後沒有下載過；在 T+30D+1 清除，它完成時存下的事件因為收到超過 30 天被刪掉了；它再送一次同樣的完成換機的請求
- **THEN** 回應和第一次的一樣，序號是那個事件存下時的序號

#### Scenario: 完成它的手機退出了

- **WHEN** 一支新手機完成了一個只列 Brisbane 的換機，之後退出 Brisbane；清除；它再送一次同樣的請求
- **THEN** 被拒絕，原因是沒有這個換機；資料庫裡找不到那個換機 ID；被換掉的手機下載時，回應仍有 `x-replaced: transfer`

#### Scenario: 還在其中一個群組裡

- **WHEN** 一支新手機完成了列著 Brisbane 和 Tokyo 的換機，之後退出 Brisbane；清除；它再送一次同樣的請求
- **THEN** 回應和第一次的一樣

### Requirement: SYNC-323.2 一輪同步的下載和上傳只用它開始時的裝置身分，本機資料被取代之後這一輪就結束

WHEN 一個共同帳本開始一輪同步，the mobile app SHALL 記下那時這支手機的裝置身分的裝置 ID，這一輪的下載和上傳都用那個裝置 ID 和它的 seed 簽；要上傳時裝置身分已經不是那一個，就不上傳。IF 這一輪開始之後，本機資料的全部內容被匯入（backup 的 BACKUP-13.3）或換機（sharing 的 SHARING-352.2）取代了，THEN the mobile app SHALL 結束這一輪：不再送這一輪的下載，也不上傳取代進來的待上傳事件；還沒有回來的下載和上傳的回應到了之後不寫進本機資料，不論它是一頁事件、上傳的確認，還是拒絕；也不因為那個回應把共同帳本記成唯讀副本（SYNC-300.1）、等快照（SYNC-164.1）或別的狀態，不顯示 SYNC-316.2 的那一行；這一輪結束之後不接著拿鑰匙、換鑰匙、替別支手機上傳快照或撤回邀請，也不照它的結果列出申請。取代之前已經讀出待上傳事件的那一次上傳可能照樣送出，它的確認不寫。取代之後的資料從下一輪同步開始（SYNC-89.4 之後的任何一次），用那時的裝置身分。所以沒有哪一輪用一個裝置 ID 下載、用另一個上傳，也沒有哪一頁事件、哪個上傳的確認或拒絕寫進不是它問的那份資料。

這條規則管的是下載和上傳。取代的那一刻這一輪正在問快照或下載快照的分塊（SYNC-164.1）、拿鑰匙（sharing 的 SHARING-278.1）、換鑰匙（SHARING-275.1）、替別支手機上傳快照（SYNC-166.1）或撤回邀請（SHARING-284.1）時，那一件事照它自己的 requirement 做完：它的請求用送出那一刻這支手機的裝置身分簽，它的結果照它自己的條件寫進那時的本機資料，之後這一輪結束。鑰匙是群組的，不論手機上是哪一份資料；快照只在那個共同帳本的 cursor 比快照的序號小時匯入。

#### Scenario: 下載的回應在匯入之後才到

- **WHEN** Taylor 的手機開始同步 Brisbane，下載還沒有得到回應；它匯入自己較早的匯出檔；之後那個下載的回應到了，是一頁有事件 Lunch 的
- **THEN** 本機資料是匯出檔的，沒有 Lunch，Brisbane 的 cursor 是匯出檔的；這一輪沒有再送上傳和第二次下載

#### Scenario: 拒絕的回應在匯入之後才到

- **WHEN** Taylor 的手機開始同步 Brisbane，下載還沒有得到回應；它匯入自己較早的匯出檔；之後那個下載的回應到了，是不是成員
- **THEN** Brisbane 不是唯讀副本

#### Scenario: 下一輪用新的資料

- **WHEN** 接著 Taylor 的手機重新啟動 app
- **THEN** API 收到 Brisbane 的下載，cursor 是匯出檔的

### Requirement: SYNC-360.2 成員手機連上群組的房間

WHEN 成員手機送連上一個群組的房間的請求，也就是 `GET /groups/<群組 ID>/socket` 的 WebSocket 升級請求，the API SHALL 回 101，把這條連線當成這支手機的成員手機的連線，交給這個群組的房間；群組需要換鑰匙時也一樣。升級請求是簽名的請求，和別的請求通過一樣的檢查（sharing 的 SHARING-31.2），算在這支手機一分鐘的 60 個請求裡（SHARING-37.1）；連上之後的訊息不簽名，也不算在裡面。回的 101 不帶 `Sec-WebSocket-Extensions`，請求要求了壓縮也一樣。IF 群組 ID 不是小寫的第 4 版 UUID，網址帶了查詢，或這個 `GET` 不是 WebSocket 升級請求，THEN the API SHALL 拒絕，原因是內容不對。路徑後面只有 `?`、沒有別的字元的請求輪不到這一條：這樣的路徑組不出要簽的 bytes（sharing 的 SHARING-18.1），它在交給路由之前就因為簽名被拒絕（SHARING-34.2）。IF 這支手機不是這個群組的成員手機，或沒有這個群組，THEN the API SHALL 拒絕，原因是不是成員，兩種情況的回應一模一樣（SYNC-49.3）；在這個群組的邀請底下有申請的手機也一樣，它連的是 sharing 的 SHARING-390.2 的路徑。兩種問題都有時，回報內容不對。被拒絕的請求得到的是那個拒絕的狀態碼和內容，不是 101。WHEN 一支在這個房間已經有一條連線的手機又連上一次，the API SHALL 關閉它原本那一條，留下新的：手機那一邊的連線可能早就斷了，而房間還不知道。一個群組最多 20 支成員手機（sharing 的 SHARING-178.1），所以一個房間最多這麼多條成員手機的連線。同樣的路徑配上別的方法不是這個請求：API 把它當成路徑沒有路由的請求，回答找不到（SYNC-63.1 的同一個做法）。

#### Scenario: 連上

- **WHEN** Taylor 的手機連上 Brisbane 的房間；之後 Casey 的手機上傳一個新的事件
- **THEN** 升級請求得到 101，連線開著；Taylor 的手機的連線收到 `{"type":"ledger"}`

#### Scenario: 沒有簽名

- **WHEN** 一個沒有簽名欄位的 `GET /groups/<Brisbane 的群組 ID>/socket` 升級請求到了
- **THEN** 照 sharing 的 SHARING-32.1 被拒絕，不是 101；同一個請求簽了名就連上

#### Scenario: 不是成員手機，或沒有這個群組

- **WHEN** 一支註冊過、不是 Brisbane 的成員手機的手機連上 Brisbane 的房間；它再連上還沒有建立的 Tokyo 的房間
- **THEN** 兩個請求都被拒絕，原因是不是成員（403），回應一模一樣

#### Scenario: 有申請的手機

- **WHEN** 有人申請；那支申請的手機連上 Brisbane 的房間
- **THEN** 被拒絕，原因是不是成員

#### Scenario: 寫得不對

- **WHEN** 升級請求的群組 ID 是大寫的；或是 `brisbane`；或路徑後面有 `?after=0`；送的是成員手機，或不是成員手機的手機
- **THEN** 都被拒絕，原因是內容不對（400）

#### Scenario: 路徑後面只有 `?`

- **WHEN** Taylor 的手機送 `GET /groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8/socket?` 的升級請求，簽的就是這段路徑；之後它送沒有 `?` 的同一個請求
- **THEN** 第一個被拒絕，原因是簽名（401），不是內容不對；第二個得到 101

#### Scenario: 不是升級請求

- **WHEN** Taylor 的手機送簽名的 `GET /groups/<Brisbane 的群組 ID>/socket`，沒有要求升級成 WebSocket
- **THEN** 被拒絕，原因是內容不對

#### Scenario: 別的方法

- **WHEN** Taylor 的手機對同一個路徑送簽名的 `POST`、`PUT` 或 `DELETE`
- **THEN** API 回答找不到，和路徑沒有路由的請求一樣

#### Scenario: 不協商壓縮

- **WHEN** 升級請求帶著 `Sec-WebSocket-Extensions: permessage-deflate; client_max_window_bits`
- **THEN** 得到 101，回應沒有 `Sec-WebSocket-Extensions`

#### Scenario: 算一個請求

- **WHEN** Taylor 的手機註冊滿一分鐘之後，在同一分鐘內送了 59 個請求，再連上 Brisbane 的房間；連上之後送 100 則 `ping`，再送一個別的請求
- **THEN** 連上了，100 則 `ping` 各得到一則 `pong`；最後那個請求被拒絕，原因是請求太多：升級請求是第 60 個，`ping` 不算

#### Scenario: 同一支手機再連一次

- **WHEN** Taylor 的手機連著 Brisbane 的房間，又連上一次；之後 Casey 的手機上傳一個新的事件
- **THEN** 第一條連線被關閉，沒有收到通知；第二條開著，收到帳本的通知

#### Scenario: 每支成員手機各一條

- **WHEN** Brisbane 有 20 支成員手機，其中 19 支連上它的房間；第 20 支上傳一個新的事件
- **THEN** 19 個升級請求都得到 101；19 條連線各收到一則帳本的通知

#### Scenario: 需要換鑰匙的群組

- **WHEN** Dana 的手機退出 Brisbane 之後，Taylor 的手機連上 Brisbane 的房間
- **THEN** 得到 101，連線開著

### Requirement: SYNC-361.1 群組存下新的事件之後，通知房間裡其他的成員手機

WHEN 一個請求讓一個群組存下了至少一個新的事件——上傳（SYNC-50.1），或同意（sharing 的 SHARING-173.2）、接手（SHARING-300.1）、換鑰匙和移除（SHARING-250.1）、完成換機（SHARING-314.2）帶的事件——the API SHALL 在事件存好之後，對這個群組的房間裡每一條成員手機的連線送一則帳本的通知，送這個請求的手機自己的連線除外。通知是文字訊息 `{"type":"ledger"}`：一個請求不管存下幾個事件都只送一則，不帶事件的內容、事件 ID、序號、個數，也不說是哪一支手機送的。完成換機的請求替它的每個群組各通知那個群組的房間。這些時候不通知：請求被拒絕；請求帶的事件這個群組都已經有了，沒有存下新的（SYNC-51.1）。通知只送給這個群組的房間裡成員手機的連線：別的群組的房間收不到，申請的手機的連線也收不到；那個請求移除或取代的手機另外照 SYNC-362.1。同一個請求也讓申請變了的時候，也就是同意和接手（sharing 的 SHARING-391.1），成員手機的連線先收到帳本的通知，再收到申請的通知。請求的回應和沒有手機連著的時候一模一樣；沒有手機連著時什麼都不送。

#### Scenario: 上傳之後

- **WHEN** Casey 的手機和 Dana 的手機連著 Brisbane 的房間；Taylor 的手機上傳一個新的事件
- **THEN** 兩條連線各收到一則文字訊息 `{"type":"ledger"}`

#### Scenario: 一個請求一則

- **WHEN** Casey 的手機連著；Taylor 的手機在一個請求裡上傳三個新的事件；接著有人申請
- **THEN** Casey 的手機的連線依序收到一則帳本的通知和一則申請的通知，沒有別的

#### Scenario: 上傳的手機自己

- **WHEN** Taylor 的手機和 Casey 的手機都連著；Taylor 的手機上傳一個新的事件；接著有人申請
- **THEN** Casey 的手機的連線收到帳本的通知；Taylor 的手機的連線收到的下一則訊息是那一則申請的通知

#### Scenario: 被拒絕的上傳

- **WHEN** Taylor 的手機連著；Casey 的手機用鑰匙世代 2 上傳；或上傳的內容是 `{}`；或一支不是成員手機的手機上傳；接著有人申請
- **THEN** 那個上傳被拒絕；Taylor 的手機的連線收到的下一則訊息是那一則申請的通知

#### Scenario: 重傳

- **WHEN** Casey 的手機上傳過事件 A；Taylor 的手機連著；Casey 的手機再上傳事件 A；接著有人申請；Casey 的手機再上傳事件 A 和一個新的事件 B
- **THEN** Taylor 的手機的連線依序收到那一則申請的通知，和 B 存下之後的一則帳本的通知

#### Scenario: 別的群組的房間

- **WHEN** Taylor 的手機連著 Brisbane 的房間，也連著 Tokyo 的房間；Casey 的手機上傳一個新的事件到 Tokyo；接著有人申請加入 Brisbane
- **THEN** Tokyo 的連線收到帳本的通知；Brisbane 的連線收到的下一則訊息是那一則申請的通知

#### Scenario: 申請的手機的連線

- **WHEN** 一支有申請的手機連著（sharing 的 SHARING-390.2）；Taylor 的手機上傳一個新的事件；之後 Taylor 的手機拒絕那個申請
- **THEN** 那條連線到被關閉為止只收到一則申請的通知

#### Scenario: 同意帶的事件

- **WHEN** Casey 的手機有申請 P；Dana 的手機連著 Brisbane 的房間；Taylor 的手機同意 Casey
- **THEN** Dana 的手機的連線依序收到一則帳本的通知和一則申請的通知

#### Scenario: 接手帶的事件

- **WHEN** Casey 的手機有申請 P；另一支成員手機 Evan 的手機連著；Taylor 的手機送接手的請求，讓 Casey 的手機接手 Dana 的手機
- **THEN** Evan 的手機的連線依序收到一則帳本的通知和一則申請的通知

#### Scenario: 換鑰匙和移除帶的事件

- **WHEN** Taylor 的手機和 Casey 的手機連著；Taylor 的手機移除 Dana；接著有人申請
- **THEN** Casey 的手機的連線收到帳本的通知；Taylor 的手機的連線收到的下一則訊息是那一則申請的通知

#### Scenario: 完成換機帶的事件

- **WHEN** Taylor 的手機和 Casey 的手機連著 Brisbane 的房間；新手機完成 Dana 的手機同意的換機 X
- **THEN** 兩條連線各收到一則帳本的通知

#### Scenario: 換機有兩個群組

- **WHEN** Dana 的手機建立了 Tokyo，Casey 的手機也是它的成員手機；Dana 的手機同意的換機 X 列著 Brisbane 和 Tokyo；Taylor 的手機連著 Brisbane 的房間，Casey 的手機連著 Tokyo 的房間；新手機完成 X，請求的 `groups` 依序是 Tokyo 和 Brisbane
- **THEN** 兩條連線各收到一則帳本的通知

#### Scenario: 沒有手機連著

- **WHEN** 沒有手機連著 Brisbane 的房間時，Taylor 的手機上傳一個新的事件；之後它連上，再上傳一個
- **THEN** 兩次上傳的回應都只有事件 ID 和序號；它的連線開著，沒有收到通知

### Requirement: SYNC-362.1 不是成員手機的手機收不到通知，它的連線被關閉

WHEN 一個請求讓一支手機不再是一個群組的成員手機，也就是換鑰匙的請求移除它（sharing 的 SHARING-250.1）、接手的請求移除它（SHARING-300.1），或完成換機的請求取代它（SHARING-314.2），the API SHALL 在那個請求做完之後，先對它在這個群組的房間的成員手機的連線送一則帳本的通知，再關閉那條連線，不論那個請求有沒有帶事件：它的手機照通知同步（SYNC-372.1），當下得知自己不是成員了（SYNC-300.1），不必等下一次打開 app。WHEN 一支成員手機自己退出（SHARING-254.1），the API SHALL 關閉它的連線，不送通知：它是送那個請求的手機；群組在最後一支成員手機退出時被刪除（SHARING-255.1）也是這樣。The API SHALL 不把通知送給那時已經不是這個群組成員手機的手機的連線，不論它是怎麼不再是的：房間要通知這個群組每一支成員手機的連線的時候（SYNC-361.1；SYNC-363.1 的有手機退出和開始等快照；sharing 的 SHARING-391.1），那時不是成員手機的那些連線收不到那一則通知，被關閉。清除把一支手機當成退出時（SYNC-152.1）就是這樣：清除不是請求，不告訴房間，它的連線到房間下一次要通知每一支成員手機的連線時才被關閉。只通知一支手機的時候——快照存完整了（SYNC-363.1），或沒有帶事件的移除只通知被移除的那一支——通知只送給那一支，別的連線不因此收到什麼；這時有沒有順便關閉不是成員手機的連線，這一條不規定，沒有手機分得出來。連線被關閉之後它再連，照 SYNC-360.2 被拒絕，原因是不是成員；被完成換機取代時，新手機從那時起連得上。別的手機的連線，和這支手機在別的群組的房間的連線，都不受影響。

#### Scenario: 被移除

- **WHEN** Dana 的手機和 Casey 的手機連著 Brisbane 的房間；Taylor 的手機移除 Dana
- **THEN** Dana 的手機的連線收到一則帳本的通知，接著被關閉；它再連上 Brisbane 的房間，被拒絕，原因是不是成員；Casey 的手機的連線收到帳本的通知，還開著

#### Scenario: 移除的請求沒有帶事件

- **WHEN** Dana 的手機和 Casey 的手機連著；Taylor 的手機移除 Dana，換鑰匙的請求的 `events` 是空的；接著有人申請
- **THEN** Dana 的手機的連線收到一則帳本的通知，接著被關閉；Casey 的手機的連線收到的下一則訊息是那一則申請的通知

#### Scenario: 退出

- **WHEN** Dana 的手機和 Casey 的手機連著；Dana 的手機退出
- **THEN** Dana 的手機的連線被關閉，關閉之前沒有收到任何訊息；Casey 的手機的連線還開著

#### Scenario: 被接手

- **WHEN** Dana 的手機連著；Taylor 的手機送接手的請求，讓 Casey 的手機接手 Dana 的手機
- **THEN** Dana 的手機的連線收到一則帳本的通知，接著被關閉；它再連，被拒絕，原因是不是成員

#### Scenario: 被換機取代

- **WHEN** Dana 的手機連著 Brisbane 的房間；新手機完成 Dana 的手機同意的換機 X
- **THEN** Dana 的手機的連線收到一則帳本的通知，接著被關閉；它再連，被拒絕，原因是不是成員；新手機連上 Brisbane 的房間，得到 101

#### Scenario: 換機有兩個群組

- **WHEN** Dana 的手機建立了 Tokyo；它同意的換機 X 列著 Brisbane 和 Tokyo，它連著這兩個群組的房間；新手機完成 X
- **THEN** 它的兩條連線各收到一則帳本的通知，接著被關閉；新手機連上 Tokyo 的房間，得到 101

#### Scenario: 最後一支成員手機退出

- **WHEN** Brisbane 只有 Taylor 的手機一支成員手機，它連著 Brisbane 的房間；Casey 的手機連著自己建立的 Tokyo 的房間；Taylor 的手機退出
- **THEN** Taylor 的手機的連線被關閉，關閉之前沒有收到任何訊息；Casey 的手機的連線還開著

#### Scenario: 別的群組的房間

- **WHEN** Dana 的手機也是 Tokyo 的成員手機，連著 Brisbane 和 Tokyo 的房間；Taylor 的手機把它從 Brisbane 移除
- **THEN** 它在 Brisbane 的房間的連線被關閉，在 Tokyo 的房間的還開著

#### Scenario: 不是請求讓它不再是成員手機

- **WHEN** Dana 的手機和 Casey 的手機連著 Brisbane 的房間；資料庫裡 Dana 的手機不再是 Brisbane 的成員手機，沒有哪一個請求告訴過房間；Taylor 的手機上傳一個新的事件
- **THEN** Casey 的手機的連線收到帳本的通知；Dana 的手機的連線被關閉，關閉之前沒有收到任何訊息；它再連，被拒絕，原因是不是成員

#### Scenario: 申請的通知也一樣

- **WHEN** Dana 的手機和 Casey 的手機連著；資料庫裡 Dana 的手機不再是 Brisbane 的成員手機；有人申請
- **THEN** Casey 的手機的連線收到申請的通知；Dana 的手機的連線被關閉，關閉之前沒有收到任何訊息

#### Scenario: 清除把它當成退出

- **WHEN** Brisbane 的成員手機是 Taylor 的手機和 Dana 的手機；Taylor 的手機在 T 同意 Casey 在代號 A 的申請；Taylor 的手機和 Casey 的手機連上 Brisbane 的房間；在 T+30D+1 清除，Casey 的手機不再是成員手機（SYNC-152.1）；之後 API 的時間是 T+30D+1，Dana 的手機問 Brisbane 有沒有給它的快照，被拒絕，原因是沒有快照
- **THEN** 清除之後，Taylor 的手機的連線沒有收到訊息（SYNC-363.1）；Dana 的手機問了之後，Taylor 的手機的連線收到一則帳本的通知，就這一則；Casey 的手機的連線被關閉，關閉之前沒有收到任何訊息

### Requirement: SYNC-363.1 沒有新事件、同步卻有事要做的三個時刻，也送帳本的通知

WHEN 一支成員手機退出而群組還有別的成員手機（sharing 的 SHARING-254.1：群組從那時起需要換鑰匙），或一個回答讓一支成員手機開始等快照，the API SHALL 在那之後對這個群組的房間裡其他成員手機的連線各送一則帳本的通知，那支手機自己的連線除外。開始等快照，是 API 照 SYNC-162.1 把它記成在等的那個回答（它的下載得到需要快照或從這裡接著的回答，或它問有沒有快照而沒有），而在這個回答之前，API 沒有記著它在等，或上一次記成是的時間比這時 API 的時間早超過 2,592,000,000 毫秒（30 天），也就是 SYNC-162.1 已經不再把它列給別支手機。收到通知的手機同步：留下來的手機替群組換鑰匙（SHARING-275.1），跟得上的手機替在等的手機上傳快照（SYNC-166.1）。清除把一支手機當成退出時（SYNC-152.1）不通知：它不是請求（SYNC-362.1），留下來的手機在之後自己的同步才得知群組需要換鑰匙。30 天之內記過在等的手機再得到這樣的回答時不通知，剛好 30 天的也不通知，這個回答照 SYNC-162.1 成為它最後一次記成是的時間：只有開始等的那一次通知，所以兩支都在等的手機不會互相通知個不停。WHEN 一個上傳一塊的請求讓一份快照成為完整的（SYNC-102.1），the API SHALL 對收件的那支手機在這個房間的成員手機的連線送一則帳本的通知，它同步時匯入這份快照（SYNC-164.1）；上傳的手機和別的成員手機都不通知。收件的手機沒有連著，或它連著的是申請的手機的連線，什麼都不送；完整的快照再收到它已經有的一塊時不通知。這些通知和 SYNC-361.1 的一樣是 `{"type":"ledger"}`，不說是哪一個時刻。

#### Scenario: 有手機退出

- **WHEN** Taylor 的手機、Casey 的手機和 Dana 的手機連著 Brisbane 的房間；Dana 的手機退出
- **THEN** Taylor 的手機和 Casey 的手機的連線各收到一則帳本的通知；Dana 的手機的連線沒有收到訊息就被關閉（SYNC-362.1）

#### Scenario: 開始等快照

- **WHEN** Casey 的手機落後了；Taylor 的手機、Casey 的手機和 Dana 的手機連著 Brisbane 的房間；Casey 的手機用 cursor 2 下載，得到需要快照的回答；接著有人申請
- **THEN** Taylor 的手機的連線和 Dana 的手機的連線各收到一則帳本的通知；Casey 的手機的連線收到的下一則訊息是那一則申請的通知

#### Scenario: 已經在等

- **WHEN** 接著 Casey 的手機再用 cursor 2 下載，又得到需要快照的回答；它問有沒有快照，被拒絕，原因是沒有快照；接著又有人申請
- **THEN** Taylor 的手機的連線在帳本的通知之後收到的，只有兩則申請的通知

#### Scenario: 超過 30 天之後又問

- **WHEN** Casey 的手機落後了；Taylor 的手機連著；Casey 的手機在 T+31D 用 cursor 2 下載，得到需要快照的回答；它在 T+61D 問有沒有快照，再在 T+91D+1 問一次，兩次都被拒絕，原因是沒有快照
- **THEN** Taylor 的手機的連線在 T+31D 收到一則帳本的通知；T+61D 那一次之後沒有收到訊息；T+91D+1 那一次之後又收到一則

#### Scenario: 問快照而沒有

- **WHEN** Taylor 的手機連著；Casey 的手機沒有在等快照，問 Brisbane 有沒有給它的快照，被拒絕，原因是沒有快照
- **THEN** Taylor 的手機的連線收到一則帳本的通知

#### Scenario: 從這裡接著

- **WHEN** Brisbane 的成員手機只有 Taylor 的手機和 Casey 的手機；Casey 的手機落後了，連著 Brisbane 的房間，用 cursor 2 下載過；Taylor 的手機也用 cursor 2 下載，得到從這裡接著的回答（SYNC-171.1）
- **THEN** Casey 的手機的連線收到一則帳本的通知

#### Scenario: 快照存完整了

- **WHEN** Casey 的手機落後了，用 cursor 2 下載過；Taylor 的手機、Casey 的手機和 Dana 的手機連著；Taylor 的手機替 Casey 的手機上傳一份三塊的快照，涵蓋的序號是 5：先上傳第 0、1 塊，接著有人申請，再上傳第 2 塊，再把第 2 塊上傳一次，接著又有人申請
- **THEN** Casey 的手機的連線依序收到一則申請的通知、一則帳本的通知和一則申請的通知；Taylor 的手機的連線和 Dana 的手機的連線各只收到兩則申請的通知

#### Scenario: 收件的手機還在申請

- **WHEN** Casey 的手機在代號 A 有申請，連著代號 A 的房間（sharing 的 SHARING-390.2）；Taylor 的手機替它上傳完整的快照 S；之後 Taylor 的手機拒絕它的申請
- **THEN** Casey 的手機的連線到被關閉為止只收到一則申請的通知

### Requirement: SYNC-364.1 門鈴連線上只有 ping 和 pong，房間不存東西也不查資料庫

WHEN 一條門鈴連線送來文字訊息 `ping`，the API SHALL 在那一條連線上回文字訊息 `pong`，不送給別的連線。IF 一條門鈴連線送來別的訊息——別的文字，`PING`、後面多一個空格的 `ping`、`pong` 和通知的寫法都算，空的文字訊息，或任何二進位訊息——THEN the API SHALL 關閉那一條連線，不把那則訊息送給任何連線，別的連線不受影響；被關閉的手機可以再連。The API SHALL 不為開著的門鈴連線、它的 `ping` 和它的關閉查資料庫，也不存任何東西：一條連線在資料庫裡留下的，只有升級請求那一筆請求的紀錄（sharing 的 SHARING-36.1、SHARING-37.1）。房間不留通知：手機收不到它連上之前的通知。一條連線被拒絕或關閉，不影響房間之後對別的連線的通知。

#### Scenario: ping 和 pong

- **WHEN** Taylor 的手機和 Casey 的手機連著 Brisbane 的房間；Taylor 的手機送 5 則 `ping`；接著有人申請
- **THEN** Taylor 的手機的連線收到 5 則 `pong`；Casey 的手機的連線收到的下一則訊息是那一則申請的通知

#### Scenario: 別的訊息

- **WHEN** Taylor 的手機和 Casey 的手機連著；Casey 的手機送 `{"type":"ledger"}`；或 `PING`；或 `ping` 加一個空格；或 `pong`；或空的文字訊息；或內容是 `ping` 的二進位訊息；或 2,000 個字元的文字；接著有人申請
- **THEN** Casey 的手機的連線被關閉，沒有收到任何訊息；Taylor 的手機的連線收到的下一則訊息是那一則申請的通知，還開著；Casey 的手機再連上，得到 101

#### Scenario: 閒置的連線不查資料庫

- **WHEN** Taylor 的手機和 Casey 的手機連著；它們各送 5 則 `ping`、各收到 `pong`；Casey 的手機關閉連線
- **THEN** 這段時間 API 沒有對資料庫送出任何查詢；同一個觀察在 API 處理一個簽名的請求時看得到查詢

#### Scenario: 不存東西

- **WHEN** Taylor 的手機和 Casey 的手機連上 Brisbane 的房間；Taylor 的手機送 `ping`；Casey 的手機送 `hello`、連線被關閉；Taylor 的手機關閉連線
- **THEN** 資料庫裡除了兩個升級請求各一筆請求的紀錄，和之前一模一樣

#### Scenario: 連上之前的通知

- **WHEN** Casey 的手機上傳一個新的事件；之後 Taylor 的手機才連上 Brisbane 的房間；接著有人申請
- **THEN** Taylor 的手機的連線收到的第一則訊息是那一則申請的通知

#### Scenario: 別的連線被拒絕或關閉之後

- **WHEN** Taylor 的手機連著；一支不是成員手機的手機要連上，被拒絕；Dana 的手機連上之後自己關閉連線；Casey 的手機上傳一個新的事件
- **THEN** Taylor 的手機的連線收到帳本的通知

### Requirement: SYNC-365.1 門鈴連線的路徑和通知的寫法

The domain package SHALL 寫出門鈴連線的兩個路徑和兩種通知，並判定一段文字是不是通知，手機 app 和 API 用同一份：成員手機的連線的路徑是 `/groups/<群組 ID>/socket`，申請的手機的連線的路徑是 `/invites/<代號>/socket`；帳本的通知寫成 `{"type":"ledger"}`，申請的通知寫成 `{"type":"requests"}`，裡面沒有空白。一段文字是 JSON 的物件、剛好只有 `type` 一個欄位、它的值是 `ledger` 或 `requests` 時才是通知，JSON 允許的空白不影響；別的都不是通知。

#### Scenario: 路徑

- **WHEN** 群組 ID 是 `9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8`；代號是 `3q2-7wEjRWeJq83vEjRWeA`
- **THEN** 路徑是 `/groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8/socket` 和 `/invites/3q2-7wEjRWeJq83vEjRWeA/socket`

#### Scenario: 兩種通知

- **WHEN** 寫出帳本的通知和申請的通知；判定 `{"type":"ledger"}`、`{"type":"requests"}` 和 `{ "type" : "ledger" }`
- **THEN** 寫出的是 `{"type":"ledger"}` 和 `{"type":"requests"}`；三段文字依序是帳本的、申請的和帳本的通知

#### Scenario: 不是通知

- **WHEN** 文字是 `not json`；`pong`；`["ledger"]`；`"ledger"`；`null`；`1`；`{}`；`{"type":"events"}`；`{"type":"Ledger"}`；`{"type":1}`；`{"type":"ledger","groupId":"x"}`；`{"type":"requests","count":2}`；或空的文字
- **THEN** 都不是通知

### Requirement: SYNC-370.2 app 在前景時，替每個共同帳本保持一條門鈴連線

WHILE app 在前景，the mobile app SHALL 替這支手機上的每個共同帳本保持一條成員手機的連線，封存的也算：app 打開時（啟動，或從背景回到前景）替每一個開始連，群組在 app 開著時成為這支手機上的共同帳本的時候（SYNC-20.1；加入一個群組，sharing 的 SHARING-219.2）替它開始連。連線是 WebSocket，網址是這個 build 設定的 API 網址把 `https` 換成 `wss`、後面接 `/groups/<群組 ID>/socket`；升級請求帶著和別的請求一樣寫法的簽名（sharing 的 SHARING-25.1），用這支手機的裝置身分，沒有內容。一個共同帳本同時最多一條連線或一次嘗試：存檔、同步和換畫面都不另外開。WHEN app 進到背景，the mobile app SHALL 關閉每一條連線，放棄進行中的嘗試，在背景不連也不再試；app 只是不在作用中、沒有到過背景時不關，和 SYNC-89.4 分辨 app 打開的做法一樣。WHEN 一個共同帳本成為唯讀副本（SYNC-300.1 到 SYNC-302.1），the mobile app SHALL 關閉它的連線，不再替它連。WHEN 本機資料的全部內容被取代——匯入（backup 的 BACKUP-13.3），或換機的新手機按了 Replace（sharing 的 SHARING-352.2）——the mobile app SHALL 關閉每一條門鈴連線，成員手機的和申請的手機的（sharing 的 SHARING-393.2）都一樣，放棄進行中的嘗試和等著的再試，不替取代完成的那一刻本機資料裡的共同帳本開始連，匯入之前就在的和匯入帶來的都一樣：匯入不連任何伺服器（backup 的 BACKUP-11.3）。那些共同帳本到 app 下一次打開時（啟動，或從背景回到前景）才照第一句連。取代之後才成為這支手機上的共同帳本的群組（SYNC-20.1；加入一個群組，sharing 的 SHARING-219.2），照第一句在成為共同帳本的時候開始連，不等 app 下一次打開：那是使用者之後做的事，它本來就會送請求給 API，不是匯入做的。WHILE 一個共同帳本等著完成換機（sharing 的 SHARING-355.2），the mobile app SHALL 不替它連，app 打開時也不連：API 還沒有把這支手機當成它的成員手機。WHEN API 回答換機好了（sharing 的 SHARING-354.2），the mobile app SHALL 替那個換機的每個共同帳本開始連，不必等 app 下一次打開。IF 這個 build 沒有設定 API 的網址（SYNC-93.1），或這支手機授權失效（sharing 的 SHARING-29.1），THEN the mobile app SHALL 不送升級請求。IF 要送升級請求時 secure store 一時讀不了（sharing 的 SHARING-30.1），THEN the mobile app SHALL 不送它，把這一次當成接不上的嘗試，照 SYNC-373.1 隔一段時間再試：這支手機不算授權失效，之後讀得到了就連上，不必重新啟動。不是共同帳本的群組沒有連線：只有個人的資料和不是共同帳本的群組的手機不開任何連線，不發出網路請求，沒有裝置身分。

#### Scenario: 啟動

- **WHEN** Taylor 的手機上 Brisbane 和 Tokyo 都是共同帳本，Osaka 不是；重新啟動 app
- **THEN** 手機開了兩條連線，網址是 `wss://api.example.test/groups/<Brisbane 的群組 ID>/socket` 和 Tokyo 的那一個，升級請求的裝置 ID 是這支手機的，簽名通過 API 的檢查；Brisbane 只有一條

#### Scenario: 封存的共同帳本

- **WHEN** 封存 Brisbane 之後重新啟動 app
- **THEN** Brisbane 的連線接上

#### Scenario: 沒有共同帳本，之後有了

- **WHEN** 手機上只有個人的資料和不是共同帳本的群組，重新啟動 app，把它留在背景再回來，過了一小時；之後 Tokyo 成為共同帳本
- **THEN** 那一小時裡沒有任何連線和網路請求，這支手機沒有裝置身分；Tokyo 成為共同帳本之後，不必重新啟動，它的連線接上

#### Scenario: 只有一條

- **WHEN** Brisbane 的連線接著；新增 Dinner 並等它上傳，打開 Groups 分頁和 Brisbane 的畫面，過了 20 秒
- **THEN** 手機沒有替 Brisbane 開第二條連線

#### Scenario: 進到背景再回來

- **WHEN** Brisbane 和 Tokyo 的連線都接著；app 進到背景，過了一小時；回到前景
- **THEN** 進到背景時兩條連線都由手機關閉，那一小時沒有新的嘗試；回到前景之後兩個共同帳本各有一條新的連線接上

#### Scenario: 只是不在作用中

- **WHEN** Brisbane 的連線接著；iOS 的控制中心被拉下來，過了 20 秒，收起，再過 20 秒
- **THEN** 原本那條連線還接著，沒有新的嘗試

#### Scenario: 沒有設定 API 的網址

- **WHEN** build 沒有設定 API 的網址，重新啟動 app，過了一小時；另一次，build 設定了
- **THEN** 第一次沒有任何連線；第二次 Brisbane 的連線接上

#### Scenario: 成為唯讀副本

- **WHEN** Brisbane 的連線接著；API 不再把這支手機當成 Brisbane 的成員手機；房間通知帳本變了，那次同步得知不是成員；之後過了一小時，app 到過背景又回來，再過一小時
- **THEN** Brisbane 成為唯讀副本時，它的連線由手機關閉；之後沒有替它開新的連線

#### Scenario: 授權失效

- **WHEN** Brisbane 的連線接著；secure store 裡這支手機的 seed 不見了；重新啟動 app，過了一小時，app 到過背景又回來，再過一小時
- **THEN** 重新啟動之後手機沒有送出任何升級請求

#### Scenario: secure store 一時讀不了

- **WHEN** Brisbane 的連線接著；讀 secure store 時它回報錯誤；重新啟動 app，過了 3 秒；之後讀得到了，過了一分鐘
- **THEN** 那 3 秒裡手機沒有送出升級請求；之後不必重新啟動，Brisbane 的連線接上，升級請求的裝置 ID 是這支手機原本的

#### Scenario: 匯入

- **WHEN** Brisbane 的連線接著；在這支手機匯入它自己的匯出檔，裡面 Brisbane 是共同帳本；過了一小時；app 到過背景又回來
- **THEN** 匯入完成時 Brisbane 的連線由手機關閉；那一小時手機沒有替 Brisbane 開新的連線，API 沒有收到任何請求；回到前景之後 Brisbane 的連線接上，API 收到對 Brisbane 的下載

#### Scenario: 資料被取代之後才加入的群組

- **WHEN** API 有房間；一支新手機收下 Dana 的手機的資料，裡面的共同帳本是 Osaka，按「Replace」，API 回答換機好了；之後它送出加入 Brisbane 的申請，關閉 Join Group；Brisbane 的成員手機同意了它；再打開 Brisbane 的邀請連結
- **THEN** 手機加入 Brisbane；app 沒有重新啟動，也沒有到過背景，Brisbane 的連線就接上

#### Scenario: 換機的新手機

- **WHEN** API 有房間；一支新手機收下 Dana 的手機的資料，按「Replace」；API 回答換機好了
- **THEN** 按「Replace」之前手機沒有替 Brisbane 送過升級請求；換機好了之後 Brisbane 的連線接上，接著的只有一條，升級請求的裝置 ID 是這支新手機的；API 收到對 Brisbane 的下載

#### Scenario: 等著完成換機

- **WHEN** API 有房間；新手機按「Replace」，完成換機的請求沒有得到回應，過了 30 秒；重新啟動 app，那個請求仍沒有得到回應，再過 30 秒；之後 app 到過背景又回來，API 回答換機好了
- **THEN** 換機好了之前，手機沒有替 Brisbane 送過升級請求；換機好了之後 Brisbane 的連線接上

### Requirement: SYNC-371.1 門鈴連線接上時同步一次，app 打開的那一次同步就是它

WHEN 一個共同帳本的門鈴連線接上，不論是 app 打開之後的第一次嘗試、之後再試的（SYNC-373.1），還是群組剛成為共同帳本或換機好了時開始連的（SYNC-370.2），the mobile app SHALL 同步那個共同帳本一次（SYNC-68.3）：連上之前房間的通知它收不到，這一次同步補上；它正在同步時照 SYNC-90.1。app 打開時的那一次同步（SYNC-89.4）不另外做，就是第一次嘗試接上時的這一次：先接上、再下載，接上之前存進群組的事件都在那次下載裡，之後的有通知。IF app 打開之後的第一次嘗試接不上，THEN the mobile app SHALL 在接不上的那一刻開始 app 打開的那一次同步。IF app 打開 2,000 毫秒之後，那次嘗試還沒有接上也沒有接不上，THEN the mobile app SHALL 在那時開始那一次同步，不再等。這兩種情況之後連線才接上時，照第一句再同步一次。手機 app 不送升級請求的時候（SYNC-370.2：授權失效，或那個共同帳本等著完成換機）沒有可以等的，app 打開的那一次同步馬上開始；secure store 一時讀不了時，那一次嘗試算接不上，照上面在那一刻開始。每個共同帳本各等各的連線。

#### Scenario: 馬上接上

- **WHEN** 重新啟動 app，Brisbane 的升級請求馬上得到 101；之後過了一小時
- **THEN** API 收到對 Brisbane 的一個下載，那一小時沒有第二個

#### Scenario: 接上了才下載

- **WHEN** API 還沒有回答升級請求時重新啟動 app，過了 1 秒；房間接了那個升級請求；之後過了一小時
- **THEN** 那 1 秒裡 API 沒有收到下載；接上時收到一個；那一小時沒有第二個

#### Scenario: 接不上

- **WHEN** API 拒絕升級請求時重新啟動 app
- **THEN** API 馬上收到對 Brisbane 的一個下載

#### Scenario: 等了 2 秒

- **WHEN** API 不回答升級請求時重新啟動 app，過了 1,999 毫秒，再過 1 毫秒
- **THEN** 1,999 毫秒時 API 沒有收到下載；2,000 毫秒時收到一個

#### Scenario: 2 秒之後才接上

- **WHEN** API 不回答升級請求時重新啟動 app，過了 3 秒；房間接了那個升級請求；之後過了一小時
- **THEN** 接上時 API 收到第二個下載；那一小時沒有第三個

#### Scenario: 每個共同帳本各等各的

- **WHEN** Brisbane 和 Tokyo 都是共同帳本；API 不回答升級請求時重新啟動 app；房間馬上接了 Brisbane 的那一個；過了 1,999 毫秒，再過 1 毫秒
- **THEN** Brisbane 的連線接上時 API 收到對 Brisbane 的下載；對 Tokyo 的下載在 app 打開的 2,000 毫秒才收到

#### Scenario: 從背景回到前景

- **WHEN** Brisbane 的連線接著；app 進到背景，再回到前景，新的連線馬上接上
- **THEN** 回到前景之後 API 收到對 Brisbane 的一個下載，沒有第二個

#### Scenario: 群組剛成為共同帳本

- **WHEN** Tokyo 在 app 開著時成為共同帳本，它的連線接上
- **THEN** API 收到對 Tokyo 的一個下載

#### Scenario: 授權失效的手機不等

- **WHEN** secure store 裡這支手機的 seed 不見了；重新啟動 app
- **THEN** 不到 2,000 毫秒，Brisbane 就成為唯讀副本（SYNC-301.1），手機沒有送出升級請求

### Requirement: SYNC-372.1 收到帳本的通知時同步那個共同帳本

WHEN 一個共同帳本的連線收到帳本的通知（SYNC-365.1），the mobile app SHALL 同步那個共同帳本一次（SYNC-68.3），和存檔之後的同步一樣在背景進行：不跳出提示框，結果照 SYNC-314.1 到 SYNC-317.2 顯示在畫面上；套用之後畫面照新的資料顯示，不必重新啟動、回到前景或往下拉。別的共同帳本不因此同步。它正在同步時照 SYNC-90.1：不開始第二個同步，那次結束之後再同步一次。同一個共同帳本因為通知而開始的同步，兩次開始之間至少隔 5,000 毫秒：上一次這樣開始還不到 5,000 毫秒時收到的通知，等滿 5,000 毫秒才開始一次同步，等的時候再收到幾則都只有這一次；每個共同帳本各算各的。等著的這一次同步在等滿 5,000 毫秒時開始，不論收到通知的那條連線還在不在：連線在那之前被房間關閉或斷了，新的連線接上或接不上，都照樣開始，所以先被通知、連線接著就被關閉的手機（SYNC-362.1）最晚在這時得知。IF 等的時候 app 進到背景，或本機資料的全部內容被取代（SYNC-370.2），THEN the mobile app SHALL 不做等著的這一次：回到前景時連線接上的那一次同步（SYNC-371.1）帶來一樣的東西，資料被取代之後則是 app 下一次打開的那一次。等滿的時候那個群組已經是唯讀副本，就沒有同步可以做。連線上收到的文字不是通知，也不是 `pong`（SYNC-374.1）時，the mobile app SHALL 不做任何事，連線照舊。

#### Scenario: 收到通知

- **WHEN** Brisbane 和 Tokyo 都是共同帳本，連線都接著；房間通知 Brisbane 的帳本變了；之後過了一小時
- **THEN** API 馬上收到對 Brisbane 的一個下載，沒有別的請求；那一小時裡也沒有

#### Scenario: 別人的支出出現

- **WHEN** 支出清單開著，沒有支出；Casey 的手機上傳了 Lunch；房間通知帳本變了
- **THEN** 不必碰手機，支出清單就有 Lunch 的卡片；沒有提示框

#### Scenario: 正在同步

- **WHEN** 在 Brisbane 新增 Dinner，API 還沒有回答那次同步的下載時，房間通知帳本變了；之後 API 才回答
- **THEN** API 回答之前只收到一個請求；之後依序是存檔那次同步的上傳和下載，和通知的那一次同步的一個下載，一共四個請求，沒有同時在進行的；之後一小時沒有別的

#### Scenario: 5 秒內的通知

- **WHEN** 房間通知帳本變了，手機開始同步；1 秒後房間接連通知三次；從第一則通知算起過了 4,999 毫秒，再過 1 毫秒，再過一小時
- **THEN** 4,999 毫秒時 API 只收到第一次同步的那一個下載；5,000 毫秒時收到第二個；之後一小時沒有第三個

#### Scenario: 等的時候連線被關閉

- **WHEN** 房間通知帳本變了，手機開始同步；2 秒後 API 不再把這支手機當成 Brisbane 的成員手機，房間再通知一次，接著關閉連線，之後的升級請求都被拒絕；從第一則通知算起過了 4,999 毫秒，再過 1 毫秒
- **THEN** 4,999 毫秒時 API 只收到第一次同步的那一個下載，Brisbane 還不是唯讀副本；5,000 毫秒時收到第二個，Brisbane 成為唯讀副本，原因是不是成員

#### Scenario: 等的時候進到背景

- **WHEN** 房間通知帳本變了，手機開始同步；1 秒後房間再通知一次；app 進到背景，過了一小時；回到前景，新的連線接上，再過一小時
- **THEN** 在背景的那一小時 API 沒有收到下載；回到前景之後收到一個，是連線接上的那一次；之後一小時沒有別的

#### Scenario: 等的時候資料被取代

- **WHEN** 房間通知帳本變了，手機開始同步；1 秒後房間再通知一次；不到 5 秒，在這支手機匯入它自己的匯出檔，裡面 Brisbane 是共同帳本；過了一小時
- **THEN** 匯入之後的那一小時，API 沒有收到任何請求

#### Scenario: 過了 5 秒

- **WHEN** 房間通知帳本變了；5,000 毫秒之後房間再通知一次
- **THEN** 第二則通知到的時候，API 馬上收到第二個下載

#### Scenario: 每個共同帳本各算各的

- **WHEN** 房間通知 Brisbane 的帳本變了；1 秒後 Tokyo 的房間通知 Tokyo 的帳本變了
- **THEN** API 馬上收到對 Tokyo 的下載

#### Scenario: 不是通知的文字

- **WHEN** Brisbane 的連線收到 `hello`；或 `{"type":"events"}`；或 `{"type":"ledger","groupId":"x"}`；或一則它沒有送 `ping` 就來的 `pong`；過了 10 秒；之後房間通知帳本變了
- **THEN** 那 10 秒裡手機沒有發出任何請求，連線還接著；通知到的時候 API 收到對 Brisbane 的一個下載

#### Scenario: 通知的那次同步沒有得到回應

- **WHEN** API 不回答的時候，房間通知帳本變了；過了 61 秒
- **THEN** 沒有提示框

### Requirement: SYNC-373.1 連線接不上或斷了時不提示，隔一段時間再試，接上時同步一次

IF 一個共同帳本的一次嘗試接不上，或它的連線斷了，而 app 在前景、它還該連著（SYNC-370.2），THEN the mobile app SHALL 不顯示任何提示，也不跳出提示框，隔一段時間再試：第一次隔 1,000 毫秒，接著是 5,000 毫秒、15,000 毫秒，之後每次 60,000 毫秒，從接不上或斷了的那一刻算起。接上之後維持了 60,000 毫秒以上才斷的連線，斷了之後從 1,000 毫秒重新算；不到 60,000 毫秒就斷的，照原本的順序接著往下算，所以一接上就斷的連線不會讓手機每秒重連一次。app 從背景回到前景時馬上試（SYNC-370.2），間隔從 1,000 毫秒重新算。再試的一次嘗試接上時，照 SYNC-371.1 同步那個共同帳本一次，補上沒連著的時候錯過的；接不上的那些次不同步。連不上的時候，記帳、存檔和存檔之後的同步（SYNC-88.1）、app 打開時的同步（SYNC-89.4）和往下拉（SYNC-318.1）都照常，不等連線。

#### Scenario: 一直被拒絕

- **WHEN** API 拒絕每一個升級請求；重新啟動 app，過了 201 秒
- **THEN** 手機在啟動時、之後的第 1、6、21、81、141 和 201 秒各試一次：間隔是 1、5、15 秒，之後每次 60 秒

#### Scenario: 連不上時照常記帳

- **WHEN** API 拒絕每一個升級請求；重新啟動 app，新增 Dinner，過了 30 秒
- **THEN** Dinner 存下並上傳了，API 收到一個上傳的請求；手機試過不只一次；沒有提示框

#### Scenario: 再試而接上

- **WHEN** API 拒絕了啟動時的那個升級請求，之後不再拒絕；過了 999 毫秒，再過 1 毫秒，再過一小時
- **THEN** 999 毫秒時 API 沒有收到新的請求；1,000 毫秒時第二次嘗試接上，API 收到對 Brisbane 的一個下載；之後一小時沒有別的請求，也沒有第三次嘗試

#### Scenario: 連線斷了

- **WHEN** 支出清單開著，Brisbane 的連線接著；房間關閉連線；Casey 的手機上傳了 Lunch；過了 999 毫秒，再過 1 毫秒
- **THEN** 999 毫秒時手機沒有再試，也沒有發出請求；1,000 毫秒時新的連線接上，API 收到一個下載，支出清單有 Lunch 的卡片；沒有提示框

#### Scenario: 接上不久又斷

- **WHEN** Brisbane 的連線接上 30 秒後被房間關閉；之後每一條新的連線都在接上 59,999 毫秒時被房間關閉
- **THEN** 手機依序在斷了之後的 1,000、5,000、15,000 和 60,000 毫秒再試

#### Scenario: 維持了 60 秒

- **WHEN** Brisbane 的連線接上 10 秒後被房間關閉，1 秒後新的連線接上；這一條在接上 60,000 毫秒時被房間關閉
- **THEN** 手機在斷了之後的 1,000 毫秒再試，不是 5,000 毫秒

#### Scenario: 從背景回來

- **WHEN** API 拒絕每一個升級請求，手機已經試了四次，下一次在 60 秒後；app 進到背景，過了一小時；回到前景，過了 1 秒
- **THEN** 在背景的那一小時沒有嘗試；回到前景時馬上試一次，1,000 毫秒後再試一次

### Requirement: SYNC-374.1 連線上每 30 秒送一次 ping，10 秒沒有 pong 就當成斷了

WHILE 一條門鈴連線接著，the mobile app SHALL 從接上起每 30,000 毫秒在上面送一則文字訊息 `ping`。IF 送出之後 10,000 毫秒內沒有收到 `pong`，THEN the mobile app SHALL 把這條連線當成斷了：關閉它，照 SYNC-373.1 再試；這段時間收到的通知照常處理（SYNC-372.1），但不算 `pong`。IF 一次嘗試開始 10,000 毫秒還沒有接上，THEN the mobile app SHALL 放棄它，關閉那條連線，當成接不上，照 SYNC-373.1 再試。收到 `pong` 不開始同步，也不發出請求。

#### Scenario: 每 30 秒

- **WHEN** Brisbane 的連線接上之後過了 29,999 毫秒，再過 1 毫秒，再過 29,999 毫秒，再過 1 毫秒；房間每次都回 `pong`
- **THEN** 手機在接上之後的第 30,000 和第 60,000 毫秒各送一則 `ping`，之前沒有送；連線一直接著，手機沒有發出任何請求

#### Scenario: 沒有 pong

- **WHEN** 房間不回 `pong`；Brisbane 的連線接上之後過了 39,999 毫秒，再過 1 毫秒，再過 1 秒
- **THEN** 39,999 毫秒時連線還接著，手機送過一則 `ping`；40,000 毫秒時手機關閉它；新的嘗試在原本那條接上之後的第 41,000 毫秒

#### Scenario: 快到 10 秒才來的 pong

- **WHEN** 房間不自己回 `pong`；連線接上之後的第 39,999 毫秒，房間送來 `pong`；到第 59,999 毫秒，再過 1 毫秒
- **THEN** 第 59,999 毫秒時連線還接著，沒有新的嘗試；第 60,000 毫秒時手機送第二則 `ping`

#### Scenario: 通知不算 pong

- **WHEN** 房間不回 `pong`；連線接上之後的第 35,000 毫秒，房間通知帳本變了；到第 40,000 毫秒
- **THEN** 手機照通知同步一次；第 40,000 毫秒時手機關閉連線

#### Scenario: 沒有結果的嘗試

- **WHEN** API 不回答升級請求；重新啟動 app，過了 9,999 毫秒，再過 1 毫秒，到第 10,999 毫秒，到第 30 秒
- **THEN** 9,999 毫秒時第一次嘗試還在進行；10,000 毫秒時手機放棄它；10,999 毫秒時還沒有第二次；第二次在第 11,000 毫秒，放棄之後 1 秒，第三次在第二次之後 15,000 毫秒，也就是放棄之後 5 秒

### Requirement: SYNC-375.1 (manual) 兩支真的手機：一支的變更在另一支開著的畫面上出現

WHILE 兩支真的手機在同一個共同帳本裡，app 都在前景，連著部署好的 API，the mobile app SHALL 讓一支手機存下的支出在 5 秒內出現在另一支開著的支出清單上，不必碰另一支手機，申請、同意和移除也在 5 秒內出現在對方開著的畫面上；另一支手機回到主畫面 10 秒再回來、鎖定螢幕 1 分鐘再解鎖，或開飛航模式 30 秒再關掉之後也一樣，飛航模式關掉之後 60 秒內恢復。iPhone 和 Android 手機都要當過「另一支」。

#### Scenario: 兩支都開著

- **WHEN** 兩支手機都開著同一個共同帳本的畫面，一支新增一筆支出；Wi-Fi 和行動網路各試三次
- **THEN** 另一支手機的清單 5 秒內出現那筆支出，沒有碰它

#### Scenario: 離開再回來

- **WHEN** 另一支手機回到主畫面 10 秒再回來；或鎖定螢幕 1 分鐘再解鎖；之後第一支再新增一筆支出
- **THEN** 另一支手機 5 秒內出現那筆支出

#### Scenario: 網路斷了又回來

- **WHEN** 另一支手機開飛航模式 30 秒再關掉；之後 60 秒內，第一支新增一筆支出
- **THEN** 另一支手機在飛航模式關掉後 60 秒內出現那筆支出，之後新增的在 5 秒內出現

#### Scenario: 申請和同意

- **WHEN** 第三支手機用邀請連結送出申請，第一支手機開著那個群組的 Members；第一支手機同意它
- **THEN** 申請送出後 5 秒內，第一支手機的 Members 出現那個申請，沒有碰它；同意之後 5 秒內，第三支手機的「Waiting for Approval」換成那個群組的畫面，沒有碰它

#### Scenario: 被移除

- **WHEN** 兩支手機都開著那個群組的畫面，一支把另一支代表的成員移出群組
- **THEN** 5 秒內，被移除的那支手機的畫面出現唯讀副本的橫幅（groups 的 GROUPS-155.5），沒有碰它
