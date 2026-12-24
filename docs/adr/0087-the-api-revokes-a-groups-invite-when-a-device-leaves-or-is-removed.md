# ADR-0087: The API revokes a group's invite when a device leaves or is removed

- Date: 2026-12-23
- Status: Accepted

## Context

A phone saves the code and the secret of a new invite, sends the request that creates it, and records the invite only once the API has answered. When that answer is lost, the API holds a valid invite that no other phone knows of. If the phone then leaves the group or is removed from it, nobody can end that invite. The API refuses every other invite of the group until this one expires, up to seven days later, and the phone that is gone can still read the card, which holds the names of the group and of its members.

ADR-0041 leaves the revocation to the phones: after a departure, each phone that stays revokes the invites it holds that are older. It turned down a revocation in the transaction that removes a device, for two reasons. An invite that the API revoked while a phone still shows it leaves a dead link that nothing deletes, and a phone whose answer was lost would not know what was revoked.

Also considered:

- Storing which device created an invite, and ending only an invite whose creator is gone. It takes a column and tells the API one more thing about the devices. A move to a new phone carries a lost attempt along (ADR-0051), so the API would have to pass the invite on to the new device. The phone that is gone could still read the card of an invite that somebody else created, until a phone that stays syncs.
- Letting a phone that has synced, and holds no invite, replace the one on the API. It cannot tell an invite that nobody knows from one that another member's phone has just created and not uploaded yet.

## Decision

- When a device leaves a group in which others stay, or a rotation request removes a device, the API revokes the group's valid invite in the same transaction, whichever device created it. It is the revocation that a member device can ask for: the card is no longer stored, the requests under the invite are deleted, and the devices that sent them are told (ADR-0052).
- A takeover, the finish of a move, the cleanup (ADR-0049) and a rotation that removes nobody revoke nothing. A takeover's request came through the group's one valid invite, so the phone that approves it holds that invite. After a move, the new phone has what the old one had saved when it packed its data, an attempt whose answer was lost included; what the old one asks for after that is under Consequences. A device that the cleanup takes out never finished joining. The only invite it can have made is one it asked for while a move to it waited to be finished, and that one expires like any other.
- A phone sends the card of the invite it holds again when another device's roster entry comes to name nobody, also when the card is the same as before. A phone that sends a card and is told that there is no such invite deletes that invite and writes the event that says so, as it does after a revocation.
- This replaces two statements of ADR-0041. One is its decision "The API revokes nothing when a device leaves." The other is the consequence "Between a device leaving and a phone's next sync the invite still works: the device that left can read its card and ask to join, and a member would have to approve." The rest of ADR-0041 stands, the phones' part in revoking included.
- The two reasons ADR-0041 had for the first no longer hold. A dead link is deleted: a phone that stays still asks for the revocation of every invite it holds that is older than the departure, and deletes its record when the API answers that it is revoked, also when the API had revoked it before; and for an invite stamped later than the departure, the answer to the card says that it is gone. A phone whose answer was lost learns who is gone at its next sync, and then does the same.

## Consequences

- From the moment the API has carried out a leave or a removal, the phone that is gone can neither read the card nor ask to join through the old link, and the API takes another invite from those who stay.
- The event that says who left is written only when a phone that stays rotates the key. An invite created between the leave and that event is still revoked with the older ones, at the next sync of a phone that holds it, and the person who shared it makes another. ADR-0041 names this price, and it stays. A removal carries its event in the same request, so an invite created after it is stamped later and lasts, unless the phone that creates it has not synced since and its clock is still behind the removal's stamp. That can happen when the clock of the phone that removed the device is ahead, and the invite is then revoked at the next sync of a phone that holds it.
- An invite that another phone creates while a removal is on its way to the API is revoked with it. The person who shared it makes another.
- A departure costs one request more from each phone that holds the invite, where the card stays the same: at a takeover or a move, for example.
- When the connection is lost just as a phone sends the card for a departure, an invite stamped later than that departure stays there, and on the phones that got it since, as a link that no longer works. No later sync sends that card again by itself. It ends when the card changes or another device leaves, when Invite is opened on the phone whose request was lost, when a member revokes the link, or when the invite expires, up to seven days after it was made.
- An invite that the old phone of a move asks for after it has packed its data is known to no phone that stays once the move is finished, when its answer was lost or the old phone had not uploaded it by then. The others cannot invite until it expires, up to seven days later, or until another device leaves or is removed.
- A phone that was approved and then removed before it had joined is told that the invite is no longer valid, and no longer sometimes that its request was declined.
- A phone that stays a member and is never opened again can still keep the others from inviting for up to seven days with an invite only it knows. Removing that phone ends the invite.
- The leave and the removal lock the row of the group's invite after the group's own, in the order that creating and revoking an invite use.
