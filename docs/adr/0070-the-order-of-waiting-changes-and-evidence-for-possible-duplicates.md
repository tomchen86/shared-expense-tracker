# ADR-0070: The order of waiting changes and evidence for possible duplicates

- Date: 2026-12-17
- Status: Accepted

## Context

After a restore, a phone can hold "Window seat" at an earlier stamp than the API does. Checking another ledger can give it that earlier stamp. The user changes the note to "Aisle". Taking back the stamp the API has, as ADR-0027 requires, can now put "Window seat" last on both phones. In the other direction, a provisional stamp can beat another phone's title on page one and lose to it when the original comes back on page two.

The phone has one clock across ledgers. When it shares a second group, even a check that starts from the latest stamp still held can start an hour ahead. The first ledger's unchecked expense still holds that stamp. The second group's initial records have no events to check before upload. Their stamps can keep a new phone, a phone catching up or a phone joining from taking its snapshot (ADR-0069).

The API identifies the uploader of an event. It cannot tell a joining phone who recorded an expense. Another device's earlier note can lose the merge yet supply the creation stamp. A snapshot can name a different device on that stamp alone. Both can make ADR-0035 offer to delete a real expense.

## Decision

- Keep the API's version of an event, including its bases. A page settling the order must leave the winner of the merge at the final stamps, even across a restart. An earlier page's winner and permanent deletion still count. A base follows the particular write it named, even if two versions of the same unit briefly have equal stamps.
- Show the ordinary amount warnings while comparisons are provisional. Settling the order also settles the affected comparisons in that transaction (SYNC-484.1). Keep genuine warnings even from losing events. Respect Keep Current, Use Mine and new edits in the meantime. Hiding all warnings until the last page could hide a real overwrite indefinitely.
- For an overtaken write known still to be local, take the first free counter after the versions it must follow, continuing in write order through events that share a unit (SYNC-479.1). Keep one event per save. A check alone does not imply an upload. This qualifies the finality of a check in ADR-0016 and ADR-0027 and the statement in ADR-0069 about coming after every remaining stamp. An ordinary clock correction still follows every remaining stamp. A clock refusal of one attempt says nothing about an earlier attempt.
- Read to the end before changing a waiting write. A missing key, an unreadable version, a temporarily incomplete download or the five-minute bound can prevent a decision. Allow one sync to withhold the affected part of this ledger's upload (SYNC-480.1, SYNC-481.1). On the next opportunity, absent sufficient evidence or a safe later stamp, send the saved events at their checked stamps. The extra wait is spent even if the phone got no answer. The normal limits on requests and the need for confirmation still apply. This narrows ADR-0027's rule about uploading after a stopped download.
- A snapshot or continue answer that skips the evidence for good gives no reason to wait another sync (SYNC-485.1). Send at the first opportunity with checked stamps and known bases. A later empty page cannot prove absence in the gap.
- Before voluntarily leaving or moving, apply no extra hold on any otherwise eligible upload (SYNC-486.1). There may be no next turn. A failed download, a full group or a lost reply can still leave changes only on the read-only phone if the user leaves. Blocking departure until confirmation could trap a member indefinitely. Moving still requires confirmation and a cursor covering those events. Loss of membership gives no last chance to upload.
- Check all waiting events before stamping a newly shared group, in the same local transaction (SYNC-20.2). If the first stamp would still be over five minutes ahead, count only stamps actually held. Start the ordinary sequence of counters there. This adds a time for the check in ADR-0016 and ADR-0027.
- Limit ADR-0035's pairs to those supported by the merged records (SYNC-483.1). Exclude two initial expenses. For each expense require at least one required unit still at its creation stamp. Do not infer a recorder from the last editor, the sender of a snapshot or the receiving phone's history.

## Consequences

A save that changes the note and title together can now beat another phone's title too. Splitting it would give one save two IDs, separate confirmations and two chances to arrive. Starting after the latest unrelated change could displace even more edits. Neither the API's first copy nor an earlier confirmation is rewritten. A snapshot that covers lost history cannot prove which event IDs it covers.

One more sync gives the phone a chance to recover the key or correct its clock. Waiting for either indefinitely could block every later change in that ledger. Two more held syncs would allow longer to recover, but require remembering a count and delay every event behind the first one twice more. With either limit both writes can reach the API and "Window seat" can still beat "Aisle", even one millisecond outside the window. The end of a local hold promises no network delivery. As in ADR-0016, a five-minute check relies on the corrected clock staying within five minutes of the API through receipt. A real high stamp still held can keep a snapshot unusable until time catches up. Lowering it would put new writes before a version the phone knows.

Rechecking an unanswered upload on a later clock refusal could rescue one that never arrived. It could also leave two phones with different stamps for one ID if the API had stored it beyond a gap in the download. Keeping the original stamp can instead lead to the ordinary refusal, rollback and notice (SYNC-350.1, SYNC-351.1) if the first attempt never arrived and the stamp is over ten minutes ahead at receipt.

Missing a duplicate leaves both expenses available. A false reminder can prompt deletion. Even a true pair loses its mark once the last matching required unit of either expense changes. A store is optional. A member can supply matching stamps on both the creation and a unit, so this evidence cannot authenticate the recorder. That would require separate evidence carried through snapshots, backups and moves. Pair ordering and the number of pairs returned for eligible expenses stay as in ADR-0035.
