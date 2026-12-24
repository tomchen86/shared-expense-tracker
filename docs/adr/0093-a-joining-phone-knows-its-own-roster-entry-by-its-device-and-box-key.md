# ADR-0093: A joining phone knows its own roster entry by its device ID and box key, not by its user ID

- Date: 2026-12-24
- Status: Accepted

## Context

ADR-0039 has a phone that joins a group check the snapshot's roster before it takes the snapshot in: the roster must name the approving device with the key that opened the box, and must name the phone itself "with its own user ID, its own public key and a member the snapshot holds". The approval writes that entry from the join request, so it holds the user ID the phone had when it asked.

A move to a new phone (ADR-0048, ADR-0051) gives the new phone the old phone's user ID and leaves it its device identity. When a member has approved the new phone into a group outside the move, and the API then refuses to finish that move, the API goes on counting the phone as a member there. The phone may ask again with the same link, and gets the handover. But the entry has the user ID from before the move, so the phone turns the snapshot down every time. A new link does not help: the API answers that the phone is in the group already. No link leads into the group until a member removes the phone.

What the comparison of the user ID kept out:

- A member who approves writes the user ID into the entry, and any member can write the entry again later. Whoever is a member can make the comparison succeed.
- The API alone cannot make a box that opens, because the box's key also comes from the link's secret (ADR-0015).
- Somebody who has the link but is no member gets no box and no snapshot to the phone.
- Somebody who has the link's secret and runs the API can read the user ID in the join request, and so could write the one that was expected.

Also considered: giving the phone a new device identity, or cancelling the approval, when a finish is refused. The first leaves the group with a member that no phone uses. The second needs a request that the API does not have.

## Decision

- A phone that joins knows its own roster entry by its device ID and its X25519 public key, whatever user ID the entry holds. The phone still checks that the entry names a member the snapshot holds, and that the approving device is there with the key that opened the box.
- This replaces three words of ADR-0039, "its own user ID", in its decision on what the new phone checks before it takes the snapshot in. The rest of ADR-0039 stands. The member that is you still stores the phone's user ID, whatever the entry says, and no other device's entry changes who you are.

## Consequences

- After a refused finish, the link that the phone was approved under leads into the group for as long as that link is valid.
- On the other members' phones, the member stores the user ID from before the move, which nobody else has. It is only used to tell that the member has a phone.
- The phone may join a group that its old phone is in too. Then the two are two members, and the new phone shows the old one's member without "Joined". ADR-0039 accepts the same for a phone restored from another phone's export file.
- The group keys still reach the phone only in a box sealed to its own key.
