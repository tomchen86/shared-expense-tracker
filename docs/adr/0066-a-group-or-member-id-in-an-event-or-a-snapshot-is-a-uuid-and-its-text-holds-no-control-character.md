# ADR-0066: A group or member ID in an event or a snapshot is a UUID, and its text holds no control character

- Date: 2026-12-11
- Status: Accepted

## Context

ADR-0061 made every ID in an event or a snapshot one or more visible ASCII characters, and left two things open.

Group and member IDs (#390):

- An import refuses a file in which a group's or a member's ID is not a lowercase version-4 UUID (BACKUP-50.1, #384), because the API takes a group ID only in that form (SYNC-48.1), and a joining phone and an approving phone take a member ID only in that form (SHARING-95.2, SHARING-191.3).
- A phone stores a member for each member record its ledger merges, under the record's ID. ADR-0061 lets that ID be any visible ASCII text. No build of this app writes one that is no UUID, so only another client can. A phone that merged one could not import its own export, and its move to a new phone, which reads the same file, would fail.
- ADR-0061 considered "only a lowercase UUID" for every ID and found it narrower than its problem needed.

Text (#372):

- ADR-0061's Consequences: "Texts (a title, a note, a name) can still hold any character, and on iOS a NUL in one cuts what the phone stores and shows."
- On iOS, expo-sqlite binds text up to its first NUL, so a title `Din`, NUL, `ner` is stored as `Din` there and whole on Android. The record's own JSON keeps the text whole, so the phone's stored expense and its record disagree.
- An unpaired surrogate has no UTF-8 form, so what each platform stores for one is its own choice.
- A text field takes whatever is pasted into it. A note is the only field with more than one line.

The API cannot check either: it holds only encrypted content and never a key that opens it (ADR-0015). The IDs it does read (group, event and device IDs, invite codes) already have their form.

The owner decided on 2026-12-11, before the first release: sync also takes only UUIDs for group and member IDs (#390), and, asked the same day, for the member ID and the user ID a roster entry represents; sync and import refuse control characters in free text, and the app removes them as they are typed or pasted, keeping a newline and a tab in a note (#372). ADR-0058 lets format version 1 change by a new ADR until a release tag contains it. No release tag exists.

## Decision

- In an event, the ID of a group record or a member record is a lowercase version-4 UUID, the form the API asks of a group ID, and so are the member ID and the user ID a roster entry represents. In a snapshot, so are its group ID, its group record's ID, each member record's ID and each roster entry's member ID and user ID (SYNC-467.1).
  - A roster entry's member ID need not name a member the phone has: an event is judged by itself (ADR-0016, ADR-0021). The app writes only such UUIDs there: member IDs and its user ID come from its own UUIDs, and an approving phone takes a joining phone's user ID only in that form (SHARING-191.3).
  - Every other ID stays under ADR-0061: other kinds of record, a roster entry's own ID (a device ID), and every other ID a unit's value holds, such as a payer, a sharer or a repayment's two people. An event is judged by itself, and may name a person the phone has no member for.
- In an event or a snapshot, a text a person typed holds no control character (U+0000 to U+001F, U+007F to U+009F) and no unpaired surrogate. An expense's note may hold a line feed and a tab (SYNC-468.1).
  - The texts: an expense's title and note, the category name saved with it, the name of each row of its split, its store's name and address; a category's, a group's and a member's name.
  - Every other character is allowed, format characters too: an emoji joined with U+200D, a direction mark, a line or paragraph separator.
- Every phone checks both where it judges a structure, in `packages/domain`. An event against either is refused for its structure and recorded, and the rest of its page is applied; a snapshot against either cannot be imported; the phone's own unsent change is judged alike, and one the phones refuse is taken back (ADR-0043).
- The app removes those characters from a text field as text is typed or pasted, so it writes none (SHELL-76.1). A phone that reads a join request whose name holds one treats the request as unreadable (SHARING-191.3).
- An import refuses a file in which one of those texts holds a control character (BACKUP-54.1), or in which a shared ledger's stored record breaks either rule (BACKUP-55.1).
- The API does not change. The format version stays 1.

Also considered:

- UUIDs for every ID: no stored group or member comes from a payer's, a sharer's or a repayment's ID, and the format's scenarios name payers and sharers by any ID. A later change takes a new format version.
- Leaving a roster entry's member ID and user ID under ADR-0061, as the first draft of this ADR did: the phone stores the user ID with the member it represents (SYNC-251.2), so a user ID that is no UUID would reach the phone's own tables. The owner chose UUIDs for both on 2026-12-11, before the first release.
- Refusing only NUL: it leaves the other control characters, which no field needs and whose handling on each platform has not been measured, and unpaired surrogates.
- Refusing format characters or line and paragraph separators as well: emoji sequences and text in right-to-left scripts need format characters, and the separators are stored alike everywhere.
- Removing the characters from a received text instead of refusing the event: phones would hold a text that differs from its event, and every phone would have to remove alike; a refusal is a rule every phone already applies alike.
- Cleaning an import file instead of refusing it: an export the app wrote never holds one, and a changed record would no longer match the other phones' copies.

## Consequences

- A member's phone that writes such an event is refused by every phone, itself included once it runs this rule. Nobody is told about another phone's refused event (SYNC-31.2).
- No stored group or member has an ID or a user ID that is no UUID, so a phone's export imports again and a move to a new phone is not refused for one (BACKUP-50.1).
- Nothing was released under the earlier rule, and nobody holds data from it: no rule repairs a record stored before this. A build from main before this that stored one cannot change that unit, cannot make a snapshot of the ledger, and has its own export refused, as ADR-0061 describes for an ID.
- A pasted carriage return is removed, so text from a system that ends lines with a carriage return and a line feed keeps its line feeds in a note; in every other field the lines join.
- A text column that the phone fills from another phone (an invite card's group name, a refused event's content) may still hold any character, and an import does not judge it.
- After the first release, allowing or refusing another character, or another form of ID, takes a new format version (ADR-0058).
- The checks are offline sync, so they get a branch coverage threshold as they are added (`AGENTS.md` rule 8).
