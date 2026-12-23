# ADR-0077: The uploading phone says which kinds of record it adds, and the API pushes that by settings each phone has in each group

- Date: 2026-12-22
- Status: Accepted

## Context

The API relays ciphertext, so it cannot tell an expense from a new group name (ADR-0003, ADR-0016). ADR-0068 built the pushes for requests to join and left two kinds to #441 and #320: new expenses and repayments. The cloud sharing proposal (2026-11-01) says that the server sees only the outside: which phones are in which group, when they sync and how large the data is.

The owner decided (#441, #320, #153, #466):

- 2026-12-14: the uploading phone tells the API which kinds of record are new, and only that: no amount, name or other content. The texts are general. Several records in one upload are one push with no count. Edits, deletions and changes of members push nothing. No timer as a fallback.
- 2026-12-09 and 2026-12-15: three kinds, each with a switch for each shared ledger, in its Members: requests to join on, new expenses off, repayments on until the user changes them. No notification switches in the app's settings and no mute for a group. The settings belong to a phone, are stored at the API, and go along to a new phone in a move (ADR-0048, ADR-0051). At most one push a minute for one kind in one group. One Android notification category for each switch.
- 2026-12-17: a push is in the language of the phone that gets it (ADR-0075).

Options considered:

- A silent push that wakes the other phones, which then sync and show a notification of their own. ADR-0068 already turned this down: iOS delivers it when it chooses.
- A push for every upload with the kind encrypted, opened on the phone by a Notification Service Extension. The server would learn nothing new, and every rename would push every phone: a phone can drop a notification only with an entitlement Apple grants, and Android would need data messages that the app presents itself. Names and amounts in the notification may take this way later (#440).
- Marking each event with its kind, or sending a count. Either tells the server more than one push needs.
- A second request after the upload that asks for the push. It can be lost when the upload was not, and costs a request for each upload.
- The limit kept for a group and a kind. Taylor uploads at 0:00 and Casey is pushed; Casey uploads at 0:30, the push is held back, and Taylor is never told anything.
- Sending what was held back when the minute ends, by an alarm. The owner wants no timer.
- The settings on the phone only. The API would push what the phone does not want, and only the first two ways above let a phone drop it.

## Decision

- An upload may carry `added`: `expense`, `repayment` or both (SYNC-53.2, SYNC-520.1). It says nothing of how many or which, and an upload that adds neither has no `added`. A record counts at its first event, unless the phone has deleted the record before it went up, or knows that the API has that event already: the API confirmed it, or a download brought it back as this phone's own. The phone remembers the second until the event is confirmed.
- When an upload that says so has an event the group did not have, the API sends one message a kind to each other member phone that has that kind on in that group and has a push token (SHARING-450.1). It goes the way ADR-0068 set: read in the transaction, sent after the answer, never sent again.
- The API chooses the text of every push by the `kind` in its `data`. ADR-0075 had kept a message code apart from the tap's data; each kind has one text, so a code of its own would say the same twice.
- The limit is a phone's own: at most one push in 60,000 milliseconds for one phone, group and kind (SHARING-452.1). It is checked and recorded in the upload's transaction, which holds the group's row, so two uploads at once cannot both push. What is held back is not sent later.
- Each member phone has three settings in each group, read and changed with signed requests of its own (SHARING-453.1 to SHARING-457.1, SHARING-459.1). They and the times of its last pushes are kept with its membership and go with it. A finished move gives the settings to the new phone (SHARING-458.1). A takeover does not (ADR-0047): the phone that takes over starts with the settings of any new member phone.
- A request to join follows its setting too (SHARING-401.3). The result of a request does not.
- The phone keeps no copy of the settings: a switch shows what the API answered, or nothing (SHARING-460.2 to SHARING-463.1).
- Members may ask for the system's permission, when the user turns notifications on there (SHARING-410.2, SHARING-466.1).

This supersedes ADR-0068's limit on what the API keeps about pushes, for the settings and the times, and its "never earlier" for the permission, for Members. It narrows the proposal's "the server sees only the outside" by the kinds an upload adds, and by nothing else.

## Consequences

- The API learns, of each upload, whether it adds an expense, a repayment or neither, from which phone and when. Whoever reads its traffic can tell how often and when a group records them, not what, how much or by whom among the members. The database keeps of this only the time of the last push of a kind to each phone. Expo, Apple and Google see for each push the push token, the general text in the recipient's language, the kind, the group ID and the time.
- The settings tell the API which phone wants to hear of what in which group.
- A member phone that lies, or uploads all day, can cause at most one push a minute for each kind to each other member phone of a group it is in. A user stops that with the switch or by removing the member. This is tighter than a request to join, which has no bound (ADR-0068).
- A phone whose last push was less than a minute before is not told of what came after it until the app opens or another record comes. The notification it has already says that the group has something new.
- When the answer to an upload is lost, its events go up again, perhaps with newer ones, and the API cannot tell which of them is the expense. The phone can: a sync downloads before it uploads, so an event that did arrive has come back first, and the second upload says nothing of it. Three rare cases are left. The download does not reach that event, because it stops at one this phone cannot read or the phone catches up from a snapshot instead. The API has cleared that event, 30 days later at the earliest, and has the phone go on from a later number (SYNC-173.2). Or the first upload reaches the API only after the phone gave up on it and downloaded again. Then the second upload can push once more for an expense the first one pushed, and the limit bounds it.
- The API goes first: an API without `added` refuses an upload that carries it (SYNC-54.1), and that phone's changes would wait until the API is deployed. Deploy staging, and production once it is live, before a phone build with this is installed. The app is not released yet, so no other phone is out there.
- The migration adds columns with defaults to a group's member phones. The Worker deployed before it writes rows without them and gets the defaults (ADR-0019). The front Worker hands the new field and the new routes on unchanged (ADR-0064).
- An Android phone shows no notification for a category it does not have, and a phone may have handed its token before it had the two new ones. The app makes all three each time it opens (SHARING-468.1). A phone that has not opened this build since it was installed misses those pushes until it does.
- The switches need the network. With none, Members shows the three names and says so.
- A change the phone gave up after 60 seconds can still reach the API after the request that then asked for the settings. The switches show what the API had until Members asks again (SHARING-460.2).
