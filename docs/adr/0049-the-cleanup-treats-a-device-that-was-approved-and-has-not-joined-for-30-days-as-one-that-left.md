# ADR-0049: The cleanup treats a device that was approved and has not joined for 30 days as one that left

- Date: 2026-12-01
- Status: Accepted

## Context

#234 was opened for two things the cleanup of ADR-0033 did not delete yet: the join requests of expired invites, and expired transfers. Both were built with the features that store them (SYNC-151.1 with #140, SYNC-321.1 and SYNC-322.1 with #145, now SYNC-321.2 and SYNC-322.2). What the earlier decisions still leave to #234 is one kind of member device:

- ADR-0039 keeps a handover for a device that was approved until that device first downloads a page of the group's events, and leaves to #234 when one that nobody fetched goes. It asks #234 to keep it for as long as the device is a member device that has not downloaded, or to say what such a phone does once it is gone.
- ADR-0041 deletes a device's handover and boxes when the device is removed or leaves, keeps a box with no time limit while its device is a member device, and notes that #234 can add a limit.
- ADR-0047 leaves to #234 the member device that an identity still is on the API after its phone lost its seed, or made a new identity, between the approval and the join.
- ADR-0033 has the cleanup remove no member device, and the proposal for cloud sharing says that a phone which has not synced for a long time is not removed automatically.

A device that was approved and never joins is a member device for good. It takes one of the group's 20 places. The roster says that its member has a phone, so no other request can choose that member except to take over. Its snapshot goes after 30 days (ADR-0033). Some of these devices can never join: the phone is lost, the app was deleted, the identity was replaced, or the phone that approved it has left and the snapshot it was given is gone, so that no snapshot a member uploads passes the check of the sender (ADR-0039). Until now the way out was for a member to remove the device by hand, or for the person to take over from a new invite.

Also considered:

- No time limit, as for boxes: nothing to build, and a person who opens the app months later still gets in. The devices that can never join stay until a member notices and removes them. The owner chose the limit.
- Deleting only the handover after 30 days, as ADR-0015 worded it: the device stays a member device, cannot ask again (a member device's request is refused), and cannot open any snapshot.
- Storing the time of the approval and counting from it: one more column, for a difference only a device that downloads without the ledger would show. The API already records, as the device's progress, the time of the approval and of any later download it answered without a page.
- Counting a question for the result or for a snapshot as a sign of life: a phone that can never join asks every time the app opens, and would keep itself a member device for good.
- A longer limit for the device than the 30 days of its snapshot: once the snapshot is gone the phone needs a member to upload another (ADR-0034), and the limit would only cover that wait.

## Decision

- When the cleanup runs, a member device counts as one that left when the API still holds its handover for the group and the time of its progress in the group is more than 30 days before the cleanup's time. Exactly 30 days is not enough, as for events and snapshots.
- The time of its progress is the time it was approved or was approved to take over. A later download that the API answers with "needs a snapshot" or "continue from here" moves it. Asking for the result or for a snapshot does not.
- The cleanup does what the device's own request to leave does (ADR-0041): the device is no member device, its progress, its snapshot, its boxes and its handover go, and the group is marked as needing a rotation. When it was the group's last member device, the group is deleted with everything it stores, and its invite codes stay used.
- The device is treated from then on like one that left: every request about the group is refused as from a device that never was a member, with no header that says it was replaced. It keeps its identity and its other groups, and can ask again through a new invite.
- The cleanup removes these devices before it works out which events every member device has, so their progress holds no event back in that run.
- The cleanup removes no other device. A device with no handover has created the group, has downloaded a page, or finished a transfer: it stays a member device however long it is away, and its boxes wait for it with no time limit (ADR-0033, ADR-0041).
- The API tells the device nothing. Its phone learns it at its next question: the invite it was approved through is past its 7 days, so the answer is that there is no such invite, and the phone drops the request and says that the invite is no longer valid. A phone that had taken its snapshot in and never downloaded is refused as no member, and keeps a read-only copy (ADR-0041).

This supersedes one sentence of ADR-0033, that the cleanup removes no member device and no group, for this one kind of device and for a group it was the last member device of. It narrows the proposal's rule to phones that have joined.

## Consequences

- A person who was approved and first opens the app more than 30 days later has to be invited again. Before, that person's snapshot was already gone by then, and the phone waited for a member to sync and upload another (ADR-0034).
- A place among the 20 comes back without anyone acting, and so does the member: after the next member's sync rotates the key, the roster entry of the removed device names nobody, and the member can be chosen again (ADR-0041).
- That rotation is one the group's members did not ask for. Phones revoke the invites created before it, as after any leave (ADR-0041), so a link a member shared in the last days can stop working after a cleanup.
- A phone whose approver left before it joined is no longer stuck for good: after 30 days it is told that the invite is no longer valid.
- An approved device whose snapshot the cleanup deleted now gets another from a member (ADR-0034) only in the time between 30 days after that snapshot began and 30 days after the approval, or when it downloaded since. Those rules stay, since the API cannot tell why a device has no snapshot.
- The cleanup now changes who is a member device, inside the same transaction and under the same lock as the rest (ADR-0033). It is offline sync, a level-2 area, and one Cron run has 10 ms of CPU, so it stays a few statements of SQL.
- A used transfer's record goes at the cleanup after the device that finished it is in none of its groups (ADR-0048, ADR-0051). A device that finished a transfer has no handover, so this decision never removes one.
- The list of member devices (ADR-0045) shows such a device with the time it was approved as its last sync, until the cleanup removes it.
