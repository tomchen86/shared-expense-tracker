# ADR-0068: The API pushes a request to join and its result through Expo's push service, to a push token each phone hands it

- Date: 2026-12-16
- Status: Accepted

## Context

While the app is open, a room tells a member's phone that someone asked to join, and the requesting phone that its request has a result (ADR-0050, ADR-0052). With the app closed or in the background nothing reaches a phone: it learns when the app is next opened (SHARING-190.2, SHARING-210.2). ADR-0046 and ADR-0052 left that to a push (#152, #153). #440 builds the pushes for requests to join; #441 follows with new expenses and repayments and with switches.

The owner decided, on 2026-12-14 and 2026-12-15 (#153, #440):

- No wait for the accounts phase. The cloud sharing proposal (2026-11-01) lists a push token among what the server knows of a phone, bound to its device ID.
- Expo's push service, which relays to APNs and FCM. It is free, with a limit of 600 notifications a second for a project.
- No switch in the app in #440; a user turns notifications off in the system's settings. No timer as a fallback.
- The texts are general, because the server knows no name, amount or group name. One notification for each request, those of one group stacked together, none replacing another. No banner while the app is in the foreground.
- A push token is deleted with its device or when Expo reports it invalid, and by no other rule.
- Expo's enhanced security for pushes is on, with an access token that the owner puts on staging and production.
- A token that Expo reports invalid when a push is sent is deleted at once; the rest are found by a daily check of receipts on the Cron trigger. A missed check only keeps an invalid token longer.
- The permission is asked at the first request sent and at the first invite, never earlier, and once more on a new phone after a move.

What the platforms give, as of 2026-12-16 (Expo's documentation for SDK 58, and `expo-notifications` 58.1.11):

- Sending is a `POST` to `https://exp.host/--/api/v2/push/send` with one message or an array of up to 100. The answer has one ticket for each message, in the order of the messages. A ticket is `ok` with an ID, or an error; the one error a ticket names is `DeviceNotRegistered`, and that ticket does not say which token it is about, only its place does.
- A receipt says what APNs or FCM did with a message. Receipts are asked for with a `POST` to `https://exp.host/--/api/v2/push/getReceipts`, up to 1,000 ticket IDs at a time. Expo recommends asking 15 minutes after sending, and clears a receipt after 24 hours. A receipt's errors are `DeviceNotRegistered`, `MessageTooBig`, `MessageRateExceeded`, `MismatchSenderId` and `InvalidCredentials`.
- With enhanced security on, every request to the push service must carry `Authorization: Bearer <access token>`; without it the service answers the error `UNAUTHORIZED`. A push token alone then lets nobody else push to our users.
- An Expo push token is a text `ExponentPushToken[…]`. It stays the same across app updates; on Android a reinstall may change it, and on iOS it survives a reinstall. It never expires: an uninstalled app shows as `DeviceNotRegistered`.
- A message with a title or a body goes to Android as an FCM notification message: with the app in the background or closed, the system shows it without running the app. `channelId` names the notification channel; a message that names a channel the phone does not have is not shown. `threadId` is `aps.thread-id` on iOS, where notifications that share one are stacked together. On Android `threadId` groups only a data message that `expo-notifications` itself presents; a data message shows nothing on iOS, and the system does not promise to deliver one to a closed app.
- On Android 13 and later the system's prompt appears only once the app has a notification channel.
- A notification that arrives while the app is in the foreground is shown unless the app's handler says otherwise. A tap is handed to a listener, and for a tap that launched the app the last response is read at startup.
- The API is two Workers (ADR-0064). The Worker next to the database runs the routes, has the Cron trigger and `waitUntil` through its entry file, and already sends a request outside Cloudflare, to GitHub (ADR-0065). `waitUntil` lets work go on after the answer for a short time only.

Options considered:

- Reaching APNs and FCM without Expo. The Worker would hold an APNs signing key and a Firebase service account, speak two protocols, and store each token's platform. Expo does that for free, and the owner has already given it the two credentials (#440).
- A silent push that wakes the app to sync. Not done (#152): iOS delivers it when it chooses, and nothing may start a sync but what SYNC-89.4 lists.
- Fetching in the background and showing a local notification. iOS decides when it runs and stops once the user swipes the app away (#153).
- Names and amounts in the notification, decrypted on the phone by a Notification Service Extension. Later (#440).
- The push token as a field of the request to join. The requesting phone hands it then, but a member hands it at another moment, and a token that changes is handed with no request at all: one route serves the three.
- A table of what each device was pushed, to send at most one push for a request. The acceptance criteria let the API store, beyond the device ID, the public key and the groups, only the push token; the tickets below already stretch that.
- Sending again when Expo answers an error or not at all, as Expo recommends for 429 and 5xx. A Worker has seconds after its answer, a second send can show the same notification twice, and the phone learns without a push when the app opens.
- Checking receipts 15 minutes after each push, which needs a second trigger or an alarm for each push. The owner chose the daily Cron trigger.
- For Android, a data message that the app presents itself, so that `threadId` stacks a group's notifications there as on iOS. The API would store each token's platform, and the acceptance criteria let it store only the push token; a message would have two shapes, because iOS shows nothing for a data message; a notification would appear only if the system woke the app; and SHARING-397.1 and SHARING-400.1 to SHARING-402.1 would differ. A force-stopped app gets no FCM message of either kind, so that does not tell the two apart.
- Where the phone keeps what it handed: in its database, which an export file and a move copy to another phone (ADR-0020, ADR-0048), or outside it.

## Decision

- A phone hands its Expo push token with `PUT /push-token`, a signed request (ADR-0022), and the API stores it for that device: one token for a device, and one device for a token, the one that handed it last (SHARING-397.1 to SHARING-399.1). A phone that got a new device identity (SHARING-321.1) so takes its token away from the identity it had.
- The API pushes when a request to join is stored or its content replaced, to each member phone of the group that has a token, and when a request is approved, approved in a takeover or rejected, to the phone that asked (SHARING-401.1, SHARING-402.1). These are the moments the room is told (SHARING-391.1), without the cancellation and the revocation, which nobody waits for.
- A message is a title, a body, `sound: default`, `priority: high`, a `ttl` of the seven days an invite lives, the channel `join-requests`, and `data` to route a tap by: the kind and, for a request, the group ID, or for a result, the invite's code. A request's message has the group ID as `threadId`. Every message is the same for iOS and Android, a notification message that the system shows: iOS stacks a group's requests together, and Android bundles the app's notifications whatever group they are for (SHARING-419.1). Stacking by group on Android is given up for that, decided for #440 on 2026-12-16; only the owner changes what the API may store. No badge: the server does not know how many requests a phone has not seen, and nothing would clear the number while the app is closed.
- The Worker next to the database sends: it already reads the tokens, and it has `waitUntil`. A push is one request to Expo, sent after the answer to the request that caused it and given up after 5 seconds (SHARING-403.1, SHARING-404.1). A group has at most 20 member phones, so one request carries all of a push's messages. Nothing is sent again.
- The access token is the secret `EXPO_ACCESS_TOKEN` of that Worker, required of staging and production as `GITHUB_ISSUES_TOKEN` is (ADR-0065). Without one, as in local development, the API sends nothing and still takes tokens (SHARING-405.1). The Node entry file takes it as an option of `startServer`.
- A ticket that says `DeviceNotRegistered` deletes that device's token at once. For a message Expo accepted the API keeps the ticket: its ID, the device ID and the time (SHARING-400.1, SHARING-406.1). When the Cron trigger fires, after the cleanup and the measurement and whether or not they succeeded, the API asks Expo for the receipts of the tickets it keeps, deletes the token of a device a receipt says is not registered, and keeps no ticket that got a receipt or is over 24 hours old (SHARING-407.1, SHARING-408.1). A ticket is the one thing stored beyond the token: it names no group and no kind, and is gone within about two days.
- Nothing else deletes a push token but the phone handing another, another device handing the same one, and a finished move, which deletes the old phone's (SHARING-409.1). The API never deletes a device, so "deleted with its device" has only the move to mean: there the old phone is out of every group it was in. A phone that leaves one group, is removed from it or taken over in it may be in others, and it is pushed only for groups it is a member phone of.
- The phone reaches the system's notifications through one file, `apps/mobile/src/sharing/push.ts`, which tests stand in for (ADR-0059). It asks with the system's own prompt, and only while the system says the user has not been asked: when the API answers that a request is sent, when Invite shows an invite, and when a move is done (SHARING-410.1). It hands its token at those moments when notifications are allowed, and when the app opens with a token or a device identity that the API has not confirmed (SHARING-411.1, SHARING-412.1).
- The phone keeps its token, and what the API last confirmed, outside its database, so no export file and no move carries them (SHARING-414.1).
- A push that arrives while the app is open shows nothing. A tap opens the group's Members, or the request (SHARING-415.1 to SHARING-418.1). A tap starts no sync of its own: launching the app or bringing it back is the app opening, which syncs as before.

## Consequences

- What passes through Expo, Apple and Google for each push: the push token, the general title and body, the kind, and the group ID or the invite's code. A group ID and a code are random; a code alone reads only the invite's encrypted card (SHARING-83.2), and lets a registered device store a request nobody can read. Whoever sees a group's messages sees which push tokens are in one group. Reading the push token makes the phone ask Expo's server, which sees its address then.
- The owner puts `EXPO_ACCESS_TOKEN` on both environments before the implementation merges: from then on a deploy of an environment without it fails. An access token that expires or is revoked stops every push, and shows only as failed sends and as the Cron trigger's errors in Cloudflare's log; nothing tells the owner. The same holds when a receipt says `InvalidCredentials` or `MismatchSenderId`: the API drops the ticket and tells nobody.
- A change to `apps/api/wrangler.database.jsonc` requires rule 9's check on staging (`AGENTS.md`).
- A push costs one request to Expo, one read of the tokens and one write for each ticket, after the answer. The Cron trigger makes one request to Expo for each 1,000 tickets it keeps. What this costs in Workers requests and in Neon's compute is measured once it is built (#310, #440).
- A request to join can be sent again with other content by anyone who has the invite's code, and each time pushes every member phone, up to the 60 requests a minute a device may send (SHARING-37.1). Revoking the invite ends it. The API keeps no record that would let it push a request only once.
- The daily check misses the receipt of a push whose receipt came only after the check before it and was cleared before the next: by the times Expo gives, a push made in the quarter of an hour before a check. Its token, if dead, stays until a later push reports it.
- A push that Expo, Apple or Google does not deliver is not sent again. The phone learns when the app opens, as before.
- A phone that is already in a shared ledger when this ships is asked only at its next invite or request. Until then it gets no push.
- On Android, FCM shows the notification without running the app, so `threadId` does not stack a group's notifications there: Android bundles an app's notifications together once there are several, whatever group they are for. A user in two shared groups sees one bundle. Stacking by group there later takes the data message above, and so the owner's leave to store each token's platform.
- A message that names the channel `join-requests` is not shown on an Android phone that has no such channel. The phone creates it before it asks, and so before it has a token to hand.
- `expo-notifications` adds native code: the app needs a new native build, the iOS build gets the `aps-environment` entitlement, and Android needs `google-services.json` (#440). Expo Go cannot receive these pushes.
- #441 adds two kinds and two channels to the same route and the same sending.
