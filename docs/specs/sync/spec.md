# Sync

## Purpose

Sync of shared ledgers: the rules every phone uses to merge its own changes and others' into one result, how the mobile app writes a shared ledger's changes as events and how it applies received events, how the API stores and relays encrypted events for the phones (SYNC-45.2 to SYNC-64.1, SYNC-378.1) and how it clears the events and data it no longer needs to keep (SYNC-134.3 to SYNC-148.1, SYNC-379.1), and how the mobile app syncs a shared ledger with the API: encryption, download, upload, and when to sync (SYNC-66.1 to SYNC-79.1, SYNC-82.1 to SYNC-97.1, SYNC-160.2, SYNC-161.1), and how a phone that has fallen behind fills in its data from another member phone's snapshot (SYNC-162.1 to SYNC-173.1). The rules sit in `packages/domain` as pure functions: they read no clock, use no randomness, and compare strings without depending on the language setting, so every phone computes the same result (ADR-0016). The domain package only judges and merges the events given to it; the mobile app writes changes as events waiting to upload (SYNC-20.1 to SYNC-27.2, SYNC-33.1 to SYNC-35.1, SYNC-38.1, SYNC-410.1, SYNC-411.1), and judges and merges received events, then writes them into the data of expenses, categories, groups and members (SYNC-28.3 to SYNC-32.1, SYNC-36.4, SYNC-37.1, SYNC-39.1 to SYNC-44.1).

A record is one piece of synced data in a shared ledger, of eight kinds: expense, category, group, member, invite, "not a duplicate", roster and repayment, identified by its kind and ID. Each record is divided into units (SYNC-5.2, SYNC-6.2, SYNC-80.2, SYNC-200.1, SYNC-250.2, SYNC-380.1), and a merge replaces a unit as a whole. An event is one change: it changes one unit or several units of one record, or permanently deletes that record; a record's first event carries every one of its units, with only an expense's store and a category's icon as exceptions: for an expense with no store, the first event does not carry that unit (SYNC-5.2); a category's icon may be absent from the first event, and a category for which no icon has been chosen or received does not have that unit (SYNC-469.1); this app writes it in an event of its own (SYNC-472.3), records it, when a group becomes a shared ledger, for the categories with a chosen icon (SYNC-473.1), and stores a received icon in the category (SYNC-474.2). Which fields an event has, and their types, are defined in the code of `packages/domain`. Every event carries a format version, and the rules written here are those of format version 1. Moving an expense to the trash or restoring it (ledger) changes the unit "whether it is in the trash"; it is not a permanent deletion.

A stamp is made of milliseconds, a counter and a device ID (SYNC-1.1); each event has one, and every unit it changes uses that one. The corrected time is the phone's clock plus the clock offset between it and the server (ADR-0015). The latest stamp the phone has seen is the latest stamp among the events it has merged, its own changes included (SYNC-15.1); after an export file is imported, those this phone had seen before the import and those in the export file count too (BACKUP-27.1). The version a unit is based on is the stamp that unit had on that phone when the change was written, except that for a change saved on Edit Expense, and for a name, color and icon saved on the category form, it is the unit's stamp when the form opened (SYNC-23.5, SYNC-476.1, SYNC-472.3); when the unit did not exist before, none is carried. The received time is the time the API received the event, the same for one event on every phone; a phone judging its own changes it has not sent yet has no received time.

Judging looks only at one event and its envelope, and its result is that the event can be applied, that it is not applied, or an unsupported format version (SYNC-3.1 to SYNC-10.2, SYNC-65.1, SYNC-451.1, SYNC-467.1, SYNC-468.1), so every phone judges the same event the same way; an event not applied is not merged, as if it did not exist. The envelope is the event's received time and the uploader's device ID, that is, the device ID of the phone that uploaded this event, the same for one event on every phone; a phone judging its own changes it has not sent yet has no envelope. Merging is folding an event that can be applied into the record it refers to (SYNC-11.1 to SYNC-13.1, SYNC-15.1 to SYNC-17.1, SYNC-19.2, SYNC-382.1 to SYNC-388.1, SYNC-470.1, SYNC-471.1). The merged result is the value and stamp of each of this record's units; once a record is permanently deleted, only its tombstone is left, that is, the stamp of the event that deleted it. The phone's own money change is the stamp of the event with which this phone itself last changed an expense's money unit, and the content of that unit; whether another phone's event has overwritten it is decided by comparing these two only (SYNC-14.2); the same goes for the phone's own money change to a repayment (SYNC-384.1).

In the scenarios below, a stamp is written as "milliseconds/counter/device ID", for example `2000/0/phone-a`. Dinner is this expense: the title "Dinner", the date `2025-03-14`, no note, the category Food & Dining, `#D81B60`, the money unit 10001 USD, Casey paying 10001, the shares, in order, Blake 3334, Taylor 3334, Casey 3333, not in the trash; the stamp of its first event is `1000/0/phone-a`.

Repayments, stores and splits (SYNC-380.1 to SYNC-391.2, SYNC-435.1 to SYNC-438.1, ADR-0058): a repayment is a kind of record of a shared ledger, saying that one member paid money back to another. It has three units: date, money unit and whether it is in the trash (SYNC-380.1); a repayment's money unit is the amount, the currency, the payer and the receiver: the payer is the one who paid the money back, and the receiver is the one who received it. It has no title, note or category, and merges unit by unit as an expense does (SYNC-382.1 to SYNC-385.1). The store is an expense's seventh unit (SYNC-5.2): the store name, the address and the location, the location being a latitude and a longitude; this unit's value can also be "no store", which is the value after the user removes the store. An expense may never have this unit, and an expense without it has no store; where an expense's six units are mentioned below, they are the six other than the store. The store is merged as a whole (SYNC-386.1, SYNC-387.1). A split, in this spec, is an item an expense's money unit may have (SYNC-381.1), also written as the split the money unit carries; the split chosen on the form (ledger's LEDGER-282.3) is written as one by the phone that saves (SYNC-435.1), and once the other members' phones receive it, the split of that expense (LEDGER-287.4) is the one it gives (SYNC-391.2). The split the money unit carries says how the expense's shares were reached: the way the form shows, the people sharing, the amounts row by row, and how the rest is split; a row of a split is one of the assigned amounts, for example an item of By item. Every phone calculates and shows with the shares; the domain package neither computes shares from the split nor compares the two. The split is replaced together with the amount, currency, payments and shares (SYNC-12.2), and two money units are the same only if their splits are the same too (SYNC-14.2, SYNC-388.1). On the mobile app's side, repayments sync as expenses do: the repayments this phone records, edits, deletes and restores are all written as events (SYNC-420.1 to SYNC-423.1, SYNC-427.2), a received repayment is a repayment of this group, shown on screen and counted toward the net (SYNC-389.3), and repayments also have the amount mark and changes not applied (SYNC-424.1 to SYNC-426.1). The store syncs like an expense's other units: this phone writes the store on the form into the event (SYNC-22.3, SYNC-23.5), records it for the expenses with a store when a group becomes a shared ledger (SYNC-410.1), and stores a received store in the expense and shows it as usual (SYNC-390.3); stores and store removals not yet sent, which an app that did not yet sync expenses' stores left on this phone, are written as events before uploading when syncing (SYNC-411.1). Splits sync too: this phone writes the form's split into the event's money unit (SYNC-22.3, SYNC-23.5, SYNC-435.1), but not Equally, because an expense that carries no split and whose shares are the result of an even split is Equally on every phone anyway (LEDGER-287.4); when a group becomes a shared ledger, it records the split for every expense (SYNC-436.1); on every phone, an expense's split is the one its money unit gives, and it changes when another phone replaces the money unit (SYNC-391.2, ledger's LEDGER-288.3); splits not yet sent, which an app that did not yet sync splits left on this phone, are written as events before uploading when syncing (SYNC-437.1); once the members' phones have all synced, every expense's split and shares are the same (SYNC-438.1).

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

The cleanup is the API deleting by itself what it no longer needs to keep (ADR-0033). It is a function of the API that is given only the database and the API's time; on Cloudflare Workers, Cron triggers it (SYNC-145.2), and on Node it is called directly, which is how the tests run it. The cleanup deletes: the events every member phone in each group has (SYNC-134.3) and the events received more than 30 days ago (SYNC-135.1), the snapshots that do not connect to the events (SYNC-147.1) and the snapshots started more than 30 days ago (SYNC-148.1), the cards of expired invites (SYNC-142.1) and the join requests under them (SYNC-151.1), the request records and registration records sharing's checks no longer need (SYNC-143.1, SYNC-144.1), the group creation records a full 24 hours old (SYNC-379.1), the moves that expired without finishing (SYNC-321.2), and the records of moves whose finishing phone is no longer in any of its groups (SYNC-322.2); it also treats a phone that was approved but has downloaded no events for more than 30 days as having left (SYNC-152.1); it deletes nothing else and removes no other phone (SYNC-141.6). A member phone has an event when the API records its progress in this group and that progress's cursor is no smaller than this event's sequence number; a member phone with no progress yet has no events. In a group, the cleanup deletes only from the start: it deletes every event up to and including some sequence number, so the sequence numbers of the events a group stores follow one after another, with no gap. The sequence number a group is cleared to is the greatest sequence number among the events the cleanup has deleted in this group, and 0 while it has deleted none; the events a group stores are those whose sequence number is greater than it, up to the group's latest sequence number. An event the cleanup deletes is no longer in the group: its content does not stay in the database, its size no longer counts in the size of the events the group stores (SYNC-138.1), and its event ID, uploaded again, is an event the group does not have yet (SYNC-139.1). The answer that a snapshot is needed is another kind of answer the API gives a download (SYNC-136.2): status code 410 and a body that passes SYNC-137.1's judging. It is not a refusal of the event API, because the API still records the progress. For how the phone fills in its data after getting it, see SYNC-164.1; for the API answering to continue from here instead when no member phone can make a snapshot, see SYNC-171.1. The handovers an approval leaves (SHARING-185.1) and the key boxes a key rotation leaves (SHARING-260.2) are not deleted by the cleanup because of how long they have been kept: they go with the member phone, and are deleted together only when the cleanup treats that phone as having left (SYNC-152.1).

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

### Requirement: SYNC-352.1 Dismisses a change not applied

WHEN the user dismisses a change not applied (GROUPS-171.1), the mobile app SHALL make it no longer a change not applied: it writes no event, changes no record, leaves the other changes not applied all unchanged, and it does not appear again after the app is relaunched either; the record its event left (SYNC-31.2) is still kept, and when the same event ID is received again, it is not recorded again (SYNC-350.1).

#### Scenario: dismissing

- **WHEN** Dinner is added, and its own event is not applied; "Dismiss" is tapped on Brisbane's Changes Not Applied, and then the app is relaunched
- **THEN** after the tap, Brisbane has no change not applied, there are no events waiting to upload, and the record the event left is still there; the same after the relaunch

#### Scenario: received again after dismissing

- **WHEN** next, the same event is applied again as it is
- **THEN** Brisbane still has no change not applied

#### Scenario: dismissing only one

- **WHEN** Dinner and Taxi are added in order; first the event adding Taxi is made an own event that is not applied, and then the event adding Dinner; on Changes Not Applied, "Dismiss" is tapped on Taxi's one
- **THEN** Brisbane has one change not applied left, which is the event adding Dinner

### Requirement: SYNC-389.3 A received repayment is a repayment of this group, shown on screen and counted toward the net

WHEN the mobile app applies an event of a repayment a shared ledger received (SYNC-28.3), or an imported snapshot carries a repayment (SYNC-124.2), the mobile app SHALL merge it as SYNC-382.1 and SYNC-383.1 say, store for this shared ledger, in the same SQLite transaction, the value and stamp of each unit of this repayment, or its tombstone, and count it in the latest stamp the phone has seen as with other kinds of records (SYNC-15.1); this phone's snapshot carries it (SYNC-114.3), those whose units have not all arrived yet and those permanently deleted included; an event not applied leaves a record as SYNC-31.2 says; when the same event is received again, the local data does not change. For a repayment whose three units have all arrived and that has not been permanently deleted, the mobile app SHALL, in the same transaction, make this repayment this group stores (ledger) the merged result: the ID is the record's ID, the date, amount and currency are the merged result's, its payer is the record's payer and its receiver the record's receiver, and whether it is in the trash also follows the merged result; and make the open screens show the new data without a relaunch: the repayment rows on the group's screen (LEDGER-350.3) and your net, Balances and the group's card (groups' GROUPS-69.6, GROUPS-71.3, GROUPS-73.4, GROUPS-181.1), the repayment's details screen and read-only details screen (LEDGER-390.1), Deleted Expenses (LEDGER-379.1), and the dot and the count of Group actions (groups' GROUPS-175.3). A received repayment, like those this phone records, is counted only toward the net (LEDGER-353.2): the expense list, the total above the list and Insights are all the same as without it; repayments do not get the possible duplicate mark either (SYNC-200.1 to SYNC-204.1 compare only expenses), and two repayments with the same content are two repayments.

A repayment whose units have just all arrived counts as recorded at that moment, and its place on the same day follows this order (LEDGER-350.3); later changes do not change when it was recorded. A repayment's last modified time follows the rule for expenses (LEDGER-120.1): when, with an applied event, its units have all arrived, or an applied event changes this stored repayment, it is the milliseconds of that event's stamp, unchanged when that is earlier than the time already kept; the same event received again does not change it. When "whether it is in the trash" goes from no to yes, this counts as being moved to the trash at that moment: its row leaves the group's screen, it is no longer counted toward anyone's net (GROUPS-75.3), and it goes to the top of this group's Deleted Expenses, with no Undo message; when it goes from yes to no, it leaves Deleted Expenses, goes back to where it belongs in the group's screen's sort order, and is counted toward the net again. When an applied event restores a repayment from the trash, or permanently deletes it, and this repayment's Undo message (LEDGER-378.1) is still showing on this phone, that message SHALL be hidden at once, as SYNC-44.1 does for expenses. A repayment whose units have not all arrived yet and that this group does not store either, that is, a repayment only partly received, appears on no screen and is counted in no amount. A repayment this group stores whose record lacks units (SYNC-427.2) is different: it is a repayment this phone already had, still shown and still counted toward the net, and not deleted because its record lacks units; when an applied event gives its record a unit, or changes a unit the record already has, that unit of this stored repayment follows the merged result, the units the record does not have yet keep the stored values, and the screens change along with it as above. A repayment whose payer or receiver is neither a member nor a former member of this group is still applied and still counted toward the net (ADR-0058); for how the screens show it, see LEDGER-389.1 and groups' GROUPS-196.1.

WHEN an event that permanently deletes a shared ledger repayment is applied, the mobile app SHALL delete this stored repayment from the local data, leaving only the tombstone: it no longer appears on any screen, the same for one in the trash, it is counted in no amount, and an open details screen shows only "Repayment not found." (LEDGER-370.1); whatever event of this repayment is applied afterwards, and even when its first event arrives later than the deletion, it does not appear.

IF a repayment's ID is, in the local data, the ID of another group's repayment, that is, a repayment's record another shared ledger records, or a repayment another group stores (LEDGER-354.4), whether or not that group is a shared ledger and whether or not it is a read-only copy, THEN the mobile app SHALL not change that one, nor store it in this shared ledger, and the events after it and the snapshot's other records are applied as usual (SYNC-32.1, SYNC-128.3).

WHEN a phone that did not have this group before imports a snapshot (SYNC-125.4), the mobile app SHALL make the repayments in the snapshot whose three units have all arrived this group's repayments, those in the trash being in the trash: among repayments and expenses of the same day, whichever has the later creation stamp counts as stored later; among repayments and expenses in the trash, whichever has the later stamp for "whether it is in the trash" counts as moved in later; a repayment's last modified time is the milliseconds of the latest stamp among its three units; repayments in the trash all count as seen by this phone (GROUPS-175.3). When a phone that already has this shared ledger imports a snapshot (SYNC-127.3), the stored repayments are the merged result, and the screens are the same as when applying events above.

#### Scenario: applying a repayment's first event

- **WHEN** there is Dinner, and the first event of another phone's repayment is applied
- **THEN** there are no records events not applied leave; this phone's snapshot has this repayment, the values of its three units being its date, its money unit and not in the trash, its stamps and its creation stamp each being `T+120000/0/phone-b`, and it is not a record that already existed when the group became a shared ledger; Brisbane stores one repayment, whose ID is this record's ID, with the date `2026-10-30`, 5000 USD, the payer Taylor and the receiver Casey, not in the trash

#### Scenario: shown on the group's screen, counted toward the net

- **WHEN** there is Dinner, Brisbane's screen is open, and the first event of another phone's repayment is applied
- **THEN** without the screen being reopened, Brisbane's screen has the repayment row "You paid Casey" "$50.00" "Repayment", and your net changes from "You owe: $33.34" to "You're owed: $16.66"; Balances is "Taylor (You)" "Is Owed $16.66" "Paid $0.00 · Share $33.34" "Repaid $50.00 · Received $0.00", "Casey" "Is Owed $16.68" "Paid $100.01 · Share $33.33" "Repaid $0.00 · Received $50.00", "Blake" "Owes $33.34" "Paid $0.00 · Share $33.34"

#### Scenario: counted only toward the net

- **WHEN** there is Dinner, and the first event of another phone's repayment is applied
- **THEN** the expense list has only Dinner, the total above the list is "$33.34", and the total on Insights is also "$33.34"; on Brisbane's screen, the total above the list is "$100.01", and there is no count of expenses with a mark; the stored expenses are the same as before

#### Scenario: everyone is settled up

- **WHEN** there is Dinner, and the first events of two repayments `phone-b` recorded are applied: Taylor repaying Casey 3334 USD, and Blake repaying Casey 3334 USD
- **THEN** your net on Brisbane's screen is "Settled up"; at the very top of Balances is "Everyone is settled up", and every row is "Settled up"

#### Scenario: later changes

- **WHEN** there is Dinner; after the first event of another phone's repayment is applied, this phone adds Lunch, the same as Dinner, at T+240000; when the phone's clock is T+600000, the event `T+180000/0/phone-b` changing the repayment's amount to 6000 is then applied
- **THEN** in this phone's snapshot, this repayment's money unit is 6000 USD, with the stamp `T+180000/0/phone-b`, and the stamp of its date is still `T+120000/0/phone-b`; its row is "$60.00", and your net is "You owe: $6.68"; on the same day, it is still in the place of one stored after Dinner and before Lunch; its last modified time is T+180000, so sorted by Recently Edited, it is still after Lunch

#### Scenario: an event earlier than this phone's change

- **WHEN** there is Dinner; after the first event of another phone's repayment is applied, this phone adds Lunch at T+240000, and when the phone's clock is T+600000, changes the repayment's amount to 60.00; then the event `T+180000/0/phone-b` changing only its date to `2026-10-29` is applied
- **THEN** the stored repayment's date is `2026-10-29`, and its amount is still 6000 USD; its last modified time is still T+600000, and sorted by Recently Edited, it is still ahead of Lunch

#### Scenario: another phone deletes and restores it

- **WHEN** there is Dinner; after the first event of another phone's repayment is applied, the event `T+150000/0/phone-b` moving it to the trash is applied, and then the event `T+180000/0/phone-b` restoring it
- **THEN** after the first is applied, Brisbane's screen has no row for it, your net is "You owe: $33.34", there is no Undo message, and at the top of Brisbane's Deleted Expenses is its row; after the second is applied, its row is back on Brisbane's screen, your net is "You're owed: $16.66", and Deleted Expenses shows only "No deleted expenses."

#### Scenario: a change arrives before the first event

- **WHEN** there is Dinner; first the event `T+180000/0/phone-b` changing the repayment's amount to 6000 is applied, and then its first event
- **THEN** after the first one is applied, this repayment has only one unit in the snapshot, the money unit, Brisbane does not store it, the screen has no row for it, and your net is "You owe: $33.34"; after the two have been applied, all three units are there, the money unit is 6000 USD, its row is "$60.00", and your net is "You're owed: $26.66"

#### Scenario: a repayment this phone stores whose record lacks units

- **WHEN** there is Dinner, and Brisbane stores a repayment recorded only on this phone: Taylor repaying Casey 50.00 USD, with the date `2026-10-30`; the event `T+180000/0/phone-b` changing the money unit of the repayment with this ID to 6000 USD, the payer Taylor and the receiver Casey, is applied
- **THEN** Brisbane still stores this repayment, at 6000 USD, its date still `2026-10-30`, not in the trash; its row is "$60.00", and your net is "You're owed: $26.66"; in this phone's snapshot it has only one unit, the money unit

#### Scenario: permanent deletion

- **WHEN** the first event of another phone's repayment is applied, its details screen is opened, then the event `T+180000/0/phone-b` permanently deleting it is applied, and after that the event changing its amount to 6000 is applied
- **THEN** the details screen shows only "Repayment not found."; in this phone's snapshot, this repayment has only the tombstone `T+180000/0/phone-b`, and no units; Brisbane does not store it, and neither the group's screen nor Deleted Expenses has its row

#### Scenario: this phone's Undo message is still showing

- **WHEN** this phone records Taylor's repayment and then deletes it, and while the Undo message is still showing, the event `T+180000/0/phone-b` restoring it, or the event permanently deleting it, is applied
- **THEN** the Undo message is hidden at once; the restored one is back on Brisbane's screen

#### Scenario: repayments not applied

- **WHEN** a repayment whose payer is Taylor and whose receiver is also Taylor, a repayment whose currency is `XYZ`, and a repayment whose stamp is an hour later than its received time are applied together, each with its own ID; last is Lunch's first event
- **THEN** they leave three records in order, whose reasons are the structure, the currency and the clock; this phone's snapshot does not have these three repayments, and Brisbane stores no repayment; Lunch is applied

#### Scenario: received again

- **WHEN** after the first event of another phone's repayment and the event changing its amount are applied, these two events are applied again as they are, and then again in the reverse order
- **THEN** the local data is the same as after the first apply, and so is the repayment's last modified time

#### Scenario: the stamp of the next change

- **WHEN** the corrected time is T+60000, the first event of a repayment whose stamp is `T+360000/0/phone-b` is applied, and then Dinner is added
- **THEN** the stamp of Dinner's event is `T+360000/1/phone-a`

#### Scenario: relaunching

- **WHEN** after the first event of another phone's repayment is applied, the app is relaunched
- **THEN** this phone's snapshot still has this repayment, with its content unchanged; Brisbane's screen still has its row

#### Scenario: the payer is not a member

- **WHEN** there is Dinner, and the first event of a repayment is applied: 5000 USD, the receiver Casey, the payer `c0000000-0000-4000-8000-0000000000c9`, and Brisbane has no member or former member with this ID
- **THEN** there are no records events not applied leave; Brisbane stores this repayment, whose payer is that ID; Casey in Balances is "Is Owed $16.68"

#### Scenario: two repayments with the same content

- **WHEN** there is Dinner, and the first events of two repayments are applied, with different IDs, and with the date and the money unit each the same as another phone's repayment's
- **THEN** Brisbane's screen has two rows "You paid Casey", neither with a possible duplicate mark, and the screen has no count of expenses with a mark; your net is "You're owed: $66.66"

#### Scenario: another shared ledger's repayment

- **WHEN** Tokyo is a shared ledger too, and the first event of another phone's repayment has been applied in Tokyo; afterwards, in Brisbane, the first event of a repayment with the same ID, the event changing its amount and the event permanently deleting it are applied, and last Lunch's first event
- **THEN** in Tokyo's snapshot that repayment is the same as before, and so is the repayment Tokyo stores; Brisbane's snapshot does not have this repayment, nor its tombstone, and Brisbane stores no repayment; Lunch is applied

#### Scenario: a repayment this phone recorded in another group

- **WHEN** Tokyo has an expense of 60.00 USD, paid by Taylor and split evenly between Taylor and Casey, and this phone records in Tokyo Casey repaying Taylor 20.00 USD, Tokyo not being a shared ledger, or being a shared ledger too; afterwards, in Brisbane, the first event of a repayment with the same ID as it is applied, and then Lunch's first event
- **THEN** Tokyo's repayment is the same as before, still 20.00 USD, and Tokyo's screen still has its row; Brisbane's snapshot has no record with this ID, and Brisbane's screen has no repayment row; Lunch is applied

#### Scenario: another shared ledger's repayment in a snapshot

- **WHEN** on the new phone, Osaka is a shared ledger with a repayment of 5000 USD; Brisbane has a repayment with the same ID, 6000 USD, with a later stamp, the snapshot Taylor's phone uploads for the new phone carries it, and the new phone imports it
- **THEN** the import succeeds, and the new phone has Brisbane and Dinner; in the local data, Osaka's repayment is the same as before, Brisbane has not stored this repayment, and the snapshot the new phone generates for Brisbane does not have it

#### Scenario: through a snapshot

- **WHEN** Casey's phone has uploaded the first event of a repayment, Taylor's phone syncs and then uploads a snapshot for the new phone, and the new phone imports it, then uploads its own snapshot for Taylor's phone
- **THEN** Taylor's phone has no records events not applied leave; its snapshot has this repayment, the values, stamps and creation stamp of its three units all being that event's; the new phone's import succeeds, and in its snapshot this repayment is exactly the same; Brisbane on each of the two phones stores this repayment, with the same content, and on neither phone do the stored expenses have one more because of it

#### Scenario: the new phone imports a repayment in the trash

- **WHEN** Brisbane has another phone's repayment, and another repayment moved to the trash at `T+150000/0/phone-b`; Taylor's phone uploads a snapshot for the new phone, and the new phone imports it
- **THEN** the new phone's Brisbane stores these two repayments, with the IDs and content all the same as on Taylor's phone: another phone's repayment is not in the trash, and the other one is in the trash

### Requirement: SYNC-390.3 A received store is stored in the expense and shown as usual

WHEN the mobile app applies an event carrying an expense's store unit (SYNC-28.3), or an expense in an imported snapshot carries it (SYNC-124.2), the mobile app SHALL merge it as SYNC-386.1 and SYNC-387.1 say, and store this unit's value and stamp for this expense, also when the value is no store, and this phone's snapshot carries it (SYNC-114.3). For an expense whose six other units have all arrived, when the merge gives this unit another value, this stored expense's store is that value: when the value is a store, the stored store name, address and location are all its, and the address and location stored before are not kept; when the value is no store, the stored expense has no store; the only exception is when this expense keeps a stamp (SYNC-411.1): the record is merged as usual, the stored store and the last modified time do not change because of the received store, and SYNC-411.1 decides them before the sync uploads. When the stored store is already that value, that is, the store name, address and location are all the same, neither the stored expense nor the last modified time changes, and the record stores this unit as usual: this is the case for an expense whose record does not have this unit yet, when the received store is the same as what it stores, or when it has no store and what is received is no store; this expense is not written (LEDGER-120.1). A change of the stored store counts as changing this stored expense (SYNC-29.3): the open screens show the new data without a relaunch, the details screen has or does not have the store card (ledger's LEDGER-263.1, LEDGER-276.1), and the Store row of an Edit Expense opened afterwards (LEDGER-252.2, LEDGER-273.1) and the recent stores (LEDGER-253.3) follow it too, the same on iOS and Android; the last modified time follows LEDGER-120.1: it is the milliseconds of that event's stamp, unchanged when that is earlier than the time already kept; the same holds when a snapshot imported by a phone that already has this expense changes only the store (SYNC-127.3), using the milliseconds of this unit's stamp in the snapshot; when a phone that did not have this group before imports, it follows SYNC-125.4. When the merge does not give this unit another value, for example when the event's stamp is earlier than the record's, or the event carries no store, the stored store, the last modified time and this expense's place on every screen do not change because of it. When the store is replaced, there is no comparison for being overwritten, and no mark is put on it (SYNC-386.1): when the store this phone chose is replaced by another phone's later store, or removed by a later "no store", neither shows a message. An expense with only the store unit appears on no screen; once its six other units have all arrived afterwards, its stored store is this unit's value. IF an event this phone uploaded that carries a store is not applied, THEN the mobile app SHALL roll the store unit back to the received result as SYNC-351.1 says, the stored store following as the value after the rollback; when that calculation gives no such unit, the stored expense has no store.

#### Scenario: another phone adds an expense with a store

- **WHEN** Lunch's first event, carrying the store Starbucks besides, is applied
- **THEN** there are no records events not applied leave; Brisbane's screen has Lunch's card, "Lunch", "$30.00", "Food & Dining", "Paid by Casey"; Lunch's details screen has the store card, with "Store", "Starbucks Taipei 101 ›" and its address, and tapping the link opens `https://maps.apple.com/?q=Starbucks%20Taipei%20101&ll=25.033964,121.564468`; in this phone's snapshot, Lunch has seven units, the store being Starbucks, with that event's stamp

#### Scenario: an event changing only the store

- **WHEN** there are Dinner and Taxi, added in that order, and Brisbane's screen's sort order is Recently Edited; the event `T+120000/0/phone-b` changing only Dinner's store to Night market stall is applied
- **THEN** the stored Dinner's store is Night market stall, with no address or location, and its last modified time is T+120000; the cards, from top to bottom, are Dinner, Taxi; in this phone's snapshot, Dinner's store is Night market stall, with the stamp `T+120000/0/phone-b`, and the other six units are unchanged

#### Scenario: replacing the store this phone chose

- **WHEN** Starbucks is chosen as the store when Dinner is added; the event `T+120000/0/phone-b` changing Dinner's store to Night market stall is applied
- **THEN** the stored Dinner's store has only the store name "Night market stall", with no address or location of Starbucks; Dinner's details screen shows "Night market stall ›", with no address; there is no message, and Dinner has no mark

#### Scenario: an earlier event

- **WHEN** Starbucks is chosen as the store when Dinner is added, so the store unit's stamp is `T+60000/0/phone-a`; the event `T+30000/0/phone-b` changing Dinner's store to Night market stall is applied
- **THEN** the stored Dinner's store is still Starbucks, along with the address and location; its last modified time is the same as before the apply

#### Scenario: another phone removes the store

- **WHEN** Starbucks is chosen as the store when Dinner is added; the event `T+120000/0/phone-b` changing Dinner's store to no store is applied
- **THEN** Dinner's details screen has no store card, and the stored Dinner has no store name, address or location; in this phone's snapshot, Dinner's store is no store, with the stamp `T+120000/0/phone-b`

#### Scenario: receiving "no store" when the record does not have the store unit yet

- **WHEN** the store of the Dinner this phone stores is Starbucks, it does not keep a stamp, and its record does not have the store unit (SYNC-411.1); the event `T+120000/0/phone-b` changing only Dinner's store to no store, or the event changing it to Night market stall, is applied
- **THEN** after the apply, without waiting for the next sync, the stored Dinner has no store, the details screen has no store card, and the last modified time is T+120000; in the latter case, the stored store is Night market stall, with no address or location of Starbucks

#### Scenario: the received store is the same as the stored one

- **WHEN** there are Dinner and Taxi, added in that order, and Brisbane's screen's sort order is Recently Edited; Dinner's record does not have the store unit, the stored Dinner has no store either, and the event `T+120000/0/phone-b` changing only Dinner's store to no store is applied; or the stored Dinner's store is Starbucks, along with the address and location, it does not keep a stamp, and the applied event changes the store to the same Starbucks
- **THEN** in this phone's snapshot, Dinner's store is that value, with the stamp `T+120000/0/phone-b`; the stored Dinner and its last modified time are the same as before the apply, and the cards, from top to bottom, are still Taxi, Dinner

#### Scenario: receiving a store with the same name and a different address or location

- **WHEN** as above, the stored Dinner's store is Starbucks, along with the address and location, it does not keep a stamp, and the applied event changes the store to a Starbucks with the same name and a different address; or to a Starbucks with the same name and the same address and a different location
- **THEN** in this phone's snapshot, Dinner's store is the event's value, with the stamp `T+120000/0/phone-b`; the stored Dinner's store is replaced with it, along with the address and location, and the last modified time is T+120000; the cards, from top to bottom, are Dinner, Taxi

#### Scenario: Edit Expense and the recent stores

- **WHEN** after the event `T+120000/0/phone-b` changing Dinner's store to Starbucks is applied, Dinner's Edit Expense is opened; then New Expense is opened and the Store row is tapped
- **THEN** the Store row of Edit Expense is "Store, Starbucks Taipei 101", with its address below; New Expense's menu has "Starbucks Taipei 101"

#### Scenario: while the details screen is open

- **WHEN** Dinner's details screen is open, with no store; the event `T+120000/0/phone-b` changing Dinner's store to Starbucks is applied
- **THEN** without the screen being reopened, the details screen has "Store" and "Starbucks Taipei 101 ›"

#### Scenario: an expense with only a store

- **WHEN** the phone does not have Lunch yet, and the event `T+120000/0/phone-b` changing only its store to Starbucks is applied
- **THEN** the stored expenses do not have it, and Brisbane's screen has no cards; when Lunch's first event, carrying no store, is then applied, there is Lunch's card, and the stored Lunch's store is Starbucks

#### Scenario: a store outside the rules

- **WHEN** Night market stall is chosen as the store when Dinner is added; the event `T+120000/0/phone-b` changing Dinner's store to a store whose latitude is 91 is applied
- **THEN** the event leaves a record, and the reason is the structure; the stored Dinner's store is still Night market stall, and in this phone's snapshot the store unit's stamp is still `T+60000/0/phone-a`

#### Scenario: its own store event is not applied

- **WHEN** Dinner with no store is added, and its own event is received; on Edit Expense only the store Starbucks is chosen and Save is tapped, and its own event is not applied
- **THEN** the stored Dinner has no store, and the details screen has no store card; in this phone's snapshot, Dinner has no store unit; Brisbane has one change not applied

#### Scenario: its own store event is not applied, rolling back to another phone's store

- **WHEN** Dinner is added, and its own event is received; the event `T+120000/0/phone-b` changing Dinner's store to Night market stall is applied; on Edit Expense the store is changed to Starbucks and Save is tapped, and its own event is not applied
- **THEN** the stored Dinner's store is Night market stall, with no address or location; in this phone's snapshot, Dinner's store is Night market stall, with the stamp `T+120000/0/phone-b`

#### Scenario: a snapshot that changed only the store

- **WHEN** Taylor's phone and Casey's phone each have Dinner, with the last modified time T; an event changing Dinner's store to Starbucks at T+180000 has been applied by Taylor's phone, and not yet by Casey's phone; Taylor's phone uploads a snapshot for Casey's phone, and Casey's phone imports it
- **THEN** the Dinner Casey's phone stores has the store Starbucks, along with the address and location, and the last modified time T+180000; everything else is the same as before the import; in its snapshot, Dinner's store is Starbucks, with that event's stamp

#### Scenario: through a snapshot

- **WHEN** Casey's phone has uploaded the event changing Dinner's store to Starbucks, Taylor's phone syncs and then uploads a snapshot for the new phone, and the new phone imports it, then uploads its own snapshot for Taylor's phone
- **THEN** in each of the two snapshots, Dinner's store is Starbucks, with that event's stamp; the Dinner Taylor's phone stores and the Dinner the new phone stores each have the store Starbucks, along with the address and location

### Requirement: SYNC-411.1 Stores not yet sent are written as events before uploading when syncing

An app that did not yet sync expenses' stores does not write a shared ledger expense's store into events, but stores it only on this phone, and keeps for this expense the stamp of the last save that changed the store, a save that removed the store included; an expense's kept stamp below means this stamp. When that save also wrote an event, the kept stamp is the same as that event's stamp; a store recorded before the group became a shared ledger has no kept stamp. A store that app receives is stored only in the record, and does not change the stored expense. Such a state also comes from that app's export files (backup) and from what is kept when joining again (sharing's SHARING-289.6). When what is kept is not a stamp as SYNC-4.5 defines it, that is, when the milliseconds and counter are not integers between 0 and 9,007,199,254,740,991, or the device ID is not one or more visible ASCII characters, for example one that an altered export file brought, it is treated as if none were kept. This app keeps no new stamps: when a save writes this expense's store into an event (SYNC-23.5), this expense no longer keeps a stamp. WHILE an expense keeps a stamp, the mobile app SHALL merge a received store into its record as usual (SYNC-390.3), but not change the stored store or the last modified time: the stored store is decided by the step below.

WHEN the mobile app syncs a shared ledger (SYNC-68.3), the mobile app SHALL, after the download before this sync's upload is done, in the same SQLite transaction, do the following for each expense of this shared ledger, in ascending order of expense ID (compared the way SYNC-1.1 compares device IDs), expenses in the trash too.

An expense that keeps a stamp: first the stamp is decided: it is the kept one, except that when its device ID is not this phone's device ID in this shared ledger, for example after moving to a new phone or joining again (sharing), the milliseconds and counter stay the same and the device ID is replaced with this phone's. Then "changing the store to the stored store at this stamp" is taken as an event, "changing it to no store" when the stored expense has no store, and compared with this expense's record for order as SYNC-386.1 and SYNC-387.1 say. When the record has no store unit, or this unit's stamp is earlier than it, the mobile app SHALL merge it into the record and write an event waiting to upload (SYNC-21.1): carrying only the store unit, the value being the stored store name, address and location, or no store, written the same way as in SYNC-23.5, carrying no version it is based on, its stamp being the one decided above, with no other taken, and the latest stamp the phone has seen following SYNC-15.1; the stored expense and its last modified time stay unchanged. The event is written also when this unit's original value is the same as the stored one: the kept stamp being later means this phone later saved the same store again, which is a later change, and a store another phone changed between the two must lose to it. When this unit's stamp in the record is not earlier than it, no event is written, the record stays unchanged, and the stored store is replaced with this unit's value, the stored expense having no store when the value is no store; when the stored store changes because of this, the last modified time uses the milliseconds of this unit's stamp, as SYNC-390.3 says. After each of the two results, this expense no longer keeps a stamp. So a store removed on that app, like a store chosen there, is sent together with its stamp, and the later change stays: a later "no store" removes another phone's earlier store, and an earlier one loses to it.

An expense that keeps no stamp: when the record has the store unit, the stored store is this unit's value, replaced with it when the stored one differs, with the last modified time as SYNC-390.3 says; that is how a store that app received comes to show, and a store recorded before the group became a shared ledger cannot win against a store or a "no store" that another phone sends afterwards. When the record does not have this unit and the stored expense has a store, a new stamp is taken (SYNC-2.1), and the store is merged into the record and an event written, as above. When the record does not have this unit and the stored expense has no store either, nothing is done, and this unit is not recorded for it.

IF the size of the event to be written is more than 65,536 bytes (SYNC-27.2), THEN the mobile app SHALL not write this event, nor change this expense's record, stored store or kept stamp, nor show an alert, and handle the other expenses as usual. This store then exists only on this phone, and other phones cannot see it; every later sync does the above again, with the same result. It stays until the user replaces it on Edit Expense, or another phone's store replaces it: for an expense that keeps a stamp, once this unit's stamp in the record is not earlier than the kept one; for an expense that keeps none, as soon as the record has this unit, the store is replaced with that value, whatever its stamp (SYNC-390.3).

Once this is done, apart from those too large, no expense of this shared ledger keeps a stamp, and for every expense whose six units have all arrived, the stored store is this unit's value in the record, so the same change is written as an event only once, and later syncs write no more; the events written are checked as SYNC-84.1 says, then uploaded in this sync. An event written here can have the same stamp as another event of this phone, namely the event that app's save wrote, which may already be uploaded or may still be waiting to upload. The two events change different units, and are merged separately (SYNC-386.1). When SYNC-85.1 and SYNC-96.1 replace the stamps of events waiting to upload, and when SYNC-351.1 rolls back an event not applied, it is still done event by event: what is replaced or rolled back along with it is only the units that event itself changed, and the versions those units are based on that other events waiting to upload record for them. So the store unit's stamp follows the event written here, and the other units' stamps follow that save's event; when each of the two events must be replaced, each gets a new stamp of its own, and every phone's records are still the same (SYNC-91.1). When only the event written here is replaced, the units that save's event changed still record the original stamp, which is a remaining stamp (SYNC-85.1): the new stamp is later than it, and after the replacement the latest stamp the phone has seen is not earlier than it either, so later changes are still later than that save.

When any one of these cannot be saved, none is kept, and this sync ends there, sending no more requests; the next sync does it all again from the start. The download being done means it read page by page to the end (SYNC-69.2), without stopping on the way. When this sync's download is not done, for example with no network, when the API says this phone is not a member (SYNC-300.1), or when the download stops at an event of a key epoch this phone has no key for (SYNC-73.1) or at an event of an unsupported format version (SYNC-74.1), this step has not been done yet, and this sync writes no store events: after where it stopped there may be another phone's later store, and a store recorded before the group became a shared ledger is written as an event only once the download reads to the end, at which point it loses to that store. On a phone that has been removed and does not know it yet, stores not yet sent do not become events waiting to upload, and are kept, when joining again, as SHARING-289.6 says. A read-only copy does not sync, nor write events (SYNC-302.1), so its stored stores and kept stamps all stay unchanged.

These scenarios follow the mobile app's scenarios. "Starbucks recorded only on this phone, keeping X" is: the store of Dinner as this phone stores it is Starbucks, along with the address and location, this expense keeps the stamp X, and its record has no store unit, unless stated otherwise.

#### Scenario: a store with a kept stamp

- **WHEN** Dinner has Starbucks recorded only on this phone, keeping `T+60000/3/phone-a`; the corrected time is T+600000, and Brisbane is synced
- **THEN** after the download and before the upload, an event is written: carrying only the store, the value being Starbucks, along with the address and location, with no version it is based on, and the stamp `T+60000/3/phone-a`; it is uploaded in this sync; in this phone's snapshot, Dinner's store is Starbucks, with the stamp `T+60000/3/phone-a`; the stored Dinner and its last modified time stay unchanged

#### Scenario: another phone receives it

- **WHEN** Taylor's phone's Dinner has Starbucks recorded only on this phone, and Casey's phone also has Dinner, with no store; Taylor's phone syncs, then Casey's phone syncs
- **THEN** the store of the Dinner Casey's phone stores is Starbucks, along with the address and location; on neither of the two phones are there records events not applied leave

#### Scenario: a store with no kept stamp

- **WHEN** Dinner stores the store Night market stall and keeps no stamp, and its record has no store unit; the latest stamp this phone has seen is `T+60000/4/phone-a`, the corrected time is T+600000, and Brisbane is synced
- **THEN** the event written carries only the store Night market stall, with the stamp `T+600000/0/phone-a`

#### Scenario: a store with no kept stamp, with another phone's store in the record

- **WHEN** Dinner stores the store Starbucks and keeps no stamp, and in its record the store is Night market stall, with the stamp `T+120000/0/phone-b`; or this phone downloads that event only when syncing
- **THEN** in neither case is an event written; the stored Dinner's store is Night market stall, with no address or location, and the last modified time is T+120000

#### Scenario: what is kept is not a stamp

- **WHEN** Dinner stores the store Starbucks, and what it keeps is "not a stamp"; or a stamp whose milliseconds are −1; or a stamp with no device ID; the corrected time is T+600000, and Brisbane is synced
- **THEN** the sync completes as usual; the event written carries only the store Starbucks, with the newly taken stamp `T+600000/0/phone-a`

#### Scenario: the kept stamp names another device

- **WHEN** this phone's device ID in Brisbane is `phone-a`; Dinner has Starbucks recorded only on this phone, keeping `T+60000/3/phone-old`; Brisbane is synced
- **THEN** the stamp of the event written is `T+60000/3/phone-a`; when another phone downloads it, it can be applied, and the device is not a reason for not applying it

#### Scenario: the two phones each recorded a different store

- **WHEN** Taylor's phone's Dinner has Starbucks recorded only on this phone, the milliseconds of its kept stamp being T+60000; the same Dinner on Casey's phone has Night market stall recorded only on this phone, the milliseconds of its kept stamp being T+120000; the two phones take turns syncing until there are no new events, whichever syncs first
- **THEN** on each of the two phones, the stored Dinner's store is Night market stall, with no address or location of Starbucks; in the two phones' snapshots, this unit's stamp is the same

#### Scenario: another phone's store in the record is later

- **WHEN** in Dinner's record the store is Night market stall, with the stamp `T+120000/0/phone-b`, while what this phone stores is Starbucks, keeping `T+60000/3/phone-a`; Brisbane is synced
- **THEN** no event is written; the stored Dinner's store is Night market stall, with no address or location, and the last modified time is T+120000; the record stays unchanged

#### Scenario: another phone's store in the record is earlier

- **WHEN** in Dinner's record the store is Night market stall, with the stamp `T+30000/0/phone-b`, and what this phone stores is Starbucks, keeping `T+60000/3/phone-a`; Brisbane is synced
- **THEN** an event carrying only the store Starbucks, with the stamp `T+60000/3/phone-a`, is written; the stored Dinner's store is still Starbucks; in this phone's snapshot, Dinner's store is Starbucks, with the stamp `T+60000/3/phone-a`

#### Scenario: another phone's store downloaded while a stamp is kept

- **WHEN** Dinner has Starbucks recorded only on this phone, keeping `T+60000/3/phone-a`; this sync downloads the event `T+30000/0/phone-b` changing Dinner's store to Night market stall; or the stamp of the event downloaded is `T+120000/0/phone-b`
- **THEN** in the former case, an event of Starbucks is written, and the two phones each end up with Starbucks; in the latter, no event is written, and the stored Dinner's store is Night market stall

#### Scenario: the same store saved again later

- **WHEN** in Dinner's record the store is Starbucks, with the stamp `T+10000/0/phone-b`, and what this phone stores is also Starbucks, keeping `T+30000/1/phone-a`; Casey's phone, while offline, changes the store to Night market stall at `T+20000/0/phone-b`; the two phones take turns syncing
- **THEN** Taylor's phone writes an event carrying only the store Starbucks, with the stamp `T+30000/1/phone-a`; on each of the two phones, the stored Dinner's store is Starbucks

#### Scenario: another phone removed the store in the record

- **WHEN** in Dinner's record the store is no store, with the stamp `T+120000/0/phone-b`, and what this phone stores is Starbucks, keeping `T+60000/3/phone-a`; Brisbane is synced
- **THEN** no event is written; the stored Dinner has no store

#### Scenario: an expense with no store fills in the received store

- **WHEN** the Dinner this phone stores has no store and keeps no stamp, and in its record the store is Starbucks, with the stamp `T+120000/0/phone-b`; Brisbane is synced
- **THEN** no event is written; the stored Dinner's store is Starbucks, along with the address and location, and the last modified time is T+120000

#### Scenario: a removed store later than another phone's store

- **WHEN** the Dinner this phone stores has no store, keeping `T+180000/0/phone-a`, and in its record the store is Starbucks, with the stamp `T+120000/0/phone-b`; Lunch has no store either, keeping `T+180000/1/phone-a`, and its record has no store unit; Brisbane is synced, then Casey's phone syncs
- **THEN** two events are written, each carrying only the store, with the value no store, and with the stamps `T+180000/0/phone-a` and `T+180000/1/phone-a`; on each of the two phones, the stored Dinner and Lunch have no store, and on Casey's phone, Dinner's details screen has no store card

#### Scenario: a removed store earlier than another phone's store

- **WHEN** the Dinner this phone stores has no store, keeping `T+60000/0/phone-a`, and in its record the store is Starbucks, with the stamp `T+120000/0/phone-b`; Brisbane is synced
- **THEN** no event is written; the stored Dinner's store is Starbucks, along with the address and location, and the last modified time is T+120000

#### Scenario: an event too large

- **WHEN** Dinner has a store recorded only on this phone whose store name is 70,000 "a", and Taxi has Night market stall recorded only on this phone, whichever has the smaller ID; Brisbane is synced two times
- **THEN** only the event of Taxi's store is written, once, with no alert; the stored Dinner's store is still the one with that store name, and its record still has no store unit; the sync completes as usual; on another phone, Dinner has no store

#### Scenario: a store too large stays until another phone's later store arrives

- **WHEN** Dinner has a store recorded only on this phone whose store name is 70,000 "a", keeping `T+60000/3/phone-a`; the event `T+30000/0/phone-b` changing Dinner's store to Night market stall is downloaded; later the event `T+120000/0/phone-b` changing it to Starbucks is downloaded
- **THEN** after the former, the stored Dinner's store is still the one with that store name; after the latter it is Starbucks, and later syncs no longer do anything for it

#### Scenario: the same stamp as that save's event

- **WHEN** while this phone's clock is an hour fast, that app changes Dinner's title to Supper and chooses the store Starbucks, writing the title's event, not yet uploaded, with the kept stamp the same as that event's; afterwards Brisbane is synced, then Casey's phone syncs
- **THEN** the two events each have their stamp replaced with a new one, the title's being earlier; the two phones' records are the same, Supper's title unit having the stamp of the title's event, and its store unit that of the store's event; on each of the two phones, what is stored is Supper, with the store Starbucks

#### Scenario: only the store's event has its stamp replaced

- **WHEN** while the API's time is T+330000 and this phone's clock is T+600000, that app changes Dinner's title to Supper and chooses the store Starbucks, writing the title's event `T+600000/0/phone-a`, with the kept stamp the same as it, and a sync uploads the title's event as usual; afterwards, while this phone's clock is T+180000, Brisbane is synced, then the title is changed to "Late supper", Brisbane is synced again, and then Casey's phone syncs
- **THEN** only the store's event has its stamp replaced, with `T+600001/0/phone-a`: the title unit still records `T+600000/0/phone-a`, which is a remaining stamp; the Late supper event has the stamp `T+600001/1/phone-a` when it is written, which is replaced with `T+600002/0/phone-a` before uploading, as SYNC-85.1 says; Casey's phone stores Late supper, with the store Starbucks

#### Scenario: a sync whose download is not done

- **WHEN** the Dinner Taylor's phone stores has Starbucks, recorded before the group became a shared ledger, and keeps no stamp, and its record has no store unit; Casey's phone first uploads an event that Taylor's phone cannot download: an event of format version 2, or an event of a key epoch for which Taylor's phone has no key yet; afterwards, at T+120000, Casey's phone changes Dinner's store to Night market stall and syncs; Taylor's phone syncs two times at T+180000, the download stopping at that event each time
- **THEN** Taylor's phone writes no event and does not upload, and the stored Dinner's store is still Starbucks; on the API, the only event carrying a store is Casey's phone's. In the latter case, once Taylor's phone gets the key of that key epoch and syncs again, the download reads to the end, and still no event is written; on each of the two phones, the stored Dinner's store is Night market stall

#### Scenario: written only once

- **WHEN** Dinner has Starbucks recorded only on this phone; Brisbane is synced two times, or synced once, then synced again after the app is relaunched
- **THEN** only one event is written, and on the API there is only one event carrying the store

#### Scenario: no such store

- **WHEN** Starbucks is chosen as the store when Dinner is added, writing an event carrying seven units; Brisbane is synced
- **THEN** no extra event is written, and the only one uploaded is that one

#### Scenario: an expense in the trash

- **WHEN** Dinner, in the trash, has Starbucks recorded only on this phone; Brisbane is synced
- **THEN** an event carrying only the store Starbucks is written

#### Scenario: a read-only copy

- **WHEN** Dinner has Starbucks recorded only on this phone, and Brisbane becomes a read-only copy; afterwards it is asked to sync
- **THEN** no event is written; the stored Dinner's store is still Starbucks, and the kept stamp is unchanged

#### Scenario: a phone that has been removed and does not know it yet

- **WHEN** Dana's phone's Dinner has Starbucks recorded only on this phone; another phone removes Dana from Brisbane, and Dana's phone does not know it yet; Dana's phone syncs Brisbane
- **THEN** Brisbane becomes a read-only copy, with no events waiting to upload; Dinner's store is still Starbucks; later, when joining again, there is no alert about changes that will be lost, the sync after joining writes Starbucks as an event, and on other phones Dinner's store is Starbucks

#### Scenario: it cannot be saved

- **WHEN** Dinner and Taxi each have a store recorded only on this phone, and this phone also has another event waiting to upload; while Brisbane is synced, a write fails, whichever write it is
- **THEN** there is no case in which the store event of only one of them is written; when no store event is kept, the record and the stored expenses are the same as before, and that sync sends no upload request; after recovery, syncing again writes two events, each once

### Requirement: SYNC-391.2 A shared ledger expense's split is the one its money unit gives

The mobile app SHALL make each shared ledger expense's split (ledger's LEDGER-287.4), that is, the one Edit Expense brings in (LEDGER-55.5) and the one the details screen shows (LEDGER-66.6), the one the money unit in its record gives (SYNC-435.1): when this unit carries a split this app wrote, it is that split, the same kind of split with the same percentages, share amounts, items and Left over settings; when it carries no split, or carries one this app did not write, it is Equally when the shares are the result of an even split, and there is no split when they are not. The only exception is a split not yet sent (SYNC-437.1). When what the split this phone stores for it is written as (SYNC-435.1) is the same as what this unit carries, it is not a split not yet sent, and the split is still the one this unit gives, also when the stored one is not what saving would store: an altered export file (backup's BACKUP-44.2) can bring items whose names have spaces at the start or end, items with no name whose amount is 0, an Equally whose shares are not the result of an even split, or Left over settings other than Shared equally carried by a By amount whose share amounts use up the whole amount (when the whole amount is used up, the Left over is written as split evenly among everyone), and none of these shows, the same as on the other phones. It is the same however this unit's value came about: written by a save on this phone (SYNC-22.3, SYNC-23.5, SYNC-132.1), recorded when the group became a shared ledger (SYNC-436.1), merged from an applied event (SYNC-28.3) or an imported snapshot (SYNC-124.2), obtained by rolling back this phone's event not applied (SYNC-351.1), or left in the record by an app that did not yet sync splits: that app keeps a received split without showing it, and this app, once launched, shows it without waiting for a sync. When the split this unit carries cannot give the shares it carries, the split is still that split, the shares are still the ones received, and no phone recalculates them (ADR-0058): until the user changes the amount, the people sharing or the split's numbers, the shares on Edit Expense are the stored shares (ledger's LEDGER-284.5), so a save that does not change this unit does not write it, nor change the shares (SYNC-23.5).

WHEN an applied event or an imported snapshot makes a shared ledger expense's money unit carry a split, the mobile app SHALL merge as SYNC-12.2 says, storing this unit's value, split included, and its stamp as they are, also for a split this app did not write, and this phone's snapshot carries it as it is (SYNC-114.3); the stored expense's amount, currency, payments and shares are that unit's, and every screen shows and calculates with them (SYNC-29.3), without recalculating the shares from the split; when the shares and the split do not match, the shares used are still the received ones, and the details screen and Edit Expense still show that split, until someone saves the money unit again (ADR-0058). When it is later replaced with a money unit that carries no split, this expense's split follows that unit too. When a received event or snapshot is compared with this phone's own money change (SYNC-130.1, SYNC-168.1), and when deciding whether an expense needs review, two money units are compared splits included (SYNC-14.2): two units whose amount, currency, payments and shares are all the same and that differ only in the split are two different units.

The split is also one of the items of this stored expense: when an applied event makes any one of the stored amount, currency, payments, shares or this expense's split different, it counts as changing this stored expense (SYNC-29.3): an open details screen shows the new split without being reopened, and the last modified time (LEDGER-120.1) is the milliseconds of that event's stamp, not changed when that is earlier than the time already kept, an event that replaces only the split included. When none of the five differs, for example when the money unit only gains, loses or swaps a split this app did not write, this stored expense is not changed, and its last modified time and its place on every screen stay unchanged. A phone that already has this expense imports a snapshot as SYNC-127.3 says; a phone that did not have this group before imports as SYNC-125.4 says. IF an event this phone uploaded that carries the money unit is not applied, THEN the mobile app SHALL roll back the money unit to the received result as SYNC-351.1 says, and this expense's split follows as the one that unit gives after the rollback: the split that change replaced or removed comes back.

#### Scenario: another phone adds an expense with a split

- **WHEN** Lunch's first event is applied, whose money unit's shares are, in order, Taylor 2100, Casey 900, and which also carries a split: the way By percentage, the people sharing, in order, Taylor and Casey, and the percentages 70 and 30
- **THEN** there are no records events not applied leave; the stored Lunch is 3000 USD, Casey paying 3000, with the shares, in order, Taylor 2100, Casey 900; on Lunch's details screen, "HOW IT WAS SPLIT" is followed, in order, by "Split", "By percentage", "Taylor (You)", "70%", "Casey", "30%"; its Edit Expense is "Split, By percentage", with the fields "70" and "30"; in this phone's snapshot, Lunch's money unit carries the same split, the same in every item

#### Scenario: items another phone wrote

- **WHEN** Dinner is added, and the event with items is applied
- **THEN** on Dinner's details screen, "HOW IT WAS SPLIT" is followed, in order, by "Split", "By item", "Pizza", "Everyone", "$40.01", "Drinks", "Everyone", "$60.00", with no "Left over"; its Edit Expense is "Split, By item", "Item 1 name" is "Pizza", "Item 1 amount" is "40.01", "Item 2 name" is "Drinks", "Item 2 amount" is "60.00", and the two are each "For, Everyone"

#### Scenario: By amount and Left over another phone wrote

- **WHEN** Dinner is added, and the event is applied in which `phone-b` changes Dinner's money unit to 10001 USD, Casey paying 10001, the shares, in order, Blake 2000, Taylor 4001, Casey 4000, carrying a split: the way By amount, the people sharing, in order, Blake, Taylor and Casey, one row, 2000 for Blake, and the rest split evenly among Taylor and Casey
- **THEN** Dinner's Edit Expense is "Split, By amount", the three share amount fields are, in order, "20.00", empty and empty, and it has "Left over $80.01, Shared equally" and "Between, 2 people"; on the details screen, "By amount" is followed, in order, by "Blake", "$20.00", "Left over $80.01", "Shared equally", "Between", "Taylor (You), Casey"

#### Scenario: Left over percentages another phone wrote

- **WHEN** Dinner is added, and the event is applied in which `phone-b` changes Dinner's money unit to 10001 USD, Casey paying 10001, the shares, in order, Blake 2800, Taylor 4801, Casey 2400, carrying a split: the way By amount, the people sharing, in order, Blake, Taylor and Casey, one row, 2000 for Blake, and the rest by percentage, in order, 10, 60 and 30
- **THEN** Dinner's Edit Expense is "Split, By amount" and "Left over $80.01, By percentage", and the three Left over percentage fields are, in order, "10", "60" and "30"; on the details screen, "Left over $80.01" is followed, in order, by "By percentage", "Blake", "10%", "Taylor (You)", "60%", "Casey", "30%"

#### Scenario: items an altered export file brought

- **WHEN** Dinner is added, and the event with items is applied; the split this phone stores for Dinner is one an altered export file brought: By item, the items, in order, 40.01 named " Pizza ", 60.00 named "Drinks", and 0 with no name, each for everyone
- **THEN** what it is written as is the same as what Dinner's money unit carries, and it is not a split not yet sent: Dinner's Edit Expense is "Split, By item", the items being, in order, "Pizza" with "40.01" and "Drinks" with "60.00", with no third item; on the details screen, "By item" is followed by "Pizza"

#### Scenario: the Left over split an altered export file brought

- **WHEN** Lunch's first event is applied, whose shares are, in order, Taylor 1000, Casey 2000, carrying a split: the way By amount, the people sharing, in order, Taylor and Casey, two rows, 1000 for Taylor and 2000 for Casey, and the rest split evenly among everyone; the split this phone stores for Lunch is one an altered export file brought: the same share amounts, with the Left over split In proportion
- **THEN** what it is written as is the same as what Lunch's money unit carries, and it is not a split not yet sent: Lunch's Edit Expense is "Split, By amount", with no Left over row; when the amount is changed to "40", it is "Left over $10.00, Shared equally"

#### Scenario: Equally stored, though the shares are not an even split

- **WHEN** Lunch's first event is applied, whose shares are, in order, Taylor 1000, Casey 2000, carrying no split; the split this phone stores for Lunch is an Equally that an altered export file brought
- **THEN** Lunch has no split: its Edit Expense is "Split, not selected", and the details screen has no "HOW IT WAS SPLIT"

#### Scenario: the shares and the split do not match

- **WHEN** there is Dinner, and Lunch's first event is applied, whose shares are, in order, Taylor 1000, Casey 2000, while its split is the percentages 50 and 50
- **THEN** the stored Lunch's shares are Taylor 1000, Casey 2000; in Brisbane's Balances, Taylor's row is "Owes $43.34" "Paid $0.00 · Share $43.34"; on Lunch's details screen, SPLIT is "$10.00" and "$20.00", and HOW IT WAS SPLIT is "By percentage", "50%" and "50%"; its Edit Expense is "Split, By percentage", with the fields "50" and "50", and the shares in RESULT are "$10.00" and "$20.00"; a save that changes only the title to "Brunch" writes an event carrying only the title, and the stored shares stay unchanged

#### Scenario: later replaced with a unit with no split

- **WHEN** the event with items is applied, then the event `T+180000/0/phone-b` is applied, which changes Dinner's amount to 9000 (Casey paying 9000, the shares, in order, Blake 3000, Taylor 3000, Casey 3000) and carries no split
- **THEN** in this phone's snapshot, Dinner's money unit is the 9000 one, with no split; on Dinner's details screen, HOW IT WAS SPLIT is "Split" and "Equally", with no "Pizza"; its Edit Expense is "Split, Equally", and when By item is selected as the split, there are no items

#### Scenario: an event that replaces only the split

- **WHEN** there are Dinner and Taxi, added in that order, Brisbane's screen's sort order is Recently Edited, and Dinner's details screen is open; the event with items is applied
- **THEN** without being reopened, the details screen has "By item", "Pizza" and "Drinks"; Dinner's last modified time is T+120000, and back on Brisbane's screen, the cards, from top to bottom, are Dinner, Taxi; in this phone's snapshot, Dinner's money unit carries Dinner's items, with the stamp `T+120000/0/phone-b`

#### Scenario: only a split this app did not write is replaced

- **WHEN** there are Dinner and Taxi, added in that order, and Brisbane's screen's sort order is Recently Edited; the event `T+120000/0/phone-b` is applied, which changes Dinner's money unit to one whose amount, currency, payments and shares are all the same and which also carries Dinner's even split, then the event `T+180000/0/phone-b` is applied, which changes it back to one carrying no split, with everything else the same
- **THEN** after each of the two applications, the stored expenses and the last modified times are the same as before, the cards, from top to bottom, are still Taxi, Dinner, and on Dinner's details screen HOW IT WAS SPLIT is "Split" and "Equally"; in this phone's snapshot, Dinner's money unit first carries Dinner's even split, with the stamp `T+120000/0/phone-b`, and later has no split, with the stamp `T+180000/0/phone-b`

#### Scenario: a snapshot replaces only a split this app did not write

- **WHEN** Taylor's phone and Casey's phone each have Dinner, with the last modified time T; there is an event at T+180000 that changes Dinner's money unit to one whose amount, currency, payments and shares are all the same and which also carries Dinner's even split, which Taylor's phone has applied and Casey's phone has not yet; Taylor's phone uploads a snapshot for Casey's phone, and Casey's phone imports it
- **THEN** the Dinner Casey's phone stores and its last modified time are the same as before the import; in its snapshot, Dinner's money unit carries that split, with that event's stamp

#### Scenario: differing only in the split also counts as overwritten

- **WHEN** after Dinner's amount is changed to 120.00, the event `T+120000/0/phone-b` is applied: its money unit is, the same as yours, 12000 USD, Casey paying 12000, the shares, in order, Blake 4000, Taylor 4000, Casey 4000, and it also carries Dinner's even split, with the version it is based on being `T+60000/0/phone-a`, the stamp of the event adding Dinner
- **THEN** Dinner is an expense that needs review, and the count of expenses with a mark on Brisbane's screen is 1; when the same event carries no split, Dinner does not need review

#### Scenario: a split outside the rules

- **WHEN** an event is applied that changes Dinner's money unit to one carrying items whose two rows, however, are 4002 and 6000
- **THEN** the event leaves a record; the reason is the sum; the stored Dinner, its split and Dinner in this phone's snapshot are all the same as before

#### Scenario: through a snapshot

- **WHEN** Casey's phone has uploaded the event with items, Taylor's phone syncs and then uploads a snapshot for the new phone, and the new phone imports it, then uploads its own snapshot for Taylor's phone
- **THEN** in the two snapshots, Dinner's money unit carries Dinner's items, with the names and amounts of the two rows all present, and the stamp of that event; on each of the two phones, the stored Dinner's amount, payments and shares are the same as before, and Dinner's split is By item, the items being, in order, "Pizza" 40.01 and "Drinks" 60.00

#### Scenario: an event of this phone removing the split is not applied

- **WHEN** Dinner is added, and the event with items is applied; on Edit Expense, this phone selects Equally as Dinner's split and saves, and the event written carries no split; later this event is not applied and is rolled back (SYNC-351.1)
- **THEN** in this phone's snapshot, Dinner's money unit again carries Dinner's items, with the stamp `T+120000/0/phone-b`; Dinner's Edit Expense is again "Split, By item", with each of the two items present

#### Scenario: a split that an app that did not yet sync splits left in the record

- **WHEN** this phone's data was left by an app that did not yet sync splits: in Dinner's record, the money unit carries Dinner's items, while this phone stores no split for Dinner; this app is launched and has not synced yet
- **THEN** Dinner's Edit Expense is "Split, By item", with each of the two items present; so is HOW IT WAS SPLIT on the details screen

### Requirement: SYNC-435.1 A split this app wrote

The mobile app SHALL write a shared ledger expense's split (ledger's LEDGER-287.4) as the split the money unit carries (SYNC-381.1) like this, the same when writing events (SYNC-22.3, SYNC-23.5, SYNC-437.1) and when a group becomes a shared ledger (SYNC-436.1). When the split is Equally, or this expense has no split, the money unit carries no split. The other three carry a split, whose people sharing are the people in this unit's shares, in the order of the shares. By percentage: the way By percentage, no rows, and the rest by percentage, the percentages being, in order, each person sharing's percentage. By amount: the way By amount, one row for each person sharing whose share amount is greater than 0, in the order of the shares, the amount being their share amount, for them only, with no name. By item: the way By item, the rows being, in order, each item, the amount being the item's amount, whom it is for being the people the item is for, in the order of the shares, with no one listed for an item for every person sharing, and the name being the item's name, null for one with no name. For By amount and By item, how the rest is split follows the Left over settings: Shared equally is split evenly, listing the people sharing the Left over, in the order of the shares, and listing no one when everyone shares it; By percentage is by percentage, the percentages being, in order, each person sharing's Left over percentage; In proportion is in proportion; when the rows' amounts add up to this unit's amount, it is written as split evenly, with no one listed, whatever the Left over settings are. What is written is what a save would store (LEDGER-287.4): an item with no name whose amount is 0 is not written as a row, and names are trimmed (LEDGER-300.1). A split the form stored is already like this; only one an altered export file brought may not be.

The split a money unit carries is "a split this app wrote" when all of the following hold, and every split written as above is one: the way is By percentage, By amount or By item; the split's people sharing are exactly the people in this unit's shares, in the same order; By amount has no row whose amount is 0; By item has at most 100 rows (LEDGER-303.1), no row that has no name and whose amount is 0, and every name is the same as before after being trimmed; when the rows of By amount and By item add up to this unit's amount, the rest is split evenly, with no one listed. The split such a split gives this expense is the form above read in reverse: the rows are the share amounts or the items, and how the rest is split is the Left over settings. A money unit that carries no split, and one that carries any other split, the way Equally included, gives this expense no split: its split is Equally when its shares are the result of an even split, and there is no split when they are not (LEDGER-287.4). This app does not write Equally, because every phone already shows an expense that carries no split and is split evenly as Equally; were it written, every ordinary save and every expense saved before would have to carry an extra split, and it and the unit that carries none would count as two different units (SYNC-14.2).

#### Scenario: By percentage

- **WHEN** Dinner of 10001 USD is added in Brisbane, the people sharing, in order, Taylor and Casey, the split By percentage, Taylor 70, Casey 30; or Taylor 100, Casey 0
- **THEN** the split the event's money unit carries is: the way By percentage, the people sharing, in order, Taylor and Casey, no rows, the rest by percentage 70 and 30; in the latter, 100 and 0, with the shares, in order, Taylor 10001, Casey 0

#### Scenario: By amount

- **WHEN** Dinner of 10001 USD is added, the people sharing, in order, Taylor, Casey and Blake, the split By amount, Taylor 20, Casey 10, Blake not filled in, and the Left over Shared equally, shared by Casey and Blake
- **THEN** the split is: the way By amount, the rows, in order, 2000, for Taylor, with no name, and 1000, for Casey, with no name, and no row for Blake; the rest split evenly among Casey and Blake

#### Scenario: the other two Left over splits

- **WHEN** for the same Dinner, the Left over is By percentage, Taylor 50, Casey 30, Blake 20; or In proportion; or Shared equally, shared by everyone
- **THEN** the rest is, respectively, by percentage 50, 30, 20; in proportion; split evenly, with no one listed

#### Scenario: the assigned amounts use up exactly the whole amount

- **WHEN** Dinner of 10001 USD is added, the people sharing, in order, Taylor and Casey, the split By amount: "70.01" is first filled in "Taylor (You) amount", the Left over split is set to In proportion, then "30" is filled in "Casey amount", and Add is tapped
- **THEN** the split's rows are 7001 and 3000, and the rest is split evenly, with no one listed

#### Scenario: By item

- **WHEN** Dinner of 10001 USD is added, the people sharing, in order, Blake, Taylor and Casey, the split By item: "Wine" 30.01 for Taylor and Blake, one with no name, 12, for everyone, one named "Bread" with no amount filled in, for everyone, and one with neither name nor amount filled in; the Left over In proportion
- **THEN** the split is: the way By item, the rows, in order, 3001, for Blake and Taylor, "Wine"; 1200, no one listed, no name; and 0, no one listed, "Bread"; there is no fourth row; the rest in proportion

#### Scenario: Equally and no split

- **WHEN** Dinner split evenly is added; or the payer of Lunch, whose shares are, in order, Taylor 1000, Casey 2000, carrying no split, is changed to Taylor
- **THEN** the money unit of each of the two events carries no split

#### Scenario: a split this app did not write

- **WHEN** Lunch's first event is applied, 3000 USD, the shares, in order, Taylor 1000, Casey 2000, its money unit carrying one of these splits: the way Equally, the people sharing, in order, Taylor and Casey; the way By percentage, the percentages 50 and 50, the people sharing, in order, Casey and Taylor; the way By percentage, with only Taylor as a person sharing, the percentage 100; the way By amount, one row, 0 for Taylor; the way By item, 101 rows, each 1, for everyone, with no name; the way By item, one row, 0, for Taylor, with no name; the way By item, one row, 1000, for Taylor, named " Wine "; the way By amount, the rows 1000 for Taylor and 2000 for Casey, and the rest in proportion
- **THEN** each is applied, there are no records events not applied leave, and this phone's snapshot carries that split as it is; in each case, Lunch's details screen has no "HOW IT WAS SPLIT", and Edit Expense is "Split, not selected". When the same event has the shares, in order, Taylor 1500, Casey 1500, the details screen has "Split" and "Equally"

#### Scenario: a split this app wrote, on the boundary

- **WHEN** Lunch's first event is applied, carrying a split with the way By item: 100 rows, each 1, for everyone, with no name; or one row, 0, for everyone, named "Bread"; or one row, 1000, for Taylor, named "Red wine", with a space in the middle
- **THEN** in each case, Lunch's Edit Expense is "Split, By item", with 100, 1 and 1 items, respectively

### Requirement: SYNC-436.1 When a group becomes a shared ledger, the money unit carries the expense's split

WHEN a group becomes a shared ledger (SYNC-20.1), the mobile app SHALL, in the same SQLite transaction, make the money unit recorded for each of its expenses carry the split this expense's split is written as (SYNC-435.1), expenses in the trash too: those whose split is By percentage, By amount or By item carry it, and those that are Equally or have no split do not; the stamp is the one this expense got in SYNC-20.1, no event is written, the size is not checked (SYNC-27.2), and no own money change is recorded for any expense (SYNC-129.1). So this phone's snapshot carries these splits (SYNC-114.3), the phone importing it shows them (SYNC-391.2), and this phone's Edit Expense and details screen are the same as before it became a shared ledger; later syncs write no events for these splits (SYNC-437.1).

#### Scenario: the three splits and Equally

- **WHEN** while Brisbane is not yet a shared ledger, four expenses of 10001 USD, the people sharing, in order, Taylor, Casey and Blake, are added: Dinner, By percentage, Taylor 70, Casey 30, Blake 0; Taxi, By amount, Taylor 20, the Left over In proportion; Lunch, By item, "Wine" 30.01 for Taylor and Casey; and Coffee, split evenly; afterwards Brisbane becomes a shared ledger at T
- **THEN** no event is written; in this phone's snapshot, Dinner's money unit carries a split with the way By percentage and the percentages 70, 30 and 0, Taxi's carries a split with the way By amount, one row, 2000 for Taylor, and the rest in proportion, Lunch's carries a split with the way By item, one row, "Wine", 3001 for Taylor and Casey, and the rest split evenly with no one listed, and Coffee's carries no split; each unit's stamp is the same as that expense's other units'; Dinner's Edit Expense is still "Split, By percentage", with the fields "70", "30" and "0"

#### Scenario: an expense in the trash

- **WHEN** while Brisbane is not yet a shared ledger, Dinner, By percentage, Taylor 70, Casey 30, is moved to the trash; afterwards Brisbane becomes a shared ledger
- **THEN** in this phone's snapshot, Dinner's money unit carries that split

#### Scenario: not written again later

- **WHEN** after the same Brisbane becomes a shared ledger, the mobile app syncs; then Dinner's title is changed to "Supper"
- **THEN** the sync writes no event for any expense; the event changing the title carries only the title

### Requirement: SYNC-437.1 Splits not yet sent are written as events before uploading when syncing

An app that did not yet sync splits stores a shared ledger expense's split only on this phone, does not write it into events, and does not record it in the money unit when a group becomes a shared ledger either; when another phone replaces the money unit, it no longer keeps that split. So in the data that app leaves, this phone may store for an expense a split its money unit does not have: the split the stored split is written as (SYNC-435.1) differs from the one the money unit in the record carries, compared as SYNC-388.1 says, one carrying a split and the other not counting too. Below, this expense is said to have a split not yet sent. One storing Equally whose money unit carries no split does not count: the two sides are written the same. This state also comes from that app's export files (backup). This app leaves no new ones: when it saves, it writes the split together with the money unit (SYNC-23.5), and when the money unit changes to another value, the split goes with it (ledger's LEDGER-288.3). WHILE an expense has a split not yet sent, the mobile app SHALL make its split the stored one, with Edit Expense and the details screen showing it, as on that app (the exception to SYNC-391.2).

WHEN the mobile app syncs a shared ledger (SYNC-68.3), the mobile app SHALL, once the download before this sync's upload is done, right after SYNC-411.1's step and in the same SQLite transaction, in ascending order of the expenses' IDs (compared as SYNC-1.1 compares device IDs), write an event waiting to upload (SYNC-21.1) for each expense of this shared ledger that has a split not yet sent, expenses in the trash too: it carries only the money unit, the amount, currency, payments and shares being this unit's current ones in the record, and the split being the one the stored split is written as, with no split when the stored one is Equally; the version it is based on is this unit's current stamp in the record; the stamp is newly taken at that moment (SYNC-2.1). It is merged into the record and, as SYNC-129.1 says, becomes this phone's own money change to this expense, the same as if the user had saved, at that moment, a change to the split only (SYNC-23.5), so when it meets a change this phone has not received yet, it is compared by order and given a mark like any change (SYNC-14.2, SYNC-130.1). The stored expense, its split and its last modified time do not change. For an expense whose money unit an event received in this download replaced, the stored split is already gone, as LEDGER-288.3 says, and there is nothing to write: when another phone changed the amount or the split first, this phone's split not yet sent is gone, with no message (ADR-0058).

IF the event to be written is more than 65,536 bytes in size (SYNC-27.2), THEN the mobile app SHALL not write this event, not change this expense's record or stored split, and show no alert, handling the other expenses as usual. This split then stays only on this phone, and other phones cannot see it; every later sync does the above again, with the same result. It stays until the user changes this expense's money unit on Edit Expense and saves, when the size is checked and an alert shows as SYNC-27.2 says, or until another phone's money unit replaces it.

Once this is done, apart from those too large, no expense of this shared ledger has a split not yet sent, so the same split is written as an event only once, and later syncs do not write it again; the events written are checked as SYNC-84.1 says and uploaded in this sync. If any one of them cannot be saved, none is kept, those SYNC-411.1's step wrote included, and this sync ends there, sending no more requests; the next sync does it all again from the start. When this sync's download is not done (the cases SYNC-411.1 names), this step has not been done yet, and no events for splits are written. A read-only copy does not sync and writes no events (SYNC-302.1), and its stored splits do not change. On joining again, the copy is deleted together with its stored splits (sharing's SHARING-289.6), and splits not yet sent are not kept: when a read-only copy has such expenses, before the user sends the request, "Replace This Copy?" counts each as one change not sent and says it will be gone (SHARING-226.4); after the import, each expense's split is the one the snapshot's money unit gives (SYNC-125.4, SYNC-391.2).

These scenarios follow the mobile app's scenarios. "amounts for each person stored only on this phone" is: Brisbane is a shared ledger, this phone added Dinner and stores By amount for it, Blake 33.34, Taylor 33.34, Casey 33.33, while the money unit in its record carries no split, with the stamp `T+60000/0/phone-a`, unless stated otherwise.

#### Scenario: written as an event

- **WHEN** there are amounts for each person stored only on this phone; the phone syncs when its clock is T+300000, and the download has no new events
- **THEN** before uploading, one event waiting to upload, `T+300000/0/phone-a`, is written: it carries only the money unit, 10001 USD, Casey paying 10001, the shares, in order, Blake 3334, Taylor 3334, Casey 3333, carrying a split with the way By amount, three rows, in order, 3334 for Blake, 3334 for Taylor and 3333 for Casey, and the rest split evenly with no one listed, and the version it is based on is `T+60000/0/phone-a`; this sync uploads it; the own money change this phone records for Dinner is this unit; the stored Dinner and its last modified time do not change

#### Scenario: shown as stored even before a sync

- **WHEN** there are amounts for each person stored only on this phone, and there has been no sync yet
- **THEN** Dinner's Edit Expense is "Split, By amount", with the three fields, in order, "33.34", "33.34" and "33.33"

#### Scenario: another phone receives it

- **WHEN** another phone applies that event
- **THEN** on that phone, Dinner's Edit Expense is "Split, By amount", with the three fields, in order, "33.34", "33.34" and "33.33"

#### Scenario: written only once

- **WHEN** after it is written as an event, the phone syncs again
- **THEN** there is no new event

#### Scenario: Equally stored

- **WHEN** this phone stores Equally for Dinner split evenly, and its money unit carries no split; the mobile app syncs
- **THEN** no event is written

#### Scenario: the stored split differs from the one the money unit carries

- **WHEN** there are amounts for each person stored only on this phone, while Dinner's money unit in the record carries Dinner's items, written by `phone-b`, with the stamp `T+120000/0/phone-b`; the mobile app syncs
- **THEN** the money unit of the event written carries that By amount split, and the version it is based on is `T+120000/0/phone-b`

#### Scenario: the stored split and the one the money unit carries are the same kind, with different numbers

- **WHEN** Lunch's money unit in the record is 3000 USD, written by `phone-b`, the shares, in order, Taylor 1500, Casey 1500, carrying a split of By percentage, Taylor 50, Casey 50, while this phone stores By percentage, Taylor 70, Casey 30 for Lunch (an altered export file can leave such a state); before a sync, Lunch's Edit Expense and details screen are opened, and then the phone syncs
- **THEN** the two are written differently, so it is a split not yet sent: Edit Expense is "Split, By percentage", with the fields "70" and "30", and the details screen's HOW IT WAS SPLIT is "By percentage", "70%" and "30%"; the sync writes one event, whose money unit's shares are still 1500 and 1500, carrying a split with the percentages 70 and 30, and the version it is based on is this unit's original stamp in the record; later syncs do not write it again, and after another phone receives it, it is also "70" and "30" there. The same holds when the stored and the carried split are each By amount with different amounts for each person, each By amount differing only in the Left over split (the amounts for each person not using up the amount, the stored one In proportion, the carried one Shared equally), or each By item differing only in one item's name (the stored "Pasta", the carried "Pizza") or only in whom one item is for (the stored for Blake, the carried for everyone)

#### Scenario: Equally stored, but the money unit carries a split

- **WHEN** this phone stores Equally for Dinner split evenly, while its money unit in the record carries Dinner's items; before a sync, Dinner's Edit Expense is opened, and then the phone syncs
- **THEN** Edit Expense is "Split, Equally"; the money unit of the event the sync writes carries no split, and the version it is based on is `T+120000/0/phone-b`

#### Scenario: this download brings another phone's amount

- **WHEN** there are amounts for each person stored only on this phone; this sync's download brings the event in which `phone-b` changes Dinner's amount to 90.00
- **THEN** no event is written for Dinner, and there is no message; Dinner's Edit Expense is "Split, Equally", and when the split is set to By amount, the three fields are all empty

#### Scenario: this download brings another phone's event changing only the title

- **WHEN** there are amounts for each person stored only on this phone; this sync's download brings the event in which `phone-b` changes only Dinner's title to "Supper"
- **THEN** an event is still written for Dinner, carrying that By amount split

#### Scenario: the amount a snapshot brings was changed and changed back to the original value

- **WHEN** there are amounts for each person stored only on this phone; `phone-b` changes Dinner's amount to 90.00 and then back to 100.01, and this phone, instead of downloading these two events, imports the snapshot `phone-b` uploads afterwards (SYNC-127.3), and then syncs
- **THEN** the money unit's stamp is that of `phone-b`'s second change, and its value is the same as the original, so the stored split is kept (LEDGER-288.3): Dinner's Edit Expense is still "Split, By amount", with the fields holding the original amounts for each person; the sync writes one event for Dinner, carrying that By amount split, and the version it is based on is the stamp of `phone-b`'s second change; after `phone-b` receives it, Dinner is By amount there too, and there is no expense to review

#### Scenario: an event too large

- **WHEN** there are amounts for each person stored only on this phone; this phone also stores for Taxi By item with one item whose amount is 10 and whose name is 70,000 "a", and Taxi's money unit carries no split; the mobile app syncs two times, and afterwards Taxi's title is changed to "Cab", and then only Taxi's payer is changed to Taylor
- **THEN** neither of the two syncs writes an event for Taxi, there is no alert, and the first writes an event for Dinner; Taxi's Edit Expense is still "Split, By item"; the save changing the title is stored, and the event carries only the title; when the payer is changed, "Unable to Save Expense" shows with the sentence that mentions items (SYNC-27.2)

#### Scenario: an expense in the trash

- **WHEN** there are amounts for each person stored only on this phone, and Dinner is on Brisbane's Deleted Expenses; the mobile app syncs
- **THEN** an event carrying that split is written just the same

#### Scenario: a sync whose download is not done

- **WHEN** there are amounts for each person stored only on this phone; there is no network when the phone syncs
- **THEN** no event is written; a later sync with a network writes it

#### Scenario: a read-only copy

- **WHEN** there are amounts for each person stored only on this phone, and Brisbane is a read-only copy
- **THEN** there is no sync and no event; Dinner's details screen still shows "By amount"

#### Scenario: it cannot be saved

- **WHEN** there are amounts for each person stored only on this phone; while the sync writes the event, the database cannot be written to, and after recovery the phone syncs again
- **THEN** the first time, no event is kept, and this sync uploads nothing; the second time, that event is written and uploaded

### Requirement: SYNC-438.1 After the members' phones sync, splits and shares are the same on each

WHEN a shared ledger's member phones have each synced until there are no new events and no events waiting to upload, the mobile app SHALL make each expense's amount, payments and shares the same on every phone, and its split (SYNC-391.2) the same too, except for the one kind described below: after a member saves or changes a split, Edit Expense on the other members' phones shows the same split and the same numbers, and the shares are the ones the phone that wrote that change calculated (ledger's LEDGER-284.5), which the other phones do not recalculate. When two phones each change the same expense's money unit before receiving the other's change, a change to the split only included, every phone keeps the whole unit of the one whose stamp is later (SYNC-12.2): the amount, payments, shares and split are all its, none of them the other's; when the units the two wrote differ (SYNC-14.2, the splits compared as SYNC-388.1 says), this expense needs review on the other phone (SYNC-130.1), and after Use Mine is chosen there (SYNC-132.1), every phone keeps that phone's whole unit; when the units the two wrote are the same, for example each changing the same expense to the same percentages, it needs review on neither. A phone that joins later gets the same split from the snapshot (SYNC-125.4). This holds on iOS and Android alike.

There is only one kind whose split differs: a split not yet sent, left by an app that did not yet sync splits, whose event would be more than 65,536 bytes (SYNC-437.1). This phone writes no event for it, and it is not an event waiting to upload either, so after syncing it is still only on the phone that stores it: that phone shows it, the other phones show what the money unit in the record gives, and this expense's amount, payments and shares are still the same on every phone. It stays until the user of that phone changes this expense's money unit and saves, or until another phone's money unit replaces it; for an expense whose amount and split fields Edit Expense disables (ledger's LEDGER-60.6), only the latter.

#### Scenario: a member saves a By item expense

- **WHEN** Taylor's phone adds Dinner of 10001 USD in Brisbane, the people sharing, in order, Taylor, Casey and Blake, the split By item, "Wine" 30.01 for Taylor and Casey, and the Left over In proportion, and the two phones each sync
- **THEN** the shares of Dinner as Casey's phone stores it are the same as on Taylor's phone; its Edit Expense is "Split, By item", "Item 1 name" is "Wine", "Item 1 amount" is "30.01", and it has "For, Taylor and Casey (You)" and "Left over $70.00, In proportion"

#### Scenario: another member changes the split

- **WHEN** afterwards Casey's phone changes Dinner's split to By percentage, Taylor 70, Casey 30, Blake 0, and the two phones each sync
- **THEN** on each of the two phones, Dinner's stored shares are, in order, Taylor 7001, Casey 3000, Blake 0; Taylor's phone's Edit Expense is "Split, By percentage", with the fields "70", "30" and "0", and when the split is set to By item, there are no items

#### Scenario: two phones change the split at the same time

- **WHEN** the two phones each have Lunch of 10000 USD split evenly; before either syncs, Taylor's phone changes its split to By percentage, Taylor 60, Casey 40, and afterwards Casey's phone changes it to By item, "Soup" 20 for Casey only; the two phones each sync until there are no new events
- **THEN** the Lunch each of the two phones stores has Casey's phone's whole unit: the shares, in order, Taylor 4000, Casey 6000, Edit Expense "Split, By item", with one item "Soup", and when the split is set to By percentage, the fields are all empty; on Taylor's phone Lunch needs review, and on Casey's phone it does not

#### Scenario: two phones write the same split

- **WHEN** the two phones each have Lunch of 10000 USD split evenly; before either syncs, Taylor's phone changes its split to By percentage, Taylor 50, Casey 50, and afterwards Casey's phone also changes it to By percentage, Taylor 50, Casey 50; the two phones each sync until there are no new events
- **THEN** on each of the two phones, Lunch's Edit Expense is "Split, By percentage", with the fields "50" and "50"; Lunch needs review on neither phone

#### Scenario: a split too large stays only on one phone

- **WHEN** Taylor's phone stores for Lunch a By item split left by an app that did not yet sync splits, with an item name of 70,000 letters, and the money unit in Lunch's record carries no split; the two phones each sync until there are no new events
- **THEN** there is no event for Lunch, and no message either; Taylor's phone's Lunch is still By item with that item, and Casey's phone's Lunch is Equally; the amount, payments and shares of the Lunch the two phones store are the same

#### Scenario: after Use Mine

- **WHEN** afterwards, on Taylor's phone, "Use Mine" is tapped on Lunch's details screen, and the two phones each sync
- **THEN** on each of the two phones, Lunch's stored shares are, in order, Taylor 6000, Casey 4000, Edit Expense is "Split, By percentage", with the fields "60" and "40", and when the split is set to By item, there are no items

#### Scenario: a phone that joins later

- **WHEN** Dana's new phone joins Brisbane and imports the snapshot Taylor's phone uploaded for it
- **THEN** on the new phone, Dinner's and Lunch's shares and splits are the same as on Taylor's phone

#### Scenario: a split saved before the group became a shared ledger

- **WHEN** while Brisbane is not yet a shared ledger, Taylor's phone adds Dinner, By percentage, Taylor 70, Casey 30; afterwards Brisbane becomes a shared ledger, and Casey's phone joins and imports the snapshot
- **THEN** on Casey's phone, Dinner's Edit Expense is "Split, By percentage", with the fields "70" and "30"

### Requirement: SYNC-420.1 When a group becomes a shared ledger, its repayments get stamps too

WHEN a group becomes a shared ledger (SYNC-20.1), the mobile app SHALL, in the same SQLite transaction, also record, for each repayment this group stores (ledger), the current value and stamp of its three units, repayments in the trash too, writing no event: the date is its date; the money unit is its amount and currency, the payer being the member ID of its payer and the receiver that of its receiver; "whether it is in the trash" follows its current state. Each repayment takes a new stamp of its own (SYNC-2.1), and its three units all use that one, each repayment later than the one before in the order they were recorded; no own money change is recorded for them (SYNC-424.1). If any one of them cannot be saved, none is kept, and the group is still not a shared ledger. So this phone's later snapshots carry them (SYNC-114.3), and a joining phone has the same repayments after importing (SYNC-389.3).

#### Scenario: the first Invite

- **WHEN** Brisbane is not yet a shared ledger and has Dinner; first Taylor repaying Casey 20.00 USD is recorded, then Blake repaying Casey 10.00 USD is recorded and this latter one is deleted; Brisbane becomes a shared ledger at the corrected time T
- **THEN** there are no events waiting to upload; this phone's snapshot has these two repayments, whose IDs are the stored repayments' IDs, each with three units, the three units of the same repayment having the same stamp, with milliseconds T and device ID `phone-a`, the one recorded first having the earlier stamp; the first one's money unit is 2000 USD, the payer Taylor, the receiver Casey, not in the trash; the second's is 1000 USD, the payer Blake, the receiver Casey, in the trash; the two are each records that already existed when the group became a shared ledger

#### Scenario: a group with no repayments

- **WHEN** Brisbane, with only Dinner, becomes a shared ledger
- **THEN** this phone's snapshot has no repayments

#### Scenario: another group's repayment

- **WHEN** Tokyo has a repayment, and Brisbane becomes a shared ledger
- **THEN** Brisbane's snapshot does not have Tokyo's repayment; Tokyo's repayment does not change

### Requirement: SYNC-421.1 Recording a repayment writes its first event

WHEN the user records a repayment in a shared ledger (LEDGER-344.1), the mobile app SHALL write an event as SYNC-21.1 says, which is this repayment's first event: the record's kind is repayment, the ID is the ID of this repayment as stored, and it carries three units, none of them carrying the version it is based on—the date is the form's date; the money unit is the amount and currency stored, the payer being the member ID of its payer and the receiver that of its receiver; "whether it is in the trash" is no. It is written the same way when the payer or the receiver is a former member. When the event cannot be saved, the repayment is not kept either, and an alert shows as LEDGER-348.1 says. Recording a repayment in a group that is not a shared ledger yet writes no event (LEDGER-354.4).

#### Scenario: recording a repayment

- **WHEN** with Dinner there, Taylor's repayment is recorded in Brisbane
- **THEN** there is one more event waiting to upload, with the stamp `T+60000/1/phone-a`, referring to the record whose kind is repayment and whose ID is this stored repayment's ID, carrying three units, none with a version it is based on: the date `2026-10-30`; the money unit 5000 USD, the payer Taylor's member ID, the receiver Casey's member ID; not in the trash. This phone's snapshot has this repayment, and the stamp of each of its three units is `T+60000/1/phone-a`

#### Scenario: former members

- **WHEN** Blake has expenses, and after Blake is removed from Brisbane, Blake repaying Casey 10.00 USD is recorded
- **THEN** the event's payer is Blake's original member ID

#### Scenario: another currency

- **WHEN** on Brisbane's New Repayment, the currency is changed to JPY, and Taylor repaying Casey "1500" is recorded
- **THEN** the event's money unit is 1500 JPY

#### Scenario: a group that is not a shared ledger yet

- **WHEN** a repayment is recorded in Tokyo, which is not a shared ledger
- **THEN** the events waiting to upload do not change, and the local data records no record for Tokyo

### Requirement: SYNC-422.1 Editing a repayment writes only the units the user changed

WHEN the user saves changes to a shared ledger's repayment on Edit Repayment (LEDGER-374.2), the mobile app SHALL write an event as SYNC-21.1 says, carrying only the units the user changed on the form, that is, the units whose value the form is to save differs from the value this repayment stored when the form opened, each carrying the version it is based on, that is, that unit's stamp when the form opened, and a unit the record did not have when the form opened carrying no version it is based on: when the date differs, it carries the date; when the amount, currency, payer or receiver differs in any way, it carries the whole money unit, whose value is the form's amount, currency, payer and receiver. When the form opened is the moment Edit Repayment brings in this repayment (LEDGER-372.1). The units the user changed are saved as the form's values; the units the user did not change are not written, and their stored values are not touched: when an event applied while the form is open changed them, they are still the values after applying once the save is done, and the save does not fail because of their current values either; the same goes for "whether it is in the trash" (LEDGER-390.1). When there is no unit to carry, no event is written, and no stamp is taken. So when the group was not yet a shared ledger when the form opened and becomes a shared ledger only while it is open (SYNC-420.1), or when this repayment's record still lacked the unit when the form opened (SYNC-427.2)—still lacking it at the save, or getting it only while the form is open—the unit written has no version it is based on. A repayment whose record lacks units follows this requirement too: the event carries only the units the user changed, not the other units, and no stamps are taken for them; the local data records only the value and stamp of the units written, and the other units the record still lacks are written only after a sync's download is done (SYNC-427.2); the stored repayment is saved with the form's values, and is shown and counted toward the net as usual (SYNC-389.3).

#### Scenario: only the amount changed

- **WHEN** after Taylor's repayment is recorded, its amount is changed to "60.00" on its Edit Repayment, and Save is tapped
- **THEN** there is one more event waiting to upload, with the stamp `T+60000/2/phone-a`, carrying only the money unit: 6000 USD, the payer Taylor, the receiver Casey, and the version it is based on is `T+60000/1/phone-a`; it carries neither the date nor "whether it is in the trash"

#### Scenario: only the date changed

- **WHEN** Taylor's repayment's date is changed to `2026-10-29`, and Save is tapped
- **THEN** the event carries only the date `2026-10-29`, and the version it is based on is `T+60000/1/phone-a`

#### Scenario: the payer changed

- **WHEN** Taylor's repayment's From is changed to Blake, and Save is tapped
- **THEN** the event carries only the money unit: 5000 USD, the payer Blake, the receiver Casey

#### Scenario: the date and the amount changed

- **WHEN** Taylor's repayment's date is changed to `2026-10-29` and its amount to "60.00", and Save is tapped
- **THEN** only one event is written, carrying the date and the money unit, each with `T+60000/1/phone-a` as the version it is based on

#### Scenario: another phone changed the date while the form is open

- **WHEN** while the Edit Repayment of Taylor's repayment is open, the event `T+120000/0/phone-b` changing its date to `2026-10-29` is applied; then the amount is changed to "60.00", and Save is tapped
- **THEN** the event carries only the money unit, and the version it is based on is `T+60000/1/phone-a`; the stored repayment is `2026-10-29`, 6000 USD

#### Scenario: another phone also changed the amount while the form is open

- **WHEN** while the Edit Repayment of Taylor's repayment is open, another phone's 90.00 is applied; then the amount is changed to "60.00", and Save is tapped
- **THEN** the event's stamp is `T+120000/1/phone-a`, its money unit is 6000 USD, and the version it is based on is `T+60000/1/phone-a`; the stored repayment is 6000 USD

#### Scenario: a repayment recorded only on this phone

- **WHEN** Brisbane stores a repayment recorded only on this phone: Taylor repaying Casey 50.00 USD, dated `2026-10-30`; while the phone has no network, its amount is changed to "60.00" on its Edit Repayment, and Save is tapped
- **THEN** there is one more event waiting to upload, carrying only the money unit: 6000 USD, the payer Taylor, the receiver Casey, with no version it is based on, and carrying neither the date nor "whether it is in the trash"; in this phone's snapshot, this repayment has only one unit, the money unit, whose stamp is this event's; its row is "$60.00", and your net is "You're owed: $26.66"

### Requirement: SYNC-423.1 Deleting and restoring a repayment are written as changes to "whether it is in the trash"

WHEN the user moves a shared ledger's repayment to the trash (LEDGER-377.1), or restores it from the trash by tapping Undo on the Undo message or Restore on the read-only details screen (LEDGER-378.1, LEDGER-381.1), the mobile app SHALL write, as SYNC-21.1 says, an event that changes only "whether it is in the trash", carrying the version it is based on, that is, this unit's stamp at that moment: "yes" for moving it to the trash, "no" for restoring it. When the event cannot be saved, the repayment does not change either, and the alert shows as LEDGER-382.2 says. A repayment whose record lacks units (SYNC-427.2) follows this requirement too: when the record does not have the unit "whether it is in the trash" yet, the event carries no version it is based on; the event carries no other units and takes no stamps for them, the local data records only this one unit's value and stamp, the other units the record lacks are written only after a sync's download is done, and the stored repayment is moved to the trash or restored all the same (SYNC-389.3). The mobile app writes no event that permanently deletes a repayment (ADR-0058). Deleting and restoring a repayment of a group that is not a shared ledger yet write no events.

#### Scenario: deleting

- **WHEN** after Taylor's repayment is recorded, "Delete" is chosen on its details screen
- **THEN** there is one more event waiting to upload, with the stamp `T+60000/2/phone-a`, changing only "whether it is in the trash", its value "yes", and `T+60000/1/phone-a` as the version it is based on

#### Scenario: Undo

- **WHEN** next, "Undo" is tapped on the Undo message
- **THEN** there is one more event, with the stamp `T+60000/3/phone-a`, changing only "whether it is in the trash", its value "no", and `T+60000/2/phone-a` as the version it is based on

#### Scenario: restoring a repayment another phone deleted

- **WHEN** the first event of another phone's repayment and the event `T+150000/0/phone-b` moving it to the trash are applied; it is opened on Brisbane's Deleted Expenses, and "Restore" is tapped
- **THEN** there is one more event waiting to upload, with the stamp `T+150000/1/phone-a`, its value "no", and `T+150000/0/phone-b` as the version it is based on

#### Scenario: a repayment recorded only on this phone

- **WHEN** Brisbane stores a repayment recorded only on this phone, Taylor repaying Casey 50.00 USD; while the phone has no network, "Delete" is chosen on its details screen, and then "Undo" is tapped on the Undo message
- **THEN** on deleting, there is one more event waiting to upload, changing only "whether it is in the trash", its value "yes", with no version it is based on, and carrying neither the date nor the money unit; on tapping Undo, there is one more, its value "no", with the previous event's stamp as the version it is based on; in this phone's snapshot, this repayment has only one unit, "whether it is in the trash"

#### Scenario: a group that is not a shared ledger yet

- **WHEN** a repayment is deleted in Tokyo, which is not a shared ledger, and then "Undo" is tapped
- **THEN** the events waiting to upload do not change

### Requirement: SYNC-424.1 This phone records its own money change to a repayment, and records when that change is overwritten

WHEN this phone writes an event that carries a shared ledger repayment's money unit, that is, recording that repayment (SYNC-421.1), storing a change that changed the money unit (SYNC-422.1), the user choosing Use Mine (SYNC-425.1), or writing an event, after a sync's download, for a repayment whose record lacks the money unit (SYNC-427.2), the mobile app SHALL, in the same SQLite transaction that stores this event, record this event's stamp and the money unit it carries as this phone's own money change to that repayment, replacing the one already recorded, and that repayment is also no longer an overwritten repayment; an event that carries no money unit does not change it; when a group becomes a shared ledger (SYNC-420.1), none is recorded for any repayment. WHEN the mobile app applies an event that can be applied (SYNC-28.3), this phone records its own money change to the repayment the event refers to, and this event overwrites that change (SYNC-384.1), the mobile app SHALL, in the same SQLite transaction that stores this application, record that repayment as an overwritten repayment; this flag is removed only once this phone writes its money unit again or the user chooses Keep Current (SYNC-425.1), and when the same event is received again, the local data does not change. Whether it is recorded depends only on this event and that change, not on whether the unit left after merging is the event's unit, so it does not depend on the order in which events arrive; none of these records it: those that change only the date or "whether it is in the trash", those that changed it after seeing that change, those whose stamp is earlier than that change's, those whose money unit is the same as that change's, those not applied (SYNC-31.2), and those that refer to a repayment of another group (SYNC-389.3). WHEN a phone that already has this shared ledger imports a snapshot (SYNC-127.3), and the stamp of a repayment's money unit in the snapshot is later than the stamp of the own money change this phone records, and the two units are not the same, the mobile app SHALL, in the same transaction as the import, record it as an overwritten repayment, as SYNC-168.1 does for expenses. WHEN the mobile app replaces the stamp of an event waiting to upload (SYNC-85.1, SYNC-87.1, SYNC-96.1), and this phone's own money change to a repayment records that original stamp, the mobile app SHALL, in the same transaction, replace the stamp it records with the new one too, as SYNC-133.1 does for expenses.

The own money change and the overwritten flag are kept only on this phone, are not written into events, and are still there after the app is relaunched; applying a received event does not record it as an own money change, and the same holds when an event this phone wrote itself is received again. Once a repayment is permanently deleted (SYNC-389.3), it no longer needs review; a repayment in the trash does not count as needing review, and one still overwritten after it is restored needs review again; a read-only copy's repayments do not count as needing review: they have no mark, their details screen has no mark's block, and the group's screen has no GROUPS-197.1 button either (SYNC-302.1). For how a repayment that needs review is shown, see ledger's LEDGER-384.1 and LEDGER-385.2; for the count on the group's screen, see groups' GROUPS-197.1.

#### Scenario: another phone overwrites this phone's change

- **WHEN** Taylor's repayment is recorded, the repayment is changed to 60.00, and then another phone's 90.00 is applied
- **THEN** the stored repayment is 9000 USD; it needs review: the current unit is 9000 USD, Taylor paying Casey, and your unit is 6000 USD, Taylor paying Casey

#### Scenario: a repayment just recorded

- **WHEN** Taylor's repayment is recorded, and an event `T+120000/0/phone-b` that changes its money unit to 9000 USD, the payer Taylor, the receiver Casey, and carries no version it is based on, is applied
- **THEN** it needs review, and your unit is 5000 USD

#### Scenario: changed after seeing that change

- **WHEN** after the repayment is changed to 60.00, an event `T+120000/0/phone-b` that changes the money unit to 9000 USD, based on `T+60000/2/phone-a`, is applied
- **THEN** the stored repayment is 9000 USD, and it does not need review

#### Scenario: an earlier change

- **WHEN** after the repayment is changed to 60.00, an event `T+60000/1/phone-b` that changes the money unit to 9000 USD and carries no version it is based on is applied
- **THEN** the stored repayment is still 6000 USD, and it does not need review

#### Scenario: the same unit

- **WHEN** after the repayment is changed to 60.00, an event `T+120000/0/phone-b` that changes the money unit to 6000 USD, the payer Taylor, the receiver Casey, based on `T+60000/1/phone-a`, is applied
- **THEN** it does not need review

#### Scenario: only the date changed

- **WHEN** after the repayment is changed to 60.00, an event `T+120000/0/phone-b` that changes only the date, to `2026-10-29`, based on `T+60000/1/phone-a`, is applied
- **THEN** the stored repayment is `2026-10-29`, 6000 USD, and it does not need review

#### Scenario: the receiver changed

- **WHEN** after the repayment is changed to 60.00, an event `T+120000/0/phone-b` that changes the money unit to 6000 USD, the payer Taylor, the receiver Blake, based on `T+60000/1/phone-a`, is applied
- **THEN** it needs review: the amount is the same, the receiver different

#### Scenario: in the trash

- **WHEN** after the repayment needs review, the event `T+150000/0/phone-b` moving it to the trash is applied, and then the event `T+180000/0/phone-b` restoring it
- **THEN** while it is in the trash, it does not need review; after it is restored, it needs review again

#### Scenario: relaunching

- **WHEN** after the repayment needs review, the app is relaunched
- **THEN** it still needs review, and your unit is unchanged

#### Scenario: the same event received again

- **WHEN** after Keep Current is chosen for the repayment that needs review, another phone's 90.00 is applied again
- **THEN** it does not need review

#### Scenario: a snapshot

- **WHEN** Taylor's phone and Casey's phone each have Taylor's repayment; Taylor's phone, while it has no network, changes it to 60.00, and a minute later Casey's phone changes it to 90.00 and syncs, and then uploads a snapshot for Taylor's phone; Taylor's phone imports it
- **THEN** the repayment Taylor's phone stores is 9000 USD, and it needs review; Casey's phone's does not need review

#### Scenario: a repayment recorded before the first Invite

- **WHEN** Taylor's repayment is recorded before Brisbane becomes a shared ledger; after it becomes a shared ledger, an event `T+120000/0/phone-b` that changes its money unit to 9000 USD and carries no version it is based on is applied
- **THEN** the stored repayment is 9000 USD, and it does not need review

### Requirement: SYNC-425.1 Choosing Keep Current or Use Mine for a repayment that needs review

WHEN the user chooses Keep Current for a repayment that needs review (LEDGER-386.1), the mobile app SHALL write no event, take no stamp, and change none of that repayment's units, and only have this phone no longer record its own money change to it and the overwritten flag, also after the app is relaunched; so it no longer needs review, and does not need review again later because of that change. WHEN the user chooses Use Mine for a repayment that needs review (LEDGER-386.1), the mobile app SHALL write, as SYNC-21.1 says, an event that changes only the money unit: its value is your unit, and the version it is based on is the stamp of the money unit that repayment stores at that moment; and, in the same SQLite transaction, replace the stored repayment's amount, currency, payer and receiver with this unit, leaving the date and "whether it is in the trash" unchanged. As SYNC-424.1 says, this event becomes the new own money change, so that repayment no longer needs review; it is based on the current unit, so when the phone that wrote the current unit compares it with its own money change, that change does not count as overwritten (SYNC-384.1).

#### Scenario: Keep Current

- **WHEN** after the repayment is changed to 60.00 and another phone's 90.00 is applied, Keep Current is chosen
- **THEN** the events waiting to upload are the same as before; the stored repayment is still 9000 USD; it does not need review, also after a relaunch

#### Scenario: Use Mine

- **WHEN** after the repayment is changed to 60.00 and another phone's 90.00 is applied, Use Mine is chosen
- **THEN** there is one more event waiting to upload, with the stamp `T+120000/1/phone-a`, changing only the money unit: 6000 USD, the payer Taylor, the receiver Casey, based on `T+120000/0/phone-b`; the stored repayment is 6000 USD, its date unchanged; it does not need review

#### Scenario: overwritten again after Use Mine

- **WHEN** after Use Mine is chosen, an event `T+180000/0/phone-b` that changes the money unit to 7000 USD, based on `T+120000/0/phone-b`, is applied
- **THEN** it needs review again, and your unit is 6000 USD

### Requirement: SYNC-426.1 When this phone's repayment event is not applied, it is rolled back and recorded as a change not applied

IF a received event of a repayment is judged not applied (SYNC-31.2), and the uploader's device ID is this phone's device ID in this shared ledger, THEN the mobile app SHALL record it, as SYNC-350.1 says, as a change not applied of this shared ledger, and roll back the units it changed to the received result, as SYNC-351.1 says; the stored repayment is the merged result after the rollback: when its three units have no longer all arrived and it has no other source, this stored repayment is deleted from the local data, appears on no screen, is counted in no amount, and an open details screen shows only "Repayment not found."; when the rollback returns the repayment to the trash or takes it out of the trash, the screens and the net follow SYNC-389.3, and its Undo message is hidden too; the repayment's last modified time does not change because of the rollback. When the own money change this phone records for that repayment (SYNC-424.1) carries this event's stamp, it SHALL no longer be recorded, and that repayment is no longer an overwritten repayment. A repayment deleted this way is not a repayment whose record lacks units: it is no longer stored, and later syncs do not write events for it (SYNC-427.2). For how Changes Not Applied shows it, see ledger's LEDGER-387.1; the user dismisses it as SYNC-352.1 says.

#### Scenario: a recorded repayment not accepted

- **WHEN** there is Dinner; this phone records Taylor's repayment; after its event is uploaded, it is judged not applied, and the reason is the clock; this phone receives it
- **THEN** Brisbane has one change not applied; Brisbane does not store this repayment, the screen has no row for it, and your net goes back to "You owe: $33.34"; this phone's snapshot does not have this repayment; that event is no longer an event waiting to upload

#### Scenario: a change not accepted

- **WHEN** the first event of Taylor's repayment has already been received; the event changing the repayment to 60.00 is judged not applied, and this phone receives it
- **THEN** the stored repayment goes back to 5000 USD, and your net is "You're owed: $16.66"; this phone no longer records the 6000 USD own money change

#### Scenario: a deletion not accepted

- **WHEN** the first event of Taylor's repayment has already been received; the event deleting it is judged not applied, and when this phone receives it, the Undo message is still showing
- **THEN** its row comes back on Brisbane's screen, it is not on Deleted Expenses, and the Undo message is hidden

#### Scenario: dismissing

- **WHEN** "Dismiss" is tapped on that block on Changes Not Applied, and after that the same event is received again
- **THEN** Brisbane has no change not applied, and the stored repayment does not change

### Requirement: SYNC-427.2 After a sync's download, the missing units of repayments whose record lacks units are written as events; when a sync starts, repayments received earlier are saved as the group's repayments

WHEN the mobile app syncs a shared ledger (SYNC-68.3), the download before this sync's upload is done, and the downloaded events and snapshots have all been applied, the mobile app SHALL, before the upload, in one SQLite transaction, write an event waiting to upload (SYNC-21.1) for each repayment of this shared ledger whose record lacks units, in the order they were recorded. A repayment whose record lacks units is a repayment this group stores for which the local data records fewer than three units and no tombstone, and there are two kinds: a repayment recorded only on this phone, that is, one of which the local data has no record and not one unit—recorded before this build, brought in by an earlier export file (backup, SYNC-92.2), or left when joining again (LEDGER-354.4); and one whose record has only some of its units, that is, such a repayment the user edited, deleted or restored before the download was done, whose record has only the units those changes wrote (SYNC-422.1, SYNC-423.1), or of which the snapshot imported on a download or on joining again brought only some units (LEDGER-354.4). The event carries only the units the record lacks, their values being this stored repayment's values at that moment, none with a version it is based on, and "whether it is in the trash" being "yes" for a repayment in the trash; each repayment takes a new stamp, used by every unit the event carries; and the values and stamps of these units are recorded, and when the event carries the money unit, it is also recorded as the own money change (SYNC-424.1). Units the record already has are not written, and their values and stamps are left alone. For a repayment recorded only on this phone, what is written is its first event, carrying all three units. The stored repayment does not change: its ID, content, whether it is in the trash, last modified time and its order on the same day are all the same as before. The events written are uploaded in this sync together with the other events waiting to upload; when the upload fails, they stay among the events waiting to upload and are uploaded later as usual (SYNC-76.1), their event IDs unchanged. Once they are written, all three units of every repayment's record have arrived, and later syncs write nothing. When an event to be written is too large, SYNC-439.1 applies.

Writing only after the download is done, and only the units the record lacks, is because the API may already have this repayment's events, for example when, after the repayment was sent, this phone's local data went back to an earlier state (SYNC-92.2): the download applies those events as its record, this stored repayment becomes the merged result (SYNC-389.3), a repayment whose record has all three units after the download writes no further event, and the other members' edits to it and deletions of it are not overwritten by a new stamp. The download being done means it read page by page to the end (SYNC-69.2), without stopping on the way. IF the download before this sync's upload is not done—the phone has no network, a request fails, the API says this phone is not a member (SYNC-300.1), this sync ends before the download, or the download stops at an event of a key epoch for which this phone has no key (SYNC-73.1) or at an event with an unsupported format version (SYNC-74.1)—THEN the mobile app SHALL write no events for these repayments and take no stamps: the events waiting to upload do not change, their records still lack units, this sync uploads the other events waiting to upload as usual, and they are written only once a later sync's download reads to the end. The events not yet read after the point where it stopped may be this repayment's events, carrying the units it lacks or its deletion: writing events before reading them could overwrite the other members' edits and deletions with a new stamp.

When the user edits, deletes or restores a repayment whose record lacks units before the download is done, for example while the phone has no network, only the units changed are written, as SYNC-422.1 and SYNC-423.1 say, with no version they are based on, and the units not touched are not written and get no stamp: when the API already has this repayment's events, after the download each unit keeps the one with the later stamp (SYNC-382.1), the units the user changed have the user's values, the units not touched have the other members', and others' edits and deletions are all still there; when the API does not, after the download the units the record lacks are written for it as above, and the other members' phones show it only once, after receiving the two events, all three units have arrived (SYNC-389.3).

WHEN the mobile app starts syncing a shared ledger, the mobile app SHALL, before this sync sends its first request, in one SQLite transaction, save as this group's repayment each repayment record of this shared ledger whose three units have all arrived, that is not permanently deleted, and that this group does not store, that is, a repayment received before this build, as when a phone that did not have this group imports a snapshot (SYNC-389.3): ordered on the same day by creation stamp, those in the trash by the stamp of "whether it is in the trash", the last modified time being the milliseconds of the latest stamp among the three units, and those in the trash all counting as seen by this phone (groups' GROUPS-175.3); no event is written, and the record does not change. The open screens show the new data without a relaunch. This is done only once: it is already stored even when this sync's requests fail or the phone has no network. A repayment the group already stores whose content differs from its record follows SYNC-440.1. The repayments of other shared ledgers and of groups that are not shared ledgers yet are left alone; a read-only copy does not sync (SYNC-302.1), and its repayments are written as events only after this phone joins again (sharing's SHARING-289.6, LEDGER-354.4).

#### Scenario: repayments recorded earlier

- **WHEN** Brisbane is a shared ledger and has Dinner; it stores two repayments of which the local data has no record: Taylor repaying Casey 20.00 USD, recorded earlier, and Blake repaying Casey 10.00 USD, recorded later and in the trash; the mobile app syncs Brisbane, the download is done, and the upload request gets no response
- **THEN** when the download request is sent, the events waiting to upload have not grown yet; after this sync, the events waiting to upload have two more, in the order they were recorded, each with a later stamp than the one before, each the first event of its repayment, carrying three units and no version they are based on, the second one's "whether it is in the trash" being "yes"; the two stored repayments' IDs, content, whether they are in the trash and last modified times are all unchanged

#### Scenario: uploading, done only once

- **WHEN** next, Brisbane is synced again two times
- **THEN** the first sync uploads exactly those two events, their event IDs unchanged; the second writes no further events, and on the API each of the two repayments has only one event

#### Scenario: no network

- **WHEN** while that phone has no network, it syncs Brisbane; after that, once it has a network, it syncs again
- **THEN** after the first sync, the events waiting to upload are the same as before, and the two repayments still have no record; only after the second sync's download are those two events written, and they are uploaded in the same sync

#### Scenario: the download stops at an event it cannot read

- **WHEN** Brisbane on Taylor's phone stores a repayment, Taylor repaying Casey 50.00 USD, of which the local data has no record; Casey's phone has uploaded an event of key epoch 2, and Taylor's phone, which does not have that epoch's group key, syncs two times; after that, that epoch's group key is stored for Taylor's phone, which syncs again, and Casey's phone syncs next
- **THEN** the two earlier syncs write no events and upload nothing, and Casey's phone does not have this repayment; in the sync with the key, once the download reads to the end, this repayment's first event is written and uploaded, and after that Casey's phone stores it; when the event it stopped at is an event of format version 2, the two earlier syncs likewise write nothing

#### Scenario: the API already has this repayment's events

- **WHEN** Taylor's phone keeps a backup of its local data, at a time when the repayment it stores, Taylor repaying Casey 50.00 USD, has no record; after that, it syncs, sending this repayment's first event; Casey's phone changes it to 60.00, then deletes it, and syncs; Taylor's phone's local data goes back to that backup, and it syncs again
- **THEN** Taylor's phone writes no event for this repayment; after the sync, it is 6000 USD and in the trash on each of the two phones, and neither phone's net counts it

#### Scenario: deleted before the download

- **WHEN** Taylor's phone stores a repayment with no record, Taylor repaying Casey 50.00 USD, and while it has no network, "Delete" is chosen on its details screen; after that, it has a network again, and the two phones sync until there are no new events
- **THEN** on deleting, there is one more event waiting to upload, changing only "whether it is in the trash", its value "yes", with no version it is based on (SYNC-423.1); after the download of Taylor's phone's sync, there is one more, with a later stamp, carrying the date `2026-10-30` and the money unit 5000 USD, the payer Taylor, the receiver Casey, neither with a version it is based on, and not carrying "whether it is in the trash"; later syncs write no further event for it, and on the API this repayment has these two events; each of the two phones stores this repayment, in the trash on each, and neither phone's net counts it

#### Scenario: edited before the download

- **WHEN** for that repayment with no record, while there is no network, the amount is changed to "60.00" on Edit Repayment, and Save is tapped; after that, the two phones sync until there are no new events
- **THEN** on saving, there is one more event waiting to upload, carrying only the money unit, 6000 USD, with no version it is based on (SYNC-422.1), and this phone records 6000 USD as its own money change; after the download, there is one more, carrying the date `2026-10-30` and "whether it is in the trash" as "no", with the same stamp, and not carrying the money unit, the own money change still being the one from saving; after the sync, it is 6000 USD on each of the two phones, and the nets are the same

#### Scenario: restored before the download

- **WHEN** for a repayment with no record that is in the trash, while there is no network, "Restore" is tapped on its read-only details screen; after that, there is a network again, and the two phones sync until there are no new events
- **THEN** on restoring, there is one more event waiting to upload, changing only "whether it is in the trash", its value "no", with no version it is based on; after the download, there is one more, carrying the date and the money unit; after the sync, it is not in the trash on either of the two phones, and each phone's net counts it

#### Scenario: only the date changed before the download, the API already having this repayment's events

- **WHEN** Taylor's phone keeps a backup of its local data, at a time when the repayment it stores, Taylor repaying Casey 50.00 USD, has no record; after that, it syncs, sending this repayment's first event; Casey's phone changes it to 60.00, then deletes it, and the two phones sync; Taylor's phone's local data goes back to that backup, and before syncing, this repayment's date is changed to `2026-10-29`; the two phones sync until there are no new events
- **THEN** Taylor's phone writes only one event for this repayment: carrying only the date `2026-10-29`, with no version it is based on; after the download, all three units of its record have arrived, and no further event is written; on each of the two phones it is `2026-10-29`, 6000 USD and in the trash, and neither phone's net counts it: Taylor −3334, Casey +6668, Blake −3334

#### Scenario: repayments received earlier

- **WHEN** Brisbane is a shared ledger and has Dinner; the local data has the record of another phone's repayment, all three units arrived, yet Brisbane does not store it; the mobile app starts syncing Brisbane
- **THEN** Brisbane stores this repayment, the screen has its row "You paid Casey", and your net is "You're owed: $16.66"; no extra event is written because of it, and its record does not change

#### Scenario: repayments received earlier, in the trash

- **WHEN** that record's "whether it is in the trash" is "yes", with the stamp `T+150000/0/phone-b`
- **THEN** it is listed on Brisbane's Deleted Expenses and is not counted toward the net; Group actions has no dot and no count

#### Scenario: units not all arrived, and permanently deleted

- **WHEN** the local data has a repayment record with only the money unit, and one with only a tombstone; the mobile app starts syncing Brisbane
- **THEN** Brisbane stores no repayment

#### Scenario: a group that is not a shared ledger yet

- **WHEN** Tokyo is not a shared ledger and has a repayment; the mobile app syncs Brisbane
- **THEN** no event is written for Tokyo's repayment

#### Scenario: writing fails partway

- **WHEN** Brisbane stores two repayments of which the local data has no record; the mobile app syncs Brisbane, and when it writes events for them after the download is done, one of the local data's writes fails, and the writes after it fail too; after that, the mobile app syncs Brisbane again
- **THEN** after the sync in which the write failed, either each of the two repayments has an event and a record, or neither does, depending on whether the write that failed is one in this transaction; the stored repayments do not change, and none has a record without an event; the later sync writes one event for each of the two and uploads them, and after another phone syncs, it stores the same two

### Requirement: SYNC-428.1 After the members' phones sync, the repayments and the nets are the same on each

WHEN the members' phones of a shared ledger each record, edit, delete or restore repayments, and then all sync with the API until there are no new events, the mobile app SHALL make the repayments this shared ledger stores exactly the same on every phone: the same IDs, and each one's date, amount, currency, payer, receiver and whether it is in the trash all the same; so the net each phone calculates for each member in each currency is also the same (groups' GROUPS-71.3), and when everyone's net is 0, every phone shows "Settled up" (GROUPS-69.6). The same holds when two phones each changed the same repayment while they had no network, after they sync: each unit keeps the one with the later stamp (SYNC-382.1), and on the phone whose own money change was overwritten, this repayment needs review (SYNC-424.1). A repayment's events, like other events, are uploaded only once encrypted (SYNC-67.1): what the API receives and stores has neither the payer's nor the receiver's member ID, and no amount.

#### Scenario: a recorded repayment reaches another phone

- **WHEN** Taylor's and Casey's phones each have Brisbane and Dinner; Taylor's phone records Taylor repaying Casey 50.00 USD, and the two phones sync, one after the other
- **THEN** Casey's phone stores the same repayment: the ID, the date, 5000 USD, the payer Taylor and the receiver Casey are all the same; the net each of the two phones calculates is Taylor +1666, Casey +1668, Blake −3334

#### Scenario: settling up

- **WHEN** Taylor's phone records Taylor repaying Casey 33.34 USD, Casey's phone records Blake repaying Casey 33.34 USD, and the two phones sync until there are no new events
- **THEN** each of the two phones stores these two repayments, and everyone's net is 0

#### Scenario: edited, deleted and restored

- **WHEN** after each of the two phones has that 50.00 repayment, Taylor's phone changes the amount to 60.00, Casey's phone deletes it, and the two phones sync until there are no new events; after that, Taylor's phone restores it, and the two phones sync again
- **THEN** after the first sync, it is in the trash and 6000 USD on each of the two phones, and neither phone's net counts it; after the second, it is not in the trash on either of the two phones, and the net on each is Taylor +2666, Casey +668, Blake −3334

#### Scenario: each changes the amount with no network

- **WHEN** after each of the two phones has that 50.00 repayment, neither has a network; Taylor's phone changes the amount to 60.00, and after that Casey's phone changes the amount to 90.00; the two phones get a network back and sync until there are no new events
- **THEN** it is 9000 USD on each of the two phones; on Taylor's phone it needs review, and on Casey's phone it does not

#### Scenario: repayments recorded earlier

- **WHEN** Brisbane on Taylor's phone stores a repayment of which the local data has no record (SYNC-427.2), and the two phones sync, one after the other
- **THEN** Casey's phone stores it too, and the two phones' nets are the same

#### Scenario: the API cannot see who repaid whom how much

- **WHEN** Taylor's phone records Taylor repaying Casey 4321.09 USD and then syncs
- **THEN** neither in the upload request nor in the API's database can Taylor's or Casey's member ID be found, nor `432109`; decrypting the event the API stored with Brisbane's group key gives this repayment's first event


### Requirement: SYNC-439.1 Does not write the event for a repayment whose record lacks units when that event is too large

IF the event to be written after a sync's download for a repayment whose record lacks units (SYNC-427.2) is more than 65,536 bytes in size (SYNC-27.2), THEN the mobile app SHALL not write this event, take no stamp for it, not change this repayment's record, the stored repayment or the own money change this phone records, and show no alert; the other repayments are handled as usual, and this sync uploads as usual. Such a repayment can only come from an altered export file: the payer's or the receiver's ID is very long, or this repayment's own ID is very long, and the local data has no record of it (backup's BACKUP-31.1 does not limit whom a shared ledger's repayment is recorded under, nor how long a repayment's ID is, and BACKUP-45.2 blocks only those that do not satisfy SYNC-451.1). It then stays only on this phone, still shown and still counted toward this phone's net, and other phones cannot see it, as with a store that is too large (SYNC-411.1); each later sync tries again as SYNC-427.2 says, with the same result, until the user changes the payer and the receiver on Edit Repayment to members with whom the event can be written; every event of a repayment whose own ID is very long carries that ID, and none is written at any sync. IF the event the user's change to a repayment is to write is more than 65,536 bytes—saving an edit on Edit Repayment (SYNC-422.1) or choosing Use Mine (SYNC-425.1)—THEN the mobile app SHALL, as SYNC-27.2 says, not save this change, leave no event, and show ledger's LEDGER-348.1 alert, titled "Unable to Save Repayment", with the message "Your repayment could not be saved. Please try again.", Edit Repayment staying open and keeping the input. Deleting and restoring write only "whether it is in the trash" (SYNC-423.1): their events carry neither the payer nor the receiver, and are not too large because of those IDs.

#### Scenario: a repayment with a very long ID

- **WHEN** Brisbane is a shared ledger and stores two repayments the local data has no record of: the one recorded first, whose payer is an ID of 70,000 "a", with Casey as the receiver, 20.00 USD; the one recorded later, Taylor repaying Casey 50.00 USD; the mobile app syncs Brisbane two times
- **THEN** there is no alert, and the sync completes as usual; the first event is written only for the one of Taylor repaying Casey, once, and uploaded; the repayment with the very long ID is still stored, its content unchanged, still with no record, Brisbane's screen still has its row, and Balances still counts it

#### Scenario: the repayment's own ID is very long

- **WHEN** the one recorded first is changed so that the repayment's own ID is 70,000 "a", and its payer and receiver are Taylor and Casey; the mobile app syncs Brisbane
- **THEN** there is no alert; the first event is written and uploaded only for the other one; the one with the very long ID is still stored, its content unchanged, still with no record

#### Scenario: editing the repayment with a very long ID

- **WHEN** on Edit Repayment of that repayment with the very long ID, the amount is changed to "30", and Save is tapped
- **THEN** "Unable to Save Repayment" and "Your repayment could not be saved. Please try again." show, Edit Repayment is still open, and the amount is still "30"; the stored repayment is still 20.00 USD, and there is no event

#### Scenario: after changing to a member

- **WHEN** on that repayment's Edit Repayment, From is changed to Blake, Save is tapped, and Brisbane is synced again
- **THEN** it is saved, and the form closes; after the sync, the three units of this repayment's record have all arrived, and another phone also stores it after syncing

### Requirement: SYNC-440.1 When a sync starts, a stored repayment that differs from its record follows the record

WHEN the mobile app starts syncing a shared ledger, the mobile app SHALL, before this sync sends its first request, in the same SQLite transaction as SYNC-427.2's storing of earlier received repayments as the group's repayments, make each repayment this shared ledger stores whose record the local data also has the result of applying that record (SYNC-389.3): for the units the record has, a stored value that differs from it is replaced with the record's value—the date, the money unit (the amount, the currency, the payer and the receiver), and whether it is in the trash; for the units the record does not have yet, the stored values are kept; when the record is a tombstone, that is, when the group has already permanently deleted it, this stored repayment is deleted from the local data. Such repayments are left by the app before this build: it kept received repayments only in the records, without changing the stored repayments, so when two phones store a repayment with the same ID, for example because each imported the same earlier export file, the record of the one another phone sent sits side by side with the one this phone stores; SYNC-427.2 no longer writes events for a repayment whose record's units have all arrived, and without this, the two phones would keep showing different amounts. After the replacement, its ID and its place on the same day are unchanged; its last modified time is the milliseconds of the latest stamp among the record's units, and is not changed when that is earlier than the time already kept; when "whether it is in the trash" changes from no to yes, it goes to the top of Deleted Expenses and counts as seen by this phone (groups' GROUPS-175.3), and when it changes from yes to no, it goes back to the group's screen, as when SYNC-427.2 stores earlier received repayments; no event is written, the record is unchanged, and it is recorded neither as an own money change nor as an overwritten repayment (SYNC-424.1); the open screens show the new data without relaunching. Repayments whose stored values are all the same as the record's units, those the local data has no record of (SYNC-427.2), and those of other groups are not touched; a read-only copy does not sync (SYNC-302.1), and its repayments are not touched. Even when this sync's requests fail or the phone has no network, the replacement is already done. The units the record still lacks are later written as events with the stored values, after the download is done, as SYNC-427.2 says. So once a sync has started, for every repayment this phone stores, the units the record has are all the record's values; phones that have read the same events store the same repayments and compute the same net (SYNC-428.1).

#### Scenario: the stored one differs from the record

- **WHEN** Brisbane is a shared ledger with Dinner; this phone stores Taylor repaying Casey 50.00 USD, yet the local data has a record of a repayment with the same ID, whose three units have all arrived, its money unit being 6000 USD, the payer Taylor and the receiver Casey; the mobile app starts syncing Brisbane while the phone has no network
- **THEN** this stored repayment is 6000 USD, its ID unchanged, its row is "$60.00", and your net is "You're owed: $26.66"; no extra event is written because of it, and its record is unchanged; it does not need review

#### Scenario: the date, the payer and the currency also follow the record

- **WHEN** this phone stores Taylor repaying Blake 5000 JPY, dated `2026-10-29`, yet the local data has a record of a repayment with the same ID, whose three units have all arrived: the date `2026-10-31`, the money unit 6000 USD, the payer Blake and the receiver Casey; the mobile app starts syncing Brisbane while the phone has no network
- **THEN** this stored repayment is Blake repaying Casey 6000 USD, dated `2026-10-31`, its row is "Blake paid Casey", and your net is "You owe: $33.34"; no event is written, and the record is unchanged

#### Scenario: the record says it is in the trash

- **WHEN** that record's "whether it is in the trash" is "yes", yet the one this phone stores is not in the trash; the mobile app starts syncing Brisbane
- **THEN** this repayment is not on Brisbane's screen, and your net does not count it; it is listed on Brisbane's Deleted Expenses, and Group actions has neither the dot nor the count

#### Scenario: the record says it is not in the trash

- **WHEN** that record's "whether it is in the trash" is "no", yet the Taylor repaying Casey 50.00 USD this phone stores is in the trash; the mobile app starts syncing Brisbane
- **THEN** this repayment comes back to Brisbane's screen, and your net is "You're owed: $16.66"; Brisbane's Deleted Expenses does not have it; no event is written

#### Scenario: the record still lacks units

- **WHEN** this phone stores Taylor repaying Casey 50.00 USD, dated `2026-10-30`, and its record has only the money unit, which is 6000 USD; the mobile app starts syncing Brisbane while the phone has no network
- **THEN** this stored repayment is 6000 USD, its date still `2026-10-30`, not in the trash; no event is written

#### Scenario: the group has already permanently deleted it

- **WHEN** this phone stores Taylor repaying Casey 50.00 USD, yet the local data has only its tombstone; the mobile app starts syncing Brisbane
- **THEN** Brisbane does not store this repayment, neither the screen nor Deleted Expenses has its row, and your net is "You owe: $33.34"; no event is written for it

#### Scenario: the last modified time

- **WHEN** this phone stores Taylor repaying Casey 50.00 USD, dated `2026-10-30`, with the last modified time T; the local data has a record of a repayment with the same ID, whose three units have all arrived: the money unit is 6000 USD, with its stamp and that of whether it is in the trash at T+60000, and the date is `2026-10-31`, with its stamp at T+90000; the mobile app starts syncing Brisbane; or the last modified time of the stored one is T+75000; or it is T+120000
- **THEN** in every case this stored repayment is 6000 USD, dated `2026-10-31`; in the first two, its last modified time is T+90000, and in the last, it is still T+120000

#### Scenario: two phones

- **WHEN** Casey's phone records Taylor repaying Casey 60.00 USD, and the two phones sync; Taylor's phone's local data is like that of the app before this build after it received that event: it has that 6000 USD record, yet what is stored with the same ID is the 50.00 USD it recorded itself; the two phones then sync in turn again
- **THEN** no phone writes an event for this repayment, and the events on the API do not increase; on each of the two phones it is 6000 USD, and the nets are the same: Taylor +2666, Casey +668, Blake −3334

### Requirement: SYNC-441.1 Use Mine follows the state at the moment of saving, and what can no longer be changed this way is not saved

IF the user taps "Use Mine" on an expense or repayment (ledger's LEDGER-154.1, LEDGER-386.1), and at the moment of saving it can no longer be changed this way—its group has become a read-only copy (SYNC-302.1), its group has been archived, or it is in the trash—for example, when it is tapped as these have just happened and the screen has not yet been redrawn with the new data, THEN the mobile app SHALL write no event, take no stamp, not change this stored expense or repayment, nor change the own money change and the overwritten flag this phone records, and show no alert; this check is in the same SQLite transaction as the saving, and follows the state in the local data at that moment, not what the screen last read. Afterwards the screens show the data of that moment: those of a read-only copy and those in the trash do not count as needing review, and have no mark's block (SYNC-302.1, SYNC-424.1, ledger's LEDGER-151.1); an archived group's "Use Mine" is disabled (LEDGER-154.1, LEDGER-386.1), and once the group is restored, or once it leaves the trash, Use Mine can be chosen again for one that is still overwritten. Keep Current writes no event and changes no unit (SYNC-131.1, SYNC-425.1), and has no such limit.

#### Scenario: the group has just become a read-only copy

- **WHEN** while the details screen of the repayment that needs review is open, Brisbane becomes a read-only copy, and "Use Mine" is tapped before the details screen is redrawn; or what is open is the details screen of Dinner, which needs review
- **THEN** in each case no event is written, and the events waiting to upload are the same as before the tap; the stored repayment is still 9000 USD, and the stored Dinner is still its current unit; there is no alert; the own money change and the overwritten flag this phone records are each still there

#### Scenario: the group has just been archived

- **WHEN** while the details screen of the repayment that needs review is open, Brisbane is archived, and "Use Mine" is tapped before the details screen is redrawn; or what is open is the details screen of Dinner, which needs review
- **THEN** in each case no event is written, and the stored money unit is unchanged; after Brisbane is restored, they still need review, and tapping "Use Mine" saves as usual

#### Scenario: just moved to the trash

- **WHEN** while the details screen of the repayment that needs review is open, it is moved to the trash, and "Use Mine" is tapped before the details screen is redrawn; or what is open is the details screen of Dinner, which needs review, and Dinner is moved to the trash
- **THEN** in each case no event is written, the stored money unit is unchanged, and they are still in the trash; after they are restored from the trash, they need review again, the two sides of the block are the same as before, and tapping "Use Mine" saves as usual

### Requirement: SYNC-45.2 Creating a group

WHEN a phone sends the request that creates a group, this group ID has no group yet, and the request is not refused by SYNC-378.1, the API SHALL record this group: this phone is its only member phone, the key epoch is 1, and there are no events; and answer that the group is created, the response carrying this group ID.

#### Scenario: Taylor creates Brisbane

- **WHEN** Brisbane has not been created yet, and Taylor's phone sends `PUT /groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8`, with no body
- **THEN** the API answers that the group is created (200), the response carrying this group ID; afterwards, Taylor's phone downloads from cursor 0 and gets a page with no events, and Casey's phone's download is refused with the reason not a member

#### Scenario: the key epoch is 1

- **WHEN** Brisbane has just been created, and Taylor's phone uploads event A under key epoch 2, then uploads it under key epoch 1
- **THEN** the former is refused with the reason key epoch, the response saying the group's current key epoch is 1; the latter is stored, and A's sequence number is 1

#### Scenario: one phone's two groups

- **WHEN** Taylor's phone creates Brisbane and Tokyo, and uploads A and B in Brisbane
- **THEN** the two groups are each created; Tokyo has no events, and Brisbane has A and B

#### Scenario: two phones' groups of their own

- **WHEN** Taylor's phone creates Brisbane, and Casey's phone creates Tokyo
- **THEN** the two groups are each created; Taylor's phone downloading Tokyo and Casey's phone downloading Brisbane are each refused with the reason not a member

### Requirement: SYNC-46.1 A member phone creating it again changes nothing

WHEN a member phone sends the request that creates its group, the API SHALL only answer that the group is created, the group's member phones, key epoch, events and progress all staying unchanged, whether or not it created this group in the first place; when several requests from the same phone that create the same group arrive together, each is answered that the group is created, and there is only one group.

#### Scenario: sending again

- **WHEN** Brisbane has events A, B and C, which Taylor's phone has downloaded; then it sends the request that creates Brisbane again two times
- **THEN** each of the two times it is answered that the group is created; A, B, C and the progress are all the same as before, and the next uploaded event's sequence number is 4

#### Scenario: a group it did not create

- **WHEN** Casey's phone is a member phone of Brisbane, and sends the request that creates Brisbane
- **THEN** it is answered that the group is created, and the group is unchanged

#### Scenario: arriving together

- **WHEN** Brisbane has not been created yet, and five requests from Taylor's phone that create it arrive together
- **THEN** each of the five is answered that the group is created; sending again changes nothing either, and Brisbane's first event's sequence number is 1

### Requirement: SYNC-47.2 The group ID is already another phone's group

IF the group ID of a request that creates a group already has a group, and the phone sending the request is not its member phone, THEN the API SHALL refuse it with the reason not a member, the existing group staying unchanged. When two phones create a group at the same time with the same group ID, which has no group yet, a phone that has reached SYNC-378.1's limit does not create it, and exactly one of the other phones has it created; a phone that did not create it is refused with the reason not a member, but a phone that has reached the limit, when its request is handled before the group is created, gets the reason too many groups. When the two phones have each reached the limit, the two are each refused with the reason too many groups, and this group ID still has no group.

#### Scenario: another phone's group

- **WHEN** Brisbane has events A and B, and Casey's phone sends the request that creates Brisbane
- **THEN** it is refused with the reason not a member (403); Casey's phone still cannot upload or download Brisbane's events, and what Taylor's phone downloads is still A and B

#### Scenario: creating at the same time

- **WHEN** for each of five group IDs that have no group yet, Taylor's and Casey's phones send the request that creates it at the same time
- **THEN** for each group ID, exactly one phone gets the answer that the group is created, and the other is refused with the reason not a member; afterwards only the one that created it gets this group when downloading

#### Scenario: one phone at the limit

- **WHEN** Taylor's phone created five groups at T; for each of five other group IDs that have no group yet, Taylor's and Casey's phones send the request that creates it at the same time
- **THEN** the five are each created by Casey's phone; each of Taylor's phone's requests is refused with the reason too many groups or not a member; afterwards Casey's phone gets these five groups when downloading, and Taylor's phone's download is refused with the reason not a member

#### Scenario: two phones at the limit

- **WHEN** Taylor's and Casey's phones each created five groups at T, and then send the request that creates Tokyo at the same time
- **THEN** the two are each refused with the reason too many groups, saying to wait 86,400,000 milliseconds; Tokyo has no group: at T+86,400,000, Casey's phone creates Tokyo, and it is created

### Requirement: SYNC-378.1 A phone creates at most 5 groups within 24 hours

IF a phone sends the request that creates a group, this group ID has no group yet, and this phone already has 5 group creation records whose recorded time is fewer than 86,400,000 milliseconds (24 hours) before the API's time, THEN the API SHALL refuse it with the reason too many groups (429), not create the group, and carry in the response the number of milliseconds to wait: how long until the earliest of those 5 is 86,400,000 milliseconds old; the response is `{"error":"too-many-groups","retryAfterMs":<milliseconds>}`. A group creation record is the one the API records for the phone sending the request, in the same transaction, when it records a new group as SYNC-45.2 says: its device ID and the API's time then, without the group ID. So only requests that make the API record a new group count: a member phone creating its own group again (SYNC-46.1) records no new group and does not count, nor is it refused because of this; a refused request that creates a group does not count, whatever the reason; what is looked at is the API's time, not the request time. The records do not belong to a group: when this phone later leaves, is removed or is replaced, or the group is deleted (sharing's SHARING-255.1), the records stay, until the cleanup deletes them (SYNC-379.1). The same holds for requests that create groups that arrive together: of a phone's group creation records, no more than 5 are within 86,400,000 milliseconds of one another. This limit only limits creating new groups: how many groups a phone is a member phone of, its uploads and downloads, and other phones creating groups—none of these is affected by it.

#### Scenario: the sixth

- **WHEN** Taylor's phone creates one group at each of T, T+1,000, T+2,000, T+3,000 and T+4,000, and creates one more at T+10,000
- **THEN** the first five are each created; the sixth is refused with the reason too many groups (429), the response being `{"error":"too-many-groups","retryAfterMs":86390000}`, and no group is created: Taylor's phone's download of it is refused with the reason not a member, and when Casey's phone next creates a group with this group ID, it is created

#### Scenario: after 24 hours

- **WHEN** Taylor's phone creates one group at each of T, T+1,000, T+2,000, T+3,000 and T+4,000; at T+86,399,999 it creates a group with a new group ID, at T+86,400,000 it sends again with the same group ID, and then it creates one more with another new group ID
- **THEN** the one at T+86,399,999 is refused, saying to wait 1 millisecond; the one at T+86,400,000 is created, and the record at T no longer counts; the last one is refused, saying to wait 1,000 milliseconds

#### Scenario: creating its own group again

- **WHEN** Taylor's phone created five groups at T, and at T+1,000 sends again the request that creates one of them
- **THEN** it is answered that the group is created, and the group is unchanged; afterwards, creating a new group is still refused, saying to wait 86,399,000 milliseconds

#### Scenario: another phone's group

- **WHEN** Taylor's phone created five groups at T, and Tokyo was created by Casey's phone; Taylor's phone sends the request that creates Tokyo
- **THEN** it is refused with the reason not a member (403), not too many groups

#### Scenario: refused ones do not count

- **WHEN** at T, Taylor's phone sends three requests that create a group with the body `{}` and two requests that create Casey's phone's Tokyo, and all are refused; next it creates five groups
- **THEN** the five are each created

#### Scenario: still counted after leaving

- **WHEN** Taylor's phone created five groups at T, and at T+1,000 leaves these five groups (sharing's SHARING-254.1); it is the only member phone of each, so the five groups are each deleted (SHARING-255.1); next it creates a new group again
- **THEN** it is refused with the reason too many groups, saying to wait 86,399,000 milliseconds

#### Scenario: two phones are counted separately

- **WHEN** Taylor's phone created five groups at T, and Casey's phone creates a group at T
- **THEN** Casey's phone's group is created

#### Scenario: being a member phone of another phone's groups does not count

- **WHEN** Casey's phone created five groups at T, and Taylor's phone is a member phone of these five, uploads one event in each, then downloads from cursor 0; next Taylor's phone creates five groups
- **THEN** Taylor's phone's five groups are each created

#### Scenario: the API's time is what is looked at

- **WHEN** Taylor's phone created five groups at T, each request's request time being T-60,000; at T+1,000 it creates one more, with the request time T+1,000
- **THEN** it is refused with the reason too many groups, saying to wait 86,399,000 milliseconds

#### Scenario: uploads and downloads as usual

- **WHEN** Taylor's phone created Brisbane and four other groups at T, and creating the sixth is refused; next it uploads event A to Brisbane, then downloads from cursor 0
- **THEN** A is stored, with the sequence number 1; the download gets A

#### Scenario: arriving together

- **WHEN** requests from Taylor's phone that create eight different groups arrive together; this goes on round after round, each round's API time 86,400,000 milliseconds later than the previous round's
- **THEN** in every round exactly five are created, and the other three are refused with the reason too many groups, saying to wait 86,400,000 milliseconds; those three group IDs have no group: the three of the first round are each created by Casey's phone next

#### Scenario: requests for the same group arriving together

- **WHEN** Taylor's phone created four groups at T; next, five requests from it that create Brisbane arrive together, and then it creates a new group; this goes on round after round, each round's API time 86,400,000 milliseconds later than the previous round's, each round using a new group ID in place of Brisbane
- **THEN** in every round, the five that create Brisbane are each answered that the group is created, and count as one record; the last one is refused with the reason too many groups, saying to wait 86,400,000 milliseconds

#### Scenario: two phones creating the same group ID at the same time

- **WHEN** for each of five group IDs that have no group yet, Taylor's and Casey's phones send the request that creates it at the same time; next, each of the two phones creates new groups one after another until refused; this goes on round after round, each round's API time 86,400,000 milliseconds later than the previous round's
- **THEN** in every round, the number of groups each phone then creates is exactly 5 minus how many of those five it created: those it did not create do not count (SYNC-47.2); the one after is refused with the reason too many groups, saying to wait 86,400,000 milliseconds

### Requirement: SYNC-48.1 The group ID is malformed, or the request that creates a group has a body

IF the group ID in a request of the event API is not a lowercase version 4 UUID, or the request that creates a group has a body, THEN the API SHALL refuse it with the reason invalid body. So the request that creates a group cannot carry a name.

#### Scenario: the group ID's form

- **WHEN** Taylor's phone creates a group, uploads or downloads with these group IDs: the uppercase `9B2F6C1E-8D47-4F3A-B1C5-2E7D90A4F6B8`, the version 1 `9b2f6c1e-8d47-1f3a-b1c5-2e7d90a4f6b8`, `9b2f6c1e-8d47-4f3a-c1c5-2e7d90a4f6b8` with the wrong variant, `9b2f6c1e8d474f3ab1c52e7d90a4f6b8` without hyphens, one without its last character, or `brisbane`
- **THEN** each is refused with the reason invalid body (400)

#### Scenario: carrying a name

- **WHEN** Brisbane has not been created yet, and Taylor's phone sends the request that creates it, with the body `{"name":"Brisbane"}`, `{"groupId":"9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8"}`, `{}`, or one byte `00`
- **THEN** each is refused with the reason invalid body; no group is created, and "Brisbane" cannot be found in the database; afterwards, sent again without a body, it is created

#### Scenario: a member phone creating again with a body

- **WHEN** Taylor's phone sends again the request that creates Brisbane, with the body `{"name":"Brisbane"}`
- **THEN** it is refused with the reason invalid body, and "Brisbane" cannot be found in the database

### Requirement: SYNC-49.3 A phone that is not a member phone cannot upload or download

IF the group that an upload or download request goes to does not record this phone as a member phone, or there is no such group, THEN the API SHALL refuse it with the reason not a member; the responses in these two cases are exactly the same, so a phone that is not a member phone cannot tell whether the group exists. Only a phone taken over and a phone replaced by moving to a new phone differ (sharing's SHARING-305.1, SHARING-317.1): such a phone gets the same status code and body, and the response also carries the header `x-replaced`, whose value is `takeover` and `transfer` respectively; that phone was a member phone of this group before, and knows the group exists.

#### Scenario: not a member phone

- **WHEN** Brisbane has events A and B, and Casey's phone uploads event C to Brisbane, then downloads Brisbane from cursor 0
- **THEN** the two requests are each refused with the reason not a member (403); Brisbane still has only A and B

#### Scenario: cannot tell whether the group exists

- **WHEN** Brisbane has three events, and Tokyo has not been created yet; Casey's phone sends to each of the two groups: uploading a new event, uploading an event Brisbane already has, uploading a new event under key epoch 2, and downloading from cursors 0, 3 and 4
- **THEN** all twelve requests are refused with the reason not a member, and the two groups get exactly the same responses

#### Scenario: a member phone of another group

- **WHEN** Taylor's phone created Brisbane, and Casey's phone created Tokyo
- **THEN** Casey's phone uploading to Brisbane, and Taylor's phone uploading to Tokyo and downloading Tokyo, are each refused with the reason not a member

#### Scenario: after becoming a member phone

- **WHEN** Brisbane has event A, uploaded by Taylor's phone; Casey's phone's download is refused, and after Casey's phone becomes a member phone of Brisbane, it uploads event B, then downloads from cursor 0
- **THEN** B is stored, with sequence number 2; Casey's phone downloads A and B

#### Scenario: the same request from another phone

- **WHEN** Casey's phone, which is not a member phone of Brisbane, uploads event A; Taylor's phone uploads a request with exactly the same body
- **THEN** Casey's is refused with the reason not a member; Taylor's is stored, with A's sequence number 1

#### Scenario: a phone taken over

- **WHEN** Casey's phone is a member phone of Brisbane and was removed by a takeover request (SHARING-300.1); it uploads a new event, then downloads from cursor 0. Another phone, registered and never a member phone, downloads Brisbane and Tokyo, which has not been created yet, each from cursor 0
- **THEN** all four requests are refused with the reason not a member (403), with exactly the same body; Casey's phone's two responses carry the header `x-replaced: takeover`, and neither of the other phone's two responses carries this header

#### Scenario: a phone replaced by moving to a new phone

- **WHEN** Casey's phone is a member phone of Brisbane and was replaced by a finish request (SHARING-314.2); it uploads a new event, then downloads from cursor 0
- **THEN** the two requests are each refused with the reason not a member (403), with a body exactly the same as the one a phone that was never a member phone gets; the two responses each carry the header `x-replaced: transfer`

### Requirement: SYNC-50.1 Uploaded events get sequence numbers in the order of the request and are stored

WHEN a member phone uploads events, and the request is not refused by SYNC-54.1 to SYNC-56.1, the API SHALL give each event the group does not have yet the group's next sequence number, in the order in the request, a group's first event being 1; store its event ID and its content as it is, and record the uploader's device ID, the key epoch the request names, the size and the received time, the events of one request all having the same received time; then answer with each event's event ID and sequence number, in the order of the request. The events of one request are stored together: if any one of them cannot be stored, none of them is kept.

#### Scenario: three events

- **WHEN** the API's time is T+5,000, and Taylor's phone uploads A, B and C to Brisbane
- **THEN** the API answers that the sequence numbers of A, B and C are 1, 2 and 3 (200); a download from cursor 0 afterwards gets the three events in order, each with its own event ID, sequence numbers 1, 2 and 3, Taylor's phone's device ID, key epoch 1, received time 1794983525000 and the content it was uploaded with

#### Scenario: a later upload

- **WHEN** next, D and E are uploaded at T+9,000
- **THEN** the sequence numbers of D and E are 4 and 5, and their received time is T+9,000; the received time of A, B and C is still T+5,000

#### Scenario: 100 events

- **WHEN** one request uploads 100 events
- **THEN** their sequence numbers, in the order in the request, are 1 to 100

#### Scenario: content as it is

- **WHEN** the content of the five events uploaded is, respectively: 41 `00` bytes, the 256 bytes `00` to `ff`, the UTF-8 encoding of `{"not":"ciphertext","note":"晚餐 🍜 at the corner"}` (55 bytes), 1,000 `00` bytes, and 65,536 random bytes
- **THEN** each is stored; the content downloaded is exactly the same as the content uploaded

#### Scenario: the API's time moves on while storing

- **WHEN** the API's time is 1 millisecond later each time it is read, and Taylor's phone uploads two requests one after the other, each with five events
- **THEN** the first five events all have the same received time, and so do the last five, which is later than that of the first five

#### Scenario: each group numbers its own

- **WHEN** Taylor's phone uploads three events in Brisbane and two in Tokyo
- **THEN** Brisbane's sequence numbers are 1, 2 and 3, and Tokyo's are 1 and 2; downloading each of the two groups gets its own events

#### Scenario: the uploader's device

- **WHEN** Casey's phone is also a member phone of Brisbane; Taylor's phone uploads A and B at T, and Casey's phone uploads C and D at T+3,000
- **THEN** the sequence numbers of C and D are 3 and 4; the two phones each download A, B, C and D from cursor 0, A and B carrying Taylor's phone's device ID, and C and D carrying Casey's phone's device ID and received time T+3,000

### Requirement: SYNC-51.1 An event the group already has is stored only once

WHEN an upload request has an event ID this group already has, the API SHALL not store this event again, and answer with its original sequence number; the content stored originally, the uploader's device ID, the key epoch and the received time are all unchanged, whatever the content and key epoch are this time and whichever member phone sends the request; the events in the request that the group does not have yet are stored as SYNC-50.1 says. When the same event arrives several times together, it is also stored only once, and each request gets the same sequence number. An event ID is compared only with the events of the same group.

#### Scenario: uploading again

- **WHEN** after Taylor's phone uploads A, B and C at T, it uploads the same three events again two times at T+4,000
- **THEN** the answer to each of the two times is sequence numbers 1, 2 and 3; Brisbane still has only these three events, with received time T

#### Scenario: different content and key epoch

- **WHEN** Brisbane has A and B, and Taylor's phone uploads, under key epoch 7, two events with the same event IDs as theirs and different content
- **THEN** the API answers with sequence numbers 1 and 2, and does not refuse because of the key epoch; A and B as downloaded still have their original content, and key epoch 1

#### Scenario: some old, some new

- **WHEN** Brisbane has A, B and C, uploaded at T, and one request uploads B, D, A and E, in order, at T+4,000
- **THEN** the sequence numbers answered are, in order, 2, 4, 1 and 5; D and E are stored, with received time T+4,000

#### Scenario: arriving together

- **WHEN** Taylor's phone and Casey's phone are each a member phone of Brisbane, and each sends its requests to an API of its own, the two APIs connected to the same real PostgreSQL; for 20 rounds in a row, in each round the two phones upload the same new event ID at the same time, each with content different from the other's
- **THEN** in each round the two requests get the same sequence number, which is n in round n; Brisbane gains only one event each round, whose content and uploader's device ID come from the same phone

#### Scenario: another group's event ID

- **WHEN** Brisbane has events A and B, and Taylor's phone uploads to Tokyo with B's event ID and other content
- **THEN** it is a new event in Tokyo, with sequence number 1; Brisbane's B is unchanged

#### Scenario: another member phone uploads the same event ID

- **WHEN** Brisbane has event A, uploaded by Taylor's phone, and Casey's phone, also a member phone, uploads with A's event ID and other content
- **THEN** the API answers with sequence number 1; A as downloaded is still the content Taylor's phone uploaded, carrying Taylor's phone's device ID

### Requirement: SYNC-52.1 Sequence numbers neither repeat nor skip when uploads run at the same time

The API SHALL make the sequence numbers a group gives events run from 1, one after another, with no repeat and no gap, also when several uploads run at the same time: the events each request newly stores get consecutive sequence numbers, in the order in the request; and when a download returns the event with sequence number n, this group's events with sequence numbers smaller than n are all already stored, so a phone downloading page by page by the cursor misses no event that is stored only later.

#### Scenario: two phones upload at the same time, and two others download at the same time

- **WHEN** Taylor's phone, Casey's phone and two other phones are member phones of Brisbane; each phone's requests go to an API of its own, the four APIs connected to the same real PostgreSQL, each with its own connection, as each request on Workers has; Taylor's phone and Casey's phone each have 45 upload requests, each carrying 3 new events, sent in three batches, each batch being 15 requests from each of the two phones sent at the same time; meanwhile the two other phones keep downloading from their own cursors, moving the cursor to the sequence number of the last event of each page as they get it
- **THEN** the 3 events of each upload request get consecutive sequence numbers, in the order in the request; the sequence numbers of the 270 events are 1 to 270, each appearing once; every page the two downloading phones get starts from the sequence number after the cursor, with no gap, and in the end each of them gets these 270 events in order, each once, each carrying the device ID of the phone that uploaded it

### Requirement: SYNC-53.1 Judging an upload's body

The domain package SHALL judge whether a value is an upload's body, and the API checks each upload request with this judging (SYNC-54.1): a value is one only when it has exactly one key epoch and one list of events, and nothing else; the key epoch is an integer between 1 and 9,007,199,254,740,991; there are 1 to 100 events, each with exactly one event ID and one content, the event IDs being lowercase version 4 UUIDs, all different from each other, and the content being 41 to 65,536 bytes written in lowercase hexadecimal.

#### Scenario: is an upload's body

- **WHEN** the value is key epoch 1 and one event; key epoch 1 and 100 events whose event IDs all differ; events whose content is 41 bytes (41 `00` bytes, 41 `ff` bytes), `0123456789abcdef` repeated six times, or 65,536 bytes; key epoch 2, 1000 or 9007199254740991; the two fields in the reverse order; or two events with different event IDs and the same content
- **THEN** each is one

#### Scenario: not an object

- **WHEN** the value is null, undefined, a boolean, a number, text, an array or a function
- **THEN** none is one

#### Scenario: fields

- **WHEN** the value is an empty object, lacks the key epoch or the events, or carries an extra name, group ID or any other field
- **THEN** none is one

#### Scenario: the key epoch

- **WHEN** the key epoch is 0, -1, 1.5, 9007199254740992, a value that is not a number (NaN), infinity, the text `1`, null, a boolean or an array
- **THEN** none is one

#### Scenario: the number of events

- **WHEN** the events are an empty array, 101 or 1,000 of them, or not an array
- **THEN** none is one

#### Scenario: an event

- **WHEN** one of the events is not an object, is an empty object, lacks the event ID or the content, or carries an extra device ID, sequence number or key epoch, the other events all being valid
- **THEN** none is one

#### Scenario: the event ID

- **WHEN** the event ID is uppercase, version 1, with the wrong variant, without hyphens, one character too many or too few, with a space in front or a newline after, wrapped in braces, `event-1`, empty text, or not text
- **THEN** none is one

#### Scenario: the content

- **WHEN** the content is empty text, the 1 byte `00`, 40 bytes, or 65,537 bytes; or its length is in range, but it is an odd number of characters, uppercase, mixed case, `zz`, starting with `0x`, with a space or newline before or after, or Base64 (ending in `AAE=`); or it is not text
- **THEN** none is one

#### Scenario: a duplicate event ID

- **WHEN** two events have the same event ID, with the same or different content, adjacent or with other events between them, or as the last two of 100 events
- **THEN** none is one

### Requirement: SYNC-54.1 An upload's body is invalid

IF an upload request's body is not JSON in UTF-8, or the value it writes is not an upload's body (SYNC-53.1), THEN the API SHALL refuse it with the reason invalid body, and store none of the events in the request. So an event of more than 65,536 bytes, an event of fewer than 41 bytes, a request with more than 100 events and a request carrying an extra name: none of these can be stored.

#### Scenario: an event too large

- **WHEN** Taylor's phone uploads an event of 65,537 bytes, then an event of 65,536 bytes
- **THEN** the former is refused with the reason invalid body (400); the latter is stored, with sequence number 1

#### Scenario: an event too small

- **WHEN** Taylor's phone uploads an event of 40 bytes, then an event of 41 bytes
- **THEN** the former is refused with the reason invalid body; the latter is stored, with sequence number 1

#### Scenario: too many events

- **WHEN** one request uploads 101 events, and another uploads 100
- **THEN** the former is refused, and no event of it is stored; the latter is stored, with sequence numbers 1 to 100

#### Scenario: not JSON, or not an object

- **WHEN** the uploaded body is empty, `hello`, JSON missing its last character, the bytes `fffe7b7d`, which are not UTF-8, an array, a JSON string or `null`
- **THEN** each is refused with the reason invalid body

#### Scenario: fields and values

- **WHEN** the uploaded body lacks the key epoch or the events; the events are an empty array or not an array; the key epoch is 0, -1, 1.5, the text `1` or 9007199254740992; it carries an extra group name; an event is not an object, lacks the event ID or the content, or carries an extra device ID or sequence number; the event ID is uppercase, version 1, `event-1` or a number; the content is empty text, 1 byte, 40 bytes, uppercase, an odd number of characters, `zz`, Base64 or an array of numbers
- **THEN** each is refused with the reason invalid body, and Brisbane has no events

#### Scenario: a duplicate event ID

- **WHEN** one request uploads A, B and A, in order; another request uploads A and an event with the same event ID as A and different content
- **THEN** each is refused with the reason invalid body; uploading A and B afterwards gets sequence numbers 1 and 2

#### Scenario: one invalid, none stored

- **WHEN** one request uploads, in order, A, an event of 65,537 bytes and B; another request uploads A, B, and C, whose content is empty
- **THEN** each is refused; uploading A, B and C afterwards gets sequence numbers 1, 2 and 3

#### Scenario: JSON written differently

- **WHEN** the uploaded body has extra spaces and newlines, and its fields are in a different order
- **THEN** it is stored as usual

#### Scenario: an event the group already has must also be well-formed

- **WHEN** Brisbane has event A, and a request uploads empty content with A's event ID
- **THEN** it is refused with the reason invalid body

### Requirement: SYNC-55.1 The key epoch is not the group's current key epoch

IF an upload request has events this group does not have yet, and the request's key epoch is not the group's current key epoch, THEN the API SHALL refuse it with the reason key epoch, the response carrying the group's current key epoch, and store none of the events in the request.

#### Scenario: another key epoch

- **WHEN** Brisbane's key epoch is 1, and Taylor's phone uploads A and B under key epoch 2, 3 or 9007199254740991
- **THEN** it is refused with the reason key epoch (409), and the response says the group's current key epoch is 1; A and B are not stored, and uploading them under key epoch 1 afterwards gets sequence numbers 1 and 2

#### Scenario: some old, some new

- **WHEN** Brisbane has A and B, and a request under key epoch 2 uploads A, C and B, in order
- **THEN** it is refused with the reason key epoch; C is not stored, and Brisbane still has only A and B

#### Scenario: events carry the key epoch they were uploaded under

- **WHEN** A and B are uploaded under key epoch 1, then downloaded
- **THEN** the two events each carry key epoch 1

### Requirement: SYNC-56.1 The group is full

IF the size of the events in an upload request that this group does not have yet, added to the size of the events the group stores, is more than 10,485,760 bytes (10 MiB), THEN the API SHALL refuse it with the reason group full, and store none of the events in the request; when they add up to exactly 10,485,760 bytes, they are stored as usual. Events the group already has do not count, so uploading again is not refused for the group being full; each group counts its own.

#### Scenario: storing up to the limit

- **WHEN** Brisbane stores 159 events of 65,536 bytes, 10,420,224 bytes in all; Taylor's phone sends five upload requests, in order: two events of 65,536 bytes; one event of 65,495 bytes; two events of 41 bytes; one event of 41 bytes; and again one event of 41 bytes
- **THEN** the first, third and fifth requests are refused with the reason group full (413), and no event of them is stored; the second and fourth requests are stored, with sequence numbers 160 and 161, at which point the events Brisbane stores are exactly 10,485,760 bytes

#### Scenario: after it is full

- **WHEN** next, Casey's phone (also a member phone) uploads an event of 41 bytes; Taylor's phone uploads the events with sequence numbers 160 and 161 again with other content, then uploads the event with sequence number 161 together with a new event of 41 bytes, then downloads from cursor 160, and uploads an event of 65,536 bytes in Tokyo
- **THEN** Casey's phone's request is refused with the reason group full; the request uploading again gets sequence numbers 160 and 161; the request carrying the new event is refused with the reason group full; the download gets the event with sequence number 161 as usual; Tokyo's event is stored, with sequence number 1

### Requirement: SYNC-57.3 Downloading a page by cursor

WHEN a member phone downloads a group's events with a cursor, the request is not refused by SYNC-59.1, the cursor is no smaller than the sequence number the group is cleared to (SYNC-136.2), and it is not the case that the group needs a key rotation and the cursor equals the group's latest sequence number (sharing's SHARING-256.1), the API SHALL return a page: this group's events whose sequence number is greater than the cursor, in the order of their sequence numbers from the sequence number after the cursor, with no gap, taking them until there are 100, or until the next event would make the sizes of this page's events add up to more than 262,144 bytes; each event carrying its event ID, sequence number, the uploader's device ID, key epoch, received time and the content as it was stored; and saying whether this group has more events after this page. Every member phone gets the same, the events it uploaded itself included. The response carries `Cache-Control: no-store`, so when the same cursor is asked again, what comes back is the events the group has then.

#### Scenario: five events

- **WHEN** Brisbane has five events, and Taylor's phone downloads from cursors 0, 3, 4 and 5
- **THEN** it gets, respectively, the events with sequence numbers 1 to 5, 4 and 5, 5, and a page with no events (200); all four pages say there are no more events after them

#### Scenario: a group with no events

- **WHEN** Brisbane has no events, and Taylor's phone downloads from cursor 0
- **THEN** it gets a page with no events, with no more events after it

#### Scenario: at most 100 events a page

- **WHEN** Brisbane has 250 events of 50 bytes, and Taylor's phone downloads from cursors 0, 100, 200, 150 and 149
- **THEN** it gets, respectively, the events with sequence numbers 1 to 100, 101 to 200, 201 to 250, 151 to 250 and 150 to 249; the first, second and fifth pages say there are more events after them, and the third and fourth say there are none

#### Scenario: at most 262,144 bytes a page

- **WHEN** Brisbane has five events of 65,536 bytes, and Taylor's phone downloads from cursors 0 and 4
- **THEN** it first gets the first four, exactly 262,144 bytes, with more events after them; then it gets the fifth, with none after it

#### Scenario: the size counts from after the cursor

- **WHEN** the sizes of Brisbane's seven events are, in order, 41, 65,536, 65,536, 65,536, 65,495, 41 and 41 bytes, and Taylor's phone downloads from cursors 0, 1 and 5
- **THEN** it gets, respectively, the events with sequence numbers 1 to 5 (exactly 262,144 bytes), 2 to 6 (also exactly 262,144 bytes), and 6 and 7; the first two pages say there are more events after them, and the third says there are none

#### Scenario: only this group's events

- **WHEN** Brisbane has two events, and Tokyo has three
- **THEN** downloading Brisbane from cursor 0 gets its two; downloading Tokyo from cursor 2 gets its third

#### Scenario: every member phone gets the same

- **WHEN** Taylor's phone uploaded A and B at T, Casey's phone (also a member phone) uploaded C and D at T+2,000, and the two phones each download from cursor 0
- **THEN** the two phones each get A, B, C and D, with everything the events carry also the same

#### Scenario: asking again with the same cursor

- **WHEN** Brisbane has two events, and Taylor's phone downloads from cursor 2; after that, Brisbane gains its third event, and Taylor's phone downloads from cursor 2 again
- **THEN** the first time it gets a page with no events, and the second time it gets the third event; the response's `Cache-Control` is `no-store`

#### Scenario: a group that needs a key rotation

- **WHEN** Brisbane has three events, and Casey's phone (also a member phone) has left; Taylor's phone downloads from cursor 2 and cursor 3
- **THEN** cursor 2 gets the event with sequence number 3, with no more events after it; cursor 3 is refused with the reason key rotation needed, not a page with no events

### Requirement: SYNC-58.1 Recording a phone's progress

WHEN a member phone downloads and gets a page, a page with no events included, the API SHALL record this phone's progress in this group: the cursor the request carries and the API's time then, overwriting what it recorded before, also when the cursor is smaller than the one recorded before; each member phone's progress is recorded separately in each group. What is recorded is the cursor the request carries, not the page returned: only after the phone has stored a page does the cursor its next request carries count. Uploads and refused downloads do not change the progress; the answer that a snapshot is needed is not a refusal, and it records the progress too (SYNC-136.2).

#### Scenario: records the cursor and the time

- **WHEN** Brisbane has five events, and Taylor's phone downloads from cursor 3 at T+1,000, getting the events with sequence numbers 4 and 5
- **THEN** in the database, Taylor's phone's progress in Brisbane is cursor 3 and time 1794983521000, not cursor 5

#### Scenario: the new overwrites the old

- **WHEN** next, it downloads from cursor 5 at T+2,000, and from cursor 2 at T+3,000
- **THEN** the progress is first cursor 5 and T+2,000, then cursor 2 and T+3,000; each time only the latest one is kept

#### Scenario: a page with no events

- **WHEN** Brisbane has no events, and Taylor's phone downloads from cursor 0 at T+1,000
- **THEN** the progress is cursor 0 and T+1,000

#### Scenario: each recorded separately

- **WHEN** Brisbane has five events, and Tokyo has two; Taylor's phone downloads Brisbane from cursor 4 at T+1,000, Casey's phone (also a member phone of Brisbane) downloads Brisbane from cursor 1 at T+2,000, and Taylor's phone downloads Tokyo from cursor 2 at T+3,000
- **THEN** all three progress records are there: Taylor's phone in Brisbane is cursor 4 and T+1,000, Casey's phone in Brisbane is cursor 1 and T+2,000, and Taylor's phone in Tokyo is cursor 2 and T+3,000

#### Scenario: uploads and refused downloads

- **WHEN** Brisbane has five events, and Taylor's phone's progress is cursor 3 and T+1,000; at T+2,000 it uploads an event, and at T+3,000 it sends two downloads that are refused: one from cursor 7, and one carrying no cursor
- **THEN** the progress is still cursor 3 and T+1,000

### Requirement: SYNC-59.1 A download request is malformed

IF a download request's query is not exactly one `after`, its value is not an integer between 0 and 9,007,199,254,740,991 written in decimal (with no sign, decimal point, extra 0s or `%`), or this cursor is greater than the group's latest sequence number, THEN the API SHALL refuse it with the reason invalid body, and not record the progress.

#### Scenario: the query's form

- **WHEN** Brisbane has three events, and Taylor's phone downloads with no query, or with the query `after=`, `after=-1`, `after=1.5`, `after=01`, `after=00`, `after=1e0`, `after=0x1`, `after=abc`, `after=%31`, `after=9007199254740992`, `cursor=1`, `After=1`, `after=1&limit=5`, `limit=5&after=1`, `after=1&after=1`, `after=1&` or `limit=5`
- **THEN** each is refused with the reason invalid body (400); with the query `after=1`, it gets a page as usual

#### Scenario: greater than the group's latest sequence number

- **WHEN** Brisbane has three events, and Taylor's phone downloads from cursors 4 and 9007199254740991, then from cursor 3
- **THEN** the first two are refused with the reason invalid body; cursor 3 gets a page with no events

#### Scenario: a group with no events

- **WHEN** Brisbane has no events, and Taylor's phone downloads from cursor 1, then from cursor 0
- **THEN** the former is refused with the reason invalid body; the latter gets a page with no events

#### Scenario: after an event is stored

- **WHEN** while Brisbane has three events, a download from cursor 4 is refused; after that, the fourth event is stored
- **THEN** downloading from cursor 4 gets a page with no events, and downloading from cursor 3 gets the fourth event

### Requirement: SYNC-60.3 The reason when a request has more than one problem

IF a request of the event API has more than one problem that would make it refused, THEN the API SHALL report the earliest reason in this order: sharing's checks on signed requests; invalid body for its form, that is, the form of the group ID, of the body carried when creating a group, of the upload's body and of the download's query, and an extra query carried when creating a group or uploading (SYNC-48.1, SYNC-54.1, SYNC-59.1, SYNC-64.1); not a member (SYNC-47.2, SYNC-49.3); too many groups (SYNC-378.1); invalid body for a cursor greater than the group's latest sequence number (SYNC-59.1); key rotation needed (sharing's SHARING-256.1); key epoch (SYNC-55.1); group full (SYNC-56.1). A request refused for a reason other than sharing's checks has already passed sharing's checks: it counts toward this device's request count (SHARING-37.1), and sent again as it is, it is replayed (SHARING-36.1).

#### Scenario: no signature, or not registered

- **WHEN** the requests that create Brisbane, upload to Brisbane and download Brisbane carry none of the four fields of a signed request, or are signed by a phone that is not registered yet
- **THEN** all six requests are refused with the reason signature, and the database is unchanged; when they are signed by Taylor's phone, a member phone, all three requests are handled as usual

#### Scenario: the form before whether it is a member

- **WHEN** Casey's phone is not a member phone of Brisbane, and it uploads a body with no events, downloads with no query, and creates Brisbane carrying `{}`
- **THEN** all three requests are refused with the reason invalid body, the same as when Taylor's phone, a member phone, sends the same requests

#### Scenario: the form before too many groups

- **WHEN** Taylor's phone created five groups at T; at T+1,000 it sends a request that creates a new group, with the body `{}`, then one whose URL carries `?name=Osaka`, and lastly one carrying neither a body nor a query
- **THEN** the first two are refused with the reason invalid body (400); the last one is refused with the reason too many groups (429); when the last one is sent again as it is, it is refused with the reason replayed

#### Scenario: whether it is a member before the key epoch and the cursor's size

- **WHEN** Brisbane has two events, and Casey's phone is not a member phone; it uploads a new event under key epoch 2, then downloads from cursor 3
- **THEN** the two requests are each refused with the reason not a member; when Taylor's phone sends the same two requests, the reasons are key epoch and invalid body respectively

#### Scenario: the key epoch before group full

- **WHEN** the events Brisbane stores are exactly 10,485,760 bytes, and Taylor's phone uploads a new event of 41 bytes under key epoch 2
- **THEN** it is refused with the reason key epoch, not group full

#### Scenario: a refused request has used up its nonce

- **WHEN** Casey's phone is not a member phone of Brisbane, its download of Brisbane is refused with the reason not a member, and then the same request is sent again as it is
- **THEN** it is refused the second time, with the reason replayed

#### Scenario: a refused request counts toward the request count

- **WHEN** Casey's phone registers at T, the 59 requests downloading Brisbane that it then sends at T are all refused with the reason not a member, and then it sends one more
- **THEN** this one is refused with the reason too many requests, saying to wait 60,000 milliseconds

#### Scenario: key rotation needed comes after the cursor's size, and before the key epoch and group full

- **WHEN** the events Brisbane stores are exactly 10,485,760 bytes, and Casey's phone (also a member phone) has left; Taylor's phone uploads a new event of 41 bytes under key epoch 2, then downloads from the cursor that is the group's latest sequence number plus 1
- **THEN** the upload is refused with the reason key rotation needed, neither key epoch nor group full; the download is refused with the reason invalid body

### Requirement: SYNC-61.6 About a group, the API stores only peripheral information

The API SHALL store only these about a group's sync (invites, requests, handovers, key boxes and moves are covered separately by sharing: SHARING-186.1, SHARING-263.1, SHARING-306.1, SHARING-329.2): the group ID; the member phones' device IDs; the device IDs of the phones taken over and of those replaced by moving to a new phone, and which kind each one is (sharing's SHARING-306.1, SHARING-317.1); the current key epoch and whether the group needs a key rotation; the group's latest sequence number; the size of the events the group stores; each member phone's progress, whether it is waiting for a snapshot and the last time it was recorded as waiting (SYNC-162.1); each event's event ID, content, uploader's device ID, key epoch, size, sequence number and received time; and, for each snapshot it stores, the snapshot ID, the uploader's device ID, the recipient device ID, the key epoch, the sequence number it covers, the chunk count, the start time, and each chunk's number, content and size. The requests' other headers, the body a refused upload carries, the different content an event the group already has brings when uploaded again, the content a refused chunk carries, and the different content a chunk the snapshot already has brings when uploaded again are not stored. A deleted snapshot's content does not stay in the database.

#### Scenario: the database after creating, uploading and downloading

- **WHEN** Taylor's phone creates Brisbane, uploads two events with different content, then downloads, the three requests all carrying `User-Agent: TaylorsPhone/1.0` and `X-Group-Name: Brisbane-Trip`
- **THEN** the content of the two events can be found in the database, each stored in the same number of copies; `TaylorsPhone` and `Brisbane-Trip` cannot be found

#### Scenario: content not stored

- **WHEN** Brisbane has event A; Taylor's phone uploads again with A's event ID and other content, Casey's phone (not a member phone) uploads an event, and Taylor's phone uploads an event under key epoch 2
- **THEN** the database still has as many copies of A's original content as before; none of the content these three requests brought can be found, whether as raw bytes, hexadecimal or Base64

#### Scenario: a snapshot's chunks

- **WHEN** Taylor's phone uploads S, the three requests all carrying `X-Group-Name: Brisbane-Trip`; then it uploads S's first chunk again with other content; Casey's phone, when it is not a member phone of Brisbane, uploads the zeroth chunk of another snapshot; and Taylor's phone uploads the zeroth chunk of yet another snapshot under key epoch 2
- **THEN** the content of S's three chunks can be found in the database, one copy each; `Brisbane-Trip` cannot be found, nor can any of the content the last three requests brought, whether as raw bytes, hexadecimal or Base64

#### Scenario: a deleted snapshot

- **WHEN** next, Casey's phone becomes a member phone, and downloads Brisbane's events from cursor 0 (SYNC-111.1)
- **THEN** the content of none of S's chunks can be found in the database

#### Scenario: a phone replaced by moving to a new phone

- **WHEN** a new phone has finished Casey's phone's move, the request carrying `User-Agent: NewPhone/1.0`
- **THEN** in the database, only one row carries Brisbane's group ID together with Casey's phone's device ID, and that row has no device ID of the new phone; `NewPhone` cannot be found

### Requirement: SYNC-62.3 Judging the event API's responses and refusals

The domain package SHALL judge whether a value is a given kind of response of the event API, and the mobile app checks the API's responses with these judgings: the response that the group is created, the upload's response, a download's page, and the event API's own refusals. A value is one only when it has exactly the fields and types of that kind of response, and nothing else: the response that the group is created is a group ID; the upload's response is a list of items, each an event ID and its sequence number; a page is a list of events and "whether there are more events after it", each event having an event ID, sequence number, uploader's device ID, key epoch, received time and content, and the events' sequence numbers increasing one after another; a refusal is its reason, which, when the reason is key epoch, also carries the group's current key epoch, when the reason is too many groups, also carries the number of milliseconds to wait, an integer between 1 and 86,400,000 (SYNC-378.1), and when the reason is key rotation needed, also carries the device ID of every current member phone of this group (sharing's SHARING-256.1): 1 to 20 distinct device IDs, in ascending order (compared character by character). Group IDs, event IDs and device IDs are lowercase version 4 UUIDs, sequence numbers and key epochs are integers between 1 and 9,007,199,254,740,991, the received time is an integer between 0 and 9,007,199,254,740,991, the content is 41 to 65,536 bytes written in lowercase hexadecimal, and "whether there are more events after it" is a boolean.

#### Scenario: the response that the group is created

- **WHEN** the value carries only the group ID `9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8`; or it also carries a name or a key epoch, the group ID's field has another name, the group ID is malformed, or it is not an object
- **THEN** the former is one; none of the others is

#### Scenario: the upload's response

- **WHEN** the value is a list of items each carrying an event ID and a sequence number, with the sequence number 1, with 7 and 2, or with 9007199254740991; or that list is empty
- **THEN** each is one: this judging looks neither at how many items there are nor at the order of the sequence numbers

#### Scenario: not an upload's response

- **WHEN** the value is not an object, the list is not an array, it also carries "whether there are more events after it", an item is null, lacks the event ID or the sequence number, or carries extra content, the event ID is malformed, or the sequence number is 0, -1, 1.5, 9007199254740992 or the text `1`
- **THEN** none is one

#### Scenario: a page

- **WHEN** the value is a page with no events, with or without more events after it; a page of one event; a page of two events, with sequence numbers 41 and 42; or a page whose event has the sequence number 9007199254740991, key epoch 2, received time 0, or content of 41 bytes or 65,536 bytes
- **THEN** each is one

#### Scenario: sequence numbers must follow one after another

- **WHEN** the two events of a page have the sequence numbers 41 and 43, 42 and 41, or 41 and 41
- **THEN** none is one

#### Scenario: not a page

- **WHEN** the value is not an object, lacks the events or "whether there are more events after it", carries an extra cursor, the events are not an array, or "whether there are more events after it" is text, a number or null; or an event is null, lacks any one of the six items, carries an extra group ID or size, the event ID or device ID is malformed, the sequence number or key epoch is 0, 1.5 or text, the received time is -1, 1.5, 9007199254740992 or text, or the content is empty text, 40 bytes, uppercase or 65,537 bytes
- **THEN** none is one

#### Scenario: a refusal

- **WHEN** the value is a refusal with the reason not a member, a refusal with the reason group full, a refusal with the reason key epoch carrying key epoch 1 or 9007199254740991, a refusal with the reason key rotation needed carrying one or twenty device IDs in ascending order, or a refusal with the reason too many groups carrying 1, 86390000 or 86400000 as the milliseconds to wait
- **THEN** each is one; the status codes of the five reasons are 403, 413, 409, 409 and 429 respectively

#### Scenario: a malformed refusal with the reason too many groups

- **WHEN** a refusal with the reason too many groups carries no milliseconds to wait, or carries 0, -1, 1.5, 86400001 or the text `1000`; or it carries an extra key epoch
- **THEN** none is one

#### Scenario: a malformed refusal with the reason key rotation needed

- **WHEN** a refusal with the reason key rotation needed carries no device IDs; carries an empty array, twenty-one device IDs, ones with a duplicate, ones not in ascending order, or ones of which one is not a lowercase version 4 UUID; or it carries an extra key epoch
- **THEN** none is one

#### Scenario: not a refusal of the event API

- **WHEN** a refusal with the reason key epoch carries no key epoch, or carries 0, 1.5 or text; a refusal with the reason not a member or group full carries an extra item; the reason is sharing's signature, clock or invalid body; the reason differs in case or has an extra space after it; or the value is not an object
- **THEN** none is one

### Requirement: SYNC-63.1 The same path with another method is not a request of the event API

IF a signed request goes to `/groups/<group ID>` with a method other than `PUT`, or to `/groups/<group ID>/events` with a method other than `POST` or `GET`, THEN the API SHALL treat it as a request whose path has no route, answer not found, create no group, store no event, and not record the progress. The same holds for `HEAD`: it is not a download.

#### Scenario: HEAD is not a download

- **WHEN** Brisbane has three events, and Taylor's phone's progress is cursor 1 and T+1,000; at T+2,000 it sends `HEAD /groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8/events?after=2`
- **THEN** the API answers not found (404); the progress is still cursor 1 and T+1,000

#### Scenario: other methods

- **WHEN** Brisbane has two events, and Taylor's phone sends to `/groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8` a `GET`, a `POST` carrying an upload's body, a `DELETE` and a `PATCH`, and to `/groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8/events` a `PUT` and a `PATCH` carrying an upload's body, and a `DELETE` with or without a query
- **THEN** all eight requests get not found (404); Brisbane and its two events are all as they were before

### Requirement: SYNC-64.1 Requests that create a group or upload carry no query

IF the URL of a request that creates a group or uploads carries a query, THEN the API SHALL refuse it with the reason invalid body, and neither create the group nor store the events. This is invalid body for its form (SYNC-60.3), so when a phone that is not a member phone sends it, the reason is also invalid body. So a name cannot be put in the URL either.

#### Scenario: a query when creating a group

- **WHEN** Brisbane has not been created yet, and Taylor's phone sends `PUT /groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8?name=Brisbane`, the same path with `?x` added, or with `?after=0` added, each with no body
- **THEN** each is refused with the reason invalid body (400); no group is created; sent again afterwards without a query, it is created

#### Scenario: a query when a member phone creates again

- **WHEN** Taylor's phone is a member phone of Brisbane, and sends `PUT /groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8?name=Brisbane`
- **THEN** it is refused with the reason invalid body, and the group is unchanged

#### Scenario: a query when uploading

- **WHEN** Taylor's phone sends `POST /groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8/events?after=0`, the same path with `?epoch=1` added, or with `?x` added, each with the body that uploads event A
- **THEN** each is refused with the reason invalid body, and A is not stored; sent again afterwards without a query, A is stored, with sequence number 1

#### Scenario: a phone that is not a member phone

- **WHEN** Casey's phone is not a member phone of Brisbane, and sends `PUT /groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8?x`, and a `POST /groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8/events?x` carrying an upload's body
- **THEN** the two requests are each refused with the reason invalid body, not with the reason not a member

### Requirement: SYNC-134.3 The cleanup deletes the events every member phone has

WHEN the cleanup runs, the API SHALL delete in each group the events every member phone has, that is, the events whose sequence number is no greater than the cursor of the progress of any member phone of this group; as long as one member phone has no progress yet, this rule deletes none in this group. When a move that a phone has approved and that has neither finished nor expired (sharing's SHARING-368.1, SHARING-313.2) lists this group, the cursor of its item also counts as a member phone's progress: after finishing the move, the new phone continues downloading from there (sharing's SHARING-314.2), so the events with a sequence number greater than it stay; finished moves, expired moves and moves no phone has approved yet do not count. What is looked at is the progress the API records at the moment of the cleanup, that is, the cursor each phone's latest download carried (SYNC-58.1), not the page it has got: only after the phone stores a page and downloads again do that page's events count as ones it has. When there is nothing to delete, the cleanup changes nothing.

#### Scenario: the two phones both have them

- **WHEN** Taylor's phone uploaded A, B and C, and the two phones each downloaded from cursor 3; the cleanup runs
- **THEN** the three events are all deleted: their content cannot be found in the database; the two phones downloading from cursor 3 still get a page with no events, and downloading from cursors 0, 1 and 2 gets the answer that a snapshot is needed

#### Scenario: deletes only up to the slowest one

- **WHEN** Brisbane has five events, Taylor's phone's progress is cursor 5, and Casey's phone's progress is cursor 2; the cleanup runs
- **THEN** the events with sequence numbers 1 and 2 are deleted; Casey's phone downloading from cursor 2 gets the events with sequence numbers 3, 4 and 5, exactly the same as before the cleanup

#### Scenario: getting a page does not yet count as having them

- **WHEN** Brisbane has three events, and the two phones each download from cursor 0, each getting these three events; the cleanup runs; afterwards the two phones each download from cursor 3, then the cleanup runs again
- **THEN** the first cleanup deletes none; the second deletes all three

#### Scenario: events it uploaded itself

- **WHEN** Taylor's phone uploads A after downloading from cursor 0; Casey's phone's progress is cursor 1; the cleanup runs
- **THEN** A is still there: uploading does not change progress, and Taylor's phone's progress is still cursor 0

#### Scenario: a member phone with no progress yet

- **WHEN** Brisbane has three events, Taylor's phone's progress is cursor 3, and Casey's phone has never downloaded; the cleanup runs
- **THEN** none is deleted

#### Scenario: a group with only one member phone

- **WHEN** Brisbane's only member phone is Taylor's phone, which uploaded A and B, then downloaded from cursor 2; the cleanup runs
- **THEN** A and B are each deleted

#### Scenario: the progress goes down

- **WHEN** Brisbane has five events, and each of the two phones' progress is cursor 5; afterwards Taylor's phone downloads from cursor 2; the cleanup runs
- **THEN** only the events with sequence numbers 1 and 2 are deleted; Taylor's phone downloading from cursor 2 still gets the events with sequence numbers 3, 4 and 5

#### Scenario: each group counts its own

- **WHEN** Taylor's phone also created Tokyo, and Brisbane and Tokyo each have two events; each of the two phones' progress in Brisbane is cursor 2, and Taylor's phone's progress in Tokyo is cursor 0; the cleanup runs
- **THEN** Brisbane's two events are deleted, and Tokyo's two are still there

#### Scenario: cleanup again

- **WHEN** after the cleanup deleted Brisbane's events, the cleanup runs again two times, using the same time
- **THEN** the database is exactly the same as after the first cleanup

#### Scenario: a move approved and not yet finished

- **WHEN** Brisbane has five events, and each of the two phones' progress is cursor 5; a new phone starts a move at T, Casey's phone approves it at T, and the cursor it lists for Brisbane is 2; cleanup at T+1,000
- **THEN** only the events with sequence numbers 1 and 2 are deleted

#### Scenario: after the move finishes, the new phone's progress counts

- **WHEN** next, that new phone finishes that move, carrying one event, whose sequence number is 6; the new phone downloads from cursor 2, getting the events with sequence numbers 3 to 6, then downloads from cursor 5; the cleanup runs
- **THEN** the events with sequence numbers 1 to 5 are all deleted, and the one with sequence number 6 is still there

#### Scenario: an expired move does not count

- **WHEN** Brisbane has five events, and each of the two phones' progress is cursor 5; a new phone starts a move at T, Casey's phone approves it at T, and the cursor it lists for Brisbane is 2; cleanup at T+3,599,999, and cleanup again at T+3,600,000
- **THEN** the first time, only the events with sequence numbers 1 and 2 are deleted; the second time, all five are deleted

### Requirement: SYNC-135.1 The cleanup deletes the events received more than 30 days ago

WHEN the cleanup runs, the API SHALL delete in each group the events whose received time is earlier than the API's time the cleanup uses by more than 2,592,000,000 milliseconds (30 days), together with this group's events whose sequence number is smaller than that of any one of them, whether or not the member phones have them; an event received exactly 2,592,000,000 milliseconds before is not deleted because of this rule. This rule and SYNC-134.3 each work out which sequence number to delete up to, and the cleanup deletes up to the greater one.

#### Scenario: no phone has got them

- **WHEN** Taylor's phone uploaded A and B at T, and no phone has downloaded; cleanup at T+2,592,000,001
- **THEN** A and B are each deleted, and their content cannot be found in the database

#### Scenario: exactly 30 days

- **WHEN** with the same A and B, cleanup at T+2,592,000,000
- **THEN** they are still there

#### Scenario: deletes only those received more than 30 days ago

- **WHEN** A is uploaded at T, B at T+D and C at T+2D, and no phone has downloaded; cleanup at T+31D
- **THEN** only A is deleted: B was received exactly 30 days before, and is still there

#### Scenario: those with smaller sequence numbers are deleted with it

- **WHEN** A is uploaded when the API's time is T+5,000, with sequence number 1; B is uploaded when the API's time is T, with sequence number 2; cleanup at T+2,592,000,001
- **THEN** the two are deleted: B is more than 30 days old; A is still 4,999 milliseconds short, but its sequence number is smaller than B's

#### Scenario: a phone that has fallen behind

- **WHEN** Brisbane has three events, Taylor's phone's progress is cursor 3, and Casey's phone's progress is cursor 1; cleanup at T+2,592,000,001
- **THEN** all three are deleted; Casey's phone downloading from cursor 1 gets the answer that a snapshot is needed

#### Scenario: two rules, deleting up to the greater sequence number

- **WHEN** A is uploaded at T, and B, C, D and E at T+2D; cleanup at T+31D, the progress of each of the two phones before the cleanup being cursor 3, or each being cursor 0
- **THEN** when each progress is cursor 3, the events with sequence numbers 1, 2 and 3 are deleted, and 4 and 5 are still there; when each progress is cursor 0, only A is deleted

### Requirement: SYNC-136.2 Answers that a snapshot is needed when the cursor is less than the sequence number the group is cleared to

IF the cursor a member phone's download carries is less than the sequence number this group is cleared to, and the request is not refused by SYNC-59.1 and is not a case for answering to continue from here as SYNC-171.1 says, THEN the API SHALL answer that a snapshot is needed, returning no page, not even a page with no events: the status code is 410, the body passes SYNC-137.1's judging, and the response carries `Cache-Control: no-store`; and record this phone's progress in this group, as for getting a page, as the cursor the request carries and the API's time then (SYNC-58.1), so the events still stored after this cursor are not deleted for every phone having them (SYNC-134.3). A cursor equal to the sequence number the group is cleared to is not this case: a page is returned as SYNC-57.3 says, a page with no events if there are no events after it.

#### Scenario: a phone that has fallen behind

- **WHEN** Brisbane's five events were all deleted in the cleanup at T+2,592,000,001; Casey's phone sends `GET /groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8/events?after=2`
- **THEN** the API answers that a snapshot is needed (410), with the body `{"error":"snapshot-needed"}` and the header `Cache-Control: no-store`; it is not a page with no events

#### Scenario: around the sequence number the group is cleared to

- **WHEN** Brisbane has five events, and the sequence number it is cleared to is 3; Taylor's phone downloads from cursors 0, 1, 2, 3, 4, 5 and 6
- **THEN** cursors 0, 1 and 2 get the answer that a snapshot is needed; cursor 3 gets the events with sequence numbers 4 and 5, cursor 4 gets the event with sequence number 5, and cursor 5 gets a page with no events; cursor 6 is refused with the reason invalid body (SYNC-59.1)

#### Scenario: a group whose events are all deleted

- **WHEN** Brisbane's five events are all deleted; Taylor's phone downloads from cursor 5 and from cursor 4
- **THEN** cursor 5 gets a page with no events; cursor 4 gets the answer that a snapshot is needed

#### Scenario: asking again

- **WHEN** Brisbane's five events are all deleted, and Casey's phone downloads from cursor 2 three times
- **THEN** each of the three times gets the answer that a snapshot is needed

#### Scenario: recording the progress

- **WHEN** Brisbane has five events, the two phones each download from cursor 5, and the cleanup deletes these five events; Taylor's phone then uploads F and G, with sequence numbers 6 and 7, and the two phones each download from cursor 7 at T+2,000; afterwards Casey's phone downloads from cursor 2 at T+9,000
- **THEN** it gets the answer that a snapshot is needed; in the database, Casey's phone's progress in Brisbane is cursor 2 and time 1794983529000, no longer cursor 7

#### Scenario: the later events are kept for it

- **WHEN** next, the cleanup runs
- **THEN** F and G are still there: Casey's phone's progress is cursor 2, so they do not count as every phone having them; Casey's phone downloading from cursor 5 gets F and G

#### Scenario: a phone that is not a member phone

- **WHEN** Brisbane's events are all deleted, and Tokyo has not been created yet; another phone, registered and not a member phone, downloads Brisbane and Tokyo from cursor 0
- **THEN** the two requests are each refused with the reason not a member (SYNC-49.3), and get exactly the same responses

#### Scenario: a malformed download

- **WHEN** Brisbane's five events are all deleted, and Casey's phone's progress is cursor 5; its download has the query `after=01`, or no query
- **THEN** each is refused with the reason invalid body; its progress is still cursor 5

### Requirement: SYNC-137.1 Judging the answer that a snapshot is needed

The domain package SHALL judge whether a value is the body of the answer that a snapshot is needed: a value is one only when it has exactly one item, the reason, and the reason is `snapshot-needed`; the status code of this answer is 410. It is not a refusal of the event API, nor a page: SYNC-62.3's judging accepts it as neither.

#### Scenario: is the answer that a snapshot is needed

- **WHEN** the value is `{"error":"snapshot-needed"}`
- **THEN** it is one; its status code is 410

#### Scenario: not the answer that a snapshot is needed

- **WHEN** the value carries an extra item, such as the sequence number the group is cleared to, a cursor or a group ID; the reason is `Snapshot-Needed`, `snapshot-needed ` with one extra space at the end, `not-a-member`, `group-full`, `request`, or not text; there is no reason; or the value is an empty object, null, the text `snapshot-needed`, an array or a number
- **THEN** none is one

#### Scenario: not a refusal, nor a page

- **WHEN** `{"error":"snapshot-needed"}` is given to the judging of the event API's refusals and the judging of a page (SYNC-62.3)
- **THEN** it is neither

### Requirement: SYNC-138.1 The cleanup frees a group's space, and sequence numbers are not given again

WHEN the cleanup deletes a group's events, the API SHALL no longer count their sizes in the size of the events the group stores, so later uploads count only the events still stored when working out the space as SYNC-56.1 says; the group's latest sequence number does not change, events uploaded later take sequence numbers following it, and the sequence numbers of deleted events are not given to other events.

#### Scenario: a full group clears space

- **WHEN** Brisbane's only member phone is Taylor's phone, and it stores 160 events of 65,536 bytes, exactly 10,485,760 bytes; uploading one more event of 41 bytes is refused with the reason group full; Taylor's phone downloads from cursor 2, and the cleanup runs; afterwards it sends three upload requests, in order: three events of 65,536 bytes; two events of 65,536 bytes; one event of 41 bytes
- **THEN** the cleanup deletes the events with sequence numbers 1 and 2, freeing 131,072 bytes: the first request is refused with the reason group full; the second is stored, with sequence numbers 161 and 162, and the group again stores exactly 10,485,760 bytes; the third is refused with the reason group full

#### Scenario: sequence numbers continue

- **WHEN** Brisbane's three events are all deleted, and Taylor's phone uploads D
- **THEN** D's sequence number is 4; downloading from cursor 3 gets D

### Requirement: SYNC-139.1 An event the cleanup deleted is a new event when uploaded again

WHEN an upload request has the event ID of an event the cleanup has already deleted, the API SHALL treat it as an event this group does not have yet: give it the group's next sequence number as SYNC-50.1 says, store this time's content, record the uploader's device ID, the key epoch and the received time of this upload, and also check it as SYNC-55.1 and SYNC-56.1 say; the events the group still stores are still stored only once as SYNC-51.1 says. The API does not remember deleted events.

#### Scenario: uploaded again after being deleted

- **WHEN** A, uploaded by Taylor's phone at T, has sequence number 1 and was deleted by the cleanup; Casey's phone uploads with A's event ID and other content at T+5,000
- **THEN** the API answers with sequence number 2; downloading from cursor 1 gets it, carrying this time's content, Casey's phone's device ID and received time 1794983525000

#### Scenario: some deleted, some still there

- **WHEN** Brisbane has A, B and C, and the sequence number it is cleared to is 2; one request uploads C, A and D, in order
- **THEN** the sequence numbers answered are, in order, 3, 4 and 5

#### Scenario: the key epoch is checked as for a new event

- **WHEN** after A is deleted by the cleanup, Taylor's phone uploads A again under key epoch 2
- **THEN** it is refused with the reason key epoch, and the response says the group's current key epoch is 1

### Requirement: SYNC-140.1 The cleanup runs at the same time as requests

The API SHALL, when the cleanup runs at the same time as uploads and downloads, give each request an answer it would get if the cleanup had been done before it or started only after it: a download gets a page starting from the sequence number after the cursor, with no gap, or the answer that a snapshot is needed, never a page starting from a later sequence number, nor a page with no events when the events after the cursor are deleted; uploaded events get the group's next sequence numbers as usual, one after another; when several cleanups run at the same time, each event's size is subtracted from the size of the events the group stores only once.

#### Scenario: two cleanups, three downloading phones and one uploading phone

- **WHEN** Taylor's phone, Casey's phone and two other phones are all member phones of Brisbane, each sending its requests to an API of its own, the four APIs connected to the same real PostgreSQL, each with its own connection, as each request on Workers has; for 20 rounds in a row, in each round Taylor's phone first uploads five events, and then these run at the same time: the three other phones each download twelve times one after another, the cursor being the group's latest sequence number before this round's upload, and one in every three times being it plus 2; Taylor's phone uploads three more events; after the first download gets its answer, two cleanups start at the same time, each using a time 31 days later than these events' received time, starting 1 millisecond later each round than in the previous round, and starting from 0 again after reaching 3 milliseconds
- **THEN** each download gets either the answer that a snapshot is needed or a page starting from the sequence number after its cursor, with no gap; none gets a page with no events, and the two kinds of answer both occur; the eight events of each round get the group's next eight sequence numbers in order; after the 20 rounds, the cleanup runs again, and Taylor's phone can still upload events of exactly 10,485,760 bytes, and one more event of 41 bytes is refused with the reason group full

### Requirement: SYNC-141.6 The cleanup does not remove phones without a handover, nor change anything else of the group

The API SHALL make the cleanup delete only what SYNC-134.3, SYNC-135.1, SYNC-142.1 to SYNC-144.1, SYNC-147.1, SYNC-148.1, SYNC-151.1, SYNC-321.2, SYNC-322.2 and SYNC-379.1 say, and treat as having left only the phones SYNC-152.1 says: apart from what that requirement says, registered devices and their public keys, groups and their member phones, the records of phones taken over and of phones replaced by moving to a new phone, key epochs, whether a group needs a key rotation, groups' latest sequence numbers and each member phone's progress do not change because of the cleanup, however long a phone has not synced; so a member phone for which the API stores no handover, that is, the phone that created the group, a phone that downloaded events and a phone that finished a move, is still a member phone after not syncing for a long time, the requests it signs pass the checks as usual, and it can upload as usual.

#### Scenario: a phone that has not synced for a year

- **WHEN** Casey's phone sends no more requests after downloading from cursor 0 at T; Taylor's phone uploads A at T+364D; cleanup at T+365D; afterwards Casey's phone uploads B, then downloads from cursor 0
- **THEN** after the cleanup, Casey's phone's public key is still in the database, and its progress in Brisbane is still cursor 0 and time T; B is stored, with sequence number 2; the download gets A and B

#### Scenario: the record of a phone replaced by moving to a new phone

- **WHEN** a new phone finished Casey's phone's move at T; cleanup at T+365D; afterwards Casey's phone downloads Brisbane from cursor 0
- **THEN** it is refused with the reason not a member, the response still having `x-replaced: transfer`; Brisbane still needs a key rotation

#### Scenario: the group's key epoch and sequence numbers

- **WHEN** Brisbane's three events were all deleted in the cleanup at T+31D; afterwards Taylor's phone uploads an event under key epoch 2, then uploads it under key epoch 1
- **THEN** the former is refused with the reason key epoch, and the response says the group's current key epoch is 1; the latter is stored, with sequence number 4

### Requirement: SYNC-142.1 The cleanup deletes the cards of expired invites

WHEN the cleanup runs, the API SHALL delete the card and the card's cursor of every invite that has expired, that is, every invite whose expiry time is no later than the API's time the cleanup uses (sharing); the invite's code, group, times and whether it was revoked all stay, so its code is still one the API has seen, and cannot be used again (SHARING-80.1). Invites that have not expired do not change.

#### Scenario: an expired invite

- **WHEN** Taylor's phone created Brisbane's invite with code A and card X at T, its expiry time being T+604,800,000; cleanup at T+604,799,999, and cleanup again at T+604,800,000
- **THEN** after the first cleanup, card X can still be found in the database; after the second, it cannot be found, whether as raw bytes, hexadecimal or Base64

#### Scenario: the code still cannot be used again

- **WHEN** next, with the API's time at T+604,800,000, Taylor's phone creates an invite with code A, then creates an invite with code B
- **THEN** the former is refused with the reason no such invite; the latter is created

#### Scenario: an invite that has not expired

- **WHEN** Brisbane has an invite created at T with code A and card X, and Tokyo, which Casey's phone created, has an invite created at T+3D with code B and card Y; cleanup at T+7D; with the API's time at T+7D, Taylor's phone reads code B
- **THEN** card X cannot be found in the database; reading code B gets card Y, with the expiry time still T+10D

### Requirement: SYNC-151.1 The cleanup deletes the join requests of expired invites

WHEN the cleanup runs, the API SHALL delete every join request under every invite that has expired (sharing's SHARING-112.1), that is, every invite whose expiry time is no later than the API's time the cleanup uses, whether or not its card is still there; the content of a deleted request does not stay in the database. The requests of invites that have not expired do not change.

#### Scenario: the requests of an expired invite

- **WHEN** Taylor's phone created Brisbane's invite with code A at T, its expiry time being T+604,800,000; Casey's phone at T and another phone at T+1D sent requests P and Q, respectively, under code A; cleanup at T+604,799,999, and cleanup again at T+604,800,000
- **THEN** after the first cleanup, P and Q can still be found in the database; after the second, neither can be found, whether as raw bytes, hexadecimal or Base64

#### Scenario: the requests of an invite that has not expired

- **WHEN** Brisbane has an invite created at T with code A, under which Casey's phone sent request P; Tokyo, which Casey's phone created, has an invite created at T+3D with code B, under which Taylor's phone sent request Q; cleanup at T+7D
- **THEN** P cannot be found in the database, and Q can still be found

#### Scenario: the group created a new invite after the expiry

- **WHEN** the invite with code A was created at T, and Casey's phone sent request P under it; at T+604,800,000, Taylor's phone creates Brisbane's invite with code B, and Casey's phone sends request Q under code B; cleanup at T+604,800,000
- **THEN** P cannot be found in the database, and Q can still be found

### Requirement: SYNC-152.1 The cleanup treats a phone that was approved but has downloaded no events for more than 30 days as having left

WHEN the cleanup runs, the API SHALL make every member phone that meets these two conditions no longer a member phone of that group, doing what it does when that phone itself sends the leave request (sharing's SHARING-254.1, SHARING-255.1): the API still keeps its handover in this group, that is, after it was approved or approved to take over, it has not yet downloaded this group's events and got a page (sharing's SHARING-185.1); and the time of its progress in this group is earlier than the API's time at the moment of the cleanup by more than 2,592,000,000 milliseconds (30 days), exactly 30 days not counting. The time of its progress is the time it was approved (sharing's SHARING-173.2), and, once a later download of it gets the answer that a snapshot is needed or the answer to continue from here, the API's time then (SYNC-136.2, SYNC-171.1); asking for the result and asking whether there is a snapshot do not change it. As with leaving: its progress, whether it is waiting for a snapshot, the snapshot for it, the key boxes for it and its handover are no longer kept; when the group has other member phones, the group is recorded as needing a key rotation, and the key epoch does not change; when it is the group's last member phone, the group is deleted. After that it is treated as a phone that has left (sharing's SHARING-257.1): each of its requests to this group is refused with the reason not a member, the response not carrying `x-replaced`; its device identity and its being a member phone of other groups do not change; it can send a request again with a new invite. The cleanup does this first, and then works out the events every member phone has (SYNC-134.3), so this same cleanup no longer counts its progress; a move it approved that has not finished becomes stale from then on (sharing's SHARING-313.2), and that move's cursor is still counted as SYNC-134.3 says until the move expires. When its download and the cleanup arrive together, the result is the one there would be if the cleanup had been done before that download or started only after it: it gets a page and is still a member phone, or it is no longer a member phone and the download is refused. Member phones whose handover the API does not keep are not removed because of this (SYNC-141.6).

#### Scenario: more than 30 days

- **WHEN** Taylor's phone approves Casey at T, and Casey's phone sends no request after that; cleanup at T+2,592,000,000, then at T+2,592,000,001; after that, the API's time is T+2,592,000,001
- **THEN** after the first, Casey's phone is still a member phone of Brisbane, and asking for the result of code A still gets that it is approved; after the second it is not: B and K cannot be found in the database, whether as raw bytes, hexadecimal or Base64; its download of Brisbane is refused with the reason not a member, the response without `x-replaced`; its asking for the result of code A is refused with the reason no such invite; Taylor's phone uploading an event is refused with the reason key rotation needed, and the only member phone the response lists is Taylor's phone itself

#### Scenario: the snapshot and the key box for it

- **WHEN** Dana's phone is also a member phone of Brisbane; Taylor's phone approves Casey at T; at the API's time T+10D, Taylor's phone uploads the complete snapshot S2 for Casey's phone, then removes Dana, the key rotation request carrying the box BC for Casey's phone and the box BT for Taylor's phone itself; cleanup at T+30D+1
- **THEN** neither any chunk of S2 nor BC can be found in the database; there is still exactly one copy of BT

#### Scenario: downloaded later, getting the answer that a snapshot is needed

- **WHEN** Brisbane has event A, and the sequence number S covers is 1; Taylor's phone approves Casey with cursor 1 at T, then downloads to cursor 2; the cleanup runs, and A is deleted; at the API's time T+20D, Casey's phone downloads from cursor 0 and gets the answer that a snapshot is needed; cleanup at T+30D+1, and S is deleted; at the API's time T+40D, Casey's phone asks whether there is a snapshot and is refused with the reason no snapshot; cleanup at T+50D, then at T+50D+1
- **THEN** of the three cleanups, after each of the first two, Casey's phone asking for the result of code A gets that it is approved; after the third, its download of Brisbane is refused with the reason not a member

#### Scenario: a phone that has downloaded events

- **WHEN** Taylor's phone approves Casey at T; Casey's phone downloads Brisbane from cursor 0 at T, gets a page, and sends no more requests after that; cleanup at T+365D; after that, at the API's time T+365D, Casey's phone downloads Brisbane from cursor 1, and Taylor's phone uploads an event
- **THEN** the download gets a page with no events; the uploaded event is stored, with sequence number 2

#### Scenario: a phone approved to take over

- **WHEN** Dana's phone is also a member phone of Brisbane; at T, Taylor's phone approves Casey's phone taking over Dana's phone; cleanup at T+30D+1; after that, Casey's phone and Dana's phone each download Brisbane from cursor 0
- **THEN** each is refused with the reason not a member; the response Casey's phone gets has no `x-replaced`, and the one Dana's phone gets still has `x-replaced: takeover`

#### Scenario: the last member phone

- **WHEN** Taylor's phone approves Casey at T, then leaves Brisbane; cleanup at T+30D+1; after that, at the API's time T+30D+1, another registered phone creates Brisbane, uploads an event, then creates an invite with code A
- **THEN** after the cleanup, E and B cannot be found in the database; the group is created, that event's sequence number is 1, and the key epoch is 1; creating the invite is refused with the reason no such invite

#### Scenario: this same cleanup does not count its progress

- **WHEN** Taylor's phone approves Casey at T; at the API's time T+10D, Taylor's phone uploads event F, then downloads to cursor 2; cleanup at T+30D+1
- **THEN** E and F are deleted

#### Scenario: its first download and the cleanup arrive together

- **WHEN** for 3 rounds in a row, each round has 8 groups, each created by one phone, each with another phone that this phone approved and that has not downloaded yet; those of round r are approved at T+rD, r starting from 0; each approved phone sends its requests to an API of its own, the eight APIs connected to the same real PostgreSQL, each with its own connection, as each request on Workers has; in each round, at the API's time T+rD+30D+1, these happen at the same time: each approved phone of this round downloads its own group three times one after another, starting from cursor 0, and on getting a page continuing from that page's last sequence number; the first starts at once, the second to the seventh each start a few milliseconds later than the one before, and the eighth starts only after a cleanup is done; after the first gets its first answer, two cleanups start with T+rD+30D+1, the second 2 milliseconds later
- **THEN** the two cleanups are both done; the three downloads of each phone either all get a page or are all refused with the reason not a member, with no other answer; for a phone whose downloads all get a page, the first page is exactly the event the request approving it carried, and it is still a member phone, and still is after the cleanup runs again at T+365D; a phone whose downloads are all refused is no longer a member phone; there are at least 3 phones of each of the two kinds

#### Scenario: it is in another group

- **WHEN** Casey's phone created Tokyo; Taylor's phone approves Casey at T; cleanup at T+30D+1; after that, Casey's phone downloads Tokyo from cursor 0
- **THEN** it gets a page; Casey's phone's public key is still in the database

### Requirement: SYNC-143.1 The cleanup deletes request records no longer needed

WHEN the cleanup runs, the API SHALL delete, among the records sharing keeps for requests that passed the checks, those whose time of passing the checks is earlier than the API's time the cleanup uses by more than 600,000 milliseconds, that is, those requests' nonces and times (SHARING-42.2); those that passed the checks exactly 600,000 milliseconds earlier and those that passed them more recently are all kept. 600,000 milliseconds is two times how far a request time may be from the API's time (SHARING-35.1); a deleted record can no longer make any request be treated as replayed, and does not count toward the request count either, so the results of the replayed and too many requests checks (SHARING-36.1, SHARING-37.1) do not differ because of the cleanup.

#### Scenario: more than 600,000 milliseconds

- **WHEN** at the API's time T, Taylor's phone sends two signed `GET /no-such-route`, one with request time T and one with T-300,000, and each passes the checks; cleanup at T+600,000, then at T+600,001
- **THEN** after the first cleanup, the nonces of the two requests can still be found in the database: what counts is the time they passed the checks, not the request time; after the second, neither can be found

#### Scenario: a request that would still be treated as replayed

- **WHEN** at the API's time T, Taylor's phone sends a request whose request time is T+300,000, and it passes the checks; cleanup at T+600,000; at the API's time T+600,000, the same request is sent again as it is
- **THEN** it is refused with the reason replayed

#### Scenario: sent again as it is after the record is deleted

- **WHEN** next, cleanup at T+600,001; at the API's time T+600,001, the same request is sent again as it is
- **THEN** it is refused with the reason clock: its request time is already more than 300,000 milliseconds from the API's time

#### Scenario: the request count

- **WHEN** 60 requests of Taylor's phone pass the checks at T; cleanup at T+59,999; at the API's time T+59,999, it sends one more request
- **THEN** it is refused with the reason too many requests, saying to wait 1 millisecond

### Requirement: SYNC-144.1 The cleanup deletes registration records no longer needed

WHEN the cleanup runs, the API SHALL delete the registration record of each device whose registration is already a full 3,600,000 milliseconds old, that is, the keyed hash of its IP when it registered and the time it registered (SHARING-42.2); the device ID and public key are kept. Registration records of registrations fewer than 3,600,000 milliseconds old are kept, so the result of the too many registrations check (SHARING-41.1) does not differ because of the cleanup.

#### Scenario: a registration a full hour old

- **WHEN** Casey's phone registers from `203.0.113.7` at T; cleanup at T+3,599,999, then at T+3,600,000
- **THEN** after the first cleanup, the keyed hash of `203.0.113.7` can still be found in the database; after the second it cannot; Casey's phone's device ID and public key are still there, and a `GET /no-such-route` it signs passes the checks

#### Scenario: registrations within an hour still count

- **WHEN** `198.51.100.20` registered 30 new devices at T; cleanup at T+3,599,999; at the API's time T+3,599,999, the same IP registers one more new device
- **THEN** it is refused with the reason too many registrations

#### Scenario: registering again after the registration record is deleted

- **WHEN** after Casey's phone's registration record is deleted, it registers again at T+3,600,000 with the same public key
- **THEN** the API answers that it is registered; it is not a new device, and the keyed hash of `203.0.113.7` still cannot be found in the database

### Requirement: SYNC-379.1 The cleanup deletes group creation records a full 24 hours old

WHEN the cleanup runs, the API SHALL delete every group creation record (SYNC-378.1) whose recorded time is earlier than the API's time the cleanup uses by 86,400,000 milliseconds or longer; those fewer than 86,400,000 milliseconds old are all kept. A record a full 86,400,000 milliseconds old no longer counts toward the too many groups check, so the result of that check does not differ because of the cleanup.

#### Scenario: a full 24 hours

- **WHEN** Taylor's phone creates Tokyo at T+5,000 and leaves Tokyo at T+6,000, so Tokyo is deleted (sharing's SHARING-255.1); cleanup at T+86,404,999, then at T+86,405,000
- **THEN** after the first cleanup, the database still has the values that appeared only after Taylor's phone created Tokyo; after the second it no longer has them

#### Scenario: those within 24 hours still count

- **WHEN** Taylor's phone created five groups at T; cleanup at T+86,399,999; at the API's time T+86,399,999, it creates one more new group; next, cleanup at T+86,400,000, and at the API's time T+86,400,000, it sends that request again with the same group ID
- **THEN** the earlier one is refused with the reason too many groups, saying to wait 1 millisecond; the later one is created

### Requirement: SYNC-147.1 The cleanup deletes snapshots that do not connect to the events

WHEN the cleanup runs, the API SHALL delete, in each group, every snapshot whose covered sequence number is less than the sequence number this group is cleared to, with every chunk of it, whether it is complete or not and whichever phone it is for: after the recipient phone imports it, it would continue downloading from the covered sequence number and get the answer that a snapshot is needed (SYNC-136.2), so this snapshot is of no use any more. What counts is the sequence number the group is cleared to after this cleanup has deleted the events, so the cleanup that makes a snapshot stop connecting deletes it. A snapshot whose covered sequence number is equal to or greater than the sequence number the group is cleared to is not deleted because of this rule.

#### Scenario: before and after the covered sequence number

- **WHEN** Brisbane has five events; Taylor's phone uploads three snapshots, each for a registered phone that is not yet a member phone, covering sequence numbers 2, 3 and 5 respectively; Taylor's phone and Casey's phone each download from cursor 3; the cleanup runs
- **THEN** the sequence number Brisbane is cleared to is 3; the one covering sequence number 2 is deleted, and the other two are still there. The three recipient phones then become member phones: the first, asking whether there is a snapshot, is refused with the reason no snapshot, and so is downloading the zeroth chunk with that snapshot's snapshot ID; the other two each get their own snapshot when they ask, and every chunk they download is exactly the same as the one uploaded

#### Scenario: a snapshot not yet complete

- **WHEN** Brisbane has five events, and the two phones each download from cursor 3; after that, Taylor's phone has uploaded only S's zeroth chunk, the sequence number S covers being 2; the cleanup runs; Taylor's phone then uploads S's first chunk
- **THEN** S is deleted; the first chunk is refused with the reason no snapshot (SYNC-104.1)

#### Scenario: the 30-day rule makes it stop connecting

- **WHEN** Brisbane has five events, which no phone has downloaded; Taylor's phone uploads S at T+29D, covering sequence number 3; cleanup at T+2,592,000,000, then at T+2,592,000,001
- **THEN** after the first cleanup, the five events and S are all still there; the second cleanup deletes the five events, and the same cleanup also deletes S: Casey's phone, asking whether there is a snapshot, is refused with the reason no snapshot

#### Scenario: a snapshot uploaded only after the cleanup

- **WHEN** Brisbane's five events are all deleted; after that, Taylor's phone uploads S, covering sequence number 3; then the cleanup runs
- **THEN** S's three chunks each get the answer that it is stored; after the cleanup, S is deleted

#### Scenario: each group on its own

- **WHEN** Taylor's phone also created Tokyo, and Casey's phone is also a member phone of it; Brisbane and Tokyo each have two events, and the two phones each download from cursor 2 in Brisbane and have not downloaded in Tokyo; after that, Taylor's phone uploads in each of the two groups a snapshot for Casey's phone, each covering sequence number 1; the cleanup runs
- **THEN** the one in Brisbane is deleted; the one in Tokyo is still there, and Casey's phone gets it when it asks in Tokyo

### Requirement: SYNC-148.1 The cleanup deletes snapshots started more than 30 days ago

WHEN the cleanup runs, the API SHALL delete every snapshot whose start time is earlier than the API's time the cleanup uses by more than 2,592,000,000 milliseconds (30 days), with every chunk of it, whether it is complete or not and whether or not the recipient phone has downloaded its chunks; a snapshot started exactly 2,592,000,000 milliseconds earlier is not deleted because of this rule. A snapshot's start time is the API's time when the API started it (SYNC-101.1): neither the chunks stored after that nor a zeroth chunk arriving again (SYNC-102.1) change it, and the snapshot that replaces it has a start time of its own. A snapshot the cleanup deletes, whether because of this rule or SYNC-147.1, no longer has its chunks counted in the size of the snapshots the group stores (SYNC-107.1).

#### Scenario: more than 30 days

- **WHEN** Taylor's phone uploads S at T; cleanup at T+2,592,000,000, then at T+2,592,000,001
- **THEN** after the first cleanup S is still there, and Casey's phone gets it when it asks; after the second, S is deleted, and Casey's phone, asking whether there is a snapshot, is refused with the reason no snapshot

#### Scenario: counted from the moment it started

- **WHEN** Taylor's phone uploads S's zeroth chunk at T, uploads the first chunk and chunk 2 at T+5D, and uploads the zeroth chunk again with other content at T+6D; cleanup at T+2,592,000,000, then at T+2,592,000,001
- **THEN** the four uploads each get the answer that it is stored; after the first cleanup S is still there, and after the second S is deleted: it started at T

#### Scenario: the one that replaces it

- **WHEN** Taylor's phone uploads S at T and S2 at T+10D, S2 also being for Casey's phone; cleanup at T+2,592,000,001, at T+40D, and then at T+40D+1
- **THEN** after each of the first two cleanups, S2 is still there; after the third, S2 is deleted

#### Scenario: one not yet complete, and one downloaded

- **WHEN** at T, Taylor's phone has uploaded only S's zeroth chunk, has also uploaded S2 for itself, and has downloaded all three chunks of S2; cleanup at T+2,592,000,001
- **THEN** the two are both deleted

#### Scenario: each counted separately

- **WHEN** Taylor's phone uploads S at T; Casey's phone uploads S2 for Taylor's phone at T+D; Taylor's phone creates Tokyo, and uploads S3 of Tokyo for itself at T+D; cleanup at T+2,592,000,001
- **THEN** S is deleted; S2 and S3 are still there

#### Scenario: freeing up snapshot space

- **WHEN** another phone is also a member phone of Brisbane. Taylor's phone starts S for Casey's phone at T+60,000, 64 chunks in all, 16,777,175 bytes added up, and at T+180,000 uploads the zeroth chunk of S2 for itself, 41 bytes, at which point the snapshots Brisbane stores are exactly 16,777,216 bytes; it uploads the zeroth chunk of S3 for the other phone, 41 bytes; cleanup at T+60,000+2,592,000,001; it uploads S3's zeroth chunk again, this time 262,144 bytes
- **THEN** before the cleanup, that chunk is refused with the reason snapshots full; the cleanup deletes S, and S2 is still there; after the cleanup, that chunk is stored

### Requirement: SYNC-145.2 On Workers, Cron triggers the cleanup

WHEN Cloudflare triggers the Workers entry file on the Cron schedule, the API SHALL run the cleanup once with this environment's database and the API's time at that moment, that is, the time the entry file is called, not the time Cloudflare scheduled this trigger for; this trigger counts as ended only once the cleanup is done; when the cleanup is not done, this trigger ends with an error, so Cloudflare's log shows that it failed. Only the Workers entry file knows about Cron: the cleanup takes only the database and the time, and does exactly the same as when called directly on Node.

#### Scenario: a Cron trigger

- **WHEN** Brisbane has event A, received 31 days ago, and event B, received 29 days ago, with sequence numbers 1 and 2, which no phone has downloaded; the test calls the Workers entry file the way Cloudflare triggers Cron, the database it gives being the test's database, and the scheduled time two days ago
- **THEN** when the call ends, A has been deleted and B is still there: downloading from cursor 0 gets the answer that a snapshot is needed, and downloading from cursor 1 gets B. Counted from the scheduled time, A was received only 29 days before, and would not be deleted

#### Scenario: cannot connect to the database

- **WHEN** the same call, with a database given to it that cannot be connected to
- **THEN** the call ends with an error

### Requirement: SYNC-146.1 (manual) Staging and production run the cleanup once a day

WHILE the API is deployed to staging or production on Cloudflare Workers, the API SHALL have the cleanup triggered by Cron once a day.

#### Scenario: the Cron log after deploying

- **WHEN** staging's Worker has been deployed with the Cron settings for more than one day
- **THEN** on the Cloudflare dashboard, this Worker's log of Cron triggers has one in the past 24 hours, whose result is success; the same holds for production's Worker

### Requirement: SYNC-162.1 A page's response lists the member phones that need a snapshot

The API SHALL record, for each member phone in each group, whether it is waiting for a snapshot, and the last time it was recorded as waiting: when the API answers its download that a snapshot is needed or to continue from here (SYNC-136.2, SYNC-171.1), and when the API refuses its request asking whether there is a snapshot with the reason no snapshot (SYNC-108.2), it is recorded as waiting, with the API's time at that moment as the time; when the API returns it a page (SYNC-57.3), it is recorded as not waiting; other requests and the cleanup do not change it, nor does answering that there is a snapshot for it. The answer that there is no snapshot does not record progress (SYNC-58.1). WHEN the API returns a page, the API SHALL list in the response's header `x-snapshot-needed-by` the member phones of this group that need a snapshot at that moment, the value being their device IDs written as one line as SYNC-163.1 says. The member phones that need a snapshot are each member phone, other than the phone that sent the request, that meets these three conditions: the API records that it is waiting for a snapshot; the time it was recorded as waiting is not earlier than the API's time at that moment by more than 2,592,000,000 milliseconds (30 days), exactly 30 days still being listed; and this group stores no snapshot that connects for it, that is, a complete snapshot whose covered sequence number is no smaller than the sequence number the group is cleared to. They are listed by the time they were recorded as waiting, from earliest to latest, and, when the times are the same, by device ID in ascending order (the way SYNC-1.1 compares device IDs). When no member phone needs a snapshot, the response does not carry this header; the answer that a snapshot is needed, the answer to continue from here, refusals, and the responses of uploads and of the snapshot API do not carry it either.

#### Scenario: one phone waiting

- **WHEN** Brisbane's five events were all deleted in the cleanup at T+2,592,000,001; at the API's time T+31D, Casey's phone downloads from cursor 2, then Taylor's phone downloads from cursor 5
- **THEN** Casey's phone gets the answer that a snapshot is needed, the response without `x-snapshot-needed-by`; Taylor's phone gets a page with no events, the response's `x-snapshot-needed-by` being Casey's phone's device ID

#### Scenario: no phone waiting

- **WHEN** Brisbane has three events, and the two phones each download from cursor 0
- **THEN** neither of the two responses has `x-snapshot-needed-by`

#### Scenario: no longer listed after getting a page

- **WHEN** Casey's phone is waiting for a snapshot, and the sequence number Brisbane is cleared to is 5; Casey's phone downloads from cursor 5, then Taylor's phone downloads from cursor 5
- **THEN** Casey's phone gets a page with no events; Taylor's phone's response has no `x-snapshot-needed-by`

#### Scenario: a snapshot that connects

- **WHEN** Casey's phone is waiting for a snapshot, and the sequence number Brisbane is cleared to is 5; Taylor's phone uploads S for it, covering sequence number 5, downloading from cursor 5 once after each chunk it uploads
- **THEN** the responses to the first two downloads each list Casey's phone; at the third, S is complete, and the response has no `x-snapshot-needed-by`

#### Scenario: a snapshot that does not connect

- **WHEN** Casey's phone is waiting for a snapshot, and the sequence number Brisbane is cleared to is 5; Taylor's phone uploads S for it, covering sequence number 4, then downloads from cursor 5; after that, Casey's phone asks whether there is a snapshot and gets S, and Taylor's phone downloads again
- **THEN** the two responses each list Casey's phone: answering that there is a snapshot for it does not change that it is waiting

#### Scenario: more than 30 days

- **WHEN** Casey's phone downloads from cursor 2 at T+31D and gets the answer that a snapshot is needed; Taylor's phone downloads from cursor 5 at T+61D and at T+61D+1; Casey's phone downloads from cursor 2 again at T+61D+1, then Taylor's phone downloads again
- **THEN** of Taylor's phone's three responses, the first lists Casey's phone, the second has no `x-snapshot-needed-by`, and the third lists it again

#### Scenario: two phones waiting

- **WHEN** another phone is also a member phone of Brisbane, and the sequence number Brisbane is cleared to is 5; the other phone downloads from cursor 0 at T+31D, Casey's phone downloads from cursor 2 at T+31D+1,000, then Taylor's phone downloads from cursor 5
- **THEN** `x-snapshot-needed-by` is the device IDs of the other phone and Casey's phone, in that order, joined by one comma; when the two phones download at the same time, the smaller device ID comes first

#### Scenario: uploads, refused downloads and the cleanup do not change it

- **WHEN** Casey's phone is waiting for a snapshot; after that, it uploads an event, downloads from a cursor greater than the group's latest sequence number and is refused, then the cleanup runs once; Taylor's phone downloads
- **THEN** the response still lists Casey's phone

#### Scenario: each group on its own

- **WHEN** Casey's phone is waiting for a snapshot in Brisbane; Taylor's phone created Tokyo, and Casey's phone is also a member phone of it; Taylor's phone downloads Tokyo
- **THEN** the response has no `x-snapshot-needed-by`

#### Scenario: a member phone with no progress yet

- **WHEN** Brisbane's five events are all deleted, and Casey's phone has never downloaded; Taylor's phone downloads from cursor 5
- **THEN** the response has no `x-snapshot-needed-by`

#### Scenario: asking whether there is a snapshot, and being answered that there is none

- **WHEN** Brisbane has three events, no cleanup has run, and there is no snapshot; Casey's phone has never downloaded. Taylor's phone downloads from cursor 3, Casey's phone asks whether there is a snapshot, and Taylor's phone downloads again; after that, Casey's phone downloads from cursor 3, and Taylor's phone downloads again
- **THEN** when Casey's phone asks, it is refused with the reason no snapshot; of Taylor's phone's three responses, only the second has `x-snapshot-needed-by`, which is Casey's phone's device ID

#### Scenario: a phone answered that there is a snapshot does not count as waiting

- **WHEN** Brisbane has three events; Taylor's phone has uploaded S for Casey's phone, covering sequence number 3, and Casey's phone asks whether there is a snapshot. After that, Taylor's phone uploads the zeroth chunk of S2 for it, so S is replaced (SYNC-101.1), then downloads from cursor 3; Casey's phone asks again, and Taylor's phone downloads again
- **THEN** the first time Casey's phone asks, it gets S, and Taylor's phone's response has no `x-snapshot-needed-by`; the second time it asks, it is refused with the reason no snapshot, and Taylor's phone's response lists Casey's phone

#### Scenario: those asking whether there is a snapshot are also listed by the time they were recorded as waiting

- **WHEN** another phone is also a member phone of Brisbane, and Brisbane has no events and no snapshot; Casey's phone at T+1,000 and the other phone at T+2,000 each ask whether there is a snapshot. Taylor's phone downloads from cursor 0 at T+2,000, at T+30D+1,000 and at T+30D+1,001; Casey's phone asks again at T+30D+1,001, then Taylor's phone downloads again
- **THEN** the `x-snapshot-needed-by` of Taylor's phone's four responses: the first two are Casey's phone and the other phone, in that order; the third is only the other phone; the fourth is the other phone and Casey's phone, in that order

#### Scenario: the answer that there is no snapshot does not record progress

- **WHEN** Brisbane has three events; Casey's phone downloads from cursor 2 at T+1,000, and at T+2,000 asks whether there is a snapshot and is refused with the reason no snapshot
- **THEN** its progress in Brisbane in the database is still cursor 2 and time T+1,000

### Requirement: SYNC-163.1 The form of `x-snapshot-needed-by` and how it is read

The domain package SHALL write and read the value of the header `x-snapshot-needed-by`, the API and the mobile app using the same copy: when what is given is one or more lowercase version 4 UUIDs, all different from each other, what it writes is one line of them in the order given, joined by one comma, with no spaces, and when what is given is not that, it throws an error; when reading, when the value is such a line it reports these device IDs, in unchanged order, and when there is no such header or the value is in any other form, it reports none, not picking out the well-formed ones in it.

#### Scenario: one and several

- **WHEN** the value is `7c9e6679-7425-40de-944b-e07fc1f90ae7`; or `7c9e6679-7425-40de-944b-e07fc1f90ae7,4b1d7a52-6f0e-4c83-9a2b-5d3e8f7c1a90`
- **THEN** one device ID and two device IDs are reported, in unchanged order; giving these device IDs to be written gives exactly the original line

#### Scenario: no header

- **WHEN** the response does not have this header: the value is null or undefined
- **THEN** none is reported

#### Scenario: other forms

- **WHEN** the value is empty text; has a space after a comma; has an extra comma at the end; has two identical device IDs; has a device ID that is uppercase, version 1 or one character short; has one well-formed and the other malformed; is `none`; or is not text
- **THEN** none is reported in each case

#### Scenario: those that cannot be written

- **WHEN** what is given to be written is an empty list, two identical device IDs, or an uppercase device ID
- **THEN** an error is thrown in each case

### Requirement: SYNC-171.1 Answers to continue from here when no member phone can make a snapshot

IF the cursor a member phone's download carries is less than the sequence number this group is cleared to, the request is not refused by SYNC-59.1, and these three all hold: this group stores, for no member phone, a complete snapshot whose covered sequence number is greater than this cursor, one for the phone sending the request included; for every other member phone of this group, the API records that it is waiting for a snapshot (SYNC-162.1); and each of them either has no progress, or has progress whose cursor is no greater than this cursor (SYNC-58.1), THEN the API SHALL not answer that a snapshot is needed (SYNC-136.2), and answer to continue from here instead, returning no page: status code 410, a body that passes SYNC-172.1's judging and carries the sequence number this group is cleared to, and the response carrying `Cache-Control: no-store`; and, as with the answer that a snapshot is needed, record this phone's progress as the cursor the request carries and the API's time then (SYNC-58.1), and also record that it is waiting for a snapshot (SYNC-162.1). A group with only one member phone has no other member phone, so when that phone falls behind and the group has no such snapshot, this is the answer it gets. When these three all hold, none of the other member phones has got more events from the API than this phone: only this phone can make the snapshots they need, and none of them can make a snapshot that fills in the events this phone lacks. When any one of them does not hold, the API answers that a snapshot is needed as SYNC-136.2 says: a member phone that is not waiting for a snapshot, one that has never downloaded included, may have events this phone does not have; so may one whose progress's cursor is greater; such a snapshot the recipient phone may already have imported, and one for this phone should be imported first. A member phone that is waiting for a snapshot but has no progress is one that asked whether there is a snapshot and was answered that there is none (SYNC-108.2), but has never downloaded: what it holds can only come from a snapshot stored for it after that, and while that snapshot is still stored, the first condition does not hold. The three look at the group at one moment: the API checks them in the same database transaction in which it records this phone's progress and that it is waiting for a snapshot, so when other requests and the cleanup run at the same time (SYNC-140.1), the answer is not based on a state half before and half after.

#### Scenario: a group with only one member phone

- **WHEN** Brisbane has only Taylor's phone as a member phone, and its five events have all been deleted; Taylor's phone downloads from cursor 2, then from cursor 5
- **THEN** the former gets the answer to continue from here (410), whose body is `{"error":"continue","after":5}`, with `Cache-Control: no-store` in its headers and no `x-snapshot-needed-by`; the latter gets a page with no events

#### Scenario: the other phone is not waiting for a snapshot

- **WHEN** Brisbane's five events have all been deleted; Casey's phone has never downloaded, and Taylor's phone downloads from cursor 2; after that, Casey's phone downloads from cursor 5, and Taylor's phone downloads from cursor 2 again
- **THEN** each of the two times, Taylor's phone gets the answer that a snapshot is needed, not the answer to continue from here

#### Scenario: every phone is waiting, and the one with the greatest cursor continues

- **WHEN** Brisbane's five events have all been deleted; Casey's phone downloads from cursor 2, Taylor's phone downloads from cursor 3, and Casey's phone downloads from cursor 2 again
- **THEN** each of the two times, Casey's phone gets the answer that a snapshot is needed; Taylor's phone gets the answer to continue from here, carrying 5

#### Scenario: the same cursor

- **WHEN** Brisbane's five events have all been deleted; Casey's phone and Taylor's phone download from cursor 3, one after the other, then each downloads again
- **THEN** the first answer is that a snapshot is needed, as Taylor's phone is not waiting yet at that time; the three after it are all to continue from here, carrying 5

#### Scenario: after continuing

- **WHEN** Brisbane's five events have all been deleted, and Casey's phone has downloaded from cursor 2; Taylor's phone downloads from cursor 3, gets the answer to continue from here, then downloads from cursor 5; Casey's phone downloads from cursor 2 again
- **THEN** Taylor's phone gets a page with no events, whose response's `x-snapshot-needed-by` is Casey's phone's device ID; Casey's phone gets the answer that a snapshot is needed: Taylor's phone is no longer waiting

#### Scenario: three member phones

- **WHEN** another phone is also a member phone of Brisbane, and the five events have all been deleted; Casey's phone downloads from cursor 2, and Taylor's phone from cursor 3; that other phone downloads from cursor 1, and Taylor's phone downloads from cursor 3 again
- **THEN** Taylor's phone first gets the answer that a snapshot is needed, because that other phone is not waiting; that other phone gets the answer that a snapshot is needed; the second time, Taylor's phone gets the answer to continue from here

#### Scenario: a snapshot the group stores for another member phone

- **WHEN** Brisbane's five events have all been deleted, and Casey's phone has downloaded from cursor 2; Brisbane stores a complete snapshot for it, covering sequence number 4; Taylor's phone downloads from cursor 3, then from cursor 4. When only the zeroth chunk and chunk 1 of that snapshot have been uploaded, Taylor's phone downloads from cursor 3
- **THEN** with the complete one there, cursor 3 gets the answer that a snapshot is needed: Casey's phone may already have imported it; cursor 4 gets the answer to continue from here. The one not yet complete does not count, and cursor 3 gets the answer to continue from here

#### Scenario: a snapshot for itself is imported first

- **WHEN** Brisbane's five events have all been deleted, and Casey's phone has downloaded from cursor 2; Brisbane stores a complete snapshot for Taylor's phone, covering sequence number 4; Taylor's phone downloads from cursor 3, then from cursor 4
- **THEN** cursor 3 gets the answer that a snapshot is needed; cursor 4 gets the answer to continue from here, carrying 5

#### Scenario: a member phone waiting for a snapshot with no progress yet

- **WHEN** Brisbane's five events have all been deleted; Casey's phone has never downloaded, and it asked whether there is a snapshot and was answered that there is none; Taylor's phone downloads from cursor 3
- **THEN** the download gets the answer to continue from here

#### Scenario: recording the progress, and that it is waiting for a snapshot

- **WHEN** Brisbane has only Taylor's phone as a member phone, and its five events have all been deleted; Taylor's phone downloads from cursor 2 at T+31D+9,000. After that, Casey's phone becomes a member phone, and downloads from cursor 5 at T+31D+10,000
- **THEN** in the database, Taylor's phone's progress in Brisbane is cursor 2 and the time T+31D+9,000; the response to Casey's phone lists Taylor's phone

#### Scenario: events after the sequence number the group is cleared to

- **WHEN** Brisbane has only Taylor's phone as a member phone; Taylor's phone uploads three events at T, and two more at T+2D, with sequence numbers 4 and 5; the cleanup at T+2,592,000,001 deletes the first three, and the last two are still there. When the API's time is T+31D, Taylor's phone downloads from cursor 1, then from cursor 3
- **THEN** the former gets the answer to continue from here, carrying 3, the sequence number the group is cleared to, not the group's latest sequence number; the latter gets the events with sequence numbers 4 and 5

#### Scenario: a member phone that has not downloaded again for more than 30 days still counts as waiting

- **WHEN** Brisbane's five events have all been deleted; Casey's phone downloads from cursor 2 at T+31D, gets the answer that a snapshot is needed, and does not download again after that; Taylor's phone downloads from cursor 3 at T+61D+1, then from cursor 5
- **THEN** the former gets the answer to continue from here, carrying 5; the latter gets a page with no events, whose response has no `x-snapshot-needed-by`: Casey's phone is no longer listed (SYNC-162.1), and still counts as waiting for a snapshot

#### Scenario: refused requests

- **WHEN** Brisbane has only Taylor's phone as a member phone, and its five events have all been deleted; Taylor's phone downloads from cursor 6; another phone, registered and not a member phone, downloads from cursor 2
- **THEN** the former is refused with the reason invalid body (SYNC-59.1); the latter is refused with the reason not a member (SYNC-49.3)

#### Scenario: each group on its own

- **WHEN** Brisbane's five events have all been deleted, and Casey's phone is not waiting for a snapshot; Taylor's phone created Tokyo and is its only member phone, and Tokyo's two events have also been deleted; Taylor's phone downloads Tokyo from cursor 1, and Brisbane from cursor 2
- **THEN** Tokyo's answer is to continue from here, carrying 2; Brisbane's answer is that a snapshot is needed

### Requirement: SYNC-172.1 Judging the answer to continue from here

The domain package SHALL judge whether a value is the body of the answer to continue from here: a value is one only when it has exactly two items, the reason and the sequence number, the reason being `continue` and the sequence number an integer between 1 and 9,007,199,254,740,991; the status code of this answer is 410. It is not the answer that a snapshot is needed (SYNC-137.1), not a refusal of the event API, and not a page: neither SYNC-62.3's judging nor SYNC-137.1's accepts it, and this judging does not accept the answer that a snapshot is needed either.

#### Scenario: is the answer to continue from here

- **WHEN** the value is `{"error":"continue","after":5}`, or the sequence number is 1 or 9,007,199,254,740,991
- **THEN** it is one; its status code is 410

#### Scenario: not the answer to continue from here

- **WHEN** the value has no sequence number, or carries an extra item, for example a group ID; the sequence number is 0, -1, 1.5, 9,007,199,254,740,992, the text `5` or null; the reason is `Continue`, `continue ` with an extra space after it, `snapshot-needed`, or not text; or the value is an empty object, null, the text `continue`, an array or a number
- **THEN** none is one

#### Scenario: not the answer that a snapshot is needed, a refusal or a page

- **WHEN** `{"error":"continue","after":5}` is given to the judging of the answer that a snapshot is needed (SYNC-137.1), the judging of the event API's refusals and the judging of a page (SYNC-62.3); `{"error":"snapshot-needed"}` is given to this judging
- **THEN** none is one

### Requirement: SYNC-65.1 An event whose stamp's device ID is not the uploading device's is not applied

IF the device ID of an event's stamp and the device ID that uploaded it are not exactly the same text, THEN the domain package SHALL judge it not applied; the reason is the device. Only the event's own stamp is looked at: the version a unit is based on can be any device's. When there is no envelope, this rule is not checked.

#### Scenario: impersonating another device

- **WHEN** the event is uploaded with the device ID `phone-b`, and its stamp is `2000/0/phone-a`
- **THEN** it is not applied; the reason is the device

#### Scenario: its own device

- **WHEN** the event is uploaded with the device ID `phone-b`, and its stamp is `2000/0/phone-b`
- **THEN** it can be applied

#### Scenario: the form must be exactly the same

- **WHEN** the event is uploaded with the device ID `phone-b`, and its stamp's device ID is `Phone-B`, `phone-b2` or `phone-`
- **THEN** none is applied; the reason is the device

#### Scenario: the version it is based on is another device's

- **WHEN** an event uploaded with the device ID `phone-b` changes Dinner's title at `3000/0/phone-b`, and the version it is based on is `1000/0/phone-a`
- **THEN** it can be applied

#### Scenario: an event that permanently deletes

- **WHEN** the event that permanently deletes Dinner is uploaded with the device ID `phone-b`, and its stamp is `2000/0/phone-a`
- **THEN** it is not applied; the reason is the device

#### Scenario: a change not sent yet

- **WHEN** the phone judges its own change not sent yet, and there is no envelope
- **THEN** it can be applied

### Requirement: SYNC-66.1 A group key is an entry in the secure store

The mobile app SHALL treat the entry in the secure store named `group-key.<group ID>.<key epoch written in decimal>` as the group key of that shared ledger for that key epoch: its value is 64 lowercase hexadecimal characters, that is, 32 bytes; when there is no such entry, or its value is not written this way, this phone has no group key for that epoch.

#### Scenario: the key is there

- **WHEN** Taylor's phone's secure store has `group-key.<Brisbane's group ID>.1`, whose value is 64 lowercase hexadecimal characters; Taylor's phone adds Dinner, then syncs
- **THEN** the uploaded content can be decrypted with these 32 bytes (SYNC-67.1)

#### Scenario: a malformed value

- **WHEN** that entry's value is 62 hexadecimal characters, uppercase hexadecimal, or the text `not a key`
- **THEN** this phone has no group key for that epoch: it does not upload when syncing (SYNC-95.1)

#### Scenario: another shared ledger's key

- **WHEN** the secure store has only `group-key.<Tokyo's group ID>.1`, and Taylor's phone adds Dinner in Brisbane, then syncs
- **THEN** it does not upload, and Dinner's event is still waiting to upload

### Requirement: SYNC-67.1 Events are uploaded only after being encrypted with the group key

WHEN the mobile app uploads events, the mobile app SHALL make each event's content in the request this event's ciphertext (SHARING-1.1), and the request's key epoch this phone's key epoch in this shared ledger (SYNC-94.1): the key is the group key of that epoch of this shared ledger; the plaintext is the UTF-8 encoding of the event's content written as JSON (`JSON.stringify`, with no extra spaces); the nonce is 24 bytes that `expo-crypto`'s `getRandomValues` or `getRandomBytesAsync` gives, a new one for each encryption, also when the same event is uploaded again; the associated data is the bytes of five lines of ASCII text joined by newlines (`0x0a`), with no newline after the last line, which are, in order, `shared-expense/event/v1`, the group ID, the event ID, the device ID that uploads this request, that is, the device ID of this phone's device identity (sharing), and the key epoch written in decimal. An event's content leaves the phone only as ciphertext.

#### Scenario: another phone can decrypt it

- **WHEN** Taylor's phone adds Dinner, then syncs
- **THEN** the upload request's key epoch is 1; decrypting the content the API stores with the group key of Brisbane's key epoch 1 and the five lines of associated data `shared-expense/event/v1`, Brisbane's group ID, this event's event ID, A and `1` gives exactly the JSON of Dinner's event; the content's number of bytes is that JSON's number of bytes plus 41

#### Scenario: a repayment's event

- **WHEN** Taylor's phone records a repayment, then syncs
- **THEN** decrypting the content the API stores with the group key of Brisbane's key epoch 1 and this event's five lines of associated data gives exactly the JSON of this repayment's first event (SYNC-421.1); the member IDs of the payer and the receiver cannot be found in the content the API stores (SYNC-428.1)

#### Scenario: text other than ASCII

- **WHEN** Taylor's phone adds an expense titled "晚餐 🍜🧡" with the note "Café ½ ₩ — naïve", then syncs, and Casey's phone syncs after that
- **THEN** that event on the API, once decrypted, is the UTF-8 encoding of this event's JSON, byte for byte; on Casey's phone, this expense's title and note are also exactly the same, character for character, and Brisbane is exactly the same on the two phones

#### Scenario: one item of the associated data different, and it cannot be decrypted

- **WHEN** at decryption, the associated data's group ID is replaced with Tokyo's, the event ID with another event's, the device ID with B, or the key epoch with `2`, or there is an extra newline at the end
- **THEN** none can be decrypted

#### Scenario: a new nonce for each encryption

- **WHEN** Taylor's phone uploads three events, the response is lost on the way, and the next sync uploads them again
- **THEN** the nonces of the six ciphertexts all differ, and all are given by `expo-crypto`'s `getRandomValues` or `getRandomBytesAsync`; `getRandomBytes` is not used

#### Scenario: this phone's key epoch

- **WHEN** Brisbane's key epoch on the API is 2, the group key of key epoch 2 is stored for Taylor's phone, and it still has key epoch 1's too; it adds Dinner, then syncs
- **THEN** the upload request's key epoch is 2; the content can be decrypted with key epoch 2's key and associated data whose last line is `2`, and cannot be decrypted with key epoch 1's

#### Scenario: content leaves the phone only as ciphertext

- **WHEN** Taylor's phone adds an expense titled "Zanzibar ferry" with the note "Stone Town pier", then syncs
- **THEN** "Zanzibar" and "Stone Town" cannot be found in the URL, headers or body of any request the phone sends, nor in the API's database, whether as the original text, hexadecimal or Base64

### Requirement: SYNC-68.3 Syncing a shared ledger downloads first, then uploads, and downloads again after the upload

WHEN the mobile app syncs a shared ledger, the mobile app SHALL first download this shared ledger's events (SYNC-69.2)—when it is waiting for the move to finish, it first sends the finish request as sharing's SHARING-355.2 says, and downloads only once the API answers that the move is done, and otherwise this sync ends there—and only after the download is done upload its events waiting to upload (SYNC-76.1), sending no upload request when there are no events waiting to upload; once the upload is confirmed by the API, download once more (SYNC-160.2), after which it neither downloads again nor uploads events again; when all of this is done and the response of the last download that got a page also listed member phones that need a snapshot, it uploads snapshots for them (SYNC-166.1), and only then does this sync end; it syncs only this one shared ledger: other shared ledgers' events waiting to upload, personal data and groups that are not yet shared ledgers are not sent, and apart from the stamp check, which is done together with other shared ledgers' events waiting to upload (SYNC-84.1), none of them is changed either.

#### Scenario: with events waiting to upload

- **WHEN** Taylor's phone adds Dinner, then syncs
- **THEN** the API receives, in order, this phone's download (after=0), upload and download (after=0) for Brisbane, and no other request; Dinner's event is stored on the API, with sequence number 1, and the phone has no events waiting to upload

#### Scenario: no events waiting to upload

- **WHEN** Taylor's phone has no events waiting to upload, and syncs
- **THEN** the API receives only one download request

#### Scenario: others' changes come down first

- **WHEN** Casey's phone has uploaded Lunch; Taylor's phone adds Dinner, then syncs
- **THEN** Taylor's phone first downloads Lunch and applies it, then uploads Dinner: Dinner's sequence number is 2, and Taylor's phone's Brisbane has Lunch and Dinner

#### Scenario: syncing only this one shared ledger

- **WHEN** on Taylor's phone, Brisbane and Tokyo are shared ledgers, each with one event waiting to upload, and there is also a personal expense; Brisbane is synced
- **THEN** the API receives only requests for Brisbane; Tokyo's event is still waiting to upload

### Requirement: SYNC-69.2 Downloads page by page from the cursor

WHEN the mobile app downloads a shared ledger's events, the mobile app SHALL download a page with this phone's cursor in this shared ledger, apply this page's events in the order of their sequence numbers (SYNC-28.3), what is given to be applied being the event ID, the uploader's device ID and the received time the API gives for each event, and the decrypted content (SYNC-72.1), then move the cursor to the sequence number of this page's last event; when this page says there are more events after it, download again with the new cursor, until a page says there are no events after it, or a page has no events. A page with no events does not move the cursor, and when it says there are more events after it, the download also stops there, and the upload follows as usual (when its request did not carry the cursor as of the moment it is stored, this sync ends as SYNC-71.4 says): downloading again as it says would keep asking with the same cursor forever. This phone also downloads the events it uploaded itself: those that can be applied count in the received result as SYNC-28.3 says, the record does not change when the local data has already merged one, and in SYNC-96.1's case the stamp is changed as well; those not applied are recorded and rolled back as SYNC-350.1 and SYNC-351.1 say.

#### Scenario: a page

- **WHEN** Casey's phone has uploaded Lunch's first event and the event changing its title to "Brunch"; Taylor's phone syncs two times
- **THEN** the first sync's download is after=0, after which Taylor's phone's Brisbane has Brunch; the second sync's download is after=2

#### Scenario: several pages

- **WHEN** Casey's phone has uploaded the first events of 250 expenses; Taylor's phone syncs two times
- **THEN** the first sync's downloads are, in order, after=0, after=100 and after=200, after which Taylor's phone's Brisbane has these 250 expenses; the second sync's download is after=250

#### Scenario: exactly two pages

- **WHEN** Casey's phone has uploaded the first events of 200 expenses; Taylor's phone syncs
- **THEN** the downloads are, in order, after=0 and after=100: the second page says there are no more events after it, and there is no third request

#### Scenario: events it uploaded itself

- **WHEN** Taylor's phone adds Dinner, then syncs two times
- **THEN** the download after the first sync's upload is after=0, and downloads its own event: Brisbane's group, members, categories and expenses are all the same as before the upload, there is only one Dinner, there are no events waiting to upload, and there are no records events not applied leave; the second sync's download is after=1

#### Scenario: no new events

- **WHEN** Taylor's phone's cursor is 2, Brisbane has no new events, and Taylor's phone syncs three times in a row
- **THEN** the three downloads are all after=2

#### Scenario: a page with no events says there are more events after it

- **WHEN** Taylor's phone adds Dinner, then syncs, and the download's response is a page with no events that still says there are more events after it
- **THEN** the phone does not download again as it says: the only download before the upload is the one with after=0; Dinner's event is uploaded

#### Scenario: judging with the uploader's device ID the API gives

- **WHEN** Casey's phone has uploaded Lunch's first event, yet the device ID of its stamp is A; Taylor's phone syncs
- **THEN** Taylor's phone has no Lunch, and the event leaves a record: the reason is the device, and the uploader's device ID is B

#### Scenario: judging with the received time the API gives

- **WHEN** at the API's time T+60000, Casey's phone uploads Lunch's first event, with the stamp `T+720000/0/B`, 11 minutes later than its received time; a day later, with the phone's clock and the API's time at T+86,460,000, Taylor's phone only then syncs
- **THEN** Taylor's phone has no Lunch, and the event leaves a record: the reason is the clock, and the received time is T+60000

### Requirement: SYNC-70.1 A page's events and the cursor are stored together

WHEN the mobile app applies a downloaded page, the mobile app SHALL store the result of applying this page (SYNC-28.3) and the new cursor in the same SQLite transaction: if any one of them cannot be saved, or the app is ended before saving finishes, not one event of this page is applied and the cursor does not move either, and a later sync downloads from the original cursor; when the app is relaunched after saving, the cursor and the result of applying are still there. So every event gets applied, and each record has only one copy.

#### Scenario: saving fails partway

- **WHEN** Casey's phone uploaded Lunch's first event, Taxi's first event and the event renaming Brisbane "Brissie"; while Taylor's phone syncs, writing any one record of applying this page fails, whichever it is
- **THEN** Taylor's phone's local data is the same as before the sync: there is neither Lunch nor Taxi, and the group is still called Brisbane; after recovery it syncs again, the download is after=0, the three events are all applied, and there is only one each of Lunch and Taxi; on syncing again, the download is after=3

#### Scenario: the app ended in the middle of a download

- **WHEN** Casey's phone uploaded the first events of 250 expenses; while Taylor's phone syncs, the app is ended right after the first page is stored, and the response for the second page is not received; after the app is relaunched, it syncs again
- **THEN** this time the downloads are, in order, after=100 and after=200, after which Taylor's phone's Brisbane has these 250 expenses, with only one copy of each

#### Scenario: after relaunching

- **WHEN** Taylor's phone downloads and applies three events, then the app is relaunched, and it syncs again
- **THEN** the download is after=3

### Requirement: SYNC-71.4 Does not apply a response that is not the page after the cursor

IF the download request gets no response, the API's response is not a page (status code 200 and a body that passes SYNC-62.3's judging), the sequence number of this page's first event is not the one after the cursor, or this page has no events and what its request carried is not the cursor, THEN the mobile app SHALL apply none of the events in this response, not move the cursor, end this sync and not upload; the events waiting to upload are all kept, to be tried again later. When the API's response is a refusal with the reason not a member (SYNC-62.3), this sync likewise stops here and does not upload, but the shared ledger becomes a read-only copy and no longer syncs afterwards (SYNC-300.1); when it is a refusal with the reason key rotation needed, this sync stops here, after which the mobile app rotates the group's key and syncs again (sharing's SHARING-275.1). Only when a download at the start of the sync gets the answer that a snapshot is needed or the answer to continue from here does the sync not stop here: the mobile app fills in its data as SYNC-164.1 says, or moves the cursor as SYNC-173.1 says and goes on syncing. What is compared is the cursor in the local data at the moment this page is stored, compared in the same SQLite transaction that stores this page, so nothing is stored wrongly even when the local data has been switched after the request was sent: a page with no events has no sequence number of its own, so what is compared is the cursor its request carried, and an empty page that arrives only after an import has replaced the cursor therefore does not record the last sync time (SYNC-313.1), and this sync does not go on to upload the events waiting to upload in the imported data either.

#### Scenario: no network

- **WHEN** Taylor's phone adds Dinner, then syncs with no network; after the network is back, it syncs again
- **THEN** the first time, no upload request is sent, Dinner's event is still waiting to upload, and the local data is unchanged; the second time, it downloads and uploads in order, and Dinner's event is stored on the API

#### Scenario: the response is not a page

- **WHEN** Taylor's phone syncs after adding Dinner, and the API responds to the download with status code 200 and `{}`, `{"events":[],"more":"no"}`, `{"events":[]}` or `not json`, or responds 500 or 404
- **THEN** in each case no upload request is sent, and Dinner's event is still waiting to upload; the next sync's download is still after=0

#### Scenario: refused by the API

- **WHEN** the API refuses Taylor's phone's download with the reason not a member
- **THEN** no upload request is sent, and the events waiting to upload are all kept; Brisbane becomes a read-only copy, and later syncs send no requests for it (SYNC-300.1)

#### Scenario: status code 410, but the body is not the answer that a snapshot is needed

- **WHEN** Taylor's phone syncs after adding Dinner, and the API responds to the download with status code 410 and `{}`, `{"error":"snapshot-needed","sequence":5}`, `{"error":"gone"}` or `not json`; or responds with status code 200 and `{"error":"snapshot-needed"}`
- **THEN** none of these is the answer that a snapshot is needed (SYNC-137.1), nor a page: the phone does not ask the API whether there is a snapshot, no upload request is sent, Dinner's event is still waiting to upload, and the local data is exactly the same as before the sync

#### Scenario: not starting from the one after the cursor

- **WHEN** Taylor's phone's cursor is 0, and the page the API responds with has only one event, whose sequence number is 2 and whose content is the ciphertext of Lunch's first event
- **THEN** Taylor's phone does not have Lunch, and the next sync's download is still after=0

#### Scenario: an event of more than 65,536 bytes

- **WHEN** in the body of the API's response, the event with sequence number 1 is the ciphertext of Lunch's first event, and the content of the event with sequence number 2 is 65,537 bytes
- **THEN** this response is not a page (SYNC-62.3), so none of it is applied: Taylor's phone does not have Lunch, and the next sync's download is still after=0

#### Scenario: the local data was switched before the response arrived

- **WHEN** Taylor's phone keeps a copy of the local data while its cursor is 0; Casey's phone uploaded Lunch, Taylor's phone syncs, and the cursor is 1; Casey's phone then uploads Taxi, Taylor's phone syncs, and at the moment the response to the download (after=1) arrives, that copy is imported as an export file (backup), and the local data's cursor goes back to 0
- **THEN** this page starts from sequence number 2, which is not the one after the cursor, so it is not applied: Taylor's phone has neither Lunch nor Taxi; on syncing again, the download is after=0, after which it has Lunch and Taxi, one copy of each

#### Scenario: the local data was switched before a page with no events arrived

- **WHEN** Taylor's phone adds Dinner, keeps a copy of the local data while the cursor is 0, then syncs, and the cursor is 1; it syncs again, and the download (after=1) gets a page with no events; at the moment that page arrives, that copy is imported as an export file, the local data's cursor goes back to 0, and Dinner's event is waiting to upload again
- **THEN** what this page answers is not the cursor, so this sync stops here: there is no upload request, and Brisbane's last sync time is the one in the copy; the next sync's download is after=0

### Requirement: SYNC-72.1 An event that cannot be decrypted is judged as having empty content

IF this phone has the group key of a downloaded event's key epoch but cannot decrypt its content (SHARING-3.1), or the decrypted plaintext is not UTF-8 JSON, THEN the mobile app SHALL give it to be applied as an event whose content is null, so it is not applied, the reason is the structure, and the record it leaves has null content (SYNC-31.2); the cursor moves forward all the same, and the events after it are applied as usual. Decrypting an event uses the group key of its key epoch and SYNC-67.1's associated data, in which the event ID, device ID and key epoch are the event ID, the uploader's device ID and the key epoch the API gives for this event.

#### Scenario: cannot be decrypted

- **WHEN** Casey's phone uploads four events, in order: the ciphertext of Lunch's first event with its last byte changed; one encrypted with another key; one encrypted with another event ID in its associated data; and last, Taxi's first event, properly encrypted. Taylor's phone syncs
- **THEN** Taylor's phone's Brisbane has Taxi and does not have Lunch; three records are added to the records events not applied leave, the reason for each being the structure and the content of each null, each carrying its event ID, B and its received time; the next sync's download is after=4

#### Scenario: encrypted with another phone's device ID

- **WHEN** an event is encrypted with device ID A in its associated data, but uploaded by Casey's phone
- **THEN** Taylor's phone cannot decrypt it: it is not applied, and the reason is the structure

#### Scenario: the plaintext is not JSON

- **WHEN** the plaintext of an event Casey's phone uploads is `hello`, or the two bytes `fffe`, which are not UTF-8
- **THEN** none is applied, the reason is the structure, and the record's content is null

#### Scenario: the plaintext is JSON, but not an event

- **WHEN** the plaintext of an event Casey's phone uploads is `[1,2]`
- **THEN** it is not applied, the reason is the structure, and the record's content is `[1,2]` (SYNC-31.2)

### Requirement: SYNC-73.1 Stops at the event when there is no group key of its key epoch

IF a downloaded page has an event whose key epoch is one this phone has no group key for, and its ciphertext is in a format version this phone supports (when it does not, SYNC-74.1 applies), THEN the mobile app SHALL apply the events before it as usual, move the cursor to the sequence number before it, not apply it and the events after it, add nothing to the records events not applied leave, download no more in this sync, and then upload as usual; once the phone later has the group key of that epoch, a sync goes on applying from this cursor.

#### Scenario: has not got the new key yet

- **WHEN** Casey's phone uploaded Lunch under key epoch 1; after that, Brisbane's key epoch on the API is 2, and Casey's phone has the group key of key epoch 2 and uses it to upload Taxi and Coffee; Taylor's phone has only the group key of key epoch 1, and syncs two times
- **THEN** Taylor's phone's Brisbane has Lunch, has neither Taxi nor Coffee, and there are no records events not applied leave; the first time there is only one download (after=0), and the second time the download is after=1

#### Scenario: after getting it

- **WHEN** next, Brisbane's group key of key epoch 2 is stored for Taylor's phone, and it syncs two times again
- **THEN** the earlier sync's download is after=1, after which Taylor's phone's Brisbane has Taxi and Coffee; the later one's download is after=3

#### Scenario: uploads as usual when it stops

- **WHEN** Brisbane's key epoch on the API is 2; Casey's phone earlier uploaded Lunch under key epoch 1; Taylor's phone has only the group key of key epoch 2, and syncs after adding Dinner
- **THEN** Taylor's phone does not have Lunch, and the next sync's download is still after=0; Dinner's event is uploaded, with sequence number 2

### Requirement: SYNC-74.1 Stops there on meeting an event with an unsupported format version

IF a downloaded page has an event whose ciphertext is in a format version this phone does not support (SHARING-4.2), or whose decrypted content is judged to be an unsupported format version (SYNC-3.1), THEN the mobile app SHALL apply the events before it as usual, move the cursor to the sequence number before it, not apply it and the events after it, add nothing to the records events not applied leave, download no more in this sync, and then upload as usual; this shared ledger is used for bookkeeping as usual, and other shared ledgers sync as usual. Every later sync downloads again from this cursor, so once the app is updated to support this format version, it goes on applying from here, missing nothing and repeating nothing. A ciphertext's format version can be seen without decrypting it, so this requirement applies also when this phone does not have the group key of that event's key epoch.

#### Scenario: an event of format version 2

- **WHEN** Casey's phone uploads, in order, Lunch's first event, an event whose format version is 2, and Taxi's first event; Taylor's phone syncs two times after adding Dinner
- **THEN** Taylor's phone's Brisbane has Lunch and Dinner, does not have Taxi, and there are no records events not applied leave; Dinner's event is uploaded, with sequence number 4; the first sync's downloads are after=0 and, after the upload, after=1, and the second sync has only one download, after=1

#### Scenario: the ciphertext's format version

- **WHEN** the first byte of the content of an event Casey's phone uploads is `02`, followed by Taxi's first event; Taylor's phone syncs
- **THEN** Taylor's phone does not have Taxi, there are no records events not applied leave, and the next sync's download is still after=0

#### Scenario: the ciphertext's format version is unsupported, and there is no group key of that key epoch either

- **WHEN** Casey's phone uploaded Lunch's first event, and Brisbane then has an event of key epoch 2 whose content's first byte is `02`; Taylor's phone has only the group key of key epoch 1, and Brisbane's screen is opened after it comes back to the app
- **THEN** Brisbane has Lunch; the message on the screen is the sentence about waiting for an app update (SYNC-75.2)

#### Scenario: bookkeeping as usual

- **WHEN** Taylor's phone, after stopping at the event of format version 2, adds Coffee and syncs
- **THEN** Coffee is stored, and its event is uploaded too

#### Scenario: another shared ledger

- **WHEN** Tokyo is also a shared ledger on Taylor's phone, and Casey's phone uploaded Sushi in Tokyo; Tokyo is synced while Brisbane is stopped at the event of format version 2
- **THEN** Taylor's phone's Tokyo has Sushi

### Requirement: SYNC-75.2 A shared ledger waiting for an app update shows a message on its screen

WHILE a shared ledger's latest download stopped at an event with an unsupported format version (SYNC-74.1), the mobile app SHALL show one line, "This group has changes from a newer version of the app. Update the app to see them.", in the messages on its screen (groups' GROUPS-177.1), above the read-only message (GROUPS-55.3) on an archived shared ledger, and also after the app is relaunched and before it syncs again; once a sync has downloaded until there are no more events without meeting an unsupported format version again, it no longer shows it. Other groups' screens do not show this sentence.

#### Scenario: shown

- **WHEN** Taylor's phone's Brisbane is stopped at the event of format version 2, and Brisbane's screen is opened
- **THEN** the message on Brisbane's screen is "This group has changes from a newer version of the app. Update the app to see them."

#### Scenario: another group

- **WHEN** Tokyo's screen is opened next
- **THEN** there is no such sentence

#### Scenario: after relaunching

- **WHEN** the app is relaunched with no network, and Brisbane's screen is opened
- **THEN** this sentence is still there

#### Scenario: an archived shared ledger

- **WHEN** after Brisbane is archived, its screen is opened from Archived Groups
- **THEN** the messages, from top to bottom, are this sentence, "Archived group. Expenses and allocations are read-only." and the "Restore Group" button

#### Scenario: once it no longer stops

- **WHEN** the events a later sync downloads from this cursor are all in format versions this phone supports
- **THEN** Brisbane's screen no longer has this sentence

#### Scenario: ordinarily

- **WHEN** Brisbane meets no unsupported format version when it syncs; Tokyo is not a shared ledger
- **THEN** neither of the two groups' screens has this sentence

#### Scenario: only without the group key of that key epoch

- **WHEN** Casey's phone uploaded Lunch's first event, and Brisbane then has an event of key epoch 2 whose ciphertext is in a format version this phone supports; Taylor's phone has only the group key of key epoch 1, and Brisbane's screen is opened after it comes back to the app
- **THEN** Brisbane has Lunch, and there is no such sentence: it stopped at that event because it has no key (SYNC-73.1)

### Requirement: SYNC-76.1 Uploads in batches in the order they were written

WHEN the mobile app uploads a shared ledger's events waiting to upload, the mobile app SHALL upload them in the order they were written, sending the next request only after the API confirms the previous one: one request carries at most 100 events, and a request's body is at most 1,048,576 bytes (SHARING-48.2); each request is filled in order until one more event would go over one of these limits.

#### Scenario: the order

- **WHEN** Taylor's phone adds Dinner, changes its title to "Supper", moves it to the trash and restores it, then syncs
- **THEN** one upload request carries four events, in the order they were written; the sequence numbers the API gives them are 1 to 4

#### Scenario: 250 events

- **WHEN** Taylor's phone has 250 events waiting to upload, and syncs
- **THEN** three upload requests are sent in order, carrying 100, 100 and 50 events respectively; on the API, the sequence numbers of these 250 events are 1 to 250, in the order they were written

#### Scenario: exactly 100 events

- **WHEN** Taylor's phone has 100 events waiting to upload, and syncs
- **THEN** only one upload request is sent

#### Scenario: large events

- **WHEN** Taylor's phone has 8 events waiting to upload, each 65,536 bytes in size, and syncs
- **THEN** two upload requests are sent in order, carrying the first 7 events and the 8th event respectively, and the bodies of the two requests are each no more than 1,048,576 bytes; the API has these 8 events

### Requirement: SYNC-77.1 Deletes events waiting to upload only after the API confirms

WHEN the API confirms an upload, the mobile app SHALL delete the events in this request from the events waiting to upload, leaving all the others untouched; the events not confirmed are all kept, in the same order, and when uploaded again their event IDs and content are the same as before, so an event the API still stores although the phone received no response for it gets only its original sequence number when uploaded again (SYNC-51.1), and no extra copy is stored; when the API's cleanup has already deleted it before then, it is stored as a new event (SYNC-139.1), and every phone receives it once more: a phone that has merged it merges it again, with the result unchanged (SYNC-17.1); when it was not applied last time because of its received time (SYNC-9.1), this time it is judged by its new received time, and every phone still judges it the same way.

#### Scenario: confirmed

- **WHEN** Taylor's phone syncs after adding Dinner, and the API confirms the upload
- **THEN** Taylor's phone has no events waiting to upload

#### Scenario: the response is lost on the way

- **WHEN** Taylor's phone syncs after adding Dinner, and the API stores Dinner's event, but the response does not arrive; it then syncs again
- **THEN** after the first sync, Dinner's event is still waiting to upload, its event ID and content unchanged; the second sync uploads it again, the API answers with sequence number 1, Brisbane still has only one event, and afterwards there are no events waiting to upload

#### Scenario: the earlier batch is confirmed, the later one is not

- **WHEN** Taylor's phone has 250 events waiting to upload, and while it syncs, the second upload request gets no response; it then syncs again
- **THEN** after the first sync, what is waiting to upload is the original 101st to 250th events, in the same order; after the second sync, the sequence numbers of these 250 events on the API are 1 to 250, with only one copy of each

#### Scenario: the response is not a confirmation

- **WHEN** the API responds to the upload with status code 200, but the body is `{}`, `{"events":[]}`, or lists event IDs that are not those in the request
- **THEN** the events in the request are all still waiting to upload

### Requirement: SYNC-78.2 Keeps the events waiting to upload when the upload is not confirmed

IF the upload request gets no response, or the API's response is neither a confirmation nor a refusal with the reason key epoch (SYNC-79.1), THEN the mobile app SHALL keep the events in this request and the events waiting to upload after them, end this sync, and try again later: no network, the API asking to wait (too many requests, still refused after waiting once and sending again as SHARING-28.1 says), the group being full (SYNC-82.1) and any other response are all handled the same way. The downloads this sync has already applied and the uploads already confirmed all count; the local data does not change because of it, and the shared ledger is used for bookkeeping as usual. In three cases the events waiting to upload are kept all the same, but are not then tried again as usual: when the API's response is a refusal with the reason not a member, the shared ledger becomes a read-only copy and no longer syncs afterwards (SYNC-300.1); when this phone's authorization has lapsed (SHARING-29.1), the sync sends no network request, and the shared ledger becomes a read-only copy (SYNC-301.1); when the API's response is a refusal with the reason key rotation needed, after the sync ends the mobile app rotates the group's key, syncs again, and uploads with the new key epoch (sharing's SHARING-275.1).

#### Scenario: no network while uploading

- **WHEN** Taylor's phone syncs after adding Dinner, and the network drops after the download succeeds; after the network is back, it syncs again
- **THEN** after the first sync, Dinner's event is still waiting to upload; the second uploads it

#### Scenario: the API asks to wait

- **WHEN** Taylor's phone syncs after adding Dinner, and the API answers the upload with too many requests, saying to wait 0 milliseconds, and answers the retry with too many requests again, saying to wait 30,000 milliseconds
- **THEN** the phone does not send it the third time, this sync ends, and Dinner's event is still waiting to upload; the next sync uploads it

#### Scenario: other responses

- **WHEN** the API answers Taylor's phone's upload with not a member (403), or responds 500 or 404, or responds 200 and `oops`
- **THEN** in each case Dinner's event is still waiting to upload, and the expense list still has Dinner; when the answer is not a member, Brisbane becomes a read-only copy (SYNC-300.1), and otherwise it tries again later

#### Scenario: lapsed authorization

- **WHEN** Taylor's phone's secure store does not have its seed, and it syncs after adding Dinner
- **THEN** no network request is sent, Dinner is stored, and its event is still waiting to upload; Brisbane becomes a read-only copy (SYNC-301.1)

#### Scenario: bookkeeping as usual afterwards

- **WHEN** after Taylor's phone's upload gets no response, it adds Lunch, and syncs after the network is back
- **THEN** the events of Dinner and Lunch are uploaded in the order they were written, with sequence numbers 1 and 2

### Requirement: SYNC-79.1 Re-encrypts with that epoch's key when the key epoch is refused

IF the API refuses an upload with the reason key epoch, THEN the mobile app SHALL, when this phone has the group key of the epoch the API names, re-encrypt the events in this request with it and upload them again in this sync under that key epoch, with the event IDs, the events' content and their order unchanged; when it does not have that key, keep these events, end this sync, and try again later, once the phone has the group key of that epoch. In one sync, the same request is sent again this way only once.

#### Scenario: no new key yet

- **WHEN** Brisbane's key epoch on the API is 2, Taylor's phone has only the group key of key epoch 1, and it adds Dinner and Lunch and then syncs
- **THEN** the upload is refused with the reason key epoch; the phone does not send it again, the two events are still waiting to upload, with their event IDs unchanged, and the expense list still has Dinner and Lunch

#### Scenario: after getting the new key

- **WHEN** next, the group key of Brisbane's key epoch 2 is stored for Taylor's phone, and it syncs again
- **THEN** the upload request's key epoch is 2, and the two events are stored on the API in their original order, one copy each; decrypted with the key of key epoch 2, their content is the same as that of the events that were waiting to upload

#### Scenario: the phone already has the one the API names

- **WHEN** Brisbane's key epoch on the API is 2, Taylor's phone has the group keys of key epochs 1, 2 and 3, and it adds Dinner and then syncs
- **THEN** the first upload request names key epoch 3 and is refused; the phone then sends the second, naming key epoch 2, and Dinner's event is stored, and can be decrypted with the key of key epoch 2; there is no third upload request

#### Scenario: the retry is still refused

- **WHEN** Taylor's phone has the group keys of key epochs 1, 2 and 3, and the API answers the first upload that the key epoch is 2, and the retry that the key epoch is 3
- **THEN** the phone does not send it again, and Dinner's event is still waiting to upload

### Requirement: SYNC-160.2 Downloads again in the same sync after an upload is confirmed

WHEN a sync's upload ends, whether it uploaded everything or stopped partway (SYNC-78.2, SYNC-79.1, SYNC-82.1), and at least one upload in this sync was confirmed by the API (SYNC-77.1), the mobile app SHALL download again before this sync ends: download page by page from the cursor as SYNC-69.2 says, until there is no next page, applying each page as SYNC-70.1 says and storing it together with the cursor, so this phone's cursor covers the events it uploaded in this sync, and the next sync's download carries this cursor; once that download is done, this sync downloads no more and uploads no more events, and only uploading snapshots for the member phones that need a snapshot (SYNC-166.1) remains, after which it ends; changes stored only at this point, those stored while snapshots are uploaded included, wait for the next sync (SYNC-90.1). When no upload in this sync was confirmed, it does not send this download; nor does it when the upload stopped because the API answered not a member: the shared ledger is then already a read-only copy (SYNC-300.1). IF the download after the upload gets no response, or the API's response is not a page, the answer that a snapshot is needed and the answer to continue from here included (SYNC-136.2, SYNC-171.1), THEN the mobile app SHALL not apply this response, not move the cursor, end this sync and not upload snapshots: the uploads already confirmed all count, those events are not uploaded again, and later syncs download from the cursor as usual. When the API's response to the download after the upload is a refusal with the reason not a member (SYNC-62.3), this sync likewise ends here without uploading snapshots, and the uploads already confirmed likewise count, but the shared ledger becomes a read-only copy and no longer syncs afterwards (SYNC-300.1).

#### Scenario: after an upload

- **WHEN** Taylor's phone adds Dinner and then syncs two times
- **THEN** in the first sync, the API receives, in order, a download (after=0), an upload and a download (after=0); the second sync has only one download, after=1, and no upload

#### Scenario: no upload

- **WHEN** Taylor's phone has no events waiting to upload, and syncs
- **THEN** the API receives only one download request

#### Scenario: the upload is not confirmed

- **WHEN** Taylor's phone adds Dinner and then syncs, and the upload's response is lost on the way; or the API refuses this upload with the reason group full
- **THEN** this sync does not download again: the API receives only one download and one upload

#### Scenario: another phone's event in between

- **WHEN** Taylor's phone adds Dinner and then syncs, and at the moment the response to its download at the start arrives, Casey's phone uploads Lunch
- **THEN** Dinner's sequence number is 2; the download after the upload is after=0, and brings back Lunch's and Dinner's events: Taylor's phone has Lunch, and only one Dinner; the next sync's download is after=2

#### Scenario: uploading in batches

- **WHEN** Taylor's phone has 250 events waiting to upload, and syncs two times
- **THEN** after the first sync's three uploads, the downloads are, in order, after=0, after=100 and after=200; the second sync's download is after=250

#### Scenario: the earlier batch is confirmed, the later one is not

- **WHEN** Taylor's phone has 250 events waiting to upload, and during the sync the second upload request does not reach the API
- **THEN** this sync still downloads again, after=0, bringing back the first 100 events; the next sync's download at the start is after=100

#### Scenario: the download after the upload gets no response

- **WHEN** Taylor's phone adds Dinner and then syncs, and after the upload is confirmed the network drops; once the network is back, it syncs again two times
- **THEN** after the first sync, Dinner's event is not an event waiting to upload; the two syncs after it have no upload, and their downloads are, in order, after=0 and after=1; the API has only one event of Dinner

#### Scenario: the download after the upload gets something other than a page

- **WHEN** Taylor's phone adds Dinner and then syncs, and the API responds to the download after the upload with 500; status code 200 and `{}`; status code 410 and `{"error":"snapshot-needed"}`; or status code 410 and `{"error":"continue","after":5}`
- **THEN** in each case this sync ends here, with no other request; Dinner's event is not an event waiting to upload, and the next sync's download at the start is still after=0

#### Scenario: the download after the upload is refused with the reason not a member

- **WHEN** Taylor's phone adds Dinner and then syncs, and the API confirms the upload and answers not a member to the download after the upload; afterwards it syncs again
- **THEN** the first sync ends here, and Dinner's event is not an event waiting to upload; Brisbane becomes a read-only copy, and later syncs send no request for it (SYNC-300.1)

#### Scenario: the later batch's upload is refused with the reason not a member

- **WHEN** Taylor's phone has 250 events waiting to upload, and during the sync the API confirms the first upload and answers not a member to the second; afterwards it syncs again
- **THEN** the first sync does not download again: the API receives only one download and two uploads; Brisbane becomes a read-only copy, the last 150 events are still events waiting to upload, and later syncs send no request for it

#### Scenario: a change stored while the download after the upload is in progress

- **WHEN** Taylor's phone adds Dinner and then syncs, and Lunch is stored at the moment the response to the download after the upload arrives; afterwards it syncs again
- **THEN** the first sync has only one upload, carrying Dinner's event; Lunch's event is uploaded in the second sync

#### Scenario: stopping before an event with an unsupported format version

- **WHEN** Casey's phone has uploaded an event whose format version is 2; Taylor's phone adds Dinner and then syncs two times
- **THEN** Dinner's event is uploaded, with sequence number 2; the download after the upload also stops before that event (SYNC-74.1): the three downloads are all after=0, and the second sync has no upload

#### Scenario: no sync for 31 days after an upload

- **WHEN** Taylor's phone adds Dinner and then syncs; for 31 days after that, neither of the two phones syncs, the phones' clocks and the API's time are all T+60000+31D, and the cleanup has deleted Dinner's event (SYNC-135.1); Taylor's phone syncs again
- **THEN** its download is after=1, and gets a page (200), not the answer that a snapshot is needed; Casey's phone has never synced, and its download (after=0) gets the answer that a snapshot is needed

### Requirement: SYNC-161.1 Events the API has confirmed are kept until the cursor covers them

WHEN the API confirms an upload (SYNC-77.1), the mobile app SHALL keep recording those events in this request whose sequence number the API answered is greater than this phone's cursor in this shared ledger, together with their event IDs, content and the order they were written in: they are no longer events waiting to upload, are not uploaded again, and do not block snapshots (SYNC-115.1). WHEN the mobile app stores a page carrying one of these events, that is, the page has an event whose event ID is that event's and whose uploader is this phone, the mobile app SHALL stop recording it in the same SQLite transaction that stores this page: the cursor covers it now. IF, before that, this phone has imported a snapshot of this shared ledger (SYNC-124.2), or moved the cursor to another sequence number as the API answered (SYNC-173.1), THEN the mobile app SHALL, in the same SQLite transaction, turn these events it still records back into events waiting to upload, with event IDs and content unchanged, counted as checked (SYNC-84.1), placed in the order they were written before the events that were already waiting to upload, and uploaded later as usual: those the API still stores get only their original sequence numbers (SYNC-51.1), those the cleanup deleted are stored as new events (SYNC-139.1), and each phone merges them again, with the result unchanged (SYNC-17.1). So the changes this phone wrote are not left only on this phone because the API cleared their events before another phone got them. What it records is still there after the app is relaunched.

#### Scenario: no longer recorded once the cursor covers it

- **WHEN** Taylor's phone adds Dinner and then syncs, and Casey's phone syncs too; afterwards Casey's phone uploads a snapshot for Taylor's phone, and Taylor's phone imports it and syncs again
- **THEN** the download after the upload brought back Dinner's event, and the phone no longer records it: after the import Taylor's phone has no events waiting to upload, the sync after that has only one download (after=1), and the API has only one event of Dinner

#### Scenario: turned back into an event waiting to upload when a snapshot is imported

- **WHEN** Taylor's phone adds Dinner and then syncs, the upload is confirmed, and the download after the upload gets no response; Casey's phone syncs, then uploads a snapshot for Taylor's phone, and Taylor's phone imports it and syncs again
- **THEN** before the import Taylor's phone has no events waiting to upload; after the import Dinner's event is an event waiting to upload again, with the same event ID and content as when it was uploaded. In the sync after that, the API receives, in order, a download (after=1), an upload and a download (after=1); the API still stores Dinner's event, so it still has only one, with sequence number 1. When another snapshot is imported after this, Taylor's phone has no events waiting to upload

#### Scenario: the next sync's download brings it back

- **WHEN** Taylor's phone adds Dinner and then syncs, the upload is confirmed, and the download after the upload gets no response; it syncs again, and Casey's phone syncs too; afterwards Casey's phone uploads a snapshot for it, and it imports the snapshot
- **THEN** the second sync's download (after=0) brought back Dinner's event; after the import Taylor's phone has no events waiting to upload

#### Scenario: does not block snapshots, and is still recorded after a relaunch

- **WHEN** Taylor's phone adds Dinner and then syncs, the upload is confirmed, and the download after the upload gets no response; it uploads a snapshot for the new phone, and then the app is relaunched; Casey's phone syncs and uploads a snapshot for Taylor's phone, and Taylor's phone imports it
- **THEN** the snapshot for the new phone is uploaded, covering sequence number 0, and its records include Dinner; after the relaunch Taylor's phone has no events waiting to upload; after the import Dinner's event is an event waiting to upload again

#### Scenario: only those brought back are no longer recorded, and those turned back go first

- **WHEN** Taylor's phone has 250 events waiting to upload, and syncs; all three uploads are confirmed, the first page of the download after the upload is stored, the request for the second page gets no response, and the cursor is 100. It then stores one more change; Casey's phone syncs and uploads a snapshot for Taylor's phone, and Taylor's phone imports it
- **THEN** before the import, the only event Taylor's phone has waiting to upload is the one stored later; after the import they are the original 101st to 250th events, in the order they were written, followed by the one stored later. It syncs again, after which Brisbane has 251 events on the API, and Taylor's phone has no events waiting to upload

#### Scenario: an event turned back does not have its stamp checked again

- **WHEN** Taylor's phone adds Dinner while its clock is T+60000+300000, after which the clock goes back to T+60000; it syncs, the upload is confirmed, and the download after the upload gets no response. Casey's phone syncs and uploads a snapshot for Taylor's phone; Taylor's phone imports it while its clock is T+59999, and syncs again
- **THEN** at the first upload, the stamp of Dinner's event is exactly 300,000 milliseconds ahead, and is not replaced (SYNC-84.1); after the import it is an event waiting to upload again, now 300,001 milliseconds ahead, and when it is uploaded again its stamp is still the original one, and its content is the same as at the first upload

#### Scenario: after the event is cleared

- **WHEN** Taylor's phone adds Dinner and then syncs, the upload is confirmed, and the download after the upload gets no response; Casey's phone syncs. 31 days later, the phones' clocks and the API's time are all T+60000+31D, and the cleanup has deleted Dinner's event; Taylor's phone syncs, Casey's phone syncs, and Taylor's phone syncs again
- **THEN** in Taylor's phone's last sync, the API receives, in order, a download (after=0), the request asking whether there is a snapshot, the request downloading the zeroth chunk, a download (after=1), an upload and a download (after=1): what is uploaded is Dinner's event, which the API stores as a new event, with sequence number 2. After that the two phones both sync, Brisbane is exactly the same on each, with only one Dinner, and neither has events waiting to upload

### Requirement: SYNC-80.2 The units of an invite

The domain package SHALL give an invite only one unit, "link", whose value is the secret after `#` in the invite link and the invite's expiry time (sharing); an invite can be permanently deleted, and revoking an invite is permanently deleting it (SYNC-13.1). WHEN an event's stamp is the same as the stamp of the link unit in the record (SYNC-19.2), the domain package SHALL compare the expiry time, then the secret, in that order, and keep the greater value. IF an event of an invite breaks the rules, THEN the domain package SHALL judge that it is not applied; the reason is the structure: the record's ID is an invite code, that is, the 22 characters of 16 bytes written in base64url without `=`; the secret is the 43 characters of 32 bytes written in base64url without `=`; the expiry time is an integer between 0 and 9,007,199,254,740,991.

#### Scenario: a valid invite

- **WHEN** the first event of an invite is judged, the record's ID being `3q2-7wEjRWeJq83vEjRWeA`, and the link's value the secret `AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8` and the expiry time 1795588320000; or an event permanently deleting this invite is judged
- **THEN** each can be applied

#### Scenario: the code

- **WHEN** the record's ID is `3q2-7wEjRWeJq83vEjRWe`, 21 characters; `3q2-7wEjRWeJq83vEjRWeA==`, with `=`; `3q2+7wEjRWeJq83vEjRWeA`, using `+`; or `3q2-7wEjRWeJq83vEjRWeB`, whose last character is not one that 16 bytes written this way can end with; likewise when an event that permanently deletes carries these IDs
- **THEN** it is not applied; the reason is the structure

#### Scenario: the secret

- **WHEN** the secret is one character short, one character too many, has its last character replaced by `9`, which 32 bytes written this way cannot end with, has `=`, or is the number 7
- **THEN** it is not applied; the reason is the structure

#### Scenario: the expiry time

- **WHEN** the expiry time is -1, 1.5, 9007199254740992 or the text `1795588320000`; the link's value lacks the expiry time, or carries an extra item
- **THEN** it is not applied; the reason is the structure; when the expiry time is 0 or 9007199254740991, it can be applied

#### Scenario: merging

- **WHEN** the first event of an invite is merged
- **THEN** the record has content to show: that secret and expiry time (SYNC-16.3)

#### Scenario: after revoking

- **WHEN** the first event of an invite and the event permanently deleting it are merged, in either order, and then an event with a later stamp that changes its link is merged
- **THEN** the record is only a tombstone, and there is no content to show

#### Scenario: the same stamp

- **WHEN** two events with the same stamp change the link to the expiry time 1795588320000 with the secret `aAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8`, and to the expiry time 1795588320001 with the secret `AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8`; to the same expiry time with the secrets `ZAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8` and `aAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8`; each merged in the two orders
- **THEN** the values kept are, respectively, the one with the expiry time 1795588320001 and the one whose secret starts with `a`, with the stamp unchanged

### Requirement: SYNC-81.1 Applying an invite's events

WHEN an invite's events of a shared ledger are applied, the mobile app SHALL make the invites this phone stores for this shared ledger the merged result: for an invite whose link unit has arrived and that has not been permanently deleted, it stores its code, the secret after `#` and the expiry time; an invite that has been permanently deleted is no longer stored. When the invite Invite is showing is permanently deleted, Invite closes, and Members shows again. IF the code of an invite's event is, in the local data, the code of an invite of another shared ledger, THEN the mobile app SHALL not change that invite, nor store or delete any invite in this shared ledger; the events after it are applied as usual. These scenarios follow sharing's mobile app scenarios (SHARING-90.1 to 111.1).

#### Scenario: an invite another phone created

- **WHEN** Brisbane is a shared ledger, and this phone stores no invite for it; another phone's event creating an invite is applied, with the code `AAECAwQFBgcICQoLDA0ODw`, the secret `AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8` and the expiry time T+604,800,000; then "Invite with Link" is tapped on Brisbane's Members
- **THEN** Invite shows `https://api.example.test/i/AAECAwQFBgcICQoLDA0ODw#AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8` and "Expires Nov 25, 2026"; the API receives no request that creates an invite; when Invite is opened again after the app is relaunched, it is still this link

#### Scenario: another phone revokes

- **WHEN** Brisbane stores an invite this phone created, and Invite is already closed; another phone's event permanently deleting this invite is applied, and then "Invite with Link" is tapped
- **THEN** the API receives a request that creates an invite, with a new code; Invite shows the new link

#### Scenario: revoked while Invite is open

- **WHEN** while Invite is showing Brisbane's invite, another phone's event permanently deleting this invite is applied
- **THEN** Invite closes, and Members shows; the API receives no request

#### Scenario: the same event received again

- **WHEN** another phone's event creating an invite is applied two times, or the event this phone itself wrote when creating an invite is applied
- **THEN** the stored invite does not change, and the link Invite shows does not change

#### Scenario: another shared ledger's code

- **WHEN** Brisbane and Tokyo are both shared ledgers, Tokyo stores an invite this phone created, and Brisbane has no invite; in Brisbane, an event creating an invite with the same code as Tokyo's invite and a different secret is applied, and then an event permanently deleting this code is applied
- **THEN** Tokyo's Invite still shows its original link; when "Invite with Link" is tapped for Brisbane, the API receives a request that creates an invite, with a new code

### Requirement: SYNC-82.1 Keeps the events waiting to upload when the group is full

IF the API refuses an upload with the reason group full, THEN the mobile app SHALL keep the events in this request and the events waiting to upload after them, and end this sync; every later sync downloads as usual and tries uploading again; this shared ledger is used for bookkeeping as usual, and the local data does not change because of this.

#### Scenario: full

- **WHEN** the events Brisbane stores on the API are only 100 bytes short of the limit; Taylor's phone adds Dinner and then syncs, and then adds Lunch
- **THEN** the upload is refused with the reason group full; Dinner's event is still waiting to upload, Lunch is stored too, and the expense list has Dinner and Lunch

#### Scenario: every later sync tries again

- **WHEN** next, Casey's phone uploads Taxi at a time when Brisbane has space, after which Brisbane is full again; Taylor's phone syncs again
- **THEN** this sync downloads and applies Taxi, then sends an upload request carrying Dinner's and Lunch's events, which is refused again; the two events are still waiting to upload

#### Scenario: once there is space

- **WHEN** once Brisbane has space again on the API, Taylor's phone syncs
- **THEN** Dinner's and Lunch's events are stored on the API in the order they were written, and the phone has no events waiting to upload

### Requirement: SYNC-83.2 A shared ledger whose group is full shows a message on its screen

WHILE a shared ledger's latest upload was refused with the reason group full (SYNC-82.1), the mobile app SHALL show a line, "This group has reached its storage limit. New changes stay on this phone until there is room.", in the messages on its screen (groups' GROUPS-177.1), in the same place as the sentence of SYNC-75.2, this one below it when the two sentences both need to show, and also after the app is relaunched, before it syncs again; once an upload of this shared ledger is confirmed by the API, it no longer shows. Other groups' screens do not show this sentence.

#### Scenario: shown

- **WHEN** Taylor's phone's upload in Brisbane is refused with the reason group full, and Brisbane's screen is opened
- **THEN** the message on Brisbane's screen is "This group has reached its storage limit. New changes stay on this phone until there is room."; Tokyo's screen does not have this sentence

#### Scenario: after relaunching

- **WHEN** the app is relaunched with no network, and Brisbane's screen is opened
- **THEN** the sentence is still there

#### Scenario: after an upload succeeds

- **WHEN** Brisbane has space again on the API, and after a sync the upload is confirmed
- **THEN** Brisbane's screen no longer has this sentence

#### Scenario: the two sentences both need to show

- **WHEN** Brisbane has stopped at an event of format version 2, and its upload is also refused with the reason group full
- **THEN** from top to bottom, the messages are the sentence of SYNC-75.2 and this sentence

### Requirement: SYNC-84.1 Checks the stamps of events waiting to upload before sending them

WHEN the mobile app applies a download's response (a page with no events included), or is about to put an event waiting to upload that has not been checked yet into an upload request, the mobile app SHALL check the stamps of this phone's events waiting to upload that have not been checked yet, each event only once, those of other shared ledgers checked at the same time too, because there is only one latest stamp the phone has seen for the whole phone: those ahead of the corrected time at that moment by no more than 300,000 milliseconds (5 minutes) stay unchanged, and those ahead by more are replaced as SYNC-85.1 says. When a download's response is applied, the check comes first, and then this page's events are judged and merged, so when received events are compared for order, what is compared is the replaced stamps; when this page has one of this phone's own events waiting to upload, that event is handled first as SYNC-96.1 says, and then the check runs; the check, applying this page and the cursor are in the same SQLite transaction. So every event sent to the API has had its stamp checked.

#### Scenario: the clock is right

- **WHEN** Taylor's phone adds Dinner at T+60000 (`T+60000/0/A`) and then syncs
- **THEN** the stamp of the uploaded event is still `T+60000/0/A`

#### Scenario: exactly 5 minutes

- **WHEN** Taylor's phone adds Dinner while its clock is T+360000 (`T+360000/0/A`), and syncs after the clock is set back to T+60000
- **THEN** the stamp is exactly 300,000 milliseconds ahead, and the stamp of the uploaded event is still `T+360000/0/A`

#### Scenario: 1 millisecond more

- **WHEN** Taylor's phone adds Dinner while its clock is T+360001, and syncs after the clock is set back to T+60000
- **THEN** the stamp is 300,001 milliseconds ahead, and the stamp of the uploaded event has been replaced with `T+60000/0/A`

#### Scenario: earlier than the corrected time

- **WHEN** Taylor's phone adds Dinner at T+60000, and syncs only three days later (the phone's clock and the API's being T+259,260,000)
- **THEN** the stamp of the uploaded event is still `T+60000/0/A`

#### Scenario: a change stored partway through a sync

- **WHEN** Taylor's phone has 150 events waiting to upload written at T+60000; when its sync reaches the point where the first upload request is confirmed, the phone's clock has just been set to T+3,660,000, Late (`T+3660000/0/A`) is stored at that moment, and the clock is set back to T+60000 right after; afterwards it syncs again
- **THEN** the stamp of Late's event on the API is `T+60001/0/A`, whichever sync uploaded it: the latest remaining stamp is in the millisecond T+60000, so the new one is in the next millisecond

#### Scenario: the events of other shared ledgers are checked at the same time too

- **WHEN** Tokyo is also a shared ledger; after Taylor's phone's clock is set to T+3,660,000, it adds Dinner in Brisbane (`T+3660000/0/A`) and Sushi in Tokyo (`T+3660000/1/A`); the API's time is T+60000. Brisbane is synced
- **THEN** the stamp of the uploaded Dinner is `T+60000/0/A`; Tokyo has not been synced yet, and the stamp of Sushi's event waiting to upload has already been replaced with `T+60001/0/A`; when Tokyo is synced afterwards, that is the stamp uploaded

#### Scenario: checks first, then applies this page

- **WHEN** Brisbane has Dinner, and the two phones have each synced. Casey's phone changes Dinner's title to "Brunch" at T+90000 (`T+90000/0/B`) and syncs; after Taylor's phone's clock is set to T+3,660,000, it changes Dinner's title to "Supper" (`T+3660000/0/A`); the API's time is T+60000. Taylor's phone syncs, and afterwards Casey's phone syncs again
- **THEN** the "Supper" event is first replaced with `T+60000/0/A`, and only then is the downloaded `T+90000/0/B` applied, so Dinner's title on Taylor's phone is "Brunch"; it is on Casey's phone too, and Brisbane is exactly the same on the two phones

### Requirement: SYNC-85.1 A stamp ahead by more than 5 minutes is replaced with a new one

IF, at the check, the stamp of an event waiting to upload is ahead of the corrected time by more than 300,000 milliseconds, THEN the mobile app SHALL, in the same SQLite transaction, replace it with a new stamp, together with every place in the local data that records the old stamp: this event, the stamps of the units it changed or of the tombstone it left, the creation stamp of the record it created, and the versions units are based on in other events waiting to upload; a new stamp is taken for each event to be replaced, in the order they were written, with the device ID unchanged and the counter always 0: the first one's milliseconds are the corrected time at the check, or, when the milliseconds of the latest of the remaining stamps are not earlier than that, those milliseconds plus 1; each one after that has the previous one's milliseconds plus 1. So each new stamp is later than the one before, later than every remaining stamp, and later than the version it is based on too; after the replacement, the latest stamp the phone has seen is the last one put in. The remaining stamps are the stamps of the units, the tombstones and the creation stamps that the records of each of this phone's shared ledgers record, plus the stamps of the events waiting to upload and the versions they are based on, not counting those to be replaced; the latest stamp seen that was already recorded does not itself count, nor do the stamps in the records events not applied leave. So a latest stamp that no record and no event waiting to upload records does not remain after the replacement, for example that of an event that changed no unit (SYNC-15.1), or one left by an import (backup). The new stamps do not increase the counter as SYNC-2.1 does: the counter is 0, and the milliseconds have no more digits than the original's (milliseconds have 13 digits until the year 2286), so the stamp put in is no longer than the original when written in the event, an event does not grow because of replacing the stamp, and an event of no more than 65,536 bytes when saved (SYNC-27.2) is still no more than that after the replacement. The event's ID, the units it changes and their values all stay unchanged; events not ahead by that much are not replaced.

#### Scenario: the clock is set an hour ahead

- **WHEN** after Brisbane becomes a shared ledger at T, Taylor's phone's clock is set to T+3,660,000, and then it adds Dinner, changes its title to "Supper" and renames Brisbane to "Brissie" (with the stamps `T+3660000/0/A`, `T+3660000/1/A` and `T+3660000/2/A`); the API's time is T+60000. It syncs
- **THEN** the download request is first refused with the reason clock, and succeeds only when sent again after the phone's clock offset becomes -3,600,000; the stamps of the three events are replaced with `T+60000/0/A`, `T+60001/0/A` and `T+60002/0/A`, with every event ID unchanged; the version the title-changing event is based on is `T+60000/0/A`, and the version the renaming event is based on is still the one with milliseconds T; these three events are what is uploaded to the API

#### Scenario: another phone applies them as usual

- **WHEN** Casey's phone then syncs
- **THEN** all three events are applied, and there are no records events not applied leave: on Casey's phone the group is called Brissie, and has an expense titled "Supper"

#### Scenario: later changes follow the new stamps

- **WHEN** Taylor's phone then changes that expense's title to "Late supper"
- **THEN** this event's stamp is `T+60002/1/A`, and the version it is based on is `T+60001/0/A`: the corrected time is still T+60000, not later than the latest stamp the phone has seen, `T+60002/0/A`, so, as SYNC-2.1 says, its milliseconds are kept and the counter is increased by 1

#### Scenario: only those ahead are replaced

- **WHEN** Taylor's phone adds Lunch at T+60000 (`T+60000/0/A`), and adds Dinner after its clock is set to T+3,660,000 (`T+3660000/0/A`); the API's time is T+60000. It syncs
- **THEN** the stamp of Lunch's event is unchanged; Dinner's is replaced with `T+60001/0/A`, because Lunch's remaining stamp is in the millisecond T+60000

#### Scenario: the creation stamp

- **WHEN** after Taylor's phone's clock is set to T+3,660,000, it adds the category Flights (`T+3660000/0/A`); Casey's phone adds the category Hotels at T+120000 (`T+120000/0/B`) and syncs; while the API's time is T+60000, Taylor's phone syncs once, and afterwards Casey's phone syncs again
- **THEN** after this sync of Taylor's phone, Brisbane's categories after the nine default categories are, in order, Flights, Hotels: Flights' creation stamp has been replaced with `T+60000/0/A`; Casey's phone has the same order too

#### Scenario: the tombstone's stamp

- **WHEN** after Taylor's phone's clock is set to T+3,660,000, it permanently deletes the category Shopping (`T+3660000/0/A`), and syncs while the API's time is T+60000; afterwards the phone's clock is T+7,261,000 for a while, and Dinner is added at that moment (the clock offset already being -3,600,000, so the stamp is `T+3661000/0/A`), and after the clock goes back to T+3,660,000 it syncs again
- **THEN** the stamps of the events of the two uploads are, in order, `T+60000/0/A` and `T+60001/0/A`: at the second replacement, the remaining stamps do not include `T+3660000/0/A`, as what Shopping's tombstone records is already `T+60000/0/A`

#### Scenario: a latest stamp no record records

- **WHEN** Casey's phone has uploaded two events: `T+60000/0/B`, permanently deleting an expense Taylor's phone does not have, and `T+600000/0/B`, changing this expense's title, which is 9 minutes later than its received time, is merged as usual, and changes no unit (SYNC-15.1). After Taylor's phone syncs, it adds Dinner (`T+600000/1/A`), and syncs again
- **THEN** Dinner's stamp is 540,000 milliseconds ahead, and is replaced with `T+60001/0/A`: the latest of the remaining stamps is that tombstone's `T+60000/0/B`; no record records `T+600000/0/B`, so it does not count

#### Scenario: nothing records the latest stamp already recorded

- **WHEN** Tokyo is also a shared ledger. After Taylor's phone's clock is set to T+3,660,000, it adds Sushi in Tokyo (`T+3660000/0/A`) and Dinner in Brisbane (`T+3660000/1/A`), and a copy of the local data is kept at that moment; while the API's time is T+60000, Brisbane is synced, and Dinner is replaced with `T+60001/0/A` and uploaded. Afterwards, the API's time is T+240000, the phone's clock is T+3,840,000, the local data is switched back to that copy, and Brisbane is synced
- **THEN** Dinner becomes `T+60001/0/A` as SYNC-96.1 says; the latest stamp the phone records is still `T+3660000/1/A`, which no record and no event waiting to upload records, so it is not a remaining stamp: Sushi is replaced with `T+240000/0/A`, not `T+3660001/0/A`. Tokyo is synced afterwards, and Casey's phone has Sushi, with no records events not applied leave

#### Scenario: the version it is based on is later than the corrected time

- **WHEN** Brisbane has Dinner, and the two phones have each synced. Casey's phone changes Dinner's title to "Brunch" at T+240000 (`T+240000/0/B`) and syncs, and Taylor's phone syncs and gets this title; after Taylor's phone's clock is set to T+3,660,000, it changes the title to "Supper" (`T+3660000/0/A`), based on the version `T+240000/0/B`; after the clock is set back to T+60000 it syncs, and Casey's phone syncs again
- **THEN** the "Supper" event is replaced with `T+240001/0/A`, later than the version it is based on; Dinner's title is "Supper" on each of the two phones

#### Scenario: an event exactly at the size limit

- **WHEN** after Taylor's phone's clock is set to T+3,660,000, it renames Brisbane ten times (`T+3660000/0/A` to `T+3660000/9/A`), and one second later adds Big, with a very long note, whose event is exactly 65,536 bytes (`T+3661000/0/A`); the API's time is T+60000. It syncs
- **THEN** the stamps of the eleven events are replaced with `T+60000/0/A` to `T+60010/0/A`, one per millisecond; Big's event is still 65,536 bytes, and all eleven events are uploaded. Were the counter increased as SYNC-2.1 does, Big's would be `T+60000/10/A`, the event would be 1 byte larger, and the API would refuse the whole upload

### Requirement: SYNC-86.1 A checked stamp no longer changes

WHILE the stamp of an event waiting to upload has been checked, the mobile app SHALL no longer check or replace it, and sends it as it is at every upload, also after the app is relaunched, whatever the corrected time later becomes; only in SYNC-87.1's case is it checked again.

#### Scenario: uploading again after getting no response

- **WHEN** the API's time is T+60000, and Taylor's phone's clock is 4 minutes fast (T+300000); it stores Dinner while the phone's clock is T+540000 (`T+540000/0/A`), and syncs after the clock goes back to T+300000, the stamp being 240,000 milliseconds ahead at the check; the API stores the event, but the response does not arrive. Afterwards the phone's clock is set right to T+60000, and it syncs again
- **THEN** the stamp is now 480,000 milliseconds ahead of the corrected time, and the phone still uploads the same event again as it is: the API answers with the original sequence number, Brisbane has only this one event, and its stamp is `T+540000/0/A`; after Casey's phone syncs, it applies the event as usual, because the event is later than its received time by fewer than 10 minutes (SYNC-9.1)

#### Scenario: the same for one that has not reached the API yet

- **WHEN** the same case, except that at the first sync the upload request does not reach the API
- **THEN** the stamp of the event the second sync uploads is still `T+540000/0/A`

#### Scenario: after relaunching

- **WHEN** the same case, with the app relaunched between the two syncs
- **THEN** the stamp of the event the second sync uploads is still `T+540000/0/A`

### Requirement: SYNC-87.1 When an upload is refused with the reason clock, checks again before sending it again

IF the API refuses the upload request with the reason clock (SHARING-27.2), THEN the mobile app SHALL, after storing the new clock offset and before sending this request again, check the stamp of each event in this request again with the new corrected time, replace those ahead by more than 300,000 milliseconds as SYNC-85.1 says, and then re-encrypt: the request sent again carries the events after the check, with event IDs and order unchanged. The API did not store the refused request, so no other phone has seen the replaced stamps.

#### Scenario: the clock is set ahead only after the download

- **WHEN** the API's time is T+60000; Taylor's phone syncs, and at the moment the download's response arrives, the phone's clock is set to T+3,660,000, and then Dinner is stored (`T+3660000/0/A`)
- **THEN** the upload request carrying Dinner, whose request time is T+3,660,000, is refused with the reason clock; the phone changes the clock offset to -3,600,000, and in the request sent again Dinner's stamp is `T+60000/0/A`; that is what the API stores, and after Casey's phone syncs it has Dinner, with no records events not applied leave

#### Scenario: those that need no replacement are sent again as they are

- **WHEN** Taylor's phone adds Dinner at T+60000 (`T+60000/0/A`) and then syncs, and at the moment the download's response arrives, the phone's clock is set to T+3,660,000
- **THEN** the upload request is first refused with the reason clock, and in the request sent again Dinner's stamp is still `T+60000/0/A`

#### Scenario: the retry is refused too

- **WHEN** the request sent again is again refused by the API with the reason clock
- **THEN** the phone does not send it again, this sync ends, and Dinner's event is still waiting to upload

### Requirement: SYNC-88.1 Syncs in the background after storing a shared ledger's change

WHEN the mobile app has stored events waiting to upload for a shared ledger, whichever kind of change wrote them (SYNC-21.1), the mobile app SHALL then sync this shared ledger, with saving not waiting for the sync: the form closes as usual and the screen shows the new data as usual, however long the sync takes, whether or not there is a network, and whatever the API answers; no alert shows when the sync is not done. A save that writes no events (SYNC-26.1) does not sync, nor send any network request.

#### Scenario: after adding an expense

- **WHEN** Dinner is filled in on Brisbane's New Expense, and Add is tapped
- **THEN** the form closes; the API receives, in order, a download, an upload and a download for Brisbane (SYNC-160.2), after which there are no events waiting to upload

#### Scenario: saving does not wait for the API

- **WHEN** Dinner is added in Brisbane while the API is slow to answer; the API answers within 60 seconds (SYNC-97.1)
- **THEN** the form closes as usual, and the expense list has Dinner's card; Dinner's event is uploaded only after the API answers

#### Scenario: no network

- **WHEN** Dinner is added in Brisbane while there is no network
- **THEN** the form closes, the expense list has Dinner's card, and no alert shows; Dinner's event is waiting to upload

#### Scenario: other kinds of change

- **WHEN** Brisbane is renamed "Brissie"; Flights is added on Brisbane's Group Categories; Dinner is moved to the trash
- **THEN** after each of them, the API receives a download and an upload for Brisbane

#### Scenario: saves that write no events

- **WHEN** a personal expense Coffee run is added, Sushi is added in Tokyo, which is not a shared ledger, and then Brisbane is archived
- **THEN** the app sends no network request

### Requirement: SYNC-89.4 Each shared ledger syncs once when the app opens

WHEN the app opens, the mobile app SHALL sync each shared ledger on this phone once, archived ones included; groups that are not shared ledgers and personal data are not synced. This sync waits for that shared ledger's doorbell connection: it starts when the first attempt after the app opens connects or fails to connect, at the latest 2,000 milliseconds after the app opens (SYNC-371.1). The mobile app starts a sync for a shared ledger on this phone by itself only at these times: the app opening; after a save (SYNC-88.1); its doorbell connection being established (SYNC-371.1); a ledger notification received on the connection (SYNC-372.1); and the moment the old phone learns that the move is done (sharing's SHARING-383.1: the new phone said `done` through the room, and the old phone syncs each shared ledger it is in once). There is no timer that starts a sync at intervals, and no timed retry when a sync is not done. Time is counted in only two places, each only making a sync that is already due start a little later: the sync on the app opening waits for the connection at most 2,000 milliseconds (SYNC-371.1), and the sync on a notification is a full 5,000 milliseconds apart from the sync on the previous notification (SYNC-372.1). The only two things the mobile app repeats at intervals are retrying the doorbell connection (SYNC-373.1) and sending `ping` on an established connection (SYNC-374.1): while the app is open, the only thing sent to the API at intervals is the upgrade request of a retry, which is not an event API request and does not sync by itself. When the request's doorbell connection learns that the request has been approved (sharing's SHARING-393.2), the mobile app joins that group as sharing's SHARING-219.2 says, and syncs this newly joined shared ledger, as when it learns of the approval when the app opens.

#### Scenario: launch

- **WHEN** on Taylor's phone, Brisbane and Tokyo are each a shared ledger, and Osaka is not; the app is relaunched
- **THEN** the API receives one download each for Brisbane and for Tokyo, and no other requests

#### Scenario: coming back to the foreground from the background

- **WHEN** the app is then left in the background, and the user comes back to it
- **THEN** the API again receives one download each for Brisbane and for Tokyo

#### Scenario: not having been in the background

- **WHEN** while the app is open, iOS's Control Center is pulled down and hidden again: the app is inactive for a while, does not go to the background, and becomes active again; then an hour passes
- **THEN** the API receives no request; only when the app is later left in the background and the user comes back does it sync again

#### Scenario: receiving others' changes

- **WHEN** Casey's phone has uploaded Lunch; with the expense list open on Taylor's phone, the app is left in the background, and the user comes back to it
- **THEN** without a relaunch, the expense list has Lunch's card

#### Scenario: a change stored while offline

- **WHEN** Dinner is added in Brisbane while there is no network; after the network is back, the app is left in the background, and the user comes back to it
- **THEN** Dinner's event is uploaded

#### Scenario: an archived shared ledger

- **WHEN** after Brisbane is archived, the app is relaunched
- **THEN** the API still receives a download for Brisbane

#### Scenario: no timer starts a sync

- **WHEN** after the sync on the app opening, the app stays in the foreground for two hours, during which the Groups root screen and Expenses are viewed, and the user stores no change
- **THEN** the API receives no further request

#### Scenario: no timer while the connection is established either

- **WHEN** Brisbane's doorbell connection is established, and the sync on the app opening is done; the app stays in the foreground for two hours, the room sends no notification, and the user stores no change
- **THEN** during those two hours the API receives no request, and the phone opens no new connection either: it only sends `ping` on the connection

#### Scenario: waiting for the connection to be established

- **WHEN** the app is relaunched while the API has not yet answered the upgrade request; 1 second later the room accepts that upgrade request; then an hour passes
- **THEN** before the connection is established, the API receives no download; when it is established, the API receives one download for Brisbane; there is no second one in that hour

#### Scenario: no shared ledgers

- **WHEN** the phone has only personal data and groups that are not shared ledgers; the app is relaunched, then left in the background, and the user comes back to it
- **THEN** the app sends no network request, and this phone has no device identity (SHARING-19.2)

### Requirement: SYNC-90.1 A shared ledger has only one sync at a time

WHILE a shared ledger is syncing, the mobile app SHALL start no second sync for it; however many times a sync is called for during this time (SYNC-88.1, SYNC-89.4, SYNC-371.1, SYNC-372.1, SYNC-318.1), it syncs once more after this sync ends, so a change stored partway through a sync is uploaded without waiting for the next time the app opens. The syncs of other shared ledgers are not affected.

#### Scenario: saving again partway through a sync

- **WHEN** after Dinner is added in Brisbane, while the API has not yet answered its download, Lunch is added and Dinner's title is changed to "Supper"; only then does the API answer, fewer than 60 seconds after the download was sent (SYNC-97.1)
- **THEN** before the API answers, it receives only one request; afterwards the API receives three downloads for Brisbane in all, one at the start of each of the two syncs and one after the upload (SYNC-160.2), none of them in progress at the same time; all three events are uploaded, with sequence numbers in the order they were written

#### Scenario: another shared ledger

- **WHEN** Tokyo is also a shared ledger; while the API has not yet answered the download for Brisbane, Sushi is added in Tokyo
- **THEN** the API receives a download for Tokyo at once

### Requirement: SYNC-91.1 Two phones each make their own changes offline, and are exactly the same once online

WHEN two phones, each while there is no network, add and change the expenses, group name, members and categories of the same shared ledger, and afterwards each goes online and syncs until there are no new events, the mobile app SHALL make this shared ledger exactly the same on the two phones: the group name, the members and former members and their order, the categories and their order, and each expense's title, date, note, category, money unit and whether it is in the trash; each record has only one copy, neither of the two phones has events waiting to upload, and syncing again changes no data.

#### Scenario: each makes its own changes

- **WHEN** Brisbane has Dinner, and the two phones have each synced; while there is no network, Taylor's phone adds Lunch, changes Dinner's title to "Supper", adds the member Dana, adds the category Flights and renames Other to "Misc", and Casey's phone adds Taxi, changes Dinner's note to "Window seat", renames Blake to "Blake Chen", adds the category Hotels, archives Shopping and moves Taxi to the trash; afterwards Taylor's phone syncs, Casey's phone syncs, and Taylor's phone syncs again
- **THEN** Brisbane is exactly the same on the two phones: one copy each of three expenses, Supper (note "Window seat"), Lunch and Taxi in the trash; the members are, in order, Taylor, Casey, Blake Chen, Dana; the categories include Misc, Flights, Hotels and the archived Shopping, in the same order on each; neither of the two phones has events waiting to upload, and the API has 11 events

#### Scenario: changing the same things

- **WHEN** while there is no network, Taylor's phone at T+60000 renames Brisbane to "Brissie" and changes Dinner's amount to 120.00, and Casey's phone at T+120000 renames Brisbane to "Brisbane 2026" and changes Dinner's amount to 90.00; afterwards, whichever phone syncs first, the two each sync until there are no new events
- **THEN** the group is called "Brisbane 2026" on each of the two phones, Dinner's amount is 9000 on each, and the payments and shares are the same too

#### Scenario: the same when errors happen partway through a sync

- **WHEN** the two phones each change ten-odd things offline; after they go online, during the syncs an upload's response is lost, a download gets no response, and saving a page fails partway; afterwards the two phones sync as usual until there are no new events
- **THEN** Brisbane is exactly the same on the two phones, each record has only one copy, and each event on the API has only one copy

#### Scenario: syncing again changes nothing

- **WHEN** after the two phones each sync until there are no new events, each syncs again
- **THEN** on each of the two phones the local data is the same as before the sync, and the API has no additional events

### Requirement: SYNC-92.2 Syncs as usual after the local data goes back to an earlier state

IF this phone's local data goes back to an earlier state, for example because the system restored a backup or the user imported an earlier export file of this phone's own (backup), and its seed and group keys are still in the secure store, THEN the mobile app SHALL go on syncing from the cursor and the events waiting to upload in the local data: it downloads again from that cursor and applies what it gets, and the events waiting to upload are uploaded as usual, those the API still stores getting only their original sequence numbers; once it has synced until there are no new events, this shared ledger is exactly the same as on the other phones, with only one copy of each record. When that cursor is less than the sequence number this group on the API is cleared to, the download gets the answer that a snapshot is needed (SYNC-136.2): this phone has fallen behind, and fills in its data from a snapshot as SYNC-164.1 says.

#### Scenario: after a restore

- **WHEN** Brisbane has Dinner and Lunch on the two phones, and at that point a copy of Taylor's phone's local data is kept; then Taylor's phone adds Taxi, Casey's phone adds Coffee, and the two phones each sync until there are no new events; then Taylor's phone's local data is switched back to that copy, and it syncs
- **THEN** the download this time uses the cursor in the copy; afterwards, Brisbane on Taylor's phone is exactly the same as on Casey's phone, with one copy each of Dinner, Lunch, Taxi and Coffee

#### Scenario: the copy has an event already uploaded

- **WHEN** the copy was kept when Taylor's phone had stored Taxi and not yet uploaded it; after Taxi is uploaded, the local data is switched back to this copy, and the phone syncs
- **THEN** Taxi's event is uploaded again, the API answers with its original sequence number, and Brisbane has no extra events; the phone has no events waiting to upload

#### Scenario: no relaunch needed after an import

- **WHEN** Taylor's phone keeps a copy of the local data while its cursor is 0; then Casey's phone uploaded Lunch, and Taylor's phone syncs, has Lunch, and its cursor is 1; then this copy is imported as an export file (backup), the app is not relaunched, and the phone then syncs
- **THEN** after the switch, Brisbane is still a shared ledger, without Lunch; this sync's download is after=0, and afterwards it has Lunch again, only one copy

#### Scenario: fallen behind after a restore

- **WHEN** Taylor's phone keeps a copy of the local data while its cursor is 0; Casey's phone adds Lunch and Taxi and syncs, and Taylor's phone syncs and has the two expenses. 31 days later, the cleanup deletes these two events; then Taylor's phone's local data is switched back to that copy, Taylor's phone syncs, Casey's phone syncs, and Taylor's phone syncs again
- **THEN** in the first sync after the switch back to the copy, the download is after=0 and gets the answer that a snapshot is needed, and Taylor's phone asks the API whether there is a snapshot; in the end, Brisbane on Taylor's phone is exactly the same as on Casey's phone, with one copy each of Lunch and Taxi, and it is not waiting for a snapshot

### Requirement: SYNC-93.1 Does not sync when no API URL is set

IF this build sets no API URL, THEN the mobile app SHALL not sync, send no network request, and create no device identity; the shared ledger is used for bookkeeping as usual, and its events are kept waiting to upload.

#### Scenario: not set

- **WHEN** the build sets no API URL; Brisbane is a shared ledger, the app is relaunched, Dinner is added, and then the app is left in the background and the user comes back to it
- **THEN** Dinner is stored, and its event is waiting to upload; the app sends no network request

### Requirement: SYNC-94.1 Records a group key's key epoch when storing it

WHEN the mobile app stores the group key of a key epoch for a shared ledger, the mobile app SHALL write it as the entry of SYNC-66.1, with the same settings as the seed's entry (SHARING-20.1), and make this phone's key epoch in this shared ledger, as the local data records it, the greatest of the epochs stored this way; it is 1 while none has been stored. The mobile app learns this epoch only from the local data, and does not look for it in the secure store: the secure store cannot list the entries it has. Only right before getting keys from the API does it read the key of the next epoch by name (sharing's SHARING-278.1).

#### Scenario: storing a newer epoch

- **WHEN** Brisbane's key epoch on the API is 2; the group key of Brisbane's key epoch 2 is stored for Taylor's phone, and it adds Dinner, then syncs
- **THEN** the secure store has `group-key.<Brisbane's group ID>.2`, whose value is that key's 64 lowercase hexadecimal characters, with the same settings as the seed's entry; there is only one upload request, and its key epoch is 2

#### Scenario: storing an older epoch afterwards

- **WHEN** next, another group key, of Brisbane's key epoch 1, is stored for it, and it adds Lunch, then syncs
- **THEN** the upload request's key epoch is still 2

#### Scenario: after relaunching

- **WHEN** after the group key of key epoch 2 is stored for Taylor's phone, the app is relaunched, and it adds Dinner, then syncs
- **THEN** the upload request's key epoch is 2

#### Scenario: an entry only in the secure store

- **WHEN** Brisbane's key epoch on the API is 1; `group-key.<Brisbane's group ID>.2` is written directly into Taylor's phone's secure store, not stored in the way above; it adds Dinner, then syncs
- **THEN** there is only one upload request, and its key epoch is 1

### Requirement: SYNC-95.1 Does not upload when there is no group key

IF this phone does not have the group key of its key epoch in a shared ledger, or the secure store reports an error when read, THEN the mobile app SHALL not upload when syncing this shared ledger, keep all the events waiting to upload, and try again later.

#### Scenario: no key

- **WHEN** Taylor's phone's secure store has no group key for Brisbane, and it adds Dinner, then syncs
- **THEN** the API receives only the download request; Dinner is stored, and its event is still waiting to upload. Later, the secure store has `group-key.<Brisbane's group ID>.1`, the phone syncs again, and the event is then uploaded

#### Scenario: the secure store cannot be read for the moment

- **WHEN** the secure store reports an error when read (for example, the phone has not been unlocked since it restarted), and Taylor's phone adds Dinner, then syncs; later it can be read, and the phone syncs again
- **THEN** after the first sync, Dinner's event is still waiting to upload, and the secure store is unchanged; the second sync uploads it

### Requirement: SYNC-96.1 When its own event waiting to upload is downloaded, uses the stamp of the copy on the API

WHEN the mobile app applies a downloaded page, and an event in it that can be applied is one this phone uploaded itself, whose event ID is also that of one of its events waiting to upload, the mobile app SHALL, before checking stamps (SYNC-84.1), replace the stamp of that event waiting to upload with the one of the copy on the API, replacing it together in the places in the local data that record that original stamp (the same places SYNC-85.1 replaces it in), and treat the event as checked (SYNC-86.1); it is still waiting to upload and is uploaded as usual, and the API answers only with its original sequence number (SYNC-77.1). So after the local data goes back to an earlier state (SYNC-92.2), an event the API already has does not end up with a different stamp on this phone.

#### Scenario: the copy has an event not yet checked

- **WHEN** Brisbane has Dinner. Taylor's phone's clock is set to T+3,660,000, and Dinner's title is then changed to "Supper" (`T+3660000/0/A`), at which point a copy of the local data is kept; the phone syncs when the API's time is T+60000, and this event is uploaded with its stamp replaced by `T+60000/0/A`. Casey's phone changes the title to "Brunch" at T+180000 (`T+180000/0/B`) and syncs. Then, with the API's time at T+240000 and Taylor's phone's clock at T+3,840,000, the local data is switched back to that copy, and the two phones each sync once
- **THEN** Taylor's phone downloads its own event, and the stamp of "Supper" becomes `T+60000/0/A`, not replaced again by one at T+240000; it then applies `T+180000/0/B`, so Dinner's title is "Brunch" on the two phones; Taylor's phone has no events waiting to upload, and the API still has only these two events

### Requirement: SYNC-97.1 A request whose response does not come is given up after 60 seconds

IF a request sent during a sync has not finished receiving its response 60 seconds after it was sent, THEN the mobile app SHALL give up this request and treat it as having got no response (downloads follow SYNC-71.4, uploads follow SYNC-78.2), so this sync ends, all the events waiting to upload are kept, and this shared ledger syncs as usual afterwards (SYNC-90.1); a response that arrives after the request is given up does not count: it is not applied, nor treated as a confirmation. Each request sent has its own 60 seconds: the time the API asks the phone to wait (SHARING-28.1) is not counted in them, and the retry sent after that wait and the retry sent after the clock is corrected (SHARING-27.2) start counting again.

#### Scenario: the download never gets a response

- **WHEN** Taylor's phone adds Dinner in Brisbane, and the API never answers its download; after 50 seconds, the user leaves the app and comes back; another 15 seconds pass
- **THEN** on coming back to the app, the API has still received only that one download; after that, the API receives the second download for Brisbane, and Dinner's event is still waiting to upload. After the API starts answering, Dinner's event is uploaded

#### Scenario: the upload never gets a response

- **WHEN** Taylor's phone adds Dinner in Brisbane, and the API answers the download and also stores the uploaded event, but never answers that upload; after 65 seconds, the user leaves the app and comes back
- **THEN** Dinner's event is still waiting to upload; after the user comes back to the app, the API receives another download and another upload. After the API starts answering, the phone has no events waiting to upload, and the API has only one event for Dinner

#### Scenario: the response arrives after the request is given up

- **WHEN** Casey's phone uploaded Lunch; Taylor's phone comes back to the app, and the API leaves its download unanswered, answering only after 65 seconds
- **THEN** Taylor's phone does not have Lunch, and sends no other request; only after it comes back to the app once more does it have Lunch

#### Scenario: the retry after the wait starts counting again

- **WHEN** Casey's phone uploaded Lunch; Taylor's phone comes back to the app, and the API refuses its download with the reason too many requests, saying to wait 50,000 milliseconds; after waiting, the phone sends it again, and the API answers only after 30 seconds
- **THEN** Taylor's phone has Lunch: 80 seconds have passed since the first sending, but only 30 seconds since the retry; the API receives only these two downloads in all

### Requirement: SYNC-98.7 Judging a snapshot's content

WHEN judging whether a value is a snapshot's content, the domain package SHALL report that it can be imported, that it cannot be imported, or an unsupported format version: when the value's snapshot format version, or the greatest event format version among the events it covers, is an integer larger than 1, it reports an unsupported format version and looks at nothing else; otherwise it can be imported only when it meets these rules, and cannot be imported when it does not. The value and every level inside it have exactly the fields and types that the snapshot type of `packages/domain` sets, no more and no fewer; the two format versions are both 1; the group ID is not the empty string; the sequence number it covers is an integer between 0 and 9,007,199,254,740,991; each record's kind is expense, category, group, member, invite, "not a duplicate", roster or repayment, and its ID is not the empty string; the group ID, the category ID of Uncategorized, the ID of each record and the IDs in the values of units follow SYNC-451.1, the group ID, the ID of the group record, the ID of each member record, and the member ID and user ID each roster record represents follow SYNC-467.1, the ID of an invite follows SYNC-80.2's rules for codes, the ID of a roster record follows SYNC-250.2's rules for IDs, and there is only one record of any one kind and ID; a record with a tombstone is an expense, a category or a repayment, and has no unit at all, its place for units being empty, so invites have no tombstone: a revoked invite is not in the snapshot (SYNC-114.3), and nor do "not a duplicate" records and roster records: they cannot be permanently deleted (SYNC-200.1, SYNC-250.2); a record without a tombstone has at least one unit, and only units this kind of record has, the value of each unit follows SYNC-5.2, SYNC-6.2, SYNC-80.2, SYNC-200.1, SYNC-250.2, SYNC-380.1 and SYNC-381.1, the text in the values of units follows SYNC-468.1, the currencies of expenses' and repayments' money units are all in the currency table (SYNC-7.2), an expense's payments and shares each add up to the amount, and the sum of the amounts of a split's rows is no greater than the amount (SYNC-8.2); every stamp, those of units, of tombstones and of creation, follows SYNC-4.5's rules for stamps; "whether it is a record that already existed when the group became a shared ledger" is a boolean; there is exactly one record whose kind is group, and its ID is the snapshot's group ID; the category ID of Uncategorized refers to a category in the snapshot that is not deleted, whose name is "Uncategorized", whose color is `#757575`, and which is not archived. The order of the records does not affect the judging.

#### Scenario: a snapshot that can be imported

- **WHEN** the snapshot's two format versions are both 1, the group ID is `9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8`, the sequence number it covers is 0 or 9007199254740991, the records are the group `9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8` (name "Brisbane") and the category `cat-none` ("Uncategorized", `#757575`, not archived), and the category ID of Uncategorized is `cat-none`; or there are also Dinner, the member Blake (ID `3f2c1d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f`, name "Blake", removed from the group), the expense Taxi with only one unit, title, the expense Fuel with only a tombstone, and the category Hotels with only a tombstone; or there is in addition the invite `3q2-7wEjRWeJq83vEjRWeA`, whose link's value is the secret `AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8` and the expiry time 1795588320000, or the expiry time 0; or there is in addition the roster record `phone-b`, the value it represents being Blake's member ID `3f2c1d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f`, the user ID `a5e70000-0000-4000-8000-00000000000b` and the box public key `bc908a559c76aef30842db38b5e1844f63847c087cf94b793fe477da10d44e75`; or the same records in another order
- **THEN** each can be imported

#### Scenario: an unsupported format version

- **WHEN** the snapshot's format version is 2; or its format version is 1, and the greatest event format version among the events it covers is 2; or its format version is 3, it carries fields that format version 1 does not have, and its records also break the rules
- **THEN** each reports an unsupported format version, not that it cannot be imported

#### Scenario: not a snapshot

- **WHEN** what is given to be judged is null, a piece of text, a number or an array
- **THEN** it cannot be imported

#### Scenario: the format version is not a positive integer

- **WHEN** the snapshot has no format version, or its format version is 0, -1, 1.5 or the text `1`; or the greatest event format version among the events it covers is 0, 1.5 or the text `1`
- **THEN** it cannot be imported

#### Scenario: missing or extra fields

- **WHEN** the snapshot lacks the group ID, the sequence number it covers, the category ID of Uncategorized or the records; it carries an extra name; the records are not an array; a record is not an object, but null, a piece of text or an array; a record lacks the creation stamp or "whether it is a record that already existed when the group became a shared ledger", or carries an extra item; a unit lacks its stamp, or also carries the version it is based on
- **THEN** none can be imported

#### Scenario: the group ID and the sequence number it covers

- **WHEN** the group ID is the empty string or the number 7; the sequence number it covers is -1, 1.5, 9007199254740992 or the text `0`
- **THEN** none can be imported

#### Scenario: the records' kinds and IDs, and duplicates

- **WHEN** a record's kind is `settlement`, or its ID is the empty string; or Dinner appears two times, with the same content or different content
- **THEN** none can be imported; when an expense and a category have the same ID, it can be imported

#### Scenario: units and tombstones

- **WHEN** a record has neither units nor a tombstone; it has a tombstone and units; a member or a group has a tombstone; a member's record carries "whether it is archived"; "whether it is a record that already existed when the group became a shared ledger" is the text `yes`
- **THEN** none can be imported

#### Scenario: the values of units

- **WHEN** Dinner's title is the empty string; the currency of its money unit is `XYZ`; its amount is 10001 and its shares add up to 10000; a category's color is `red`; a member's "whether it is removed from the group" is the text `true`
- **THEN** none can be imported

#### Scenario: stamps

- **WHEN** the counter of a unit's stamp is -1, the device ID of a record's creation stamp is `phone a`, or the milliseconds of a tombstone are 1000.5
- **THEN** none can be imported

#### Scenario: invites

- **WHEN** the invite's ID is `3q2-7wEjRWeJq83vEjRWe`, 21 characters, or `3q2-7wEjRWeJq83vEjRWeB`, whose last character is not one that 16 bytes written this way can end with; its secret is one character short; its expiry time is 1.5; the link's value carries an extra item; it also carries the unit "name"; or it has only a tombstone, and no units
- **THEN** none can be imported

#### Scenario: a "not a duplicate" record

- **WHEN** the snapshot also has a "not a duplicate" record `pair-1`, whose "the two expenses" has the value `dinner` and `taxi`; or the ones it names are `fuel` and `ghost`, one with only a tombstone in the snapshot, the other not in the snapshot
- **THEN** each can be imported

#### Scenario: "not a duplicate" records that break the rules

- **WHEN** a "not a duplicate" record's "the two expenses" has only one ID, has three, has two that are the same, or one of them is the empty string; it also carries the unit "name"; it has no units; or it has only a tombstone
- **THEN** none can be imported

#### Scenario: roster records

- **WHEN** a roster record's ID is `phone b`; its box public key is one character short, or is uppercase; its member ID is the empty string; the value it represents carries an extra item; it also carries the unit "name"; or it has only a tombstone, and no units
- **THEN** none can be imported; when the member ID it represents is a member not in the snapshot, it can be imported

#### Scenario: a repayment

- **WHEN** the snapshot also has Blake's repayment, with all three units; or it has only one unit, the date; or it has only a tombstone; or its payer is `ghost`, a member not in the snapshot
- **THEN** each can be imported

#### Scenario: repayments that break the rules

- **WHEN** Blake's repayment's amount is 0; its currency is `XYZ`; its payer and its receiver are each `blake`; its money unit carries an extra item, "payments"; its date is `2025-02-30`; it also carries the unit "title"; or it has a tombstone and units
- **THEN** none can be imported

#### Scenario: stores and splits

- **WHEN** Dinner in the snapshot also carries the store Starbucks; or the store's value is no store; or Taxi has only one unit, the store; or Dinner's money unit carries Dinner's items
- **THEN** each can be imported

#### Scenario: stores and splits that break the rules

- **WHEN** the store name of Dinner's store is the empty string; its latitude is 91; it has only a latitude and no longitude; the people sharing in Dinner's split are empty; the split's two rows are 4002 and 6000, whose sum is larger than 10001; or a member's record carries "store"
- **THEN** none can be imported

#### Scenario: the group record

- **WHEN** the snapshot has no record whose kind is group; it has two, one whose ID is the snapshot's group ID `9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8`, the other's being `1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d`; or it has only one, whose ID is `1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d`
- **THEN** none can be imported

#### Scenario: Uncategorized

- **WHEN** the category ID of Uncategorized is an ID not in the snapshot; it is the ID of the expense Dinner; the category it refers to has only a tombstone; the category it refers to lacks "whether it is archived"; its name is "Other"; its color is `#C62828`; or it is archived
- **THEN** none can be imported

### Requirement: SYNC-99.1 Merges a record in a snapshot into the phone's record

WHEN a record in a snapshot is merged into the same record on the phone, the domain package SHALL give the same result as merging together all the events that each of the two sides has merged (SYNC-11.1 to SYNC-13.1, SYNC-19.2, SYNC-80.2, SYNC-250.2, SYNC-382.1 to SYNC-388.1, SYNC-470.1, SYNC-471.1): when the phone does not have this record, the result is the snapshot's record; when either of the two sides has a tombstone, the result has only a tombstone, and when the two sides each have one, the one with the later stamp stays; otherwise, for each unit, the value and stamp of the side whose stamp is later stay, a unit only one side has stays as it is, and when the stamps are the same, the greater value stays. The creation stamp: when the snapshot's record is a record that already existed when the group became a shared ledger, the snapshot's is used, and the result is such a record too; otherwise, when the phone's record is such a record, the phone's stays, and the result is such a record too; when neither of the two is, the earlier one stays. It also reports the latest stamp the phone has seen: the latest among the one it had seen before and every stamp of this record in the snapshot (those of its units, of its tombstone and of its creation). The data given is not altered; when the two records' kinds or IDs differ, it throws an error and returns no result.

#### Scenario: the phone does not have this record

- **WHEN** the phone does not have Dinner, and the latest stamp it has seen is `500/0/phone-b`; the stamps of the six units of the snapshot's Dinner are all `1000/0/phone-a`, and so is its creation stamp, and it is not a record that already existed when the group became a shared ledger
- **THEN** the result is the snapshot's record; the latest stamp seen is `1000/0/phone-a`

#### Scenario: the later unit stays for each

- **WHEN** the title of the phone's Dinner was changed to "Late dinner" at `3000/0/phone-b`; the title of the snapshot's Dinner was changed to "Supper" at `2000/0/phone-a`, and its note to "Window seat" at `2500/0/phone-a`
- **THEN** the title is "Late dinner", with the stamp `3000/0/phone-b`, the note is "Window seat", with the stamp `2500/0/phone-a`, and the other four units are unchanged

#### Scenario: a unit only one side has

- **WHEN** the phone's Dinner has only one unit, the title "Supper" at `2000/0/phone-b`; the snapshot's Dinner has all six units
- **THEN** the result has all six units, with the title "Supper" and the stamp `2000/0/phone-b`; the other way round, when the phone has all six units and the snapshot only that title, the result is the same

#### Scenario: the same stamp

- **WHEN** the stamps of the titles of the phone's and the snapshot's Dinner are each `2000/0/phone-a`, the values being "Supper" and "Late dinner"
- **THEN** "Supper" stays, whichever side is the phone's

#### Scenario: tombstones

- **WHEN** the snapshot's Dinner has only a tombstone at `2000/0/phone-a`, and the title of the phone's Dinner was changed at `3000/0/phone-b`; or the other way round; or the two sides each have only a tombstone, with the stamps `2000/0/phone-a` and `2500/0/phone-b`
- **THEN** the result of each of the first two cases is only the tombstone at `2000/0/phone-a`, with no units at all; in the third case, the tombstone is `2500/0/phone-b`

#### Scenario: invites

- **WHEN** the phone and the snapshot have the same invite, the stamp of its link being `2000/0/phone-a` on each, and the values being the two with the expiry times 1795588320000 and 1795588320001; or the phone's record has only a tombstone at `2500/0/phone-b`, and the snapshot's has the link at `3000/0/phone-a`
- **THEN** in the former case, the value with the expiry time 1795588320001 stays, whichever side is the phone's; in the latter, there is only the tombstone at `2500/0/phone-b`, and no link

#### Scenario: the creation stamp

- **WHEN** neither of the two sides is a record that already existed when the group became a shared ledger, and the creation stamps are the phone's `1500/0/phone-b` and the snapshot's `1000/0/phone-a`, or the two swapped; the snapshot's is `2000/0/phone-a` and it is a record that already existed then, while the phone's is `1000/0/phone-b` and it is not; the phone's is `2000/0/phone-b` and it is a record that already existed then, while the snapshot's is `1000/0/phone-a` and it is not; the two sides are each records that already existed then, the phone's being `1000/0/phone-b` and the snapshot's `2000/0/phone-a`
- **THEN** the creation stamps are, in order, `1000/0/phone-a`, `1000/0/phone-a`, `2000/0/phone-a`, `2000/0/phone-b`, `2000/0/phone-a`; the results of the first two cases are not records that already existed then, and those of the last three are

#### Scenario: the latest stamp seen

- **WHEN** the stamp seen is `5000/0/phone-b`, and the latest stamp in this record of the snapshot is a unit's `6000/0/phone-a`; the stamp seen is `7000/0/phone-b`; this record of the snapshot has only a tombstone at `6500/0/phone-a`; the units of this record of the snapshot are all earlier than the phone's and none of them stays, the latest of them being `6000/0/phone-a`, and the stamp seen is `5000/0/phone-b`
- **THEN** the latest stamps seen are, in order, `6000/0/phone-a`, `7000/0/phone-b`, `6500/0/phone-a` (when the stamp seen is `5000/0/phone-b`), `6000/0/phone-a`

#### Scenario: the same as merging events

- **WHEN** 150 events that can be applied are generated with random numbers from a fixed seed, with only 12 different stamps, some of the events permanently deleting; they are divided at random into two piles 50 times, some events being in each of the two piles; each time, one pile is merged into the snapshot's records, the other into the phone's records, and then each record of the snapshot is merged into the phone's
- **THEN** each time, each record's units, stamps and tombstone are exactly the same as the result of merging all 150 events, and its creation stamp is the earliest stamp among this record's events; merging the same snapshot again leaves the result unchanged

#### Scenario: does not alter the data given

- **WHEN** the snapshot's Dinner is merged into the phone's Dinner
- **THEN** the two records given are each the same as before the merge

#### Scenario: another record

- **WHEN** the snapshot's other expense Fuel, or a record whose kind is category and whose ID is the same as Dinner's, is merged into the phone's Dinner
- **THEN** it throws an error

### Requirement: SYNC-100.1 Judging the snapshot API's request body, responses and refusals

The domain package SHALL judge whether a value is a given kind of request body or response of the snapshot API; the API checks each request uploading a chunk with it (SYNC-103.2), and the mobile app checks the API's responses with it: the body of the request uploading a chunk, the response that it is stored, the response saying which snapshot there is, the response with a chunk, and the snapshot API's own refusals. A value is one only when it has exactly the fields and types of that kind, and nothing else: the body of the request uploading a chunk is the snapshot's four items, that is, the recipient device ID, the key epoch, the sequence number it covers and the chunk count, and this chunk's content; the response that it is stored is the snapshot ID and that chunk's number; the response saying which snapshot there is is the snapshot ID, the uploader's device ID, the key epoch, the sequence number it covers and the chunk count; the response with a chunk is that chunk's content; a refusal is its reason, no snapshot or snapshots full. Snapshot IDs and device IDs are lowercase version 4 UUIDs, the key epoch is an integer between 1 and 9,007,199,254,740,991, the sequence number it covers is an integer between 0 and 9,007,199,254,740,991, the chunk count is an integer between 1 and 64, the number is an integer between 0 and 63, and the content is 41 to 262,144 bytes written in lowercase hexadecimal. The status code of no snapshot is 404, and that of snapshots full is 413.

#### Scenario: the body of the request uploading a chunk

- **WHEN** the value is the recipient device ID `7c9e6679-7425-40de-944b-e07fc1f90ae7`, key epoch 1, covered sequence number 0, chunk count 1 and content of 41 bytes; or the key epoch is 9007199254740991, the covered sequence number is 9007199254740991, the chunk count is 64, and the content is 262,144 bytes; or the five fields are in another order
- **THEN** each is one

#### Scenario: not the body of the request uploading a chunk

- **WHEN** the value is not an object; lacks any one of the five items; carries an extra snapshot ID, number or name; the recipient device ID is uppercase, version 1 or not text; the key epoch is 0, 1.5 or the text `1`; the covered sequence number is -1, 1.5, 9007199254740992 or the text `0`; the chunk count is 0, 65, 1.5 or the text `3`; or the content is empty text, 40 bytes, 262,145 bytes, uppercase, an odd number of characters, Base64, or not text
- **THEN** none is one

#### Scenario: the response that it is stored

- **WHEN** the value is a snapshot ID and number 0 or 63; or the number is -1, 64, 1.5 or the text `0`, the snapshot ID is malformed, one item is missing, it carries extra content, or it is not an object
- **THEN** each of the first two is one; none of the others is

#### Scenario: the response saying which snapshot there is

- **WHEN** the value is a snapshot ID, an uploader's device ID, key epoch 1, covered sequence number 0 and chunk count 1; or the key epoch is 2, the covered sequence number is 9007199254740991, and the chunk count is 64; or it lacks any one of the five items, carries an extra recipient device ID or content, the snapshot ID or device ID is malformed, the key epoch is 0, the covered sequence number is -1, the chunk count is 0 or 65, or it is not an object
- **THEN** each of the first two is one; none of the others is

#### Scenario: the response with a chunk

- **WHEN** the value carries only content of 41 bytes or 262,144 bytes; or the content is 40 bytes, 262,145 bytes, uppercase or not text, it carries an extra number, or it is not an object
- **THEN** each of the first two is one; none of the others is

#### Scenario: a refusal

- **WHEN** the value is a refusal with the reason no snapshot, or a refusal with the reason snapshots full
- **THEN** each is one; their status codes are 404 and 413 respectively

#### Scenario: not a refusal of the snapshot API

- **WHEN** the refusal carries an extra item; the reason is not a member, key epoch, group full, or sharing's invalid body; the reason differs in case or has one extra space at the end; or the value is not an object
- **THEN** none is one

### Requirement: SYNC-101.1 The zeroth chunk starts a snapshot

WHEN a member phone uploads the zeroth chunk of a snapshot, this group has no snapshot with this snapshot ID, and the request is not refused by SYNC-103.2, SYNC-105.1 to SYNC-107.1 and SYNC-110.1, the API SHALL do all of these together: delete the snapshot this group has been storing for this recipient phone, whether it is complete or not and whoever uploaded it; record this snapshot's snapshot ID, the uploader's device ID and the four items the request carries; store this chunk's content as it is; then answer that it is stored, the response carrying the snapshot ID and number 0. The API does not look at whether the recipient device ID is that of a member phone, or whether it has registered. This group's snapshots for other phones, other groups' snapshots, and each group's member phones, key epoch, events and progress do not change.

#### Scenario: starting S

- **WHEN** Taylor's phone uploads S's zeroth chunk
- **THEN** the API answers that it is stored (200), the response carrying S's snapshot ID and number 0; Casey's phone, asking whether there is a snapshot, is refused with the reason no snapshot: S is not complete yet

#### Scenario: a snapshot with only one chunk

- **WHEN** Taylor's phone uploads S2's zeroth chunk, S2 having 1 chunk in all
- **THEN** Casey's phone gets S2 when it asks whether there is a snapshot

#### Scenario: the recipient phone is not a member phone yet

- **WHEN** Casey's phone has registered, and is not a member phone of Brisbane; Taylor's phone uploads S for it; it also uploads the zeroth chunk of a snapshot for the device ID `4b1d7a52-6f0e-4c83-9a2b-5d3e8f7c1a90`, which has never registered
- **THEN** each request gets the answer that it is stored; later Casey's phone becomes a member phone, and gets S when it asks whether there is a snapshot

#### Scenario: replacing the one stored before

- **WHEN** Taylor's phone has uploaded S; after that, another member phone uploads S2's zeroth chunk, S2 also being for Casey's phone
- **THEN** the API answers that it is stored; Casey's phone, asking whether there is a snapshot, is refused with the reason no snapshot, and so is downloading the zeroth chunk with S's snapshot ID; the content of none of S's chunks can be found in the database

#### Scenario: two starting at the same time

- **WHEN** Taylor's phone and another member phone each send their requests to an API of their own, the two APIs connected to the same real PostgreSQL; for 10 rounds in a row, in each round the two phones each upload, at the same time, the zeroth chunk of a snapshot for Casey's phone, each snapshot having only 1 chunk
- **THEN** in each round, the two requests each get the answer that it is stored; afterwards Brisbane stores only one of them for Casey's phone: it is the one Casey's phone gets when it asks, and the content of the other cannot be found in the database

#### Scenario: each recipient gets its own

- **WHEN** Taylor's phone has uploaded S for Casey's phone; Casey's phone uploads S2 for Taylor's phone; after Taylor's phone creates Tokyo and records Casey's phone as a member phone of it, it uploads S3 for Casey's phone in Tokyo
- **THEN** Casey's phone gets S in Brisbane and S3 in Tokyo; Taylor's phone gets S2 in Brisbane

#### Scenario: events and progress do not change

- **WHEN** Brisbane has events A and B, and Taylor's phone's progress is cursor 2 and T+1,000; it uploads S at T+2,000 (covering sequence number 2)
- **THEN** downloading from cursor 0 still gets A and B; the progress recorded for Taylor's phone is the same before and after uploading S

### Requirement: SYNC-102.1 The other chunks are stored in a started snapshot, each chunk only once

WHEN a member phone uploads a chunk, this group has a snapshot with this snapshot ID, and the request is not refused by SYNC-103.2, SYNC-105.1, SYNC-107.1 and SYNC-110.1, the API SHALL store the content as it is when this snapshot does not have the chunk with this number yet, and, when it already has it, not store it again, the original content not changing; in each of the two cases it answers that it is stored, the response carrying the snapshot ID and this number. Whatever order the chunks arrive in, however many times the same chunk arrives, and when chunks arrive together, each chunk is stored only once; the same holds when the zeroth chunk arrives again, which does not start this snapshot over. The key epoch is not checked at this point: after the group's key epoch changes, a started snapshot is still received to the end.

#### Scenario: uploading S

- **WHEN** Taylor's phone uploads S
- **THEN** the three requests each get the answer that it is stored, the responses carrying numbers 0, 1 and 2 respectively; Casey's phone gets S when it asks whether there is a snapshot: its snapshot ID, Taylor's phone's device ID, key epoch 1, covered sequence number 0 and chunk count 3; downloading its zeroth chunk and chunks 1 and 2 after that gets content exactly the same as the content uploaded

#### Scenario: content as it is

- **WHEN** the content of S's three chunks is 41 `00` bytes, the 256 bytes `00` to `ff`, and 262,144 random bytes respectively
- **THEN** each is stored; the content downloaded is exactly the same as the content uploaded

#### Scenario: uploading again

- **WHEN** after uploading S, Taylor's phone uploads its first chunk again with other content, then uploads its zeroth chunk with other content
- **THEN** each of the two uploads gets the answer that it is stored; the three chunks Casey's phone downloads still have the original content

#### Scenario: the order

- **WHEN** Taylor's phone uploads S's zeroth chunk, chunk 2 and chunk 1, in that order
- **THEN** each gets the answer that it is stored; before the first chunk is uploaded, Casey's phone, asking whether there is a snapshot, is refused with the reason no snapshot; after that, it gets S

#### Scenario: arriving together

- **WHEN** after S has started, five requests from Taylor's phone arrive together, each of them S's first chunk, each with different content
- **THEN** the five each get the answer that it is stored; the database has the content of only one of the requests, stored in one copy

#### Scenario: the group's key epoch changed

- **WHEN** Taylor's phone has uploaded S's zeroth chunk; after that, Brisbane's key epoch is 2; it then uploads S's first chunk and chunk 2, the requests still carrying key epoch 1
- **THEN** each gets the answer that it is stored; Casey's phone gets S, with key epoch 1

### Requirement: SYNC-103.2 A snapshot API request is malformed

IF, in a request of the snapshot API, the group ID or snapshot ID is not a lowercase version 4 UUID, the number is not an integer between 0 and 63 written in decimal (with no sign, decimal point or extra 0s), the URL carries a query, the body of a request uploading a chunk is not JSON in UTF-8 or the value it writes is not the body of the request uploading a chunk (SYNC-100.1), or the uploaded number is no smaller than the chunk count the request carries, THEN the API SHALL refuse it with the reason invalid body, and store nothing and delete nothing. So a chunk of more than 262,144 bytes and a snapshot of more than 64 chunks cannot be stored. A number written with `%` in the path does not reach this point: it is refused because of the signature (SHARING-34.2).

#### Scenario: the form of the group ID and the snapshot ID

- **WHEN** Taylor's phone uploads a chunk, asks whether there is a snapshot or downloads a chunk with the group ID being the uppercase `9B2F6C1E-8D47-4F3A-B1C5-2E7D90A4F6B8`, the version 1 `9b2f6c1e-8d47-1f3a-b1c5-2e7d90a4f6b8` or `brisbane`; or uploads a chunk or downloads a chunk with the snapshot ID being uppercase, version 1, without hyphens, or `snapshot-1`
- **THEN** each is refused with the reason invalid body (400)

#### Scenario: the form of the number

- **WHEN** S is stored complete; Taylor's phone uploads, and Casey's phone downloads, a chunk of S with the number written as `-1`, `01`, `1.0`, `1e0`, `0x1`, `64`, `one`, or `9007199254740992`
- **THEN** each is refused with the reason invalid body; with the number written as `1`, the API answers as usual

#### Scenario: a number written with `%`

- **WHEN** S is stored complete; Taylor's phone uploads, and Casey's phone downloads, a chunk of S with the number written as `%31`, and the path signed is exactly this one
- **THEN** each is refused with the reason signature, not invalid body

#### Scenario: with a query

- **WHEN** S is stored complete; Taylor's phone adds `?x` or `?index=1` to the URL when uploading S's first chunk; Casey's phone adds `?x` or `?device=7c9e6679-7425-40de-944b-e07fc1f90ae7` when asking whether there is a snapshot, and `?x` when downloading the first chunk
- **THEN** each is refused with the reason invalid body; sent again without the query, each is answered as usual

#### Scenario: the uploaded body is not JSON, or not the body of the request uploading a chunk

- **WHEN** the body of the request uploading S's zeroth chunk is empty, `hello`, the bytes `fffe7b7d`, which are not UTF-8, an array or `null`; lacks the recipient device ID, the key epoch, the covered sequence number, the chunk count or the content; carries an extra name; the recipient device ID is uppercase; the key epoch is 0; the covered sequence number is -1; the chunk count is 0 or 65; or the content is 40 bytes, 262,145 bytes, uppercase or Base64
- **THEN** each is refused with the reason invalid body, and Brisbane has no snapshot; sending again afterwards with a well-formed body gets the answer that it is stored

#### Scenario: the number no smaller than the chunk count

- **WHEN** S has started; Taylor's phone uploads S's chunk numbered 3, the request carrying chunk count 3; it also uploads number 1 of a snapshot with chunk count 1
- **THEN** each is refused with the reason invalid body

#### Scenario: a phone that is not a member phone

- **WHEN** Casey's phone is not a member phone of Brisbane; its body is `{}` when it uploads a chunk, and it adds `?x` to the URL when it asks whether there is a snapshot
- **THEN** each is refused with the reason invalid body, rather than not a member

### Requirement: SYNC-104.1 A snapshot not started cannot receive later chunks

IF a member phone uploads a chunk whose number is not 0, and this group has no snapshot with this snapshot ID, THEN the API SHALL refuse it with the reason no snapshot, and store nothing: this snapshot was replaced or deleted, or never started.

#### Scenario: never started

- **WHEN** Taylor's phone uploads S's first chunk, S's zeroth chunk never having been uploaded
- **THEN** it is refused with the reason no snapshot (404); Brisbane has no snapshot, and the content of that chunk cannot be found in the database

#### Scenario: after it is replaced

- **WHEN** Taylor's phone has uploaded S's zeroth chunk; another member phone uploads S2's zeroth chunk, S2 also being for Casey's phone; Taylor's phone then uploads S's first chunk
- **THEN** it is refused with the reason no snapshot; S2 does not change

#### Scenario: after it is deleted

- **WHEN** Taylor's phone has uploaded S's zeroth chunk and chunk 1; Casey's phone downloads Brisbane's events from cursor 0 (SYNC-111.1); Taylor's phone then uploads S's second chunk
- **THEN** it is refused with the reason no snapshot

#### Scenario: another group's snapshot ID

- **WHEN** Taylor's phone has uploaded S's zeroth chunk in Brisbane; it creates Tokyo, uploads the first chunk in Tokyo with S's snapshot ID, then uploads the zeroth chunk
- **THEN** the former is refused with the reason no snapshot; the latter starts another snapshot in Tokyo, and Brisbane's S does not change

### Requirement: SYNC-105.1 Not matching a started snapshot, or a covered sequence number greater than the group's latest sequence number

IF the snapshot ID of a request uploading a chunk is that of a snapshot this group already has, and the phone sending the request is not the phone that uploaded it, or any one of the four items the request carries differs from the one recorded for it; or the request is to start a snapshot (SYNC-101.1), and the sequence number it covers is greater than the group's latest sequence number, THEN the API SHALL refuse it with the reason invalid body, store nothing, and leave the original snapshot unchanged.

#### Scenario: the four items do not match

- **WHEN** Taylor's phone has uploaded S's zeroth chunk (for Casey's phone, key epoch 1, covering sequence number 0, 3 chunks in all); it uploads S's first chunk with the recipient device ID changed to its own, with key epoch 2, with chunk count 4, or with covered sequence number 1 (Brisbane has one event at this point); then it uploads S's zeroth chunk with the same four kinds of request
- **THEN** the eight requests are each refused with the reason invalid body (400); S still has only its zeroth chunk, with its content unchanged

#### Scenario: a snapshot another phone uploaded

- **WHEN** Taylor's phone has uploaded S's zeroth chunk; Casey's phone uploads the first chunk with S's snapshot ID and the same four items
- **THEN** it is refused with the reason invalid body; S still has only its zeroth chunk

#### Scenario: a covered sequence number greater than the group's latest sequence number

- **WHEN** Brisbane has three events; Taylor's phone uploads the zeroth chunks of three snapshots, covering sequence numbers 4, 9007199254740991 and 3 respectively
- **THEN** the first two are refused with the reason invalid body; the third gets the answer that it is stored

#### Scenario: after an event is stored

- **WHEN** Brisbane has no events, and Taylor's phone's upload of the zeroth chunk of a snapshot covering sequence number 1 is refused; after that, an event is stored, and it uploads that chunk again as it is
- **THEN** it gets the answer that it is stored

### Requirement: SYNC-106.1 The key epoch is not the group's current key epoch when starting a snapshot

IF a request is to start a snapshot (SYNC-101.1), and the key epoch it carries is not the group's current key epoch, THEN the API SHALL refuse it with the reason key epoch, the response carrying the group's current key epoch, store nothing, and leave the snapshot stored before for that recipient phone unchanged.

#### Scenario: another key epoch

- **WHEN** Brisbane's key epoch is 1, and Taylor's phone has uploaded S; it then uploads S2's zeroth chunk, S2 also being for Casey's phone, with key epoch 2 or 9007199254740991
- **THEN** it is refused with the reason key epoch (409), and the response says the group's current key epoch is 1; Casey's phone still gets S when it asks whether there is a snapshot

#### Scenario: after the group's key epoch changes

- **WHEN** Brisbane's key epoch is 2; Taylor's phone uploads S's zeroth chunk with key epoch 1, then S2's zeroth chunk with key epoch 2
- **THEN** the former is refused with the reason key epoch, the response saying 2; the latter gets the answer that it is stored

### Requirement: SYNC-107.1 The group's snapshots are full

IF the size of the chunk a request uploading a chunk would store, added to the size of the snapshots the group stores, is more than 16,777,216 bytes (16 MiB), THEN the API SHALL refuse it with the reason snapshots full, and store nothing and delete nothing; when they add up to exactly 16,777,216 bytes, it is stored as usual. The snapshot that would be replaced by the one a request starts is not counted; a chunk a snapshot already has, uploaded again, is not refused for the snapshots being full; each group counts its own, and the events a group stores are not counted.

#### Scenario: storing up to the limit

- **WHEN** Taylor's phone uploads S for Casey's phone, with 64 chunks in all, the first 63 chunks of 262,144 bytes each and the last chunk of 262,103 bytes; then uploads the zeroth chunk of S2 for itself, with 2 chunks in all, this chunk being 42 bytes; then uploads S2's zeroth chunk, this time of 41 bytes; then uploads S2's first chunk, of 41 bytes
- **THEN** all 64 chunks of S are stored; the request of 42 bytes is refused with the reason snapshots full (413), and S2 does not start; the zeroth chunk of 41 bytes is stored, at which point the snapshots Brisbane stores are exactly 16,777,216 bytes; S2's first chunk is refused with the reason snapshots full

#### Scenario: two chunks arriving together when the remaining space is enough for only one

- **WHEN** the snapshots Brisbane stores are 16,777,175 bytes, 41 bytes short of full; two requests from Taylor's phone arrive together, each the zeroth chunk of a snapshot, of 41 bytes, one for itself and one for another member phone
- **THEN** exactly one gets the answer that it is stored, and the other is refused with the reason snapshots full; the snapshots Brisbane stores are 16,777,216 bytes

#### Scenario: after it is full

- **WHEN** next, Taylor's phone uploads S's fifth chunk again with other content; uploads an event in Brisbane; creates Tokyo, and uploads the zeroth chunk of a snapshot in Tokyo, of 262,144 bytes
- **THEN** the three requests are each answered as usual: the one uploading again gets the answer that it is stored, the event is stored, and Tokyo's chunk is stored

#### Scenario: the one replaced does not count

- **WHEN** next, Taylor's phone uploads S3's zeroth chunk, S3 also being for itself, with 2 chunks in all, this chunk being 41 bytes; then uploads the zeroth chunk of S4, also for itself, of 42 bytes
- **THEN** the former gets the answer that it is stored: the 41 bytes of S2 that it replaces do not count; the latter is refused with the reason snapshots full, and S3 does not change

#### Scenario: space after a deletion

- **WHEN** next, Casey's phone downloads Brisbane's events from cursor 0, and S is deleted (SYNC-111.1); Taylor's phone uploads S3's first chunk, of 41 bytes
- **THEN** it gets the answer that it is stored

### Requirement: SYNC-108.2 Only the recipient member phone gets a complete snapshot when it asks

WHEN a member phone asks whether a group has a snapshot for it, the API SHALL answer with that snapshot when this group stores a complete snapshot for this phone: its snapshot ID, the uploader's device ID, the key epoch, the covered sequence number and the chunk count; when there is none, or that one is not complete yet, refuse it with the reason no snapshot, and record that this phone is waiting for a snapshot (SYNC-162.1). The response carries `Cache-Control: no-store`. Asking whether there is a snapshot and getting one changes nothing, and the same one can be asked for again.

#### Scenario: a complete snapshot

- **WHEN** Taylor's phone has uploaded S (covering sequence number 2, Brisbane having two events); Casey's phone asks two times
- **THEN** each of the two times, the API answers with S's snapshot ID, Taylor's phone's device ID, key epoch 1, covered sequence number 2 and chunk count 3 (200); the response's `Cache-Control` is `no-store`

#### Scenario: not complete yet

- **WHEN** Taylor's phone has uploaded only S's zeroth chunk and chunk 2
- **THEN** Casey's phone, asking whether there is a snapshot, is refused with the reason no snapshot (404)

#### Scenario: a snapshot for another phone

- **WHEN** Taylor's phone has uploaded S for Casey's phone; Taylor's phone itself asks, and another member phone asks too
- **THEN** each is refused with the reason no snapshot

#### Scenario: a group with no snapshot

- **WHEN** Brisbane has no snapshot, and Casey's phone asks whether there is a snapshot
- **THEN** it is refused with the reason no snapshot

### Requirement: SYNC-109.1 The recipient member phone downloads chunk by chunk

WHEN a member phone downloads a chunk with a snapshot ID and a number, the API SHALL, when this snapshot ID is that of a complete snapshot this group stores for this phone, return the content of that chunk as it was stored, with the response carrying `Cache-Control: no-store`; when it is not, refuse it with the reason no snapshot; when it is, but the number is no smaller than this snapshot's chunk count, refuse it with the reason invalid body. Downloading changes nothing: a snapshot is not deleted because it is downloaded, and the same chunk can be downloaded again.

#### Scenario: downloading S

- **WHEN** Taylor's phone has uploaded S; Casey's phone downloads the second chunk, chunk 0 and chunk 1, in that order, then downloads the zeroth chunk again
- **THEN** each time it gets the content that chunk had when uploaded (200), and the response's `Cache-Control` is `no-store`; asking whether there is a snapshot afterwards still gets S

#### Scenario: the number no smaller than the chunk count

- **WHEN** Casey's phone downloads the chunks of S numbered 3 and 63
- **THEN** each is refused with the reason invalid body (400)

#### Scenario: not its snapshot

- **WHEN** Taylor's phone has uploaded S for Casey's phone; Taylor's phone itself and another member phone download the zeroth chunk with S's snapshot ID; Casey's phone downloads the zeroth chunk with another snapshot ID
- **THEN** each is refused with the reason no snapshot (404)

#### Scenario: not complete yet

- **WHEN** Taylor's phone has uploaded only the zeroth chunk and chunk 1 of S; Casey's phone downloads the zeroth chunk of S
- **THEN** it is refused with the reason no snapshot

#### Scenario: another group's snapshot ID

- **WHEN** Casey's phone is also a member phone of Tokyo, and Tokyo has no snapshots; in Tokyo, it downloads the zeroth chunk with S's snapshot ID
- **THEN** it is refused with the reason no snapshot

### Requirement: SYNC-110.1 A phone that is not a member phone cannot upload or download snapshots

IF the group that a request of the snapshot API goes to does not record this phone as a member phone, or there is no such group, THEN the API SHALL refuse it with the reason not a member, and store nothing; the response is exactly the same whether or not this group exists, whether or not it has a snapshot for this phone, and whether or not it has a snapshot with that snapshot ID.

#### Scenario: not a member phone

- **WHEN** Casey's phone is not a member phone of Brisbane; Taylor's phone has uploaded S for it; Casey's phone asks whether there is a snapshot, downloads the zeroth chunk of S, uploads the zeroth chunk of another snapshot, and uploads the first chunk of S
- **THEN** all four requests are refused with the reason not a member (403); S is unchanged

#### Scenario: cannot tell whether the group and the snapshot exist

- **WHEN** Casey's phone is not a member phone of Brisbane, Brisbane has S for it, and Tokyo has not been created yet; Casey's phone sends to each of the two groups: asking whether there is a snapshot, downloading the zeroth chunk with S's snapshot ID, downloading the zeroth chunk with another snapshot ID, uploading the zeroth chunk of a snapshot, uploading the first chunk with S's snapshot ID, and uploading the zeroth chunk of a snapshot under key epoch 2
- **THEN** all twelve requests are refused with the reason not a member, and the two groups get exactly the same responses

#### Scenario: after becoming a member phone

- **WHEN** next, Casey's phone becomes a member phone of Brisbane and asks whether there is a snapshot
- **THEN** it gets S

### Requirement: SYNC-111.1 Deletes the snapshot when the cursor of the recipient phone's event download reaches the sequence number the snapshot covers

WHEN a member phone downloads a group's events and gets a page (SYNC-58.1), and the cursor the request carries is no smaller than the sequence number covered by the snapshot this group stores for this phone, the API SHALL delete that snapshot and every chunk of it, whether it is complete or not: the cursor a phone carries means it has stored the events up to and including that sequence number, and the mobile app downloads events only for groups that are already shared ledgers on this phone (SYNC-89.4), so a phone that does not have this group yet downloads its events only after importing a snapshot, and by then it no longer needs this snapshot. Downloads with a cursor smaller than the sequence number covered, refused downloads, other phones' downloads, and uploading events delete nothing; nor are this group's snapshots for other phones or other groups' snapshots deleted.

#### Scenario: the cursor reaches the sequence number covered

- **WHEN** Brisbane has five events, and Taylor's phone has uploaded S for Casey's phone, covering sequence number 3; Casey's phone downloads from cursor 2, asks whether there is a snapshot, then downloads from cursor 3, and asks again
- **THEN** the two downloads each get a page as usual; the first time it asks, it gets S, and the second time it is refused with the reason no snapshot; the content of none of S's chunks can be found in the database

#### Scenario: the cursor past the sequence number covered

- **WHEN** S covers sequence number 3, and Casey's phone downloads from cursor 5
- **THEN** S is deleted

#### Scenario: the sequence number covered is 0

- **WHEN** Brisbane has no events, and S covers sequence number 0; Casey's phone downloads from cursor 0
- **THEN** it gets a page with no events; S is deleted

#### Scenario: a snapshot not yet complete

- **WHEN** Taylor's phone has uploaded only the zeroth chunk of S; Casey's phone downloads from cursor 0; Taylor's phone then uploads the first chunk of S
- **THEN** that chunk is refused with the reason no snapshot (SYNC-104.1)

#### Scenario: cases where nothing is deleted

- **WHEN** Brisbane has five events, and S is for Casey's phone, covering sequence number 3; Taylor's phone downloads from cursor 5; Casey's phone's download from cursor 6 is refused (SYNC-59.1), its download carrying no cursor is refused too, and it then uploads an event; Casey's phone is also a member phone of Tokyo, and downloads Tokyo from cursor 0
- **THEN** when Casey's phone asks whether there is a snapshot, it still gets S

#### Scenario: another phone's snapshot

- **WHEN** Brisbane stores S for Casey's phone and S2 for Taylor's phone, each covering sequence number 0; Casey's phone downloads from cursor 0
- **THEN** S is deleted; when Taylor's phone asks whether there is a snapshot, it still gets S2

### Requirement: SYNC-112.1 The reason when a request of the snapshot API has more than one problem

IF a request of the snapshot API has more than one problem that would make it refused, THEN the API SHALL report the earliest reason in this order: sharing's checks on signed requests; invalid body for its form (SYNC-103.2); not a member (SYNC-110.1); no snapshot (SYNC-104.1, SYNC-108.2, SYNC-109.1); invalid body for not matching a started snapshot, for a covered sequence number greater than the group's latest sequence number, or for a download's number no smaller than the chunk count (SYNC-105.1, SYNC-109.1); key epoch (SYNC-106.1); snapshots full (SYNC-107.1). A request refused for a reason other than sharing's checks has already passed sharing's checks: it counts toward this device's request count (SHARING-37.1), and sent again as it is, it is replayed (SHARING-36.1).

#### Scenario: no signature, or not registered

- **WHEN** the requests that upload a chunk, ask whether there is a snapshot and download a chunk carry none of the four fields of a signed request, or are signed by a phone that is not registered yet
- **THEN** all six requests are refused with the reason signature, and the database is unchanged

#### Scenario: the form before whether it is a member

- **WHEN** Casey's phone is not a member phone of Brisbane; it uploads a chunk whose body lacks the chunk count, and downloads a chunk with the number `64`
- **THEN** each is refused with the reason invalid body

#### Scenario: whether it is a member before the others

- **WHEN** Brisbane's key epoch is 2 and it has no events, and Casey's phone is not a member phone; it uploads, under key epoch 1, the zeroth chunk of a snapshot covering sequence number 5
- **THEN** it is refused with the reason not a member; when Taylor's phone sends the same request, the reason is invalid body

#### Scenario: no snapshot before the number no smaller than the chunk count

- **WHEN** Taylor's phone has uploaded S for Casey's phone, with 3 chunks in all; Taylor's phone itself downloads the chunk numbered 5 with S's snapshot ID, and Casey's phone also downloads number 5
- **THEN** Taylor's phone is refused with the reason no snapshot; Casey's phone is refused with the reason invalid body

#### Scenario: not matching, the covered sequence number and the key epoch all before snapshots full

- **WHEN** the snapshots Brisbane stores are exactly 16,777,216 bytes, among them the zeroth chunk of S2, from Taylor's phone for itself, S2 having 2 chunks in all; Brisbane's key epoch is 1, and it has no events. Taylor's phone uploads the first chunk of S2, but the request carries the chunk count 3; it then uploads the zeroth chunks of three snapshots for another member phone: one with key epoch 2 covering sequence number 1, one with key epoch 2 covering sequence number 0, and one with key epoch 1 covering sequence number 0
- **THEN** the four requests are refused, in order, with the reasons invalid body, invalid body, key epoch and snapshots full

#### Scenario: a refused request has used up its nonce

- **WHEN** Casey's phone asks whether Brisbane has a snapshot and is refused with the reason no snapshot, and then the same request is sent again as it is
- **THEN** it is refused the second time, with the reason replayed

#### Scenario: a refused request counts toward the request count

- **WHEN** Casey's phone registers at T, the 59 requests asking whether Brisbane has a snapshot that it then sends at T are all refused with the reason no snapshot, and then it sends one more
- **THEN** this one is refused with the reason too many requests, saying to wait 60,000 milliseconds

### Requirement: SYNC-113.1 The same path with another method is not a request of the snapshot API

IF a signed request goes to `/groups/<group ID>/snapshot` with a method other than `GET`, or to `/groups/<group ID>/snapshots/<snapshot ID>/chunks/<number>` with a method other than `PUT` or `GET`, THEN the API SHALL treat it as a request whose path has no route, answer not found, store nothing, delete nothing, and return no chunk. The same holds for `HEAD`.

#### Scenario: other methods

- **WHEN** S is stored complete; Casey's phone sends a `HEAD`, a `DELETE`, a `PUT` and a `POST` to `/groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8/snapshot`, and a `HEAD`, a `DELETE`, a `POST` and a `PATCH` to the path of S's zeroth chunk; Taylor's phone sends a `DELETE` to `/groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8/snapshots/<S's snapshot ID>`
- **THEN** all nine requests get not found (404), not no snapshot; when Casey's phone then asks whether there is a snapshot, it still gets S, with the content of its three chunks unchanged

### Requirement: SYNC-114.3 A snapshot is all the records of this shared ledger at one moment

WHEN the mobile app uploads a snapshot for a shared ledger, the mobile app SHALL generate the snapshot's content from the local data of one moment, read in the same SQLite transaction, and judged as one that can be imported (SYNC-98.7): the two format versions are both 1; the group ID is this group's ID; the sequence number it covers is this phone's cursor in this shared ledger at that moment; the category ID of Uncategorized is the ID of this group's Uncategorized; the records are every record the local data keeps for this shared ledger, one each, carrying each unit's value and stamp, or its tombstone, plus its creation stamp and whether it is a record that already existed when the group became a shared ledger, records whose units have not all arrived yet and permanently deleted records included. Invites differ (ADR-0026): only invites whose link unit has arrived, that have not been permanently deleted, and whose expiry time is later than the corrected time at that moment are included; neither expired invites nor the tombstones of revoked invites are included. Nothing that stays only on this phone is included: the group's archiving, the various orders, members' user IDs, expenses' last modified times, the records events not applied leave, the code and secret stored before the request that creates an invite is sent (SHARING-105.1), and the data of other shared ledgers and personal data. For a snapshot uploaded when joining is approved, the records also carry the records that approval is to write, which are not yet in the local data at this point (sharing's SHARING-197.1).

#### Scenario: every record

- **WHEN** Brisbane has Dinner, and becomes a shared ledger at T; after that, Casey's phone has uploaded Lunch, and Taylor's phone renames Brisbane to "Brissie", removes Blake from the group, archives Shopping, deletes Other and moves Dinner to the trash, and syncs until there are no events waiting to upload; it then uploads a snapshot
- **THEN** decrypting the snapshot: the sequence number it covers is Taylor's phone's cursor; the category ID of Uncategorized is the ID of Brisbane's Uncategorized; the records are one group record (named "Brissie"), three member records (Blake removed from the group), nine category records (Shopping archived, Other only a tombstone) and two expense records (Dinner in the trash), and nothing else; Dinner is a record that already existed when the group became a shared ledger, the milliseconds of its creation stamp are T, and the stamp of "whether it is in the trash" is that of the event moving it to the trash; Lunch is not a record that already existed then, and its creation stamp is the stamp of its first event

#### Scenario: invites

- **WHEN** Casey's phone has uploaded the first events of three invites, with expiry times, in order, T+604,800,000, T+604,800,000 and T+30000, and has also uploaded an event that permanently deletes the second invite; Taylor's phone syncs at the corrected time T+60000, then uploads a snapshot
- **THEN** among the snapshot's records, the only invite is the first one, carrying its secret, its expiry time and the stamp of its link unit, with no tombstone; the codes of the other two invites cannot be found in the decrypted snapshot

#### Scenario: expiry goes by the corrected time

- **WHEN** Casey's phone has uploaded the first events of two invites, with the expiry times T+604,800,000 and T+1,800,000; Taylor's phone's clock is T+60000, and the API's time is an hour ahead of it; Taylor's phone syncs, then uploads a snapshot
- **THEN** among the snapshot's records, the only invite is the first one: by the phone's clock the second has not expired yet, but by the corrected time T+3,660,000 it has expired, and its code cannot be found in the decrypted snapshot

#### Scenario: a record whose units have not all arrived

- **WHEN** Casey's phone has uploaded an event that changes only the title, to "Brunch", of an expense Taylor's phone does not have; Taylor's phone syncs, then uploads a snapshot
- **THEN** the snapshot has this expense, with only one unit, the title

#### Scenario: the sequence number covered is the cursor

- **WHEN** Taylor's phone adds Dinner, then syncs once, and the download after the upload gets no response (SYNC-160.2): Dinner's event has sequence number 1 on the API, and the phone's cursor is still 0; it then uploads a snapshot
- **THEN** the snapshot covers sequence number 0, and its records include Dinner

#### Scenario: what stays only on the phone

- **WHEN** Taylor's phone has archived Brisbane and has the personal expense "Zanzibar ferry", and Tokyo is also a shared ledger, with the expense "Sushi"; there is a record an event not applied left, whose content has "Hacked"; it then uploads a snapshot for Brisbane
- **THEN** none of "Zanzibar", "Sushi", "Hacked", Tokyo's group ID and Taylor's user ID can be found in the decrypted snapshot; it has exactly SYNC-98.7's fields, with no archiving and no orders

### Requirement: SYNC-115.1 Does not upload a snapshot while there are events waiting to upload

IF the shared ledger to upload a snapshot for has events waiting to upload, THEN the mobile app SHALL generate no snapshot, send no request, and report that there are events waiting to upload: these events' stamps may still be replaced (SYNC-85.1). Events waiting to upload in other shared ledgers do not count. When the group is not a shared ledger on this phone, it throws an error. When there is more than one kind of case in which it cannot upload, it goes by the earliest in this order: not a shared ledger, events waiting to upload, no group key, the snapshot too large (SYNC-120.1).

#### Scenario: with events waiting to upload

- **WHEN** with no network, Taylor's phone adds Dinner in Brisbane; after the network comes back, it uploads a snapshot without syncing
- **THEN** it reports that there are events waiting to upload, and the API receives no request; when it syncs and then uploads a snapshot again, the snapshot is uploaded

#### Scenario: another shared ledger's events

- **WHEN** Tokyo is also a shared ledger, with an event waiting to upload; Brisbane has none; a snapshot is uploaded for Brisbane
- **THEN** it is uploaded

#### Scenario: a group that is not a shared ledger

- **WHEN** a snapshot is uploaded for Tokyo, which is not a shared ledger
- **THEN** an error is thrown, and the API receives no request

#### Scenario: more than one case

- **WHEN** Taylor's phone has no group key for Brisbane, and Brisbane also has events waiting to upload
- **THEN** it reports that there are events waiting to upload, not that there is no key

### Requirement: SYNC-116.1 A snapshot is cut into chunks, each encrypted with the group key

WHEN the mobile app uploads a snapshot, the mobile app SHALL cut the UTF-8 encoding of the snapshot's content written as JSON (`JSON.stringify`, with no extra spaces) into parts of 262,103 bytes each from the start, the last part being what is left, and encrypt each part on its own into a chunk's content (SHARING-1.1), so a chunk is at most 262,144 bytes, and the chunk count is the number of parts: the key is the group key of this phone's key epoch in this shared ledger (SYNC-94.1); the nonce is 24 bytes that `expo-crypto`'s `getRandomValues` or `getRandomBytesAsync` gives, one for each chunk; the associated data is the bytes of seven lines of ASCII text joined by newlines (`0x0a`), with no newline after the last line, which are, in order, `shared-expense/snapshot/v1`, the group ID, the snapshot ID, the device ID of the phone uploading this snapshot, that is, the device ID of this phone's device identity (sharing), and the key epoch, this chunk's number and the chunk count, written in decimal. The snapshot ID is a new lowercase version 4 UUID, one for each snapshot upload. A snapshot's content leaves the phone only as ciphertext.

#### Scenario: one chunk

- **WHEN** Brisbane has Dinner, and Taylor's phone uploads a snapshot
- **THEN** the API stores a snapshot with 1 chunk in all; decrypting that chunk with the group key of Brisbane's key epoch 1 and the seven lines of associated data `shared-expense/snapshot/v1`, Brisbane's group ID, this snapshot's snapshot ID, A, `1`, `0` and `1` gives exactly the JSON of the snapshot's content; that chunk's number of bytes is that JSON's number of bytes plus 41

#### Scenario: several chunks

- **WHEN** before Brisbane became a shared ledger, it already had 12 expenses whose titles are 60,000 characters each; Taylor's phone uploads a snapshot
- **THEN** the snapshot the API stores has 3 chunks in all, the first two 262,144 bytes each; the three chunks, each decrypted with associated data carrying its own number, `0`, `1` or `2`, and the chunk count `3`, and joined in the order of their numbers, are the UTF-8 encoding of the JSON of the snapshot's content, byte for byte

#### Scenario: one item of the associated data different, and it cannot be decrypted

- **WHEN** at decryption of the zeroth chunk, the associated data's group ID is replaced with Tokyo's, the snapshot ID with another, the device ID with B, the key epoch with `2`, the number with `1`, or the chunk count with `4`, or there is an extra newline at the end
- **THEN** none can be decrypted

#### Scenario: a nonce for each chunk

- **WHEN** Taylor's phone uploads a snapshot of 3 chunks, then uploads a snapshot again
- **THEN** the two snapshots' snapshot IDs differ, and each is a lowercase version 4 UUID; the nonces of the six chunks all differ, and all are given by `expo-crypto`'s `getRandomValues` or `getRandomBytesAsync`; `getRandomBytes` is not used

#### Scenario: this phone's key epoch

- **WHEN** Brisbane's key epoch on the API is 2, the group key of key epoch 2 is stored for Taylor's phone, and it still has key epoch 1's too; it uploads a snapshot
- **THEN** the key epoch the requests carry is 2; the chunks can be decrypted with key epoch 2's key and associated data whose fifth line is `2`, and cannot be decrypted with key epoch 1's

#### Scenario: content leaves the phone only as ciphertext

- **WHEN** Brisbane has an expense titled "Zanzibar ferry" with the note "Stone Town pier", and Taylor's phone uploads a snapshot
- **THEN** "Zanzibar" and "Stone Town" cannot be found in the URL, headers or body of any request the phone sends, nor in the API's database, whether as the original text, hexadecimal or Base64

### Requirement: SYNC-117.1 Chunks are uploaded one by one in the order of their numbers

WHEN the mobile app uploads a snapshot, the mobile app SHALL upload one chunk at a time in the order of their numbers, starting from the zeroth chunk, each request carrying the recipient device ID, the key epoch, the sequence number covered, the chunk count and this chunk's content, and send the next chunk only after the previous one is confirmed by the API; once every chunk is confirmed, it reports that the snapshot is uploaded, together with this snapshot's snapshot ID and the sequence number it covers. The API confirming a chunk means it answers that it is stored, with the response carrying this snapshot's snapshot ID and this chunk's number. Uploading a snapshot does not change the local data.

#### Scenario: three chunks

- **WHEN** Taylor's phone's cursor is 5, and it uploads a snapshot of 3 chunks for the new phone
- **THEN** the API receives the requests for the zeroth chunk and chunks 1 and 2, in order, with none in progress at the same time, each carrying C, key epoch 1, the covered sequence number 5 and the chunk count 3; the phone reports that the snapshot is uploaded, together with the snapshot ID and the covered sequence number 5; when the new phone asks the API whether there is a snapshot, it gets this one

#### Scenario: the local data is not changed

- **WHEN** Taylor's phone uploads a snapshot
- **THEN** its local data is the same as before the upload

### Requirement: SYNC-118.2 Sends no more when the upload is not done, and generates the snapshot anew later

IF, while uploading a snapshot, the request for a chunk gets no response, the API's response is not a confirmation of this chunk (SYNC-117.1), or the API refuses it, and it is neither the case of SYNC-119.1 nor a response for which SYNC-377.1 sends this chunk again, THEN the mobile app SHALL send none of this snapshot's remaining chunks, leave the local data unchanged, and report that it is not uploaded: snapshots full when the reason the API refuses it is snapshots full, and failure in every other case; for a response whose status code is 500 to 599, this is so only once SYNC-377.1's two retries are used up. Uploading a snapshot later generates a new one from the local data at that time, which is uploaded from the zeroth chunk with a new snapshot ID and replaces the one already on the API (SYNC-101.1). The API hands only complete snapshots to the recipient phone (SYNC-108.2), so the one missing chunks is not handed out; when the last chunk is stored but the response does not reach the phone, the one on the API is complete, and the phone still reports failure.

#### Scenario: no network

- **WHEN** Taylor's phone uploads a snapshot with no network
- **THEN** it reports failure, and the local data is unchanged

#### Scenario: partway through the upload

- **WHEN** Taylor's phone uploads a snapshot of 3 chunks, and the request for the first chunk gets no response
- **THEN** it reports failure; the API receives no request for the second chunk; the new phone asks the API whether there is a snapshot and is refused with the reason no snapshot. Later Taylor's phone uploads a snapshot again: the zeroth chunk the API receives carries another snapshot ID, the phone reports that the snapshot is uploaded, and what the new phone gets is this one

#### Scenario: the response is lost

- **WHEN** the request for the second chunk is stored, and the response is lost on the way
- **THEN** it reports failure, not that it is uploaded; the one on the API is complete, and the new phone gets it when it asks. After Taylor's phone uploads a snapshot again, what the new phone gets when it asks is the new one

#### Scenario: the response is not a confirmation

- **WHEN** the API responds to the request for the zeroth chunk with status code 200 and `{}`, an answer that it is stored carrying another snapshot ID, an answer that it is stored carrying number 1, or `not json`; or responds with status code 499 and an empty body
- **THEN** it reports failure in each case, the first chunk is not sent, and the zeroth chunk is not sent again either

#### Scenario: refused by the API

- **WHEN** the API refuses the request for the zeroth chunk with the reason not a member; or with the reason no snapshot; or refuses the first chunk with the reason snapshots full
- **THEN** for the first two it reports failure, and for the third it reports snapshots full; in none of them is another chunk sent

#### Scenario: no response in time

- **WHEN** the API never answers the request for the zeroth chunk
- **THEN** after 60 seconds the phone reports failure (SYNC-97.1)

### Requirement: SYNC-119.1 Re-encrypts with that epoch when the zeroth chunk is refused for its key epoch

IF the API refuses a snapshot's zeroth chunk with the reason key epoch, and this phone has the group key of the epoch the API names, THEN the mobile app SHALL re-encrypt the same snapshot's content with that epoch, take a new snapshot ID, and upload it again from the zeroth chunk; when it is refused with the reason key epoch again this time, or this phone does not have the group key of that epoch, it reports failure as SYNC-118.2 says. The key epoch this phone records does not change because of this (SYNC-94.1).

#### Scenario: it has that epoch's key

- **WHEN** Brisbane's key epoch on the API is 2; the key epoch Taylor's phone records is 1, and its secure store has the group keys of key epochs 1 and 2; it uploads a snapshot
- **THEN** the API receives two requests for the zeroth chunk, in order, with key epochs 1 and 2 and different snapshot IDs; the phone reports that the snapshot is uploaded; the snapshot the API stores has key epoch 2, and can be decrypted with key epoch 2's key and associated data whose fifth line is `2`

#### Scenario: it does not have that epoch's key

- **WHEN** Brisbane's key epoch on the API is 2; Taylor's phone has only the group key of key epoch 1, and uploads a snapshot
- **THEN** the API receives only one request; the phone reports failure

#### Scenario: refused again

- **WHEN** the API answers each of the two requests for the zeroth chunk with a refusal with the reason key epoch, first saying 2, then 3; Taylor's phone has the group keys of key epochs 1, 2 and 3
- **THEN** the API receives only these two requests; the phone reports failure

### Requirement: SYNC-120.1 Does not upload without a group key or when the snapshot is too large

IF this phone does not have the group key of its key epoch in this shared ledger, or the secure store reports an error when it is read, THEN the mobile app SHALL send no request and report no key; when it cannot be read only after some chunks have already been uploaded, it sends no more requests and also reports no key, and this snapshot is not resumed (SYNC-118.2); IF the snapshot would be cut into more than 64 chunks, THEN the mobile app SHALL send no request and report the snapshot too large.

#### Scenario: no key

- **WHEN** Taylor's phone's secure store does not have Brisbane's group key, or the secure store reports an error when it is read; a snapshot is uploaded
- **THEN** it reports no key, and the API receives no request

#### Scenario: the secure store cannot be read partway through the upload

- **WHEN** for a snapshot of three chunks, after the API answers the upload of the zeroth chunk, reading the secure store starts reporting an error
- **THEN** it reports no key, and the API receives only the zeroth chunk; uploading again once the secure store can be read uses another snapshot ID, and all three chunks are uploaded

#### Scenario: the snapshot is too large

- **WHEN** Brisbane already had 285 expenses, each with a title of 60,000 characters, before it became a shared ledger, so the JSON of the snapshot's content is more than 16,774,592 bytes and needs at least 65 chunks; Taylor's phone uploads a snapshot
- **THEN** it reports the snapshot too large, and the API receives no request; when the secure store cannot be read at this point, what it reports is no key (SYNC-115.1)

### Requirement: SYNC-121.1 Downloads and decrypts chunk by chunk after asking finds a snapshot

WHEN the mobile app imports a snapshot for a group, the mobile app SHALL first ask the API whether this group has a snapshot for this phone, then, with the snapshot ID in the response, download one chunk at a time in the order of their numbers, from the zeroth chunk until it reaches the chunk count the response gives; each chunk is decrypted with the group key (SYNC-66.1) of the key epoch the response gives, with SYNC-116.1's seven lines as the associated data, in which the snapshot ID, device ID, key epoch and chunk count are the snapshot ID, uploader's device ID, key epoch and chunk count the API's response gives, and the number is the number used to download this chunk; the decrypted parts, joined in the order of their numbers, are the UTF-8 encoding of the JSON of the snapshot's content. It writes nothing to the local data before every chunk is downloaded and decrypted and the whole snapshot has been judged too (SYNC-98.7).

#### Scenario: three chunks

- **WHEN** Brisbane already had 12 expenses, each with a title of 60,000 characters, before it became a shared ledger, and Taylor's phone uploaded its snapshot, 3 chunks in all; the new phone imports the snapshot
- **THEN** the API receives, in order, the new phone's request asking whether there is a snapshot and the requests downloading the zeroth chunk and chunks 1 and 2, none of them in progress at the same time; the new phone reports that the snapshot is imported, and its Brisbane has those 12 expenses, with their titles character for character

#### Scenario: the key epoch the response gives

- **WHEN** the snapshot's key epoch is 2; the new phone's secure store has Brisbane's group keys of key epochs 1 and 2
- **THEN** it is imported

#### Scenario: chunks another phone uploaded do not connect

- **WHEN** in the snapshot the API answers with, the first chunk was encrypted with the same key and associated data with number `0`; or it was encrypted by Casey's phone, with the device ID B in the associated data, while the response says the uploader's device ID is A
- **THEN** that chunk cannot be decrypted: the snapshot is not imported, as SYNC-123.1 says

### Requirement: SYNC-122.2 Writes nothing to the local data when there is no snapshot, no key, or the download is not done

IF, when the mobile app imports a snapshot, the API answers no snapshot, THEN the mobile app SHALL report no snapshot; IF this phone does not have the group key of the key epoch the response gives, or the secure store reports an error when it is read, THEN the mobile app SHALL download no chunks and report no key: this is so when what cannot be read is the group key, and also when even this phone's seed cannot be read and the request asking whether there is a snapshot was not sent either (SHARING-30.1); IF any request gets no response, is refused by the API with another reason, or the response is not the kind of response SYNC-100.1 judges, and it is not a response for which SYNC-377.1 sends this chunk again, THEN the mobile app SHALL download no more and report failure; when a request downloading a chunk gets a response whose status code is 500 to 599, this is so only once SYNC-377.1's two retries are used up, and when the request asking whether there is a snapshot gets such a response, it is not sent again, and this is so at once. None of these writes to the local data, and the downloaded chunks do not stay on the phone; importing later asks again and downloads again from the start.

#### Scenario: no snapshot

- **WHEN** Brisbane has no snapshot for the new phone on the API; the new phone imports a snapshot
- **THEN** it reports no snapshot, and the local data is unchanged

#### Scenario: no key

- **WHEN** the new phone's secure store does not have Brisbane's group key, or has only key epoch 2's while the snapshot's key epoch is 1
- **THEN** it reports no key; the API receives only the request asking whether there is a snapshot; the local data is unchanged. Later, once the secure store has that key, importing again imports it

#### Scenario: the secure store cannot be read for the moment

- **WHEN** the new phone's secure store has that key. It imports a snapshot, and after the API answers the request asking whether there is a snapshot, reading the secure store starts reporting an error; it imports again, and the secure store still cannot be read at this point
- **THEN** it reports no key each of the two times, and the local data is unchanged; the first time the API receives only the request asking whether there is a snapshot, and the second time it receives no request at all. Later, once it can be read, importing again imports it

#### Scenario: the request asking gets no response

- **WHEN** while the new phone imports, the request asking whether there is a snapshot gets no response
- **THEN** it reports failure, no chunk is downloaded, and the local data is the same as before the import; importing again later, it reports that the snapshot is imported

#### Scenario: partway through the download

- **WHEN** Taylor's phone uploaded a snapshot of 3 chunks; while the new phone imports, the request downloading the first chunk gets no response
- **THEN** it reports failure; the new phone's local data is the same as before the import, with no Brisbane, and neither the downloaded zeroth chunk nor its decrypted content can be found in the phone's files; that snapshot is still on the API. Importing again later: the API again receives the request asking whether there is a snapshot and the requests downloading the zeroth chunk and chunks 1 and 2, and the new phone reports that the snapshot is imported

#### Scenario: the snapshot is replaced partway through the download

- **WHEN** after the new phone downloads the zeroth chunk, Taylor's phone uploads another snapshot for it, and the new phone's download of the first chunk is refused with the reason no snapshot
- **THEN** it reports failure, and the local data is unchanged; importing again, what it gets is the new one

#### Scenario: the response is not of that kind

- **WHEN** the API responds to the request asking whether there is a snapshot with status code 200 and `{}`, an answer whose chunk count is 65, or `not json`, or responds 500; or responds to a request downloading a chunk with status code 200 and `{}`, or with status code 499 and an empty body
- **THEN** it reports failure in each case, and the local data is unchanged; the API receives each request only once

#### Scenario: not a member phone

- **WHEN** the new phone is not a member phone of Brisbane, and imports a snapshot
- **THEN** it reports failure, and the local data is unchanged

#### Scenario: no response in time

- **WHEN** the API never answers the request downloading the zeroth chunk
- **THEN** after 60 seconds the new phone reports failure (SYNC-97.1), and the local data is unchanged

### Requirement: SYNC-377.1 When a chunk of a snapshot gets a 5xx response, waits 2 seconds, then 5 seconds, and sends it again after each

IF, when uploading a chunk of a snapshot (SYNC-117.1) or downloading a chunk of a snapshot (SYNC-121.1), the status code of the API's response to this request is 500 to 599, whatever its body is, THEN the mobile app SHALL wait 2,000 milliseconds and send the same chunk's request again; when the status code of the retry's response is again 500 to 599, wait 5,000 milliseconds and send it again; the same chunk is sent again this way at most two times, counted for each chunk separately. What is sent again is the same request: the method, path and body are the same as the first time, so it is the same chunk of the same snapshot, with the same ciphertext, signed again with the corrected time at the moment it is sent and a new request nonce (sharing's SHARING-25.1); while waiting, it sends no request for this snapshot and does not change the local data, so when the app is ended at this point, nothing is left behind, and it starts again later as SYNC-118.2 or SYNC-122.2 says. When the retry gets another result, it acts on that result, the same as if the first send had got it: when the API confirms this chunk or returns this chunk's content, it goes on to send the next chunk; when it is refused with the reason clock or too many requests, it sends again after correcting or waiting as sharing's SHARING-27.2 and SHARING-28.1 say, and that send is not counted in these two times; only when a chunk of a snapshot uploaded when approving a request or a takeover request (sharing's SHARING-197.1) is refused with the reason clock is this chunk not sent again, and sharing's SHARING-395.1 is followed; when it gets no response (one not answered in time follows SYNC-97.1, with each send having its own 60 seconds, the 2,000 and 5,000 milliseconds of waiting not included), is refused by the API, or the response is not the kind wanted, it follows SYNC-118.2 or SYNC-122.2, waiting no more and sending no more, and when the zeroth chunk sent again is refused with the reason key epoch, it follows SYNC-119.1. When the status code of the second retry's response is still 500 to 599, an upload reports failure as SYNC-118.2 says, and a download reports failure as SYNC-122.2 says. The request asking whether there is a snapshot is not a chunk, and is not sent again this way (SYNC-122.2); neither are a sync's downloads and uploads of events, nor sharing's requests.

#### Scenario: a chunk being uploaded gets one 503

- **WHEN** at T+60000 Taylor's phone uploads a snapshot of 3 chunks for the new phone, and the API responds to the request for the first chunk with 503 and an empty body, and afterwards answers as usual
- **THEN** until T+61,999 the API receives no further request for this snapshot; at T+62,000 it receives the request for the first chunk, with the path and body exactly the same as the first time, the request time T+62,000 and a different nonce; after the API answers that it is stored, the phone goes on to upload the second chunk and reports that the snapshot is uploaded, and what the new phone gets when it asks is this one

#### Scenario: stored after two 5xx responses

- **WHEN** the API responds to the request for the first chunk with 503 first, and to the retry with 500, and afterwards answers as usual
- **THEN** the API receives the request for the first chunk three times in all, at T+60,000, T+62,000 and T+67,000, and at T+66,999 still only two times; the phone reports that the snapshot is uploaded

#### Scenario: 5xx all three times

- **WHEN** the API responds 503 to the request for the first chunk and to the two retries
- **THEN** after the third response arrives, the phone reports failure and does not send the second chunk; 60 seconds later, the API has still received no further request for this snapshot; the new phone asks the API whether there is a snapshot and is refused with the reason no snapshot. Uploading again later uses another snapshot ID, from the zeroth chunk (SYNC-118.2)

#### Scenario: counted for each chunk separately

- **WHEN** for a snapshot of 3 chunks, the API responds to the request for the zeroth chunk with 502 once, to the request for the first chunk with 503 two times, and to the request for the second chunk with 504 once, and answers the rest as usual
- **THEN** the API receives, in order, requests for the zeroth chunk and then chunks 0, 1, 1, 1, 2 and 2; the phone reports that the snapshot is uploaded

#### Scenario: which status codes

- **WHEN** the API responds to the request for the zeroth chunk with 500, 502, 503, 504 or 599, with an empty body, `oops` or `{"error":"snapshots-full"}`; or responds 499
- **THEN** for the first five, the zeroth chunk is sent again after 2,000 milliseconds, whatever the body; for 499 it is not sent again, and the phone reports failure at once (SYNC-118.2)

#### Scenario: a chunk being downloaded gets 503

- **WHEN** Taylor's phone uploaded a snapshot of 3 chunks; while the new phone imports at T+60000, the API responds 503 once to the request downloading the first chunk; or responds 503 first, and 500 to the retry
- **THEN** in the first case, the API receives the request downloading the first chunk again at T+62,000, and not yet at T+61,999; in the second, it receives it again once each at T+62,000 and T+67,000. After each of the two, it goes on to download the second chunk, the new phone reports that the snapshot is imported, and the API receives only one request asking whether there is a snapshot

#### Scenario: 5xx all three times for a download

- **WHEN** the API responds 503 to the request downloading the first chunk and to the two retries
- **THEN** the new phone reports failure, does not download the second chunk, and its local data is the same as before the import; importing again later: the API again receives the request asking whether there is a snapshot and the requests downloading the zeroth chunk and chunks 1 and 2, and the new phone reports that the snapshot is imported

#### Scenario: the request asking whether there is a snapshot

- **WHEN** the API responds 503 to the request asking whether there is a snapshot
- **THEN** the new phone reports failure at once; 10 seconds later, the API has still received only that one request

#### Scenario: while waiting

- **WHEN** the API responds 503 to the request uploading the first chunk, and it is now the 1,000th millisecond of the wait; or responds 503 to the request downloading the first chunk, and it is now the 1,000th millisecond of the wait
- **THEN** the upload or download has not ended yet; that phone's local data is the same as before it started

#### Scenario: the retry gets no response

- **WHEN** the API responds 503 to the request uploading the first chunk, and the retry gets no response; or the retry is never answered
- **THEN** in the first case, the phone reports failure at once, with no third send; in the second, it has not ended 59,999 milliseconds after the retry, and reports failure at 60,000 milliseconds (SYNC-97.1). In each of the two cases, the second chunk is not sent

#### Scenario: the retry is refused

- **WHEN** the API responds 503 to the request uploading the first chunk, and refuses the retry with the reason snapshots full; or responds 503 to the request downloading the first chunk, and refuses the retry with the reason no snapshot
- **THEN** the upload reports snapshots full, and the download reports failure; there is no third send in either case

#### Scenario: the retry is refused for too many requests

- **WHEN** the API responds 503 to the request uploading the first chunk; the retry at T+62,000 is refused with the reason too many requests, saying to wait 3,000 milliseconds
- **THEN** the phone sends the first chunk again at T+65,000, and not yet at T+64,999; the API answers that it is stored, and the phone goes on to upload the second chunk and reports that the snapshot is uploaded

#### Scenario: a send after too many requests is not counted in the two times

- **WHEN** the API responds 503 to the request uploading the first chunk; the retry at T+62,000 is refused with the reason too many requests, saying to wait 1,000 milliseconds; the send at T+63,000 after waiting gets 503 again
- **THEN** the phone waits another 5,000 milliseconds and sends the first chunk again at T+68,000, and not yet at T+67,999; the API answers that it is stored, and the phone goes on to upload the second chunk and reports that the snapshot is uploaded

#### Scenario: the retry is refused for the clock

- **WHEN** the API responds 503 to the request uploading the first chunk; at this point the API's time becomes an hour ahead of the phone's clock, and the retry is refused with the reason clock
- **THEN** the phone changes the clock offset to 3,600,000 and at once sends the first chunk again with the corrected time; the API answers that it is stored, and the phone goes on to upload the second chunk and reports that the snapshot is uploaded

#### Scenario: a snapshot uploaded for an approval

- **WHEN** the chunk sent again belongs to a snapshot uploaded when approving a request or a takeover request, and it is refused with the reason clock
- **THEN** this chunk is not sent again, and the work is redone as sharing's SHARING-395.1 says

### Requirement: SYNC-123.1 A snapshot that cannot be used is not imported

IF a chunk of the downloaded snapshot cannot be decrypted (SHARING-3.1), what is joined is not UTF-8 JSON, the content is judged as one that cannot be imported (SYNC-98.7), or its group ID is not this group's ID, THEN the mobile app SHALL write nothing to the local data and report that this snapshot cannot be used; IF a chunk's ciphertext has a format version this phone does not support (SHARING-4.2), or the content is judged to have an unsupported format version, THEN the mobile app SHALL write nothing to the local data and report that the app needs to be updated.

#### Scenario: cannot be decrypted

- **WHEN** in the snapshot for the new phone on the API, a chunk has its last byte changed, was encrypted with another key, or was encrypted with another number as the chunk count in the associated data
- **THEN** it reports that this snapshot cannot be used, and the new phone's local data is unchanged, with no Brisbane

#### Scenario: not JSON

- **WHEN** the snapshot, decrypted, is `hello`, or the two bytes `fffe`, which are not UTF-8
- **THEN** it reports that this snapshot cannot be used

#### Scenario: content that cannot be imported

- **WHEN** the snapshot's content lacks the group's record; the shares of one of its expenses do not add up to the amount; or the category that Uncategorized's category ID refers to is named "Other"
- **THEN** it reports that this snapshot cannot be used, and not one of the snapshot's records is imported

#### Scenario: another group's snapshot

- **WHEN** the new phone is also a member phone of Tokyo and has Tokyo's group key; in the snapshot Tokyo has for it on the API, the content's group ID is Brisbane's
- **THEN** it reports that this snapshot cannot be used

#### Scenario: an unsupported format version

- **WHEN** the first byte of the content of the snapshot's zeroth chunk is `02`; or the format version of the snapshot's content is 2; or the greatest event format version among the events it covers is 2
- **THEN** it reports in each case that the app needs to be updated, and the local data is unchanged

### Requirement: SYNC-124.2 A snapshot is imported in one transaction

WHEN the mobile app imports a snapshot that can be imported, the mobile app SHALL, in the same SQLite transaction, merge each of its records into the same record the local data records for this shared ledger (SYNC-99.1, SYNC-128.3), and store: each record's merged units, stamps, tombstone, creation stamp and whether it is a record that already existed when the group became a shared ledger; the merged result, written into the data of expenses, categories, groups and members (SYNC-125.4, SYNC-127.3); this shared ledger's invites, as when applying events (SYNC-81.1): for an invite whose link unit has arrived after the merge and that has not been permanently deleted, its code, the secret after `#` and the expiry time are stored, an invite that has been permanently deleted is not stored, and the invites this phone already stored that are not in the snapshot do not change; this phone's cursor in this shared ledger, which is the greater of the sequence number the snapshot covers and the cursor it had; this phone's key epoch in this shared ledger, which is the greater of the snapshot's key epoch and the one it had; the latest stamp the phone has seen, which is the latest among the one it had seen and every stamp in the snapshot. If any one of them cannot be saved, or the app is ended before saving finishes, the local data is the same as before the import; once saving finishes, it reports that the snapshot is imported, and all of it is still there after the app is relaunched. The order of the records in the snapshot does not affect the result.

#### Scenario: invites in the snapshot

- **WHEN** Taylor's phone's Brisbane has an invite that has not expired yet, and it uploads a snapshot for the new phone; the new phone imports it
- **THEN** the new phone stores this invite of Brisbane, its code, secret and expiry time all the same as on Taylor's phone; it is still there after the app is relaunched; in the new phone's own snapshot, this invite is exactly the same as in Taylor's phone's snapshot

#### Scenario: this phone knows an invite has already been revoked

- **WHEN** Casey's phone already has Brisbane, and has applied an invite's first event and the event permanently deleting it; the snapshot for it on the API still has this invite
- **THEN** the snapshot is imported; Casey's phone stores no invite of Brisbane, and its own snapshot does not have this invite either

#### Scenario: an invite not in the snapshot

- **WHEN** Casey's phone already has Brisbane, and stores an invite that has not expired yet; the snapshot for it on the API has no invites
- **THEN** the snapshot is imported; Casey's phone still stores this invite

#### Scenario: saving fails partway

- **WHEN** while the new phone imports the snapshot, a write fails, whichever one it is
- **THEN** the new phone's local data is the same as before the import, with no Brisbane, and its personal data does not change; after writing recovers, it imports again and reports that the snapshot is imported, and Brisbane has only one copy of each record

#### Scenario: cursor

- **WHEN** the sequence number the snapshot covers is 5; after the import the new phone syncs, then the app is relaunched, and it syncs again
- **THEN** the downloads of the two syncs are each after=5; after the relaunch Brisbane is still the same as on Taylor's phone

#### Scenario: the key epoch

- **WHEN** Brisbane's key epoch on the API is 2, and the snapshot's key epoch is 2; the new phone's secure store has the group key of key epoch 2; after the import it adds Coffee in Brisbane, and syncs
- **THEN** there is only one upload request, and its key epoch is 2

#### Scenario: the latest stamp seen

- **WHEN** the latest stamp in the snapshot is `T+360000/0/B`; the new phone's clock is T+60000, and after the import it adds Coffee in Brisbane
- **THEN** the stamp of Coffee's event is `T+360000/1/C`

#### Scenario: the key epoch it had and the stamp it had seen are greater

- **WHEN** Taylor's phone uploaded a snapshot for Casey's phone at key epoch 1; after that, Brisbane's key epoch on the API is 2, and the group key of key epoch 2 has been stored for Casey's phone; Casey's phone changes Dinner's title to "Supper" while its clock is T+300000, then its clock is set back to T+60000, and it imports the snapshot, then adds Coffee and syncs
- **THEN** the stamp of Coffee's event is `T+300000/1/B`; there is only one upload request, and its key epoch is 2

#### Scenario: the order of the records

- **WHEN** the records of the same snapshot are put in reverse order, with expenses before their categories and members, and another new phone imports it
- **THEN** the two new phones' Brisbane is exactly the same

### Requirement: SYNC-125.4 A phone that did not have this group before has this shared ledger after importing

WHEN the phone importing a snapshot did not have this group before, the mobile app SHALL make this group a shared ledger on this phone, its data being the snapshot's merged result, the same as what applying events gives: this phone's device ID in this shared ledger is the device ID of its device identity; the group's name is the merged result, it is not archived, and it is placed last among this phone's groups; the members whose two units have all arrived are members or former members, ordered as SYNC-37.1 says, with user IDs following the roster the snapshot brings (SYNC-251.2), and members whom no entry in the roster represents have no user ID; the categories whose three units have all arrived are this group's categories, ordered as SYNC-42.1 says, and the one the snapshot names is this group's Uncategorized; the expenses whose six units have all arrived are this group's expenses, their categories following SYNC-41.1, those in the trash being in the trash, the store each stores being the value of the store unit, and no store when there is no such unit or the value is no store (SYNC-390.3), with only a store not yet sent in the copy when joining again kept as sharing's SHARING-289.6 says; records whose units have not all arrived yet and records that have been permanently deleted appear on no screen. Among expenses of the same day, whichever has the later creation stamp counts as added later (LEDGER-28.1); among expenses in the trash, whichever has the later stamp for "whether it is in the trash" counts as moved in later (LEDGER-77.4, LEDGER-241.2), and they all count as moved in after the expenses already in this phone's trash; an expense's last modified time (LEDGER-120.1) is the milliseconds of the latest stamp among its units, the store unit's stamp counting too when it has that unit; the money unit's stamp counts as usual, whether or not the change that wrote it replaced only the split, because a snapshot carries only the merged result. This phone's personal data and other groups do not change.

#### Scenario: the new phone has Brisbane

- **WHEN** on Taylor's phone, Brisbane was renamed to "Brissie", Blake was removed from the group, and Dana joined after that; there is a category Flights, Shopping is archived, and Other has been deleted; there are Dinner, Lunch and Taxi in the trash; the new phone has the personal expense Coffee run and its own group Osaka, and imports the snapshot
- **THEN** the new phone's groups are Osaka and Brissie, in that order, and Brissie is not archived; the members are Taylor, Casey and Dana, in that order, and the former member is Blake, none of them with a user ID; the categories are the same as on Taylor's phone, in the same order too, with Shopping archived and no Other; the expenses are Dinner, Lunch and Taxi in the trash, every unit the same as on Taylor's phone; Coffee run and Osaka are each the same as before the import

#### Scenario: Uncategorized

- **WHEN** an expense in the snapshot has as its category Other, which has been permanently deleted; after the import, the new phone applies the first event of an expense whose category is one the group does not have
- **THEN** the category the two expenses each store is Brisbane's Uncategorized, with the same ID as on Taylor's phone (SYNC-41.1)

#### Scenario: records whose units have not all arrived, and permanently deleted records

- **WHEN** the snapshot has the expense Brunch, whose only unit is the title, the member Evan, with only the name, and the permanently deleted expense Fuel; after the import, the new phone applies the events of Brunch's other five units, the event changing Evan to not removed from the group, and Fuel's first event
- **THEN** after the import none of the three appears; after applying, Brunch and Evan appear, and Fuel still does not appear

#### Scenario: the order of expenses of the same day and of the trash

- **WHEN** in the snapshot, the expenses of `2026-10-30`, by creation stamp from earliest to latest, are Dinner, Lunch and Coffee; Taxi and Snack are in the trash, Taxi's stamp for "whether it is in the trash" being the earlier; the new phone already had the personal expense Old receipt in the trash
- **THEN** on the new phone, Brisbane's expenses from top to bottom are Coffee, Lunch and Dinner; the trash from top to bottom is Snack, Taxi and Old receipt

#### Scenario: the last modified time

- **WHEN** in the snapshot, the latest stamp among Dinner's units is the title's `T+180000/0/A`
- **THEN** on the new phone, Dinner's last modified time is T+180000

#### Scenario: the store's stamp counts too

- **WHEN** in the snapshot, the milliseconds of the stamps of Dinner's six units are all T, and its store is Starbucks, the milliseconds of that stamp being T+180000
- **THEN** on the new phone, the store Dinner stores is Starbucks, with its address and location; its last modified time is T+180000

#### Scenario: a money unit that replaced only the split counts as usual

- **WHEN** in the snapshot, the milliseconds of the stamps of Dinner's other five units are all T, and the money unit's change at T+180000 only added a split to it, with the amount, currency, payers and shares all unchanged
- **THEN** on the new phone, Dinner's last modified time is T+180000

### Requirement: SYNC-126.1 Receives from the next event on after importing, exactly the same as a phone that received the events all along

WHEN the mobile app syncs this shared ledger after importing a snapshot, the mobile app SHALL continue downloading from the event after the sequence number the snapshot covers (SYNC-69.2), so every event is applied, each record exists only once, and an event already in the snapshot does not change the data when applied again; after it has synced until there are no new events, this shared ledger on this phone is exactly the same as on a phone that has received the events all along (each item SYNC-91.1 lists), and the records of the two phones' snapshots are exactly the same too: each unit's value and stamp, the tombstone, the creation stamp, and whether it is a record that already existed when the group became a shared ledger. After that, its changes in this shared ledger are written as events as usual (SYNC-21.1), with stamps that use its own device ID, are uploaded as usual, and are applied by other phones as usual.

#### Scenario: events after the snapshot

- **WHEN** Brisbane has five events, which Taylor's phone has all applied, and it uploads a snapshot (covering sequence number 5); after that, Taylor's phone adds Taxi, and Casey's phone changes Dinner's title to "Supper", each uploaded; the new phone imports the snapshot and syncs two times
- **THEN** the first sync's download is after=5, and the second's is after=7; the new phone's Brisbane has Taxi and Supper, only one copy of each expense, exactly the same as Taylor's phone's Brisbane after it syncs

#### Scenario: events already in the snapshot

- **WHEN** Taylor's phone uploaded Dinner's event (sequence number 1), the download after the upload got no response (SYNC-160.2), and it uploads a snapshot while its cursor is still 0; the new phone imports it and then syncs
- **THEN** the download is after=0, and gets Dinner's event; the new phone has only one Dinner, and there are no records events not applied leave

#### Scenario: the two phones' snapshots

- **WHEN** Taylor's phone's Brisbane has records that already existed when the group became a shared ledger, records another phone added and changed, records whose units have not all arrived yet, and records that have been permanently deleted; the new phone imports its snapshot, the two phones each sync until there are no new events, then each upload a snapshot
- **THEN** the two snapshots cover the same sequence number and have the same category ID for Uncategorized, and their records, regardless of order, are exactly the same

#### Scenario: the new phone's changes

- **WHEN** after the import, the new phone adds Coffee in Brisbane, renames Brisbane to "Brissie", and syncs; Taylor's phone then syncs
- **THEN** the device ID in the stamps of the two events is C in each, and the renaming event carries the version it is based on, which is the stamp of the group's name in the snapshot; Taylor's phone has Coffee, the group is called "Brissie", and the two phones' Brisbane is exactly the same

#### Scenario: the API deletes the snapshot after the import

- **WHEN** the new phone syncs after importing the snapshot
- **THEN** the API no longer has a snapshot for the new phone (SYNC-111.1); the new phone imports again and reports no snapshot, and the local data does not change

### Requirement: SYNC-127.3 A phone that already has this shared ledger keeps its own changes and events waiting to upload when importing

WHEN the phone importing a snapshot already has this shared ledger, the mobile app SHALL merge the snapshot into the records it has (SYNC-99.1), the stored group name, members, categories and expenses being the merged result, the same as when applying events (SYNC-29.3, SYNC-36.4, SYNC-39.2 to SYNC-41.1): its own changes whose stamp is later stay, and those whose stamp is earlier are replaced by the snapshot's; its events waiting to upload all stay, with their event IDs, order, content and whether they have been checked all unchanged, and are uploaded as usual afterwards; whether the group is archived, this phone's device ID in this shared ledger and the records events not applied leave all stay unchanged, members' user IDs follow the roster after the merge (SYNC-251.2), and all stay unchanged when the snapshot brings no roster records; the cursor does not go back (SYNC-124.2). For an expense this phone already has, the last modified time (LEDGER-120.1) follows the units of this stored expense that this import changed: it is the milliseconds of the latest of their stamps in the snapshot, unchanged when that is earlier than the time already kept; it does not change when the import did not change this stored expense. The money unit counts only when the stored amount, currency, payments, shares or this expense's split differ because of it (SYNC-391.2), and the store follows SYNC-390.3; a unit whose stamp was replaced while the stored expense does not differ because of it does not count. So when a change is not changed again afterwards, two phones that received it through a snapshot and through events have the same last modified time; when a unit is changed and then changed back to its original value, the same time is not guaranteed: the phone applying the events one by one records the time of the later change, while for the phone receiving only the snapshot after it, the stored expense does not differ because of it, and the time does not change. When the snapshot brings an expense this phone did not have before, it is, as in SYNC-125.4, the milliseconds of the latest stamp among its units.

#### Scenario: coming back after a long time offline

- **WHEN** Brisbane on each of the two phones has Dinner, and each phone has synced. Casey's phone has no network, and at T+60000 changes Dinner's title to "Supper" and adds Coffee; Taylor's phone at T+120000 changes Dinner's title to "Brunch" and its note to "Window seat", adds Lunch, renames Brisbane to "Brissie", uploads all of it, and then uploads a snapshot for Casey's phone. Casey's phone's network comes back, and it imports the snapshot without syncing
- **THEN** Casey's phone's Brisbane is called "Brissie", Dinner's title is "Brunch" and its note "Window seat", and there are Lunch and Coffee; its two events waiting to upload are the same as before the import. It then syncs: the download at the start is after=<the sequence number the snapshot covers>, and the two events are uploaded; after Taylor's phone syncs again, the two phones' Brisbane is exactly the same, with Dinner's title "Brunch" on each, and Coffee on each

#### Scenario: its own later change

- **WHEN** Taylor's phone changes Dinner's title to "Brunch" at T+60000 and uploads it, and uploads a snapshot for Casey's phone; Casey's phone has no network, changes Dinner's title to "Supper" at T+120000, and then imports the snapshot
- **THEN** on Casey's phone, Dinner's title is still "Supper"; after the two phones each sync, the title is "Supper" on each

#### Scenario: the cursor does not go back

- **WHEN** the two phones' cursors are each 3; Casey's phone uploaded two events, then synced once more, and its cursor is 5; Taylor's phone did not sync again, and uploads a snapshot for Casey's phone (covering sequence number 3); Casey's phone imports it and then syncs
- **THEN** the snapshot is imported, and Casey's phone's Brisbane is the same as before the import; the sync's download is after=5

#### Scenario: what stays only on this phone

- **WHEN** Casey's phone archived Brisbane, and has one record an event not applied left; it imports a snapshot
- **THEN** Brisbane is still archived; the members' user IDs, the records events not applied leave, and the device ID in the stamps of the events this phone writes afterwards are all the same as before the import

#### Scenario: the same last modified time through a snapshot and through events

- **WHEN** Taylor's phone and Casey's phone each have Dinner, with the last modified time T; an event at T+180000 that changes Dinner's money unit to one with the same amount, currency, payments and shares, carrying Dinner's even split besides, and an event at T+60000 that only changes Dinner's title to "Supper", have each been applied by Taylor's phone and neither by Casey's phone yet; Taylor's phone uploads a snapshot for Casey's phone, and Casey's phone imports it
- **THEN** on each of the two phones, Dinner's title is "Supper" and its last modified time is T+60000, not T+180000: that split is not one this app wrote (SYNC-435.1), and the money unit did not change the stored expense

#### Scenario: the snapshot replaced this expense's split

- **WHEN** the same two phones, but the event at T+180000 carries Dinner's items; Taylor's phone applies it, then uploads a snapshot for Casey's phone, and Casey's phone imports it
- **THEN** on each of the two phones, Dinner's last modified time is T+180000, and Edit Expense is "Split, By item"

### Requirement: SYNC-128.3 Records in a snapshot whose IDs belong to another space are not imported

IF the ID of an expense, category or member in a snapshot is, in the local data, an expense, category or member of another space (SYNC-32.1), or the code of an invite in a snapshot is, in the local data, the code of an invite of another shared ledger (SYNC-81.1), THEN the mobile app SHALL not import that one, nor change that data, the snapshot's other records being imported as usual, and the expenses that use that category being stored and showing Uncategorized as SYNC-41.1 says; IF that one is the snapshot's Uncategorized, the snapshot's group ID is, on this phone, the ID of a group that is not a shared ledger or of its personal space, or this phone already has this shared ledger while its Uncategorized is not the category the snapshot names, THEN the mobile app SHALL import none of the snapshot, write no local data, and report that this snapshot cannot be used.

#### Scenario: a personal expense and another group's member

- **WHEN** the new phone has the personal expense Coffee run and its own group Osaka, and Osaka has the member Dana; in Taylor's phone's Brisbane, an expense Hacked has Coffee run's ID as its ID, a member has Dana's member ID as their ID, and there is also Dinner; the new phone imports the snapshot
- **THEN** the snapshot is imported; Coffee run and Osaka's Dana are each the same as before the import; the new phone's Brisbane has Dinner, and neither Hacked nor that member

#### Scenario: a personal category

- **WHEN** in Taylor's phone's Brisbane, a category has the ID of one of the new phone's personal categories, and Lunch uses this category; the new phone imports the snapshot
- **THEN** the new phone's personal categories do not change; Brisbane does not have that category, and the category Lunch stores is Brisbane's Uncategorized

#### Scenario: the code of another shared ledger's invite

- **WHEN** the new phone's Osaka is a shared ledger and stores an invite; Brisbane's snapshot has an invite with the same code and a different secret, and also Dinner; the new phone imports the snapshot
- **THEN** the snapshot is imported; Osaka's invite is the same as before the import; the new phone's Brisbane has Dinner and stores no invite; the snapshots it uploads for Brisbane afterwards have no invite either

#### Scenario: Uncategorized's ID belongs to another space

- **WHEN** the new phone's Osaka is a shared ledger, and it has applied a category event carrying three units, whose ID is the ID of Brisbane's Uncategorized; the new phone imports Brisbane's snapshot
- **THEN** it reports that this snapshot cannot be used; the new phone's local data does not change, and there is no Brisbane

#### Scenario: the group ID is that of a group that is not a shared ledger

- **WHEN** Tokyo is a shared ledger on Taylor's phone, and on Casey's phone a group with the same group ID that is not a shared ledger; Casey's phone is a member phone of Tokyo and has its group key; Taylor's phone uploads Tokyo's snapshot for it, and Casey's phone imports it
- **THEN** it reports that this snapshot cannot be used; Casey's phone's local data does not change, and Tokyo is still not a shared ledger

#### Scenario: the group ID is the ID of this phone's personal space

- **WHEN** the API has a group whose ID is the ID of the new phone's personal space; the new phone is a member phone of it, has its group key, and has the personal expense Coffee run; Taylor's phone uploads for the new phone a snapshot of this group that can be imported, and the new phone imports it
- **THEN** it reports that this snapshot cannot be used; the new phone's local data does not change, Coffee run is still a personal expense, and no group is added

#### Scenario: the existing shared ledger's Uncategorized is another one

- **WHEN** Casey's phone already has Brisbane; the snapshot for it on the API can be imported, but its Uncategorized's category ID is not the ID of Brisbane's Uncategorized on Casey's phone, being that of another category named "Uncategorized", `#757575`, not archived
- **THEN** it reports that this snapshot cannot be used; Casey's phone's local data does not change

### Requirement: SYNC-164.1 A phone that has fallen behind imports the snapshot for it, then goes on syncing

WHEN a download at the start of a sync gets the answer that a snapshot is needed, that is, status code 410 and a body that passes SYNC-137.1's judging, the mobile app SHALL apply no events, not move the cursor, record that this shared ledger is waiting for a snapshot (SYNC-165.1), and ask the API whether this group has a snapshot for this phone: when the sequence number the snapshot in the answer covers is greater than this phone's cursor, it downloads and imports it as SYNC-121.1 to SYNC-128.3 say, and once it is imported, downloads again from the new cursor in the same sync, then uploads and downloads again as usual (SYNC-68.3); when the sequence number it covers is no greater than the cursor, it does not download its chunks, and treats it as no snapshot. IF there is no snapshot, this phone has no group key of that key epoch, the snapshot cannot be used, the app needs to be updated, or one of the requests does not get the response it needs, THEN the mobile app SHALL end this sync, not upload, keep every event waiting to upload, and do as this requirement says again at each later sync. A sync imports only once: when the download after the import gets the answer that a snapshot is needed again, this sync ends, with no upload.

#### Scenario: no snapshot yet

- **WHEN** Taylor's phone has fallen behind, adds Dinner and then syncs two times
- **THEN** at each sync, the API receives, in order, its download for Brisbane (after=0) and the request asking whether there is a snapshot, and no other request; Dinner is stored, its event is still waiting to upload, and Taylor's phone does not have Lunch

#### Scenario: there is a snapshot now

- **WHEN** then Casey's phone syncs, and uploads a snapshot for it (SYNC-166.1); Taylor's phone syncs again
- **THEN** the API receives, in order, Taylor's phone's download (after=0), the request asking whether there is a snapshot, the request downloading the zeroth chunk, a download (after=1), an upload and a download (after=1); Taylor's phone has Lunch and Dinner, one of each, and no events waiting to upload; Dinner's event has sequence number 2 on the API

#### Scenario: the sequence number the snapshot covers is no greater than the cursor

- **WHEN** Taylor's phone has fallen behind; the API has a complete snapshot for it, covering sequence number 0; it syncs
- **THEN** the API receives only its download (after=0) and the request asking whether there is a snapshot, with no request downloading a chunk; Taylor's phone does not have Lunch, and Brisbane is still waiting for a snapshot

#### Scenario: still behind after the import

- **WHEN** Casey's phone uploaded Lunch, Taxi and Coffee, with sequence numbers 1 to 3, and the cleanup deleted them all; the snapshot for Taylor's phone on the API covers sequence number 1, with Lunch in its records and neither Taxi nor Coffee; Taylor's phone adds Dinner and then syncs two times
- **THEN** the first sync imported the snapshot, and Taylor's phone has Lunch; the download after the import is after=1, and gets the answer that a snapshot is needed again, so this sync ends, with no upload. The second sync has only a download (after=1) and the request asking whether there is a snapshot. Dinner's event is still waiting to upload, and Brisbane is still waiting for a snapshot

#### Scenario: cannot import

- **WHEN** Taylor's phone has fallen behind, and has added Dinner; a chunk of the snapshot for it on the API cannot be decrypted; or the request asking whether there is a snapshot gets no response; or the request downloading the zeroth chunk gets no response. It syncs
- **THEN** in each case this sync has no upload; Taylor's phone does not have Lunch, Dinner's event is still waiting to upload, and Brisbane is still waiting for a snapshot

### Requirement: SYNC-165.1 A shared ledger waiting for a snapshot is used for bookkeeping as usual

WHILE a shared ledger is waiting for a snapshot, the mobile app SHALL let it be used for bookkeeping as usual: its changes are stored as usual and written as events waiting to upload (SYNC-21.1), the events already waiting to upload all stay, with their event IDs and order unchanged, saving does not wait for a sync, and no alert shows either (SYNC-88.1); other shared ledgers sync as usual. A shared ledger is waiting for a snapshot from the moment a download at the start of its sync gets the answer that a snapshot is needed until the mobile app stores a page one of its downloads got, and the flag that it is no longer waiting is stored in the same SQLite transaction as that page; importing a snapshot itself does not change it. It is recorded in the local data, and stays so after the app is relaunched, before it syncs again, and the mobile app's other features can read whether a shared ledger is waiting for a snapshot. A group that is not a shared ledger is not waiting for a snapshot.

#### Scenario: while waiting

- **WHEN** Taylor's phone has fallen behind, and Tokyo is also a shared ledger; after Taylor's phone syncs Brisbane, it adds Dinner, renames Brisbane to "Brissie", then syncs Tokyo
- **THEN** Brisbane is waiting for a snapshot, and Tokyo is not; Dinner and the new name are each stored, and Brisbane has two events waiting to upload, in the order they were written; Tokyo's sync gets a page as usual

#### Scenario: after relaunching

- **WHEN** then the app is relaunched with no network
- **THEN** Brisbane is still waiting for a snapshot, and the two events waiting to upload are each still there, with their event IDs and order unchanged

#### Scenario: after filling in

- **WHEN** Taylor's phone is waiting for a snapshot; Casey's phone syncs and uploads a snapshot for it; Taylor's phone syncs, then the app is relaunched
- **THEN** Brisbane is not waiting for a snapshot, nor after the relaunch

#### Scenario: ordinarily

- **WHEN** Brisbane is a shared ledger, and a sync gets a page; Tokyo is not a shared ledger
- **THEN** neither of the two groups is waiting for a snapshot

### Requirement: SYNC-166.1 A phone that keeps up uploads snapshots for the member phones that need a snapshot

WHEN a sync's download and upload are done, without stopping partway (SYNC-71.4, SYNC-78.2, SYNC-160.2), and the response of this sync's last download that got a page listed member phones that need a snapshot (SYNC-162.1, SYNC-163.1), the mobile app SHALL, before this sync ends, upload a snapshot of this shared ledger for each of them in the order listed (SYNC-114.3 to SYNC-120.1), the recipient device ID being the one listed, and uploading the next only once one is uploaded. IF one is not uploaded, whether because there are events waiting to upload, there is no group key, the snapshot is too large, snapshots are full, or a request failed, THEN the mobile app SHALL upload no more snapshots in this sync, and later syncs do it again by the response at that time. When the response does not have this header, its value cannot be read as device IDs (SYNC-163.1), or no download in this sync got a page, no snapshot is uploaded. Uploading snapshots is in the background like the rest of the sync: it does not block saving, and no alert shows (SYNC-88.1).

#### Scenario: uploading for a phone that has fallen behind

- **WHEN** Taylor's phone has fallen behind, and has synced once; Casey's phone syncs
- **THEN** the API receives, in order, Casey's phone's download (after=1) and the zeroth chunk of a snapshot, and no other request; that chunk's request carries A, key epoch 1, the covered sequence number 1 and the chunk count 1; decrypting the snapshot gives records that include Lunch

#### Scenario: no phone needs a snapshot

- **WHEN** each of the two phones keeps up, and Casey's phone syncs
- **THEN** the API receives only one download request

#### Scenario: there is already a snapshot that connects

- **WHEN** after Casey's phone has uploaded a snapshot for Taylor's phone, it syncs once more
- **THEN** the API receives only one download request, and no chunk request

#### Scenario: with events waiting to upload

- **WHEN** Taylor's phone is waiting for a snapshot; Casey's phone's secure store has no group key for Brisbane, and it adds Coffee and then syncs; after that it has that key, and syncs again
- **THEN** the first sync uploads no snapshot: Coffee's event is still waiting to upload (SYNC-115.1); in the second sync, Coffee's event is uploaded, and only after that is the snapshot uploaded, covering sequence number 2, with Lunch and Coffee in its records

#### Scenario: two phones need a snapshot

- **WHEN** the new phone is also a member phone of Brisbane; the sequence number Brisbane is cleared to is 1, and the new phone and then Taylor's phone download from cursor 0, each getting the answer that a snapshot is needed; Casey's phone syncs
- **THEN** the API receives the chunks of two snapshots in order, first the one for the new phone, then the one for Taylor's phone, with different snapshot IDs, and no requests in progress at the same time

#### Scenario: not uploaded

- **WHEN** the same two phones need a snapshot; while Casey's phone syncs, the zeroth chunk of the first snapshot gets no response; it then syncs again
- **THEN** the first sync sends no more chunks, and does not upload for Taylor's phone; in the second sync the two are each uploaded, and the one for the new phone has another snapshot ID

#### Scenario: the header's value cannot be read as device IDs

- **WHEN** the API returns Casey's phone a page whose `x-snapshot-needed-by` is `none`, or the same device ID written two times
- **THEN** Casey's phone does not upload a snapshot

#### Scenario: the sync stops partway

- **WHEN** Taylor's phone is waiting for a snapshot; Casey's phone adds Coffee and then syncs, the upload is confirmed, and the download after the upload gets no response; it then syncs again
- **THEN** the first sync uploads no snapshot, although the response to its download at the start listed Taylor's phone; the second sync's download gets a page, after which it uploads a snapshot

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
