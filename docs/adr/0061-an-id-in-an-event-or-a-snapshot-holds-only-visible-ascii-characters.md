# ADR-0061: An ID in an event or a snapshot holds only visible ASCII characters

- Date: 2026-12-10
- Status: Accepted

## Context

Format version 1 lets a record's ID be any text that is not empty, for an expense, a category, a group, a member, a "not a duplicate" record and a repayment, and the same goes for the IDs a unit's value holds: an expense's category, the people of its payments, shares and split, a repayment's payer and receiver, the member and user a roster entry names, and the two expenses of a "not a duplicate" record. Only two kinds of ID are narrower: a device ID, in every stamp and as a roster entry's ID, is one or more visible ASCII characters, and an invite's code is base64url (ADR-0016, ADR-0026, ADR-0039).

Issue #343, from the Codex pass of PR 335's review:

- On iOS, expo-sqlite binds text with a length of −1 (`SQLiteBindValue.swift`), so SQLite takes the text up to its first NUL. An ID `R`, NUL, `B` is stored, and looked up, as `R`.
- A phone that holds a record `R` then merges an event for `R`, NUL, `B` into `R`'s record. The merge throws on the mismatch (SYNC-18.1), the page of events rolls back, and every later sync of that ledger stops at the same page.
- Android stores such text whole, so two phones that read the same events hold different IDs.

A NUL is not the only such character. A phone hands its text to SQLite as UTF-8, and an unpaired surrogate has no UTF-8 form. In the tests' Node SQLite, an event whose record ID ends with one makes the page fail with a foreign key error (a probe run while writing #343's spec, 2026-12-10). Other control characters, white space and letters outside ASCII each go through each platform's text handling on the way in. That handling has not been measured, and nothing needs them.

What the app writes:

- Every ID is a lowercase UUID. The phone draws its IDs with `createUuid`, and a device ID with `randomUUID`. The API takes a group ID only in that form (SYNC-48.1, ADR-0024). An invite's code is base64url.
- So only a phone that follows other rules, or a wrong one, can write another ID. A member's phone can write any event that its key seals (ADR-0015).

ADR-0058 keeps every value format version 1 allowed, and lets version 1 change by a new ADR until a release tag contains it. No release tag exists.

## Decision

- An ID in an event or a snapshot is one or more visible ASCII characters, U+0021 to U+007E: the rule a device ID already follows (SYNC-451.1).
  - In an event, this covers the record's ID, of every kind, and every ID a unit's value holds.
  - In a snapshot, it also covers the snapshot's group ID and its Uncategorized category ID.
  - It sets no length. An event's 65,536 bytes and a snapshot's limits bound an ID, as before.
- Every phone checks it where it already judges a structure, in `packages/domain`:
  - An event against it is refused for its structure, also one that deletes a record for good. Structure is the first reason (SYNC-10.2), and a phone keeps a record of the refused event (SYNC-31.2).
  - A snapshot against it cannot be imported (SYNC-98.6), and the phone reports it unusable (SYNC-123.1).
  - The phone's own unsent changes are judged the same way, though the app never writes such an ID.
- An import refuses an export file whose shared ledger holds a record with such an ID, or keeps a received result with one beside a record (SYNC-351.1), with the alert every unusable file gets (BACKUP-48.2). No phone stores such a record after this, so the file was changed by hand, or a build from before this stored it (Consequences). Without this check, the phone would hold a record that it cannot change and that stops it from making a snapshot.
- An import also refuses a file in which, in any space, an expense's or a repayment's own ID, or a shared ledger's repayment's payer or receiver, is such an ID (BACKUP-45.2, BACKUP-46.2); and one in which a group that is no shared ledger, one of its members, or any category in the file has such an ID (BACKUP-49.1). The app writes none of them, and once that group becomes a shared ledger they are records' IDs and the IDs in their units (SYNC-20.1, SYNC-420.1); a group's expense can name a category of another space.
- The API does not change. It reads no event or snapshot content (ADR-0015). The IDs it does read (group IDs, event IDs, device IDs and invite codes) already have a narrower form.
- The format version stays 1 (ADR-0058).

Also considered:

- Refusing only control characters, as #343 suggests: it leaves unpaired surrogates, which also make a page fail. It also leaves white space and letters outside ASCII, which no ID the app writes holds.
- Only a lowercase UUID: narrower than this problem needs. The format's own tests and scenarios use IDs such as `dinner` and `cat-food`.
- Binding text with its length on iOS, or storing IDs as bytes: a change to native code or to every table. Text values would still differ between the platforms, and no ID the app writes needs it.
- Turning such an ID into another one on arrival: every phone would have to agree on the mapping, while a refusal is a rule that every phone already applies alike.

## Consequences

- An event of another phone with such an ID is refused and recorded. The rest of its page is applied, and the ledger syncs on. Nobody is told, as for any other phone's event refused for its structure. A snapshot with such an ID is not taken in, as any unusable snapshot (SYNC-123.1).
- A build from main before this accepts such an event. On iOS it can stop the ledger's sync as #343 describes; on Android it stores the ID. After the update the phone keeps what it stored, and that record is stuck there:
  - A change to it that carries such an ID cannot be saved: the phone judges its own event as any other (SYNC-21.1), refuses it, and the change fails as a whole. An event holds only the units that changed, so a change that leaves alone the unit holding such an ID is saved, unless the ID is the record's own, which every change to it carries.
  - Such a change written before the update and sent after it is refused by updated phones and by this one, which takes it back (ADR-0043).
  - The phone cannot make a snapshot of that ledger at all: its snapshot holds the record, and fails its own check. Each of its syncs ends with an error while a newcomer waits for its snapshot, and no newcomer gets one from it; another member's phone can still give one.
  - Its own export file is refused on import (BACKUP-48.2), on that phone and every other.
  - Only these lead there: an event or a snapshot with such an ID that the phone took in before the update; a received result (SYNC-351.1) that holds one; or an export file that holds one, imported by a build from before the update. None is known, and no release contains the earlier rule, so no rule repairs such a record.
- Texts (a title, a note, a name) can still hold any character, and on iOS a NUL in one cuts what the phone stores and shows. This decision does not cover them.
- After the first release, allowing any other character in an ID takes a new format version (ADR-0058).
- The check is offline sync, so it gets a branch coverage threshold as it is added (`AGENTS.md` rule 8).
