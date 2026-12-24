# ADR-0092: A joining phone knows its own roster entry by its device ID and box key, not by its user ID

- Date: 2026-12-24
- Status: Accepted

## Context

ADR-0039 has a phone that joins a group check the snapshot's roster before it takes the snapshot in: the roster must name the approving device with the key that opened the box, and must name the phone itself "with its own user ID, its own public key and a member the snapshot holds". The approval writes that entry from the join request, so it holds the user ID the phone had when it asked.

A move to a new phone (ADR-0048, ADR-0051) gives the new phone the old phone's user ID and leaves it its device identity. When a member has approved the new phone into a group outside the move, and the API then refuses to finish that move, the API goes on counting the phone as a member there. The phone may ask again with the same link, and gets the handover. But the entry has the user ID from before the move, so the phone turns the snapshot down every time. A new link does not help: the API answers that the phone is in the group already. No link leads into the group until a member removes the phone, another move to it finishes, or the daily cleanup takes it out, 30 days after the approval at the earliest (ADR-0049).

What the comparison of the user ID adds against each of these:

- A member: nothing. The one who approves writes the user ID into the entry, and any member can write the entry again later, so a member can make the comparison succeed.
- The API alone, with a box of its own: nothing. It cannot make one that opens, because the box's key also comes from the link's secret (ADR-0015).
- Somebody who has the link but is no member: nothing. Without a member's approval, or the API's help, no box and no snapshot of theirs reaches the phone.
- Somebody who has the link's secret and runs the API: nothing. They can read the user ID in the join request, and so could write the one that was expected.
- An API that gives out an ended approval of this phone again: something, when the phone's user ID has changed since. Say a member approved the new phone into a group outside the move, and the finished move ended that approval. The user asks again with the same link, and the API answers with the old box and the old snapshot. The comparison turns them down, because the entry has the user ID from before the move. Without it the phone joins, with the key of the ended approval.

That last case is no reason to keep the comparison:

- It takes a server that attacks, which ADR-0015 does not try to stop: one that follows the protocol deletes the box and the snapshot when it ends the approval. The server learns no key by it, and gains nothing beyond what ADR-0015 names: it can hide a rotation from a phone, so that a removed phone keeps reading.
- The comparison stops it only by chance. A phone that has left a group, with no move in between, still has the user ID it asked with. When it asks again with the same link, it takes the old approval from such a server in spite of the comparison.
- Once a member has approved the new request, the old snapshot opens only if the phone has the old key. With a server that follows the protocol, the group's key changes after a phone is taken out, before anybody is approved (ADR-0015), so the phone is given another key. It has the old one when an earlier join had stopped and left it in the secure store, or when the server has not told the members that the phone was taken out, so that the approval gives it the old key again. The phone then starts from an older state of the group, which a server can also bring about by withholding events (ADR-0015). Where this was tried, the next sync that brought the later events also brought the right member and the present key.

Also considered: giving the phone a new device identity, or cancelling the approval, when a finish is refused. The first leaves the group with a member that no phone uses. The second could be done with the request to leave, which the API takes from any member device. But the phone's own requests went with the data that was replaced, so it no longer has a list of the groups that approved it, and leaving also ends the group's invite (ADR-0087), so the same link would lead nowhere.

## Decision

- A phone that joins knows its own roster entry by its device ID and its X25519 public key, whatever user ID the entry holds. The phone still checks that the entry names a member the snapshot holds, and that the approving device is there with the key that opened the box.
- This replaces the words "its own user ID" of ADR-0039, in its decision on what the new phone checks before it takes the snapshot in. The rest of ADR-0039 stands. The member that is you still stores the phone's user ID, whatever the entry says, and no other device's entry changes who you are.

## Consequences

- After a refused finish, the link that the phone was approved under leads into the group for as long as that link is valid.
- On the other members' phones, the member stores the user ID from before the move. There it only tells that the member has a phone. When the new phone's data had come from another phone's export file, that other phone has the same user ID: if it is in the group, it stores none for the member and shows them without "Joined", as ADR-0039 accepts, and who is "you" there stays the same.
- The phone may join a group that its old phone is in too. Then the two are two members, and the new phone shows the old one's member without "Joined". ADR-0039 accepts the same for a phone restored from another phone's export file.
- When a phone joins, the group keys still reach it only in a box sealed to its own key.
