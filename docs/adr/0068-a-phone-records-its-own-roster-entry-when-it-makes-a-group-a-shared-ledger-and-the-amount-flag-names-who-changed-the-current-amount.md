# ADR-0068: A phone records its own roster entry when it makes a group a shared ledger, and the amount flag names who changed the current amount

- Date: 2026-12-13
- Status: Accepted

## Context

ADR-0029 flags an expense whose money this phone changed and another phone's event overrode, and shows the money the expense has now beside the money the user entered. The proposal's example names a person ("Bob 改成 350，你剛才改成 320"). ADR-0029 could not: no data said which member a device is. It left the name for later: "the money unit's stamp holds the device that wrote it. Flags raised before then need no migration." ADR-0058 gave repayments the same flag.

ADR-0039 added the roster: a record per device that says which member the device represents. It decided: "A phone writes its own roster entry the first time it approves a request, in that approval. A group nobody has joined has none." It considered and rejected writing that entry when the group becomes a shared ledger, because "every shared ledger would carry one more record from the start, and the tests of sharing and of snapshots on main count records". ADR-0041 lets an entry name nobody once its device has left, and ADR-0047 and ADR-0048 write entries for a phone that takes over a member or moves.

The owner decided on 2026-12-12 (#246): the flag names the member who wrote the current amount, so that every flagged amount names its member; each phone writes its own roster entry when the group becomes a shared ledger on it, not only when it first approves someone, so the phone that created the group is named too; where no roster entry exists for the device in the stamp, the flag keeps its wording, and no data is moved.

That decision leaves open:

- Whether the entry written at that moment is an event, or a record like the others a group has when it becomes a shared ledger, which get a stamp and no event (ADR-0021).
- Which capability writes it. `sync` makes a group a shared ledger from a device ID it is handed, and its own tests do that directly; the box key of the entry belongs to `sharing` (ADR-0015).
- What becomes of ledgers shared before this change.
- Where the flag's block puts the name, and what it says in the cases the roster allows: an entry that names nobody, one that names a member ID the phone has no member for, one that names the user's own member, and the phone's own.

Also considered:

- Writing the entry as an event when the group becomes a shared ledger. Nothing else is an event at that moment: the phone stamps what the group already holds, and those records reach other phones only in a snapshot. The phone's own entry is such a record. Every other phone gets the ledger from a snapshot, of this phone or of one that started from it, so each has the entry. An event would also change the count of unsent events after a first invite, which the specs state in many places.
- Making it a rule of `sync` for every way a group becomes a shared ledger. A phone that joins gets its entry in the snapshot, written by the phone that approved it (ADR-0039), and a phone that moves writes its own with the event that finishes the move (ADR-0048). Only the phone that shares a group through its first invite has none, and that path belongs to `sharing`, which holds the box key.
- Writing an entry at the next launch, or the next sync, for a ledger shared before this change. It would have to be an event, with its own rule for two phones that both lack one, for a group that is full and for a read-only copy. No release tag exists (ADR-0066). On the phones that hold such a ledger, a phone that approved anyone has its entry, and a phone that approved nobody shares its ledger with no other phone that could show a flag.
- Putting the name in the block's sentence, as in "Bob changed this expense before your change reached their phone". The flag stays while the expense's money differs from the user's, also after a third phone that had seen the user's change replaced the money that overrode it (SYNC-130.1). The phone that wrote the current money is then not the one that overrode the change, and the sentence would be false about it. ADR-0029 already rejected keeping the overriding event.
- Naming the device that overrode the change in place of the one that wrote the current money: the phone does not keep the overriding event (ADR-0029), and the owner asked for the member behind the current amount.
- Keeping the last member an entry named after it comes to name nobody. A record holds only its merged value (ADR-0016), so a phone that got the ledger from a snapshot after the device left never had that member. Two phones would show different blocks for the same data.
- Showing the member ID where the phone has no member for it, as lists of payers do (LEDGER-409.1). There the ID stands where a name would otherwise be missing from a line that has to be there. This line can be left out.

## Decision

- When a phone makes a group a shared ledger for its first invite, it records its own roster entry in the same transaction: the device's ID, the member that is you, your user ID and the phone's box public key. It is a record that was there when the group became a shared ledger: it takes the stamp after the last one that moment gives, and no event is written. This supersedes ADR-0039's "A phone writes its own roster entry the first time it approves a request, in that approval. A group nobody has joined has none", and its rejection of this option.
- An approval, and a takeover, still carry the approving phone's own entry when its roster has none. That is now only a ledger shared before this change. Such a ledger is not changed otherwise.
- `sync`'s rule for a group that becomes a shared ledger does not change: it stamps the records the group holds. The entry is `sharing`'s to add.
- The block of an expense or a repayment that needs review gets one line under the current money and above "YOURS": "Changed by <name>". The name is the current name of the member whom the roster entry of the device in the stamp of the stored money unit represents. The block's sentence stays as it is.
- The line is left out, and the block is as before, when the roster has no entry for that device, when the entry names nobody, and when it names a member ID the phone has no member for. No ID is shown.
- The line names whoever the entry represents, also when that is the user's own member: "Taylor (You)" in an expense's block, as on its other lines, and "you" in a repayment's.
- Nothing is stored for the line. It is worked out from the money unit's stamp and the roster each time, so it follows a rename, a later entry and a replaced money unit while the screen is open, and flags raised before this change show it as soon as the roster has the entry.
- The line on a card or on a repayment's row names nobody. The flag of a possible duplicate (ADR-0035) is not changed.

## Consequences

- A ledger shared from now on has one more record from the start, and its creator's snapshots hold it before anyone has joined. A first approval carries one event fewer: one for a member the group has, two for a new member. So the API no longer learns from the count of an approval's events whether the phone approved before (ADR-0039).
- The phone that creates a ledger is on its roster before it approves anyone. When it leaves, moves or is replaced before it has approved anyone, the phone that rotates the key finds its entry, changes it to name nobody, and revokes the invites created before that (ADR-0041), as for any other device.
- A member's name leaves the line when their phone leaves the ledger, although the money they wrote stays.
- A flag on a phone that holds a ledger shared before this change may show no name: for money written by a phone that had no entry yet. The first approval that phone gives adds the entry, and the name appears.
- The line can name the user: on a phone that took the place of another phone of the same member, for money the old phone wrote.
- The event format and the snapshot format do not change, and no migration runs. A build from before this change reads such a ledger as it reads any roster.
- Tests that count an approval's events, or the records of a creator's snapshot, change with this ADR. Tests of `sync` that make a group a shared ledger directly still have no roster entry.
- The code that records the entry and the code that reads the roster for the line are offline sync and get branch coverage thresholds as they are added (`AGENTS.md` rule 8).
- The largest text size and the screen reader's reading of the new line are checked by hand (LEDGER-155.1, #171).
