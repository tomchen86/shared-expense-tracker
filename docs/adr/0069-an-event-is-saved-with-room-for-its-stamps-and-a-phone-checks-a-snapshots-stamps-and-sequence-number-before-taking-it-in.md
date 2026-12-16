# ADR-0069: An event is saved with room for its stamps, and a phone checks a snapshot's stamps and sequence number before taking it in

- Date: 2026-12-17
- Status: Accepted

## Context

Three accepted ADRs say something about an event's size and a snapshot's checks that does not hold (#436, #453):

- ADR-0027 says a stamp put in place of another "is no longer than the one it replaces, so no event grows when its stamp or its bases are replaced, and an event saved at the size limit still fits in an upload", and that this holds while a stamp's milliseconds have 13 digits. Both replacements can lengthen a stamp. The stamp a phone takes from the API for an event it uploaded before (SYNC-96.1) can have a counter with more digits than the one it held, and every waiting event based on that version carries it. The next millisecond can have a digit more (SYNC-85.2). An event saved at exactly 65,536 bytes then has 65,537, the API refuses its upload, and every event of that ledger waits behind it for good.
- ADR-0021 measures an event at save as the length of its plaintext plus 41 bytes, which leaves no room for either.
- ADR-0028 says a phone checks that a snapshot decrypts under the group key, names this group and is well formed, "and nothing more". A stamp in a snapshot can then be any valid stamp. The latest stamp a phone has seen is one for all of its shared ledgers, so one snapshot with the largest stamp stops the phone from stamping any change, and one stamped a year ahead makes every later change of the phone be refused by every phone (ADR-0016's 10 minutes). The sequence number the content says it covers can also differ from the one the API holds for the snapshot, which the API cannot check, as it cannot read the content; the phone's cursor then passes the end of the log, and the API refuses each of its downloads.

What exists and stays: a phone must take the stamp the API holds for its own event (ADR-0027), and a stamp that is replaced must be later than every stamp left; a phone never drops a change the user saved because of its size after the save; each number of a stamp is at most 9,007,199,254,740,991, which has 16 digits (ADR-0016); a refused change at save shows an alert and keeps the input (ADR-0021).

Also considered:

- Checking the size when a stamp is replaced. The change is already saved, so the only way out is to drop it.
- Replacing a stamp only with one of the same length. It contradicts the counter 0 of ADR-0027, and cannot follow the stamp the API holds.
- A fixed margin, such as 512 bytes. Simpler to state, but it is a proof only for a counted number of units.
- For a snapshot, a bound of 5 or of 15 minutes, or a time the API gives with the snapshot. The first refuses honest snapshots whenever two phones' clocks are 5 minutes apart in total, which the API allows; the second doubles the time a phone can lose its own changes after a snapshot stamped at the bound (below); the third changes an API shape for a narrow case.

## Decision

- **An event's size at save is counted with room for its stamps.** To the measure of ADR-0021 the phone adds, for the event's stamp and for each version a unit in it is based on, the digits that the stamp's milliseconds and counter lack to 16 each. An event over 65,536 bytes so counted is not saved, as ADR-0021 says (SYNC-27.3). The same count holds for the events a sync writes after its download (SYNC-411.2, SYNC-437.2, SYNC-439.2). A replacement changes only those two numbers of those stamps and never a device ID, so an event saved this way is at most 65,536 bytes after any replacement. This takes the place of the two sentences of ADR-0027 quoted above, and adds to ADR-0021's measure; the limit itself, the 41 bytes and what the API stores do not change.
- **A phone takes in no snapshot with a stamp more than 600,000 milliseconds ahead of its own corrected time** (SYNC-477.1). The stamps are those of units, of tombstones and of creation; only the milliseconds are bounded, and a large counter is followed by the next millisecond. This is ADR-0016's bound for an event, with one difference that is a choice of its own: an event is judged against the time the API received it, so every phone reaches the same verdict; a snapshot has no such time, so each phone judges it against its own corrected time, and two phones can judge the same content differently. That is sound because a snapshot is made for one phone and a refusal writes nothing.
- **A phone takes in no snapshot whose content covers another sequence number than the API's answer gave for it** (SYNC-478.1).
- Both checks come after the checks of ADR-0028, whose "and nothing more" they replace, wherever a phone takes a snapshot in: a new phone, a phone that has fallen behind, and a phone that joins. A snapshot that fails one is one that cannot be used, with what a phone already does and shows for that (SYNC-123.1, SYNC-164.1, SHARING-221.1). The snapshot's format, the event format and the API do not change.

## Consequences

- A user reaches the size alert sooner: by 18 bytes for a new record's event stamped as today's stamps are, and by 18 more for each version it is based on, out of 65,495.
- Two kinds of waiting event have no room, and a replacement can still take one past the limit: an event an import brought in, which backup measures without room (BACKUP-62.1, #459), and an event saved by a build from before this and still waiting at the update. Neither can be made to fit without dropping it.
- An honest snapshot is refused for a while when the writing phone's corrected time was ahead of the API's, its stamp ahead of that, and the receiving phone's corrected time behind the API's, by more than 600,000 milliseconds in all, less the time since the API received the event. Each of the three is at most 300,000 milliseconds, so a later try takes the same snapshot in within 5 minutes.
- A snapshot written with a stamp exactly at the bound, taken in by a phone whose corrected time is ahead of the API's, makes that phone's next changes be refused by every phone and rolled back on it (SYNC-351.1), for as long as its corrected time stays ahead: at most 5 minutes. Only a member who holds the group's key can write one. Before this, the same member could do so with no end.
- An export file can still bring in a stamp far ahead: backup judges a stamp by its form only (#459).
- A phone that has fallen behind tries a snapshot it cannot use again at each sync, until the API's cleanup takes it or another member's phone replaces it, as it does for any snapshot that cannot be used (ADR-0034).
- The checks are offline sync, so the files that hold them keep their branch coverage thresholds (`AGENTS.md` rule 8).
