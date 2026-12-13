# Sharing

## Purpose

Shared ledgers recognize phones by their keys, and content leaves a phone only once it is encrypted (ADR-0015, ADR-0022). This spec has eighteen parts: the encryption tools of `packages/domain` (SHARING-1.1 to 16.1); the mobile app's device identity, and how it signs every request it sends to the API (SHARING-19.2 to 30.1, 43.1, 45.1, 46.1); how the API registers phones, checks signatures and limits requests (SHARING-31.2 to 42.2, 44.1, 47.1 to 51.1); the groundwork of invite links (SHARING-60.3 to 76.1); how the API stores a shared ledger's invite and its card (SHARING-77.1 to 89.1); how the mobile app makes a group a shared ledger, and creates and revokes invites (SHARING-90.1 to 111.1); how the API stores join requests under an invite (SHARING-112.1 to 122.1); how the mobile app lets someone who has an invite link see the group, choose who they are, send a request and wait for approval (SHARING-123.1 to 145.1); how the API lets member phones list, approve and reject requests, and tells the requesting phone the result (SHARING-170.1 to 188.1); how the mobile app lets members approve or reject requests, and lets the requesting phone learn the result and join (SHARING-190.2 to 229.1); how the API lets member phones remove other member phones, leave and rotate the key (SHARING-250.1 to 265.1); how the mobile app removes members who have a phone, leaves, rotates a group's key and gets the new keys (SHARING-270.2 to 289.6); how the API lets a member phone approve a takeover, remove the old phone and rotate the key in one request (SHARING-300.1 to 308.1); and how the mobile app lets someone take over a member who already has a phone and lets members approve the takeover, and how a phone whose authorization has lapsed gets a new device identity (SHARING-320.1 to 330.1); the pairing code, the verification code, the bundle, and the move API and its rooms (SHARING-311.2 to 319.2, 329.2, 334.1 to 337.2, 363.1 to 371.1); how the mobile app shows and scans the QR code, and moves the data, and its places in shared ledgers, to the new phone live (SHARING-340.2 to 362.3, 373.1 to 387.1); how the API lets a phone with a request connect to the group's room, and whom it notifies when requests change (SHARING-390.2, 391.1); and what the mobile app does when it receives a request notification (SHARING-392.1, 393.2). The mobile app and the API assemble the bytes to sign with the same function of `packages/domain` (SHARING-17.1, 18.1). The device identity and signatures have no screen: what a phone whose authorization has lapsed shows on screen, besides not being able to invite (SHARING-106.2), is not in this spec.

The encryption tools: encrypting and decrypting content with a key, signing with a private key, sealing content into a box only another phone can open, and deriving keys from key material. The tools sit in an entry point of their own in `packages/domain`, for the mobile app; they store nothing, do not connect to the network, and do not generate keys, private keys, nonces or salts themselves (SHARING-14.1). The algorithms are XChaCha20-Poly1305 (draft-irtf-cfrg-xchacha-03), Ed25519 (RFC 8032), X25519 (RFC 7748) and HKDF-SHA-256 (RFC 5869). Bytes are a `Uint8Array`, written in hexadecimal: `0x01` is one byte, a run without `0x` is bytes in order, and `…` is a part left out. A key is a 32-byte symmetric key. A nonce is 24 bytes the caller gives, and must be a new random value for each encryption or each box sealed. Associated data is bytes that are not encrypted but must be given exactly the same when decrypting; it may be empty. A ciphertext has the format of SHARING-1.1, and its first byte is the format version. A signing private key is a 32-byte Ed25519 private key, and a box private key a 32-byte X25519 private key; each has a 32-byte public key (SHARING-5.1, 7.1). A shared secret is the 32 bytes X25519 computes from one box private key and another box public key. A box is a ciphertext a sender seals for a recipient (SHARING-8.1): the context is bytes given when sealing the box, and may be empty; the salt is 32 bytes that may also be given when sealing the box; opening it needs the two to be the same as when it was sealed. Key material is what a key is derived from, and a purpose is bytes that tell keys apart; the two may each be a string (SHARING-12.1). Decrypting a ciphertext or opening a box can fail in two ways: it cannot be decrypted (SHARING-3.1, 10.1, 11.1), or the format version is unsupported (SHARING-4.2); neither of the two returns any content. When `packages/domain` refuses, it throws an error and outputs no result. An input that is not bytes is always refused first (SHARING-16.1), except that the key material and the purpose of a key derivation may also be strings; the other rules all speak of inputs that are. Not giving an input means it is absent or is `undefined`; only the salt may be left out. The inputs SHARING-15.1 lists (keys, private keys, nonces, a box's salt, and the recipient's public key when sealing a box) are also always refused first when their length is wrong; the bytes to decrypt, the box to open and the sender's public key are reported on as the other rules say, whatever their length.

A device identity is the identity by which a phone is known to the API: a device ID and a seed. The device ID is a lowercase version 4 UUID, stored in the local data (shell); the seed is a 32-byte random value, stored only in `expo-secure-store` (called the secure store below), and neither the local data nor the API has it. The signing private key is derived from the seed (SHARING-21.1), and its public key is this phone's public key; the box private key is derived from the seed too, with a different purpose (SHARING-136.1). A phone is in one of three states: it has no device identity when the local data has no device ID; it has a device identity when the local data has a device ID and the secure store has its seed; its authorization has lapsed when the local data has a device ID but the secure store does not have its seed (SHARING-29.1); a phone whose authorization has lapsed gets a new device identity when the user sends a join request (SHARING-321.1), and at no other time. Sending a request is what the mobile app's other features do to reach the API: they hand over the API's URL, a method, a path and an optional body, and get the API's response, or learn that no response came or that nothing was sent (SHARING-22.1 to 30.1); the body is bytes, and when text is handed over, its UTF-8 encoding is used. Sending a request fails when the caller gets an error, none of the results above (SHARING-24.1, 25.1, 30.1, 45.1). The mobile app reaches the API with the runtime's global `fetch`. Registering is the phone giving its device ID and public key to the API (SHARING-22.1, 38.1). The phone's clock is the phone's own time; the clock offset is the API's time minus the phone's clock, which the API tells the phone (SHARING-27.2), and is 0 until it is known; the corrected time is the phone's clock plus the clock offset. Relaunching the app is quitting the app and opening it again, with what is in the local data and the secure store still there.

A signed request is an HTTP request carrying four fields: the device ID, the request time, the request nonce and the signature. The request time is the time at signing, in milliseconds since 1970-01-01T00:00:00Z; the request nonce is a 16-byte random value, written as 32 lowercase hexadecimal characters, and has nothing to do with the nonces of encryption; the signature is the signing private key's signature (SHARING-6.1) of the bytes to sign (SHARING-17.1), written as 128 lowercase hexadecimal characters. The method is the HTTP method, such as `GET` and `POST`. The path is the part of the request's URL from the `/` after the host to the end, including the `?` and the query when there is a query; it may only be written in a form that is not rewritten when sent or received (SHARING-18.1), so what the phone signs and what the API receives are the same text. The request's body is the HTTP body, 0 bytes when there is none; for a `GET` or `HEAD` request, the API always takes the body as 0 bytes and does not read any HTTP body it carries (SHARING-51.1): the phone does not send a `GET` or `HEAD` with a body (SHARING-45.1), and whether the API can get such a body depends on whether it runs on Node or on Cloudflare Workers. The body hash is the SHA-256 of the body's bytes. The declared body length is the number of bytes the request's `Content-Length` gives; with no `Content-Length` the length is not declared, and then, however the body is sent, its length is known only when its end has arrived; HTTP/1.1's chunked transfer (`Transfer-Encoding: chunked`) is one such way. The body limit is 1,048,576 bytes (1 MiB), the one limit for every request that is not to a public route (SHARING-48.2); the API refuses a body that is too large without waiting for the rest of it (SHARING-49.1), so it need not keep a body over the limit in memory, however large a body someone who has not signed sends. How the four fields go into a request, the body of a registration, and the format of each of the API's responses are all defined in the code of `packages/domain`, and the mobile app and the API use the same copy.

The API's time is the API's own clock when it handles a request, in milliseconds since 1970-01-01T00:00:00Z. A request passes the checks when it is a signed request and none of SHARING-32.1 to 37.1 and 48.2 refuses it; a registration request must also not be refused by SHARING-39.1 to 41.1 and 47.1, nor be of the kind SHARING-44.1 describes, which the API does not register; only a request that passes the checks is handed to its route. When a requirement here says the API refuses a request, the API answers with a refusal that carries a reason and does not do what the request asks, and the database is exactly as it was before the request arrived; the reason is signature, clock, replayed, too many requests, invalid body, too large or too many registrations. A request that passes the checks and is then refused by its route itself is not covered here: having passed the checks, it counts toward the device's request count and has used up its nonce, and the route's requirement says itself what does not change when it refuses (SYNC-60.3, SHARING-87.2, SHARING-119.1, SHARING-182.2, SHARING-262.1). A public route is a route that needs no signature: `GET /health`, and the routes whose own requirements state that they need no signature (SHARING-60.3 to 62.1, 76.1, 83.2, 338.1); a public route does not read the request's body (SHARING-50.1). The IP is the IPv4 or IPv6 address a request comes from: on Cloudflare Workers, the address Cloudflare puts in `CF-Connecting-IP`; on Node, the connection's source address; never another header the request carries itself. The IP hash key is a confidential text the API's environment gives it, used to compute a keyed hash of the IP (SHARING-42.2, 44.1).

In the scenarios of SHARING-17.1 to 51.1, T is `2026-11-18T06:32:00Z`, that is, 1794983520000; unless stated otherwise, the phone's clock and the API's time are T, and the API's URL is `https://api.example.test`. Taylor's phone's device ID is `0f8fad5b-d9cb-469f-a165-70867728950e` and Casey's phone's is `7c9e6679-7425-40de-944b-e07fc1f90ae7`, and each has its own signing private key; in the API's scenarios, unless stated otherwise, requests come from `203.0.113.7`, and Taylor's phone is registered. `/no-such-route` is a path with no route.

The groundwork of invite links (ADR-0023): when an invite link is tapped, a phone with the app installed opens the app directly, and someone without it sees the download page (SHARING-60.3 to 76.1). An invite link is `https://<host>/i/<code>#<secret>` (ADR-0015): the host is the API's domain in this environment, the code is the segment after `/i/` in the path, and the part after `#` stays on the phone that opens the link: the browser sends it to no server. The API serves three things: the two verification files iOS and Android use to confirm that this domain's links are opened by the app (SHARING-60.3, 61.1), and the download page (SHARING-62.1 to 68.1); anyone can get them, with no signature on the request and no device identity, and the same holds when asked with `HEAD` (SHARING-76.1). Their content comes from this environment's app configuration: the iOS apps that open invite links, each written as `<Team ID>.<bundle ID>`; the Android apps that open invite links, each with a package name and the SHA-256 fingerprint of the certificate that signs it; and one download link each for iPhone and for Android. Each of these may be absent. The download page is the web page the API answers to an invite link's path; the page's text is the words it shows people, not counting those in `<head>`, `<script>` and `<style>`. To the mobile app, an invite link is one of these two kinds of link the system hands it: a link whose scheme is `https` and whose path starts with `/i/`, whatever the host, because the system hands the app only links of verified domains; and a link starting with `shared-expense-tracker://i/`, the kind the download page's "Open in App" carries (SHARING-66.1). The system hands a link to the app at two moments: launching the app with it when the app is not running, and handing it over while the app is running. SHARING-60.3 to 69.1 and 76.1 do not look at what the code and the part after `#` are, or at whether the invite exists: the download page is the same for every code. When the mobile app receives an invite link it opens Join Group (SHARING-71.2 to 73.2); Join Group's content depends on the link, see SHARING-123.1 to 145.1. In the scenarios of SHARING-60.3 to 76.1, the API's URL is `https://links.example.test`, and "the full link" is `https://links.example.test/i/3q2-7wEjRWeJq83vEjRWeA#AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8`, whose code and part after `#` are only examples with a real length and real characters; "the half link" is its part without the `#` and what follows, `https://links.example.test/i/3q2-7wEjRWeJq83vEjRWeA`. In the scenarios of SHARING-71.2 to 74.1, the app was built without the API's URL, and the phone has no shared ledgers and no requests: so the full link shows "Connect to the internet to join this group." in Join Group (SHARING-133.1) and the half link shows "This invite link can't be used. Ask the person who sent it to send it again." (SHARING-123.1), and neither of the two makes a network request.

Invites (ADR-0015, ADR-0026): a member of a shared ledger creates an invite and gives its link or QR code to others; an invite can be used by several people. The code is a 16-byte random value and the secret after `#` a 32-byte random value, each generated by the phone that creates the invite and written in base64url without `=` (the fifth section of RFC 4648), 22 and 43 characters respectively; the last character of the 16 bytes written this way can only be `A`, `Q`, `g` or `w`, and that of the 32 bytes only one of `AEIMQUYcgkosw048`. The card is the group name and member list the phone has encrypted (SHARING-95.2), so that someone with the link can see which group they would join before requesting; the API does not interpret it; it is 41 to 65,536 bytes, written in lowercase hexadecimal in requests and responses. The card's cursor is the cursor in this group of the phone that uploaded the card, at that time (sync).

The invite API is three requests. Creating an invite and revoking are signed requests, which pass the checks on signed requests before SHARING-77.1 to 89.1 come in: creating an invite is `PUT /groups/<group ID>/invites/<code>`, with a JSON body, and it also updates the card; revoking is `DELETE /groups/<group ID>/invites/<code>`, with no body. Reading an invite is `GET /invites/<code>`, a public route (SHARING-83.2): someone with the link can read the card before having a device identity, and someone without the link's secret cannot decrypt it. Groups, member phones and a group's latest sequence number are those of sync's event API. An invite on the API is what the API records for a group: the code, the expiry time, whether it has been revoked, and the card and the card's cursor. The expiry time is the API's time at creation plus 604,800,000 milliseconds, that is, 7 days. A valid invite is an invite that has not been revoked and whose expiry time the API's time is still before; a group has at most one at a time. A code the API has seen is the code of any invite the API records, whether that invite is valid or not. The API answering that an invite is created, or that it is revoked, means status code 200. The invite API refusing a request means answering with a refusal that carries a reason and not doing what the request asks: the reason is invalid body (400), not a member (403, the same reason as sync's), invite exists (409, `invite-exists`) or no such invite (404, `no-invite`). Which fields the request bodies and each response have, and their types, are defined in the code of `packages/domain`, and the mobile app and the API use the same copy.

The API's scenarios (SHARING-77.1 to 89.1) follow sync's API scenarios: T, Taylor's and Casey's phones, Brisbane and Tokyo are as there, and, unless stated otherwise, Brisbane has been created by Taylor's phone and Tokyo has not been created yet. Code A is `3q2-7wEjRWeJq83vEjRWeA`, code B is `AAECAwQFBgcICQoLDA0ODw` and code C is `__7dzLuqmYh3ZlVEMyIRAA`. Cards X, Y, Z and W are each 200 random bytes, different from each other; unless stated otherwise, a card's cursor is 0. When a scenario says a phone is a member phone of a group it did not create, the test has recorded it as a member phone directly.

The mobile app's side (SHARING-90.1 to 111.1): the API's URL is the URL the environment variable `EXPO_PUBLIC_API_URL` gives when the app is built, without a trailing `/`, such as `https://api.example.test`; the invite link's host is its host. A group key is the 32-byte key a shared ledger's phones encrypt events with, one for each key epoch (ADR-0015); here only epoch 1's is generated, and how events are encrypted with it is not in this spec (sync). An invite on the phone is the invite the local data stores for a shared ledger: the code, the secret after `#` and the expiry time; it is valid while the corrected time is before the expiry time. An invite is one kind of a shared ledger's records: creating and revoking it are written as events (SYNC-80.2), and other member phones store it too once they apply the events (SYNC-81.1), so every member sees the same link, and every member can revoke it. For events waiting to upload, shared ledgers, the corrected time and applying, see sync. Invite is the screen opened from Members. Preparing the invite is what the phone does after "Invite with Link" or "Try Again" is tapped: with a valid invite it shows it (SHARING-100.1); without one it creates one, first making the group a shared ledger when it is not one yet (SHARING-92.1); its result is Invite showing the invite, or showing a sentence that explains why not.

In the mobile app's scenarios (SHARING-90.1 to 111.1), T, the phone's clock and the API's time are as in SHARING-17.1's scenarios, the API's URL is `https://api.example.test`, the name is Taylor, and the phone's region is the United States and its time zone `Asia/Taipei`. Brisbane and Tokyo are groups Taylor created; unless stated otherwise, they are not shared ledgers yet, the phone has no device identity, and the API answers as SHARING-31.2 to 89.1 and SYNC-45.2 say. "The invite is created" means Invite shows the invite link.

Requesting to join (ADR-0015, ADR-0032): someone who has an invite link sees on their own phone which group they would join, chooses who they are, sends a request and waits for a member to approve it. For how members see requests and approve or reject them, and how the requesting phone learns the result, see SHARING-170.1 to SHARING-229.1; for taking over a member who already has a phone, see SHARING-300.1 to SHARING-330.1.

The request API (SHARING-112.1 to 122.1): a request on the API is what the API records for an invite and a phone: the invite's code, the requesting phone's device ID, the time it was received and the request's content; a phone has at most one under an invite. The request's content is the name, the choice and the public key the phone has encrypted (SHARING-135.2); the API does not interpret it; it is 41 to 65,536 bytes, written in lowercase hexadecimal in the request. Only a valid invite has requests: when an invite is revoked, the API no longer keeps its requests; once an invite has expired, its requests no longer count. The request API is two signed requests, which pass the checks on signed requests before SHARING-112.1 to 122.1 come in: sending a request is `PUT /invites/<code>/request`, with the JSON body `{"request":"<hexadecimal>"}`; cancelling a request is `DELETE /invites/<code>/request`, with no body. Each of the two speaks of "this phone's request under this invite", and which phone it is depends on the request's device ID. The API answering that the request is sent, or that it is cancelled, means status code 200, with the response `{"code":"<code>"}`. The request API refusing a request means answering with a refusal that carries a reason and not doing what the request asks: the reason is invalid body (400), no such invite (404, `no-invite`), already a member (409, `already-a-member`) or requests full (409, `requests-full`). Which fields the request bodies and each response have, and their types, are defined in the code of `packages/domain`, and the mobile app and the API use the same copy.

The request API's scenarios follow the invite API's scenarios. Unless stated otherwise: Brisbane has a valid invite with code A, which Taylor's phone created at T; Casey's phone is registered and is not a member phone of Brisbane. Requests P, Q and R are each 200 random bytes, different from each other. "Another phone" is a phone registered separately that is not a member phone of any group.

The mobile app requesting to join (SHARING-123.1 to 145.1): Join Group is the screen the mobile app opens when it receives an invite link (SHARING-71.2), and its content is what shows below the header. The link's code is the segment of the invite link's path after `/i/`, up to a `?`, a `#` or the end; the link's secret is the part after the first `#`. A well-formed link is an invite link whose code is 16 bytes and whose secret is 32 bytes, written in base64url, with no `=` in either, the kind SHARING-94.1 generates; what the host is, and whether there is a query, are not looked at. Reading the invite is the mobile app sending an unsigned `GET /invites/<code>` to the API's URL (SHARING-83.2, SHARING-124.1): it is not sending a request: it carries none of the four fields of a signed request, creates no device identity and does not register. For the card key, the card's associated data and the card content, see SHARING-95.2; the members on the card are the members the decrypted card lists, in order: those whose `hasDevice` is `true` are members with a phone, and those with `false` members without a phone. The same name is as groups defines it: the same once trimmed and lowercased. For your name and your user ID, see shell. A request on the phone is a request the local data stores: the invite's code and the link's secret, the group name, the request's name, the chosen member's member ID (none when a new member is chosen), whether it is a takeover (SHARING-320.1), and whether the API has answered that it was sent: one it has answered is a sent request, and one it has not answered yet an unsent request. It is part of the local data, so it is still there after the app is relaunched, and export files carry it (backup). The request key is the key derived from the link's secret (SHARING-135.2). The box private key is the X25519 private key this phone derives from its seed (SHARING-136.1). The mobile app sends or cancels a request only when the user opens the link, taps "Send Request" or "Try Again", or cancels the request: it does not send a request again on its own; it asks for a request's result when the app opens and when that request is opened (SHARING-210.2), and also when that request's doorbell connection is established and when it receives a notification (SHARING-393.2).

In the scenarios of the mobile app requesting to join, T, the phone's clock, the API's time and the API's URL are as in SHARING-90.1's scenarios, and the phone's region is the United States. This phone is Dana's phone: unless stated otherwise, the name is "Dana", and it has no device identity, no groups and no requests. Brisbane is a shared ledger Taylor created on another phone, whose members are, in order, Taylor (with a phone, member ID `1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed`), Casey (without a phone, `6ec0bd7f-11c0-43da-975e-2a8ad9ebae0b`) and Blake (without a phone, `3f2504e0-4f89-41d3-9a0c-0305e82c3301`). Its valid invite has code A, `3q2-7wEjRWeJq83vEjRWeA`, created at T; the secret S is `AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8`, that is, the 32 bytes `000102…1e1f`; the API stores Brisbane's card, encrypted with S's card key. "Brisbane's link" is `https://api.example.test/i/3q2-7wEjRWeJq83vEjRWeA#AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8`; "opening Brisbane's link" is the system handing over this link while the app is on the Expenses root screen. Tokyo is another shared ledger, with Taylor as its one member, with a phone; its valid invite has code B, `AAECAwQFBgcICQoLDA0ODw`, the secret S2 is `ICEiIyQlJicoKSorLC0uLzAxMjM0NTY3ODk6Ozw9Pj8`, and "Tokyo's link" is written the same way. "The form" is Join Group showing the group name, the name field and the members (SHARING-125.2). Unless stated otherwise, "sending the request" is opening Brisbane's link and tapping "Send Request" without changing the name or the choice, and the API answering that the request is sent. Unless stated otherwise, the API answers as SHARING-31.2 to 122.1 say.

Approving or rejecting (ADR-0015, ADR-0039): any member of a shared ledger can see join requests on their own phone and approve or reject them; once one is approved, the new phone gets the group key and all the data, and in the group it is the member chosen in the request, which every member can see. When two members handle the same request at the same time, the API goes by the one that arrives first. Request notifications are not covered here; for taking over a member who already has a phone, see SHARING-300.1 to SHARING-330.1, and for removing phones, see SHARING-250.1 to SHARING-289.6.

The approval API (SHARING-170.1 to 188.1) is four signed requests, which pass the checks on signed requests first. Only the group's member phones can use the first three: listing requests is `GET /groups/<group ID>/requests`, and continuing the list is `GET /groups/<group ID>/requests?after=<device ID>`; rejecting is `DELETE /groups/<group ID>/requests/<device ID>?request=<SHA-256 of that request's content>`, with no body; approving is `POST /groups/<group ID>/requests/<device ID>/approval`, with a JSON body. The device ID in the path is the requesting phone's. The fourth is the requesting phone asking for the result: `GET /invites/<code>/request`. A group's requests are the requests under the group's valid invite; a group with no valid invite has none. An approval's body has seven fields: `request` is the SHA-256 of that request's content, written as 64 lowercase hexadecimal characters, so that the API can tell whether what is approved is the content it now stores, and the `request` a rejection's URL carries is this too; `cursor` is the approving phone's cursor in this group; `snapshotId` is the snapshot ID of the snapshot it uploaded for the requesting phone (sync); `senderKey` is its box public key, 32 bytes in lowercase hexadecimal; `epoch` is the key epoch; `box` is the box holding the group key that only the requesting phone can open (SHARING-198.1), 41 to 65,536 bytes in lowercase hexadecimal, which the API does not interpret; `events` is events written as an upload writes them (SYNC-53.1), which the API does not interpret either. A handover is what the API records for an approved phone: the invite's code, the requesting device ID, the approving device ID, the sender's box public key, the key epoch and the box. The API keeps it until that phone downloads that group's events (SHARING-185.1), or is no longer a member phone of that group: it is removed or leaves (SHARING-250.1, SHARING-254.1), or, having downloaded no events for more than 30 days after it was approved, is treated by the cleanup as having left (sync's SYNC-152.1). The API answering with a listed page, that a request is rejected, that it is approved, or with the result asked for, means status code 200. The approval API refusing a request means answering with a refusal that carries a reason and not doing what the request asks: the reason is invalid body (400), not a member (403), no such request (404, `no-request`), behind (409, `behind`), rotation needed (409, `rotation-needed`, SHARING-256.1), key epoch (409, the same reason as sync's), no snapshot (404, the same reason as sync's), member phones full (409, `members-full`) or group full (413, the same reason as sync's); asking for the result also has no such invite (404) and already a member (409). Which fields the request bodies and each response have, and their types, are defined in the code of `packages/domain`, and the mobile app and the API use the same copy.

The approval API's scenarios follow the request API's scenarios and the snapshot scenarios of sync's API. Unless stated otherwise: Brisbane has a valid invite with code A and no events; Casey's phone has sent request P under code A, and it is not a member phone; S is a complete snapshot from Taylor's phone for Casey's phone, covering sequence number 0. K is 32 random bytes and B 200 random bytes, and E is a 200-byte event. "Approving Casey" is Taylor's phone sending `POST /groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8/requests/7c9e6679-7425-40de-944b-e07fc1f90ae7/approval`, with the body `{"request":"<P's SHA-256>","cursor":0,"snapshotId":"<S's snapshot ID>","senderKey":"<K in hexadecimal>","epoch":1,"box":"<B in hexadecimal>","events":[{"id":"<E's event ID>","content":"<E's content in hexadecimal>"}]}`; "rejecting Casey" is it sending `DELETE /groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8/requests/7c9e6679-7425-40de-944b-e07fc1f90ae7?request=<P's SHA-256>`, with no body.

The mobile app approving or rejecting (SHARING-190.2 to 204.1): a received request is a request a member's phone has listed from the API and decrypted with the invite's secret (SHARING-191.3); it is kept only in memory, not stored in the local data. The request's name is the `name` of the request's plaintext, the chosen member is the member `memberId` points to, a request whose `memberId` is `null` is a request to be a new member, and one whose `takeover` is `true` is a takeover request (SHARING-135.2, SHARING-191.3). For the roster, roster records and members with a phone, see sync (SYNC-250.2, SYNC-251.2). Handling a request is sending an approval or a rejection for it until there is a result. Its screens are in groups: the button on the group's screen (GROUPS-130.2), the requests section of Members (GROUPS-131.2) and the request's menu (GROUPS-132.2). The scenarios here follow SHARING-90.1's mobile app scenarios: this phone is Taylor's phone; Brisbane's members are, in order, Taylor, Casey and Blake; an invite has been made for it already, so it is a shared ledger with a valid invite, whose code is A and secret S; unless stated otherwise, Brisbane has no events waiting to upload, and on the API its one member phone is Taylor's phone. Dana's phone is another registered phone, with device ID D and user ID `c9bf9e57-1685-4c89-bafb-ff5af830be8a`, and its own seed; "Dana requests to be a new member" is the API having D's request under code A, whose content is `{"name":"Dana","memberId":null,"userId":"c9bf9e57-1685-4c89-bafb-ff5af830be8a","boxKey":"<Dana's phone's box public key>"}` encrypted with S's request key, padded with spaces as SHARING-135.2 says; "Dana requests to be Casey" has Casey's member ID as its `memberId`. "Listing requests" is what this phone does as SHARING-190.2 says after syncing Brisbane.

The mobile app learning the result and joining (SHARING-210.2 to 229.1): asking for the result is the requesting phone sending `GET /invites/<code>/request` for a request in the local data. A request on the phone has four more states, six in all with the original two: not sent, waiting for approval, must choose again (SHARING-212.2), approved but not yet fully joined (SHARING-221.1), rejected (SHARING-213.1) and invite no longer valid (SHARING-214.1); the last two keep only the group name, and are deleted once the user has seen them. The handover salt is 32 bytes derived from the link's secret (SHARING-198.1). Joining is the requesting phone, once it learns of the approval, opening the box, storing the group key and importing the snapshot, making that group a shared ledger on this phone. The scenarios here follow those of the mobile app requesting to join (SHARING-123.1): this phone is Dana's phone, and after "sending the request" the local data stores Brisbane's request, waiting for approval.

Removing, leaving and rotating the key (ADR-0015, ADR-0041): any member of a shared ledger can remove another member's phone from the group, and can leave themselves; from that moment on, the API refuses every request for this group from the phone that left (SHARING-257.1), and the group left on it becomes a read-only copy (sync). After a phone leaves, the group's key is rotated to a group key the phone that left does not know: on a removal, by the removing phone in the same request (SHARING-250.1); after leaving, by the first remaining member phone to sync (SHARING-256.1, SHARING-275.1). The member who left, and the expenses they recorded, stay in the group, and they become a former member (groups). The phone that left can delete the read-only copy (groups' GROUPS-157.2 to GROUPS-159.1), or request to join again with a new invite link (ADR-0042): before sending, it confirms that the copy on this phone will be replaced (SHARING-226.4), and once approved, the imported snapshot replaces it (SHARING-289.6); the person coming back does not find themselves on the card, and the approving member recognizes them and adds the original former member back (SHARING-288.1). For taking over a member who already has a phone, see SHARING-300.1 to SHARING-330.1; switching phones is not covered here.

The removal API (SHARING-250.1 to 265.1) is three signed requests, which pass the checks on signed requests first, and which only the group's member phones can use: rotating the key is `POST /groups/<group ID>/rotation`, with a JSON body, and it also removes other member phones; leaving is `POST /groups/<group ID>/leave`, with no body; getting keys is `GET /groups/<group ID>/keys?after=<key epoch>`. The body of a key rotation request has five fields: `epoch` is the new key epoch; `remove` is the device IDs of the member phones to remove, and may have none; `senderKey` is the box public key of the phone sending the request, 32 bytes in lowercase hexadecimal; `boxes` is a box for each remaining member phone, the phone sending the request having one too, each item being the recipient device ID (`deviceId`) and the box of 41 to 1,024 bytes in lowercase hexadecimal, which the API does not interpret; `events` is events written as an upload writes them (SYNC-53.1), and may have none. A key box is what the API records for a member phone and a key epoch: the recipient device ID, the key epoch, the sender's box public key and the box. A group needs a key rotation from when a member phone leaves or is replaced by moving to a new phone (SHARING-314.2) until a remaining member phone rotates its key (sync). The API answering that the key is rotated, that the phone has left, or with a page of keys, means status code 200. These three requests being refused means answering with a refusal that carries a reason and not doing what the request asks: the reason is invalid body (400), not a member (403), different member phones (409, `devices`, the response carrying the group's current member phones), key epoch (409, the same reason as sync's), rotation not needed (409, `rotation-not-needed`) or group full (413, the same reason as sync's); rotation needed (409, `rotation-needed`, the response also carrying the group's current member phones) is the refusal uploads, approvals and downloads get while the group needs a key rotation (SHARING-256.1). Which fields the request bodies and each response have, and their types, are defined in the code of `packages/domain`, and the mobile app and the API use the same copy.

The removal API's scenarios follow the approval API's scenarios. Unless stated otherwise: Brisbane has no invite and no events, its key epoch is 1, and it needs no key rotation; Casey's phone and Dana's phone are its member phones too, recorded directly by the test; Dana's phone's device ID is `2d6f0a7e-3c1b-4e8a-9f52-6b7c8d9e0f1a`, and it is registered. K is 32 random bytes; BT, BC and BD are each 120 random bytes, different from each other, the boxes for Taylor's phone, Casey's phone and Dana's phone; E is a 200-byte event. "Removing Dana" is Taylor's phone sending `POST /groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8/rotation`, with the body `{"epoch":2,"remove":["2d6f0a7e-3c1b-4e8a-9f52-6b7c8d9e0f1a"],"senderKey":"<K in hexadecimal>","boxes":[{"deviceId":"0f8fad5b-d9cb-469f-a165-70867728950e","box":"<BT in hexadecimal>"},{"deviceId":"7c9e6679-7425-40de-944b-e07fc1f90ae7","box":"<BC in hexadecimal>"}],"events":[{"id":"<E's event ID>","content":"<E's content in hexadecimal>"}]}`; other key rotation requests have the same fields as it except where stated otherwise. A phone "leaving" is it sending `POST /groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8/leave`, with no body. D is a day, 86,400,000 milliseconds.

The mobile app removing, leaving, rotating the key and coming back (SHARING-270.2 to 289.6): for the phones leaving and the phones staying, see SHARING-270.2 and SHARING-271.1. For a phone that has left requesting to join again, and for adding back the person coming back as the original former member, see SHARING-226.4, SHARING-288.1 and SHARING-289.6. Rotating a group's key is a member phone sending a key rotation request whose `remove` is empty (SHARING-275.1). For the roster, roster records, representing no one and the members another phone represents, see sync (SYNC-250.2, SYNC-251.2); for this phone's key epoch in a shared ledger, see SYNC-94.1; for read-only copies, see SYNC-300.1 to SYNC-302.1. The confirmations of removing and leaving, and Members while removing or leaving is in progress, are in groups (GROUPS-150.1 to GROUPS-152.2). The scenarios here follow those of the mobile app approving or rejecting (SHARING-190.2): this phone is Taylor's phone. Unless stated otherwise: Dana's phone has joined Brisbane as SHARING-195.3 to SHARING-219.2 say, as the new member Dana after Blake, so the roster has two records, Taylor's phone's and D's; on the API, Brisbane's member phones are these two, its key epoch is 1, and it needs no key rotation; Taylor's phone has synced and has no events waiting to upload; Brisbane's invite (code A) is still valid. Saying another phone did something means it did so as this spec says and has synced, or the test sent the same requests for it.

Taking over (ADR-0015, ADR-0047): a member's phone is gone, and they open an invite link on a new phone, choose their own original member, who already has a phone, and send a takeover request; once another member approves, the new phone is that member, whose member ID, name, payments and shares do not change; from that moment the phone that represented them loses access, and the group's key is rotated to a group key that phone does not know. These three things are one request to the API (SHARING-300.1). The old phone learns at its next sync that it was taken over, and the group left on it becomes a read-only copy (sync's SYNC-300.1, SYNC-330.2), with a banner saying why (groups' GROUPS-155.5); to come back, it requests again with a new invite link, as a removed phone does. Only other members' phones can approve: there is no takeover when the card has no other member with a phone (SHARING-320.1), and the own phone of the member being taken over cannot approve either (SHARING-194.2).

The takeover API (SHARING-300.1 to 308.1) is one signed request, which passes the checks on signed requests first, and which only the group's member phones can use: a takeover is `POST /groups/<group ID>/requests/<device ID>/takeover`, with a JSON body, and the device ID in the path is the requesting phone's. Its body has nine fields: `request`, `cursor`, `snapshotId`, `senderKey`, `box` and `events` are as in the approval request; `epoch` is the new key epoch, that is, the one after the group's current one; `remove` is the device IDs of the member phones to remove, at least one; `boxes` is a box for each remaining member phone, the phone sending the request having one too, written as in the key rotation request; the requesting phone is not among them: its group key is in `box`. A phone taken over is a phone that the API records as removed by a request of the takeover API, and that has not become a member phone of this group again since (SHARING-305.1); the header `x-replaced` and its value `takeover` are defined in the code of `packages/domain`, and the mobile app and the API use the same copy. The API answering that the takeover is done means status code 200. A request of the takeover API being refused means answering with a refusal that carries a reason and not doing what the request asks: the reason is invalid body (400), not a member (403), no such request (404, `no-request`), behind (409, `behind`), rotation needed (409, `rotation-needed`), different member phones (409, `devices`), key epoch (409), no snapshot (404) or group full (413), each the same reason as the approval API's and the removal API's. Which fields the request's body and the response have, and their types, are defined in the code of `packages/domain`, and the mobile app and the API use the same copy.

The takeover API's scenarios follow the approval API's scenarios and the removal API's scenarios. Unless stated otherwise: Brisbane has a valid invite with code A and no events, its key epoch is 1, and it needs no key rotation; Taylor's phone and Dana's phone are its member phones, Dana's phone recorded directly by the test; Casey's phone has sent request P under code A, and it is not a member phone; S is a complete snapshot from Taylor's phone for Casey's phone, covering sequence number 0. K is 32 random bytes, B 200 random bytes and BT 120 random bytes, and E is a 200-byte event. "Casey takes over Dana" is Taylor's phone sending `POST /groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8/requests/7c9e6679-7425-40de-944b-e07fc1f90ae7/takeover`, with the body `{"request":"<P's SHA-256>","cursor":0,"snapshotId":"<S's snapshot ID>","senderKey":"<K in hexadecimal>","epoch":2,"box":"<B in hexadecimal>","remove":["2d6f0a7e-3c1b-4e8a-9f52-6b7c8d9e0f1a"],"boxes":[{"deviceId":"0f8fad5b-d9cb-469f-a165-70867728950e","box":"<BT in hexadecimal>"}],"events":[{"id":"<E's event ID>","content":"<E's content in hexadecimal>"}]}`; other requests of the takeover API have the same fields as it except where stated otherwise.

The mobile app taking over (SHARING-320.1 to 330.1): a takeover request is a request that chose a member with a phone on the form (SHARING-320.1), and its plaintext has one more field, `takeover` (SHARING-135.2); so is a received request whose `takeover` is `true` (SHARING-191.3). For the phones leaving and the phones staying, see SHARING-322.1. Getting a new device identity is what a phone whose authorization has lapsed does as SHARING-321.1 says. The requesting side's scenarios follow those of the mobile app requesting to join (SHARING-123.1): this phone is Dana's phone, and, unless stated otherwise, only Taylor has a phone on Brisbane's card. The members' side's scenarios follow those of the mobile app removing (SHARING-270.2): this phone is Taylor's phone; Dana's phone has joined Brisbane as SHARING-195.3 to SHARING-219.2 say, as the member Dana after Blake; the roster has two records, Taylor's phone's and D's; the key epoch is 1; and Brisbane's invite (code A) is still valid; the new phone is another registered phone, with device ID N and user ID `5c0a7e1d-3b2f-4d6a-8e9c-1f0b2a3c4d5e`, and its own seed; "the new phone requests to take over Dana" is the API having N's request under code A, whose content is `{"name":"Dana K.","memberId":"<Dana's member ID>","userId":"5c0a7e1d-3b2f-4d6a-8e9c-1f0b2a3c4d5e","boxKey":"<the new phone's box public key>","takeover":true}` encrypted with S's request key, padded with spaces as SHARING-135.2 says; "approving the takeover" is Taylor's phone, after listing requests, tapping "Approve" in that request's menu.

Moving to a new phone (ADR-0015, ADR-0048, ADR-0050, ADR-0051): while the old phone is still there, the user moves all of this phone's data, and its place in every shared ledger, to a new phone. The new phone shows a QR code, which the old phone scans in the app; the new phone then shows a six-digit verification code, and once the user types it on the old phone, the old phone bundles and encrypts the data and sends it live to the new phone, chunk by chunk, through a room on the API, which does not store it. Once the new phone has received and confirmed everything, it replaces all its own data, then asks the API to finish the move: from that moment on, the new phone is a member phone of those groups and the old phone is not, and the groups need a key rotation. The old phone learns of it from the new phone right away and syncs once, and the shared ledgers left on it become read-only copies (sync's SYNC-300.1, SYNC-330.2), while the personal ledger carries on as usual. This phone being in a shared ledger is as backup defines it: that shared ledger is not a read-only copy on this phone. A phone in no shared ledger cannot move its data out this way; it uses export and import (backup), so it does not connect to a server. Moving to a new phone does not start from a link: no link the app receives starts a move.

The move ID is 32 random bytes the new phone chooses, written as 64 lowercase hexadecimal characters; it is this move's name on the API and the room's name, and is in the path of each of the move's requests. The pairing code is the QR code's content, a text: `semove1-<move ID>-<the new phone's box public key>` (SHARING-363.1); it holds nothing secret. The verification code is six digits the new phone generates only after the old phone has connected (SHARING-364.1), and it shows only on the new phone's screen; the old phone uses it as the salt with which it seals the bundle key into a box for the new phone (SHARING-365.1), so the new phone cannot open what a phone that does not know the verification code sends. The bundle key is 32 bytes the old phone generates. The bundle is what the old phone hands to the new phone: an export file (backup) and the group key of every shared ledger this phone is in, without the seed; it is written as a run of bytes, cut into pieces, and each piece is encrypted with the bundle key into one chunk (SHARING-334.1). A move has at most 256 chunks, and each chunk's content is 41 to 262,144 bytes, so at most 64 MiB in all. A room is where the API relays messages (ADR-0050): one for each move, with two WebSocket connections, the receiving side being the new phone and the sending side the old phone; a message is a text message (the eight kinds of SHARING-366.1) or a binary message (one chunk's content). The peer is the phone on the other side of the room.

The move API (SHARING-311.2 to 319.2, SHARING-329.2, SHARING-336.2, SHARING-337.2, SHARING-367.1 to 371.1) is four signed requests, which pass the checks on signed requests first. Starting a move is `PUT /transfers/<move ID>`, with no body, which the new phone sends. Approving is `POST /transfers/<move ID>/approval`, which the old phone sends, with a JSON body of one field: `groups` is every group this phone is in, 1 to 100 items, each a group ID (`groupId`) and this phone's key epoch (`epoch`) and cursor (`cursor`) in that group at bundling, with no group ID repeated. Connecting is the WebSocket upgrade request `GET /transfers/<move ID>/socket`, signed in the same way as other requests, with no body. Finishing the move is `POST /transfers/<move ID>/finish`, which the new phone sends, with a JSON body of one field: `groups` is every group of that move, each item a group ID (`groupId`) and events written as an upload writes them (`events`, SYNC-53.1), 1 to 100 of them. The phone that started a move is the phone that sent its start request, that is, the new phone; the phone that approved a move is the phone the API records as having approved it, that is, the old phone; a finished move is also called a used move. The API answering that the move has started, that it is approved, or that the move is done, means status code 200. These requests being refused means answering with a refusal that carries a reason and not doing what the request asks: the reason is invalid body (400), no such move (404, `no-transfer`), move expired (410, `transfer-expired`), move used (409, `transfer-used`), move stale (409, `transfer-stale`), move taken (409, `transfer-taken`), already a member (409, the same refusal as SHARING-115.1's) or group full (413, the same refusal as SYNC-56.1's); their forms and status codes are defined in the code of `packages/domain`, and the mobile app and the API use the same copy (SHARING-335.2). A phone replaced by moving to a new phone is a phone that the API records as replaced by a finish request, and that has not become a member phone of that group again since (SHARING-317.1); the value `transfer` of `x-replaced` is defined in the code of `packages/domain` too.

The move API's scenarios follow the removal API's scenarios: Brisbane has no invite and no events, its key epoch is 1, it needs no key rotation, and Taylor's phone, Casey's phone and Dana's phone are its member phones. Unless stated otherwise: Dana's phone is not a member phone of any other group; the new phone is another registered phone, with device ID `6ba7b810-9dad-41d1-80b4-00c04fd430c8`, and is not a member phone of any group; X is 32 random bytes in hexadecimal, used as the move ID; E is a 200-byte event. "The new phone starts X" is the new phone sending `PUT /transfers/<X>` at T, with no body. "Dana approves X" is Dana's phone, after the new phone starts X, sending `POST /transfers/<X>/approval` at T+500, with the body `{"groups":[{"groupId":"9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8","epoch":1,"cursor":0}]}`. "The new phone finishes X" is the new phone, after Dana approves X, sending `POST /transfers/<X>/finish` at T+1,000, with the body `{"groups":[{"groupId":"9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8","events":[{"id":"<E's event ID>","content":"<E's content in hexadecimal>"}]}]}`. "Connecting to X" is sending the upgrade request `GET /transfers/<X>/socket`; "connected to X" is it having got 101 with the connection still open; unless stated otherwise, the new phone connects first, then Dana's phone. Other move requests have the same fields as these except where stated otherwise. H is an hour, 3,600,000 milliseconds.

The mobile app moving to a new phone (SHARING-340.2 to 362.3, SHARING-373.1 to 387.1, SHARING-394.1): the entry is "Move to a New Phone" in the DATA section of the Settings root screen (shell's SHELL-71.3), which pushes a screen titled "Move to a New Phone". When this phone is in a shared ledger, that screen lets it scan the new phone's QR code (the old phone's side); when it is in no shared ledger, the screen lets it show a QR code (the new phone's side). A shared ledger waiting for the move to finish is a shared ledger for which the new phone has replaced all its data and the API has not yet answered that the move is done (SHARING-352.2, SHARING-355.2); it is not a read-only copy, and this phone is in it. A move is in progress, on the new phone from when "Show QR Code" is tapped, and on the old phone from when it reads the pairing code (by scanning it, or by tapping "Continue"), until this move ends: the user taps "Cancel", an alert that ends this move shows, or, after the new phone has replaced all its data, the finish request has a result or gets no response. In the old phone's side's scenarios, this phone is Dana's phone: the name is Dana, Brisbane is its shared ledger, in which it is the member Dana, the roster has its own record (device ID D), the key epoch is 1, it has synced and has no events waiting to upload, and the system has already allowed the app to use the camera; the phone's first preferred language and region are English (United States), the device is in Taipei, and the phone's clock and the API's time are T, that is, `2026-11-18T06:32:00Z`. The peer there is a new phone the test plays: it has started the move X and is connected to X, P is the pairing code written from X and its box public key, and the verification code on its screen is `482915`; unless stated otherwise, the API answers that the move is approved as SHARING-368.1 says, and the peer answers a box sealed with `482915` with `ready`, one sealed with another verification code with `wrong-code`, and each chunk it receives with its `ack`. "Dana's phone reads P" is the scanner reading a QR code whose content is P; "all set" is it having done what SHARING-341.2, SHARING-342.2 and SHARING-377.1 say, up to showing the verification code's field; "all moved" is then typing `482915` and tapping "Move to New Phone", every chunk being confirmed, and the peer then sending `done`. In the new phone's side's scenarios, this phone is the new phone: unless stated otherwise, a phone that has just installed the app and has no device identity yet; "the QR code shown" is it tapping "Show QR Code" at T, the API answering that the move has started, and it connecting to the room. The peer there is Dana's phone, which the test plays: "Dana's phone sends the data" is the peer connecting to X, sending `hello`, sending `key` with the box holding the bundle key sealed with the verification code on the new phone's screen, sending `start` after it receives `ready`, then sending the chunks one by one, each only after it receives the `ack` of the one before; its bundle holds Brisbane, Dana's personal expense Coffee 4.50 USD and the group key of key epoch 1, and on the API Dana's phone has approved X.

The request doorbell (SHARING-390.2 to 393.2, ADR-0050, ADR-0052): for a group's room, doorbell connections, member phones' connections, notifications, `ping` and `pong`, see sync (SYNC-360.2 to SYNC-374.1). A requesting phone's connection is the doorbell connection to a group's room of a phone that has a request under that group's valid invite (SHARING-390.2): it lets a phone waiting for approval learn the result at once while the app is open. The request notification is `{"type":"requests"}`, which the room sends to member phones' connections when this group's requests change, and to the requesting phone's connection when its request has a result, its invite is revoked or the card changes (SHARING-391.1); it does not say which request it is or what it became: the phones ask with the requests that list requests and ask for the result, as before (SHARING-392.1, SHARING-393.2). The API's scenarios (SHARING-390.2, 391.1) follow the takeover API's scenarios: Brisbane has a valid invite with code A, Casey's phone has sent request P under code A and is not a member phone, Taylor's phone and Dana's phone are member phones, and S is a complete snapshot from Taylor's phone for Casey's phone. "Connecting to code A's room" is sending the upgrade request `GET /invites/3q2-7wEjRWeJq83vEjRWeA/socket`; "connected" is it having got 101 with the connection still open; a member phone being "connected" is it being connected to Brisbane's room (sync's SYNC-360.2). The mobile app's scenarios: the members' side (SHARING-392.1) follows the scenarios of the mobile app approving or rejecting: unless stated otherwise, this phone is Taylor's phone, Brisbane's doorbell connection is established, and the app is on the Expenses root screen; the requesting side (SHARING-393.2) follows the scenarios of the mobile app learning the result and joining: this phone is Dana's phone, after "sending the request" Join Group shows "Waiting for Approval", and that request's doorbell connection is established. "The room notifies that requests changed" is that connection receiving `{"type":"requests"}`.

## Requirements

### Requirement: SHARING-1.1 A ciphertext is the format version, the nonce and XChaCha20-Poly1305's result, in that order

WHEN content is encrypted with a key, a nonce and associated data, the domain package SHALL output a ciphertext: in order, the format version `0x01`, the nonce, and the result of XChaCha20-Poly1305 encrypting the content with the key, the nonce and the associated data, that is, bytes as long as the content followed by a 16-byte authentication tag.

#### Scenario: the draft's test vector

- **WHEN** the 114 bytes `Ladies and Gentlemen of the class of '99: If I could offer you only one tip for the future, sunscreen would be it.` are encrypted with the key `808182838485868788898a8b8c8d8e8f909192939495969798999a9b9c9d9e9f`, the nonce `404142434445464748494a4b4c4d4e4f5051525354555657` and the associated data `50515253c0c1c2c3c4c5c6c7`
- **THEN** the ciphertext is 155 bytes: `01`, the nonce, the 114 bytes listed in A.3.1 of draft-irtf-cfrg-xchacha-03 (`bd6d179d…8b13b52e`), and last the authentication tag `c0875924c1c7987947deafd8780acf49`

#### Scenario: empty content

- **WHEN** 0 bytes of content are encrypted with the same key, nonce and associated data
- **THEN** the ciphertext is 41 bytes: `01`, the nonce and the authentication tag `e4c5191f68fd06d9592f83754480d19d`

#### Scenario: the ciphertext is 41 bytes longer than the content

- **WHEN** content of 1, 1,000, 65,536 and 262,144 bytes is encrypted
- **THEN** the ciphertexts are 42, 1,041, 65,577 and 262,185 bytes respectively, each starting with `01` and that encryption's nonce

#### Scenario: each input is a part of a larger block of bytes

- **WHEN** the first scenario's key, nonce, associated data and content are each a part from the middle of a larger block of bytes
- **THEN** the ciphertext is the same as the first scenario's

### Requirement: SHARING-2.1 A ciphertext can be decrypted with the key and associated data it was encrypted with

WHEN a ciphertext is decrypted with the key and associated data it was encrypted with, the domain package SHALL return the content before encryption.

#### Scenario: the draft's test vector

- **WHEN** that 155-byte ciphertext is decrypted with the key and associated data of SHARING-1.1's first scenario
- **THEN** the result is those 114 bytes, `Ladies and Gentlemen of the class of '99: …`

#### Scenario: content of various lengths

- **WHEN** content of 0, 1, 1,000, 65,536 and 262,144 bytes is encrypted, the associated data being empty or `50515253c0c1c2c3c4c5c6c7`, then decrypted with the same key and the same associated data
- **THEN** the result is the content before encryption each time

#### Scenario: each input is a part of a larger block of bytes

- **WHEN** the key, the ciphertext and the associated data are each a part from the middle of a larger block of bytes
- **THEN** it can be decrypted all the same

### Requirement: SHARING-3.1 A ciphertext that cannot be decrypted

IF the bytes to decrypt are empty, or the format version is `0x01` but they are not a ciphertext encrypted with this key and this associated data and not altered since, THEN the domain package SHALL report that it cannot be decrypted and return no content.

#### Scenario: one bit changed

- **WHEN** any one bit after the format version in the ciphertext of SHARING-1.1's first scenario is changed (in the nonce, the encrypted content or the authentication tag), and it is then decrypted with the original key and associated data
- **THEN** it reports that it cannot be decrypted

#### Scenario: truncated or extended

- **WHEN** the results of removing the last byte of that ciphertext, adding one byte at its end, keeping only its first 41 bytes, keeping only its first 40 bytes or keeping only `01` are decrypted, or 0 bytes are decrypted
- **THEN** it reports each time that it cannot be decrypted

#### Scenario: another key

- **WHEN** it is decrypted with a key that differs from the encryption's key in any one bit
- **THEN** it reports that it cannot be decrypted

#### Scenario: different associated data

- **WHEN** the associated data given when decrypting differs from the encryption's in any one bit, lacks the last byte, has one byte more, or is empty; or the associated data was empty when encrypting and `00` is given when decrypting
- **THEN** it reports each time that it cannot be decrypted

### Requirement: SHARING-4.2 An unsupported format version

IF the first byte of a ciphertext to decrypt or of a box to open is not `0x01`, THEN the domain package SHALL report an unsupported format version and return no content, whether or not the rest of the bytes are right, and whether or not the inputs other than those of SHARING-15.1 and 16.1 are right.

#### Scenario: other format versions

- **WHEN** the first byte of a ciphertext that can be decrypted is replaced with `00`, or with any value from `02` to `ff`, and it is then decrypted with the original key and associated data
- **THEN** it reports an unsupported format version

#### Scenario: other inputs are wrong too

- **WHEN** the ciphertext is only one byte, `00`, `02` or `ff`; or its first byte is `02` and the key and associated data are not the encryption's either
- **THEN** it reports an unsupported format version

#### Scenario: a box

- **WHEN** the first byte of a box that can be opened is replaced with `02` and the box is then opened as before, or opened instead with another sender's public key and context, or with a sender's public key of 0 bytes
- **THEN** it reports an unsupported format version

### Requirement: SHARING-5.1 The signing private key's public key

WHEN the public key of a signing private key is computed, the domain package SHALL return the 32-byte Ed25519 public key that RFC 8032 defines for that private key.

#### Scenario: RFC 8032's TEST 1

- **WHEN** the signing private key is `9d61b19deffd5a60ba844af492ec2cc44449c5697b326919703bac031cae7f60`
- **THEN** the public key is `d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a`

### Requirement: SHARING-6.1 A signature is an Ed25519 signature that Web Crypto verifies

WHEN content is signed with a signing private key, the domain package SHALL output RFC 8032's 64-byte Ed25519 signature, which the API verifies with Web Crypto's `Ed25519`, that private key's public key and that content.

#### Scenario: RFC 8032's TEST 2

- **WHEN** the single byte `72` is signed with the signing private key `4ccd089b28ff96da9db6c346ec114e0f5b8a319f35aba624da8cf6ed4fb8a6fb`
- **THEN** the signature is `92a009a9f0d4cab8720e820b5f642540a2b27b5416503f8fb3762223ebdb69da085ac1e43e15996e458f3613d0f11d8c387b2eaeb4302aeeb00d291612bb0c00`

#### Scenario: Web Crypto verifies it

- **WHEN** content of 0, 1, 200 and 65,536 bytes is signed, and the public key is imported in raw format into Web Crypto's `Ed25519` to verify the signature
- **THEN** each verifies; with other content, a signature with one bit changed, or another private key's public key, none verifies

#### Scenario: each input is a part of a larger block of bytes

- **WHEN** the private key of RFC 8032's TEST 3 and the two-byte message `af82` are each a part from the middle of a larger block of bytes
- **THEN** the public key and the signature are the same as the RFC lists

### Requirement: SHARING-7.1 The box private key's public key

WHEN the public key of a box private key is computed, the domain package SHALL return the 32 bytes that RFC 7748's X25519 computes from that private key and the base point 9.

#### Scenario: RFC 7748 6.1's Alice and Bob

- **WHEN** the box private keys are Alice's `77076d0a7318a57d3c16c17251b26645df4c2f87ebc0992ab177fba51db92c2a` and Bob's `5dab087e624a8a4b79e17f8b83800ee66f3bb1292618b6fd1c2f8b27ff88e0eb`
- **THEN** the public keys are `8520f0098930a754748b7ddcb43ef75a0dbf3a0d26381af4eba4a98eaa9b4e6a` and `de9edb7d7b7dc1b4d35b61c2ece435373f8343c85b78674dadfc7e146f882b4f` respectively

### Requirement: SHARING-8.1 A box is a ciphertext encrypted with a key derived from the shared secret of the sender and the recipient

WHEN a sender seals content into a box with its own box private key, the recipient's box public key, a context, a nonce and an optional salt, the domain package SHALL output the ciphertext of that content (SHARING-1.1), with empty associated data and, as the key, the first 32 bytes of HKDF-SHA-256's output: IKM is the shared secret of that private key and that public key, salt is the salt given, or 32 `0x00` bytes when none is given, and info is, in order, the ASCII `shared-expense/box/v1`, the public key of the sender's private key (SHARING-7.1), the 32 bytes of the recipient's public key that the caller gave, and the context.

#### Scenario: Alice seals for Bob

- **WHEN** the sender's private key is SHARING-7.1's Alice's, the recipient's public key is Bob's, the context is `a0a1a2a3a4a5a6a7`, the nonce is `000102030405060708090a0b0c0d0e0f1011121314151617`, there is no salt, and the content is `101112131415161718191a1b1c1d1e1f202122232425262728292a2b2c2d2e2f`
- **THEN** the shared secret is `4a5d9d5ba4ce2de1728e3bf480350f25e07e21c947d19e3376f09b3c1e161742`, which RFC 7748 6.1 lists, the key is `49e763afbe9c2920c85d73d8f4902a34e2bcb9ccf33df3be706e3907581295b6`, and the box is 73 bytes: `01`, the nonce, then `dddc128ed1cb022029f654454a4935c7948b28d3f64a09c0a15eb723e2cd6b40430fd540da3c06987c365f1077aafd30`

#### Scenario: adding a salt

- **WHEN** the same inputs are given, plus the salt `505152535455565758595a5b5c5d5e5f606162636465666768696a6b6c6d6e6f`
- **THEN** the key is `02f7d8ed3df11ac7508be233d508b1850cbcd59e7ef5d33583c3ff16c4b8ab1f`, and the box, after `01` and the nonce, is `61b3d7e611ddb3cf5578d4239d2d9d3e4d2d4e0d843b71ed1e8cad9c7d5b21ebde39f4fe2d8f662086f1a1e393d48aa0`

#### Scenario: giving no salt equals 32 0x00 bytes

- **WHEN** the same inputs are given, with 32 `0x00` bytes as the salt
- **THEN** the box is exactly the same as with no salt given

#### Scenario: various contents, contexts and salts

- **WHEN** content of 0, 32 and 1,000 bytes is sealed, the context being empty, 8 bytes or 100 bytes, with a salt or without
- **THEN** each box equals the result of deriving a key from the shared secret with the info and salt above (SHARING-12.1), then encrypting the content with that key and empty associated data (SHARING-1.1)

#### Scenario: the highest bit of the recipient's public key is 1

- **WHEN** the sender's private key is `4b66e9d4d1b4673c5ad22691957d6af5c11b6421e0ea01d42ca4169e7918ba0d` of RFC 7748 5.2's second vector, the recipient's public key is that vector's `e5210f12786811d3f4b7959d0538ae2c31dbe7106fc03c3efc4cd549c715a493` (the highest bit of its last byte is 1), the context, the nonce and the content are the first scenario's, and there is no salt
- **THEN** the shared secret is `95cbde9476e8907d7aade45cb4b873f88b595a68799fa152e6f8f7647aac7957`, which the RFC lists (X25519 ignores that bit), the info holds the 32 bytes as given, the key is `6cb4fc97fadfb1b5789476ffe91b13f642458597b69b87056dea97b61e56d5b4`, and the box, after `01` and the nonce, is `bb4113dee6e0799c425c8973f940b5cbe70a567d9b8be2bc19e146faed7377159d1b18097924a880b0cb5a1ae9be208e`

#### Scenario: each input is a part of a larger block of bytes

- **WHEN** the first scenario's private key, public key, context, nonce and content, and the second scenario's salt, are each a part from the middle of a larger block of bytes
- **THEN** the box is the same as in those two scenarios

### Requirement: SHARING-9.1 The recipient can open a box

WHEN a recipient opens a box with its own box private key, the sender's box public key, and the context and salt used when the box was sealed, the domain package SHALL return the content sealed in it; the key is derived as SHARING-8.1 says, the sender's public key in the info being the 32 bytes the caller gave, and the recipient's being the public key of that private key.

#### Scenario: Bob opens Alice's box

- **WHEN** Bob opens the box of SHARING-8.1's first scenario with Bob's own private key, Alice's public key and the context `a0a1a2a3a4a5a6a7`; and, adding that salt, opens the box of its second scenario
- **THEN** the result is `101112131415161718191a1b1c1d1e1f202122232425262728292a2b2c2d2e2f` the two times

#### Scenario: giving no salt and 32 0x00 bytes are the same salt

- **WHEN** Bob opens the first scenario's box with 32 `0x00` bytes given as the salt
- **THEN** it can be opened all the same

#### Scenario: various contents, contexts and salts

- **WHEN** content of 0, 32 and 1,000 bytes is sealed between two other phones, the context being empty, 8 bytes or 100 bytes, with a salt or without, and the recipient then opens it accordingly
- **THEN** the result is the content sealed in it each time

#### Scenario: RFC 7748 5.2's two vectors

- **WHEN** the recipient's private key is the scalar of a vector of 5.2, the sender's public key is that vector's u, and the box is made as SHARING-8.1 says, with the result the vector lists as the shared secret
- **THEN** the box of each of the two vectors can be opened; the highest bit of the second vector's u is 1, and its box can be opened all the same

#### Scenario: each input is a part of a larger block of bytes

- **WHEN** Bob opens the box of SHARING-8.1's second scenario, with the private key, the public key, the context, the salt and the box each a part from the middle of a larger block of bytes
- **THEN** it can be opened all the same

### Requirement: SHARING-10.1 A box that cannot be opened

IF the box to open is empty, or the format version is `0x01` but the private key used to open it is not the recipient's, the sender's public key given is not the sender's, the context or the salt differs from the one used when sealing, or the box has been altered, THEN the domain package SHALL report that it cannot be decrypted and return no content.

#### Scenario: another phone

- **WHEN** the third phone, with its own private key and Alice's public key, opens the box Alice sealed for Bob
- **THEN** it reports that it cannot be decrypted

#### Scenario: the sender does not match

- **WHEN** Bob opens the box Alice sealed for Bob, but the sender's public key given is the third phone's, Bob's own, one that differs from Alice's in any one bit, or one of 0, 31 or 33 bytes
- **THEN** it reports each time that it cannot be decrypted

#### Scenario: the direction reversed

- **WHEN** Alice, with Alice's own private key and Bob's public key, opens the box Alice sealed for Bob as if Bob had sealed it for Alice
- **THEN** it reports that it cannot be decrypted

#### Scenario: a different context

- **WHEN** the context Bob gives when opening differs from the sealing's in any one bit, lacks the last byte, has one byte more, or is empty
- **THEN** it reports each time that it cannot be decrypted

#### Scenario: a different salt

- **WHEN** there was a salt when sealing and none is given when opening, or the salt given differs in any one bit; or there was no salt when sealing and a salt that is not 32 `0x00` bytes is given when opening
- **THEN** it reports each time that it cannot be decrypted

#### Scenario: the box has been altered

- **WHEN** any one bit after the format version in the box is changed, its last byte is removed, one byte is added at its end, only its first 41 bytes are kept, only its first 40 bytes are kept or only `01` is kept, and Bob then opens it as before; or 0 bytes are opened
- **THEN** it reports each time that it cannot be decrypted

### Requirement: SHARING-11.1 A low-order box public key

IF the peer's box public key is a low-order point of X25519, that is, its shared secret with any box private key is 32 `0x00` bytes, THEN the domain package SHALL refuse to seal a box for it, and, when opening a box that claims it as the sender and whose format version is `0x01`, report that the box cannot be decrypted.

#### Scenario: seven low-order points

- **WHEN** the peer's public key is `0000000000000000000000000000000000000000000000000000000000000000`, `0100000000000000000000000000000000000000000000000000000000000000`, `e0eb7a7c3b41b8ae1656e3faf19fc46ada098deb9c32b1fd866205165f49b800`, `5f9c95bca3508c24b1d0b1559c83ef5b04445cc4581c8e86d8224eddd09f1157`, `ecffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff7f`, `edffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff7f` or `eeffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff7f`
- **THEN** sealing a box for it is refused; for a box made as SHARING-8.1 says with 32 `0x00` bytes as the shared secret and claiming it as the sender, opening that box with Bob naming it as the sender reports that the box cannot be decrypted

#### Scenario: the highest bit does not count

- **WHEN** the peer's public key is one of the forms of the seven above with the highest bit of the last byte set to 1: `0000000000000000000000000000000000000000000000000000000000000080`, `0100000000000000000000000000000000000000000000000000000000000080`, `e0eb7a7c3b41b8ae1656e3faf19fc46ada098deb9c32b1fd866205165f49b880`, `5f9c95bca3508c24b1d0b1559c83ef5b04445cc4581c8e86d8224eddd09f11d7`, `ecffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff`, `edffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff` or `eeffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff`
- **THEN** the result is the same as in the previous scenario; these fourteen are all the 32-byte values whose shared secret is always 32 `0x00` bytes

### Requirement: SHARING-12.1 Derives a key from key material and a purpose

WHEN a key is derived from some key material and a purpose, the domain package SHALL return the first 32 bytes of HKDF-SHA-256's output: the IKM is the key material, the info is the purpose, and the salt is the salt given, or 32 `0x00` bytes when none is given; key material or a purpose that is a string is used as its UTF-8 encoding, so the same inputs give the same key, and different purposes give different keys.

#### Scenario: the same inputs

- **WHEN** a key is derived two times from the string `example-link-secret` and the purpose `example/card`
- **THEN** the two keys are each `a5337fd9990df31b2111febc0f48a24fd4892e5fcb4cdedff0e9213f7176b799`

#### Scenario: a different purpose

- **WHEN** a key is derived from the same string and the purpose `example/request`
- **THEN** it is `31c14db8bd56df80d7e79ff66529f475099cce47e513d4fdad8c6d47ae9ba6f0`

#### Scenario: strings are used as they are

- **WHEN** the key material is `example-link-secreT`, `Example-link-secret`, or `example-link-secret ` with one extra space at the end, the purpose being `example/card` for each
- **THEN** the keys are `82600dd65ee80e1cf5f9a1ee1440de88ef48b0ab8091c3c452adc63d98987539`, `99e4b8631a0fa8580147025637d471ea514a08a8849d909014576aef669ff836` and `a4bfa89d64ca61b6a41c17e466c47b501020f63a7c29214001ce41b08b0033bb` respectively

#### Scenario: strings use UTF-8

- **WHEN** the key material is the string `換機碼é`, or its UTF-8 encoding, the 11 bytes `e68f9be6a99fe7a2bcc3a9`, the purpose being `example/bundle`
- **THEN** the key is `08e209d7918f22b4aba83920f3f4925c612c1f9a9ecc5efd08862d88615c26a0` in each case

#### Scenario: the key material is bytes

- **WHEN** the key material is the 32 bytes `000102…1e1f`, the purpose being `example/signing`
- **THEN** the key is `0034950fd14d8a2753e83477d00dd8ecd0aa4041ac51f2a4a5c84fbc49603273`

#### Scenario: empty key material

- **WHEN** the key material is an empty string, the purpose being `example/card`
- **THEN** the key is `8d928ff6ef426b24d041696a57bd669f55b20c81953e9950c168afc422067761`

#### Scenario: adding a salt

- **WHEN** a key is derived from `example-link-secret` and the purpose `example/card`, the salt being the 32 bytes `505152…6e6f`
- **THEN** the key is `2a51033a3d1bd337fe455a90b9a9574f22e11a9bc52347e5bda07f94eb64799f`

#### Scenario: each input is a part of a larger block of bytes

- **WHEN** the IKM, salt and info of RFC 5869 A.1 are each a part from the middle of a larger block of bytes
- **THEN** the key is likewise `3cb25f25faacd57a90434f64d0362f2a2d2d0a90cf1a5a4c5db02d56ecc4c5bf`

### Requirement: SHARING-13.1 Every algorithm passes its standard test vectors

The domain package SHALL give, for each algorithm's standard test vectors, the results the standard lists: for XChaCha20-Poly1305, A.3.1 of draft-irtf-cfrg-xchacha-03; for Ed25519, the five tests of RFC 8032 7.1; for X25519, the two single-iteration vectors of RFC 7748 5.2, the result after one iteration, and 6.1; for HKDF-SHA-256, A.1 to A.3 of RFC 5869.

#### Scenario: XChaCha20-Poly1305

- **WHEN** the plaintext of A.3.1 is encrypted with its key, nonce and associated data, and the result is then decrypted
- **THEN** after `01` and the nonce, the ciphertext is the ciphertext and authentication tag A.3.1 lists, the tag being `c0875924c1c7987947deafd8780acf49`, and decrypting gives back the original plaintext

#### Scenario: Ed25519

- **WHEN** public keys are computed from the private keys of TEST 1, TEST 2, TEST 3, TEST 1024 and TEST SHA(abc), and each signs its own message
- **THEN** the public keys and the signatures are the same as the RFC lists, for example TEST 1 signing the 0-byte message gives `e5564300c360ac729086e2cc806e828a84877f1eb8e5d974d873e065224901555fb8821590a33bacc61e39701cf9b46bd25bf5f0595bbe24655141438e7a100b`

#### Scenario: X25519's 5.2

- **WHEN** with the scalar of each of the two single-iteration vectors of 5.2 as the box private key and its u as the peer's public key, a box is sealed, and a box the peer sealed is opened
- **THEN** the boxes' keys all come from the results the RFC lists, `c3da55379de9c6908e94ea4df28d084f32eccf03491c71f754b4075577a28552` and `95cbde9476e8907d7aade45cb4b873f88b595a68799fa152e6f8f7647aac7957` (the scenarios of SHARING-8.1 and 9.1)

#### Scenario: X25519 after one iteration

- **WHEN** the public key is computed from the box private key `0900000000000000000000000000000000000000000000000000000000000000`
- **THEN** it is the result after one iteration that 5.2 lists, `422c8e7a6227d7bca1350b3e2bb7279f7897b87bb6854b783c60e80311ae3079`; the results after 1,000 and 1,000,000 iterations need X25519 to be computed directly, which the tools have no function for, so they are not in this requirement

#### Scenario: X25519's 6.1

- **WHEN** public keys are computed from the two private keys of 6.1, Alice seals a box for Bob, and Bob then opens it
- **THEN** the public keys are the same as the RFC lists, the box's key comes from the shared secret the RFC lists, `4a5d9d5ba4ce2de1728e3bf480350f25e07e21c947d19e3376f09b3c1e161742` (the first scenario of SHARING-8.1), and Bob can open the box

#### Scenario: HKDF-SHA-256

- **WHEN** keys are derived with the IKM of A.1, A.2 and A.3 as the key material and the info as the purpose, together with each one's salt
- **THEN** the keys are the first 32 bytes of each one's listed OKM: `3cb25f25faacd57a90434f64d0362f2a2d2d0a90cf1a5a4c5db02d56ecc4c5bf`, `b11e398dc80327a1c8e7f78c596a49344f012eda2d4efad8a050cc4c19afa97c` and `8da4e775a563c18f715f802a063c5a31b8a11f5c5ee1879ec3454e5f3c738d2d`

### Requirement: SHARING-14.1 Keys, private keys, nonces and salts come only from the caller

The domain package SHALL take as keys, private keys, nonces and salts only the bytes the caller gives it, and generate none of them itself: the same inputs give the same result every time, the same results are computed in a runtime without Web Crypto, Node's `crypto` module or `Buffer` (for example Hermes), and `Math.random` is never used at any time.

#### Scenario: the same inputs

- **WHEN** encrypting, sealing a box, signing, computing the two kinds of public key and deriving a key are each done three times with the same inputs
- **THEN** the results are exactly the same each time, and `Math.random` is not called

#### Scenario: a runtime like Hermes

- **WHEN** the runtime has had no Web Crypto or `Buffer` since before the tools were loaded, importing Node's `crypto` module fails, and each thing above is done again, as well as decrypting and opening a box
- **THEN** the results are all the same as the scenarios above list, and `Math.random` is not called

#### Scenario: Ed25519 in a runtime like Hermes

- **WHEN** in the same runtime, public keys are computed from the private keys of the five tests of RFC 8032 7.1, and each signs its own message
- **THEN** the public keys and the signatures are the same as the RFC lists, and Web Crypto's `Ed25519` also verifies these signatures

### Requirement: SHARING-15.1 Keys, private keys, nonces and salts of the wrong length

IF a key or a private key given to the tools is not 32 bytes, a nonce is not 24 bytes, a salt given when sealing or opening a box is not 32 bytes, or the recipient's public key when sealing a box is not 32 bytes, THEN the domain package SHALL refuse, whatever the other inputs are.

#### Scenario: key

- **WHEN** a key of 0, 16, 31 or 33 bytes is given when encrypting or decrypting
- **THEN** it is refused; the same holds when what is to be decrypted is empty bytes or a ciphertext of an unsupported format version

#### Scenario: nonce

- **WHEN** a nonce of 0, 12, 23 or 25 bytes is given when encrypting or sealing a box
- **THEN** it is refused

#### Scenario: private key

- **WHEN** a private key of 0, 31, 33 or 64 bytes is given when signing, computing the two kinds of public key, sealing a box or opening a box
- **THEN** it is refused; the same holds when what is to be opened is empty bytes or a box of an unsupported format version

#### Scenario: salt

- **WHEN** a salt of 0, 16, 31 or 33 bytes is given when sealing or opening a box
- **THEN** it is refused; the same holds when what is to be opened is empty bytes or a box of an unsupported format version

#### Scenario: the recipient's public key

- **WHEN** a recipient's public key of 0, 31 or 33 bytes is given when sealing a box
- **THEN** it is refused

### Requirement: SHARING-16.1 Inputs that are not bytes

IF a key, private key, public key, nonce, content, associated data, context, ciphertext to decrypt or box to open given to the tools is not bytes (not given or `null` counts too), a salt that is given is not bytes, or the key material or the purpose for deriving a key is neither bytes nor a string, THEN the domain package SHALL refuse, whatever the other inputs are.

#### Scenario: the same length, but not bytes

- **WHEN** encrypting, decrypting, signing, computing the two kinds of public key, sealing a box or opening a box, any one input is replaced with something of the same length that is an array of numbers, a `Uint16Array`, a string, or an object with only `length`
- **THEN** each is refused

#### Scenario: not given or null

- **WHEN** encrypting, decrypting, signing, computing the two kinds of public key, sealing a box or opening a box, any one input other than the salt is not given or is `null`, or the salt is `null`
- **THEN** each is refused; so encrypting never produces a ciphertext not bound to associated data, and decrypting never takes associated data that was not given as empty

#### Scenario: the salt is undefined

- **WHEN** the salt is `undefined` when sealing a box, opening a box or deriving a key
- **THEN** it is the same as giving no salt (SHARING-8.1, 9.1, 12.1)

#### Scenario: decrypting and opening a box do not treat it as cannot be decrypted

- **WHEN** the key, the ciphertext or the associated data is an array of numbers when decrypting, or the private key, the sender's public key, the context, the salt or the box is an array of numbers when opening a box, holding the same values as the bytes that can be decrypted in SHARING-2.1 and 9.1
- **THEN** it is refused, rather than reported as one that cannot be decrypted, and no content is returned

#### Scenario: before the format version and empty inputs

- **WHEN** the ciphertext's first byte is `02` while the associated data is an array of numbers, the box's first byte is `02` while the context is an array of numbers, or the box is 0 bytes while the sender's public key is an array of numbers
- **THEN** each is refused

#### Scenario: deriving a key

- **WHEN** the key material or the purpose is an array of numbers, a `Uint16Array`, a number, an object with only `length`, `null`, or not given; or the salt is a string, an array of numbers or `null`
- **THEN** each is refused, and a purpose not given is not taken as an empty purpose; when the key material and the purpose are strings or bytes, SHARING-12.1 applies

### Requirement: SHARING-17.1 The bytes to sign are seven lines of ASCII text

WHEN the bytes to sign are assembled for a request, the domain package SHALL return the ASCII bytes of seven lines of text, with one `0x0a` between lines and none after the last line: in order, `shared-expense/request/v1`, the method, the path, the 64 lowercase hexadecimal characters of the body hash, the device ID, the request time written in decimal (with no sign, no decimal point and no extra 0s), and the request nonce; the body hash given to it is not changed.

#### Scenario: the registration request

- **WHEN** the method is `POST`, the path is `/devices`, the body hash is `6909fde5637134de28fc345ef65c422aeb3133035e2dcf77fd56b044348bf87b`, the device ID is `0f8fad5b-d9cb-469f-a165-70867728950e`, the request time is 1794983520000, and the request nonce is `000102030405060708090a0b0c0d0e0f`
- **THEN** the result is 188 bytes, the ASCII of these seven lines with one `0x0a` between each: `shared-expense/request/v1`, `POST`, `/devices`, `6909fde5637134de28fc345ef65c422aeb3133035e2dcf77fd56b044348bf87b`, `0f8fad5b-d9cb-469f-a165-70867728950e`, `1794983520000`, `000102030405060708090a0b0c0d0e0f`

#### Scenario: a request with no body and with a query

- **WHEN** the method is `GET`, the path is `/example/items?after=41&limit=100`, the body hash is the SHA-256 of 0 bytes, `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`, the device ID and the request time are as above, and the request nonce is `a0a1a2a3a4a5a6a7a8a9aaabacadaeaf`
- **THEN** the second line is `GET`, the third line is the whole of `/example/items?after=41&limit=100`, the fourth line is those 64 characters `e3b0c442…7852b855`, and the last line is this nonce

#### Scenario: the smallest and the largest request time

- **WHEN** the request time is 0, or 9007199254740991
- **THEN** the sixth line is `0`, or `9007199254740991`

#### Scenario: every field is included

- **WHEN** in the first scenario, the method is changed to `PUT`, the path to `/devices?x=1`, one bit of the body hash is changed, the device ID is changed to `7c9e6679-7425-40de-944b-e07fc1f90ae7`, the request time to 1794983520001, or the nonce to `000102030405060708090a0b0c0d0e10`, one at a time
- **THEN** the bytes are different from the first scenario's each time

#### Scenario: each input is a part of a larger block of bytes

- **WHEN** the body hash of the first scenario is a part from the middle of a larger block of bytes
- **THEN** the bytes are the same as the first scenario's

### Requirement: SHARING-18.1 Malformed fields cannot be assembled into the bytes to sign

IF the method is not one or more uppercase English letters, the path is malformed, the body hash is not 32 bytes, the device ID is not a lowercase version 4 UUID, the request time is not an integer between 0 and 9,007,199,254,740,991, or the request nonce is not 32 lowercase hexadecimal characters, THEN the domain package SHALL refuse, so no line has a newline in it, and two different requests cannot be assembled into the same bytes. The form of a path is: text starting with `/`; before the first `?`, only English letters, digits and `-`, `.`, `_`, `~`, `/`, with no two `/` in a row, and no segment separated by `/` being `.` or `..`; when there is a `?`, at least one character after it, and only English letters, digits and `-`, `.`, `_`, `~`, `/`, `%`, `?`, `=`, `&`. Other forms may be rewritten when sent or received, for example spaces, quotes and `..`.

#### Scenario: method

- **WHEN** the method is `get`, `Get`, empty text, `GET ` with one extra space at the end, `G-T`, `GET` and `POST` with a newline between them, or not text
- **THEN** each is refused

#### Scenario: path

- **WHEN** the path is empty text, `devices`, `/a b`, `/a` and `b` with a newline or a tab between them, `/帳本`, or not text
- **THEN** each is refused

#### Scenario: paths that would be rewritten

- **WHEN** the path is `/a//b`, `//a`, `/a/./b`, `/a/../b`, `/a/..`, `/.`, `/a%20b`, `/a%2e%2e/b`, `/a'b`, `/a"b`, `/a<b`, `/a{b}`, `/a|b`, `/a\b`, `/a#b`, `/a+b`, `/a?`, or the query is `?x='1'`, `?x=a b`, `?x=a#b`, `?x=a+b`
- **THEN** each is refused

#### Scenario: paths that can be used

- **WHEN** the path is `/`, `/devices`, `/a/`, `/a.b/c-d_e~f`, `/.well-known/x`, `/a/.../b`, `/a?x=1&y=%E5%B8%B3`, `/a?x=/b/../c?d`
- **THEN** the bytes to sign can be assembled for each, and the third line is exactly that path

#### Scenario: body hash

- **WHEN** the body hash is 0, 31 or 33 bytes, text of 64 hexadecimal characters, an array of 32 numbers, or not given
- **THEN** each is refused

#### Scenario: device ID

- **WHEN** the device ID is the uppercase `0F8FAD5B-D9CB-469F-A165-70867728950E`, the version 1 `0f8fad5b-d9cb-169f-a165-70867728950e`, `0f8fad5b-d9cb-469f-c165-70867728950e` with the wrong variant, `0f8fad5bd9cb469fa16570867728950e` without hyphens, a UUID with one extra newline at the end, `phone-a`, empty text, or not text
- **THEN** each is refused

#### Scenario: request time

- **WHEN** the request time is -1, 1.5, 9007199254740992, a value that is not a number (NaN), infinity, or the text `1794983520000`
- **THEN** each is refused

#### Scenario: request nonce

- **WHEN** the request nonce is 31 or 33 hexadecimal characters, the uppercase `000102030405060708090A0B0C0D0E0F`, has `g` as its last character, has one extra newline at the end, or is 16 bytes instead of text
- **THEN** each is refused

### Requirement: SHARING-19.2 Has no device identity and does not connect to the network before sending a request

The mobile app SHALL have no device identity, and send no network request, before the first time it sends a request, the only exception being reading an invite (SHARING-124.1): the local data has no device ID, and the secure store has no entry the app wrote. Reading the device identity and the clock offset does not create a device identity, and neither does reading an invite.

#### Scenario: bookkeeping on a new phone

- **WHEN** the app is opened on a new phone, a personal expense is added, and then the app is relaunched
- **THEN** the app has sent no network request, the secure store is empty, and this phone has no device identity

#### Scenario: reading the device identity

- **WHEN** the device identity and the clock offset are read on a phone that has no device identity
- **THEN** the read finds that there is no device identity and that the clock offset is 0; no network request is sent, and the secure store is still empty

#### Scenario: opening an invite link

- **WHEN** on a new phone, a well-formed invite link is opened, and after the group's name and members are seen, Join Group is closed
- **THEN** the app sends only the one request that reads the invite, and it carries none of the four fields of a signed request; the secure store is empty, and this phone has no device identity

### Requirement: SHARING-20.1 Creates the device identity the first time a request is sent

WHEN a phone that has no device identity is about to send a request, the mobile app SHALL first create the device identity: the device ID is the one `expo-crypto`'s `randomUUID` gives, and the seed is 32 bytes that `expo-crypto`'s `getRandomValues` or `getRandomBytesAsync` gives, never `expo-crypto`'s `getRandomBytes` or `Math.random`, and the device identity is created in the same way in a runtime without Web Crypto and `Buffer` (for example, Hermes); the seed is stored in an entry in the secure store whose name contains the device ID, set to be readable after the first unlock and to stay on this phone only (`AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`), and reading it needs no user authentication; the device ID is stored in the local data. Neither the seed nor the signing private key is written to the local data. A phone that already has a device identity does not create one again, and when several requests are to be sent at the same time, only one is created.

#### Scenario: a new phone sends a request for the first time

- **WHEN** a phone that has no device identity sends a request
- **THEN** this phone has a device identity, whose device ID is the one `randomUUID` gave; the secure store has exactly one entry, whose name contains this device ID, stored with `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY` and requiring no user authentication; neither `getRandomBytes` nor `Math.random` was used along the way, and the runtime has no Web Crypto and no `Buffer`

#### Scenario: the seed is not in the local data

- **WHEN** the phone has created its device identity and has sent requests
- **THEN** neither the seed nor the signing private key can be found in the local data's files, whether as raw bytes, hexadecimal or Base64

#### Scenario: already has a device identity

- **WHEN** a phone that has a device identity sends two more requests, and after the app is relaunched, sends one more
- **THEN** every request's device ID is the original one, and the secure store still has only that one entry

#### Scenario: sending two requests at the same time

- **WHEN** a phone that has no device identity sends two requests at the same time
- **THEN** the two requests have the same device ID, and the secure store has only one entry

### Requirement: SHARING-21.1 The signing private key is derived from the seed

The mobile app SHALL use a key derived from the seed as the signing private key: the key material is the seed, the purpose is `shared-expense/device/signing/v1`, and no salt is given (SHARING-12.1); what is handed to the API when registering is this private key's public key (SHARING-5.1).

#### Scenario: a known seed

- **WHEN** the seed `expo-crypto` gives is `000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f`, and the phone sends a request for the first time
- **THEN** the public key the registration request carries is `6fd0e31e547724487390b224a27934039e75568c032ed392a162b0537e9217f8`, that is, the public key of the signing private key `bdbb0a00ab23997ad90a4549a3b99cef1eb93f42150a20916a56f85bd31dcf81`

#### Scenario: another seed

- **WHEN** the seed `expo-crypto` gives is some other 32 bytes
- **THEN** the public key the registration request carries is computed from that seed in the same way, and differs from the one above

### Requirement: SHARING-22.1 Registers before sending a request

WHEN the phone is about to send a request, and the API has not yet answered that this device identity is registered, the mobile app SHALL first send the registration request: a `POST` to `/devices`, whose body carries this phone's public key, signed like any other request (SHARING-25.1); only once the API answers that it is registered does the app send the original request, and it records in the local data that it is registered, after which it does not register again, after relaunching the app too.

#### Scenario: sending a request for the first time

- **WHEN** a phone that has no device identity sends a `GET` to `/example/items`
- **THEN** the API receives two requests, in this order: a `POST` to `/devices`, whose body carries this phone's public key; then the `GET` to `/example/items`. The two have the same device ID

#### Scenario: later requests

- **WHEN** a registered phone sends one more request
- **THEN** the API receives only this request, and does not receive the registration request again

#### Scenario: after a relaunch

- **WHEN** the app is relaunched on a registered phone, and the phone sends one more request
- **THEN** the API receives only this request

### Requirement: SHARING-23.1 Keeps the same device identity when registering does not succeed

IF the registration request gets no response, or the API's response is not that it is registered, THEN the mobile app SHALL not send the original request, tell the caller either that it got no response, or that it is not registered together with the API's response, and keep the same device identity: the next time a request is to be sent, the app registers again with the same device ID and public key, and creates no second device identity. Like any other request, the registration request is not sent again by the app on its own (SHARING-26.1).

#### Scenario: no network

- **WHEN** with no network, a phone that has no device identity sends a request, and after the network is back, sends it again
- **THEN** the first time, the caller learns that it got no response, and this phone already has a device identity; the second time, the API receives the registration request and the original request, with the device ID and public key created the first time, and the secure store has only one entry

#### Scenario: the API stored it, but the response did not arrive

- **WHEN** the registration request reaches the API, the response is lost on the way, and later the phone sends the request again
- **THEN** the first time, the caller learns that it got no response, and the original request is not sent; the second time, the phone registers again with the same device ID and public key, the API answers that it is registered, and only then is the original request sent

#### Scenario: the API refuses registration

- **WHEN** the API refuses the registration request with the reason too many registrations
- **THEN** the original request is not sent, and the caller learns that it is not registered and also gets the API's response; this phone's device identity does not change, and the next time a request is sent, the phone registers again with it

#### Scenario: the response is not that it is registered

- **WHEN** the API responds to the registration request with 500 or 404, or with 200 and a body that is not that it is registered
- **THEN** the original request is not sent, and the caller learns that it is not registered and also gets this response; the next time a request is sent, the phone registers again

#### Scenario: trying again after a relaunch

- **WHEN** registering gets no response, the app is relaunched, and one more request is sent
- **THEN** the registration request uses the same device ID and public key

### Requirement: SHARING-24.1 A device identity not stored properly counts as none

IF, while the device identity is being created, the seed cannot be stored in the secure store, or the device ID cannot be stored in the local data, THEN the mobile app SHALL make this sending of a request fail, send no network request, and leave the local data with no device ID: this phone still has no device identity, its authorization has not lapsed, and it creates a device identity anew the next time a request is to be sent. The app never uses an entry in the secure store whose name does not contain the local data's device ID.

#### Scenario: the seed cannot be stored

- **WHEN** a phone that has no device identity sends a request while the secure store cannot be written to
- **THEN** sending the request fails, no network request is sent, and this phone has no device identity; once the secure store recovers, sending again creates the device identity, registers, and sends the request

#### Scenario: the device ID cannot be stored

- **WHEN** a phone that has no device identity sends a request while the local data cannot be written to
- **THEN** sending the request fails, no network request is sent, and this phone has no device identity, and its authorization has not lapsed; once the local data recovers, sending again creates the device identity, registers, and sends the request, and the secure store has only one entry whose name contains this device ID

#### Scenario: an entry left by an earlier installation

- **WHEN** the secure store has an entry left by an earlier installation, holding another device ID and its seed, and the local data has no device ID
- **THEN** this phone has no device identity; the first time a request is sent, a new device ID and seed are created, the public key registered is not computed from the seed left behind, and the entry left behind is not changed

### Requirement: SHARING-25.1 Every request is signed

WHEN the mobile app sends a request to the API, the registration request and a request sent again included, the mobile app SHALL make it a signed request, sent to the API's URL that the caller gives, plus the path: the bytes to sign follow SHARING-17.1, from this request's method, its path, the hash of the body sent, this phone's device ID, the corrected time at the moment of signing, and a new request nonce; the nonce is 16 bytes that `expo-crypto`'s `getRandomValues` or `getRandomBytesAsync` gives, a new one for each send; the signature is the signing private key's signature over these bytes (SHARING-6.1). The same holds in a runtime without Web Crypto and `Buffer` (for example, Hermes). When the method or the path the caller gives is malformed (SHARING-18.1), sending the request fails, no device identity is created, and no network request is sent.

#### Scenario: a GET with no body

- **WHEN** the runtime has no Web Crypto and no `Buffer`, and at T a phone that has a device identity sends a `GET` to `/example/items?after=41&limit=100`, with no body
- **THEN** the API receives a `GET` at `https://api.example.test/example/items?after=41&limit=100`, with no body; it carries this phone's device ID, the request time 1794983520000, a nonce `expo-crypto` gave, and a signature that verifies with Web Crypto's `Ed25519` and this phone's public key, over this method, this path, the body hash of 0 bytes and these three fields

#### Scenario: a POST with a body

- **WHEN** the phone sends a `POST` to `/example/items` whose body is `00ff10`, 1,000 bytes or 262,144 bytes
- **THEN** the body the API receives is the same as the one handed in, and the body hash signed is the SHA-256 of these bytes

#### Scenario: the body is text

- **WHEN** the body the phone sends is the text `{"note":"晚餐 🍜 é"}`
- **THEN** the body the API receives is its UTF-8 encoding, and the body hash signed is the SHA-256 of these bytes

#### Scenario: a different nonce each time

- **WHEN** the phone sends five identical requests in a row
- **THEN** the nonces of the five requests all differ, the registration request's differs from them too, and every one of them was given by `expo-crypto`

#### Scenario: the time at the moment of signing

- **WHEN** the phone sends a request at T, and sends one more at T+90,000
- **THEN** the request times of the two requests are 1794983520000 and 1794983610000 respectively

#### Scenario: a malformed method or path

- **WHEN** a phone that has no device identity, or a registered phone, sends a request whose method is `get`, or one whose path is `example/items`, `/a b`, `/a'b`, `/a//b`, `/a/../b` or `/a?`
- **THEN** sending the request fails, and no network request is sent; a phone that had no device identity still has none

### Requirement: SHARING-26.1 A request's result is handed to the caller as it is

WHEN a request the mobile app sent has a result, the mobile app SHALL hand the result to the caller as it is, and not send the request again on its own: when the API responded, it hands over the response's status code and body, whatever the status code is and whether or not it is a refusal; when the request got no response, it tells the caller that it got no response. A request is sent again only in the cases of SHARING-27.2 and 28.1. A request the caller hands in again itself after getting the result (as syncing does when a chunk of a snapshot gets a response whose status code is from 500 to 599, sync's SYNC-377.1) is another request, and each such request follows this requirement and SHARING-27.2 and 28.1.

#### Scenario: the API responds

- **WHEN** the API responds to one request with the status code 200 and the body `{"items":[]}`, to another with 404 and `not found`, and to the third with 500 and an empty body
- **THEN** the caller gets these three status codes and bodies, each for its own request, and the API receives each request only once

#### Scenario: the body is not text

- **WHEN** the body of the API's response is the 6 bytes `00ff80fe0a0d`
- **THEN** the caller gets exactly the same 6 bytes

#### Scenario: the API refuses with the reason signature or replayed

- **WHEN** the API refuses a request with the reason signature, or with the reason replayed
- **THEN** the caller gets this refusal's status code and body, and the API receives this request only once

#### Scenario: the API refuses with the reason too large

- **WHEN** the API refuses a request with the reason too large (SHARING-48.2)
- **THEN** the caller gets this refusal's status code 413 and its body, the API receives this request only once, and the phone neither splits it into smaller ones nor sends it again

#### Scenario: no response

- **WHEN** with no network, a registered phone sends a request
- **THEN** the caller learns that it got no response, and the phone tried only once

### Requirement: SHARING-27.2 Corrects to the API's time when the clock is off, then sends again

IF the API refuses a request the phone sends, with the reason clock, and the response carries the API's time, THEN the mobile app SHALL change the clock offset to the API's time minus the phone's clock at that moment, store it in the local data, then sign the request again with the corrected time and a new request nonce and send it again: when the caller has also handed over a body to send after the correction, the mobile app asks the caller for it only after storing the clock offset, and only once, and the retry carries the body the caller gives at that moment, and what is signed is that body's hash too; when the caller has not, the retry's body is the same as the first time's. All later requests are signed with the corrected time, after relaunching the app too. One request is sent again for the clock only once: when the retry is again refused with the reason clock, the mobile app changes the clock offset all the same, then hands that response to the caller. The registration request follows this rule too, and when it is refused, no body is asked of the caller. When the API's time in the response is not an integer between 0 and 9,007,199,254,740,991, the mobile app does not change the clock offset, does not send again, and asks the caller for no body. When the caller fails as it is asked for the body, sending a request fails, and the request is not sent again.

#### Scenario: the phone is an hour behind

- **WHEN** the phone's clock is T, the API's time is T+3,600,000, and a registered phone sends a request
- **THEN** the API first receives the request with request time T and refuses it with the reason clock, then receives the same request with request time T+3,600,000 and a different nonce; the caller gets the second response, and the clock offset is 3,600,000

#### Scenario: the phone is an hour ahead

- **WHEN** the phone's clock is T, the API's time is T-3,600,000, and a registered phone sends a request
- **THEN** the second time, the request time is T-3,600,000, and the clock offset is -3,600,000

#### Scenario: later requests

- **WHEN** the clock offset is 3,600,000, and the phone sends another request when its clock reaches T+60,000
- **THEN** the API receives it only once, with request time T+3,660,000

#### Scenario: the very first request is off

- **WHEN** a phone that has no device identity is an hour behind the API and sends a request
- **THEN** the API receives, in this order: the refused registration, the registration with a corrected request time, and the original request with a corrected request time; the caller gets the original request's response

#### Scenario: the retry is refused too

- **WHEN** the time in the API's first response is T+3,600,000, the retry is again refused with the reason clock, and the time in this response is T+7,200,000
- **THEN** the API receives this request only two times, the caller gets the second refusal, and the clock offset is 7,200,000

#### Scenario: the clock is later set right

- **WHEN** a phone whose clock offset is 3,600,000 sets its clock to the same as the API's time, then sends another request
- **THEN** the first time, the request time is an hour later than the API's time, and the request is refused; the retry passes, and the clock offset becomes 0

#### Scenario: the response does not carry a valid time

- **WHEN** the API refuses with the reason clock, and the API's time in the response is missing, is the text `soon`, is -1 or is 1.5
- **THEN** the phone does not send again, the clock offset is unchanged, and the caller gets this response

#### Scenario: after a relaunch

- **WHEN** a phone whose clock offset is 3,600,000 relaunches the app, and sends a request when the phone's clock is T
- **THEN** the clock offset read is still 3,600,000, and the request time is T+3,600,000

#### Scenario: a different body after the correction

- **WHEN** the phone's clock is T and the API's time is T+3,600,000; a registered phone sends a `POST` to `/example/items` with the body `first`, and also hands over a body to send after the correction, which gives `second`
- **THEN** the API first receives the request with the body `first` and refuses it with the reason clock, then receives the request with the body `second` and request time T+3,600,000, the signed body hash being the SHA-256 of `second`; when the phone asks the caller for the body, the clock offset read is already 3,600,000, and the phone asks only once; the caller gets the second response

#### Scenario: no body is asked for when there is no refusal

- **WHEN** the phone's clock is the same as the API's time, and the phone sends a `POST` with the body `first` and also hands over a body to send after the correction
- **THEN** the API receives only the request with the body `first`, and the phone does not ask the caller for a body

#### Scenario: no body is asked for again when the retry is refused too

- **WHEN** the retry is again refused with the reason clock
- **THEN** the phone has asked the caller for a body only once, and the API receives this request only two times

#### Scenario: a retry after too many requests keeps the body

- **WHEN** the API refuses a `POST` whose body is `first` with the reason too many requests, saying to wait 0 milliseconds, and the caller has also handed over a body to send after the correction
- **THEN** the retry's body is still `first`, and the phone does not ask the caller for a body

#### Scenario: no body is asked for when the registration is refused

- **WHEN** a phone that has no device identity is an hour behind the API, sends a `POST` with the body `first`, and also hands over a body to send after the correction
- **THEN** when the registration request is refused and when it is sent again after the correction, the phone does not ask the caller for a body; the original request is sent only once, with the body `first`

#### Scenario: asking for the body fails

- **WHEN** the API refuses with the reason clock, and the caller fails when the phone asks it for the body after the correction
- **THEN** sending a request fails, and the API receives this request only once; the clock offset has already been changed

### Requirement: SHARING-28.1 Waits the time the API says when there are too many requests, then sends again

IF the API refuses a request the phone sends, with the reason too many requests, and the number of milliseconds to wait that the response gives is an integer between 0 and 60,000, THEN the mobile app SHALL wait that long, then sign the request again with the corrected time at that moment and a new request nonce and send it again; while it waits, it does not send this request. One request waits like this only once: when the retry is again refused with the reason too many requests, the mobile app hands that response to the caller. The registration request follows this rule too. When what the response gives is not such an integer, the mobile app neither waits nor sends again.

#### Scenario: waiting 30 seconds

- **WHEN** at T the API refuses a request with the reason too many requests, saying to wait 30,000 milliseconds
- **THEN** by T+29,999 the API has not received this request again; it receives it at T+30,000, with request time T+30,000 and a different nonce; the caller gets this time's response

#### Scenario: waiting 0 milliseconds

- **WHEN** the API says to wait 0 milliseconds
- **THEN** the phone sends again right away

#### Scenario: the retry is refused too

- **WHEN** the retry is again refused with the reason too many requests, saying to wait 10,000 milliseconds
- **THEN** the phone does not wait again, the API receives this request only two times, and the caller gets the second refusal

#### Scenario: the registration request

- **WHEN** a phone that has no device identity sends a request, and the registration request is refused with the reason too many requests, saying to wait 5,000 milliseconds
- **THEN** the phone waits 5,000 milliseconds, then registers; the API answers that it is registered, and only then is the original request sent

#### Scenario: an invalid time to wait

- **WHEN** the API refuses with the reason too many requests, and the number of milliseconds to wait in the response is missing, is 60,001, -1, 1.5 or the text `30000`
- **THEN** the phone neither waits nor sends again, and the caller gets this response

### Requirement: SHARING-29.1 Authorization has lapsed when no seed can be read

IF the local data has a device ID, and the secure store has no seed for it (for example, when a backup is restored to another phone) or that entry's content is not a seed, THEN the mobile app SHALL treat this phone as one whose authorization has lapsed: reading the device identity gives lapsed authorization and this device ID; when a request is to be sent, the mobile app does not send it, tells the caller that authorization has lapsed, makes no network request, creates no new device identity, and leaves the local data and the secure store unchanged; the app opens as usual, and personal expenses are recorded as usual.

#### Scenario: a backup restored to another phone

- **WHEN** a registered phone's local data is copied to another phone, whose secure store is empty
- **THEN** reading the device identity on that phone gives lapsed authorization, and the device ID is the original one

#### Scenario: sending a request

- **WHEN** a phone whose authorization has lapsed sends a request
- **THEN** the caller learns that authorization has lapsed; no network request is made, no device ID or seed is asked of `expo-crypto`, the secure store is still empty, and the local data is unchanged

#### Scenario: opening the app and recording personal expenses

- **WHEN** on a phone whose authorization has lapsed, the app is opened and a personal expense Coffee run 8.75 is added
- **THEN** the app opens on the Expenses tab, the expense list has Coffee run, and it is stored in the local data; the app makes no network request, and this phone's authorization has still lapsed

#### Scenario: the secure store has only another device ID's entry

- **WHEN** the device ID in the local data has no entry in the secure store, and the secure store has only another device ID's entry
- **THEN** this phone's authorization has lapsed, and that entry is neither used nor changed

#### Scenario: the entry's content is not a seed

- **WHEN** the content of this device ID's entry in the secure store is replaced with empty text, or with the text `not a seed`
- **THEN** this phone's authorization has lapsed, and sending a request makes no network request

### Requirement: SHARING-30.1 A secure store that cannot be read for the moment is not lapsed authorization

IF the secure store reports an error when it is read, not that there is no such entry (for example, when the phone has not been unlocked since it restarted), THEN the mobile app SHALL not treat this phone as one whose authorization has lapsed: this reading of the device identity or this sending of a request fails, makes no network request, creates no new device identity, and leaves the local data and the secure store unchanged; once the secure store can be read later, requests are sent as usual with the same device identity.

#### Scenario: not unlocked yet

- **WHEN** a registered phone gets an error when reading the secure store, and at that time it reads the device identity and also sends a request
- **THEN** the two both fail, and neither learns that authorization has lapsed; no network request is made, no device ID or seed is asked of `expo-crypto`, and the local data and the secure store are unchanged

#### Scenario: it can be read later

- **WHEN** after the secure store recovers, the phone sends another request
- **THEN** the API receives only this request, the device ID is the original one, and the signature verifies with the original public key

### Requirement: SHARING-31.2 Except for public routes, a request is handed to its route only after it passes the checks

The API SHALL hand to the routes only signed requests that pass the checks, except for public routes: the checks are, in order, the fields (SHARING-32.1), too large (SHARING-48.2), the device and the signature (SHARING-33.1, 34.2), the clock (SHARING-35.1), replayed (SHARING-36.1) and too many requests (SHARING-37.1), and the first one not passed decides the reason for the refusal. The registration request has three more points: right after too large, its body is checked (SHARING-39.1, 47.1); in the device and signature check, the signature is verified with the public key in the body, and the device ID must not have been registered with another public key (SHARING-38.1, 40.1); after too many requests, too many registrations is checked last (SHARING-41.1). A request whose path has no route must pass the checks too, and only once it passes does the API answer not found.

#### Scenario: unsigned requests

- **WHEN** requests without the four fields go to `POST /devices`, `GET /no-such-route` or `GET /`
- **THEN** each is refused, with the reason signature; `GET /no-such-route` does not get not found

#### Scenario: passes the checks, with no route

- **WHEN** Taylor's phone sends a signed `GET /no-such-route`
- **THEN** the API answers not found (404), not a refusal

#### Scenario: public routes

- **WHEN** unsigned requests go to `GET /health`, `HEAD /health`, `POST /health` and `GET /health/more`
- **THEN** the API answers `GET /health` as usual (200); the other three are not public routes and are refused, with the reason signature

#### Scenario: verification files and the download page

- **WHEN** unsigned requests go to `GET /.well-known/apple-app-site-association`, `GET /.well-known/assetlinks.json`, `GET /i/a` and `HEAD /i/a`, and to `POST /i/a`, `GET /i/a/b`, `GET /.well-known/other` and `POST /.well-known/assetlinks.json`
- **THEN** the first four are public routes (SHARING-60.3 to 62.1, 76.1), and the API answers them as usual (200); the last four are not, and are refused, with the reason signature

#### Scenario: the first check not passed decides the reason

- **WHEN** Taylor's phone sends three requests: one with one bit of its signature changed and its request time also an hour early; one with a correct signature and its request time an hour early; one with a correct signature and request time, whose nonce was used by an earlier request of the phone's that passed the checks, and the phone already has 60 requests that passed the checks in this minute
- **THEN** the reasons for the refusals are signature, clock and replayed, respectively

#### Scenario: too large comes after the fields and before the other checks

- **WHEN** eight requests all have a declared body length of 1,048,577 bytes. Three were signed by Taylor's phone; when sent, one lacks the signature field, one has the device ID written in uppercase, and one has the nonce written in uppercase. The other five have all four fields well-formed: three were signed by Taylor's phone, one with one bit of its signature changed and its request time also an hour early, one with a correct signature and its request time an hour early, and one going to `/no-such-route//x`; two were signed by Casey's phone, which is not registered yet, one going to `/no-such-route`, and one a registration request whose body is not JSON. All eight send only their headers, and not one byte of body
- **THEN** the first three are refused with the reason signature, and the last five all with the reason too large

#### Scenario: without a declared body length, the order is the same

- **WHEN** the last five requests above instead declare no body length, and each sends 1,048,577 bytes in chunks, then sends nothing more and does not end
- **THEN** all five are refused with the reason too large

#### Scenario: the order for the registration request

- **WHEN** Casey's phone, not registered yet, sends four registration requests: one whose body is `{}` and which also lacks the signature field; one whose body is `{}`, whose signature is 128 `0` characters, and whose request time is also an hour early; one that carries Taylor's device ID, whose body is Casey's public key, signed with Casey's signing private key, with its request time an hour early; one whose body and signature are correct, with its request time an hour early, and whose IP has already registered 30 new devices
- **THEN** the reasons for the refusals are signature, invalid body, signature and clock, respectively; only when the last one is sent again with its request time fixed is the reason too many registrations

### Requirement: SHARING-32.1 The signature fields are incomplete or malformed

IF a request lacks one of the fields device ID, request time, request nonce or signature, or one of them is malformed, THEN the API SHALL refuse it, with the reason signature. The device ID and the request nonce are written as SHARING-18.1 says; the request time is the decimal form of an integer between 0 and 9,007,199,254,740,991, with no sign, decimal point, spaces or extra 0s; the signature is 128 lowercase hexadecimal characters.

#### Scenario: one field missing

- **WHEN** a `GET /no-such-route` signed by Taylor's phone is sent without the device ID, the request time, the nonce or the signature, one missing at a time
- **THEN** each is refused, with the reason signature

#### Scenario: malformed

- **WHEN** the same signed request is sent with the device ID written in uppercase; with the request time written as `01794983520000`, `1794983520000.0`, `+1794983520000`, `1.79498352e12` or `17949835 20000`, with a space in the middle; with the nonce written in uppercase; or with the signature written in uppercase, one character short, or in Base64
- **THEN** each is refused, with the reason signature; the one sent as it is passes the checks

### Requirement: SHARING-33.1 A device that has not registered

IF a signed request is not the registration request, and its device ID has not been registered, THEN the API SHALL refuse it, with the reason signature.

#### Scenario: not registered yet

- **WHEN** Casey's phone, not registered yet, signs `GET /no-such-route` with its own signing private key and sends it
- **THEN** it is refused, with the reason signature; after Casey's phone registers, another such request it sends passes the checks

### Requirement: SHARING-34.2 The signature does not match the request received

IF a request's signature is not the signature of the request received under the public key this device registered, THEN the API SHALL refuse it, with the reason signature: the bytes to sign follow SHARING-17.1, with the method and path received, the hash of the body received, and the device ID, request time and nonce the request carries; the signature is verified with Web Crypto's `Ed25519`. The body received for a `GET` or `HEAD` request is 0 bytes (SHARING-51.1), whatever HTTP body it carries, so the hash used is that of 0 bytes. A request whose method or path received is malformed, from which the bytes to sign cannot be assembled (SHARING-18.1), is also refused with the reason signature. The registration request is verified with the public key in its body (SHARING-38.1, 40.1).

#### Scenario: not altered

- **WHEN** Taylor's phone sends a signed `POST /no-such-route?after=41` whose body is the UTF-8 encoding of `{"note":"晚餐"}`
- **THEN** it passes the checks

#### Scenario: the method, path or query altered

- **WHEN** the same signed request is sent with the method changed to `PUT`; with the path changed to `/no-such-route2`; or with the query changed to `?after=42`, removed, or with `&limit=1` added
- **THEN** each is refused, with the reason signature

#### Scenario: the body altered

- **WHEN** the same signed request is sent with one byte of its body changed, one byte added at the end, the last byte missing, or no body
- **THEN** each is refused, with the reason signature

#### Scenario: the fields altered

- **WHEN** the same signed request is sent with its request time plus 1, its nonce replaced by another, or one bit of its signature changed
- **THEN** each is refused, with the reason signature

#### Scenario: a malformed path

- **WHEN** a request from Taylor's phone goes to `/no-such-route/it's`, `/no-such-route//x`, `/no-such-route/a%20b` or `/no-such-route?x=a+b`; the path signed is exactly this one, and the API receives this one too
- **THEN** each is refused, with the reason signature

#### Scenario: another device's signature

- **WHEN** Casey's phone is registered too. One request carries Taylor's device ID but was signed with Casey's signing private key; the other is a request Taylor signed, sent with the device ID changed to Casey's
- **THEN** each is refused, with the reason signature

### Requirement: SHARING-35.1 The request time is more than 5 minutes from the API's time

IF the request time of a request whose signature matches is more than 300,000 milliseconds before or after the API's time, THEN the API SHALL refuse it with the reason clock, and carry the API's time in the response.

#### Scenario: exactly 5 minutes

- **WHEN** the API's time is T, and Taylor's phone sends a request whose request time is T-300,000 and a request whose request time is T+300,000
- **THEN** each of them passes the checks

#### Scenario: more than 5 minutes

- **WHEN** the API's time is T, and Taylor's phone sends requests whose request times are T-300,001, T+300,001, T-3,600,000 and 0
- **THEN** each is refused with the reason clock, and the API's time the response carries is 1794983520000

### Requirement: SHARING-36.1 A replayed request

IF a request from this device that passed the checks before used the same request nonce, and that request's request time is still within 300,000 milliseconds of the API's time, THEN the API SHALL refuse it with the reason replayed. So when a request is sent again as it is, it is always refused: either with the reason replayed or with the reason clock. Of several identical copies of a request that arrive together, only one passes the checks.

#### Scenario: sent again as it is

- **WHEN** after a request from Taylor's phone passes the checks, the same request is sent again as it is
- **THEN** it is refused the second time, with the reason replayed

#### Scenario: another request with the same nonce

- **WHEN** Taylor's phone signs a new request whose path and request time are different, with the nonce that a request that passed the checks used
- **THEN** it is refused with the reason replayed

#### Scenario: another device uses the same nonce

- **WHEN** after Casey's phone registers, it signs a request with a nonce that Taylor's phone has used
- **THEN** it passes the checks

#### Scenario: arriving together

- **WHEN** five copies of the same signed request arrive together
- **THEN** only one passes the checks, and the other four are refused with the reason replayed

#### Scenario: sent again as it is after 5 minutes

- **WHEN** a request whose request time is T passes the checks at T, and is sent again as it is when the API's time reaches T+300,001
- **THEN** it is refused with the reason clock

#### Scenario: a refused request does not use up the nonce

- **WHEN** at the API's time T, a request whose request time is T+600,000 is refused with the reason clock; at the API's time T+480,000, the same request is sent again as it is
- **THEN** it passes the checks the second time

### Requirement: SHARING-37.1 At most 60 requests in one minute from one device

IF 60 requests of a device have already passed the checks fewer than 60,000 milliseconds ago by the API's time, THEN the API SHALL refuse its next request with the reason too many requests, and carry in the response the number of milliseconds to wait: how long until the earliest of those 60 is 60,000 milliseconds old. No request that did not pass the checks counts among the 60; of registration requests, requests whose path has no route, and requests that the route itself refuses only after they pass the checks (SYNC-60.3), every one that passes the checks counts. The same holds for requests that arrive together: no more than 60 of them pass the checks.

#### Scenario: the 61st

- **WHEN** starting at T, Taylor's phone sends a request every 500 milliseconds, 60 in all, the last one at T+29,500, and all of them pass the checks; at T+30,000 it sends one more
- **THEN** this one is refused with the reason too many requests, saying to wait 30,000 milliseconds

#### Scenario: after the wait

- **WHEN** it then sends one at T+59,999 and two at T+60,000
- **THEN** the one at T+59,999 is refused, saying to wait 1 millisecond; the first one at T+60,000 passes the checks, and the second is refused, saying to wait 500 milliseconds

#### Scenario: two devices are counted separately

- **WHEN** 60 requests from Taylor's phone have already passed the checks at T, and Casey's phone sends a request at T
- **THEN** Casey's request passes the checks

#### Scenario: refused requests do not count

- **WHEN** at T, 100 requests carrying Taylor's device ID with a wrong signature are refused, and after that Taylor's phone sends 60 requests at T
- **THEN** all 60 pass the checks

#### Scenario: registration requests and requests with no route count too

- **WHEN** Casey's phone registers at T, registers again 29 times, and then sends 30 `GET /no-such-route`, all of which pass the checks; at T it sends one more
- **THEN** this one is refused with the reason too many requests

#### Scenario: arriving together

- **WHEN** 80 requests from Taylor's phone arrive together
- **THEN** exactly 60 pass the checks, and 20 are refused with the reason too many requests

### Requirement: SHARING-38.1 Registering stores the device ID and the public key

WHEN a `POST` to `/devices` is a signed request whose body is an Ed25519 public key, whose signature verifies with this public key (SHARING-34.2), and which also passes the rest of the checks, the API SHALL store this device ID and this public key, and answer that it is registered; from then on, this device's requests are all verified with this public key. When this device ID has already been registered with the same public key, it only answers that it is registered, and stores no additional device; the same holds when several registrations of the same device with the same public key arrive together: each one is answered that it is registered, only one device is stored, and only one new device is counted (SHARING-41.1).

#### Scenario: a new device

- **WHEN** Casey's phone, not registered yet, sends the registration request with its public key as the body, signed with its signing private key
- **THEN** the API answers that it is registered (200); after that, a `GET /no-such-route` that Casey's phone signs passes the checks

#### Scenario: without the matching private key

- **WHEN** the registration request's body is Casey's public key, but the signature is made with Taylor's signing private key, or the signature is 128 `0` characters
- **THEN** it is refused with the reason signature, and Casey's device ID is not registered

#### Scenario: the same device registers again

- **WHEN** after Casey's phone is registered, it sends the registration request again with the same device ID and public key
- **THEN** the API answers that it is registered, and the database still holds only one device of Casey's

#### Scenario: registrations of the same device arrive together

- **WHEN** Casey's phone is not registered yet, and five registration requests from it, each with a different nonce, arrive together
- **THEN** all five get the answer that it is registered, and the database has stored Casey's public key only once; this IP can then still register 29 new devices, and only one more after those is refused

### Requirement: SHARING-39.1 The registration request's body is invalid

IF the four fields of a registration request are all well-formed, but its body is not exactly one Ed25519 public key, THEN the API SHALL refuse it with the reason invalid body.

#### Scenario: invalid body

- **WHEN** Casey's phone sends registration requests whose body is empty, the text `hello` that is not JSON, an array, or `{}` without the public key, or whose public key is 31 or 33 bytes, uppercase hexadecimal, or Base64, each signed with Casey's signing private key over the request as sent
- **THEN** each is refused with the reason invalid body, and Casey's device ID is not registered

#### Scenario: carrying something more

- **WHEN** the registration request's body carries, besides Casey's public key, also a name "Casey"
- **THEN** it is refused with the reason invalid body

### Requirement: SHARING-40.1 The device ID already belongs to another public key

IF a registration request's device ID has already been registered with another public key, THEN the API SHALL refuse it with the reason signature, and the public key registered before does not change.

#### Scenario: another private key registers the same device ID

- **WHEN** a registration request carries Taylor's device ID, with Casey's public key as the body, signed with Casey's signing private key
- **THEN** it is refused with the reason signature; requests signed with the original signing private key of Taylor's phone pass the checks as before, and requests signed with Casey's signing private key that carry Taylor's device ID are still refused

#### Scenario: the original private key tries to change the public key

- **WHEN** a registration request carries Taylor's device ID, with Casey's public key as the body, signed with Taylor's signing private key
- **THEN** it is refused with the reason signature, and the public key Taylor registered does not change

#### Scenario: two public keys register the same device ID at the same time

- **WHEN** two phones send the registration request at the same time with the same device ID that is not registered yet, each with its own public key and signing private key
- **THEN** only one is registered; the other is refused with the reason signature, and its public key is not stored; after that, only requests signed by the one registered pass the checks

### Requirement: SHARING-41.1 The same IP registers at most 30 new devices in one hour

IF 30 new devices have already registered from the same IP fewer than 3,600,000 milliseconds ago by the API's time, THEN the API SHALL refuse further registrations of new devices from this IP with the reason too many registrations. A device already registered that registers again (SHARING-38.1) does not count as new, and is not refused because of this limit; refused registrations do not count. The same holds for registrations that arrive together: no more than 30 new devices are registered within 3,600,000 milliseconds. IPv6 addresses whose first 64 bits are the same count as the same IP; an IPv4 address written as IPv6 (`::ffff:203.0.113.7`) counts as that IPv4 address.

#### Scenario: the 31st

- **WHEN** `198.51.100.20` registers 30 new devices at T, and registers one more at T+1,000
- **THEN** the first 30 are all registered; the 31st is refused with the reason too many registrations, and its device ID is not registered

#### Scenario: another IP

- **WHEN** at that same time, `198.51.100.21` registers a new device
- **THEN** it is registered

#### Scenario: after one hour

- **WHEN** `198.51.100.20` registers a new device at T+3,599,999, and registers again at T+3,600,000
- **THEN** the one at T+3,599,999 is refused; the one at T+3,600,000 is registered

#### Scenario: a device already registered

- **WHEN** `198.51.100.20` has already registered 30, and one of them registers again at T+1,000 with the same public key
- **THEN** the API answers that it is registered

#### Scenario: refused registrations do not count

- **WHEN** `198.51.100.20` sends 40 registration requests with a wrong signature at T, and after that registers 30 new devices at T
- **THEN** all 30 are registered

#### Scenario: arriving together

- **WHEN** the registrations of 40 new devices from `198.51.100.20` arrive together
- **THEN** exactly 30 are registered; the other 10 are refused with the reason too many registrations, and none of those 10 device IDs is registered

#### Scenario: IPv6

- **WHEN** `2001:db8:1:2::1` registers 30 new devices, then `2001:0db8:0001:0002:ffff:ffff:ffff:ffff` and `2001:db8:1:3::1` each register one
- **THEN** the former has the same first 64 bits as `2001:db8:1:2::1` and is refused; the latter is registered

#### Scenario: an IPv4 address written as IPv6

- **WHEN** `198.51.100.20` registers 30 new devices, then `::ffff:198.51.100.20` and `::ffff:198.51.100.21` each register one
- **THEN** the former is refused, and the latter is registered

#### Scenario: the address a request states for itself does not count

- **WHEN** the API runs on Node with no other source of the IP set, 30 new devices register from the same machine, and the request of the 31st carries `X-Forwarded-For: 198.51.100.99` and `CF-Connecting-IP: 198.51.100.99`
- **THEN** the 31st is refused with the reason too many registrations

### Requirement: SHARING-42.2 About a phone, the API stores only the device ID and the public key, not the IP

The API SHALL, for registering and the checks, store about a phone only its device ID and public key, and what the checks need: the nonces and times of its requests that passed the checks, the keyed hash of its IP when it registered, and its group creation records, that is, the API's time when the API recorded a group it created, without the group ID (sync's SYNC-378.1); the IP itself, an unkeyed hash of the IP and the other headers of its requests are not stored. What it has in groups follows SYNC-61.6 separately.

#### Scenario: the database after registering

- **WHEN** Casey's phone registers from `203.0.113.7` and then sends a `GET /no-such-route`, each of the two requests carrying `User-Agent: CaseysPhone/1.0`
- **THEN** the database holds Casey's device ID and public key; `203.0.113.7` cannot be found in it, nor its SHA-256, SHA-1 or MD5, whether as raw bytes, hexadecimal or Base64, nor `CaseysPhone`

#### Scenario: IPv6

- **WHEN** Casey's phone registers from `2001:db8:1:2::1`
- **THEN** `2001:db8:1:2::1`, `2001:db8:1:2` and their SHA-256 cannot be found in the database, whether as raw bytes, hexadecimal or Base64

#### Scenario: the group creation record carries no group ID

- **WHEN** after registering, Casey's phone creates the Tokyo of sync's API scenarios, then leaves Tokyo; it is Tokyo's only member phone, so Tokyo is deleted (SHARING-255.1); next it creates four new groups, and then one more
- **THEN** after leaving, Tokyo's group ID cannot be found in the database, whether as text or as its 16 bytes; the four new groups are all created, and the last one is refused with the reason too many groups (SYNC-378.1): the record of creating Tokyo still counts

### Requirement: SHARING-43.1 (manual) Android's backups and device-to-device transfers do not take the seed along

WHEN Android's Auto Backup or device-to-device transfer moves the app's data to another installation, the mobile app SHALL let the local data be carried over as usual and the entries in the secure store not be carried over, so after the restore the phone's authorization has lapsed (SHARING-29.1).

#### Scenario: restored to another phone

- **WHEN** an Android phone that has a device identity and has recorded expenses makes a backup, the app is installed on another Android phone, and this backup is restored
- **THEN** the expenses and groups are all on the other phone, and that phone's authorization has lapsed

#### Scenario: uninstalled and installed again

- **WHEN** the same Android phone uninstalls the app, then installs it again and restores from the backup
- **THEN** the expenses and groups are all there, and this phone's authorization has lapsed

### Requirement: SHARING-44.1 Registers no new device when there is no IP hash key or the IP cannot be obtained

IF the API has no IP hash key, or the key is empty, or the IP the registration request comes from cannot be obtained, THEN the API SHALL register no new device: to a new device's registration request that passes the other checks, it answers that the API itself failed (status code 500), and the database is unchanged. Devices already registered are not affected: their requests and their registering again go on as usual.

#### Scenario: no key

- **WHEN** the API has not been given the IP hash key, or what it was given is empty text, and Casey's phone sends the registration request
- **THEN** the API answers 500, Casey's device ID is not registered, and the database is unchanged

#### Scenario: the IP cannot be obtained

- **WHEN** the request source the API gets is empty text, or `unknown`, which is not an IP address, and Casey's phone sends the registration request
- **THEN** the API answers 500, Casey's device ID is not registered, and the database is unchanged

#### Scenario: a device already registered

- **WHEN** after Taylor's phone is registered, the request source the API gets becomes `unknown`, and Taylor's phone sends a request, then registers again with the same public key
- **THEN** the request passes the checks, and registering again also gets the answer that it is registered

### Requirement: SHARING-45.1 GET and HEAD requests that carry a body are not sent

IF the request the caller wants to send has the method `GET` or `HEAD` but carries a body that is not empty, THEN the mobile app SHALL make sending the request fail, creating no device identity and making no network request at all. `fetch` does not send a `GET` or `HEAD` with a body; were it sent anyway, the caller would only learn that it got no response, and would take it for a network problem. A body of 0 bytes or empty text counts as no body, and the request is sent as usual.

#### Scenario: with a body

- **WHEN** a phone that has no device identity, or a registered phone, sends a `GET` with the 3 bytes `00ff10` or the text `{}`, or a `HEAD` with 1 byte or the text `x`
- **THEN** sending the request fails, and no network request is made; the phone that has no device identity still has no device identity

#### Scenario: an empty body

- **WHEN** a registered phone sends a `GET` or `HEAD`, and the body handed to it is 0 bytes, or empty text
- **THEN** the request is sent as usual, with no body, and the signed body hash is the SHA-256 of 0 bytes

### Requirement: SHARING-46.1 Importing an export file replaces the device identity's record with the file's

WHEN the user imports an export file (BACKUP-13.3), the mobile app SHALL replace this phone's device ID, registered flag and clock offset with the export file's, like the rest of the local data, and when the export file has none of them, the phone has none of them; the entries in the secure store are left untouched, and no network request at all is made during the process. The export file carries these three of the phone that exported it (BACKUP-3.1), and carries neither the seed nor the signing private key. So after the import: if the export file's device ID has a seed in this phone's secure store, this phone has a device identity; if not, its authorization has lapsed (SHARING-29.1); if the export file has no device ID, the phone has no device identity, and a new one is created the next time a request is sent (SHARING-20.1). This phone's original seed stays in the secure store and is no longer used (SHARING-24.1).

#### Scenario: the export file's contents

- **WHEN** a registered phone taps "Export Data"
- **THEN** the export file has its device ID; its seed and signing private key cannot be found in the export file's bytes, whether as raw bytes, hexadecimal or Base64

#### Scenario: importing another phone's export file

- **WHEN** Taylor's phone and Casey's phone are each registered, each with its own secure store, and Taylor's phone's export file is imported on Casey's phone
- **THEN** Casey's phone's authorization has lapsed, and its device ID is Taylor's phone's; Casey's phone's secure store still holds only its original entry, which has not been changed; no network request is made during the import, and sending a request afterwards learns that authorization has lapsed, also without making a network request

#### Scenario: importing an export file without a device identity

- **WHEN** a registered phone imports the export file of a phone that has no device identity, then sends a request
- **THEN** after the import this phone has no device identity; when the request is sent, a new device ID and seed are created and registered, the public key differs from the original one, and the original entry in the secure store is still there, not changed

#### Scenario: importing the phone's own earlier export file

- **WHEN** a registered phone whose clock offset is 3,600,000 exports, then its clock offset is corrected to 0, and then it imports the export file it just made
- **THEN** this phone has a device identity, and its device ID is unchanged; the clock offset goes back to 3,600,000; if the API's time is still an hour ahead of the phone's clock, the next request is sent right away and passes, without registering first

### Requirement: SHARING-47.1 A low-order Ed25519 public key cannot be registered

IF the public key in the registration request's body is a low-order point of Ed25519, THEN the API SHALL refuse it, with the reason invalid body, whether or not the runtime the API runs in accepts such public keys when verifying signatures. A low-order point has no corresponding private key, yet has signatures that verify without a private key, so anyone could impersonate a device ID registered with one. There are eight low-order points; together with their non-canonical forms, they are the seven forms listed below, and the seven others made by setting the highest bit of the last byte of these seven to 1.

#### Scenario: fourteen forms

- **WHEN** Casey's phone sends the registration request, and the public key in its body is `0000000000000000000000000000000000000000000000000000000000000000`, `0100000000000000000000000000000000000000000000000000000000000000`, `26e8958fc2b227b045c3f489f2ef98f0d5dfac05d3c63339b13802886d53fc05`, `c7176a703d4dd84fba3c0b760d10670f2a2053fa2c39ccc64ec7fd7792ac037a`, `ecffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff7f`, `edffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff7f` or `eeffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff7f`, or the form of one of these seven with the highest bit of the last byte set to 1 (the last byte being `80`, `80`, `85`, `fa`, `ff`, `ff` and `ff` respectively); the signature is `01` followed by 63 `00` bytes, or one made with Casey's signing private key
- **THEN** each is refused, with the reason invalid body, and Casey's device ID is not registered; afterwards, a request that carries the signature `01` followed by 63 `00` bytes and uses this device ID is refused, with the reason signature

#### Scenario: a public key that is not a low-order point

- **WHEN** the public key in the registration request's body is `0300000000000000000000000000000000000000000000000000000000000000`, and the signature is `01` followed by 63 `00` bytes
- **THEN** it is not a low-order point, and the body is valid; the reason it is refused is signature

### Requirement: SHARING-48.2 A request whose body is more than 1 MiB

IF a request not to a public route has all four fields well-formed, and its body is more than 1,048,576 bytes, THEN the API SHALL refuse it, with the reason too large, whatever the body is, whether or not the signature is right, and whether or not the device is registered. When the body length is declared, what counts is the declared number; when it is not declared, what counts is the number of bytes received. A body of exactly 1,048,576 bytes is not too large, and the request is handled by the other checks. The body of a `GET` or `HEAD` request is 0 bytes (SHARING-51.1): however long the body it carries is declared to be, and however much of it arrives, it does not count as too large.

#### Scenario: 1 byte over

- **WHEN** Taylor's phone sends a signed `POST /no-such-route` whose body is 1,048,577 bytes, with the signature made over this body
- **THEN** it is refused, with the reason too large (413), and the database is exactly as it was before the API received it

#### Scenario: exactly at the limit

- **WHEN** Taylor's phone sends two signed `POST /no-such-route`, each with a body of 1,048,576 bytes, one declaring the body length, and one not declaring it and sent in chunks to the end; then it sends another of the same size, with one bit of the signature changed
- **THEN** the first two pass the checks; the third is refused, with the reason signature, not too large

#### Scenario: the body length not declared

- **WHEN** Taylor's phone sends a signed `POST /no-such-route` without declaring the body length, the body being sent in chunks to the end, 1,048,577 bytes in all, with the signature made over this body
- **THEN** it is refused, with the reason too large, and the database is exactly as it was before the API received it

#### Scenario: the registration request

- **WHEN** Casey's phone, not registered yet, sends the registration request, whose body is the JSON of its public key followed by spaces, 1,048,577 bytes in all, with the signature made over this body
- **THEN** it is refused, with the reason too large, and Casey's device ID is not registered

### Requirement: SHARING-49.1 A request that will be refused for its fields or for a body that is too large is refused without waiting for the whole body

WHEN the part of a request that has already arrived is enough to know that it will be refused for its fields (SHARING-32.1) or for a body that is too large (SHARING-48.2), the API SHALL refuse it at that point, without waiting for the rest of the body to arrive: for a request whose fields do not pass, and for one whose declared body length exceeds the limit, not one byte of the body needs to arrive; for one whose body length is not declared, it is refused as soon as the body received exceeds the limit.

#### Scenario: the declared body length exceeds the limit, and no body has been sent yet

- **WHEN** a `POST /no-such-route` that carries the four fields declares a body of 1,048,577 bytes, or 107,374,182,400 bytes (100 GiB), and after the headers are sent, not one byte of the body is sent
- **THEN** the API responds with a refusal right away, with the reason too large

#### Scenario: the body length not declared, sent until it exceeds the limit

- **WHEN** a `POST /no-such-route` that carries the four fields does not declare the body length, sends 1,048,577 bytes in chunks, then sends no more, and does not end
- **THEN** the API responds with a refusal right away, with the reason too large

#### Scenario: the fields do not pass

- **WHEN** a `POST /no-such-route` and a `POST /health` without the four fields each declare a body of 1,048,577 bytes and send not one byte, or do not declare the body length, send not one byte and do not end
- **THEN** the API responds to each with a refusal, with the reason signature

### Requirement: SHARING-50.1 A public route does not read the request's body

WHEN a public route receives a request that carries a body, the API SHALL answer the same as when it carries none, however large the body is, and without waiting for the body to arrive.

#### Scenario: a public route requested with a body

- **WHEN** an unsigned `GET /health`, `GET /.well-known/apple-app-site-association`, `GET /.well-known/assetlinks.json` and `GET /i/a` each declare a body of 1,048,577 bytes and send not one byte, or do not declare the body length, send 1,024 bytes, then send no more and do not end
- **THEN** the status and body each one gets are the same as those of the same request without a body (200)

### Requirement: SHARING-51.1 The body of a `GET` or `HEAD` request is 0 bytes

WHEN a `GET` or `HEAD` request not to a public route carries a body, the API SHALL not read this body, and check the request as one whose body is 0 bytes, however large the body is, whether or not its length is declared, and whether or not it has arrived: it is not refused as too large (SHARING-48.2), its signature matches only when it is made over a body of 0 bytes (SHARING-34.2), and the API responds without waiting for the body to arrive.

#### Scenario: a long body declared, not one byte sent

- **WHEN** Taylor's phone sends a signed `GET /no-such-route` and `HEAD /no-such-route`, with the signature made over a body of 0 bytes, each declaring a body of 1,048,577 bytes or 107,374,182,400 bytes (100 GiB), and after the headers are sent, not one byte is sent
- **THEN** each passes the checks, and the API answers not found (404), not too large

#### Scenario: no length declared, sent in chunks without ending

- **WHEN** a `GET /no-such-route` and a `HEAD /no-such-route`, signed the same way, do not declare the body length, send 1,024 bytes in chunks, then send no more, and do not end
- **THEN** each passes the checks, and the API answers not found without waiting for it to end

#### Scenario: the body sent to the end

- **WHEN** a `GET /no-such-route` and a `HEAD /no-such-route`, signed the same way, carry the 3 bytes `00ff10` as the body, sent to the end with the length declared, or sent in chunks to the end without the length declared
- **THEN** each passes the checks

#### Scenario: the signature made over the body

- **WHEN** Taylor's phone sends `GET /no-such-route` whose body is the text `{}`, with the signature made over these 2 bytes of body; then sends `HEAD /no-such-route` whose body is the 1 byte `00`, with the signature made over this 1 byte of body; each body is sent to the end with its length declared
- **THEN** each is refused, with the reason signature (401)

#### Scenario: the other checks still apply

- **WHEN** two `GET /no-such-route` each declare a body of 1,048,577 bytes and send not one byte, each with the signature made over a body of 0 bytes: one signed by Casey's phone, not registered yet, and one signed by Taylor's phone, with a request time an hour earlier than the API's time
- **THEN** the former is refused, with the reason signature; the latter is refused, with the reason clock; neither is refused as too large

### Requirement: SHARING-60.3 `apple-app-site-association` lists the iOS apps that open invite links

WHEN someone requests `GET /.well-known/apple-app-site-association`, the API SHALL answer 200 right away without requiring a signature, without a redirect, with the `Content-Type` `application/json` and the body the JSON `{"applinks":{"details":[{"appIDs":[…],"components":[{"/":"/i/*"}]}]}}`, the `appIDs` being, in order, the iOS apps configured for this environment; when not one iOS app is configured, `details` is an empty array.

#### Scenario: one iOS app

- **WHEN** the iOS app configured for this environment is `ABCDE12345.com.tomchen.sharedexpensetracker`, and `GET /.well-known/apple-app-site-association` is requested without a signature
- **THEN** it answers 200, the `Content-Type` is `application/json`, and the body is `{"applinks":{"details":[{"appIDs":["ABCDE12345.com.tomchen.sharedexpensetracker"],"components":[{"/":"/i/*"}]}]}}`, with no other fields

#### Scenario: two iOS apps

- **WHEN** the configured iOS apps are, in order, `ABCDE12345.com.tomchen.sharedexpensetracker` and `FGHIJ67890.com.example.other`
- **THEN** `details` has only one item, whose `appIDs` are these two, in order

#### Scenario: no iOS app configured

- **WHEN** this environment has no iOS app configured
- **THEN** it answers 200, and the body is `{"applinks":{"details":[]}}`

### Requirement: SHARING-61.1 `assetlinks.json` lists the Android apps that open invite links

WHEN someone requests `GET /.well-known/assetlinks.json`, the API SHALL answer 200 right away without requiring a signature, without a redirect, with the `Content-Type` `application/json` and the body a JSON array that has one item for each Android app configured for this environment, in order: `relation` is `["delegate_permission/common.handle_all_urls"]`, and in `target`, `namespace` is `android_app`, `package_name` is the app's package name, and `sha256_cert_fingerprints` are, in order, its certificate fingerprints, written as configured; when not one Android app is configured, it is an empty array.

#### Scenario: one Android app, two fingerprints

- **WHEN** the Android app configured for this environment is `com.tomchen.sharedexpensetracker`, with the fingerprints, in order, `14:6D:E9:83:C5:73:06:50:D8:EE:B9:95:2F:34:FC:64:16:A0:83:42:E6:1D:BE:A8:8A:04:96:B2:3F:CF:44:E5` and `FA:C6:17:45:DC:09:03:78:6F:B9:ED:E6:2A:96:2B:39:9F:73:48:F0:BB:6F:89:9B:83:32:66:75:91:03:3B:9C`, and `GET /.well-known/assetlinks.json` is requested without a signature
- **THEN** it answers 200, the `Content-Type` is `application/json`, and the body is an array with only one item: `relation` is `["delegate_permission/common.handle_all_urls"]`, and `target` has `namespace` as `android_app`, `package_name` as `com.tomchen.sharedexpensetracker` and `sha256_cert_fingerprints` as these two fingerprints, in order, with no other fields

#### Scenario: two Android apps

- **WHEN** the configured Android apps are, in order, `com.tomchen.sharedexpensetracker` (its fingerprint being the first one above) and `com.example.other` (its fingerprint being the second one above)
- **THEN** the array has these two items, in order, each with its own package name and fingerprint

#### Scenario: no Android app configured

- **WHEN** this environment has no Android app configured
- **THEN** it answers 200, and the body is `[]`

### Requirement: SHARING-62.1 An invite link's path is answered with the download page, the same for every code

WHEN someone requests `GET /i/<code>`, the code being a non-empty segment of the path that contains no `/`, the API SHALL answer 200 right away without requiring a signature, without a redirect, with the `Content-Type` `text/html; charset=utf-8` and the body the download page, setting no cookie; whatever the code is, whether this invite exists, and whatever query and headers the request carries, the body and the `Content-Security-Policy` it answers are exactly the same.

#### Scenario: the full link's path

- **WHEN** `GET /i/3q2-7wEjRWeJq83vEjRWeA` is requested, without a signature
- **THEN** it answers 200, the `Content-Type` is `text/html; charset=utf-8`, there is no `Set-Cookie`, and the body is the download page

#### Scenario: various codes

- **WHEN** the code is `a`, 2,000 `a` characters, `abc.png` or `%3Cscript%3Ealert(1)%3C%2Fscript%3E`
- **THEN** the body and the `Content-Security-Policy` it answers are exactly the same as the previous scenario's; the body contains neither `3q2-7wEjRWeJq83vEjRWeA` nor `alert(1)`

#### Scenario: with a query

- **WHEN** `GET /i/3q2-7wEjRWeJq83vEjRWeA?openExternalBrowser=1` or `GET /i/3q2-7wEjRWeJq83vEjRWeA?fbclid=IwAR0abc&utm_source=line` is requested
- **THEN** the body and the `Content-Security-Policy` it answers are exactly the same

#### Scenario: whatever the device is

- **WHEN** the request's `User-Agent` is Safari on an iPhone, Chrome on Android or LINE's in-app browser, or there is no `User-Agent`; the `Accept-Language` is `zh-TW`, or there is none
- **THEN** the body and the `Content-Security-Policy` it answers are exactly the same

### Requirement: SHARING-63.1 Does not answer with the download page when what follows `/i/` is not exactly one code

IF the request's path is `/i` or `/i/`, or the part after `/i/` contains a `/`, THEN the API SHALL not answer with the download page, the response's status being 4xx.

#### Scenario: no code, or an extra segment

- **WHEN** `GET /i`, `GET /i/`, `GET /i/a/b`, `GET /i/a/` or `GET /i//a` is requested
- **THEN** the response's status is 4xx, and the body is not the download page

### Requirement: SHARING-64.1 The download page's text

The API SHALL mark the download page as English (`<html lang="en">`) and lay it out at the device's width (`<meta name="viewport" content="width=device-width, initial-scale=1">`), with the `<title>` "Shared Expense Tracker"; the page's text, from top to bottom, is the `<h1>` "Shared Expense Tracker", "You've been invited to join a group." and a link (`<a>`) "Open in App", then the download description and the download links (SHARING-65.1), and no other text.

#### Scenario: two download links configured

- **WHEN** this environment has two download links configured, and a browser shows the download page
- **THEN** the page's text is, in order, "Shared Expense Tracker", "You've been invited to join a group.", "Open in App", "Don't have the app? Install it, then tap your invite link again.", "Download for iPhone" and "Download for Android", and no other text; the first is the only `<h1>`, and the `<title>` is "Shared Expense Tracker"

#### Scenario: language and width

- **WHEN** the download page's HTML is read
- **THEN** the `lang` of `<html>` is `en`, and there is `<meta name="viewport" content="width=device-width, initial-scale=1">`

### Requirement: SHARING-65.1 The download links list only those this environment has

The API SHALL show the download description below the download page's "Open in App": when this environment has at least one download link configured, it is "Don't have the app? Install it, then tap your invite link again.", followed, in order, by the links (`<a>`) of the platforms configured, iPhone's being "Download for iPhone" and Android's "Download for Android", each linking to the configured URL; when neither of the two is configured, it is "Don't have the app? It isn't available to download yet.", with no download links.

#### Scenario: the two configured

- **WHEN** iPhone's download link is `https://testflight.apple.com/join/AbCd1234`, and Android's is `https://play.google.com/apps/internaltest/4701234567890123456`
- **THEN** below "Open in App" are, in order, "Don't have the app? Install it, then tap your invite link again.", "Download for iPhone", linking to `https://testflight.apple.com/join/AbCd1234`, and "Download for Android", linking to `https://play.google.com/apps/internaltest/4701234567890123456`

#### Scenario: only iPhone's

- **WHEN** only iPhone's download link is configured
- **THEN** the description is followed only by "Download for iPhone", and the page has no "Download for Android"

#### Scenario: only Android's

- **WHEN** only Android's download link is configured
- **THEN** the description is followed only by "Download for Android", and the page has no "Download for iPhone"

#### Scenario: neither of the two

- **WHEN** neither of the two download links is configured
- **THEN** below "Open in App" is only "Don't have the app? It isn't available to download yet.", and the page's only link is "Open in App"

### Requirement: SHARING-66.1 "Open in App" carries the whole invite link

WHEN a browser shows the download page, the API SHALL have the page's inline script link "Open in App" to `shared-expense-tracker://` followed by the path of this page's URL without its leading `/`, then by the URL's `#` and the part after it, as the URL writes them, without the query; when the URL has no `#`, or nothing after the `#`, no `#` is added; the page does not navigate on its own, and opens only once the user taps "Open in App".

#### Scenario: the full link

- **WHEN** a browser shows the download page at `https://links.example.test/i/3q2-7wEjRWeJq83vEjRWeA#AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8`
- **THEN** "Open in App" links to `shared-expense-tracker://i/3q2-7wEjRWeJq83vEjRWeA#AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8`

#### Scenario: with a query

- **WHEN** a browser shows the download page at `https://links.example.test/i/3q2-7wEjRWeJq83vEjRWeA?openExternalBrowser=1#AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8`
- **THEN** "Open in App" links to the same as in the previous scenario, without the query

#### Scenario: no part after `#`

- **WHEN** a browser shows the download page at `https://links.example.test/i/3q2-7wEjRWeJq83vEjRWeA`, or at the same URL with only a `#` added after it
- **THEN** "Open in App" links to `shared-expense-tracker://i/3q2-7wEjRWeJq83vEjRWeA`

#### Scenario: other symbols after `#`

- **WHEN** a browser shows the download page at `https://links.example.test/i/abc#k-1_2.3~4%2F5=6&7+8?9`
- **THEN** "Open in App" links to `shared-expense-tracker://i/abc#k-1_2.3~4%2F5=6&7+8?9`

#### Scenario: not navigating on its own

- **WHEN** a browser shows the download page at the full link, and the user taps nothing
- **THEN** this page's URL does not change, and the page neither opens anything nor navigates anywhere

### Requirement: SHARING-67.1 The download page loads nothing from elsewhere, and does not send out the part after `#`

The API SHALL have the download page use only the scripts and styles written in the page, loading no scripts, styles, images, fonts or frames from elsewhere, its script reading only this page's URL to set the link of "Open in App", sending no requests and writing no cookies, and the response's `Content-Security-Policy` allowing only these inline scripts and styles: `default-src 'none'`, `base-uri 'none'`, `form-action 'none'`, `frame-ancestors 'none'`, and a `script-src` listing only the `'sha256-…'` of each inline script in the page, and, when the page has inline styles, also a `style-src` listing only the `'sha256-…'` of each inline style, with no other directive.

#### Scenario: what is in the page

- **WHEN** two download links are configured, and the download page's HTML is read
- **THEN** there is no element with `src` or `srcset`, no `<link>`, `<iframe>`, `<frame>`, `<object>`, `<embed>`, `<form>`, `<base>` or `<meta http-equiv="refresh">`, and no `style` attribute or attribute starting with `on`; there is at least one inline `<script>`; the only links are "Open in App" and the two download links

#### Scenario: Content-Security-Policy

- **WHEN** the `Content-Security-Policy` of the download page's response is read
- **THEN** it has `default-src 'none'`, `base-uri 'none'`, `form-action 'none'` and `frame-ancestors 'none'`; `script-src` lists only `'sha256-…'`, the SHA-256 of each `<script>` in the page being among them; when there is a `<style>`, the same holds for `style-src`; there is no other directive, and no `'unsafe-inline'`, `'unsafe-eval'`, host or `*`

#### Scenario: in a browser

- **WHEN** a browser shows the download page at the full link
- **THEN** the page's script uses none of `fetch`, `XMLHttpRequest`, `navigator.sendBeacon`, `WebSocket`, `EventSource` or `window.open`, and creates no image, `<link>`, frame or other element with `src`, and `document.cookie` is empty; the part after `#` appears only in the link of "Open in App"

### Requirement: SHARING-68.1 A link preview has only the app's name and description

WHEN a messaging app requests an invite link to show a preview, the API SHALL answer the same download page (SHARING-62.1), whose `og:title` is "Shared Expense Tracker", whose `og:description` and `<meta name="description">` are each "Keep personal and shared expenses in one place, with your partner or friends.", and which has no other `og:` or `twitter:` meta, and no image.

#### Scenario: the data for previews

- **WHEN** the download page's HTML is read
- **THEN** `<title>` and `og:title` are "Shared Expense Tracker", and `og:description` and `<meta name="description">` are "Keep personal and shared expenses in one place, with your partner or friends."; these two are the only `og:` metas, there is no `twitter:` meta, and there is no `og:image` or `og:url`

#### Scenario: the programs that fetch previews

- **WHEN** a request `GET /i/3q2-7wEjRWeJq83vEjRWeA` has the `User-Agent` `facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)`, `WhatsApp/2.23.20.0`, `TelegramBot (like TwitterBot)` or `Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)`
- **THEN** the body it answers is exactly the same as what a browser gets, and contains neither the requested code nor any information about the group or its members

### Requirement: SHARING-69.1 Answers the verification files and the download page as usual when the database cannot be reached

IF the API cannot reach its database, THEN the API SHALL still answer the two verification files and the download page, with the same bodies as when it can reach it.

#### Scenario: the database cannot be reached

- **WHEN** the API's database cannot be reached, and `GET /.well-known/apple-app-site-association`, `GET /.well-known/assetlinks.json` and `GET /i/3q2-7wEjRWeJq83vEjRWeA` are requested
- **THEN** each of the three answers 200, with the same body as when the database can be reached

### Requirement: SHARING-70.2 (manual) A phone with the app installed opens the app directly when an invite link is tapped

WHEN the user taps an invite link on a phone with the app installed, or scans its QR code with the camera, and the link's host is a domain listed in this build's configuration (iOS's Associated Domains, Android's intent filter), the mobile app SHALL be opened directly by the system, without first showing a browser's page, and open Join Group (SHARING-71.2); when the link is the link of an invite another phone has just created in this environment, Join Group shows that group's name and members (SHARING-125.2), so the part after `#` has reached the app whole.

#### Scenario: iPhone, the app not running

- **WHEN** another phone creates an invite for the group Brisbane in this environment and sends the link over; after the app is quit, this link is tapped in "Notes" or "Messages"
- **THEN** the app opens, and Safari does not appear; Join Group shows "Brisbane" and its members

#### Scenario: iPhone, the app in the background

- **WHEN** after the app, on the Settings tab, goes to the background, the same link is tapped
- **THEN** the app comes back to the foreground, and Join Group covers Settings, showing "Brisbane" and its members

#### Scenario: iPhone's camera

- **WHEN** the same link's QR code is scanned with the camera, and the link that pops up in the camera is tapped
- **THEN** the app opens, and Join Group shows "Brisbane" and its members

#### Scenario: Android

- **WHEN** the same link is tapped in "Messages", or `adb shell am start -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d '<link>'` is run
- **THEN** the app opens, with no browser appearing and no question about which app to open it with; Join Group shows "Brisbane" and its members; `adb shell pm get-app-links com.tomchen.sharedexpensetracker` lists this host as `verified`

#### Scenario: a link only half copied

- **WHEN** the part of the same link without the `#` and what follows it is tapped
- **THEN** the app opens, and Join Group shows "This invite link can't be used. Ask the person who sent it to send it again."

#### Scenario: a path that is not an invite link's

- **WHEN** `https://<this environment's host>/health` is tapped
- **THEN** it opens in a browser, and the app is not opened

### Requirement: SHARING-71.2 Opens Join Group when an invite link is received

WHEN the system hands the app an invite link, whether launching the app with it or handing it over while the app is running, the mobile app SHALL, once the local data is open, open Join Group, which rises from the bottom of the screen and covers the screen at that moment, with the title "Join Group" and only the close action "Close" in the header (SHELL-47.2, SHELL-48.3), and its content depending on this link (SHARING-123.1 to 133.1); when the app is launched with an invite link, Join Group covers the Expenses root screen; while the local data is still opening there is only the loading indicator (SHELL-1.2), and when it cannot be opened only the error (SHELL-4.1), and in neither case is Join Group opened. When this phone already stores the invite of this link, it does not open Join Group, and opens that group directly (SHARING-130.2).

#### Scenario: the full link received while the app is running

- **WHEN** while the app is on the Settings root screen, the system hands over the full link
- **THEN** Join Group rises from the bottom and covers Settings, with the title "Join Group" and only "Close" in the header; its content is "Connect to the internet to join this group." and "Try Again"

#### Scenario: the app's own scheme

- **WHEN** while the app is running, the system hands over `shared-expense-tracker://i/3q2-7wEjRWeJq83vEjRWeA#AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8`
- **THEN** Join Group opens, with the same content as for the full link; when what is handed over is `shared-expense-tracker://i/3q2-7wEjRWeJq83vEjRWeA`, the content is "This invite link can't be used. Ask the person who sent it to send it again."

#### Scenario: launching the app with a link

- **WHEN** the app is not running, and the system launches the app with the full link, or with the first link of the previous scenario
- **THEN** once the local data is open, Join Group covers the Expenses root screen, the tab bar has Expenses selected, and the content is "Connect to the internet to join this group." and "Try Again"

#### Scenario: links with a different host or with a query

- **WHEN** the system hands over `https://other.example.org/i/3q2-7wEjRWeJq83vEjRWeA?openExternalBrowser=1#AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8`, `https://links.example.test/i/abc#def`, `https://links.example.test/i/#def`, `https://links.example.test/i/a/b#c` or `shared-expense-tracker://i/abc?x=1#def`
- **THEN** each of them opens Join Group

#### Scenario: over a pushed screen or an open form

- **WHEN** while the app is on Archived Groups, pushed from Settings, or has the New Group form open, the system hands over the full link
- **THEN** Join Group covers that screen or form

#### Scenario: launching the app with a link, the local data still opening

- **WHEN** the system launches the app with the full link, and the local data is not open yet
- **THEN** the screen has only the loading indicator, and no Join Group; once it is open, Join Group covers the Expenses root screen

#### Scenario: links handed over while opening

- **WHEN** the app is launched with `/settings`, and while the local data is not open yet, the system hands over the full link first, then the half link
- **THEN** the screen still has only the loading indicator; once it is open, only one Join Group opens, covering the Settings root screen, with the content of the one handed over later: "This invite link can't be used. Ask the person who sent it to send it again."

#### Scenario: the local data cannot be opened

- **WHEN** the system launches the app with the full link, and the local data cannot be opened; afterwards the system hands over another invite link
- **THEN** only "Unable to Load Local Data" and "Your data was not changed." show the whole time, with no Join Group; after the app is quit, when the local data can be opened and the app is launched with the same link again, Join Group opens

### Requirement: SHARING-72.1 Closing Join Group goes back to the screen it covers

WHEN the user taps "Close" in Join Group, swipes it down on iOS, or presses the back button on Android, the mobile app SHALL close Join Group and go back to the screen it covers, that screen being as it was before the link was received; when the app was launched with an invite link, it goes back to the Expenses root screen.

#### Scenario: tapping Close

- **WHEN** the full link is received while the app is on the Settings root screen, and then "Close" in Join Group is tapped
- **THEN** Join Group closes and goes back to the Settings root screen, and the tab bar still has Settings selected

#### Scenario: swiping down

- **WHEN** Join Group is swiped down on iOS
- **THEN** Join Group closes and goes back to the screen it covers

#### Scenario: Android's back button

- **WHEN** on Android, the full link is received while the app is on the Settings root screen, and then the back button is pressed
- **THEN** Join Group closes and goes back to the Settings root screen, and the app does not exit

#### Scenario: closing after the app is launched with a link

- **WHEN** the system launches the app with the full link, and then "Close" is tapped
- **THEN** it goes back to the Expenses root screen, and the tab bar has Expenses selected; tapping the Groups tab afterwards switches to Groups

#### Scenario: pressing the back button on Android after the app is launched with a link

- **WHEN** on Android, the system launches the app with the full link, and then the back button is pressed two times
- **THEN** the first time, Join Group closes and goes back to the Expenses root screen; the second time, the app exits (SHELL-15.1)

#### Scenario: text half typed on a form

- **WHEN** the full link is received after "Bris" is typed on New Group's form, and then "Close" in Join Group is tapped
- **THEN** it goes back to New Group's form, and the name field is still "Bris"

#### Scenario: a pushed screen

- **WHEN** the full link is received while the app is on Archived Groups, pushed from Settings, and then "Close" is tapped
- **THEN** it goes back to Archived Groups, and the Settings tab's stack is still the "Settings" root screen and "Archived Groups"

### Requirement: SHARING-73.2 An invite link received again while Join Group is open

IF the system hands over an invite link again while Join Group is open, THEN the mobile app SHALL still have only one Join Group open, and closing it once goes back to the screen it originally covered: when the link handed over differs from the one Join Group is showing in its code or its secret, Join Group changes to how it looks when just opened for the newly handed-over link, and the name and the choice half filled in for the original link are not kept; when the code and the secret are the same, Join Group does not change, the name and the choice half filled in are kept, and the invite is not read again. A request already stored is not affected.

#### Scenario: another link

- **WHEN** the full link is received while the app is on the Settings root screen, and the half link is received while Join Group is open
- **THEN** there is only one Join Group, whose content is "This invite link can't be used. Ask the person who sent it to send it again."; tapping "Close" once goes back to the Settings root screen

#### Scenario: the same link again

- **WHEN** the same full link is received again while Join Group is open
- **THEN** there is only one Join Group, its content unchanged; tapping "Close" once goes back to the original screen

#### Scenario: received again after closing

- **WHEN** after Join Group is closed, the half link is received again
- **THEN** Join Group opens again, with the half link's content

#### Scenario: the same link again while the form is half filled in

- **WHEN** after opening Brisbane's link, changing the name field to "Dana K." and choosing "Casey", the system hands over Brisbane's link again
- **THEN** the name field is still "Dana K.", and "Casey" is still chosen; the API has received no extra request reading the invite

#### Scenario: another group's link while the form is half filled in

- **WHEN** after opening Brisbane's link and changing the name field to "Dana K.", the system hands over Tokyo's link
- **THEN** there is only one Join Group, showing Tokyo's form, with the name field "Dana"

### Requirement: SHARING-74.1 A link that is not an invite link does not open Join Group

IF a link the system hands over starts with `shared-expense-tracker://` but does not start with `shared-expense-tracker://i/`, THEN the mobile app SHALL not open Join Group, and open the screen the link's path gives; no path opens Join Group.

#### Scenario: a screen whose path starts with i

- **WHEN** the app is running, and the system hands over `shared-expense-tracker://insights`
- **THEN** "Insights" is pushed on the Expenses tab, and Join Group is not opened

#### Scenario: other screens

- **WHEN** the app is running, and the system hands over `shared-expense-tracker://settings/manage-categories`
- **THEN** "Manage Categories" is pushed on the Settings tab, and Join Group is not opened

#### Scenario: launching the app with such a link

- **WHEN** the system launches the app with `shared-expense-tracker://groups`
- **THEN** the tab bar has Groups selected, and Join Group is not opened

#### Scenario: an extra slash after `://`

- **WHEN** after an invite link has opened Join Group and the user has closed it, the system hands over `shared-expense-tracker:///i/3q2-7wEjRWeJq83vEjRWeA#AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8`, `shared-expense-tracker:///i/invite` or `shared-expense-tracker:///i/invite?link=hello`
- **THEN** Join Group is not opened

#### Scenario: launching the app with a link with an extra slash

- **WHEN** the system launches the app with any one of the three links above
- **THEN** Join Group is not opened

### Requirement: SHARING-75.2 (manual) In a browser that does not open the app on its own, "Open in App" opens the app

WHEN the user, on a phone with the app installed, sees the download page in a browser that does not open the app on its own, such as the in-app browser in a LINE chat, and then taps "Open in App", the mobile app SHALL be opened and open Join Group (SHARING-71.2); when the link is the link of an invite another phone has just created in this environment, Join Group shows that group's name and members (SHARING-125.2), so the part after `#` has been handed to the app along with it.

#### Scenario: LINE (iPhone)

- **WHEN** another phone creates an invite for the group Brisbane in this environment; its link is tapped in a LINE chat on an iPhone, and after LINE's in-app browser shows the download page, "Open in App" is tapped
- **THEN** the app opens, and Join Group shows "Brisbane" and its members

#### Scenario: LINE (Android)

- **WHEN** the same is done in a LINE chat on Android
- **THEN** the app opens, and Join Group shows "Brisbane" and its members

#### Scenario: Safari's address bar

- **WHEN** the same link is pasted into the address bar of Safari on an iPhone, and after Safari shows the download page, "Open in App" is tapped
- **THEN** the app opens, and Join Group shows "Brisbane" and its members

#### Scenario: the app not installed

- **WHEN** the same link is tapped on a phone without the app installed
- **THEN** the browser shows the download page; tapping the download link goes to the URL configured for this environment

### Requirement: SHARING-76.1 `HEAD` gets the same response as `GET`, with no body

WHEN someone requests `/.well-known/apple-app-site-association`, `/.well-known/assetlinks.json` or `/i/<code>` with `HEAD`, the API SHALL answer without requiring a signature, with the same status, `Content-Type` and `Content-Security-Policy` as for `GET` on the same path, and with no body.

#### Scenario: the two verification files and the download page

- **WHEN** `HEAD /.well-known/apple-app-site-association`, `HEAD /.well-known/assetlinks.json` and `HEAD /i/3q2-7wEjRWeJq83vEjRWeA` are requested, without a signature
- **THEN** the three each answer 200, with the `Content-Type` the same as with `GET`, and the download page's `Content-Security-Policy` the same as with `GET` too, each with no body

#### Scenario: a path that is not an invite link's

- **WHEN** `HEAD /i/a/b` is requested
- **THEN** the response's status is 4xx (SHARING-63.1)

### Requirement: SHARING-77.1 Creating an invite

WHEN a member phone sends the request that creates an invite, the code is one the API has not seen, and this group has no valid invite, the API SHALL record this invite: it belongs to this group, its expiry time is the API's time plus 604,800,000 milliseconds, and its card and the card's cursor are those the request carries; and answer that the invite is created, the response carrying the code, the expiry time and the card's cursor. Every member phone of the group can create one, whether or not it created the group.

#### Scenario: Taylor creates Brisbane's invite

- **WHEN** Brisbane has no invite, and Taylor's phone sends `PUT /groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8/invites/3q2-7wEjRWeJq83vEjRWeA` at T, with the body `{"cursor":0,"card":"<card X in hexadecimal>"}`
- **THEN** the API answers that the invite is created (200), with the response `{"code":"3q2-7wEjRWeJq83vEjRWeA","expiresAtMs":1795588320000,"cursor":0}`; afterwards Casey's phone reads code A and gets the same expiry time and card X

#### Scenario: another member phone creates it

- **WHEN** Casey's phone is a member phone of Brisbane, Brisbane has no invite, and Casey's phone creates an invite with code A
- **THEN** the invite is created

#### Scenario: two groups with an invite each

- **WHEN** Taylor's phone has created Brisbane and Tokyo, creates an invite in Brisbane with code A and card X, and creates an invite in Tokyo with code B and card Y
- **THEN** the two are each created; reading code A gets card X, and reading code B gets card Y

#### Scenario: the smallest and the largest card

- **WHEN** Taylor's phone creates an invite in Brisbane with a 41-byte card, and an invite in Tokyo with a 65,536-byte card
- **THEN** the two are each created, and the cards read are the same as those uploaded

#### Scenario: a cursor other than 0

- **WHEN** Brisbane has three events, and Taylor's phone creates an invite with code A, the card's cursor being 3
- **THEN** the invite is created, and the response's cursor is 3

### Requirement: SHARING-78.1 Keeps the card with the larger cursor when a valid invite is sent again

WHEN a member phone sends the request that creates an invite, and the code is the code of this group's valid invite, the API SHALL answer that the invite is created, with the expiry time unchanged: when the cursor of the card the request carries is greater than or equal to the stored one, it replaces the card and the cursor with those the request carries; when it is smaller than the stored one, it keeps the original. The response carries the cursor of the card the API stores at that point. So a phone that got no response can send it again as it is, and when several phones each upload a card, an older one does not overwrite a newer one. When several copies of the same request that creates an invite arrive together, each is answered that the invite is created, and there is only one invite.

#### Scenario: sent again as it is

- **WHEN** Taylor's phone creates an invite at T with code A, card X and cursor 0, and sends the same body again at T+1,000
- **THEN** each of the two times, the API answers that the invite is created, with the expiry time 1795588320000; reading code A gets card X

#### Scenario: a larger cursor

- **WHEN** Brisbane has five events, and the invite with code A stores card X with cursor 2; the member phone Casey's phone sends card Y with cursor 5 using code A
- **THEN** the API answers that the invite is created, and the response's cursor is 5; reading code A gets card Y

#### Scenario: a smaller cursor

- **WHEN** then Taylor's phone sends card Z with cursor 3 using code A
- **THEN** the API answers that the invite is created, and the response's cursor is 5; reading code A still gets card Y

#### Scenario: the same cursor

- **WHEN** then Taylor's phone sends card Z with cursor 5 using code A
- **THEN** the API answers that the invite is created, and the response's cursor is 5; reading code A gets card Z

#### Scenario: the expiry time is not pushed back

- **WHEN** the invite with code A is created at T, and Taylor's phone sends a new card with code A at T+259,200,000 (3 days later)
- **THEN** the response's expiry time is still 1795588320000

#### Scenario: arriving together

- **WHEN** Brisbane has no invite, and five requests from Taylor's phone that create an invite with code A arrive together
- **THEN** the five are each answered that the invite is created, with the same expiry time; afterwards creating one with code B is refused, with the reason invite exists

### Requirement: SHARING-79.1 The group already has another valid invite

IF the code of the request that creates an invite is one the API has not seen, and this group already has a valid invite, THEN the API SHALL refuse it, with the reason invite exists; the original invite does not change, and this code is afterwards still one the API has not seen; when several member phones of a group create invites at the same time with different codes, only one is created.

#### Scenario: the second invite

- **WHEN** Brisbane has a valid invite with code A, and the member phone Casey's phone creates an invite with code B
- **THEN** it is refused, with the reason invite exists (409); reading code B is refused, with the reason no such invite; reading code A gets the same card as before

#### Scenario: a refused code can still be used afterwards

- **WHEN** then Taylor's phone revokes code A, and Casey's phone creates an invite with code B again
- **THEN** the invite is created

#### Scenario: creating at the same time

- **WHEN** five groups each have two member phones, Taylor's and Casey's, and no invite, and the two phones at the same time each create an invite in every group with a code of its own
- **THEN** in every group, exactly one phone gets the answer that the invite is created, and the other is refused, with the reason invite exists; in every group, the only code that can be read is the one that was created

### Requirement: SHARING-80.1 A code can be used only once

IF the code of the request that creates an invite is one the API has seen, but is not the code of this group's valid invite—it is the code of an invite of this group that has expired or been revoked, or of another group's invite, whether that invite is valid or not—THEN the API SHALL refuse it, with the reason no such invite, and change nothing.

#### Scenario: a revoked invite

- **WHEN** after Taylor's phone revokes Brisbane's invite with code A, it creates an invite with code A again
- **THEN** it is refused, with the reason no such invite (404); reading code A is still refused; afterwards, when it creates one with code B, the invite is created

#### Scenario: an expired invite

- **WHEN** the invite with code A is created at T, and Taylor's phone sends a new card with code A at T+604,800,000
- **THEN** it is refused, with the reason no such invite

#### Scenario: another group's invite

- **WHEN** Casey's phone has created Tokyo and its invite with code B; Taylor's phone creates an invite in Brisbane with code B
- **THEN** it is refused, with the reason no such invite; reading code B still gets the card Casey's phone uploaded; afterwards Taylor's phone creates one in Brisbane with code A, and the invite is created

#### Scenario: another group's revoked invite

- **WHEN** after Casey's phone revokes Tokyo's invite with code B, Taylor's phone creates an invite in Brisbane with code B
- **THEN** it is refused, with the reason no such invite

### Requirement: SHARING-81.1 An invite is no longer valid after 7 days

WHILE the API's time is before the invite's expiry time, and the invite has not been revoked, the API SHALL treat it as a valid invite; once the API's time reaches the expiry time, it is no longer valid: it cannot be read, and its group can create a new invite.

#### Scenario: one millisecond before expiry

- **WHEN** the invite with code A is created at T; at T+604,799,999, Casey's phone reads code A, and Taylor's phone creates an invite with code B
- **THEN** code A's card is read; creating with code B is refused with the reason invite exists

#### Scenario: the millisecond of expiry

- **WHEN** at T+604,800,000, Casey's phone reads code A, and Taylor's phone creates an invite with code B
- **THEN** reading code A is refused with the reason no such invite; the invite with code B is created, and its expiry time is 1796193120000

### Requirement: SHARING-82.1 Revoking an invite

WHEN a member phone sends the request that revokes an invite, the API SHALL make this group's valid invite with this code no longer valid at once, no longer store its card, and answer that it is revoked, with a response that carries the code; every member phone of the group can revoke, whichever phone created the invite. When this group has no valid invite with this code (it has already been revoked, it has already expired, the API has not seen this code, or it is the code of another group's invite), the API only answers that it is revoked, and changes nothing.

#### Scenario: another member phone revokes

- **WHEN** Taylor's phone has created Brisbane's invite with code A and card X, and Casey's phone, a member phone, sends `DELETE /groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8/invites/3q2-7wEjRWeJq83vEjRWeA`, with no body
- **THEN** the API answers that it is revoked (200), and the response is `{"code":"3q2-7wEjRWeJq83vEjRWeA"}`; reading code A right after is refused with the reason no such invite; card X cannot be found in the database; Taylor's phone creates with code B, and the invite is created

#### Scenario: revoking again

- **WHEN** then Taylor's phone sends the request that revokes code A again
- **THEN** the answer is that it is revoked; the invite with code B is unchanged

#### Scenario: another group's invite

- **WHEN** Casey's phone has created Tokyo and its invite with code B; Taylor's phone sends the request that revokes Brisbane's code B
- **THEN** the answer is that it is revoked; reading code B still gets Tokyo's card

#### Scenario: a code the API has not seen

- **WHEN** Brisbane has no invite, and Taylor's phone sends the request that revokes code A, then creates an invite with code A
- **THEN** the revoking gets the answer that it is revoked; the invite is created

### Requirement: SHARING-83.2 Reading an invite by its code, with no signature needed

WHEN someone sends a request that reads an invite, and the code is a valid invite's, the API SHALL return this invite's expiry time and the card the API stores, with no signature needed: the request need not carry the four fields of a signed request, and when it carries them, they are not checked, the request does not count toward any device's request count, and it uses up no nonce; the response carries no group ID, and says `Cache-Control: no-store`. Reading an invite does not change the database, nor does it read the request's body (SHARING-50.1).

#### Scenario: no signature

- **WHEN** Brisbane has an invite with code A and card X, created at T; someone sends an unsigned `GET /invites/3q2-7wEjRWeJq83vEjRWeA`
- **THEN** the API answers 200, and the response is `{"expiresAtMs":1795588320000,"card":"<card X in hexadecimal>"}`, with `Cache-Control: no-store` in the headers; the response does not contain Brisbane's group ID

#### Scenario: signed by a phone that has never registered

- **WHEN** a phone that has never registered signs the same request and sends it
- **THEN** it gets the same response

#### Scenario: a signed request sent again as it is

- **WHEN** Casey's phone sends a signed request that reads code A, then sends it again as it is
- **THEN** the two times get the same response, and the second time is not a replayed request

#### Scenario: not counted toward the request count

- **WHEN** at T, Casey's phone has sent 60 signed requests that read code A, and then sends one request that revokes Brisbane's code B
- **THEN** all 60 get the card; the request that revokes is refused with the reason not a member, not too many requests

#### Scenario: reading changes nothing

- **WHEN** someone reads code A three times, with signed and unsigned requests among them
- **THEN** the three responses are the same; the database is exactly as it was before

#### Scenario: carrying a body

- **WHEN** an unsigned request that reads code A declares a body of 1,048,577 bytes, and not one byte is sent
- **THEN** the status and body it gets are the same as without a body

### Requirement: SHARING-84.1 No such valid invite

IF the code of a request that reads an invite is not a valid invite's, THEN the API SHALL refuse it with the reason no such invite; a code the API has not seen, an expired invite and a revoked invite get exactly the same response.

#### Scenario: three kinds of code

- **WHEN** the invite with code A has been revoked, the invite with code B has expired, and code C is one the API has not seen; Casey's phone reads each once
- **THEN** all three requests are refused with the reason no such invite (404), with exactly the same responses

### Requirement: SHARING-85.1 A phone that is not a member phone cannot create or revoke invites

IF the group that a request that creates an invite or revokes one goes to does not record this phone as a member phone, or there is no such group, THEN the API SHALL refuse it with the reason not a member (the same reason as SYNC-49.3's); the responses in these two cases are exactly the same, and do not differ by whether the code is any invite's, so a phone that is not a member phone cannot tell whether the group exists or whether it has an invite.

#### Scenario: not a member phone

- **WHEN** Brisbane has a valid invite with code A, and Tokyo has not been created yet; Casey's phone, which is not a member phone, sends to each of the two groups: creating an invite with code A, creating an invite with code B, and revoking code A
- **THEN** all six requests are refused with the reason not a member (403), and the two groups get exactly the same responses; reading code A gets the same card as before

#### Scenario: after becoming a member phone

- **WHEN** after Casey's phone becomes a member phone of Brisbane, it sends the request that revokes code A
- **THEN** the answer is that it is revoked

### Requirement: SHARING-86.1 A request of the invite API is malformed

IF a request of the invite API is malformed, THEN the API SHALL refuse it with the reason invalid body: the group ID is not a lowercase version 4 UUID; the code is not 16 bytes written in base64url; the URL carries a query; the body of the request that creates an invite is not a JSON object with exactly the two fields `cursor` and `card`, `cursor` is not an integer between 0 and 9,007,199,254,740,991, or `card` is not 41 to 65,536 bytes written in lowercase hexadecimal; the request that revokes an invite carries a body; or the cursor that the request that creates an invite carries is greater than the group's latest sequence number.

#### Scenario: the code's form

- **WHEN** Taylor's phone creates, revokes and reads invites with these codes: `3q2-7wEjRWeJq83vEjRWe`, one character short; `3q2-7wEjRWeJq83vEjRWeAA`, one character too many; `3q2-7wEjRWeJq83vEjRWeB`, whose last character is not one that 16 bytes written this way can end with; `3q2-7wEjRWe.q83vEjRWeA`, with a `.` in the middle; or `invite`
- **THEN** each is refused with the reason invalid body (400)

#### Scenario: the group ID's form

- **WHEN** Taylor's phone creates an invite and revokes with the uppercase `9B2F6C1E-8D47-4F3A-B1C5-2E7D90A4F6B8` or with `brisbane` as the group ID
- **THEN** each is refused with the reason invalid body

#### Scenario: the body of the request that creates an invite

- **WHEN** Taylor's phone creates an invite with code A, and the body is: 0 bytes, `{}`, only `cursor`, only `card`, an extra `"name":"Brisbane"`, an array, or text that is not JSON; `cursor` is -1, 1.5, the text `0` or 9007199254740992; `card` is a number, uppercase hexadecimal, an odd number of characters, 40 bytes or 65,537 bytes
- **THEN** each is refused with the reason invalid body; Brisbane has no invite, and "Brisbane" cannot be found in the database

#### Scenario: carrying a query

- **WHEN** Taylor's phone's requests that create an invite, revoke and read an invite each carry `?x=1` after the URL
- **THEN** each is refused with the reason invalid body

#### Scenario: revoking with a body

- **WHEN** Brisbane has a valid invite with code A, and Taylor's phone sends the request that revokes it, with the body `{}`
- **THEN** it is refused with the reason invalid body; reading code A still gets its card

#### Scenario: the cursor is greater than the group's latest sequence number

- **WHEN** Brisbane has three events, and Taylor's phone creates an invite with code A, with a card whose cursor is 4; then it sends again with cursor 3
- **THEN** the earlier one is refused with the reason invalid body; with the later one, the invite is created

### Requirement: SHARING-87.2 The reason when a request of the invite API has more than one problem

IF a request of the invite API has more than one problem that would get it refused, THEN the API SHALL report the reason that comes first in this order: the checks on signed requests (SHARING-31.2), which reading an invite does not have (SHARING-83.2); invalid body for its form, that is, every item of SHARING-86.1 except the cursor's size; not a member (SHARING-85.1); invalid body for a cursor greater than the group's latest sequence number; no such invite (SHARING-80.1, SHARING-84.1); invite exists (SHARING-79.1). When a request that creates an invite or revokes one is refused for a reason other than the checks on signed requests, it has already passed those checks: it counts toward this device's request count (SHARING-37.1), and when sent again as it is, it is a replayed request (SHARING-36.1); apart from that, every group and every invite is as it was before the request was received. A refused request that reads an invite leaves nothing behind.

#### Scenario: unsigned or unregistered

- **WHEN** requests that create an invite and that revoke one carry none of the four fields of a signed request, or are signed by a phone not yet registered
- **THEN** all four requests are refused with the reason signature, and the database is unchanged

#### Scenario: reading an invite does not look at signatures

- **WHEN** unsigned requests that read an invite have the code `invite`, or code C, which the API has not seen
- **THEN** the former is refused with the reason invalid body; the latter is refused with the reason no such invite; neither with the reason signature

#### Scenario: the form before whether it is a member

- **WHEN** Casey's phone is not a member phone of Brisbane; it creates an invite with code A with the body `{}`, and revokes with `?x=1`
- **THEN** the two requests are each refused with the reason invalid body

#### Scenario: whether it is a member before the cursor's size and the invite's state

- **WHEN** Brisbane has no events, and has a valid invite with code A; Casey's phone, which is not a member phone, creates an invite with code B and cursor 9
- **THEN** it is refused with the reason not a member; when Taylor's phone sends the same request, the reason is invalid body

#### Scenario: the cursor's size before the invite's state

- **WHEN** Brisbane has no events, and the invite with code A has been revoked; Taylor's phone creates an invite with code A and cursor 9
- **THEN** it is refused with the reason invalid body, not no such invite

#### Scenario: a refused request uses up the nonce

- **WHEN** Taylor's phone creates an invite with code A, which has been revoked, and is refused with the reason no such invite; after that, the same request is sent again as it is
- **THEN** it is refused the second time, with the reason replayed

#### Scenario: refused requests count toward the request count

- **WHEN** Casey's phone registers at T, and is not a member phone of Brisbane; the 59 requests that revoke Brisbane's code A that it then sends at T are all refused with the reason not a member, and then it sends one more
- **THEN** this one is refused with the reason too many requests, saying to wait 60,000 milliseconds

### Requirement: SHARING-88.1 About an invite, the API stores only the code, the group, the times, the card and the cursor

The API SHALL store about an invite only: the code, its group, the creation and expiry times, whether it has been revoked, and the card and the card's cursor; it stores neither the cards that refused requests carry, the cards that have been replaced, the cards of revoked invites, nor the requests' other headers. An expired invite's card is kept until the API's cleanup deletes it (SYNC-142.1). The secret after `#` and the keys derived from it are in no request, so the API does not have them.

#### Scenario: the database after creating

- **WHEN** Taylor's phone creates Brisbane's invite with code A and card X, and the request carries `User-Agent: TaylorsPhone/1.0` and `X-Group-Name: Brisbane-Trip`
- **THEN** card X can be found in the database, exactly one copy of it; `TaylorsPhone` and `Brisbane-Trip` cannot be found

#### Scenario: cards not stored

- **WHEN** Brisbane has five events, and the invite with code A stores card X with cursor 5; using code A, Taylor's phone sends card Y with cursor 3, Casey's phone, which is not a member phone, sends card Z, and then Taylor's phone sends card W with cursor 5
- **THEN** card W can be found in the database, exactly one copy of it; none of cards X, Y and Z can be found, whether as raw bytes, hexadecimal or Base64

### Requirement: SHARING-89.1 The same paths with other methods are not requests of the invite API

IF a signed request goes to `/groups/<group ID>/invites/<code>` with a method other than `PUT` or `DELETE`, or to `/invites/<code>` with a method other than `GET`, THEN the API SHALL treat it as a request whose path has no route, answer not found, and change no invite. The same holds for `HEAD`: it is not reading an invite.

#### Scenario: other methods

- **WHEN** Brisbane has a valid invite with code A, and Taylor's phone sends `GET`, `HEAD`, and `POST` and `PATCH` carrying a body that creates an invite, to `/groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8/invites/3q2-7wEjRWeJq83vEjRWeA`, and sends `HEAD`, `DELETE`, and `PUT` and `POST` carrying a body that creates an invite, to `/invites/3q2-7wEjRWeJq83vEjRWeA`
- **THEN** all eight requests get not found (404), not any kind of refusal; reading code A still gets its card

### Requirement: SHARING-90.1 A group whose Invite with Link has never been tapped does not connect to the server

The mobile app SHALL make no network request for a group that is not a shared ledger yet, nor create a device identity or generate a group key, until the user taps "Invite with Link" on its Members: creating the group, adding and changing members, recording expenses and opening Members do none of these.

#### Scenario: a group used only on the phone

- **WHEN** on a new phone, Brisbane is created, Casey is added, a Brisbane expense is added, Brisbane is renamed, its Members is opened and then closed, and then the app is relaunched
- **THEN** the app has made no network request, the secure store is empty, and this phone has no device identity and no events waiting to upload

#### Scenario: another group has invited

- **WHEN** Brisbane is already a shared ledger, and then Tokyo is created, members are added to it and Tokyo expenses are added
- **THEN** during this time the app makes no request whose path contains Tokyo's group ID, and no registration request or request that creates a group or an invite; the secure store has no group key of Tokyo, and Tokyo's changes are not written as events

### Requirement: SHARING-91.1 Tapping Invite with Link opens Invite

WHEN the user taps "Invite with Link" on Members (GROUPS-106.1), the mobile app SHALL open Invite, which rises from the bottom of the screen and covers Members, with the title "Invite" and only the close action "Close" in the header (SHELL-47.2, SHELL-48.3), and start preparing the invite; while preparing the invite has no result yet, Invite's content is only "Creating link…". Tapping Close, swiping Invite down or pressing Android's back button SHALL close Invite and go back to Members, also while preparing the invite has no result yet. A group prepares its invite only once at a time: when "Invite with Link" is tapped again while preparing the invite has no result yet, it waits for the result of the same preparation, and sends no other request.

#### Scenario: opening

- **WHEN** "Invite with Link" is tapped on Brisbane's Members
- **THEN** Invite rises from the bottom and covers Members, with the title "Invite" and only "Close" in the header; the Groups tab is still selected

#### Scenario: no result yet

- **WHEN** the API has not answered the request that creates the group yet
- **THEN** Invite's content is only "Creating link…"

#### Scenario: closing

- **WHEN** "Close" is tapped on Invite, or on iOS it is swiped down, or on Android the back button is pressed
- **THEN** Invite closes, and Brisbane's Members shows

#### Scenario: tapping again with no result yet

- **WHEN** Invite is closed before the API answers, "Invite with Link" is tapped again, and only after that does the API answer
- **THEN** Invite shows the invite link; the API receives only one registration request, one request that creates a group and one request that creates an invite

### Requirement: SHARING-92.1 The group becomes a shared ledger the first time the invite is prepared

WHEN preparing the invite, and the group is not a shared ledger yet, the mobile app SHALL do these things in order: send the request that creates the group (SYNC-45.2), whose path carries this group's group ID, with no body, first creating and registering a device identity when this phone has none (SHARING-20.1, SHARING-22.1); once the API answers that the group is created, generate the group key (SHARING-93.1), then make the group a shared ledger (SYNC-20.1), with this phone's device ID and the corrected time at that moment; then create the invite (SHARING-94.1 to SHARING-97.1). Unless the API answers that the group is created, the group does not become a shared ledger. When the group is already a shared ledger, preparing the invite does not send the request that creates the group again.

#### Scenario: a new phone invites for the first time

- **WHEN** on a phone that has no device identity, "Invite with Link" is tapped on Brisbane's Members
- **THEN** the API receives three requests in order: a `POST` to `/devices`, a `PUT` with no body to `/groups/<Brisbane's group ID>`, and a `PUT` to `/groups/<Brisbane's group ID>/invites/<code>`, the three with the same device ID; Invite shows the invite link

#### Scenario: from then on, changes are written as events

- **WHEN** Brisbane is then renamed to "Brissie"
- **THEN** there is one more event waiting to upload, a group event, whose stamp's device ID is this phone's device ID, and the milliseconds of the version its name is based on are the corrected time at the moment "Invite with Link" was tapped

#### Scenario: a group that already has data

- **WHEN** Brisbane has Casey, Blake and the expense Dinner, "Invite with Link" is tapped, and the invite is created
- **THEN** the only event waiting to upload is the invite's, with no event for Dinner, the members or the categories; only when Dinner's title is afterwards changed to "Supper" is there one more event waiting to upload, an expense event

#### Scenario: using the corrected time

- **WHEN** the API's time is 10 minutes ahead of the phone's clock, "Invite with Link" is tapped on Brisbane, and after the invite is created, Brisbane is renamed
- **THEN** in the renaming event, the milliseconds of the version its name is based on are the phone's clock plus 600,000

#### Scenario: another group

- **WHEN** Brisbane is already a shared ledger, and "Invite with Link" is tapped on Tokyo's Members
- **THEN** the API receives the request that creates Tokyo and the request that creates Tokyo's invite, and does not receive a registration request again

#### Scenario: already a shared ledger

- **WHEN** after Brisbane's invite is revoked, "Invite with Link" is tapped again
- **THEN** the API receives only one more request, the request that creates an invite, and no request that creates the group

### Requirement: SHARING-93.1 The group key is stored in the secure store

WHEN a group is about to become a shared ledger, the mobile app SHALL first have its group key for key epoch 1: 32 bytes that `expo-crypto`'s `getRandomValues` or `getRandomBytesAsync` gives, never `getRandomBytes` or `Math.random`; it is stored in the entry in the secure store named `group-key.<group ID>.1`, whose value is 64 lowercase hexadecimal characters, set to be readable after the first unlock and to stay on this phone only (`AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`), and reading it needs no user authentication. When the secure store already has this entry, and its value is also 64 lowercase hexadecimal characters, the phone reuses it and generates no other. The group key is not written to the local data, and is not put in any request. IF the key cannot be stored in the secure store, THEN the mobile app SHALL not let the group become a shared ledger.

#### Scenario: after the first invite

- **WHEN** Brisbane's invite is created on a new phone
- **THEN** the secure store has two entries: the device identity's seed, and the entry named `group-key.<Brisbane's group ID>.1`; the latter's value is 64 lowercase hexadecimal characters, is the 32 bytes that `getRandomValues` or `getRandomBytesAsync` gave, was stored with `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`, and requires no user authentication; `getRandomBytes` was not used along the way

#### Scenario: the key is not in the local data or the requests

- **WHEN** Brisbane's invite is created
- **THEN** the group key cannot be found in the local data's files or in any request the API receives, whether as raw bytes, hexadecimal or Base64

#### Scenario: two groups

- **WHEN** Brisbane and Tokyo have each had an invite created
- **THEN** the secure store has one group key entry for each, with different values

#### Scenario: the entry already exists

- **WHEN** the secure store already has `group-key.<Brisbane's group ID>.1`, whose value is `000102…1e1f` in hexadecimal, and Brisbane is not a shared ledger yet; "Invite with Link" is tapped, and the invite is created
- **THEN** this entry's value is unchanged

#### Scenario: cannot be stored in the secure store

- **WHEN** on a phone that has a device identity, the secure store cannot be written to, and "Invite with Link" is tapped on Brisbane
- **THEN** Invite shows "Something went wrong. Try again later." (SHARING-106.2); Brisbane is not a shared ledger, and renaming it afterwards writes no event; once the secure store recovers and "Try Again" is tapped, the invite is created

### Requirement: SHARING-94.1 An invite's code, secret and link

WHEN creating an invite, the mobile app SHALL use 16 bytes that `expo-crypto`'s `getRandomValues` or `getRandomBytesAsync` gives as the code, and another 32 bytes it gives as the secret after `#`, never `getRandomBytes` or `Math.random`; the two are each written in base64url without `=`, 22 and 43 characters respectively. The invite link is the API's URL, `/i/`, the code, `#` and the secret. Each invite's code and secret are newly generated.

#### Scenario: the link's form

- **WHEN** the API's URL is `https://api.example.test`, and Brisbane's invite is created
- **THEN** the link Invite shows is `https://api.example.test/i/`, 22 base64url characters, `#` and 43 base64url characters; the former part is the code in the path of the request that creates the invite, and decodes to the 16 bytes `expo-crypto` gave, and the latter part decodes to the 32 bytes `expo-crypto` gave

#### Scenario: every invite is different

- **WHEN** after Brisbane's invite is revoked, another one is created, and one is created for Tokyo too
- **THEN** the three invites' codes are all different, and so are the secrets after `#`

### Requirement: SHARING-95.2 The request that creates an invite carries the encrypted card

WHEN creating an invite, the mobile app SHALL send the request that creates an invite (SHARING-77.1): the path carries the group ID and the code, and the body is the card's cursor and the card. The card is the ciphertext of the card content encrypted with the card key (SHARING-1.1): the card key is derived from those 32 bytes after `#`, with the purpose `shared-expense/invite/card/v1` and no salt (SHARING-12.1); the nonce is 24 bytes that `expo-crypto` gives, a new one for each encryption; the associated data is `shared-expense/invite/card/v1`, a newline (`0x0A`) and the code, encoded in UTF-8. The card content is a JSON object (JavaScript's `JSON.stringify`, with no extra spaces, encoded in UTF-8) with two fields in order: `name` is the group name; `members` lists each member of the group in the order of Members (GROUPS-24.5), each with, in order, `id` (the member ID), `name` (the member name) and `hasDevice` (`true` when this member has a phone, otherwise `false`: the member stores a user ID, or a record of another phone in this shared ledger's roster represents them, whatever that record's user ID is, sync's SYNC-251.2). Former members are not on the card. The card's cursor is this phone's cursor in this group (sync), and is 0 when it has not yet downloaded this group's events.

#### Scenario: Brisbane's card

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, and "Invite with Link" is tapped
- **THEN** the body of the request that creates the invite is `{"cursor":0,"card":"<hexadecimal>"}`; decrypting the card with the card key derived from the secret after `#` in the link and with the associated data above gives `{"name":"Brisbane","members":[{"id":"<Taylor's member ID>","name":"Taylor","hasDevice":true},{"id":"<Casey's member ID>","name":"Casey","hasDevice":false},{"id":"<Blake's member ID>","name":"Blake","hasDevice":false}]}`; the card's 2nd to 25th bytes are the 24 bytes `expo-crypto` gave

#### Scenario: a former member

- **WHEN** after Blake is removed from Brisbane, "Invite with Link" is tapped
- **THEN** the card's `members` has only Taylor and Casey

#### Scenario: your name in the group

- **WHEN** after your member in Brisbane is renamed to "Tay", "Invite with Link" is tapped
- **THEN** on the card, your member's `name` is "Tay", and its `hasDevice` is `true`

#### Scenario: another phone represents a member with your user ID

- **WHEN** Brisbane's roster record `phone-b` represents Casey, and its user ID is this phone's user ID, so Casey stores no user ID, and Casey's row on Members has no second line (SYNC-251.2, groups' GROUPS-24.5); "Invite with Link" is tapped
- **THEN** on the card, Casey's `hasDevice` is `true`, and Blake's is `false`

### Requirement: SHARING-96.1 The secret after `#` does not leave the phone

The mobile app SHALL put neither the secret after `#` nor the card key in any request: they are not in the URL, the signed request's fields or the body, whether as raw bytes, hexadecimal or Base64. The group name and member names do not appear in plaintext in any request either.

#### Scenario: creating, updating the card and revoking

- **WHEN** Brisbane has the member Casey, an invite is created, Brisbane is renamed to "Brissie" (SHARING-109.2), and then the invite is revoked
- **THEN** neither the secret after `#` nor the card key can be found in any request the API receives, nor can "Brisbane", "Brissie" or "Casey"

### Requirement: SHARING-97.1 Once the invite is created, stores it and writes its event

WHEN the API answers that the invite is created, the mobile app SHALL, in the same SQLite transaction, store this invite—the code, the secret after `#` and the expiry time the API answered—and write the invite's first event (SYNC-80.2, SYNC-21.1), and also remove in this transaction the copy of the code and secret stored before the request was sent (SHARING-105.1); if any of them cannot be stored, none of them is kept, and that copy is still there. When the API does not answer that the invite is created, the phone stores no invite and writes no event.

#### Scenario: the invite's event

- **WHEN** at T, Brisbane's "Invite with Link" is tapped, and the invite is created
- **THEN** there is exactly one event waiting to upload, belonging to Brisbane: the record's kind is invite, the record's ID is the code, the value of the "link" unit is the secret after `#` and the expiry time T+604,800,000, with no version it is based on; the stamp's milliseconds are T, and its device ID is this phone's device ID

#### Scenario: not created

- **WHEN** the request that creates the invite gets no response
- **THEN** there are no events waiting to upload

### Requirement: SHARING-98.1 Invite shows the invite's link and QR code

WHILE Invite shows an invite, the mobile app SHALL show, from top to bottom: this invite link's QR code, with the accessibility label "Invite link QR code"; the text of the whole invite link; a button with the role button and the accessibility label "Share Link"; "Anyone with this link can ask to join. A member has to approve each request."; "Expires " followed by the expiry time's date in the phone's time zone, in the phone region's date format (LEDGER-30.2); and a button with the role button and the accessibility label "Revoke Link".

#### Scenario: Brisbane's invite

- **WHEN** the phone's region is the United States and its time zone is `Asia/Taipei`, and Brisbane's invite is created at T
- **THEN** Invite has, from top to bottom, a QR code whose content is the whole link, the whole link, "Share Link", "Anyone with this link can ask to join. A member has to approve each request.", "Expires Nov 25, 2026" and "Revoke Link"

#### Scenario: the expiry date follows the phone's time zone

- **WHEN** the phone's time zone is `America/Los_Angeles`, and the invite's expiry time is `2026-11-25T06:32:00Z`
- **THEN** "Expires Nov 24, 2026" is shown

### Requirement: SHARING-99.1 Tapping Share Link hands the link to the share sheet

WHEN the user taps "Share Link" on Invite, the mobile app SHALL open the share sheet, and hand it only the whole invite link as its content, with no other text.

#### Scenario: sharing

- **WHEN** "Share Link" is tapped on Brisbane's Invite
- **THEN** the share sheet opens once, its content is the link on Invite, `#` and the secret after it included, and there is no other text

### Requirement: SHARING-100.1 Shows a valid invite directly when there already is one

WHEN preparing the invite, and this phone stores a valid invite of this group, the mobile app SHALL show it directly, sending no network request for it, and the same holds with no network; the same also holds after the app is relaunched, and when the invite came from applying another phone's event (SYNC-81.1). When it stores more than one valid invite, it shows the one with the latest expiry time, and, when they are equally late, the one whose code is greater when compared character by character.

#### Scenario: opened again

- **WHEN** after Brisbane's invite is created, Invite is closed, and "Invite with Link" is tapped again
- **THEN** Invite shows the same link; the API receives no more requests

#### Scenario: no network

- **WHEN** then the phone has no network, the app is relaunched, and "Invite with Link" is tapped on Brisbane's Members
- **THEN** Invite shows the same link

#### Scenario: two valid invites

- **WHEN** Brisbane stores an invite this phone created, whose expiry time is T+604,800,000; an event of another phone creating another invite, whose expiry time is T+604,860,000, is applied; then Invite is opened again
- **THEN** the link of the one another phone created is shown

### Requirement: SHARING-101.1 Creates a new invite when every stored invite has expired

WHEN preparing the invite, and this group is a shared ledger, and none of the invites this phone stores for it is valid—the corrected time is not earlier than the expiry time—or it stores none, the mobile app SHALL create a new invite, with a new code and a new secret after `#`.

#### Scenario: one millisecond before expiry

- **WHEN** Brisbane's invite is created at T, and "Invite with Link" is tapped when the phone's clock is T+604,799,999
- **THEN** Invite shows the original link, and the API receives no more requests

#### Scenario: after expiry

- **WHEN** "Invite with Link" is tapped when the phone's clock is T+604,800,000
- **THEN** the API receives a request that creates an invite, whose code differs from the original one; Invite shows the new link and "Expires Dec 2, 2026"; there is one more event waiting to upload, the new invite's event

### Requirement: SHARING-102.1 Revoking an invite

WHEN the user taps "Revoke Link" on Invite, the mobile app SHALL first show an alert: the title "Revoke Link?", the message "People who haven't joined yet won't be able to use this link.", and the buttons "Cancel" and the destructive "Revoke". Only when "Revoke" is tapped does it send the request that revokes this invite (SHARING-82.1); once the API answers that it is revoked, it deletes this stored invite and writes the event permanently deleting it (SYNC-80.2) in the same SQLite transaction, then closes Invite and returns to Members. Tapping "Cancel" does nothing.

#### Scenario: revoking

- **WHEN** "Revoke Link" is tapped on Brisbane's Invite, and then "Revoke"
- **THEN** the API receives a `DELETE` with no body to `/groups/<Brisbane's group ID>/invites/<code>`; there is one more event waiting to upload, an event permanently deleting this invite; Invite closes, and Members is shown

#### Scenario: inviting again after revoking

- **WHEN** "Invite with Link" is tapped next
- **THEN** the API receives the request that creates an invite, with a new code; Invite shows the new link

#### Scenario: tapping Cancel

- **WHEN** "Cancel" is tapped in the alert
- **THEN** the API receives no request that revokes it, Invite still shows the original link, and no more events are written

### Requirement: SHARING-103.1 The invite stays when revoking does not succeed

IF the request that revokes the invite gets no answer that it is revoked, or the API answers that it is revoked but the local data cannot be written to, THEN the mobile app SHALL keep this invite, write no event, keep showing it on Invite, and show an alert titled "Unable to Revoke Link": when there is no response, the message is "Connect to the internet and try again.", and otherwise "Something went wrong. Try again later.". It can be revoked again afterwards.

#### Scenario: no network

- **WHEN** the phone has no network, "Revoke Link" is tapped on Invite, and then "Revoke"
- **THEN** "Unable to Revoke Link" shows, with the message "Connect to the internet and try again."; Invite still shows the original link, and no more events are written

#### Scenario: the API refuses

- **WHEN** the API refuses the request that revokes it, with the reason not a member
- **THEN** "Unable to Revoke Link" shows, with the message "Something went wrong. Try again later."; Invite still shows the original link

#### Scenario: the API revoked it, but the phone cannot store it

- **WHEN** the API answers that it is revoked, but the local data cannot be written to at that moment; after it recovers, "Revoke Link" and "Revoke" are tapped again
- **THEN** first "Unable to Revoke Link" shows, with the message "Something went wrong. Try again later.", Invite still shows the original link, and no more events are written; after revoking again, Invite closes, and there is one more event waiting to upload, an event permanently deleting this invite

### Requirement: SHARING-104.1 Explains that inviting needs a connection when the API cannot be reached

IF a request gets no response while the invite is being prepared—there is no network, the API cannot be reached, or the app was built without the API's URL—THEN the mobile app SHALL show on Invite "Connect to the internet to invite people to this group." and a button with the role button and the accessibility label "Try Again", and no link; the steps already done stay done, and when "Try Again" is tapped or "Invite with Link" is next tapped, it continues from the step not yet done. Bookkeeping is not affected: this group's data and other data can still be added and changed as usual (ADR-0005).

#### Scenario: no network

- **WHEN** the phone has no network, and "Invite with Link" is tapped on Brisbane's Members
- **THEN** Invite shows "Connect to the internet to invite people to this group." and "Try Again", with no link; Brisbane is not a shared ledger; after Invite is closed, an expense added in Brisbane is saved, and no event is written

#### Scenario: trying again once online

- **WHEN** then the phone has a network, and "Invite with Link" is tapped again
- **THEN** Invite shows the invite link

#### Scenario: the response to creating the group is not received

- **WHEN** the API created the group, but the response did not reach the phone; afterwards "Try Again" is tapped on Invite
- **THEN** first "Connect to the internet to invite people to this group." is shown, and Brisbane is not a shared ledger yet; after the tap, the API receives the request that creates this group again, and Invite shows the invite link

#### Scenario: the response to creating the invite is not received

- **WHEN** the API created the invite, but the response did not reach the phone
- **THEN** Invite shows "Connect to the internet to invite people to this group."; Brisbane is already a shared ledger, and renaming it writes an event

#### Scenario: without the API's URL

- **WHEN** the app was built without the API's URL, and "Invite with Link" is tapped on Brisbane's Members
- **THEN** Invite shows "Connect to the internet to invite people to this group."; the app sends no network request

### Requirement: SHARING-105.1 Creating an invite with no result uses the same code when it is tried again

WHEN creating an invite, the mobile app SHALL store this attempt's code and the secret after `#` in the local data before sending the request; IF this request gets no answer from the API, is refused by the checks on signed requests (for example, too many requests or clock, SHARING-31.2), gets a response the phone cannot read, or the API answers that the invite is created but the invite could not be stored in the local data (SHARING-97.1), THEN the next time the invite for this group is prepared, it sends again with the same code and secret, also after the app is relaunched, so an invite the API has already created does not become an invite whose secret nobody has. This stored copy is removed at only two moments: in the transaction in which the invite is stored, and when the invite API refuses this request with a reason of its own, that is, invite exists, no such invite, not a member or invalid body (SHARING-79.1, SHARING-80.1, SHARING-85.1, SHARING-86.1).

#### Scenario: trying again

- **WHEN** the API creates the invite, but the response does not reach the phone; afterwards "Try Again" is tapped on Invite
- **THEN** the second request that creates an invite the API receives has the same path as the first; the link Invite shows has this code in it

#### Scenario: after a relaunch

- **WHEN** the API creates the invite, but the response does not reach the phone; the app is relaunched, and "Invite with Link" is tapped on Brisbane's Members
- **THEN** the request that creates an invite the API receives has the same path as the one before the relaunch

#### Scenario: stopped by too many requests when trying again

- **WHEN** the API creates the invite, but the response does not reach the phone; when "Try Again" is tapped, the request that creates an invite is refused with the reason too many requests, and is still refused when it is sent again after the wait; afterwards "Try Again" is tapped again
- **THEN** when it is refused, Invite shows "Something went wrong. Try again later." (SHARING-106.2); the last request that creates an invite to be sent has the same path as the first, and Invite shows this code's link

#### Scenario: the API creates the invite, but the phone cannot store it

- **WHEN** the API answers that the invite is created, but the local data cannot be written at that moment; after it recovers, "Try Again" is tapped on Invite
- **THEN** first "Something went wrong. Try again later." shows (SHARING-106.2), and there are no events waiting to upload; after the tap, the second request that creates an invite the API receives has the same path as the first, Invite shows this code's link, and there is exactly one event waiting to upload

### Requirement: SHARING-106.2 The explanation when the invite cannot be prepared

IF, when preparing the invite, the API's answer is not that it is created, or something cannot be stored, THEN the mobile app SHALL show an explanation in Invite, and no link:

- Creating the group or creating the invite is refused with the reason not a member (for example, the group ID is already another phone's group, SYNC-47.2), or this phone's authorization has lapsed (SHARING-29.1): "This group can't be shared from this phone.", with no "Try Again".
- Creating the invite is refused with the reason invite exists: "Another member has already created an invite link. It appears here after this phone syncs." and "Try Again".
- Creating the group is refused with the reason too many groups (SYNC-378.1): "This phone can share up to 5 groups in 24 hours. Try again later.", with no "Try Again". The app does not send the request that creates the group again on its own, and does not record how long to wait: as SHARING-92.1 says, the group does not become a shared ledger, its data are all still there, and expenses can be recorded in it as usual; the next time "Invite with Link" is tapped, preparing the invite carries on as usual from the step of creating the group.
- Creating the invite is refused with the reason no such invite: the app sends again with a new code and secret; when that is refused again, with the reason no such invite again, it follows the next item, and with another reason, it follows the item for that reason. Only a refusal that carries this reason counts: a 404 that carries no reason is a response the phone cannot read.
- Any other case (registering does not succeed, too many requests, a response the phone cannot read, something cannot be stored in the secure store or the local data): "Something went wrong. Try again later." and "Try Again".

#### Scenario: the group ID is already another phone's group

- **WHEN** the API refuses the request that creates Brisbane, with the reason not a member
- **THEN** Invite shows "This group can't be shared from this phone.", with no "Try Again"; Brisbane is not a shared ledger, and expenses can be recorded in it as usual

#### Scenario: authorization has lapsed

- **WHEN** this phone's authorization has lapsed, and "Invite with Link" is tapped on Brisbane's Members
- **THEN** Invite shows "This group can't be shared from this phone."; the app makes no network request

#### Scenario: another member has already created an invite

- **WHEN** Brisbane is a shared ledger, this phone does not store an invite for it, and the API refuses the request that creates an invite, with the reason invite exists
- **THEN** Invite shows "Another member has already created an invite link. It appears here after this phone syncs." and "Try Again"; no event is written

#### Scenario: that invite's event is applied afterwards

- **WHEN** next, another phone's event creating an invite is applied, and "Try Again" is tapped
- **THEN** Invite shows that invite's link, and the API receives no further request that creates an invite

#### Scenario: the code has been used

- **WHEN** the API refuses the first request that creates an invite, with the reason no such invite
- **THEN** the API next receives the second request that creates an invite, with a different code; Invite shows the second code's link

#### Scenario: other refusals

- **WHEN** the API refuses registering, with the reason too many registrations; or refuses creating the group, with the reason too many requests, and still refuses it when it is sent again after the wait; or answers the request that creates an invite with 500, with a 404 that carries no reason, or with 200 and a body that is not the response that the invite is created
- **THEN** Invite shows "Something went wrong. Try again later." and "Try Again" in each case

#### Scenario: too many groups

- **WHEN** Brisbane has Casey and the expense Dinner; "Invite with Link" is tapped on its Members, and the API refuses the request that creates Brisbane, with the reason too many groups, saying to wait 86,390,000 milliseconds
- **THEN** Invite shows "This phone can share up to 5 groups in 24 hours. Try again later.", with no "Try Again" and no link; the API receives only two requests in all, the registration and one request that creates a group; apart from this phone's device ID, the registered flag and the clock offset (SHARING-20.1), the local data is the same as before "Invite with Link" was tapped: Brisbane is not a shared ledger, and Casey and Dinner are still there; the secure store has no group key for it; after Invite is closed, an expense added in Brisbane can be saved, and no event is written

#### Scenario: Invite with Link tapped again afterwards

- **WHEN** next, the API answers as usual, and "Invite with Link" is tapped again on Brisbane's Members
- **THEN** the API receives one more request that creates Brisbane, with the same path as the refused one, and receives no further registration request; Invite shows the invite link, Brisbane is a shared ledger, and Casey and Dinner are still there

#### Scenario: the too-many-groups refusal is malformed

- **WHEN** the API refuses the request that creates Brisbane with the status code 429 and the body `{"error":"too-many-groups","retryAfterMs":0}`, or `{"error":"too-many-groups"}`
- **THEN** this is a response the phone cannot read: Invite shows "Something went wrong. Try again later." and "Try Again"

### Requirement: SHARING-107.1 A group with more than 20 members cannot become a shared ledger

IF, when preparing the invite, the group is not a shared ledger yet and it has more than 20 members, former members not counted, THEN the mobile app SHALL make no network request, not let the group become a shared ledger, and show "A shared group can have up to 20 members. Remove members to invite people." in Invite, with no "Try Again"; with exactly 20, it prepares the invite as usual.

#### Scenario: 21 members

- **WHEN** Brisbane has you and 20 members, is not a shared ledger yet, and "Invite with Link" is tapped
- **THEN** Invite shows "A shared group can have up to 20 members. Remove members to invite people."; the app makes no network request, and Brisbane is not a shared ledger

#### Scenario: after one is removed

- **WHEN** next, one member is removed, and "Invite with Link" is tapped again
- **THEN** Invite shows the invite link, and the card has 20 members

### Requirement: SHARING-108.1 People cannot be invited when the card is too large

IF preparing the invite has to create an invite (SHARING-92.1, SHARING-101.1), and the card would be more than 65,536 bytes, that is, the card content's byte count plus the 41 bytes encryption adds exceeds it, THEN the mobile app SHALL make no network request, not let a group that is not a shared ledger yet become one, and show "The group and member names are too long to invite people. Shorten them and try again." in Invite, with no "Try Again".

#### Scenario: exactly 65,536 bytes

- **WHEN** in a group with only you, the group name's length makes the card exactly 65,536 bytes, and "Invite with Link" is tapped
- **THEN** the invite is created

#### Scenario: one byte more

- **WHEN** the group name has one more character, and "Invite with Link" is tapped
- **THEN** Invite shows "The group and member names are too long to invite people. Shorten them and try again."; the app makes no network request, and the group is not a shared ledger

#### Scenario: a valid invite already exists

- **WHEN** in a shared ledger that stores a valid invite, the group name and member names have since grown so long that the card would be more than 65,536 bytes, and "Invite with Link" is tapped
- **THEN** Invite shows the stored invite as usual (SHARING-100.1), and not this sentence

### Requirement: SHARING-109.2 Updates the card when the group name or the members change

WHEN the group name, or the list, order or names of the group's members, or whether they have a phone (SHARING-95.2's `hasDevice`), changes on this phone (changed on this phone, or changed by applying a received event), and this phone stores a valid invite of this group, the mobile app SHALL send the request that creates an invite again with the new card, for the invite SHARING-100.1 would show (SHARING-78.1, SHARING-95.2), without waiting for the user to open Invite, and without showing any message. IF this request does not get the answer that the invite is created, THEN it sends again the next time these data change, or the next time the invite for this group is prepared. It does not send when these data have not changed; nor when the new card would be more than 65,536 bytes (SHARING-108.1), in which case it sends once the card no longer exceeds it.

#### Scenario: renaming the group

- **WHEN** after Brisbane's invite is created, Brisbane is renamed "Brissie"
- **THEN** the API receives one more request that creates an invite, with the same code as before; when its card is decrypted, `name` is "Brissie"; the card's nonce differs from the previous card's; no alert shows

#### Scenario: members change

- **WHEN** next, Dana is added, Casey is renamed "Casey Lee", and then Blake is removed
- **THEN** the API receives three more requests that create an invite; the card of the last one has Taylor, Casey Lee and Dana, in that order

#### Scenario: applying another phone's event

- **WHEN** another phone's event adding Evan to Brisbane is applied
- **THEN** the API receives one more request that creates an invite; the card's last member is Evan, and `hasDevice` is `false`

#### Scenario: renamed with no network

- **WHEN** while the phone has no network, Brisbane is renamed "Bris"; afterwards the phone has a network, and "Invite with Link" is tapped
- **THEN** no alert shows on the rename; after the tap, the API receives one request that creates an invite, whose card's `name` is "Bris"; Invite shows the original link

#### Scenario: the card does not change

- **WHEN** after Brisbane's invite is created, an expense of Brisbane is added, a category is added, and Invite is closed and opened again
- **THEN** the API receives no further request

#### Scenario: no valid invite

- **WHEN** after Brisbane's invite is revoked, Brisbane is renamed; or after the invite expires, Brisbane is renamed
- **THEN** the API receives no request that creates an invite

#### Scenario: refused

- **WHEN** the API refuses the request that updates the card, with the reason no such invite
- **THEN** no alert shows, the stored invite is unchanged, and no further event is written

#### Scenario: the card is too large

- **WHEN** after Brisbane's invite is created, the group name is changed to 40,000 characters, then your member name is changed to 40,000 characters, and afterwards the member name is changed back to "Tay"
- **THEN** after the group name is changed, the API receives the new card; after the member name is changed, the API receives no further request that creates an invite, and no alert shows; after the change back to "Tay", the API receives the new card, which holds the 40,000-character group name and "Tay"

#### Scenario: another phone represents a member with your user ID

- **WHEN** this phone stores a valid invite of Brisbane; the first event of roster record `phone-b` is applied, in which it represents Casey with this phone's user ID, so Casey stores no user ID (sync's SYNC-251.2)
- **THEN** this phone sends the request that creates an invite again, and in the new card Casey's `hasDevice` is `true`

### Requirement: SHARING-110.1 (manual) Scanning the QR code and sharing the link

WHEN the user gives the invite to someone else on a real phone, the mobile app SHALL let the share sheet send the full invite link, and let the QR code on Invite open the same link when another phone's camera scans it.

#### Scenario: once each on iPhone and Android

- **WHEN** on a phone with a build installed that connects to an environment, "Invite with Link" is tapped for a group, and "Share Link" is tapped to send it to another phone with a messaging app; the QR code on Invite is then scanned with that other phone's camera; on Android, the back button is also pressed
- **THEN** the share sheet opens; the message received is the full link, the secret after `#` included; the camera recognizes the same link, and tapping it opens the app's Join Group (SHARING-70.2, SHARING-71.2), or, on a phone without the app installed, opens the download page; Android's back button closes Invite and returns to Members

### Requirement: SHARING-111.1 An invite's request that gets no response in time is given up after 60 seconds

IF a request sent when preparing the invite, revoking the invite or updating the card (the request that registers this phone counts too) has not finished receiving its response 60 seconds after it was sent, THEN the mobile app SHALL give up that request and treat it as having got no response: preparing the invite follows SHARING-104.1 and SHARING-105.1, revoking follows SHARING-103.1, and updating the card follows SHARING-109.2. A response that arrives after the request is given up does not count: no invite is stored, no event is written, and what Invite shows does not change. Requests this phone sends afterwards do not wait for the one given up. Each request sent has its own 60 seconds: the time the API asks the phone to wait (SHARING-28.1) is not counted in them, and the retry sent after that wait or after the clock is corrected starts counting again.

#### Scenario: registering never gets a response

- **WHEN** Taylor's phone has no device identity yet; "Invite with Link" is tapped on Brisbane's Members, and the API never answers the registration request; 50 seconds pass; another 15 seconds pass; afterwards the API answers as usual, and "Try Again" is tapped
- **THEN** at 50 seconds, Invite's content is only "Creating link…"; after another 15 seconds, Invite shows "Connect to the internet to invite people to this group." and "Try Again", and Brisbane is not a shared ledger; after the tap, the API receives the second registration request, and Invite shows the invite link

#### Scenario: the response to creating the invite arrives only after it is given up

- **WHEN** the API creates the invite but does not answer that request; the API answers only after 65 seconds have passed; afterwards "Try Again" is tapped
- **THEN** at 65 seconds, Invite shows "Connect to the internet to invite people to this group." and "Try Again"; after the answer arrives, what Invite shows does not change, and there are no events waiting to upload; after the tap, the second request that creates an invite the API receives has the same path as the first, Invite shows this code's link, and there is exactly one event waiting to upload

#### Scenario: revoking never gets a response

- **WHEN** "Revoke Link" is tapped on Invite, and then "Revoke"; the API revokes the invite but never answers; 50 seconds pass; another 15 seconds pass
- **THEN** at 50 seconds, no other alert has shown; after another 15 seconds, "Unable to Revoke Link" shows, with the message "Connect to the internet and try again.", Invite still shows the original link, and no further event is written

#### Scenario: updating the card never gets a response

- **WHEN** after Brisbane's invite is created, Brisbane is renamed "Brissie", and the API never answers the request that updates the card; 65 seconds pass, the API has still not answered, and Brisbane is renamed "Bris"
- **THEN** no alert shows; the API receives one more request that creates an invite, with the same code as before, whose card's `name` is "Bris"

#### Scenario: each request has its own 60 seconds

- **WHEN** Taylor's phone has no device identity yet; "Invite with Link" is tapped on Brisbane's Members; the API answers the registration request only after 50 seconds, and the request that creates the group only after another 50 seconds
- **THEN** before the API answers the request that creates the group, Invite's content is only "Creating link…"; after it answers, Invite shows the invite link; the API receives only one registration request and one request that creates a group

### Requirement: SHARING-112.1 Sending a request

WHEN a registered phone sends the request that sends a request, its code is a valid invite's, this phone is not a member phone of that invite's group, and it has no request under this invite yet, the API SHALL record this request: the invite's code, this phone's device ID, the API's time and the content the request carries; and answer that the request is sent, with the response carrying the code.

#### Scenario: Casey's phone requests to join Brisbane

- **WHEN** Casey's phone sends `PUT /invites/3q2-7wEjRWeJq83vEjRWeA/request` at T+1,000, with the body `{"request":"<request P in hexadecimal>"}`
- **THEN** the API answers that the request is sent (200), and the response is `{"code":"3q2-7wEjRWeJq83vEjRWeA"}`; request P can be found in the database, exactly one copy

#### Scenario: two phones each send a request

- **WHEN** Casey's phone sends request P, and another phone sends request Q
- **THEN** each of the two is answered that the request is sent; the database has one copy each of requests P and Q

#### Scenario: the smallest and the largest content

- **WHEN** Casey's phone sends a 41-byte request, and another phone sends a 65,536-byte request
- **THEN** each of the two is answered that the request is sent

#### Scenario: one phone requests to join two groups

- **WHEN** Taylor's phone has also created Tokyo and its invite with code B; Casey's phone sends request P under code A, and request Q under code B
- **THEN** each of the two is answered that the request is sent; the database has one copy each of requests P and Q

#### Scenario: another group's member phone

- **WHEN** Casey's phone has created Tokyo, and is Tokyo's member phone; it sends request P under code A
- **THEN** the API answers that the request is sent

### Requirement: SHARING-113.1 Sending again replaces the request's content

WHEN a phone sends the request that sends a request, with the code of a valid invite, and this phone already has a request under this invite, the API SHALL replace that request's content with the content the request carries, so that there is still only one request, and answer that the request is sent; so a phone that got no response can send it again. When several requests from the same phone that send a request arrive together, each one is answered that the request is sent, and only one request is kept.

#### Scenario: sent again as it is

- **WHEN** Casey's phone sends request P under code A, then sends request P again
- **THEN** each of the two times, the API answers that the request is sent; the database has exactly one copy of request P

#### Scenario: replaced with other content

- **WHEN** then Casey's phone sends request Q under code A
- **THEN** the API answers that the request is sent; the database has exactly one copy of request Q, and request P cannot be found in it

#### Scenario: arriving together

- **WHEN** five requests from Casey's phone that send request P under code A arrive together
- **THEN** each of the five is answered that the request is sent; the database has exactly one copy of request P

### Requirement: SHARING-114.1 Without this valid invite, no request is accepted

IF the code of the request that sends a request is not a valid invite's, THEN the API SHALL refuse it, with the reason no such invite, and not store the content the request carries; a code the API has not seen, an expired invite and a revoked invite get exactly the same response.

#### Scenario: three kinds of code

- **WHEN** code A's invite has been revoked, code B's invite has expired, and code C is a code the API has not seen; Casey's phone sends request P once under each
- **THEN** each of the three requests is refused, with the reason no such invite (404), and the responses are exactly the same; request P cannot be found in the database

#### Scenario: one millisecond before expiry and the millisecond of expiry

- **WHEN** code A's invite was created at T; Casey's phone sends request P at T+604,799,999, and another phone sends request Q at T+604,800,000
- **THEN** request P is sent; request Q is refused, with the reason no such invite

### Requirement: SHARING-115.1 A member phone cannot request

IF the request that sends a request comes from a member phone of that invite's group, THEN the API SHALL refuse it, with the reason already a member, and not store the content the request carries; the response has only the reason, without the group ID.

#### Scenario: the phone that created the group

- **WHEN** Taylor's phone sends request P under code A
- **THEN** it is refused, with the reason already a member (409), and the response is `{"error":"already-a-member"}`; request P cannot be found in the database

#### Scenario: another member phone

- **WHEN** Casey's phone is a member phone of Brisbane, and it sends request P under code A
- **THEN** it is refused, with the reason already a member

### Requirement: SHARING-116.1 An invite has at most 20 requests

IF the request that sends a request comes from a phone that has no request under this invite yet, and this invite already has 20 requests, THEN the API SHALL refuse it, with the reason requests full, and not store the content the request carries. A phone that already has a request replaces its content as usual (SHARING-113.1); after a request is cancelled, there is room for a new one again. When several phones request at the same time, an invite still never has more than 20 requests.

#### Scenario: the 21st phone

- **WHEN** 20 other phones have each sent a request under code A, and Casey's phone sends request P under code A
- **THEN** it is refused, with the reason requests full (409), and the response is `{"error":"requests-full"}`; request P cannot be found in the database

#### Scenario: a phone that already has a request sends again

- **WHEN** then one of those 20 phones sends request Q under code A
- **THEN** the API answers that the request is sent; the database has exactly one copy of request Q

#### Scenario: after one is cancelled

- **WHEN** then another of those 20 phones cancels its request, and Casey's phone sends request P again
- **THEN** the request is cancelled; request P is sent

#### Scenario: requesting the last place at the same time

- **WHEN** code A already has 19 requests, and three phones that have no request yet each send one request at the same time
- **THEN** exactly one is answered that the request is sent, and the other two are refused, with the reason requests full

#### Scenario: another invite's requests do not count

- **WHEN** code A already has 20 requests; Taylor's phone has also created Tokyo and its invite with code B, and Casey's phone sends request P under code B
- **THEN** the API answers that the request is sent

### Requirement: SHARING-117.2 Cancelling a request

WHEN a registered phone sends the request that cancels a request, the API SHALL no longer keep this phone's request under this invite, and answer that the request is cancelled, the response carrying the code; other phones' requests do not change. When this phone has no request under this invite—it never sent one, it has already cancelled it, the invite has expired or been revoked, or the API has not seen this code—the API only answers that the request is cancelled, and changes nothing. IF the API keeps an approved handover of this phone under this code (SHARING-173.2), even after the invite has expired or been revoked, or this code is a valid invite's code and this phone is a member phone of that invite's group, THEN the API SHALL refuse it, with the reason already a member, and change nothing: its request has already been approved, there is nothing to cancel, and the mobile app asks for the result instead (SHARING-143.2). A malformed cancellation is first refused as SHARING-118.1 says.

#### Scenario: cancelling

- **WHEN** Casey's phone has sent request P under code A, and another phone has sent request Q; Casey's phone sends `DELETE /invites/3q2-7wEjRWeJq83vEjRWeA/request`, with no body
- **THEN** the API answers that the request is cancelled (200), and the response is `{"code":"3q2-7wEjRWeJq83vEjRWeA"}`; request P cannot be found in the database, and there is still exactly one copy of request Q

#### Scenario: cancelling again

- **WHEN** then Casey's phone sends the request that cancels a request again
- **THEN** the API answers that the request is cancelled; there is still exactly one copy of request Q

#### Scenario: requesting again after cancelling

- **WHEN** then Casey's phone sends request R under code A
- **THEN** the API answers that the request is sent; the database has exactly one copy of request R

#### Scenario: codes with no request

- **WHEN** code A's invite has been revoked, code B's invite has expired, and code C is a code the API has not seen; Casey's phone sends the request that cancels a request once under each
- **THEN** each of the three is answered that the request is cancelled, and the database is unchanged

#### Scenario: a member phone

- **WHEN** Taylor's phone sends the request that cancels a request under code A
- **THEN** it is refused, with the reason already a member (409), the response is `{"error":"already-a-member"}`, and nothing is changed

#### Scenario: cancelling only after approval

- **WHEN** after Taylor's phone approves Casey (SHARING-173.2), Casey's phone sends the request that cancels a request under code A; later, code A is revoked, or the API's time reaches T+604,800,000, and it sends that request again
- **THEN** each time it is refused, with the reason already a member; Casey's phone is still a member phone, and when it asks for the result, it still gets approved (SHARING-183.1)

#### Scenario: a member phone cancels under an expired code

- **WHEN** after code A has expired, Taylor's phone sends the request that cancels a request under code A
- **THEN** the API answers that the request is cancelled, and changes nothing

### Requirement: SHARING-118.1 A request of the request API is malformed

IF a request of the request API is malformed, THEN the API SHALL refuse it, with the reason invalid body: the code is not 16 bytes written in base64url; the URL carries a query; the body for sending a request is not a JSON object with exactly one field, `request`, or `request` is not 41 to 65,536 bytes written in lowercase hexadecimal; or the request that cancels a request carries a body.

#### Scenario: the code's form

- **WHEN** Casey's phone sends a request and cancels a request with these codes: `3q2-7wEjRWeJq83vEjRWe`, one character short; `3q2-7wEjRWeJq83vEjRWeAA`, one character too many; `3q2-7wEjRWeJq83vEjRWeB`, whose last character is not one that 16 bytes written this way can end with; `3q2-7wEjRWe.q83vEjRWeA`, with a `.` in the middle; or `invite`
- **THEN** each is refused, with the reason invalid body (400)

#### Scenario: the body for sending a request

- **WHEN** Casey's phone sends a request under code A, with the body: 0 bytes, `{}`, an extra `"name":"Casey"`, an array, or text that is not JSON; `request` is a number, uppercase hexadecimal, an odd number of characters, 40 bytes or 65,537 bytes
- **THEN** each is refused, with the reason invalid body; code A has no request, and "Casey" cannot be found in the database

#### Scenario: carrying a query

- **WHEN** Casey's phone sends the request that sends a request and the request that cancels a request, each with `?x=1` after the URL
- **THEN** each is refused, with the reason invalid body

#### Scenario: a cancellation carrying a body

- **WHEN** Casey's phone has sent request P under code A, then sends the request that cancels a request, with the body `{}`
- **THEN** it is refused, with the reason invalid body; there is still exactly one copy of request P in the database

### Requirement: SHARING-119.1 The reason when a request of the request API has more than one problem

IF a request of the request API has more than one problem that would get it refused, THEN the API SHALL report the reason that comes first in this order: the checks on signed requests (SHARING-31.2); invalid body for its form (SHARING-118.1); no such invite (SHARING-114.1); already a member (SHARING-115.1); requests full (SHARING-116.1). A request refused for a reason other than the checks on signed requests has already passed those checks: it counts toward this device's request count (SHARING-37.1), and when sent again as it is, it is a replayed request (SHARING-36.1); apart from that, every invite and every request is the same as before the API received it.

#### Scenario: unsigned or unregistered

- **WHEN** the request that sends a request and the request that cancels a request carry none of the four fields of a signed request, or are signed by a phone not registered yet
- **THEN** each of the four requests is refused, with the reason signature, and the database is unchanged

#### Scenario: the form before the invite's state

- **WHEN** Casey's phone sends a request under code C, which the API has not seen, with the body `{}`
- **THEN** it is refused, with the reason invalid body, not no such invite

#### Scenario: the invite's state before whether it is a member

- **WHEN** code A's invite has been revoked, and Taylor's phone sends request P under code A
- **THEN** it is refused, with the reason no such invite, not already a member

#### Scenario: whether it is a member before requests full

- **WHEN** code A already has 20 requests, and Taylor's phone sends request P under code A
- **THEN** it is refused, with the reason already a member, not requests full

#### Scenario: a refused request uses up the nonce

- **WHEN** Casey's phone sends request P under code C and is refused, with the reason no such invite; afterwards the same request is sent again as it is
- **THEN** it is refused the second time, with the reason replayed

### Requirement: SHARING-120.1 About a request, the API stores only the code, the device ID, the time and the content

The API SHALL store about a request only: the invite's code, the requesting phone's device ID, the time it was received and the request's content; it stores none of the content refused requests carry, content that has been replaced, the content of cancelled requests, or the requests' other headers. The link's secret and the keys derived from it are in no request, so the API does not have them and cannot decrypt the request's content.

#### Scenario: the database after sending

- **WHEN** Casey's phone sends request P under code A, the request carrying `User-Agent: CaseysPhone/1.0` and `X-Applicant-Name: Casey-Lee`
- **THEN** request P can be found in the database, exactly one copy; `CaseysPhone` and `Casey-Lee` cannot be found

#### Scenario: content not stored

- **WHEN** Casey's phone sends request P under code A, then sends request Q, then cancels; Taylor's phone, a member phone, sends request R under code A
- **THEN** requests P, Q and R cannot be found in the database, whether as raw bytes, hexadecimal or Base64

### Requirement: SHARING-121.1 When an invite is revoked, its requests are no longer kept

WHEN a member phone revokes a valid invite (SHARING-82.1), the API SHALL no longer keep this invite's requests. An expired invite's requests no longer count: this group's later invites, whether the one before was revoked or expired, all start with no requests; an expired invite's requests are deleted by the cleanup (sync's SYNC-151.1).

#### Scenario: revoking

- **WHEN** Casey's phone and another phone have sent requests P and Q respectively under code A, and Taylor's phone revokes code A
- **THEN** requests P and Q cannot be found in the database

#### Scenario: a new invite after revoking

- **WHEN** code A already has 20 requests; Taylor's phone revokes code A, then creates an invite with code B; Casey's phone sends request P under code B
- **THEN** the API answers that the request is sent

#### Scenario: a new invite after expiry

- **WHEN** code A's invite was created at T and already has 20 requests; at T+604,800,000, Taylor's phone creates an invite with code B, and Casey's phone sends request P under code B
- **THEN** the API answers that the request is sent

### Requirement: SHARING-122.2 The same path with another method is not a request of the request API

IF a signed request goes to `/invites/<code>/request` with a method other than `PUT`, `DELETE` or `GET`, THEN the API SHALL treat it as a request whose path has no route, answer not found, and change no request. The same holds for `HEAD`: it is not asking for the result (SHARING-183.1), and the API has no request that reads a request's content for the requesting phone either.

#### Scenario: other methods

- **WHEN** Casey's phone has sent request P under code A, then sends to `/invites/3q2-7wEjRWeJq83vEjRWeA/request` a `HEAD`, and a `POST` and a `PATCH` that each carry the body for sending a request
- **THEN** each of the three requests gets not found (404), not any kind of refusal; there is still exactly one copy of request P in the database

### Requirement: SHARING-123.1 A malformed link cannot be used

IF Join Group opens for a malformed invite link—the link's code is not 16 bytes written in base64url, or the link's secret is not 32 bytes written in base64url, for example when only the part before `#` was copied—THEN the mobile app SHALL make Join Group's content only "This invite link can't be used. Ask the person who sent it to send it again.", make no network request, create no device identity, and keep the local data and the secure store as they were before the link was received.

#### Scenario: no part after `#`

- **WHEN** the system hands over `https://api.example.test/i/3q2-7wEjRWeJq83vEjRWeA`, or the same link with one more `#` at the end
- **THEN** Join Group's content is only "This invite link can't be used. Ask the person who sent it to send it again."; the app has sent no network request, this phone has no device identity, the secure store is empty, and the local data is unchanged

#### Scenario: an incomplete secret

- **WHEN** the system hands over Brisbane's link without its last character, with one more `A` at the end, or with its last character replaced by `9`
- **THEN** each time it is this sentence, and the app has sent no network request

#### Scenario: a wrong code

- **WHEN** the system hands over `https://api.example.test/i/abc#AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8`, `https://api.example.test/i/#AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8` or `https://api.example.test/i/3q2-7wEjRWeJq83vEjRWeA/x#AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8`
- **THEN** each time it is this sentence, and the app has sent no network request

#### Scenario: a link carrying a query can be used as usual

- **WHEN** the system hands over `https://api.example.test/i/3q2-7wEjRWeJq83vEjRWeA?openExternalBrowser=1#AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8`, or `shared-expense-tracker://i/3q2-7wEjRWeJq83vEjRWeA#AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8`
- **THEN** Join Group shows Brisbane's form

### Requirement: SHARING-124.1 Reads the invite when a well-formed link is opened

WHEN Join Group opens for a well-formed link, and this phone does not store a request under this code (SHARING-131.2), the mobile app SHALL read the invite: send a `GET /invites/<the link's code>` to the API's URL, with none of the four fields of a signed request and no body, whatever the link's host is; it creates no device identity and does not register. Reading the invite is not sending a request, so each time it sends only this one request: when it gets a refusal that carries a reason, it does not correct the clock and send again (SHARING-27.2), nor wait and send again (SHARING-28.1); those two cover only signed requests. While there is no result yet, Join Group's content is only "Loading invite…". When, while reading the invite has no result yet, Join Group is closed or changed to another link (SHARING-73.2), an answer that arrives only afterwards SHALL be ignored: it does not open Join Group or the group's screen, does not change what Join Group shows, and leaves no data.

#### Scenario: a new phone opens Brisbane's link

- **WHEN** Brisbane's link is opened
- **THEN** the API receives only one request: a `GET` to `/invites/3q2-7wEjRWeJq83vEjRWeA`, with none of the four fields of a signed request and no body; Join Group shows Brisbane's form; this phone has no device identity, and the secure store is empty

#### Scenario: no result yet

- **WHEN** the API has not yet answered the request that reads the invite
- **THEN** Join Group's content is only "Loading invite…"

#### Scenario: the link's host is not the API's

- **WHEN** the system hands over `https://other.example.org/i/3q2-7wEjRWeJq83vEjRWeA#AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8`
- **THEN** the request that reads the invite goes to `https://api.example.test`, and no request goes to any other host; Join Group shows Brisbane's form

#### Scenario: closing with no result yet

- **WHEN** while the API has not yet answered the request that reads the invite, "Close" is tapped, and only afterwards does the API answer
- **THEN** Join Group does not open again; this phone has no device identity, and the local data is unchanged

### Requirement: SHARING-125.2 Shows the group name and the members once the invite is read

WHEN the API returns the invite, and its card can be decrypted with the card key derived from the link's secret and the card's associated data (SHARING-95.2), the mobile app SHALL show the form on Join Group, from top to bottom: the group name; the name field, with the accessibility label "Your name" and your name brought in, showing "Enter your name" when it has no text; "Join as"; a row with the role button and the accessibility label "New Member", which is not there when the card has 20 or more members (SHARING-129.2); one row for each member on the card, in the card's order, each row a button with the role button: the row of a member without a phone shows the member's name, and its accessibility label is the member's name; the row of a member with a phone shows the member's name and "Already joined", its accessibility label is the member's name, a comma, a space and "Already joined", and choosing it is to take over this member (SHARING-320.1); "A member of this group has to approve your request.", replaced by SHARING-320.1's sentence while a member with a phone is chosen; and a button with the role button and the accessibility label "Send Request". Among the "New Member" row and the member rows, at most one row is chosen at a time (for which row is chosen by default, see SHARING-126.1 and SHARING-129.2): the chosen row has a checkmark icon on its right, the SF Symbol `checkmark` on iOS and Material Symbols' `check` on Android, and its accessibility state is selected; the other rows have no checkmark; tapping one of these rows chooses it instead.

#### Scenario: Brisbane's form

- **WHEN** Brisbane's link is opened
- **THEN** Join Group has, from top to bottom, "Brisbane", the name field with the content "Dana", "Join as", "New Member", "Taylor" and "Already joined", "Casey", "Blake", "A member of this group has to approve your request." and "Send Request"; "New Member", "Taylor, Already joined", "Casey" and "Blake" are all buttons, and the one chosen is "New Member"

#### Scenario: no name yet

- **WHEN** a phone that has never saved a name opens Brisbane's link
- **THEN** the name field is empty and shows "Enter your name"

#### Scenario: every member has a phone

- **WHEN** Tokyo's link is opened
- **THEN** the member rows are only "New Member" and the button with the accessibility label "Taylor, Already joined"

#### Scenario: choosing another row

- **WHEN** "Casey" is tapped on Brisbane's form, then "Blake"
- **THEN** first only "Casey" is chosen, and only its row has the checkmark; then only "Blake" is chosen, and the checkmark moves to its row

#### Scenario: choosing a member with a phone

- **WHEN** the "Taylor, Already joined" row is tapped on Brisbane's form
- **THEN** only Taylor's row is chosen, the checkmark is in its row, and "New Member" has no checkmark

#### Scenario: changing the name does not change your name

- **WHEN** the name field is changed to "Dana K.", and after sending the request, Settings is viewed
- **THEN** the name field in Settings is still "Dana"

### Requirement: SHARING-126.1 Chooses by default a member without a phone who has the same name

WHEN Join Group shows an invite's form, and the card has fewer than 20 members, the mobile app SHALL choose "New Member" by default; IF your name is the same name as a member without a phone on the card, THEN it SHALL choose that member by default, the one first on the card when there are several, and the same holds when the card has 20 or more members (SHARING-129.2). After that, the choice changes only when the user taps: changing the name field does not change the chosen row.

#### Scenario: the same name

- **WHEN** a phone whose name is "casey" opens Brisbane's link
- **THEN** the one chosen is "Casey", not "New Member"

#### Scenario: the same name as a member with a phone

- **WHEN** a phone whose name is "Taylor" opens Brisbane's link
- **THEN** the one chosen is "New Member"

#### Scenario: changing the name field

- **WHEN** a phone whose name is "Dana" opens Brisbane's link, and the name field is changed to "Casey"
- **THEN** the one chosen is still "New Member"

#### Scenario: two members with the same name

- **WHEN** the card has, in order, "Sam", without a phone, and another member without a phone, "sam", and a phone whose name is "Sam" opens its link
- **THEN** the one chosen is the earlier of them

### Requirement: SHARING-127.1 Disables Send Request while the name is blank or no row is chosen

WHILE the name field is empty once trimmed, or no row is chosen (SHARING-129.2), the mobile app SHALL disable "Send Request", and tapping it does nothing.

#### Scenario: no name yet

- **WHEN** a phone that has never saved a name opens Brisbane's link
- **THEN** "Send Request" is disabled; after "   " is typed, it is still disabled; after "Dana" is typed, it can be tapped

#### Scenario: clearing the name

- **WHEN** a phone whose name is "Dana" opens Brisbane's link, the name field is cleared, and "Send Request" is tapped
- **THEN** nothing happens: the API receives no further request, and the local data has no request

### Requirement: SHARING-128.1 Does not send when asking to be a new member with the same name as a member

IF, when the user taps "Send Request", "New Member" is chosen, and the name in the name field is the same name as a member on the card, members with a phone and without one alike, THEN the mobile app SHALL not send: it creates no device identity, stores no request and sends no network request, keeps the form, and shows "A member with this name already exists." under the name field and has the screen reader read it out, until the name field is changed or another row is chosen.

#### Scenario: the same name as a member without a phone

- **WHEN** on Brisbane's form, the name field is changed to " casey ", with "New Member" chosen, and "Send Request" is tapped
- **THEN** "A member with this name already exists." shows under the name field, and the screen reader reads it out; the API receives no further request, the local data has no request, and this phone has no device identity

#### Scenario: choosing that member instead

- **WHEN** then "Casey" is tapped, and then "Send Request"
- **THEN** this sentence disappears; the request is sent, and the member chosen in the request is Casey

#### Scenario: the same name as a member with a phone

- **WHEN** on Brisbane's form, the name field is changed to "TAYLOR", and "Send Request" is tapped
- **THEN** this sentence shows, and nothing is sent

#### Scenario: changing the name

- **WHEN** after this sentence appears, the name field is changed to "Taylor B."
- **THEN** this sentence disappears; when "Send Request" is tapped, the request is sent

#### Scenario: with a member chosen, the name may be the same as someone else's

- **WHEN** on Brisbane's form, the name field is changed to "Taylor", "Casey" is chosen, and "Send Request" is tapped
- **THEN** this sentence does not show, and the request is sent

### Requirement: SHARING-129.2 Cannot join as a new member when the card has 20 members

WHILE the card has 20 or more members, the mobile app SHALL not show the "New Member" row on the form, and show a sentence below the members: when the card has members without a phone, "A shared group can have up to 20 members. You can join as one of the members above."; when every member on the card has a phone, "This group is full. A shared group can have up to 20 members.", the member rows being buttons as usual, and choosing one of them is to take over that member (SHARING-320.1). In each of the two cases, no row is chosen by default, unless your name is the same name as one of the members without a phone (SHARING-126.1). When the card has fewer than 20 members, it SHALL show "New Member" as usual, and not show these two sentences.

#### Scenario: 20 members, two without a phone

- **WHEN** the card has 20 members, of whom Casey and Blake have no phone, and a phone whose name is "Dana" opens its link
- **THEN** the form has no "New Member", and below the members is "A shared group can have up to 20 members. You can join as one of the members above."; no row is chosen, and "Send Request" is disabled; after "Casey" is tapped, it can be tapped

#### Scenario: 20 members, the name the same as one of them

- **WHEN** with the same card, a phone whose name is "casey" opens its link
- **THEN** the one chosen is "Casey", and "Send Request" can be tapped

#### Scenario: 20 members, each with a phone

- **WHEN** each of the 20 members on the card has a phone
- **THEN** Join Group shows the form: the group name, the name field, "Join as" and one row for each of the 20 members, each a button whose accessibility label ends with ", Already joined", and below them "This group is full. A shared group can have up to 20 members.", with no "New Member"; no row is chosen, and "Send Request" is disabled

#### Scenario: choosing one of 20 members who each have a phone

- **WHEN** then one member's row among them is tapped
- **THEN** that member's row is chosen, and "Send Request" can be tapped; below that sentence is the sentence of SHARING-320.1 that says the other member's phone will lose access

#### Scenario: 19 members

- **WHEN** the card has 19 members
- **THEN** the form has "New Member", and does not have these two sentences

### Requirement: SHARING-130.2 A phone that is already a member opens that group directly

IF the system hands over a well-formed link, and this phone's local data stores, for a shared ledger that is not a read-only copy, an invite whose code and secret are the same as the link's, whether or not it has expired, THEN the mobile app SHALL not open Join Group, send no network request, and open that group's screen directly. IF, after the invite is read and the card is decrypted, a member on the card has the member ID of a member or a former member of a shared ledger on this phone that is not a read-only copy, THEN it SHALL close Join Group and open that group's screen, without showing the form. Opening that group's screen is the same as the system handing over the link of that screen: `shared-expense-tracker://groups/<group ID>` for an unarchived group (GROUPS-14.1), and `shared-expense-tracker://settings/archived-groups/<group ID>` for an archived group (GROUPS-54.1). In each of the two cases, no device identity is created and no request is stored. When this phone is a member but does not store this link's invite locally, and the invite is no longer valid either—for example, the phone deleted the invite locally after it was revoked, or this phone joined through a snapshot, which does not carry expired invites—there is no card to recognize the group by, and it shows that this link cannot be used, as SHARING-132.1 says. A read-only copy does not count: this phone is no longer in that shared ledger; for the link of an invite the copy stores, the invite is read as for any other link, and when the card has that ledger's members, the form shows as usual, so that this phone can request to join again (SHARING-226.4, SHARING-289.6).

#### Scenario: an invite this phone created

- **WHEN** Taylor's phone has created an invite for Brisbane, and while the app is on the Settings root screen, the system hands over this invite's link
- **THEN** Join Group is not opened; the tab bar has Groups selected, and Brisbane's screen shows; the API receives no further request

#### Scenario: launching the app with a link

- **WHEN** the system launches the app with this link
- **THEN** once the local data is open, the tab bar has Groups selected, and Brisbane's screen shows, with no Join Group

#### Scenario: an expired invite

- **WHEN** after the phone's clock is T+604,800,000, the system hands over the same link
- **THEN** Brisbane's screen opens in the same way, and no network request is sent

#### Scenario: a different secret

- **WHEN** the system hands over a link with the same code and the secret S2
- **THEN** Join Group opens and the invite is read; the card cannot be decrypted, and the content is "This invite link can't be used. Ask the person who sent it to send it again." (SHARING-132.1)

#### Scenario: an invite not yet synced

- **WHEN** Brisbane is a shared ledger on Taylor's phone, and this phone does not store its invite; another phone has created an invite with code B for Brisbane, whose card has Taylor's member ID; the system hands over this invite's link
- **THEN** Join Group opens, reads the invite and then closes, and Brisbane's screen shows; this phone stores nothing more

#### Scenario: only a former member on the card is one this phone knows

- **WHEN** Brisbane is a shared ledger on Taylor's phone, and Blake has been removed; on the card of an invite another phone created for Brisbane, only Blake's member ID is one on this phone; the system hands over this invite's link
- **THEN** Join Group closes, and Brisbane's screen shows

#### Scenario: an archived group

- **WHEN** Taylor's phone has archived Brisbane, and the system hands over the link of its invite
- **THEN** the tab bar has Settings selected, and Brisbane's screen shows, with "Restore Group" on it

#### Scenario: the link after revoking

- **WHEN** Taylor's phone has revoked Brisbane's invite, and the system hands over that invite's link
- **THEN** Join Group's content is only "This invite link can't be used. Ask the person who sent it to send it again.", and Brisbane's screen is not opened

#### Scenario: a read-only copy

- **WHEN** Brisbane is a read-only copy on this phone; another phone has created an invite with code B for Brisbane, whose card has Casey's member ID; the system hands over this invite's link
- **THEN** Join Group shows Brisbane's form (SHARING-125.2), does not close, and Brisbane's screen is not opened

#### Scenario: an invite a read-only copy stores

- **WHEN** the read-only copy Brisbane still stores an invite with code A in the local data; the system hands over its link
- **THEN** Join Group opens, and the API receives the request that reads the invite; while the invite is still valid, the form shows, and when it has been revoked, it is as SHARING-132.1 says

### Requirement: SHARING-131.2 A link already requested shows that request

IF Join Group opens for a well-formed link, and the local data stores a request under this code, THEN the mobile app SHALL not show the form, but have Join Group show that request (SHARING-225.1), and ask for its result once (SHARING-210.2): a sent request shows waiting for approval (SHARING-138.1), and an unsent one shows not sent (SHARING-139.2). IF this request is being sent, that is, the request that sends it has no result yet (SHARING-134.2), THEN, whether Join Group is opened from the link or from the request card (GROUPS-108.2), its content SHALL be only "Sending request…", with no "Try Again" and no "Cancel Request", and only once the result arrives does it show as SHARING-134.2, SHARING-139.2 or SHARING-140.2 says: this way the same request never has two requests on the way at the same time, and it is never cancelled while the request that sends it has not yet reached the API.

#### Scenario: tapping the link again while waiting

- **WHEN** after sending the request, Join Group is closed, and Brisbane's link is opened again
- **THEN** Join Group shows "Waiting for Approval" and "Brisbane", with no form; the API receives no further request that sends a request

#### Scenario: no network

- **WHEN** after sending the request, the phone has no network, and Brisbane's link is opened again
- **THEN** Join Group likewise shows "Waiting for Approval"

#### Scenario: opening again while sending

- **WHEN** while the API has not yet answered the request that sends a request, Join Group is closed, then Brisbane's link is opened again, or the request card is tapped on the Groups root screen; afterwards the API answers that the request is sent
- **THEN** Join Group's content is at first only "Sending request…", and the API receives no further request that sends a request, nor any request that asks for the result; once the answer arrives, it shows "Waiting for Approval"

### Requirement: SHARING-132.1 An invite that cannot be used leaves no data

IF reading the invite is refused, with the reason no such invite or invalid body; or the card read cannot be decrypted with the link's secret; or the decrypted content is not card content, THEN the mobile app SHALL make Join Group's content only "This invite link can't be used. Ask the person who sent it to send it again."; IF the card is of an unsupported format version (SHARING-4.2), THEN the content is only "Update the app to use this invite link.". Neither of the two cases creates a device identity, and the local data and the secure store are each as they were before the link was received. Card content is a JSON object: `name` is a string that is not an empty string, `members` is an array with at least one item, and in each item `id` is a lowercase version 4 UUID, `name` is a string that is not an empty string, and `hasDevice` is a boolean; extra fields are not looked at.

#### Scenario: expired, revoked and unseen codes

- **WHEN** Brisbane's invite has expired, or has been revoked, or the link's code is one the API has not seen; its link is opened
- **THEN** Join Group's content is only "This invite link can't be used. Ask the person who sent it to send it again."; this phone has no device identity, the secure store is empty, and the local data is unchanged

#### Scenario: a wrong secret

- **WHEN** the system hands over a link whose code is A and whose secret is S2
- **THEN** it is the same sentence, and no data is left on this phone

#### Scenario: invalid card content

- **WHEN** the card the API stores can be decrypted with S, and its content is `{"name":"Brisbane"}`, `{"name":"Brisbane","members":[]}`, `{"name":"","members":[{"id":"1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed","name":"Taylor","hasDevice":true}]}`, `{"name":"Brisbane","members":[{"id":"taylor","name":"Taylor","hasDevice":true}]}`, `{"name":"Brisbane","members":[{"id":"1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed","name":"Taylor","hasDevice":"yes"}]}`, or text that is not JSON
- **THEN** each time it is the same sentence

#### Scenario: extra fields

- **WHEN** the card content has, besides `name` and `members`, an extra `"note":"hi"`, and each member has an extra `"color":"#D81B60"`
- **THEN** Join Group shows the form

#### Scenario: an unsupported format version

- **WHEN** the first byte of the card the API stores is `0x02`
- **THEN** Join Group's content is only "Update the app to use this invite link."

### Requirement: SHARING-133.1 Explains that joining needs a connection when the API cannot be reached

IF reading the invite gets no response—there is no network, the API cannot be reached, or the app was built without the API's URL—THEN the mobile app SHALL show on Join Group "Connect to the internet to join this group." and a button with the role button and the accessibility label "Try Again"; IF the response it gets is one the phone cannot read—not an invite, and not one of the two refusals of SHARING-132.1; a refusal that carries another reason counts too—THEN it shows "Something went wrong. Try again later." and "Try Again". Tapping "Try Again" reads the invite again. Neither of the two cases leaves any data; bookkeeping is not affected: personal and group data can still be added and changed as usual (ADR-0005).

#### Scenario: no network

- **WHEN** the phone has no network, and Brisbane's link is opened
- **THEN** Join Group shows "Connect to the internet to join this group." and "Try Again"; after Join Group is closed, a personal expense is added, and it is saved

#### Scenario: trying again once online

- **WHEN** then the phone has a network, and Brisbane's link is opened again; or, without Join Group being closed, "Try Again" is tapped directly
- **THEN** Join Group shows Brisbane's form

#### Scenario: without the API's URL

- **WHEN** the app was built without the API's URL, and Brisbane's link is opened
- **THEN** Join Group shows "Connect to the internet to join this group." and "Try Again"; the app has sent no network request

#### Scenario: a response the phone cannot read

- **WHEN** the API answers the request that reads the invite with 500, with a 404 that carries no reason, or with 200 and a body that is not an invite
- **THEN** each time Join Group shows "Something went wrong. Try again later." and "Try Again"

#### Scenario: refused, with the reason too many requests

- **WHEN** the API refuses the request that reads the invite, with the reason too many requests, saying to wait 1,000 milliseconds; afterwards 5 seconds pass
- **THEN** Join Group shows "Something went wrong. Try again later." and "Try Again"; the app has not read the invite again on its own (SHARING-124.1), and the API has received only that one request

### Requirement: SHARING-134.2 When Send Request is tapped, stores the request and sends it

WHEN the user taps "Send Request" on the form, and it is not stopped by SHARING-127.1, SHARING-128.1, SHARING-141.2 or SHARING-320.1, the mobile app SHALL do these things in order: when this phone has no device identity, first create one (SHARING-20.1), and when its authorization has lapsed, first get a new one (SHARING-321.1); store the request in the local data, as an unsent request, its name being the name field's text once trimmed; then send the request that sends a request (SHARING-112.1), the path carrying the link's code and the body being `{"request":"<the request's content in hexadecimal>"}` (SHARING-135.2), first registering when not registered yet (SHARING-22.1). While there is no result yet, Join Group's content is only "Sending request…". After the API answers that the request is sent, this request in the local data SHALL be recorded as sent; if Join Group is still showing this request at that moment, it changes to showing waiting for approval (SHARING-138.1). The result of sending, whether this requirement's or SHARING-139.2's or SHARING-140.2's, is recorded in the local data all the same, but when Join Group has already closed, or has already changed to another link (SHARING-73.2), Join Group SHALL neither be opened nor have what it shows changed because of it.

#### Scenario: a new phone requests for the first time

- **WHEN** Brisbane's link is opened, and "Send Request" is tapped
- **THEN** the API receives three requests in order: the unsigned reading of the invite, a `POST` to `/devices`, and a `PUT` to `/invites/3q2-7wEjRWeJq83vEjRWeA/request`, the last two having the same device ID; Join Group shows "Waiting for Approval"; this phone has a device identity

#### Scenario: a phone that already has a device identity

- **WHEN** a registered phone opens Brisbane's link, and "Send Request" is tapped
- **THEN** the API receives no registration request; the device ID of the request that sends a request is this phone's original one

#### Scenario: no result yet

- **WHEN** the API has not yet answered the request that sends a request
- **THEN** Join Group's content is only "Sending request…"; the local data already stores this request, as an unsent one

#### Scenario: the stored request

- **WHEN** with no network, the name field is changed to " Dana K. ", "Blake" is chosen, and "Send Request" is tapped; Join Group is closed, and the app is relaunched; once there is a network, the request card is tapped on the Groups root screen, and then "Try Again"
- **THEN** the local data stores one request with this code; the card is "Open request to join Brisbane"; the request sent after "Try Again" is tapped can be decrypted with S's request key, its name is "Dana K.", and the chosen member is Blake's member ID

#### Scenario: closing while sending

- **WHEN** while the API has not yet answered the request that sends a request, "Close" is tapped; only afterwards does the API answer that the request is sent
- **THEN** Join Group does not open again; this request's card on the Groups root screen is "Waiting for approval"

#### Scenario: another link arrives while sending

- **WHEN** while the API has not yet answered the request that sends Brisbane's request, the system hands over Tokyo's link; only afterwards does the API answer
- **THEN** Join Group shows Tokyo's form, and does not change when the answer arrives; Brisbane's request is a sent request in the local data

### Requirement: SHARING-135.2 The request's content is encrypted with a key derived from the link's secret

WHEN sending the request that sends a request, the mobile app SHALL make the request's content the ciphertext of the request's plaintext encrypted with the request key (SHARING-1.1): the request key is derived from those 32 bytes of the link's secret, with the purpose `shared-expense/invite/request/v1` and no salt (SHARING-12.1); the nonce is 24 bytes that `expo-crypto` gives, a new one for each encryption; the associated data is `shared-expense/invite/request/v1`, a newline (`0x0A`), the link's code, a newline and this phone's device ID, encoded in UTF-8. The request's plaintext is a JSON object (JavaScript's `JSON.stringify`, with no extra spaces, encoded in UTF-8) with four fields in order: `name` is the request's name; `memberId` is the chosen member's member ID, and `null` when "New Member" is chosen; `userId` is your user ID; `boxKey` is the box private key's public key (SHARING-7.1, SHARING-136.1), written as 64 lowercase hexadecimal characters; a takeover request (SHARING-320.1) has, after these four fields, the fifth field, `takeover`, whose value is `true`, and other requests do not have this field. The JSON object SHALL be followed by spaces (`0x20`), padded until the plaintext's number of bytes is a multiple of 256, with no padding when it already is a multiple of 256: this way, from the ciphertext's length, the API can tell only how many 256 bytes the plaintext has. The length of a name below is the number of bytes inside the quotes once `JSON.stringify` has written the name as a string: `"` and `\` are two bytes each, control characters with a short form, such as a newline, are two as well, other control characters are six, and every other character is its UTF-8. For a request that is not a takeover request, when the name is within 71 bytes the plaintext is always 256 bytes, which shows neither how long the name is nor whether a new member or a member was chosen. A takeover request has 16 more bytes: when the name is within 55 bytes, its plaintext is also 256 bytes, and the API cannot tell that it is a takeover; when the name is 56 to 71 bytes, its plaintext is 512 bytes, which other requests reach only when the name is more than 71 bytes, so the API knows only that this request is a takeover, or that the name is long.

#### Scenario: as a new member

- **WHEN** sending the request
- **THEN** the body of the request that sends a request is `{"request":"<hexadecimal>"}`; decrypting it with the request key derived from S and with the associated data above gives 256 bytes: `{"name":"Dana","memberId":null,"userId":"<this phone's user ID>","boxKey":"<this phone's box private key's public key>"}`, and everything after it is spaces, with no `takeover` field; the ciphertext is 297 bytes, and its 2nd to 25th bytes are the 24 bytes `expo-crypto` gave

#### Scenario: a member chosen

- **WHEN** "Casey" is chosen on Brisbane's form, and "Send Request" is tapped
- **THEN** in the decrypted plaintext, `name` is "Dana", `memberId` is `6ec0bd7f-11c0-43da-975e-2a8ad9ebae0b`, and there is no `takeover` field; the ciphertext is likewise 297 bytes

#### Scenario: taking over

- **WHEN** on the card, Taylor and Casey each have a phone; the "Taylor, Already joined" row is tapped on Brisbane's form, and "Send Request" is tapped
- **THEN** the decrypted plaintext is 256 bytes: `{"name":"Dana","memberId":"1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed","userId":"<this phone's user ID>","boxKey":"<this phone's box private key's public key>","takeover":true}`, and everything after it is spaces; the ciphertext is likewise 297 bytes

#### Scenario: padding to a multiple of 256 when taking over

- **WHEN** taking over Taylor, the name is 55 "a" characters; or 56 "a" characters
- **THEN** the plaintexts are 256 and 512 bytes respectively: with 55 "a" characters, the JSON object is exactly 256 bytes, with no spaces after it

#### Scenario: quotes in the name

- **WHEN** taking over Taylor, the name is 27 「"」 characters and one "a"; or 28 「"」 characters
- **THEN** the plaintexts are 256 and 512 bytes respectively: each 「"」 is two bytes in JSON, the former name being 55 bytes inside the quotes and the latter 56 bytes; the ciphertexts are 297 and 553 bytes respectively

#### Scenario: padding to a multiple of 256

- **WHEN** "New Member" is chosen, and the name is 105 "a" characters; or 106 "a" characters; or 500 "a" characters
- **THEN** the plaintexts are 256, 512 and 768 bytes respectively: with 105 "a" characters, the JSON object is exactly 256 bytes, with no spaces after it; the other two are padded with spaces

#### Scenario: the associated data carries the device ID

- **WHEN** using the same request key, the device ID in the associated data is replaced with another device ID, or the code with code B
- **THEN** in each case, it cannot be decrypted

#### Scenario: sending again

- **WHEN** the response to the request that sends a request does not reach the phone, and "Try Again" is tapped to send it again
- **THEN** the two requests' ciphertexts decrypt to the same plaintext, and their nonces differ

### Requirement: SHARING-136.1 The box private key is derived from the seed

The mobile app SHALL use a key derived from the seed as this phone's box private key: the key material is the seed, the purpose is `shared-expense/device/box/v1`, and no salt is given (SHARING-12.1); the `boxKey` a request carries is its public key (SHARING-7.1). The box private key is not written to the local data, nor put in any request.

#### Scenario: a known seed

- **WHEN** the seed `expo-crypto` gives is `000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f`, followed by sending the request
- **THEN** in the request's plaintext, `boxKey` is `bc908a559c76aef30842db38b5e1844f63847c087cf94b793fe477da10d44e75`, that is, the public key of the box private key `e7ae1fd80468c3fe2fb3fd20bbaf65a290e1e910a794db36f1ad02b5442aaa66`; the public key the registration request carries is still SHARING-21.1's

#### Scenario: the box private key is kept nowhere else

- **WHEN** after sending the request
- **THEN** the box private key cannot be found in the local data's files or in any request the API receives, whether as raw bytes, hexadecimal or Base64

### Requirement: SHARING-137.1 The link's secret, the name and the choice do not leave the phone

The mobile app SHALL put neither the link's secret, nor the card key, nor the request key in any request: they are not in the URL, the signed request's fields or the body, whether as raw bytes, hexadecimal or Base64. The request's name, the group name, member names, the chosen member's member ID and your user ID do not appear in plaintext in any request either.

#### Scenario: reading the invite, requesting and cancelling

- **WHEN** Brisbane's link is opened, the name field is changed to "Dana K.", "Casey" is chosen, the request is sent, and then the request is cancelled
- **THEN** none of S, the card key and the request key can be found in any request the API receives, nor can "Dana K.", "Brisbane", "Casey", Casey's member ID or this phone's user ID

### Requirement: SHARING-138.1 The waiting for approval screen

WHILE Join Group shows a sent request, the mobile app SHALL show, from top to bottom: "Waiting for Approval"; the group name; "A member of this group has to approve your request. You can keep using the app while you wait."; and a button with the role button and the accessibility label "Cancel Request".

#### Scenario: after sending

- **WHEN** sending the request
- **THEN** Join Group has, from top to bottom, "Waiting for Approval", "Brisbane", "A member of this group has to approve your request. You can keep using the app while you wait." and "Cancel Request"; the title is still "Join Group", and the header has only "Close"

### Requirement: SHARING-139.2 Keeps the unsent request when sending has no result

IF the request that sends a request gets no answer from the API, is refused by the checks on signed requests (for example, too many requests or clock, SHARING-31.2; except too large, which follows SHARING-140.2), registering does not succeed, sending a request fails (for example, the secure store cannot be read for the moment, SHARING-30.1), a response the phone cannot read comes back, or the API answers that the request is sent but the local data cannot record it, THEN the mobile app SHALL keep the request in the local data, still unsent, and make Join Group show, from top to bottom: "Your request hasn't been sent."; "Connect to the internet and try again." when there is no response, and "Something went wrong. Try again later." in other cases; a button with the role button and the accessibility label "Try Again"; and "Cancel Request". Tapping "Try Again" sends the same request again (SHARING-134.2), without asking for the name and the choice again. When Join Group is later opened for an unsent request (SHARING-131.2, GROUPS-108.2), it shows "Your request hasn't been sent.", "Try Again" and "Cancel Request", without the sentence in the middle. The mobile app does not send again on its own; a request the API has in fact already accepted, the phone learns of when it asks for the result (SHARING-211.1).

#### Scenario: no network

- **WHEN** after Brisbane's link is opened, the phone has no network, and "Send Request" is tapped
- **THEN** Join Group has, from top to bottom, "Your request hasn't been sent.", "Connect to the internet and try again.", "Try Again" and "Cancel Request"; the local data stores an unsent request

#### Scenario: trying again once online

- **WHEN** then the phone has a network, and "Try Again" is tapped
- **THEN** the API receives the request that sends a request; Join Group shows "Waiting for Approval", and the request in the local data is a sent request

#### Scenario: the response is not received

- **WHEN** the API accepted the request, but the response did not reach the phone; afterwards "Try Again" is tapped
- **THEN** first "Your request hasn't been sent." and "Connect to the internet and try again." show; after the tap, the API receives the second request that sends a request, with the same path as the first, and Join Group shows "Waiting for Approval"

#### Scenario: too many requests and a response the phone cannot read

- **WHEN** the request that sends a request is refused with the reason too many requests, and is still refused when it is sent again after the wait; or the API answers 500; or it answers 200 with a body that is not the response that the request is sent; or the API refuses registering, with the reason too many registrations
- **THEN** each time Join Group shows "Your request hasn't been sent.", "Something went wrong. Try again later.", "Try Again" and "Cancel Request"

#### Scenario: the secure store cannot be read for the moment

- **WHEN** on a registered phone, while the secure store cannot be read, "Send Request" is tapped; after it recovers, "Try Again" is tapped
- **THEN** first "Your request hasn't been sent.", "Something went wrong. Try again later.", "Try Again" and "Cancel Request" show, the local data stores an unsent request, and the API has not received the request that sends a request; after the tap, the request is sent

#### Scenario: the API accepted it, but the phone cannot record it

- **WHEN** the API answers that the request is sent, but the local data cannot be written to at that moment; after it recovers, "Try Again" is tapped
- **THEN** first "Your request hasn't been sent.", "Something went wrong. Try again later.", "Try Again" and "Cancel Request" show; after the tap, the API receives the second request that sends a request, Join Group shows "Waiting for Approval", and on the API this phone still has only one request

#### Scenario: opening it again later

- **WHEN** with no network, "Send Request" is tapped, Join Group is closed, the app is relaunched, and Brisbane's link is opened again
- **THEN** Join Group has, from top to bottom, "Your request hasn't been sent.", "Try Again" and "Cancel Request"; the app has not sent the request again because of the relaunch

### Requirement: SHARING-140.2 Keeps no request when the request is refused

IF the request that sends a request is refused by the request API, or is refused with the reason too large (SHARING-48.2): the only one of the checks on signed requests that a request sent again as it is still does not pass, THEN the mobile app SHALL delete this request from the local data, and make Join Group's content only one sentence: when the reason is no such invite, "This invite link can't be used. Ask the person who sent it to send it again."; when requests full, "Too many people are waiting to join this group. Try again later."; when invalid body or too large, "Something went wrong. Try again later.". When the reason is already a member, it does not delete it: this phone may have just been approved, so it asks for the result once (SHARING-210.2) and acts on what it learns: when the API answers that it is approved, it joins (SHARING-216.1); when it still says already a member, it deletes the request, and Join Group's content is only "This phone is already in this group." (SHARING-222.1); when it cannot get the result, the request is kept, still unsent, and it asks again next time (SHARING-215.1), because the request may already have been approved; Join Group then shows as SHARING-139.2 says, the sentence in the middle being "Connect to the internet and try again." when the request that asks for the result gets no response, and "Something went wrong. Try again later." in other cases. Only a refusal that carries a reason counts: a 404 that carries no reason is a response the phone cannot read (SHARING-139.2).

#### Scenario: the invite is revoked before sending

- **WHEN** after Brisbane's link is opened, another phone revokes the invite; "Send Request" is tapped
- **THEN** Join Group's content is only "This invite link can't be used. Ask the person who sent it to send it again."; the local data has no request, and the Groups root screen has no request card

#### Scenario: requests full

- **WHEN** the API refuses the request that sends a request, with the reason requests full
- **THEN** Join Group's content is only "Too many people are waiting to join this group. Try again later."; the local data has no request

#### Scenario: already a member

- **WHEN** the API refuses the request that sends a request, with the reason already a member, and also refuses when the result is asked for, with the reason already a member
- **THEN** after the request that sends a request, the API receives one request that asks for the result; Join Group's content is only "This phone is already in this group."; the local data has no request

#### Scenario: just approved

- **WHEN** the API accepted the request, but the response did not reach the phone; a member approved it; afterwards "Try Again" is tapped, and the API refuses the request that sends a request, with the reason already a member
- **THEN** the phone asks for the result, the API answers that it is approved, and the phone joins as SHARING-216.1 says; the request in the local data has not been deleted as a refused one

#### Scenario: cannot get the result

- **WHEN** the API refuses the request that sends a request, with the reason already a member; then the request that asks for the result gets no response, or the API answers 500
- **THEN** the request in the local data is still there, unsent, and the Groups root screen still has its card; Join Group has, from top to bottom, "Your request hasn't been sent.", "Connect to the internet and try again." ("Something went wrong. Try again later." when the API answers 500), "Try Again" and "Cancel Request", with no "This phone is already in this group."

#### Scenario: invalid body or too large

- **WHEN** the API refuses the request that sends a request, with the reason invalid body or too large
- **THEN** Join Group's content is only "Something went wrong. Try again later."; the local data has no request

### Requirement: SHARING-141.2 Staying on the form when a request cannot be sent

IF, when the user taps "Send Request", the device identity cannot be created (SHARING-24.1), a phone whose authorization has lapsed cannot get a new device identity (SHARING-321.1), or the request cannot be stored in the local data, THEN the mobile app SHALL send no network request, keep no request, keep showing the form on Join Group, with neither the name field nor the chosen row changed, and show an alert titled "Unable to Send Request" with the message "Something went wrong. Try again later.". IF, when the user taps "Try Again" for an unsent request, a phone whose authorization has lapsed cannot get a new device identity, THEN it SHALL send no network request, show the same alert, keep the request, and not change what Join Group shows. Lapsed authorization itself does not block sending: this phone gets a new device identity as SHARING-321.1 says, then sends as usual.

#### Scenario: a phone whose authorization has lapsed sends as usual

- **WHEN** a phone whose authorization has lapsed opens Brisbane's link and taps "Send Request"
- **THEN** no alert shows; after reading the invite, the API receives the registration request and the request that sends a request (SHARING-321.1); Join Group shows "Waiting for Approval"

#### Scenario: the secure store cannot be written to

- **WHEN** while the secure store cannot be written to, the name field is changed to "Dana K." on Brisbane's form, "Casey" is chosen, and "Send Request" is tapped; after the secure store recovers, it is tapped again
- **THEN** first "Unable to Send Request" shows, with the message "Something went wrong. Try again later.", this phone has no device identity, the local data has no request, the name field is still "Dana K.", and "Casey" is still chosen; after it is tapped again, the request is sent

#### Scenario: the local data cannot be written to

- **WHEN** while the local data cannot be written to, a registered phone taps "Send Request"
- **THEN** "Unable to Send Request" shows, with the message "Something went wrong. Try again later."; the API receives no request that sends a request

#### Scenario: a phone whose authorization has lapsed cannot get a new device identity

- **WHEN** a phone whose authorization has lapsed, while its secure store cannot be written to, opens Brisbane's link and taps "Send Request"
- **THEN** "Unable to Send Request" shows, with the message "Something went wrong. Try again later."; apart from reading the invite, the API receives no request; this phone's authorization has still lapsed, its device ID is the same as before, the local data has no request, and Join Group still shows Brisbane's form

#### Scenario: authorization has lapsed when Try Again is tapped

- **WHEN** "Send Request" was tapped with no network, and Join Group was closed; afterwards, this phone's secure store no longer has its seed; once the phone has a network, Brisbane's link is opened again and "Try Again" is tapped
- **THEN** no alert shows; the API receives the registration request and the request that sends a request, the two with the same device ID, which is not this phone's original one; Join Group shows "Waiting for Approval"

#### Scenario: cannot get a new device identity when Try Again is tapped

- **WHEN** in the same situation, the secure store cannot be written to when "Try Again" is tapped
- **THEN** "Unable to Send Request" shows, with the message "Something went wrong. Try again later."; the API receives no request; Join Group still shows "Your request hasn't been sent.", "Try Again" and "Cancel Request", and the request in the local data is still there

### Requirement: SHARING-142.1 Cancelling a request

WHEN the user taps "Cancel Request" on Join Group, the mobile app SHALL first show an alert: the title "Cancel Request?", the message "You'll need the invite link to ask again.", and the buttons "Keep Waiting" and the destructive "Cancel Request". Only when "Cancel Request" is tapped in the alert does it send the request that cancels a request (SHARING-117.2), the path carrying the request's code; once the API answers that the request is cancelled, it deletes this request from the local data and closes Join Group. An unsent request also first sends the request that cancels a request: the API may already have accepted it. Tapping "Keep Waiting" does nothing. A request has only one request on the way at a time: while the request that cancels a request has no result yet, confirming the cancellation again or tapping "Try Again" sends no further request, and waits for the result of the same cancellation. When Join Group is closed while the request that cancels a request has no result yet, and is opened again for the same request (from the link, or from the request card, GROUPS-108.2), Join Group SHALL show that request, still waiting for the result of the same cancellation; when the result arrives, it is as if Join Group had never been closed: once the request is cancelled, the request is deleted and Join Group closes, and if it does not succeed, an alert shows as SHARING-143.2 says.

#### Scenario: cancelling

- **WHEN** after sending the request, "Cancel Request" is tapped, and then "Cancel Request" in the alert
- **THEN** the API receives a `DELETE` to `/invites/3q2-7wEjRWeJq83vEjRWeA/request` with no body; Join Group closes; the local data has no request, and the Groups root screen has no request card

#### Scenario: opening the link again after cancelling

- **WHEN** then Brisbane's link is opened
- **THEN** Join Group shows Brisbane's form

#### Scenario: tapping Keep Waiting

- **WHEN** "Keep Waiting" is tapped in the alert
- **THEN** the API receives no request that cancels a request, Join Group still shows "Waiting for Approval", and the request in the local data is still there

#### Scenario: confirming again before there is a result

- **WHEN** while the API has not yet answered the request that cancels a request, the cancellation is confirmed again; only afterwards does the API answer that the request is cancelled
- **THEN** the API receives only one request that cancels a request; Join Group closes, and the local data has no request

#### Scenario: closing and opening again before there is a result

- **WHEN** while the API has not yet answered the request that cancels a request, "Close" is tapped, and then Brisbane's link is opened again, or the request card is tapped on the Groups root screen; only afterwards does the API answer that the request is cancelled
- **THEN** before the answer arrives, Join Group shows "Waiting for Approval" and "Brisbane", and the API receives no extra request that cancels a request; after the answer arrives, Join Group closes, the local data has no request, and the Groups root screen has no request card

#### Scenario: tapping Try Again before there is a result

- **WHEN** the API accepted the request, but the response did not reach the phone; "Cancel Request" is tapped and confirmed, and while the API has not yet answered the request that cancels a request, "Try Again" is tapped; only afterwards does the API answer that the request is cancelled
- **THEN** the API receives no extra request that sends a request; Join Group closes, the local data has no request, and the API has no request of this phone either

#### Scenario: an unsent request

- **WHEN** the API accepted the request, but the response did not reach the phone; "Cancel Request" is tapped on Join Group, and then "Cancel Request" in the alert
- **THEN** the API receives the request that cancels a request, and the API no longer has this phone's request; Join Group closes, and the local data has no request

### Requirement: SHARING-143.2 The request stays when cancelling does not succeed

IF the request that cancels a request gets no answer that the request is cancelled, or the API answers that the request is cancelled but the local data cannot be written to, THEN the mobile app SHALL keep the request in the local data, not change what Join Group shows, and show an alert titled "Unable to Cancel Request": when there is no response, the message is "Connect to the internet and try again.", and otherwise "Something went wrong. Try again later.". It can be cancelled again afterwards. IF the request that cancels a request is refused, with the reason already a member (SHARING-117.2), THEN the mobile app SHALL show no alert, keep the request, ask for its result once (SHARING-210.2), and act on what it learns: a member approved it before this, so this phone will join (SHARING-216.1); the same holds while Join Group is closed. When the result of the cancellation arrives while Join Group is closed, or shows another link or another request, it SHALL still apply the result to the local data—deleting the request once it is cancelled, keeping it if it did not succeed—but show no alert, neither open nor close Join Group, and not change what it shows; a Join Group that was closed and opened again for the same request is not among these: it waits for the result of the same cancellation as SHARING-142.1 says. IF this phone's authorization has lapsed (SHARING-29.1), THEN it SHALL send no request, and directly delete this request from the local data and close Join Group: it can no longer do anything for that device identity.

#### Scenario: no network

- **WHEN** after sending the request, the phone has no network; "Cancel Request" is tapped, and then "Cancel Request" in the alert
- **THEN** "Unable to Cancel Request" shows, with the message "Connect to the internet and try again."; Join Group still shows "Waiting for Approval", and the request in the local data is still there

#### Scenario: a response the phone cannot read

- **WHEN** the API answers the request that cancels a request with 500
- **THEN** "Unable to Cancel Request" shows, with the message "Something went wrong. Try again later."; the request in the local data is still there

#### Scenario: the API cancelled it, but the phone cannot store it

- **WHEN** the API answers that the request is cancelled, but the local data cannot be written to at that moment; after it recovers, the request is cancelled again
- **THEN** first "Unable to Cancel Request" shows, with the message "Something went wrong. Try again later.", and the request is still there; after cancelling again, Join Group closes, and the local data has no request

#### Scenario: Join Group is already closed when the result arrives

- **WHEN** while the API has not yet answered the request that cancels a request, "Close" is tapped; afterwards the API answers with 500, or answers that the request is cancelled
- **THEN** in neither of the two cases does an alert show, and Join Group does not open again; when the API answers with 500, the request in the local data is still there, and the Groups root screen still has its card; when it answers that the request is cancelled, the local data has no request

#### Scenario: not succeeding only after the same request is closed and opened again

- **WHEN** while the API has not yet answered the request that cancels a request, "Close" is tapped, and then Brisbane's link is opened again, or the request card is tapped on the Groups root screen; afterwards the API answers with 500
- **THEN** "Unable to Cancel Request" shows, with the message "Something went wrong. Try again later."; Join Group still shows "Waiting for Approval", and the request in the local data is still there

#### Scenario: Join Group has already changed to another link when the result arrives

- **WHEN** while the API has not yet answered the request that cancels Brisbane's request, the system hands over Tokyo's link; afterwards the API answers with 500, or answers that the request is cancelled
- **THEN** in neither of the two cases does an alert show, and Join Group still shows Tokyo's form; when the API answers with 500, Brisbane's request is still in the local data, and when it answers that the request is cancelled, it is not

#### Scenario: authorization has lapsed

- **WHEN** after sending the request, this phone's secure store no longer has its seed; "Cancel Request" is tapped, and then "Cancel Request" in the alert
- **THEN** the API receives no request that cancels a request; Join Group closes, and the local data has no request

#### Scenario: cancelling meets an approval

- **WHEN** while Join Group shows "Waiting for Approval", a member approves this request; before this phone has learned of it by asking, "Cancel Request" is tapped, and then "Cancel Request" in the alert
- **THEN** the API refuses the request that cancels a request, with the reason already a member; no alert shows; the API then receives the request that asks for the result, and answers that it is approved; this phone has fully joined, Join Group closes, and Brisbane's screen shows (SHARING-220.1)

### Requirement: SHARING-144.2 Bookkeeping as usual while waiting, and the request is still there after a relaunch

WHILE the local data stores a request, the mobile app SHALL let the user add and change personal and group data as usual, sending no network request because of it; closing Join Group does not cancel the request; after the app is relaunched, the request is still there, and when the app opens it only asks for the request's result (SHARING-210.2), neither sending it again nor cancelling it.

#### Scenario: bookkeeping while waiting

- **WHEN** after sending the request, Join Group is closed, a personal expense is added, and the group "Paris" is created and an expense is added in it
- **THEN** each of these can be stored; the API receives no extra request, and the request in the local data is still there

#### Scenario: relaunching

- **WHEN** then the app is relaunched, and the request card is tapped on the Groups root screen (GROUPS-108.2)
- **THEN** Join Group shows "Waiting for Approval" and "Brisbane"; the API receives no extra request that sends or cancels a request

#### Scenario: requests for two groups

- **WHEN** after Brisbane's request is sent, Tokyo's link is opened and "Send Request" is tapped
- **THEN** the local data stores two requests; when Brisbane's link is opened again, Join Group shows the one for Brisbane

### Requirement: SHARING-145.1 A request for joining that gets no response in time is given up after 60 seconds

IF a request sent when reading the invite, sending a request or cancelling a request (the request that registers this phone counts too) has not finished receiving its response 60 seconds after it was sent, THEN the mobile app SHALL give up that request and treat it as having got no response: reading the invite follows SHARING-133.1, sending a request follows SHARING-139.2, and cancelling a request follows SHARING-143.2. A response that arrives after the request is given up does not count: neither what Join Group shows nor the local data changes because of it. Requests this phone sends afterwards do not wait for the one given up. Each request sent has its own 60 seconds: the time the API asks the phone to wait (SHARING-28.1) is not counted in them, and the retry sent after that wait or after the clock is corrected starts counting again.

#### Scenario: reading the invite never gets a response

- **WHEN** Brisbane's link is opened, and the API never answers the request that reads the invite; 50 seconds pass; another 15 seconds pass; afterwards the API answers as usual, and "Try Again" is tapped
- **THEN** at 50 seconds, Join Group's content is only "Loading invite…"; after another 15 seconds, Join Group shows "Connect to the internet to join this group." and "Try Again"; after the tap, it shows Brisbane's form

#### Scenario: the response to sending the request arrives only after it is given up

- **WHEN** "Send Request" is tapped, and the API accepts the request but does not answer that request; the API answers only after 65 seconds have passed
- **THEN** at 65 seconds, Join Group shows "Your request hasn't been sent." and "Connect to the internet and try again."; after the answer arrives, what Join Group shows does not change, and the request in the local data is still an unsent one

#### Scenario: registering never gets a response

- **WHEN** "Send Request" is tapped, and the API never answers the registration request; 65 seconds pass; when "Try Again" is tapped, that registration request has still not been answered
- **THEN** at 65 seconds, Join Group shows "Your request hasn't been sent." and "Connect to the internet and try again.", and the API has received no request that sends a request; after the tap, the API receives the second registration request and the request that sends a request, and Join Group shows "Waiting for Approval"

#### Scenario: cancelling never gets a response

- **WHEN** after sending the request, "Cancel Request" is tapped, and then "Cancel Request" in the alert, and the API never answers; 50 seconds pass; another 15 seconds pass
- **THEN** at 50 seconds, no other alert has shown; after another 15 seconds, "Unable to Cancel Request" shows, with the message "Connect to the internet and try again.", and the request in the local data is still there

### Requirement: SHARING-170.1 Member phones list a group's requests

WHEN a member phone sends the request that lists requests, the API SHALL return this group's requests, in ascending order of the requesting device ID (comparing character by character), each carrying the invite's code, the requesting device ID and the request's content, and say whether there are more requests after this page; when the group has no valid invite, or the valid invite has no requests, it returns a page with no requests. The response carries `Cache-Control: no-store`. Listing changes nothing; every member phone of the group can list, whichever phone created the invite.

#### Scenario: two requests

- **WHEN** Casey's phone has sent request P; the phone with device ID `11111111-1111-4111-8111-111111111111` has also sent request Q under code A; Taylor's phone sends `GET /groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8/requests`
- **THEN** the API answers with 200, the response is `{"requests":[{"code":"3q2-7wEjRWeJq83vEjRWeA","deviceId":"11111111-1111-4111-8111-111111111111","request":"<Q in hexadecimal>"},{"code":"3q2-7wEjRWeJq83vEjRWeA","deviceId":"7c9e6679-7425-40de-944b-e07fc1f90ae7","request":"<P in hexadecimal>"}],"more":false}`, and the headers have `Cache-Control: no-store`; the database is the same as before the listing, except for this request's record

#### Scenario: no requests

- **WHEN** code A has no requests; or Brisbane has no invite
- **THEN** in each case the response is `{"requests":[],"more":false}`

#### Scenario: requests that no longer count

- **WHEN** Casey's phone has cancelled its request; or code A's invite has been revoked; or the API's time has reached its expiry time T+604,800,000, and the cleanup has not run yet
- **THEN** in each of the three cases, what is listed is a page with no requests

#### Scenario: a request whose content was replaced

- **WHEN** Casey's phone sends again under code A, with request Q, and Taylor's phone lists requests
- **THEN** only one request is listed, whose content is Q

#### Scenario: another group's requests

- **WHEN** Taylor's phone has also created Tokyo and its invite with code B, and another phone has sent request R under code B; Taylor's phone lists Brisbane's requests
- **THEN** only P is listed

#### Scenario: another member phone

- **WHEN** another phone is a member phone of Brisbane, and it lists Brisbane's requests
- **THEN** it gets P

### Requirement: SHARING-171.1 A listed page holds at most 262,144 bytes of content

WHEN listing requests, the API SHALL keep the requests' content on one page to no more than 262,144 bytes in total: it puts in requests in order, stops when the next one does not fit, and says that there are more requests after it; when the request carries `?after=<device ID>`, only requests whose device ID is greater than it are listed. The largest a request can be is 65,536 bytes, so when there are more requests, a page has at least four.

#### Scenario: 20 small requests

- **WHEN** code A has 20 requests of 200 bytes
- **THEN** one page lists the 20, and there are no requests after it

#### Scenario: what does not fit is left for the next page

- **WHEN** code A has 6 requests of 65,536 bytes; Taylor's phone lists requests, then lists again with the device ID of the first page's last request as `after`
- **THEN** the first page is the 4 with the smallest device IDs, saying there are more after it; the second page is the other 2, saying there are none after it

#### Scenario: no requests beyond after

- **WHEN** `after` is the device ID of the request with the largest device ID; or the device ID of a phone with no request, `ffffffff-ffff-4fff-bfff-ffffffffffff`
- **THEN** each is a page with no requests, with none after it

### Requirement: SHARING-172.1 A member phone rejects a request

WHEN a member phone sends a rejection request, the phone in the path has a request in this group, and the `request` the URL carries is the SHA-256 of that request's current content, the API SHALL no longer keep that request, and answer that the request is rejected, the response carrying that phone's device ID; other requests do not change. A rejection names the content, as an approval does: what a member rejects is the one their phone listed, and another one that the requesting phone puts in its place after that is not deleted by it (SHARING-174.1). The API keeps no record that the request was rejected: its place becomes free (SHARING-116.1), and that phone can send a request again later (SHARING-112.1). Every member phone of the group can reject.

#### Scenario: rejecting Casey

- **WHEN** another phone has also sent request Q under code A; Taylor's phone rejects Casey
- **THEN** the API answers 200, and the response is `{"deviceId":"7c9e6679-7425-40de-944b-e07fc1f90ae7"}`; request P cannot be found in the database, and there is still exactly one copy of request Q; listing requests gets only Q

#### Scenario: the place becomes free

- **WHEN** code A already has 20 requests, Taylor's phone rejects one of them, and then a phone that has no request yet sends request R
- **THEN** request R is sent

#### Scenario: requesting again after being rejected

- **WHEN** after Taylor's phone rejects Casey, Casey's phone sends request Q under code A
- **THEN** request Q is sent, and listing requests gets Q

### Requirement: SHARING-173.2 A member phone approves a request

WHEN a member phone sends an approval request, and it is not refused by SHARING-174.1 to SHARING-182.2 and SHARING-256.1, the API SHALL do all of these in the same transaction, never only some of them: store the events the request carries as an upload stores them (SYNC-50.1, SYNC-51.1), the uploading device being this member phone, the key epoch being the one the request carries, and the received time being the API's time at that moment; record the requesting phone as a member phone of this group, its progress being the sequence number that snapshot covers and the API's time at that moment (SYNC-58.1); record the handover; and no longer keep that request. It answers that the request is approved, the response carrying the requesting device ID and the sequence number of each event in the request. Every member phone of the group can approve, including one that joined by being approved.

#### Scenario: approving Casey

- **WHEN** Taylor's phone approves Casey at T+1,000
- **THEN** the API answers 200, and the response is `{"deviceId":"7c9e6679-7425-40de-944b-e07fc1f90ae7","events":[{"id":"<E's event ID>","sequence":1}]}`; request P cannot be found in the database, and listing requests gets a page with no requests

#### Scenario: Casey's phone has become a member phone

- **WHEN** then Casey's phone asks whether Brisbane has a snapshot for it, and then downloads Brisbane's events from cursor 0
- **THEN** it gets S; the download gets E: its sequence number is 1, its uploading device ID is Taylor's phone's, its key epoch is 1, and its received time is T+1,000

#### Scenario: the progress is the sequence number the snapshot covers

- **WHEN** Brisbane has three events, S covers sequence number 2, and Taylor's phone approves Casey with cursor 3
- **THEN** the request is approved, and E's sequence number is 4; in the database, Casey's phone's progress in Brisbane is cursor 2 and the API's time at that moment, so the cleanup does not delete the events with sequence numbers 3 and 4 (SYNC-134.3)

#### Scenario: an approved phone approves another

- **WHEN** after Casey's phone is approved, another phone sends request Q under code A; Casey's phone uploads a complete snapshot for it, and approves it with cursor 1
- **THEN** the request is approved

### Requirement: SHARING-174.1 Approving and rejecting are not possible without such a request

IF the phone in the path of an approval or rejection request has no request in this group—it never sent one, cancelled it, has already been approved or rejected, or the invite has expired or been revoked—or the `request` carried by an approval or rejection request is not the SHA-256 of that request's current content, THEN the API SHALL refuse it, with the reason no such request, and change nothing.

#### Scenario: already rejected

- **WHEN** after Taylor's phone rejects Casey, it approves Casey, then rejects again
- **THEN** each of the later two requests is refused, with the reason no such request (404), and the response is `{"error":"no-request"}`; Casey's phone is not a member phone

#### Scenario: already approved

- **WHEN** after Taylor's phone approves Casey, it approves again, then rejects Casey
- **THEN** each of the later two requests is refused, with the reason no such request; Casey's phone is still a member phone, and E is stored only once

#### Scenario: the request's content has been replaced

- **WHEN** Casey's phone sends request Q under code A again, and Taylor's phone approves Casey with P's SHA-256, then rejects Casey with P's SHA-256
- **THEN** each is refused, with the reason no such request; request Q is still there, and Casey's phone is not a member phone; with Q's SHA-256 instead, the request is approved

#### Scenario: the invite has expired or been revoked

- **WHEN** the API's time has reached T+604,800,000; or Taylor's phone has revoked code A; Taylor's phone approves Casey, then rejects Casey
- **THEN** each is refused, with the reason no such request

#### Scenario: a phone that has never requested

- **WHEN** Taylor's phone approves or rejects a registered phone that has no request, or the device ID `ffffffff-ffff-4fff-bfff-ffffffffffff`, which the API has not seen
- **THEN** each is refused, with the reason no such request

### Requirement: SHARING-175.1 When two members handle the same request at the same time, the one that arrives first counts

WHEN several approval or rejection requests for the same request arrive together, the API SHALL let only one of them succeed, and the others are each refused, with the reason no such request; when the one that succeeds approves, that phone becomes a member phone once, and of the events the requests carry, only those of the one that succeeds are stored.

#### Scenario: two member phones approve at the same time

- **WHEN** five groups each have Taylor's phone and another member phone, one request, and one complete snapshot for the requesting phone; the two member phones, each carrying this snapshot's snapshot ID and each carrying its own events, approve the same request at the same time
- **THEN** in each group, exactly one request gets the answer that the request is approved, and the other is refused, with the reason no such request; each group has only one event added, the one the request that succeeded carried; the requesting phone is a member phone in each group

#### Scenario: approving and rejecting at the same time

- **WHEN** five groups each have two member phones and one request; one approves, and the other rejects at the same time
- **THEN** in each group, exactly one request succeeds, and the other is refused, with the reason no such request; in the groups where the approval succeeded, the requesting phone is a member phone and one event has been added, and in the groups where the rejection succeeded, it is not a member phone and no event has been added

### Requirement: SHARING-176.1 An approving phone behind the group's latest sequence number cannot approve

IF the `cursor` an approval request carries is less than the group's latest sequence number, THEN the API SHALL refuse it, with the reason behind, and change nothing; the request is still there: this phone has not yet seen the group's latest events, which may include a roster record another member has just written, for example that another phone has just been approved to represent the same member. Once the events an approval carries are stored, the group's latest sequence number grows, so when two member phones approve two different requests at the same time with the same cursor, only one succeeds.

#### Scenario: one event short

- **WHEN** Brisbane has three events, and Taylor's phone approves Casey with cursor 2; then approves with cursor 3
- **THEN** the earlier one is refused, with the reason behind (409), the response is `{"error":"behind"}`, and request P is still there; with the later one, the request is approved

#### Scenario: approving two different requests at the same time

- **WHEN** five groups each have Taylor's phone and another member phone, two requests, and a complete snapshot for each of them; the two member phones each approve one request at the same time, with the same cursor
- **THEN** in each group, exactly one request gets the answer that the request is approved, and the other is refused, with the reason behind; the request whose approval was refused is still there

### Requirement: SHARING-177.1 The snapshot an approval points to must be a complete snapshot for that phone

IF the `snapshotId` an approval request carries is not the snapshot ID of a complete snapshot this group stores for the requesting phone (SYNC-108.2), or the sequence number that snapshot covers is less than the sequence number the group is cleared to (SYNC-136.2), THEN the API SHALL refuse it, with the reason no snapshot, and change nothing; the request is still there. When the sequence number it covers is exactly the sequence number the group is cleared to, the API approves as usual.

#### Scenario: no complete snapshot

- **WHEN** S has never been uploaded; or only two of its three chunks have been uploaded; Taylor's phone approves Casey
- **THEN** it is refused, with the reason no snapshot (404), and the response is `{"error":"no-snapshot"}`; request P is still there, and Casey's phone is not a member phone

#### Scenario: a snapshot for another phone, or a snapshot that has been replaced

- **WHEN** the snapshot ID the approval carries is that of a complete snapshot from Taylor's phone for another phone; or after S is uploaded, another member phone uploads a complete S2 for Casey's phone, and Taylor's phone still carries S's snapshot ID
- **THEN** each is refused, with the reason no snapshot; in the latter case, with S2's snapshot ID instead, the request is approved

#### Scenario: a snapshot that does not connect to the events

- **WHEN** Brisbane's three events have all been deleted in the cleanup, and the sequence number the group is cleared to is 3; after that, Taylor's phone uploads for Casey's phone a complete snapshot covering sequence number 2, and approves Casey with cursor 3; then switches to a complete snapshot covering sequence number 3
- **THEN** the earlier one is refused, with the reason no snapshot; with the later one, the request is approved

### Requirement: SHARING-178.1 A group has at most 20 member phones

IF this group already has 20 member phones when an approval request arrives, THEN the API SHALL refuse it, with the reason member phones full, and change nothing; the request is still there; with 19, the API approves as usual.

#### Scenario: the 21st phone

- **WHEN** Brisbane has 20 member phones, and Taylor's phone approves Casey
- **THEN** it is refused, with the reason member phones full (409), and the response is `{"error":"members-full"}`; request P is still there

#### Scenario: the 20th phone

- **WHEN** Brisbane has 19 member phones, and Taylor's phone approves Casey
- **THEN** the request is approved, and Brisbane has 20 member phones

### Requirement: SHARING-179.1 An approval's events are checked as uploaded events are

IF the `epoch` an approval request carries is not the group's current key epoch, THEN the API SHALL refuse it, with the reason key epoch, the response carrying the group's current key epoch (SYNC-55.1); IF, once the events the request carries are stored, the size of the events the group stores would exceed the limit, THEN the API SHALL refuse it, with the reason group full (SYNC-56.1). In each of the two cases, nothing changes, the request is still there, and the requesting phone is not a member phone.

#### Scenario: the wrong key epoch

- **WHEN** Taylor's phone approves Casey, with `epoch` 2
- **THEN** it is refused, with the reason key epoch (409), and the response is `{"error":"epoch","epoch":1}`; request P is still there, and E is not stored

#### Scenario: the group is full

- **WHEN** the size of the events Brisbane stores is only 199 bytes short of the limit, and Taylor's phone approves Casey carrying the 200-byte E
- **THEN** it is refused, with the reason group full (413); request P is still there, and Casey's phone is not a member phone

### Requirement: SHARING-180.1 A phone that is not a member phone cannot list, approve or reject

IF a request that lists requests, an approval request or a rejection request goes to a group that does not record this phone as a member phone, or to a group that does not exist, THEN the API SHALL refuse it, with the reason not a member (the same reason as SYNC-49.3's); the responses in these two cases are exactly the same, and do not differ by whether that group has an invite or has a request from that phone, so a phone that is not a member phone cannot find out who has a request in a group. The requesting phone cannot approve itself either.

#### Scenario: not a member phone

- **WHEN** a registered phone that is not a member phone sends to Brisbane and to Tokyo, which has not been created yet, each of: listing requests, approving Casey and rejecting Casey
- **THEN** all six requests are refused, with the reason not a member (403), and the two groups get exactly the same responses; request P is still there

#### Scenario: the requesting phone approves itself

- **WHEN** Casey's phone itself sends the approval request for Casey
- **THEN** it is refused, with the reason not a member

### Requirement: SHARING-181.1 A request of the approval API is malformed

IF a request of the approval API is malformed, THEN the API SHALL refuse it, with the reason invalid body: the group ID or the device ID in the path is not a lowercase version 4 UUID; the code of asking for the result is not 16 bytes written in base64url; the query a listing's URL carries is not exactly `?after=` followed by a lowercase version 4 UUID; the query a rejection's URL carries is not exactly `?request=` followed by 64 lowercase hexadecimal characters; the URL of an approval or of asking for the result carries a query; a rejection request carries a body; an approval's body is not a JSON object with exactly the seven fields `request`, `cursor`, `snapshotId`, `senderKey`, `epoch`, `box` and `events`, `request` or `senderKey` is not 32 bytes in lowercase hexadecimal, `cursor` is not an integer between 0 and 9,007,199,254,740,991, `snapshotId` is not a lowercase version 4 UUID, `epoch` is not an integer between 1 and 9,007,199,254,740,991, `box` is not 41 to 65,536 bytes in lowercase hexadecimal, or `events` does not meet the rules for uploaded events (SYNC-53.1: 1 to 100 of them, each with a distinct event ID and 41 to 65,536 bytes of content); or the `cursor` an approval carries is greater than the group's latest sequence number.

#### Scenario: the path's form

- **WHEN** Taylor's phone lists, approves and rejects with the uppercase `9B2F6C1E-8D47-4F3A-B1C5-2E7D90A4F6B8` or with `brisbane` as the group ID; it approves and rejects with `casey` or the uppercase `7C9E6679-7425-40DE-944B-E07FC1F90AE7` as the device ID in the path
- **THEN** each is refused, with the reason invalid body (400)

#### Scenario: the query

- **WHEN** a listing's URL is followed by `?after=casey`, `?after=`, `?x=1`, or `?after=7c9e6679-7425-40de-944b-e07fc1f90ae7&x=1`; a rejection's URL has no query, or is followed by `?request=`, `?request=` and 63 hexadecimal characters, `?request=` and P's SHA-256 written in uppercase, `?x=1`, or `?request=<P's SHA-256>&x=1`; the URLs of an approval and of asking for the result are each followed by `?x=1`
- **THEN** each is refused, with the reason invalid body; request P is still there

#### Scenario: an approval's body

- **WHEN** the body of approving Casey is: 0 bytes, `{}`, an array, or text that is not JSON; missing any one of the seven fields; an extra `"name":"Casey"`; `request` is 63 or 65 characters, uppercase hexadecimal, or a number; `senderKey` is 31 bytes; `cursor` is -1, 1.5 or the text `0`; `snapshotId` is `snapshot`; `epoch` is 0; `box` is 40 bytes or 65,537 bytes; `events` is an empty array, 101 events, two events with the same event ID, or one event whose content is 40 bytes
- **THEN** each is refused, with the reason invalid body; request P is still there, and "Casey" cannot be found in the database

#### Scenario: a rejection carrying a body

- **WHEN** Taylor's phone's rejection request for Casey carries P's SHA-256 in the URL, and also carries the body `{}`
- **THEN** it is refused, with the reason invalid body; request P is still there

#### Scenario: the cursor is greater than the group's latest sequence number

- **WHEN** Brisbane has three events, and Taylor's phone approves Casey with cursor 4
- **THEN** it is refused, with the reason invalid body, not behind

### Requirement: SHARING-182.2 The reason when a request of the approval API has more than one problem

IF a request of the approval API has more than one problem that would get it refused, THEN the API SHALL report the reason that comes first in this order: the checks on signed requests (SHARING-31.2); invalid body for its form, that is, every item of SHARING-181.1 except the size of `cursor`; not a member (SHARING-180.1); invalid body for a `cursor` greater than the group's latest sequence number; no such request (SHARING-174.1); behind (SHARING-176.1); rotation needed (SHARING-256.1); key epoch (SHARING-179.1); no snapshot (SHARING-177.1); member phones full (SHARING-178.1); group full (SHARING-179.1). A request that asks for the result follows SHARING-183.1's order after its form. A request refused for a reason other than the checks on signed requests has already passed those checks: it counts toward this device's request count (SHARING-37.1), and when sent again as it is, it is a replayed request (SHARING-36.1); apart from that, every group, invite, request, snapshot and handover is as it was before the request was received.

#### Scenario: unsigned or unregistered

- **WHEN** the request that lists requests, the approval request, the rejection request and the request that asks for the result carry none of the four fields of a signed request, or are signed by a phone not registered yet
- **THEN** all eight requests are refused, with the reason signature, and the database is unchanged

#### Scenario: the form before whether it is a member

- **WHEN** a phone that is not a member phone approves Casey with the body `{}`, and rejects Casey with `?x=1`
- **THEN** each is refused, with the reason invalid body

#### Scenario: whether it is a member before the request's state

- **WHEN** a phone that is not a member phone approves a phone that has no request
- **THEN** it is refused, with the reason not a member

#### Scenario: no such request before the others

- **WHEN** Brisbane has three events and 20 member phones; after Taylor's phone rejects Casey, it approves Casey with cursor 2, `epoch` 2 and a snapshot ID that has never been uploaded
- **THEN** it is refused, with the reason no such request

#### Scenario: then, in order, behind, key epoch, no snapshot, member phones full

- **WHEN** Brisbane has three events and 20 member phones, and request P is still there; Taylor's phone approves Casey with cursor 2, `epoch` 2 and a snapshot ID that has never been uploaded; sends again with the cursor changed to 3; then with `epoch` changed to 1; then with the snapshot ID changed to S's
- **THEN** the reasons of the four times are, in order, behind, key epoch, no snapshot and member phones full

#### Scenario: a cursor too large before no such request

- **WHEN** Brisbane has three events; after Taylor's phone rejects Casey, it approves Casey with cursor 4
- **THEN** it is refused, with the reason invalid body, not no such request

#### Scenario: member phones full before group full

- **WHEN** Brisbane has 20 member phones, and the size of the events it stores is only 199 bytes short of the limit; Taylor's phone approves Casey carrying the 200-byte E
- **THEN** it is refused, with the reason member phones full, not group full

#### Scenario: a refused request uses up the nonce and counts toward the request count

- **WHEN** Taylor's phone rejects a phone that has no request, and is refused, with the reason no such request; the same request is sent again as it is
- **THEN** it is refused the second time, with the reason replayed

#### Scenario: rotation needed comes after behind and before key epoch

- **WHEN** Brisbane has three events, another member phone has left, and request P is still there; Taylor's phone approves Casey with cursor 2, `epoch` 2 and S's snapshot ID; sends again with the cursor changed to 3
- **THEN** the reasons of the two times are, in order, behind and rotation needed; request P is still there

### Requirement: SHARING-183.1 The requesting phone asks for the result

WHEN a registered phone sends the request that asks for the result, the API SHALL answer with the first of these that applies, in this order: when the API keeps an approved handover of this phone under this code, it answers that it is approved, the response being `state` as `approved`, plus the group ID, the approving device ID (`deviceId`), the sender's box public key (`senderKey`), the key epoch (`epoch`) and the box, the same after the invite has expired or been revoked; when the code is not a valid invite's code, it refuses, with the reason no such invite (404), and a code the API has not seen, an expired invite and a revoked invite get exactly the same response; when this phone is a member phone of that invite's group, it refuses, with the reason already a member (409); when this phone has a request under this invite, it answers `{"state":"waiting"}`; in any other case it answers `{"state":"none"}`. The response carries `Cache-Control: no-store`. Asking for the result changes nothing, and the same result can be asked for again.

#### Scenario: still waiting

- **WHEN** Casey's phone sends `GET /invites/3q2-7wEjRWeJq83vEjRWeA/request`
- **THEN** the API answers 200, and the response is `{"state":"waiting"}`, with `Cache-Control: no-store` in the headers; the database still has exactly one copy of request P

#### Scenario: no requests

- **WHEN** a phone that has never sent a request asks for the result of code A; or Casey's phone cancels its request and then asks again; or after Taylor's phone rejects Casey, Casey's phone asks again
- **THEN** each response is `{"state":"none"}`, exactly the same in the three cases

#### Scenario: approved

- **WHEN** after Taylor's phone approves Casey, Casey's phone asks for the result of code A, then asks again
- **THEN** each of the two times, the response is `{"state":"approved","groupId":"9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8","deviceId":"0f8fad5b-d9cb-469f-a165-70867728950e","senderKey":"<K in hexadecimal>","epoch":1,"box":"<B in hexadecimal>"}`

#### Scenario: the invite expires or is revoked after the approval

- **WHEN** Taylor's phone approves Casey, then revokes code A; or the API's time reaches T+604,800,000; Casey's phone asks for the result of code A
- **THEN** the API still answers that it is approved, with the same content as in the previous scenario

#### Scenario: the invite no longer valid

- **WHEN** Casey's phone has not been approved; code A's invite is revoked, or has expired; Casey's phone asks for the result of code A, then asks for the result of code C, which the API has not seen
- **THEN** each is refused, with the reason no such invite (404), and the responses are exactly the same

#### Scenario: a member phone

- **WHEN** Taylor's phone asks for the result of code A
- **THEN** it is refused, with the reason already a member (409), and the response is `{"error":"already-a-member"}`

#### Scenario: a member phone asking about a code that is no longer valid

- **WHEN** Taylor's phone has revoked code A, or the API's time reaches T+604,800,000; Taylor's phone asks for the result of code A
- **THEN** it is refused, with the reason no such invite, not already a member

#### Scenario: the result of another invite

- **WHEN** Taylor's phone has also created Tokyo and its invite with code B; after being approved under code A, Casey's phone asks for the result of code B
- **THEN** the response is `{"state":"none"}`

### Requirement: SHARING-185.1 Once a new phone has downloaded events, the API no longer keeps the handover

WHEN the approved phone downloads that group's events and gets a page (SYNC-58.1), the API SHALL no longer keep its handover in that group: neither the box nor the sender's box public key is kept in the database. The mobile app downloads events only after it has imported the snapshot (SYNC-111.1), and importing needs the group key in the box, so by then it no longer needs the handover. When it later asks for that code's result, SHARING-183.1 applies: when the invite is still valid, it is refused, with the reason already a member. A refused download, the answer that a snapshot is needed (SYNC-136.2), another phone's download and this phone's upload do not delete it.

#### Scenario: after the download

- **WHEN** after Taylor's phone approves Casey, Casey's phone downloads Brisbane's events from cursor 0; then asks for the result of code A
- **THEN** the download gets a page; B and K cannot be found in the database, whether as raw bytes, hexadecimal or Base64; asking for the result is refused, with the reason already a member

#### Scenario: cases that do not delete it

- **WHEN** after Taylor's phone approves Casey: Taylor's phone downloads Brisbane's events; Casey's phone uploads an event; Casey's phone sends a download that carries no cursor
- **THEN** the database still has exactly one copy of B; Casey's phone, asking for the result, still gets the answer that it is approved

#### Scenario: the answer that a snapshot is needed

- **WHEN** Brisbane has one event, and the sequence number S covers is 1; Taylor's phone approves Casey with cursor 1, then downloads to cursor 2; the cleanup runs, that event is deleted, and the sequence number the group is cleared to is 1; Casey's phone downloads Brisbane's events from cursor 0
- **THEN** it gets the answer that a snapshot is needed (SYNC-136.2); the database still has exactly one copy of B, and Casey's phone, asking for the result, still gets the answer that it is approved

### Requirement: SHARING-186.1 About approving and rejecting, the API stores only the handover

The API SHALL store about an approval only what SHARING-173.2 says: the events the request carries, the new member phone and its progress (sync), and the handover's code, the two device IDs, the sender's box public key, the key epoch and the box; it stores none of the SHA-256 of the request's content that the request carries, the content of the approved request, the box, public key and events a refused approval carries, or the request's other headers. About a rejection, it stores nothing. The invite's secret and the values derived from it are in no request, so the API cannot open the box, and does not have the salt needed to open the box either (SHARING-198.1).

#### Scenario: the database after approving

- **WHEN** Taylor's phone approves Casey, the request carrying `User-Agent: TaylorsPhone/1.0` and `X-Member-Name: Casey-Lee`
- **THEN** the content of B, K and E can be found in the database, exactly one copy each; request P, P's SHA-256, `TaylorsPhone` and `Casey-Lee` cannot be found

#### Scenario: a refused approval

- **WHEN** Taylor's phone approves Casey with cursor 0, and Brisbane has three events; or approves Casey with a snapshot ID that has not been uploaded
- **THEN** the content of the box, public key and events these two requests carry cannot be found in the database, whether as raw bytes, hexadecimal or Base64

#### Scenario: the database after rejecting

- **WHEN** Taylor's phone rejects Casey
- **THEN** apart from this request's record, the database has no new value; request P cannot be found

### Requirement: SHARING-187.1 The same path with another method is not a request of the approval API

IF a signed request goes to `/groups/<group ID>/requests` with a method other than `GET`, to `/groups/<group ID>/requests/<device ID>` with a method other than `DELETE`, or to `/groups/<group ID>/requests/<device ID>/approval` with a method other than `POST`, THEN the API SHALL treat it as a request whose path has no route, answer not found, and change no request. The same holds for `HEAD`: it is not listing requests.

#### Scenario: other methods

- **WHEN** Taylor's phone sends `HEAD`, `POST` and `DELETE` to `/groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8/requests`; `GET`, `HEAD`, `PUT` and a `POST` that carries an approval's body to `/groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8/requests/7c9e6679-7425-40de-944b-e07fc1f90ae7`; and `GET`, `HEAD`, `DELETE` and a `PUT` that carries an approval's body to that path with `/approval` added after it
- **THEN** each of the eleven requests gets not found (404), not any kind of refusal; request P is still there, and Casey's phone is not a member phone

### Requirement: SHARING-188.1 When the requesting phone's change of content or cancellation arrives together with a member's approval, only one side succeeds

WHEN a phone's request that sends its request again (SHARING-113.1) or cancels its request (SHARING-117.2) arrives together with a member phone's approval request for it, the API SHALL let only one side succeed. When the approval succeeds, the other request is refused, with the reason already a member: that phone is a member phone, and the API does not keep its request. When the other request succeeds, the approval is refused, with the reason no such request: that phone is not a member phone, the new content sent again is still there, and after a cancellation it has no request. So the API never approves on content the member has not seen, and no member phone is left with a request.

#### Scenario: sending again and approving together

- **WHEN** five groups each have a request P and a complete snapshot for the requesting phone; the requesting phone sends the request again with content Q, and at the same time Taylor's phone approves it with P's SHA-256
- **THEN** each group is one of these two: the request is approved, sending again is refused, with the reason already a member, that phone is a member phone, and P and Q cannot be found in the database; or the request is sent again, the approval is refused, with the reason no such request, that phone is not a member phone, and listing requests gets Q

#### Scenario: cancelling and approving together

- **WHEN** five groups each have a request P and a complete snapshot for it; the requesting phone cancels its request, and at the same time Taylor's phone approves it
- **THEN** each group is one of these two: the request is approved, cancelling is refused, with the reason already a member, and that phone is a member phone; or the request is cancelled, the approval is refused, with the reason no such request, that phone is not a member phone, and it has no request

### Requirement: SHARING-190.2 Listing requests after a sync and on opening Members

WHEN a sync of an unarchived shared ledger ends, and the downloads at the start of this sync are done (SYNC-69.2), or the user opens its Members, the mobile app SHALL list its requests: send the request that lists requests (SHARING-170.1), and when the API says there are more, continue the list with the device ID of the last request on that page (SHARING-171.1), until the API says there are no more; once the list is done, the received requests are the ones readable this time (SHARING-191.3), replacing those of the time before. Whether it lists after a sync depends only on the downloads at the start of the sync, that is, the downloads before the upload: when they are done, it lists when this sync ends, and it still lists when the upload after them gets no confirmation, the download after the upload (SYNC-160.2) gets no response, or the snapshot for another member phone (SYNC-166.1) is not uploaded; a sync whose downloads at the start are not done does not list. IF this phone stores no invite of this shared ledger that has not yet expired, that is, an invite for which the corrected time is earlier than the expiry time, THEN the mobile app SHALL not send the request that lists requests, and there are no received requests: without the invite's secret, it cannot decrypt any request. IF the request that lists requests gets no response, is refused, or gets a response the phone cannot read, THEN the mobile app SHALL keep the received requests as they were before listing, and show no message. An archived shared ledger does not list, and has no received requests. A shared ledger with a request being handled (SHARING-202.1) does not list either, after a sync and on opening Members alike, so the received requests are not replaced partway through handling; once the handling is done, SHARING-199.1 to SHARING-201.1 apply, and later syncs and openings of Members list as usual.

#### Scenario: after the app opens

- **WHEN** after Dana requests to be a new member, Taylor's phone relaunches the app
- **THEN** after Brisbane's download, the API receives one `GET /groups/<Brisbane's group ID>/requests`; Brisbane's screen has "1 person wants to join" (GROUPS-130.2)

#### Scenario: the download after the upload gets no response

- **WHEN** after Dana requests to be a new member, Taylor's phone syncs, uploading one event of its own; the API confirms the upload, and the download after the upload gets no response
- **THEN** before this sync ends, the API receives no request that lists requests, and when it ends, the API receives one; Brisbane's screen has "1 person wants to join"

#### Scenario: opening Members

- **WHEN** while Members is closed, Dana requests to be a new member; Taylor's phone does not sync, and opens Brisbane's Members
- **THEN** the API receives one more request that lists requests; the requests section of Members has Dana's row

#### Scenario: continuing the list

- **WHEN** the API answers the request that lists requests with a page, saying there are more, and the last request's device ID is D
- **THEN** the API next receives `GET /groups/<Brisbane's group ID>/requests?after=<D>`; the readable requests in the two pages are all received requests

#### Scenario: no invite that has not yet expired

- **WHEN** a sync after Brisbane's invite is revoked; or a sync after the phone's clock reaches the invite's expiry time; or another shared ledger, Tokyo, has never received any event other than others' invites, and this phone stores no invite of it
- **THEN** the API receives no request that lists that group's requests; its screen has no requests button

#### Scenario: listing does not succeed

- **WHEN** the received requests include Dana's; then the phone has no network, or the API answers 500 to the request that lists requests, and the user opens Members
- **THEN** no alert shows; Members still has Dana's row

#### Scenario: the request is gone

- **WHEN** the received requests include Dana's; Dana's phone has cancelled the request, and Taylor's phone syncs again
- **THEN** Brisbane's screen has no requests button, and Members has no requests section

#### Scenario: an archived shared ledger

- **WHEN** Taylor's phone has archived Brisbane, Dana requests to be a new member, and Taylor's phone relaunches the app
- **THEN** the API receives no request that lists Brisbane's requests; only after Brisbane is restored and its Members is opened does it receive one

#### Scenario: partway through handling

- **WHEN** the received requests include Dana's; "Approve" is tapped in Dana's menu, and before the API answers the approval request, the app comes back from the background to the foreground and syncs
- **THEN** from the tap until the API answers, the API receives no request that lists requests; only after it answers that the request is approved does it receive one

### Requirement: SHARING-191.3 Decrypting requests with the invite's secret

WHEN listing requests, the mobile app SHALL decrypt each request with the secret of the invite that this phone stores for this shared ledger and whose code is the same as that request's: the request key and associated data as SHARING-135.2 says, the device ID in the associated data being the device ID the API gives for that request. The decrypted plaintext, with its trailing spaces removed, is a JSON object; `name` is a string that is not empty once trimmed, and nowhere in it—before trimming—are there characters that sync's SYNC-468.1 does not accept, that is, control characters (U+0000 to U+001F, U+007F to U+009F) and unpaired surrogates, newlines and tabs included; `memberId` is `null` or a lowercase version 4 UUID; `userId` is a lowercase version 4 UUID; `boxKey` is 64 lowercase hexadecimal characters and not a low-order box public key (SHARING-11.1); the `takeover` field is absent, or its value is `true` and `memberId` is not `null`; other extra fields are not looked at: such a request is a readable request and becomes a received request, the request's name being the text of `name` once trimmed. One whose `takeover` is `true` is a takeover request (SHARING-135.2), and one without this field is not: the mobile app does not guess from the roster whether a request is a takeover, so when the member chosen gets a phone only after the request is sent, it does not become a takeover (SHARING-194.2).

#### Scenario: as a new member

- **WHEN** Dana requests to be a new member, followed by listing requests
- **THEN** there is one received request: the name is "Dana", to be a new member; its row on Members is "Dana" and "Wants to join as a new member" (GROUPS-131.2)

#### Scenario: a member chosen

- **WHEN** Dana requests to be Casey, the request's `name` being " Dana K. ", followed by listing requests
- **THEN** that row is "Dana K." and "Wants to join as Casey"

#### Scenario: extra fields

- **WHEN** the plaintext of Dana's request also has `"note":"hi"`
- **THEN** it is a received request

#### Scenario: taking over

- **WHEN** the new phone requests to take over Dana, followed by listing requests
- **THEN** there is one received request, and it is a takeover request: its row on Members is "Dana K." and "Wants to take over Dana" (GROUPS-131.2)

#### Scenario: a malformed takeover

- **WHEN** the request can be decrypted, and the plaintext's `takeover` is `false`, the text `yes`, the number 1 or `null`; or `takeover` is `true` and `memberId` is `null`
- **THEN** none of these is a received request, and the phone sends a rejection request for each of them (SHARING-192.1)

#### Scenario: a name with control characters

- **WHEN** the request can be decrypted, and the plaintext's `name` is `Da` followed by NUL (U+0000) and then `na`; or `Dana` followed by a newline; or `Dana` preceded by a tab; or `Dana` followed by a carriage return (U+000D), DEL (U+007F) or U+0085; or `Dana` followed by an unpaired surrogate (U+D800); or `Dana` preceded by an unpaired U+DC00
- **THEN** none of these is a received request, and the phone sends a rejection request for each of them (SHARING-192.1): if it were approved, the new member's event would carry this name, and no phone would apply it (SYNC-468.1)

#### Scenario: a name with other text

- **WHEN** the request's `name` is "Zoë 🍜", or "Dana" followed by a line separator (U+2028) and then "K."
- **THEN** each is a received request, and its name is that text

### Requirement: SHARING-192.1 An unreadable request is not shown, and a rejection is sent for it

IF a listed request cannot be decrypted with that invite's secret (SHARING-3.1), or what is decrypted is not the content SHARING-191.3 describes, THEN the mobile app SHALL not treat it as a received request, and send a rejection request for it (SHARING-172.1), the URL's `request` being the SHA-256 of the content that was listed, without asking the user and without showing any message: that way a request slipped in by someone who knows only the code and not the link's secret does not keep taking up the invite's 20 places. When the rejection does not succeed, it does not try again; if the request is still there at the next listing, it sends the rejection again. IF the request's ciphertext is of a format version unsupported by this phone (SHARING-4.2), or this phone stores no invite with that code, THEN the mobile app SHALL not show it, nor send a rejection for it: another member's phone may be able to read it.

#### Scenario: requests that cannot be decrypted

- **WHEN** the API lists three requests: D's is `0x01` plus 296 random bytes, the first byte being a format version this phone supports; the one with device ID `11111111-1111-4111-8111-111111111111` is encrypted with another secret's request key; the one with `22222222-2222-4222-8222-222222222222` is the copy Dana encrypted for D, moved under this device ID
- **THEN** there are no received requests, and Brisbane's screen has no requests button; the API receives three rejection requests, each rejecting one of those phones; no alert shows

#### Scenario: invalid content

- **WHEN** the request can be decrypted, and the plaintext is: text that is not JSON; `name` is "   "; `memberId` is `casey`; `userId` is missing; `boxKey` is 63 characters, or 64 `0` characters
- **THEN** none of these is a received request, and the phone sends a rejection request for each of them

#### Scenario: readable requests shown as usual

- **WHEN** the API lists D's readable request and a request that cannot be decrypted
- **THEN** the only received request is Dana's; the API receives only the rejection request for the other one

#### Scenario: an unsupported format version and no invite

- **WHEN** a request's first byte is `0x02`; or the code of a request the API lists is code B, which this phone does not store
- **THEN** neither is a received request; the API receives no rejection request

#### Scenario: the rejection does not succeed

- **WHEN** the rejection request for a request that cannot be decrypted gets no response; then the phone syncs again, and the API still lists that request
- **THEN** the first time, no alert shows, and the rejection is not sent again; after the second listing, the API receives another rejection request for it

### Requirement: SHARING-193.1 Received requests are not stored in the local data

The mobile app SHALL not write received requests to the local data: the request's name, the chosen member, the user ID and the box public key stay only in memory, so after relaunching the app, there are no received requests until the next listing, and the export file (backup) does not carry them either.

#### Scenario: the local data after listing

- **WHEN** Dana, whose name is "Dana K.", requests to be a new member, and Taylor's phone lists requests
- **THEN** "Dana K.", Dana's user ID and Dana's box public key cannot be found in the local data's files

#### Scenario: after a relaunch

- **WHEN** then the phone has no network, relaunches the app, and opens Brisbane's screen and Members
- **THEN** there is no requests button, and no requests section

### Requirement: SHARING-194.2 Requests that cannot be approved

WHILE a received request is any of the kinds below, the mobile app SHALL not let it be approved: its menu has no "Approve", and its message is the sentence for that reason (GROUPS-132.2), judged by the local data as it is now, the first kind that matches in order. The chosen member is not a member of this shared ledger, for example because they were removed: "The member this request chose is no longer in this group. This request can't be approved.". The chosen member is you, takeover requests included: "You're already in this group as <member name>. This request can't be approved.". A request that is not a takeover request, whose chosen member already has a phone, that is, stores a user ID, or is represented by a record of another phone in the roster, whatever that record's user ID is (SYNC-251.2, the same definition as the card's `hasDevice`, SHARING-95.2): "<member name> has already joined from another phone. This request can't be approved.". A takeover request, when no record of another phone in the roster represents the chosen member (SYNC-251.2, whatever that record's user ID is): "<member name> hasn't joined from a phone, so there is nothing to take over. This request can't be approved.". A request to be a new member, when the shared ledger already has 20 or more members (GROUPS-105.1): "A shared group can have up to 20 members. This request can't be approved.". A request to be a new member, when the request's name and a member's are the same name (groups), members with and without a phone alike: "This group already has a member named <member name>. This request can't be approved.". The request's invite is one this phone is to revoke and has not managed to revoke yet, that is, its creation stamp is earlier than the stamp of the "representation" of some record in the roster that represents no one (SHARING-284.1): "This invite is no longer valid. Ask them to request again with a new link. This request can't be approved."; the phone that left knows that link, and the requests sent before it left no longer count either, takeover requests or not. A takeover request can be approved only when the chosen member is a member another phone represents and is not you, and the invite is not one to be revoked; approving it is a takeover (SHARING-322.1). Your own member stores your user ID from when you created the group or joined, even while the roster has no record of this phone yet, so a request that chose a member with a phone but is not a takeover request cannot be approved on any member phone; a request to take over you can be approved only by another member's phone. The approver cannot change the choice for it, nor make it a takeover or not a takeover: the requesting phone finds out when it asks for the result, and asks the user to choose again (SHARING-212.2).

#### Scenario: the chosen member already has a phone

- **WHEN** Dana requests to be Casey; afterwards this phone applies the roster record of another phone representing Casey, and then Dana's row is tapped
- **THEN** the menu's message is "Casey has already joined from another phone. This request can't be approved.", and the only buttons are "Decline" and "Cancel"

#### Scenario: the chosen member is you

- **WHEN** Taylor's phone has not approved anyone yet, and Brisbane has no roster records; Dana's request's `memberId` is Taylor's member ID; Dana's row is tapped
- **THEN** that row is "Dana" and "Wants to join as Taylor"; the menu's message is "You're already in this group as Taylor. This request can't be approved.", and the only buttons are "Decline" and "Cancel"

#### Scenario: the chosen member was removed

- **WHEN** Dana requests to be Blake, and afterwards Blake is removed from Brisbane
- **THEN** the menu's message is "The member this request chose is no longer in this group. This request can't be approved.", with no "Approve"

#### Scenario: the same name as a member

- **WHEN** Dana requests to be a new member, with the name " casey "
- **THEN** the menu's message is "This group already has a member named Casey. This request can't be approved.", with no "Approve"

#### Scenario: there are already 20 members

- **WHEN** Brisbane has 20 members, and Dana requests to be a new member; another phone requests to be one of the members without a phone
- **THEN** the message of Dana's menu is "A shared group can have up to 20 members. This request can't be approved.", with no "Approve"; the other request's menu has "Approve"

#### Scenario: a request that can be approved

- **WHEN** Dana requests to be a new member, with the name "Dana"
- **THEN** the menu's message is "They'll see this group's expenses and can add and change them.", and the buttons are "Approve", "Decline" and "Cancel"

#### Scenario: taking over a member another phone represents

- **WHEN** the new phone requests to take over Dana, and that row is tapped
- **THEN** the menu's message is "Dana K. wants to take over Dana. Dana's current phone will lose access to this group right away.", and the buttons are "Approve", "Decline" and "Cancel" (GROUPS-132.2)

#### Scenario: taking over you

- **WHEN** the new phone's request is to take over Taylor, that is, this phone's own member; that row is tapped
- **THEN** the menu's message is "You're already in this group as Taylor. This request can't be approved.", and the only buttons are "Decline" and "Cancel"

#### Scenario: the member to be taken over has no phone

- **WHEN** the new phone's request is to take over Casey, who has no phone
- **THEN** the menu's message is "Casey hasn't joined from a phone, so there is nothing to take over. This request can't be approved.", with no "Approve"

#### Scenario: the phone of the member to be taken over has left

- **WHEN** the new phone requests to take over Dana; afterwards this phone downloads the events of Dana's phone leaving and of Dana being removed from the group, and the request that revokes that invite has not succeeded yet (SHARING-284.1), so the request is still listed
- **THEN** the menu's message is "The member this request chose is no longer in this group. This request can't be approved.", with no "Approve"

#### Scenario: the chosen member got a phone after the request was sent

- **WHEN** before Dana's phone has joined, the new phone requests to be Casey, who has no phone, not as a takeover; afterwards another phone is approved to represent Casey, and this phone has applied its roster record
- **THEN** the menu's message is "Casey has already joined from another phone. This request can't be approved.", with no "Approve": it has not become a takeover

#### Scenario: the chosen member's phone uses your user ID

- **WHEN** the roster record `phone-b` represents Casey, with the same user ID as this phone's, so Casey's row on Members has no second line; Dana requests to be Casey, not as a takeover; another new phone requests to take over Casey
- **THEN** the message of Dana's menu is "Casey has already joined from another phone. This request can't be approved.", with no "Approve"; the menu of the request to take over Casey has "Approve"

#### Scenario: the phone of the member to be taken over has left, and the invite is already revoked

- **WHEN** the new phone requests to take over Dana; afterwards this phone downloads the events of Dana's phone leaving and of Dana being removed from the group, and revokes that invite when the sync ends (SHARING-284.1)
- **THEN** Members has no requests section: that request is gone along with the invite (SHARING-190.2)

#### Scenario: the invite is waiting to be revoked

- **WHEN** two new phones, N and X, each request to take over Dana; this phone approved N's, the takeover is done, and Dana's old phone represents no one in the roster; afterwards the request that revokes that invite never succeeds, X's request is still listed, and its row is tapped
- **THEN** the menu's message is "This invite is no longer valid. Ask them to request again with a new link. This request can't be approved.", and the only buttons are "Decline" and "Cancel"; N is still the phone representing Dana

#### Scenario: an ordinary request, with the invite waiting to be revoked

- **WHEN** Dana requests to be a new member, and the menu is open; this phone syncs the event of another member phone leaving, and the request that revokes that invite does not succeed; "Approve" is tapped
- **THEN** "Unable to Approve" shows, with the message "This invite is no longer valid. Ask them to request again with a new link. This request can't be approved."; the API has received neither the snapshot's chunks nor the approval request, and Dana's phone is not a member phone

### Requirement: SHARING-195.3 Tapping Approve syncs, uploads a snapshot, and then sends the approval

WHEN the user taps "Approve" in the menu of a request that is not a takeover request, the mobile app SHALL do these steps in order, not doing the next when the one before did not succeed (a takeover request follows SHARING-322.1, and what it sends last is a request of the takeover API): sync this shared ledger (SYNC-68.3), and when this sync uploaded events, sync again, so that this phone's cursor is past the events it has just uploaded: it syncs again all the same when the download after the upload (SYNC-160.2) in the first sync gets no response, and whether syncing succeeded depends only on this last sync: it succeeded when the download at its start was done and it did not stop at a request that got no response (SHARING-200.2); then, in one SQLite transaction, check again, by the local data at that moment, whether this request can be approved (SHARING-194.2), record this phone's cursor in this shared ledger, prepare the events the approval is to write (SHARING-196.2), and read out the snapshot's content (SHARING-197.1, SYNC-114.3); upload that snapshot for the requesting phone; send the approval request (SHARING-173.2): the path carries the group ID and the requesting device ID, `request` is the SHA-256 of the content of the request in that row when the menu opened, `cursor` is the cursor recorded in that transaction, that is, the sequence number that snapshot covers, `snapshotId` is that of the snapshot just uploaded, `epoch` is this phone's key epoch in this shared ledger, and `senderKey` and `box` are as SHARING-198.1 says. So the check, the events, the snapshot and `cursor` are of one moment: when another sync after this—the app coming back to the foreground, or a change being saved—has moved this phone's cursor forward, what is sent is still the recorded one, the API says it is behind (SHARING-176.1), and this phone checks again as SHARING-200.2 says; it does not approve by data it has not checked. `request` names the content the member saw: when the requesting phone changes the content after the menu opened, the API says there is no such request (SHARING-174.1). During the time the snapshot is uploaded and the approval request sent, this shared ledger syncs as usual (SYNC-88.1, SYNC-89.4), without waiting for the approval to finish. Before the API answers that it is approved, the local data does not change because of this approval: there are no extra members, roster records or events waiting to upload.

#### Scenario: approving Dana

- **WHEN** Dana requests to be a new member, and Taylor's phone taps "Approve" in Dana's menu
- **THEN** the API receives, in order: Brisbane's download; every chunk of the snapshot for D; one `POST /groups/<Brisbane's group ID>/requests/<D>/approval`, whose `request` is the SHA-256 of Dana's request's content, whose `cursor` equals the sequence number that snapshot covers, whose `snapshotId` is that snapshot's, and whose `epoch` is 1

#### Scenario: uploading the phone's own changes before approving

- **WHEN** Taylor's phone added Dinner while it had no network; after it has a network, it lists requests and approves Dana
- **THEN** before the approval request is sent, Dinner's event has been uploaded, and this phone has downloaded it too; that snapshot has Dinner, and the sequence number it covers is that of Dinner's event

#### Scenario: the download after the upload gets no response

- **WHEN** Taylor's phone added Lunch while it had no network; after it has a network, it lists requests and approves Dana; the API confirms Lunch's upload, and the download after the upload gets no response
- **THEN** this phone syncs again and downloads Lunch's event; afterwards it uploads the snapshot and sends only one approval request, and the API answers that it is approved

#### Scenario: before the API answers

- **WHEN** the API has not answered the approval request yet
- **THEN** the members on Members are still Taylor, Casey and Blake; the local data has no Dana, no roster records and no events waiting to upload

#### Scenario: another sync downloads new events after the check

- **WHEN** Dana requests to be Casey; after "Approve" is tapped, while the API has not answered the request that uploads the snapshot yet, another phone uploads a roster record representing Casey, and the app comes back from the background to the foreground and syncs; only afterwards does the API answer the request that uploads the snapshot
- **THEN** the approval request's `cursor` equals the sequence number that snapshot covers, 1 below the group's latest sequence number, and the API refuses it, with the reason behind; this phone does not send the approval request again, and "Unable to Approve" shows, with the message "Casey has already joined from another phone. This request can't be approved."; Dana's phone is not a member phone

#### Scenario: the request's content changes after the menu opens

- **WHEN** Dana requests to be a new member, and Taylor's phone opens Dana's menu; meanwhile Dana's phone changes the request to be Casey, and on Taylor's phone the app comes back from the background to the foreground, syncs and lists requests; afterwards "Approve" is tapped in the menu that is still open
- **THEN** the approval request's `request` is the SHA-256 of the original content, and the API refuses it, with the reason no such request; "Unable to Approve" shows, with the message "This request has already been answered."; the requests section of Members has the row "Dana" and "Wants to join as Casey", and Dana's phone is not a member phone

### Requirement: SHARING-196.2 The approval carries the events of the new member and the roster records

WHEN sending the approval request, the mobile app SHALL make `events`, in order, the first event of each of these records, each encrypted with the group key as SYNC-67.1 says, each with a new event ID: this phone's own roster record, only when the roster in the local data does not have it yet, representing your member ID, your user ID and this phone's box public key; the new member's member record, only for a request to be a new member, whose member ID is a new lowercase version 4 UUID, whose name is the request's name, and which is not removed from the group (SYNC-34.1)—when the user tapped "Add Back" for this request (SHARING-288.1), this one is replaced by an event adding that former member back, which changes only their "whether it is removed from the group" to no, carries the version it is based on, and does not change their name; the requesting phone's roster record, whose record ID is the requesting device ID, representing the member ID of the chosen member, of that new member or of the former member added back, and the request's `userId` and `boxKey` (SYNC-250.2). Each event's format version is 1, it is judged as one that can be applied, and its stamp is a new stamp taken with the corrected time and this phone's device ID (SYNC-2.1), one after another; the latest stamp the phone has seen is recorded as they are taken, so when the approval does not succeed, these stamps are not given to other changes either. Like events waiting to upload, they are checked before they go into the snapshot and the approval request (SYNC-84.1, SYNC-85.1): those ahead of the corrected time at the moment they were taken by more than 300,000 milliseconds are replaced with new stamps as SYNC-85.1 says, and after the replacing, the latest stamp the phone has seen is the last one put in. This happens only when the latest stamp the phone has seen is ahead, yet no record holds it; without the replacing, no phone would apply events whose stamps are later than their received times by more than 10 minutes (SYNC-9.1), while the API had already recorded the requesting phone as a member phone, and the roster would not have it.

#### Scenario: the first approval, as a new member

- **WHEN** the phone's clock and the API's time are T+60,000, and Taylor's phone approves someone for the first time, and what it approves is Dana's request to be a new member
- **THEN** the approval request has three events, which can be decrypted with Brisbane's group key, in order: a roster record whose ID is this phone's device ID, representing Taylor's member ID, Taylor's user ID and this phone's box public key; a member record whose ID is a new lowercase version 4 UUID, with the name "Dana", not removed from the group; a roster record whose ID is D, representing that new member ID, Dana's user ID and Dana's box public key. The three events have no version they are based on, and their stamps are, in order, `T+60000/0/<this phone's device ID>` and the ones with counter 1 and counter 2

#### Scenario: a member chosen

- **WHEN** Taylor's phone approves someone for the first time, and what it approves is Dana's request to be Casey
- **THEN** the approval request has two events: this phone's own roster record, and D's roster record, representing Casey's member ID; there is no member record

#### Scenario: adding a former member back

- **WHEN** Casey is a former member of Brisbane; after Taylor's phone has approved others, it approves a request to be a new member whose name is "Casey", and "Add Back" was tapped in the alert (SHARING-288.1)
- **THEN** the approval request has two events: the event of Casey's member record, with only the unit "whether it is removed from the group", whose value is no, and the version it is based on is the stamp of Casey's removal; the requesting phone's roster record, representing Casey's original member ID. There is no new member record

#### Scenario: this phone is already in the roster

- **WHEN** after Taylor's phone has approved Dana, another phone E requests to be Blake, and Taylor's phone approves it
- **THEN** the approval request has only one event: E's roster record

#### Scenario: the stamps are no longer given to other changes

- **WHEN** the approval request for Dana gets no response; afterwards Brisbane is renamed in the same millisecond
- **THEN** the renaming event's stamp is later than those of the three events

#### Scenario: the latest stamp seen is 9 minutes ahead

- **WHEN** Taylor's phone has approved Dana, and Dana's phone has joined; Dana's phone uploaded two events: one permanently deleting an expense Taylor's phone does not have, and one changing that expense's title, whose stamp is 9 minutes later than the API's time (the same scenario as SYNC-85.1's); after Taylor's phone syncs, it approves another phone's request to be Blake
- **THEN** the approval request has only one event, whose stamp's milliseconds are the corrected time at that moment plus 1, with counter 0, not the millisecond 9 minutes later; the stamp of that roster record in the snapshot is the same as the event's

#### Scenario: the latest stamp seen is an hour ahead

- **WHEN** Taylor's phone's clock is set to T+3,660,000, and Dinner is then added, at which point a copy of the local data is kept; after syncing, the local data is switched back to that copy, and the phone syncs until it has no events waiting to upload; when the API's time is T+240,000, Dana's request to be a new member is approved, Dana's phone joins, and the two phones each sync
- **THEN** the milliseconds of the stamps of the approval request's three events are each not later than T+240,000 by more than 300,000; on each of the two phones, Brisbane's members include Dana, Brisbane is exactly the same on the two phones, and neither has any records events not applied leave

### Requirement: SHARING-197.1 The snapshot uploaded when approving carries the records the approval writes

WHEN uploading a snapshot for the requesting phone while approving, the mobile app SHALL upload it as SYNC-114.3 to SYNC-120.1 say, with the requesting device ID as the recipient device ID; besides every record the local data keeps for this shared ledger, the snapshot's records include the records of the events of SHARING-196.2: each unit's value and stamp, and the creation stamp, are that event's, and they are not records that existed when the group became a shared ledger. So the new phone has its own roster record and the member it represents as soon as it imports the snapshot, and nothing changes when it later downloads those events (SYNC-126.1). IF uploading the snapshot reports events waiting to upload, no key, the snapshot too large, snapshots full, or failure (SYNC-115.1, SYNC-118.2, SYNC-120.1), THEN the mobile app SHALL not send the approval request (SHARING-200.2).

#### Scenario: the snapshot has the new member and two roster records

- **WHEN** Taylor's phone approves someone for the first time, and what it approves is Dana's request to be a new member
- **THEN** once the snapshot for D is decrypted, its records include the member Dana and two roster records, each unit's value and stamp the same as those of the three events in the approval request; the other records are each of Taylor's phone's original records

#### Scenario: the snapshot cannot be uploaded

- **WHEN** the zeroth chunk of the snapshot upload is refused, with the reason snapshots full
- **THEN** the API receives no approval request; "Unable to Approve" shows (SHARING-200.2)

### Requirement: SHARING-198.1 The group key is in a box only the requesting phone can open

WHEN sending the approval request, the mobile app SHALL make `box` a box sealed like this (SHARING-8.1): the sender's private key is this phone's box private key (SHARING-136.1), and `senderKey` is its public key; the recipient's public key is the request's `boxKey`; the salt is the handover salt, that is, the key derived from the 32 bytes of the invite's secret, with the purpose `shared-expense/invite/handover/v1` and no salt given when deriving (SHARING-12.1); the context is four lines joined by newlines (`0x0A`), with no newline after the last line, encoded in UTF-8: `shared-expense/invite/handover/v1`, the invite's code, the group ID, and `epoch` written in decimal; the nonce is 24 bytes that `expo-crypto` gives, a new one each time. The box's content is the JSON object `{"keys":[{"epoch":<key epoch>,"key":"<the group key's 64 lowercase hexadecimal characters>"}]}` (`JSON.stringify`, with no extra spaces, encoded in UTF-8): one item for each group key from that snapshot's key epoch to `epoch`, in ascending order of epoch. Someone without the invite's secret cannot compute the handover salt, so when the API swaps the public key or the box, the requesting phone cannot open it.

#### Scenario: the requesting phone can open it

- **WHEN** Taylor's phone approves Dana
- **THEN** opening `box` with Dana's phone's box private key, the request's `senderKey`, the handover salt derived from S, and the context of the four lines `shared-expense/invite/handover/v1`, code A, Brisbane's group ID and `1` gives `{"keys":[{"epoch":1,"key":"<Brisbane's group key of key epoch 1>"}]}`; `senderKey` is the public key of this phone's box private key; the 2nd to the 25th byte of `box` are the 24 bytes that `expo-crypto` gave

#### Scenario: without the secret it cannot be opened

- **WHEN** it is opened with no salt, with the salt derived from S2 instead, with code B in place of the context's code, with Tokyo's group ID in place of the group ID, or with another public key in place of `senderKey`
- **THEN** in each case, it cannot be opened

### Requirement: SHARING-199.1 Syncs after the API answers that it is approved, and only then does the new member enter the local data

WHEN the API answers that it is approved, the mobile app SHALL sync this shared ledger once, downloading the events it has just sent and applying them as usual (SYNC-28.3): only then are the new member and the roster records stored in the local data; then it lists requests again (SHARING-190.2). After that, Members lists the new member, members with a phone show "Joined" (GROUPS-24.5), and the card is updated for the new members too (SHARING-109.2).

#### Scenario: after approving Dana

- **WHEN** Taylor's phone approves Dana's request to be a new member, and the API answers that it is approved
- **THEN** the members on Members, from top to bottom, are "Taylor (You)", "Casey", "Blake" and "Dana", and Dana's row has "Joined"; there is no requests section; the local data has no events waiting to upload; the API receives a new card, whose last member is Dana, whose `hasDevice` is `true`

#### Scenario: after approving Dana as Casey

- **WHEN** Taylor's phone approves Dana's request to be Casey
- **THEN** Members still has three members, and Casey's row has "Joined"; on the new card, Casey's `hasDevice` is `true`

### Requirement: SHARING-200.2 Explains why when the approval does not succeed, and the request is still there

IF the approval is not completed, THEN the mobile app SHALL not change the local data because of it, keep the received request, and show an alert titled "Unable to Approve", with a message depending on the reason: when the last sync before the approval stopped at a request that got no response, or uploading the snapshot for the requesting phone or sending the approval request got no response, "Connect to the internet and try again."; when the API refuses the approval with the reason no such request, "This request has already been answered.", and it lists requests again (SHARING-190.2), which is what happens when another member has handled it, or the requesting phone has cancelled it or changed its content; with the reason member phones full, "This group is full. A shared group can have up to 20 members."; when, after the sync, this phone no longer has that request's invite—the sync brought a revocation, or the invite has expired by the corrected time—it uploads no snapshot and sends no approval, the message is "This request has already been answered.", and it lists requests again (SHARING-190.2), so it is no longer a received request: when the invite is no longer valid, the API no longer keeps its requests (SHARING-174.1); when, after the sync, this request can no longer be approved, the sentence for that reason in SHARING-194.2; in other cases—the download at the start of the last sync got a response but was not done, there are still events waiting to upload after the sync, there is no group key, the snapshot uploaded for the requesting phone is too large or snapshots are full, other refusals, and a response the phone cannot read—"Something went wrong. Try again later.". The last sync is SHARING-195.3's second sync, or the first when there is no second; its requests are the download at the start of the sync, the download of the snapshot for this phone when it has fallen behind (SYNC-164.1), the uploads of events, and the download after the upload (SYNC-160.2). It stops at a request that got no response when the last of these requests it sent got no response: when a download or the snapshot download gets no response, the sync ends there; when a batch of the upload gets no response, the sync also ends there if no earlier batch in this sync was confirmed, and if an earlier batch was confirmed, it still downloads again as SYNC-160.2 says, and when that download gets a response, this sync does not stop at a request that got no response; there are then still events waiting to upload, which falls under other cases. When the download after the upload in the last sync gets a response that is not a page (SYNC-160.2), the approval goes on as usual: this phone's cursor does not yet cover the events it has just uploaded, and when the API says it is behind, it syncs again and sends again as below. The snapshot the sync uploads at its end for another member phone (SYNC-166.1) is not for this approval: whether it gets no response, is refused, is too large, or snapshots are full, the approval goes on as usual, and no alert shows. IF the API refuses the approval with the reason behind, THEN the mobile app SHALL show no alert, sync again, check again in one transaction as SHARING-195.3 says whether it can be approved and record the cursor, and send the approval request again with the same snapshot and the same events, `cursor` being the one recorded this time; when it can no longer be approved, it does not send again, and the message is the sentence for that reason in SHARING-194.2. One approval sends again this way at most two times; when it is still behind the third time, it falls under other cases. IF the reason is no snapshot, THEN the mobile app SHALL upload a snapshot again and send again, and when it is refused again, it falls under other cases.

#### Scenario: no network

- **WHEN** the phone has no network, and "Approve" is tapped in Dana's menu
- **THEN** "Unable to Approve" shows, with the message "Connect to the internet and try again."; Dana's row is still there; the local data has no Dana and no events waiting to upload

#### Scenario: the download after the upload in the second sync gets no response

- **WHEN** Taylor's phone has one event waiting to upload, and "Approve" is tapped in Dana's menu; while the first sync downloads after its upload, another change is saved (SYNC-160.2), the second sync uploads it, and after the API confirms it, the download after the upload gets no response
- **THEN** the API receives neither the snapshot's chunks nor the approval request; "Unable to Approve" shows, with the message "Connect to the internet and try again."; Dana's row is still there

#### Scenario: the response to the download after the upload is not a page

- **WHEN** Taylor's phone has one event waiting to upload, and "Approve" is tapped in Dana's menu; while the first sync downloads after its upload, another change is saved (SYNC-160.2), the second sync uploads it, and after the API confirms it, the API answers 500 to the download after the upload
- **THEN** no alert shows; the API receives every chunk of the snapshot for D and the first approval request, and refuses it, with the reason behind; this phone syncs again and sends the second approval request, and the API answers that it is approved

#### Scenario: the later batch of the upload gets no response, and the download after it gets a response

- **WHEN** Taylor's phone has one event waiting to upload, and "Approve" is tapped in Dana's menu; while the first sync downloads after its upload, 101 more changes are saved, and the second sync uploads them in two batches (SYNC-76.1): the API confirms the 100 of the earlier batch, the later batch gets no response, and the download after the upload gets a page
- **THEN** the API receives neither the snapshot's chunks nor the approval request; "Unable to Approve" shows, with the message "Something went wrong. Try again later."; this phone still has one event waiting to upload, and Dana's row is still there

#### Scenario: the snapshot uploaded for another member phone gets no response

- **WHEN** after Dana's phone has joined, Taylor's phone is waiting for a snapshot (SYNC-162.1); Evan requests to be a new member, and Dana's phone taps "Approve" in Evan's menu; the snapshot the sync uploads at its end for Taylor's phone gets no response
- **THEN** no alert shows; the API then receives every chunk of the snapshot for Evan's phone and one approval request, and answers that it is approved, and Evan's phone is a member phone

#### Scenario: another member has already handled it

- **WHEN** the API refuses the approval request, with the reason no such request; afterwards, when requests are listed, there are no requests on the API
- **THEN** "Unable to Approve" shows, with the message "This request has already been answered."; Members has no requests section

#### Scenario: member phones full

- **WHEN** the API refuses the approval request, with the reason member phones full
- **THEN** the message is "This group is full. A shared group can have up to 20 members."

#### Scenario: it can no longer be approved after the sync

- **WHEN** Dana requests to be Casey; the sync after "Approve" is tapped downloads the roster record of another phone representing Casey
- **THEN** the API receives neither the snapshot's chunks nor the approval request; the message is "Casey has already joined from another phone. This request can't be approved."

#### Scenario: after the sync, the invite has already been revoked

- **WHEN** Dana requests to be a new member; another phone has revoked the invite, which Taylor's phone has not synced yet; "Approve" is tapped in Dana's menu
- **THEN** the API receives neither the snapshot's chunks nor the approval request; "Unable to Approve" shows, with the message "This request has already been answered."; Members has no requests section

#### Scenario: syncing again and sending again when behind

- **WHEN** the API refuses the first approval request, with the reason behind, and Brisbane has one more event from another phone at that time
- **THEN** no alert shows; the API then receives Brisbane's download and the second approval request, whose `cursor` is 1 above the first's, and whose `snapshotId` and `events` are the same as the first's; after the API answers that it is approved, Dana is a member

#### Scenario: behind every time

- **WHEN** the API refuses the approval request every time, with the reason behind
- **THEN** the API receives three approval requests in all; afterwards "Unable to Approve" shows, with the message "Something went wrong. Try again later."

#### Scenario: uploading again when there is no snapshot

- **WHEN** the API refuses the first approval request, with the reason no snapshot
- **THEN** the API then receives every chunk of another snapshot and the second approval request, whose `snapshotId` is the new snapshot's; when it is refused again, with the reason no snapshot, "Something went wrong. Try again later." shows

#### Scenario: other cases

- **WHEN** Brisbane has events waiting to upload that cannot be uploaded (group full, SYNC-82.1); or the API refuses the approval with the reason key epoch; or it answers 500
- **THEN** in each case, "Unable to Approve" shows, with the message "Something went wrong. Try again later."; Dana's row is still there

### Requirement: SHARING-395.1 When one of an approval's requests is refused with the reason clock, or the clock offset changes after the stamps are taken, redoes the events and the snapshot, and does not send the original body

WHEN approving a request (SHARING-195.3; a takeover request follows SHARING-322.1) takes stamps in that transaction, the mobile app SHALL record, in the same transaction, the clock offset the local data stores at that moment (SHARING-27.2): the stamps of this approval's events are taken by it. IF afterwards the request that uploads a chunk of the snapshot for the requesting phone, or the approval request or the request of the takeover API, is refused by the API with the reason clock, and the response carries the API's time, THEN the mobile app SHALL change the clock offset and store it as SHARING-27.2 says, but not send the original body again, and instead redo as below: SHARING-27.2 asks the caller for the body after storing the clock offset, and a chunk of the snapshot gives no body at that moment, so it is that requirement's "When the caller fails as it is asked for the body, sending a request fails, and the request is not sent again"; the approval request and the request of the takeover API give, at that moment, the body after the redo. The same holds when the chunk that sync's SYNC-377.1 sends again after waiting is refused this way: it is not sent again as that requirement says. IF, before starting to upload a snapshot for the requesting phone, or before sending the approval request or the request of the takeover API—the times it uploads again and sends again because of behind or no snapshot count too (SHARING-200.2, SHARING-326.1)—the clock offset the local data stores is not the one recorded when the stamps were taken, THEN the mobile app SHALL not send that request, and redo as below too: the clock offset was then changed by a request that is not one of this approval's requests, such as another shared ledger's sync, listing requests, or the sync done when it is behind; this approval's requests are signed with the new clock offset and are not refused, yet stamps taken by the old clock offset may be later than the API's time by more than 10 minutes.

Redoing is: after the clock offset is stored, redo SHARING-195.3's transaction—in the same SQLite transaction, check again, by the local data at that moment, whether this request can be approved, record this phone's cursor in this shared ledger, record the clock offset at that moment, take new stamps with the corrected time at that moment for the events the approval is to write (SHARING-196.2; a takeover follows SHARING-323.1; checked first all the same), and read out the snapshot carrying these events' records (SHARING-197.1)—then upload this new snapshot for the requesting phone from the zeroth chunk, with a new snapshot ID (sync's SYNC-116.1), and no chunk of the original one is sent any more; then send the approval request or the request of the takeover API: the path and `request` are the same as the original's, and every other field is prepared by this redo: `events` is the events with the new stamps, `snapshotId` is the new snapshot's, `cursor` is the one recorded in the redo, and `epoch`, `senderKey` and `box` are prepared again as SHARING-198.1 says. For a takeover, the redone transaction also finds the phones leaving and the phones staying again (SHARING-322.1), and once the new snapshot is uploaded, it generates another new group key and seals every box again (SHARING-324.1): `remove`, `boxes`, `box` and `events` are all prepared by this time's roster and this key, and `epoch` is the key epoch at that time plus 1; the key prepared the first time and those boxes are no longer used: that key was not stored, and the request carrying it was either not sent or refused by the API. After the redo, the same snapshot, the same events, the same boxes and "when preparing the request" that SHARING-200.2 and SHARING-326.1 speak of all refer to the redone one; how many times it can send again for behind and for no snapshot is counted from beginning to end as those two requirements say, and is not counted anew because of the redo. So a phone whose clock is set ahead after the sync and before the stamps are taken does not hand the API, along with the approval, events whose stamps are later than their received times by more than 10 minutes, which no phone applies (sync's SYNC-9.1). When, in the redo, this request can no longer be approved, or this phone no longer has its invite (including when it has expired by the corrected time), it uploads no snapshot and sends no request, and follows SHARING-200.2's sentence for that reason.

One approval is redone only once, whether because of a refusal or because the clock offset changed: when, after the redo, one of this approval's requests—a chunk of the new snapshot, or the approval request or the request of the takeover API—is again refused with the reason clock, the clock offset is changed and stored all the same, and nothing is sent again or redone again; when, after the redo, at the times stated above, the clock offset is again not the one recorded in the redo, that request is not sent, and nothing is redone again; in each of the two cases the approval does not succeed, and it falls under SHARING-200.2's other cases, a takeover under SHARING-326.1. The own requests of the syncs before the approval and of the syncs done when it is behind (SHARING-195.3, SHARING-200.2) are not this approval's requests: when they are refused with the reason clock, they are corrected and sent again as SHARING-27.2 says, the sync goes on as usual (sync's SYNC-87.1), and the approval does not fail because of it. The sync before the approval comes before the stamps are taken, so when it changes the clock offset, no redo is needed; when the sync done when it is behind changes the clock offset, the approval is redone as above before the approval request or the request of the takeover API is sent again.

#### Scenario: the clock is set 12 minutes ahead after the sync and before the stamps are taken

- **WHEN** the phone's clock and the API's time are T+60,000, Taylor's phone approves someone for the first time, and what it approves is Dana's request to be a new member; after the download of the sync before the approval gets a response, the phone's clock is set to T+780,000
- **THEN** the API receives, in order: the zeroth chunk of one snapshot, with request time T+780,000, refused with the reason clock; the zeroth chunk of another snapshot, with a different snapshot ID and request time T+60,000; one approval request, whose `snapshotId` is the second snapshot's, and whose three events' stamps are, in order, `T+60000/0/<this phone's device ID>`, `T+60001/0/…` and `T+60002/0/…`. The zeroth chunk of the first snapshot is not sent again. The snapshot for D is the second one, and its records' stamps are the same as those of these three events. After Dana's phone joins and the two phones each sync, on each of the two phones Brisbane's members include Dana, Brisbane is exactly the same on the two phones, and neither has any records events not applied leave

#### Scenario: the approval request is refused with the reason clock

- **WHEN** the same request; after the snapshot uploaded for D is stored and before the approval request is sent, the phone's clock is set to T+780,000
- **THEN** the API receives, in order: the zeroth chunk of the first snapshot; one approval request, whose three events' stamps are `T+60000/0/…` to `T+60000/2/…`, refused with the reason clock; the zeroth chunk of another snapshot, with a different snapshot ID; the second approval request, whose `request` is the same as the first's, whose `snapshotId` is the second snapshot's, whose `cursor` is the sequence number that snapshot covers, and whose three events' stamps are `T+60000/3/…` to `T+60000/5/…`, the requesting phone's roster record among them representing the member ID of the member record in this request. The API answers that the request is approved; the snapshot for D is the second one. After Dana's phone joins and the two phones each sync, Brisbane's members have only one Dana, and neither of the two phones has any records events not applied leave

#### Scenario: refused with the reason clock again after the redo

- **WHEN** in the first scenario, after the API refuses the zeroth chunk of the first snapshot, the API's time becomes T+3,660,000
- **THEN** the API receives the zeroth chunks of two snapshots in all, with different snapshot IDs, each refused with the reason clock, and receives no approval request; the approval does not succeed, under SHARING-200.2's other cases; D is not a member phone, the request is still there, and the local data has no Dana and no events waiting to upload; the next request this phone sends has request time T+3,660,000

#### Scenario: it can no longer be approved in the redo

- **WHEN** after Dana's phone joins, Evan requests to be Casey, and Taylor's phone approves the request; after the download of the sync before the approval gets a response, the phone's clock is set to T+780,000; while the API has not answered the zeroth chunk of the snapshot yet, another phone uploads a roster record representing Casey, and on Taylor's phone the app comes back to the foreground and syncs
- **THEN** the API receives the zeroth chunk of only one snapshot, refused with the reason clock, and no approval request; the approval does not succeed, with the reason of the kind "Casey has already joined from another phone. This request can't be approved."; Evan's phone is not a member phone, and the request is still there

#### Scenario: in the redo, the invite has expired by the corrected time

- **WHEN** after Dana's request is listed, the API's time and the phone's clock reach 1 minute after the invite expires, and Taylor's phone approves the request; after the download of the sync before the approval gets a response, the phone's clock is set 12 minutes back, and by the corrected time at that moment the invite has not expired yet
- **THEN** the API receives the zeroth chunk of only one snapshot, refused with the reason clock, and no approval request; the approval does not succeed, of the kind "This request has already been answered." (SHARING-200.2); D is not a member phone

#### Scenario: a takeover

- **WHEN** the new phone requests to take over Dana, and Taylor's phone approves the takeover; after the download of the sync before the approval gets a response, the phone's clock is set 12 minutes ahead
- **THEN** the API receives, in order: the zeroth chunk of one snapshot, refused with the reason clock; the zeroth chunk of another snapshot, with a different snapshot ID; one request of the takeover API, whose `snapshotId` is the second snapshot's, and the milliseconds of whose two events' stamps are each not later than the API's time by more than 300,000. The API answers that the takeover is done; after the new phone joins and the two phones each sync, the user ID Dana stores is the new phone's, and neither of the two phones has any records events not applied leave

#### Scenario: the chunk sent again after the wait is refused with the reason clock

- **WHEN** in the first scenario, the API answers 503 to the zeroth chunk of the first snapshot
- **THEN** the phone waits 2,000 milliseconds and sends the same chunk again (sync's SYNC-377.1), with request time T+782,000, and the API refuses it with the reason clock; this chunk has no third time: the API next receives the zeroth chunk of another snapshot, with a different snapshot ID and request time T+60,000, and one approval request, whose `snapshotId` is the second snapshot's, and whose three events' stamps are `T+60000/0/…`, `T+60001/0/…` and `T+60002/0/…`. After Dana's phone joins and the two phones each sync, neither of the two phones has any records events not applied leave

#### Scenario: the request of the takeover API is refused with the reason clock

- **WHEN** the new phone requests to take over Dana, and Taylor's phone approves the takeover; after the snapshot uploaded for the new phone is stored and before the request of the takeover API is sent, the phone's clock is set 12 minutes ahead
- **THEN** the API receives, in order: the zeroth chunk of the first snapshot; one request of the takeover API, refused with the reason clock; the zeroth chunk of another snapshot, with a different snapshot ID; the second request of the takeover API, whose `request` is the same as the first's, whose `snapshotId` is the second snapshot's, whose `epoch` is 2, whose `remove` is Dana's old phone, and whose `boxes` has only the one for Taylor's phone. In the second request, the boxes for Taylor's phone and for the new phone hold the same key, which is not the same as the first request's; its two events can be decrypted with this key, and their stamps differ from the first request's. The API answers that the takeover is done; the group key of epoch 2 that Taylor's phone stores is the second key. After the new phone joins and the two phones each sync, the user ID Dana stores is the new phone's, and neither of the two phones has any records events not applied leave

#### Scenario: one more phone staying when the takeover is redone

- **WHEN** the same takeover; after the snapshot uploaded for the new phone is stored and before the request of the takeover API is sent, Dana's phone has approved Evan's phone to represent Casey, Taylor's phone has synced it, and then the clock is set 12 minutes ahead
- **THEN** the first request of the takeover API has in `boxes` only the one for Taylor's phone, and it is refused with the reason clock; the second request of the takeover API has in `boxes` the ones for Taylor's phone and for Evan's phone, and its `remove` is Dana's old phone; Evan's phone can open the box for it, which holds the second request's key. The API answers that the takeover is done

#### Scenario: after the stamps are taken and before the snapshot is uploaded, another request changes the clock offset

- **WHEN** in the first scenario, after Taylor's phone takes the stamps and before it sends the zeroth chunk of the first snapshot, another request of this phone that is not one of this approval's requests is refused with the reason clock, and the clock offset is changed to -720,000
- **THEN** none of this approval's requests is refused; the API receives only the zeroth chunk of one snapshot and one approval request, each with request time T+60,000, whose three events' stamps are `T+60000/0/…`, `T+60001/0/…` and `T+60002/0/…`, and the stamps of the records of the snapshot for D are the same as theirs. After Dana's phone joins and the two phones each sync, neither of the two phones has any records events not applied leave

#### Scenario: after the snapshot is stored and before the approval is sent, another request changes the clock offset

- **WHEN** Taylor's phone approves Dana's request; after the snapshot uploaded for D is stored and before the approval request is sent, the phone's clock is set to T+780,000, another request of this phone that is not one of this approval's requests is refused with the reason clock, and the clock offset is changed to -720,000
- **THEN** the API receives, in order: the zeroth chunk of the first snapshot; the zeroth chunk of another snapshot, with a different snapshot ID; one approval request, whose `snapshotId` is the second snapshot's, and whose three events' stamps are `T+60000/3/…` to `T+60000/5/…`. The approval request carrying the first time's events is not sent; none of this approval's requests is refused. The API answers that the request is approved, and the snapshot for D is the second one

#### Scenario: the clock offset changes again after the redo

- **WHEN** in the previous scenario, after the second snapshot is stored and before the approval request is sent, the phone's clock is set back to T+60,000, another request of this phone that is not one of this approval's requests is again refused with the reason clock, and the clock offset is changed back to 0
- **THEN** the API receives the zeroth chunks of two snapshots in all, and no approval request; the approval does not succeed, under SHARING-200.2's other cases; D is not a member phone, the request is still there, and the local data has no Dana and no events waiting to upload

#### Scenario: the sync done when it is behind is refused with the reason clock

- **WHEN** the API refuses the first approval request, with the reason behind; at that moment the phone's clock is set to T+780,000
- **THEN** the download of the following sync is refused with the reason clock, and is sent again after the correction, and the sync succeeds; no alert shows; the API next receives the zeroth chunk of another snapshot, with a different snapshot ID, and the second approval request, whose `snapshotId` is the second snapshot's, whose three events' stamps are newly taken, each later than the first request's, with milliseconds T+60,000, and whose `cursor` is the one recorded in the redo. The API answers that the request is approved, and the snapshot for D is the second one

#### Scenario: the sync before the approval is refused with the reason clock

- **WHEN** after the phone's clock is set to T+780,000, Taylor's phone approves Dana's request
- **THEN** the download of the sync before the approval is refused with the reason clock, and is sent again after the correction; the API receives only the zeroth chunk of one snapshot and one approval request, and the milliseconds of the three events' stamps are T+60,000. The API answers that the request is approved

### Requirement: SHARING-201.1 Tapping Decline sends the rejection

WHEN the user taps "Decline" in a request's menu, the mobile app SHALL send the rejection request (SHARING-172.1): the path carries the group ID and the requesting device ID, and the URL's `request` is the SHA-256 of the content of the request in that row when the menu opened; once the API answers that the request is rejected, that request is no longer a received request. Rejecting does not sync, does not change the local data, and writes no events. IF the rejection does not succeed, THEN the mobile app SHALL keep the request, and show an alert titled "Unable to Decline": with no response, the message is "Connect to the internet and try again."; with the reason no such request, it is "This request has already been answered.", and it lists requests again, so that when the requesting phone has changed the content, the new one is still there; in other cases it is "Something went wrong. Try again later.".

#### Scenario: rejecting Dana

- **WHEN** "Decline" is tapped in Dana's menu
- **THEN** the API receives `DELETE /groups/<Brisbane's group ID>/requests/<D>?request=<SHA-256 of Dana's request's content>`, with no body; Members has no requests section, and Brisbane's screen has no requests button; the local data does not change, and has no events waiting to upload

#### Scenario: no network

- **WHEN** the phone has no network, and "Decline" is tapped in Dana's menu
- **THEN** "Unable to Decline" shows, with the message "Connect to the internet and try again."; Dana's row is still there

#### Scenario: another member has already handled it

- **WHEN** the API refuses this request, with the reason no such request; afterwards, when requests are listed, there are no requests on the API
- **THEN** "Unable to Decline" shows, with the message "This request has already been answered."; Members has no requests section

#### Scenario: a response the phone cannot read

- **WHEN** the API answers 500 to the rejection request
- **THEN** the message is "Something went wrong. Try again later."; Dana's row is still there

#### Scenario: the request's content changes after the menu opens

- **WHEN** Dana requests to be Casey, and Taylor's phone opens Dana's menu; meanwhile Dana's phone changes the request to be a new member; afterwards "Decline" is tapped in the menu
- **THEN** the API refuses this request, with the reason no such request, and the new one is still there; "Unable to Decline" shows, with the message "This request has already been answered."; the requests section of Members has the row "Dana" and "Wants to join as a new member"

### Requirement: SHARING-202.1 A shared ledger handles one request at a time

WHILE a shared ledger has a request being handled, the mobile app SHALL show "Approving…" or "Declining…" on the second line of that request's row, and tapping any request's row of this shared ledger does nothing; closing Members does not interrupt the handling. When Members is already closed as the handling's result arrives, the local data and the received requests SHALL still be handled by that result all the same, but no alert shows.

#### Scenario: while approving is in progress

- **WHEN** the received requests are Dana's and another phone's; "Approve" is tapped in Dana's menu, and while the API has not answered the approval request yet, the other request's row is tapped, then Dana's row
- **THEN** Dana's row is "Dana" and "Approving…"; neither of the two taps shows a menu, and the API receives no further approval or rejection requests

#### Scenario: while rejecting is in progress

- **WHEN** "Decline" is tapped in Dana's menu, and the API has not answered yet
- **THEN** Dana's row is "Dana" and "Declining…"

#### Scenario: the result arrives only after Members is closed

- **WHEN** while the API has not answered the approval request yet, Members is closed; afterwards the API answers that the request is approved, or answers 500
- **THEN** in neither of the two cases does an alert show; when it is approved, Members opened again has Dana, and Dana's row has "Joined"; when it answers 500, Members opened again still has Dana's row in the requests section

### Requirement: SHARING-203.1 The request's content and the group key leave the phone only as ciphertext

The mobile app SHALL not put the request's name, the chosen member's member ID, the request's user ID and box public key, the new member's member ID, the group key, the invite's secret, the request key or the handover salt in plaintext into any request: none of them is in the URL, the signed fields or the body, whether as raw bytes, hexadecimal or Base64.

#### Scenario: listing, approving and rejecting

- **WHEN** Dana requests to be a new member, with the name "Dana K."; Taylor's phone lists requests and approves Dana; another phone requests to be Casey, and Taylor's phone rejects it
- **THEN** none of "Dana K.", Dana's user ID and box public key, Casey's member ID, the new member's member ID, Brisbane's group key, S, the request key and the handover salt can be found in any request the API receives

### Requirement: SHARING-204.1 A request for approving or asking for the result that gets no response in time is given up after 60 seconds

IF a request sent when listing requests, approving, rejecting or asking for the result has not finished receiving its response 60 seconds after it was sent, THEN the mobile app SHALL give up that request and treat it as having got no response: listing follows SHARING-190.2, approving follows SHARING-200.2, rejecting follows SHARING-201.1, and asking for the result follows SHARING-215.1; the requests that syncing, uploading a snapshot and importing a snapshot send follow SYNC-97.1. A response that arrives after the request is given up does not count. Requests this phone sends afterwards do not wait for the one given up. Each request sent has its own 60 seconds: the time the API asks the phone to wait (SHARING-28.1) is not counted in them, and the retry sent after that wait or after the clock is corrected starts counting again.

#### Scenario: approving never gets a response

- **WHEN** "Approve" is tapped in Dana's menu, and the API accepts the approval but never answers; 50 seconds pass; another 15 seconds pass; only afterwards does the API answer
- **THEN** at 50 seconds, Dana's row is "Approving…"; after another 15 seconds, "Unable to Approve" shows, with the message "Connect to the internet and try again."; after the answer arrives, no other alert shows

#### Scenario: rejecting never gets a response

- **WHEN** "Decline" is tapped in Dana's menu, and the API never answers; 65 seconds pass
- **THEN** "Unable to Decline" shows, with the message "Connect to the internet and try again."; Dana's row is still there

#### Scenario: listing and asking for the result never get a response

- **WHEN** the request that lists requests is never answered, and after 65 seconds the user opens Members again; or the request that asks for the result from Dana's phone is never answered, and after 65 seconds that request is opened again
- **THEN** in each case, a new request is sent again, without waiting for the original one; no alert shows

### Requirement: SHARING-210.2 Asks for the result when the app opens and when a request is opened

WHEN the app opens (sync: launching, or coming back from the background to the foreground), the mobile app SHALL ask for the result once for each request in the local data that is not sent, waiting for approval, must choose again, or approved but not yet fully joined; going back to how the app is after loading when an import finishes (backup's BACKUP-14.1) does not count as the app opening, and importing connects to no server (BACKUP-11.3), so the requests an export file brings are asked about only when the app next opens; WHEN Join Group opens for one such request (from the link, SHARING-131.2; or from the request card, GROUPS-108.2), or the user taps "Try Again" on a request approved but not yet fully joined (SHARING-221.1), the result SHALL be asked for once for that request. Asking for the result is sending the request that asks for the result (SHARING-183.1), with that request's code in the path; it neither sends the request again nor cancels it. It does not ask at these times: this phone's authorization has lapsed (SHARING-29.1); the app was built without the API's URL; that request is being sent or being cancelled (SHARING-134.2, SHARING-142.1); that request is already asking for the result or joining is in progress, in which case what it waits for is the result of that same asking. A request that is rejected or whose invite is no longer valid is not asked about. While there is no result yet, Join Group and the request card show the same as before asking.

#### Scenario: relaunching the app

- **WHEN** after sending the request, Join Group is closed, and the app is relaunched
- **THEN** the API receives one `GET /invites/3q2-7wEjRWeJq83vEjRWeA/request`, a signed request whose device ID is this phone's; it receives no request that sends a request or cancels a request

#### Scenario: coming back from the background

- **WHEN** after sending the request, the app goes to the background and comes back to the foreground
- **THEN** the API receives one more request that asks for the result

#### Scenario: opening the request

- **WHEN** after sending the request, the request card is tapped on the Groups root screen; after Join Group is closed, Brisbane's link is opened again
- **THEN** each of the two times, one request that asks for the result is received; before the answer, Join Group shows "Waiting for Approval"

#### Scenario: two requests

- **WHEN** the phone has Brisbane's and Tokyo's requests, and the app is relaunched
- **THEN** the API receives two requests that ask for the result, with codes A and B respectively

#### Scenario: an unsent request is asked about too

- **WHEN** "Send Request" was tapped with no network; after the phone has a network, the app is relaunched
- **THEN** the API receives one request that asks for the result, and no request that sends a request

#### Scenario: times it does not ask

- **WHEN** this phone's authorization has lapsed; or the app was built without the API's URL; or the API has not yet answered the request that sends a request; the app is relaunched, or that request is opened
- **THEN** the API receives no request that asks for the result

#### Scenario: after an import

- **WHEN** the API has no rooms; after sending the request, Join Group is closed, and the data is exported; the export file just made is imported, in which that request is still waiting for approval, and the app goes back to how it is after loading; an hour passes; afterwards the app goes to the background and comes back
- **THEN** during the hour after the import, the API receives no request that asks for the result; on coming back to the foreground it receives one (when the API has rooms, the phone also asks once more when the doorbell connection is established, SHARING-393.2)

#### Scenario: already asking

- **WHEN** while the API has not answered the request that asks for the result yet, Join Group is closed and that request is opened again
- **THEN** the API receives no further request that asks for the result

### Requirement: SHARING-211.1 The API says it is still waiting, or that there is no such request

WHEN the API answers `{"state":"waiting"}`, the mobile app SHALL record an unsent request as waiting for approval: the API has already accepted it; and read the invite once (the same request as SHARING-124.1's), to see by the card whether this request still fits (SHARING-212.2). When reading the invite gets no response, is refused, gets a response the phone cannot read, or the card cannot be decrypted, the request does not change. The same holds when reading the invite is refused with the reason no such invite: it does not close out the request as SHARING-214.1 says: a member may have approved it between these two requests and then revoked the invite, in which case the API keeps its handover, and the next time the phone asks for the result, it gets the answer that it is approved (SHARING-183.1); when the invite really is no longer valid and the request was not approved, only the next time it asks for the result does it get no such invite. WHEN the API answers `{"state":"none"}`, a request waiting for approval or one that must choose again has been rejected (SHARING-213.1); an unsent request does not change: the API has not received it, and the mobile app does not send it again either (SHARING-139.2).

#### Scenario: still waiting

- **WHEN** after sending the request, that request is opened, and the API answers `{"state":"waiting"}`
- **THEN** the API next receives one unsigned `GET /invites/3q2-7wEjRWeJq83vEjRWeA`; Join Group still shows "Waiting for Approval", and the request card is still "Waiting for approval"

#### Scenario: the API in fact accepted it

- **WHEN** the API accepted the request, but the response did not reach the phone; afterwards the app is relaunched, and the API answers `{"state":"waiting"}`
- **THEN** the request in the local data is waiting for approval; the request card changes from "Not sent" to "Waiting for approval"; the API receives no further request that sends a request

#### Scenario: the API has not received the unsent request

- **WHEN** "Send Request" was tapped with no network; after the phone has a network, the app is relaunched, and the API answers `{"state":"none"}`
- **THEN** the request card is still "Not sent"; the API receives no request that sends a request; when the request is opened, Join Group shows "Your request hasn't been sent.", "Try Again" and "Cancel Request"

#### Scenario: the card cannot be read

- **WHEN** the API answers `{"state":"waiting"}`, and the reading of the invite that follows gets 500, gets no response, or is refused with the reason no such invite
- **THEN** the request is still waiting for approval, the local data still stores the link's secret, and no alert shows

#### Scenario: approved, and the invite revoked, between the two requests

- **WHEN** after the API answers `{"state":"waiting"}`, a member approves this request and revokes the invite, so the reading of the invite that follows is refused with the reason no such invite; afterwards the app is relaunched
- **THEN** first the request card is still "Waiting for approval"; after the relaunch, asking for the result gets the answer that it is approved, and this phone has fully joined

### Requirement: SHARING-212.2 Asks the user to choose again when the request does not fit the card

IF, on the card read when asking for the result, the member the request chose is not on the card; or the request is not a takeover request, and the chosen member already has a phone; or the request is a takeover request, and the chosen member has no phone, or the card has no member with a phone other than that member; or the request is to be a new member, and the card has 20 or more members, or a member has the same name as the request's name, THEN the mobile app SHALL record the request as one that must choose again: the member's phone will not approve such a request (SHARING-194.2), or no phone can approve it (SHARING-320.1). When the request fits the card again, a request that must choose again goes back to waiting for approval. What Join Group shows for a request that must choose again SHALL be the form of SHARING-125.2 to SHARING-129.2 and SHARING-320.1, shown from that card, with the request's name brought into the name field, and the row chosen by default decided by the request's name as SHARING-126.1 says, plus one more sentence at the top, "Choose again. Your earlier choice is no longer available.", and "Cancel Request" below "Send Request" (SHARING-142.1). That card is the one read when asking for the result during this run of the app, and is not stored in the local data: when Join Group is opened for a request that must choose again and does not have that card yet—for example, after a relaunch—it first asks for the result (SHARING-210.2), its content meanwhile being only "Loading invite…", and the form shows only once the card is read; when asking for the result or reading the invite gets no response, it shows "Connect to the internet to join this group." and "Try Again", and when it gets a response the phone cannot read, "Something went wrong. Try again later." and "Try Again" (as in SHARING-133.1); tapping "Try Again" asks again, and the request does not change. Tapping "Send Request" sends this request again with the name and the choice on the form (SHARING-134.2), whether it is a takeover request following the row chosen on the form (SHARING-320.1), and the API replaces the original content (SHARING-113.1); only once the API answers that the request is sent is the request in the local data changed to the name and the choice on the form, and it goes back to waiting for approval. IF this sending has no result (the cases of SHARING-139.2), THEN the mobile app SHALL leave the request in the local data unchanged, still one that must choose again, with the original name and choice: the API may still store the original one, and if the local one were changed to the new one, the next time the API says it is still waiting, this phone would take the new choice as sent. Join Group then shows, as SHARING-139.2 says, "Your request hasn't been sent.", the sentence giving the reason, "Try Again" and "Cancel Request", and tapping "Try Again" sends again the one on the form; the request card is still "Choose again", and closing and opening again shows the form for choosing again.

#### Scenario: the chosen member taken by someone else

- **WHEN** the sent request chose Casey; afterwards Casey's `hasDevice` on the card becomes `true`; the app is relaunched, and the API answers `{"state":"waiting"}`
- **THEN** the request card is "Brisbane" and "Choose again"; after it is tapped, Join Group has, from top to bottom, "Choose again. Your earlier choice is no longer available.", "Brisbane", the name field with the content "Dana", "Join as", "New Member", "Taylor" and "Already joined", "Casey" and "Already joined", "Blake", "A member of this group has to approve your request.", "Send Request" and "Cancel Request"; the one chosen is "New Member"

#### Scenario: sending again after choosing again

- **WHEN** then "Blake" is tapped, and then "Send Request"
- **THEN** the API receives the request that sends a request, with the same path as the original; once it is decrypted, the chosen member is Blake's member ID; Join Group shows "Waiting for Approval"

#### Scenario: the new member's name taken

- **WHEN** the sent request is to be a new member, with the name "Dana"; afterwards the card has one more member without a phone, "dana"; that request is opened
- **THEN** Join Group shows the form for choosing again, and the one chosen is the "dana" row (SHARING-126.1)

#### Scenario: the group is full

- **WHEN** the sent request is to be a new member; afterwards the card has 20 members, two of whom have no phone
- **THEN** the form has no "New Member", and below the members is "A shared group can have up to 20 members. You can join as one of the members above." (SHARING-129.2)

#### Scenario: no card after a relaunch

- **WHEN** the request must choose again; the phone has no network, the app is relaunched, and the request card is tapped; afterwards there is a network, and "Try Again" is tapped
- **THEN** first Join Group's content is only "Connect to the internet to join this group." and "Try Again", and the request card is still "Choose again"; after the tap, it is the form for choosing again, with "Choose again. Your earlier choice is no longer available." at the top

#### Scenario: cannot be sent after choosing again

- **WHEN** the sent request chose Casey, and now must choose again; "Blake" is tapped on the form, the phone has no network, and "Send Request" is tapped; afterwards there is a network, and "Try Again" is tapped
- **THEN** first Join Group has, from top to bottom, "Your request hasn't been sent.", "Connect to the internet and try again.", "Try Again" and "Cancel Request", the request card is still "Choose again", and the member the request in the local data chose is still Casey; after the tap, the request the API receives chose Blake, Join Group shows "Waiting for Approval", and the member the request in the local data chose is Blake

#### Scenario: fitting again

- **WHEN** the request must choose again; afterwards Casey's `hasDevice` on the card is `false` again, the app is relaunched, and the API answers `{"state":"waiting"}`
- **THEN** the request card goes back to "Waiting for approval"

#### Scenario: the member to take over no longer has a phone

- **WHEN** a takeover request for Taylor is sent while Taylor and Casey each have a phone on the card; afterwards Taylor's `hasDevice` on the card becomes `false`; the app is relaunched, and the API answers `{"state":"waiting"}`
- **THEN** the request card is "Brisbane" and "Choose again"

#### Scenario: no other phone can approve any more

- **WHEN** a takeover request for Taylor is sent while Taylor and Casey each have a phone on the card; afterwards Casey's `hasDevice` on the card becomes `false`; the app is relaunched, and the API answers `{"state":"waiting"}`
- **THEN** the request card is "Choose again"; after it is tapped, while the "Taylor, Already joined" row is chosen on the form, "Send Request" is disabled (SHARING-320.1)

#### Scenario: a takeover request that still fits the card

- **WHEN** a takeover request for Taylor is sent while Taylor and Casey each have a phone on the card; the app is relaunched, the API answers `{"state":"waiting"}`, and the card has not changed
- **THEN** the request card is still "Waiting for approval": the chosen member has a phone, and a takeover request is not made to choose again for that

#### Scenario: choosing again to take over

- **WHEN** the sent request chose Casey, who had no phone; afterwards Casey has a phone on the card, and so does Taylor; the form for choosing again is opened, the "Casey, Already joined" row is tapped, and then "Send Request"
- **THEN** the API receives the request that sends a request, with the same path as the original; once it is decrypted, the chosen member is Casey's member ID, and `takeover` is `true`; the request in the local data is a takeover request

### Requirement: SHARING-213.1 Explains when the request is rejected, and leaves none of the group's data

WHEN the mobile app learns that the request is rejected (SHARING-211.1), the mobile app SHALL replace this request in the local data with only the group name and the fact that it is rejected: the invite's code, the link's secret, the request's name and the chosen member are not kept; this request has left on this phone none of that group's records, members, expenses or keys, and the copy the request records is unchanged (SHARING-289.6). While Join Group is showing this request, or when it is opened for it (GROUPS-108.2), its content is, from top to bottom, "Request Declined", the group name, "A member of this group declined your request.", and a button with the role button and the accessibility label "OK"; tapping "OK" deletes the request and closes Join Group. It no longer asks for the result; opening the same link afterwards reads the invite and shows the form, as for a link with no request (SHARING-124.1).

#### Scenario: after a member rejects it

- **WHEN** after sending the request, a member rejects it; the app is relaunched, and the API answers `{"state":"none"}`
- **THEN** the request card is "Brisbane" and "Request declined"; neither S nor code A can be found in the local data's files, and the secure store has no group key; this phone has no group Brisbane

#### Scenario: after it is seen

- **WHEN** the request card is tapped, and then "OK"
- **THEN** first Join Group has, from top to bottom, "Request Declined", "Brisbane", "A member of this group declined your request." and "OK"; after the tap, Join Group closes, the Groups root screen has no request card, and the local data has no request; the API has received no further request

#### Scenario: learning it while Join Group is open

- **WHEN** while Join Group shows "Waiting for Approval", the answer to asking for the result is `{"state":"none"}`
- **THEN** Join Group changes to the "Request Declined" lines, with no "Cancel Request"

#### Scenario: opening the link again

- **WHEN** while the request card is "Request declined", Brisbane's link is opened
- **THEN** Join Group reads the invite, and shows Brisbane's form

### Requirement: SHARING-214.1 Explains when the invite is no longer valid, and leaves none of the group's data

WHEN the request that asks for the result is refused, with the reason no such invite, the mobile app SHALL keep only the group name, as for a rejected request (SHARING-213.1), and record the request as one whose invite is no longer valid: this invite has expired or been revoked, and the API does not say which. While Join Group is showing this request, or when it is opened for it, its content is, from top to bottom, "Invite No Longer Valid", the group name, "This invite has expired or was turned off. Ask a member for a new link.", and "OK"; tapping "OK" deletes the request and closes Join Group. The same holds for an unsent request. Only a refusal of the request that asks for the result carrying this reason counts: a 404 that carries no reason is a response the phone cannot read (SHARING-215.1), and the reading of the invite after asking for the result being refused does not count either (SHARING-211.1).

#### Scenario: the invite revoked

- **WHEN** after sending the request, the invite is revoked; the app is relaunched, and the API refuses the request that asks for the result, with the reason no such invite
- **THEN** the request card is "Brisbane" and "Invite no longer valid"; after it is tapped, Join Group has, from top to bottom, "Invite No Longer Valid", "Brisbane", "This invite has expired or was turned off. Ask a member for a new link." and "OK"; S cannot be found in the local data's files

#### Scenario: after it is seen

- **WHEN** "OK" is tapped
- **THEN** Join Group closes, there is no request card, and the local data has no request

#### Scenario: an unsent request

- **WHEN** "Send Request" was tapped with no network; afterwards the invite expires, and once there is a network, that request is opened
- **THEN** Join Group shows the "Invite No Longer Valid" lines

#### Scenario: a request approved but not yet fully joined

- **WHEN** Dana's phone has a read-only copy of Brisbane, requests with a new invite, is approved, opens the box and stores the group key, and gets no response when downloading the snapshot; afterwards a member removes Dana, and that invite is revoked too (SHARING-284.1); Dana's phone asks for the result again, and it is refused, with the reason no such invite
- **THEN** the request is recorded as one whose invite is no longer valid; the secure store has no group key of Brisbane for any key epoch; the copy is the same as before the request was sent (SHARING-289.6)

### Requirement: SHARING-215.1 The request does not change when asking for the result gets no result

IF the request that asks for the result gets no response, is refused by the checks on signed requests (SHARING-31.2), or gets a response the phone cannot read—none of those of SHARING-183.1, a 404 that carries no reason counting too—THEN the mobile app SHALL leave the request as it was before asking, show no alert, and not change what Join Group and the request card show; it asks again next time (SHARING-210.2).

#### Scenario: no network

- **WHEN** after sending the request, the phone has no network, the app is relaunched, and that request is opened again
- **THEN** no alert shows; Join Group shows "Waiting for Approval", and the request card is "Waiting for approval"

#### Scenario: a response the phone cannot read

- **WHEN** the API answers the request that asks for the result with 500, with a 404 that carries no reason, or with `{"state":"maybe"}`, or refuses it with the reason too many requests, and it is still refused when sent again after the wait
- **THEN** in each case, the request does not change, and no alert shows

### Requirement: SHARING-216.1 Opens the box once it learns of the approval, confirming that the key comes from a member who has the invite's secret

WHEN the API answers that the request is approved, the mobile app SHALL record the request as approved but not yet fully joined (SHARING-221.1), then open the response's `box` (SHARING-9.1): with this phone's box private key (SHARING-136.1), the response's `senderKey`, the handover salt derived from the request's link's secret, and SHARING-198.1's context, in which the code is the request's, and the group ID and the key epoch are the response's `groupId` and `epoch`. That it can be opened means that whoever sealed the box has this invite link's secret and is also the owner of that public key: the API does not have the secret, so it can swap neither the key inside nor the group. IF the box cannot be opened (SHARING-10.1, SHARING-11.1), or what is inside is not SHARING-198.1's content—`keys` is an array of at least one item, each item's `epoch` is an integer 1 or more, each greater than the one before it, the last item's equal to the response's `epoch`, and `key` is 64 lowercase hexadecimal characters—THEN the mobile app SHALL store no key and not ask whether that group has a snapshot, and joining is not done, with the reason that something went wrong; IF the box is of an unsupported format version (SHARING-4.2), THEN the reason is that the app needs to be updated (SHARING-221.1).

#### Scenario: it can be opened

- **WHEN** a member approves Dana's request, and the box is sealed as SHARING-198.1 says; Dana's phone opens that request
- **THEN** the secure store has `group-key.9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8.1`, whose value is the key in the box; the API then receives the request that asks whether Brisbane has a snapshot

#### Scenario: the API swapped something

- **WHEN** the API answers that the request is approved, but `senderKey` is another public key; or `groupId` is another group's; or `epoch` is 2; or the box was sealed by someone else with the salt of another secret; or one bit of the box has been changed
- **THEN** in each case, the secure store has no group key, and the API has received no request that asks whether there is a snapshot; Join Group shows "Approved", "Brisbane", "Something went wrong. Try again later." and "Try Again"

#### Scenario: wrong content in the box

- **WHEN** the box can be opened, and its content is `{}`, `{"keys":[]}`, `{"keys":[{"epoch":1,"key":"abc"}]}`, or `{"keys":[{"epoch":2,"key":"<64 hexadecimal characters>"},{"epoch":1,"key":"<64 hexadecimal characters>"}]}`
- **THEN** in each case, the same as in the previous scenario

#### Scenario: an unsupported format version

- **WHEN** the box's first byte is `0x02`
- **THEN** Join Group shows "Approved", "Brisbane" and "Update the app to finish joining this group."

### Requirement: SHARING-217.2 Stores the group keys in the box first, then imports the snapshot

WHEN the box is opened, the mobile app SHALL write each group key in it to the entry in the secure store named `group-key.<group ID>.<key epoch>` (SYNC-66.1), with the same settings as in SHARING-93.1, then import the snapshot for that group (SYNC-121.1 to SYNC-128.3, SHARING-218.1, SHARING-219.2). At this point that group is not yet a shared ledger on this phone, so the keys are not stored as SYNC-94.1 says: the import makes it a shared ledger, and this phone's key epoch in it is the snapshot's (SYNC-124.2). A key is verified before this phone decrypts any event with it: it comes from a box that can be opened, and it can decrypt that snapshot; when the snapshot cannot be decrypted (SYNC-123.1), the group does not become a shared ledger, and this phone does not download its events. IF the keys cannot be stored in the secure store, THEN the mobile app SHALL not import, and joining is not done, with the reason that something went wrong. IF the local data already has a group whose group ID is the response's `groupId`, and it is not the copy this request records (SHARING-226.4)—it is a shared ledger this phone is still in, or a read-only copy the request does not record, or a group the request does not record that is not a shared ledger—THEN the mobile app SHALL store no key and not ask whether that group has a snapshot, and joining is not done, with the reason that something went wrong, and that group and its group keys in the secure store are all the same as before: even with the invite's secret, whoever sealed the box cannot swap the keys of a shared ledger this phone is already in, nor the copy the user did not agree to have replaced when sending the request. When it is the group the request records, and is still a read-only copy or not a shared ledger, the keys are stored as usual, and the import replaces it (SHARING-289.6); when the group the request records is by then a shared ledger this phone is in, nothing is stored, as for any other shared ledger.

#### Scenario: the key in the secure store

- **WHEN** a member approves Dana's request, and Dana's phone has fully joined; afterwards it adds an expense in Brisbane and syncs
- **THEN** the secure store has `group-key.<Brisbane's group ID>.1`, whose value is the 64 lowercase hexadecimal characters of Brisbane's group key, stored with `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`; the key epoch of the upload request is 1, and the other members' phones can decrypt that event

#### Scenario: the snapshot cannot be decrypted

- **WHEN** the box can be opened, but the key in it is not the one that encrypted that snapshot
- **THEN** this phone has no group Brisbane, and has not downloaded Brisbane's events; Join Group shows "Approved", "Brisbane", "Something went wrong. Try again later." and "Try Again"

#### Scenario: cannot be stored in the secure store

- **WHEN** the box is opened, but at that moment the secure store cannot be written to; after it recovers, "Try Again" is tapped
- **THEN** first the API has received no request that asks whether there is a snapshot, and Join Group shows "Something went wrong. Try again later." and "Try Again"; after the tap, the phone has fully joined

#### Scenario: the approval refers to a shared ledger this phone is still in

- **WHEN** Dana's phone has created an invite for its own group Tokyo, Tokyo is a shared ledger, and the secure store has its group key of key epoch 1; it requests to join Brisbane, and when it learns of the approval, the response's `groupId` is Tokyo's group ID, and the box can be opened, holding another key
- **THEN** Tokyo's group key of key epoch 1 in the secure store is the same as before, and there is no other group key; the API has received no request that asks whether there is a snapshot; Join Group shows that the request is approved, and "Something went wrong. Try again later."

#### Scenario: the request records a copy, and the approval refers to another group

- **WHEN** Dana's phone has its own copy of Brisbane, which the request records; it also has a group Tokyo that it created itself and that is not a shared ledger; when it learns of the approval, the response's `groupId` is Tokyo's group ID, and the box can be opened
- **THEN** the secure store has no group key, and the API has received no request that asks whether there is a snapshot; Join Group shows that the request is approved, and "Something went wrong. Try again later."; its own copy of Brisbane and Tokyo are each the same as before

#### Scenario: the approval refers to a group the request does not record

- **WHEN** Dana's phone requests to join Brisbane, and the request records no copy; it also has a group Tokyo that it created itself and that is not a shared ledger; when it learns of the approval, the response's `groupId` is Tokyo's group ID, and the box can be opened
- **THEN** the secure store has no group key, and the API has received no request that asks whether there is a snapshot; Join Group shows that the request is approved, and "Something went wrong. Try again later."; Tokyo is the same as before

### Requirement: SHARING-218.1 Confirms the snapshot's roster before importing

WHEN a snapshot downloaded while joining is judged one that can be imported (SYNC-98.7), the mobile app SHALL confirm its roster records before importing it (SYNC-250.2): it has the record of the approving phone, that is, the one whose ID is the response's `deviceId`, and its box public key is the `senderKey` used to open the box; it has this phone's own record, whose user ID is your user ID, whose box public key is this phone's, and whose member it represents is a member in the snapshot whose two units have arrived and who is not removed from the group. IF any one of these does not hold, THEN the mobile app SHALL not import, and write nothing to the local data, and joining is not done, with the reason that something went wrong.

#### Scenario: the roster matches

- **WHEN** a member approves Dana's request as SHARING-195.3 to SHARING-198.1 say, and Dana's phone opens that request
- **THEN** the phone has fully joined

#### Scenario: the roster does not match

- **WHEN** the snapshot has no roster record of the approving phone; or that record's box public key is not `senderKey`; or there is no roster record of D; or the user ID of D's record is not this phone's; or the member it represents is not in the snapshot, or is removed from the group
- **THEN** in each case, this phone has no group Brisbane, and the local data is unchanged except for the request's state; Join Group shows "Approved", "Brisbane", "Something went wrong. Try again later." and "Try Again"

### Requirement: SHARING-219.2 Deletes the request when importing the snapshot, and you are the chosen member

WHEN importing the snapshot while joining, the mobile app SHALL delete that request from the local data in the same SQLite transaction as the import, so that when either cannot be stored, neither is kept. After the import, that group is a shared ledger on this phone (SYNC-125.4), and your member in the group is the one this phone represents in the roster (SYNC-251.2, GROUPS-9.1): the member the request chose, the member newly added for this request, or the former member the approving member added back for this request (SHARING-288.1), named as in the snapshot, and your name does not change. When this phone has a copy of that group, the import first replaces it (SHARING-289.6). Next, this shared ledger SHALL be synced (SYNC-68.3), and afterwards it is synced as any other shared ledger.

#### Scenario: as a new member

- **WHEN** a member approves Dana's request to be a new member, and Dana's phone relaunches the app
- **THEN** the Groups root screen has "Open Brisbane", and no request card; Brisbane's Members has, from top to bottom, Taylor, Casey, Blake and "Dana (You)", and Taylor's row has "Joined"; the local data has no request; the API receives a download of Brisbane whose cursor is the sequence number the snapshot covers

#### Scenario: a member chosen

- **WHEN** a member approves the request whose name is "Dana" and that chose Casey
- **THEN** Members has "Casey (You)", and no member named Dana; the name field in Settings is still "Dana"

#### Scenario: cannot be stored

- **WHEN** the local data cannot be written to during the import; after it recovers, "Try Again" is tapped
- **THEN** first this phone has no group Brisbane, the request is still there, and Join Group shows "Something went wrong. Try again later." and "Try Again"; after the tap, the phone has fully joined

#### Scenario: bookkeeping after joining

- **WHEN** after the phone has fully joined, Dana's phone adds Lunch in Brisbane, and Taylor's phone syncs
- **THEN** Taylor's phone has Lunch; Brisbane's data on the two phones is exactly the same (SYNC-126.1)

### Requirement: SHARING-220.1 Opens the group once fully joined

WHEN the phone has fully joined, and Join Group is showing that request, the mobile app SHALL close Join Group and open that group's screen, the same as the system handing over the link of that screen (SHARING-130.2); when Join Group is closed, or is showing another link or another request, no screen SHALL be opened: on the Groups root screen, that request's card is replaced by the group's card.

#### Scenario: Join Group open

- **WHEN** a member approves while Join Group shows "Waiting for Approval"; Join Group is closed, and that request is opened again
- **THEN** once the phone has fully joined, Join Group closes, the tab bar has Groups selected, and Brisbane's screen shows

#### Scenario: Join Group closed

- **WHEN** after a member approves, the app, staying on the Expenses root screen, comes back from the background to the foreground
- **THEN** the Expenses root screen still shows, and Join Group has not opened; once the Groups tab is selected, it has "Open Brisbane", and no request card

### Requirement: SHARING-221.1 A request approved but not yet fully joined

WHILE a request on the phone is approved but not yet fully joined, the mobile app SHALL store this state in the local data, still there after a relaunch, and have Join Group show for it: while joining is in progress, from top to bottom, "Approved", the group name and "Finishing up…"; when joining is not done, "Approved", the group name, a sentence giving the reason, and a button with the role button and the accessibility label "Try Again", which is absent when the app must be updated. The reason: when a request that asks whether there is a snapshot, downloads the snapshot or asks for the result gets no response, "Connect to the internet to finish joining."; when the snapshot or the box has a format version this phone does not support (SYNC-123.1, SHARING-216.1), "Update the app to finish joining this group."; in other cases—the API says there is no snapshot, the snapshot cannot be used (SYNC-123.1, SYNC-128.3, SHARING-218.1), the box cannot be opened, or the key or the data cannot be stored—"Something went wrong. Try again later.". A request of this kind has no "Cancel Request": this phone is already a member phone. When joining is not done, this phone has no data of that group; tapping "Try Again" and the app opening ask for the result again and join again (SHARING-210.2).

#### Scenario: joining in progress

- **WHEN** a member has approved; Dana's phone opens that request, and the API has not yet answered the request that downloads the snapshot
- **THEN** Join Group has, from top to bottom, "Approved", "Brisbane" and "Finishing up…", with no "Cancel Request"

#### Scenario: no network partway through the download

- **WHEN** one request that downloads the snapshot gets no response; afterwards there is a network, and "Try Again" is tapped
- **THEN** first, Join Group has, from top to bottom, "Approved", "Brisbane", "Connect to the internet to finish joining." and "Try Again", the request card is "Brisbane" and "Approved", and this phone has no group Brisbane; once it is tapped, the API receives the request that asks for the result, and the phone has fully joined

#### Scenario: after a relaunch

- **WHEN** joining is not done, the phone has no network, and the app is relaunched
- **THEN** the request card is still "Brisbane" and "Approved"

#### Scenario: no snapshot

- **WHEN** the API answers that the request is approved, but, when asked whether there is a snapshot, says there is no snapshot
- **THEN** Join Group shows "Approved", "Brisbane", "Something went wrong. Try again later." and "Try Again"

#### Scenario: the app must be updated

- **WHEN** the snapshot's format version is one this phone does not support
- **THEN** Join Group shows "Approved", "Brisbane" and "Update the app to finish joining this group.", with no "Try Again"

### Requirement: SHARING-222.1 The API says this phone is already a member

IF asking for the result is refused, with the reason already a member, THEN the mobile app SHALL delete that request from the local data, without asking whether that group has a snapshot; when Join Group is showing it, Join Group's content is only "This phone is already in this group.". This phone is a member phone, yet the API has no handover for it: for example, after it joined, the local data went back to its state before joining (SYNC-92.2).

#### Scenario: the local data goes back to before joining

- **WHEN** after Dana's phone has joined Brisbane and downloaded its events, the local data goes back to when the request was still waiting; the app opens, and the API refuses the request that asks for the result, with the reason already a member
- **THEN** the local data has no request, and this phone has no group Brisbane; the API receives no request that asks whether there is a snapshot

#### Scenario: the API says already a member

- **WHEN** a request waiting for approval is opened, and the API refuses the request that asks for the result, with the reason already a member
- **THEN** Join Group's content is only "This phone is already in this group."; the local data has no request, and the Groups root screen has no request card for it

### Requirement: SHARING-225.1 Join Group shows a request by its state

WHILE Join Group shows a request on the phone, the mobile app SHALL show it by its state, changing when the state changes, with no need to close it and open it again: an unsent one as SHARING-139.2 says, one waiting for approval as SHARING-138.1 says, one that must choose again as SHARING-212.2 says, one approved but not yet fully joined as SHARING-221.1 says, a rejected one as SHARING-213.1 says, and one whose invite is no longer valid as SHARING-214.1 says; the title is "Join Group" in each case, and the header has only "Close".

#### Scenario: from waiting for approval to rejected

- **WHEN** Join Group shows "Waiting for Approval"; the app goes into the background and comes back to the foreground, and the API answers `{"state":"none"}`
- **THEN** Join Group changes to "Request Declined", "Brisbane", "A member of this group declined your request." and "OK", and the title is still "Join Group"

#### Scenario: from not sent to waiting for approval

- **WHEN** Join Group shows "Your request hasn't been sent."; the answer to asking for the result is `{"state":"waiting"}`
- **THEN** Join Group changes to the lines of "Waiting for Approval"

### Requirement: SHARING-226.4 Confirming before sending a request when the phone has a copy of this group

WHILE Join Group shows an invite's form, and this phone has a copy of this group, the mobile app SHALL show the form as usual (SHARING-125.2). A copy of this group is a group on this phone where one member on the card has the member ID of one of its members or former members, and it is of two kinds: a read-only copy (sync); and this phone's own copy, that is, a group that is not a shared ledger, such as one from importing an export file made before that group became a shared ledger (backup). WHEN the user taps "Send Request" on the form, and the tap is not blocked by SHARING-127.1 or SHARING-128.1, and this phone's authorization has not lapsed (a phone whose authorization has lapsed first gets a new device identity as SHARING-321.1 says, and only then gets here), the mobile app SHALL, in the two cases below, first show an alert, store no request, and make no network request. When the copy is this phone's own copy: the title "Replace Your Copy?", and the message "This phone has its own copy of <group name>. If your request is approved, the group's version replaces it, and anything changed only in your copy will be lost. To keep it, export your data first.", the group name being the one on the form. When the copy is a read-only copy and has changes that will be lost, that is, it has events waiting to upload that will be lost, or has expenses with a split not yet sent (sync's SYNC-437.1: the split this phone stores for it differs from the one the money unit in its record carries, expenses in the trash included): the title "Replace This Copy?", and the message "If your request is approved, the group's version replaces the read-only copy on this phone.", a space, and then "1 change made on this phone was never sent to the group and will be lost." when there is one, and otherwise "<count> changes made on this phone were never sent to the group and will be lost.". The count is the count of this copy's events waiting to upload that will be lost, that is, its events waiting to upload minus those of repayments never sent, plus the count of expenses with a split not yet sent. A repayment never sent is a repayment for which every event this phone wrote is still among the events waiting to upload, and every unit the local data records for it was written by those events, with no unit coming from a received event, a snapshot or the time the group became a shared ledger (sync's SYNC-420.1): one recorded and not yet sent (SYNC-421.1), and one whose record is still missing units and that has only this phone's unsent changes (SYNC-427.2), which does not necessarily have a first event. The events waiting to upload that refer to it—the one recording it, and those editing, deleting and restoring it (SYNC-422.1, SYNC-423.1)—are not counted, because once the request is approved this repayment is kept whole and sent later (ledger's LEDGER-354.4); events waiting to upload that refer to other repayments are counted as usual, since those changes will be gone; the events waiting to upload of other records are all counted. The count on the read-only copy's banner does not subtract them (groups' GROUPS-155.5). A split not yet sent is only on this phone: a read-only copy does not sync, so no event is written for it either (SYNC-437.1), and when the copy is replaced it is gone (SHARING-289.6). In each case the buttons are "Cancel" and "Send Request". Only when "Send Request" is tapped does it store the request and send it as SHARING-134.2 says; tapping "Cancel" closes the alert, with the form, the name field and the chosen row all unchanged, and so does pressing the back button or tapping outside the alert on Android. When a read-only copy has no changes that will be lost, it does not ask, and goes straight on as SHARING-134.2 says: everything it has is either in the group already or still kept after the request is approved. Whether it asked or not, the stored request records this copy's group ID, still recorded after the app is relaunched: when the request is approved, only this copy can be replaced (SHARING-217.2, SHARING-289.6). For this phone's own copy it asks every time, and writes no count: when the request is sent, there is no group's version yet, and the mobile app does not know which things only this copy has. Tapping "Try Again" for an unsent request (SHARING-139.2), and tapping "Send Request" again for a request that must choose again (SHARING-212.2), do not ask again. The copy is replaced only at the moment the request is approved and the snapshot is imported (SHARING-289.6), and until then it does not change. When the member on the card is a member or former member of a shared ledger on this phone that is not a read-only copy, it opens that group as SHARING-130.2 says.

#### Scenario: this phone's own copy

- **WHEN** this phone has a group Brisbane that is not a shared ledger, whose member Taylor's member ID is the member ID of Taylor on the card; Brisbane's link is opened, "Blake" is tapped, and then "Send Request"
- **THEN** Join Group first shows Brisbane's form; once it is tapped, "Replace Your Copy?" shows, with the message "This phone has its own copy of Brisbane. If your request is approved, the group's version replaces it, and anything changed only in your copy will be lost. To keep it, export your data first.", and the buttons "Cancel" and "Send Request"; the API receives only the request that reads the invite, and the local data has no request

#### Scenario: tapping Send Request

- **WHEN** "Send Request" is tapped in this alert
- **THEN** the API receives the request that sends a request, and Join Group shows "Waiting for Approval"; Brisbane on this phone is exactly as it was before

#### Scenario: tapping Cancel

- **WHEN** "Cancel" is tapped in this alert
- **THEN** Join Group is still the form, with "Blake" still chosen; the API receives no further requests, and the local data has no request

#### Scenario: only a former member matches

- **WHEN** that group on this phone has removed Blake, and only Blake's member ID on the card is one on this phone; Brisbane's link is opened, and "Send Request" is tapped
- **THEN** "Replace Your Copy?" likewise shows

#### Scenario: the read-only copy has changes not sent

- **WHEN** Brisbane is a read-only copy on this phone, with one event waiting to upload; or with three; the link of Brisbane's new invite is opened, and "Send Request" is tapped
- **THEN** "Replace This Copy?" shows, with the message "If your request is approved, the group's version replaces the read-only copy on this phone. 1 change made on this phone was never sent to the group and will be lost." and "If your request is approved, the group's version replaces the read-only copy on this phone. 3 changes made on this phone were never sent to the group and will be lost." respectively

#### Scenario: the read-only copy has a split not yet sent

- **WHEN** the read-only copy Brisbane has no events waiting to upload, this phone stores a By amount split for its Dinner, and the money unit in Dinner's record carries no split; or it also has one event waiting to upload; the link of Brisbane's new invite is opened, and "Send Request" is tapped
- **THEN** "Replace This Copy?" shows, the latter half of its message being "1 change made on this phone was never sent to the group and will be lost." and "2 changes made on this phone were never sent to the group and will be lost." respectively; the API receives no request that sends a request

#### Scenario: the read-only copy has no changes not sent

- **WHEN** the read-only copy Brisbane has no events waiting to upload, and the By percentage split of its Dinner is the one recorded in the money unit when the group became a shared ledger (SYNC-436.1); the link of Brisbane's new invite is opened, and "Send Request" is tapped
- **THEN** no alert shows; the API receives the request that sends a request

#### Scenario: the read-only copy has only a repayment never sent

- **WHEN** the read-only copy Brisbane's events waiting to upload are only two: the first event of a repayment recorded before it became a read-only copy, and the event that later deleted it; the link of Brisbane's new invite is opened, and "Send Request" is tapped
- **THEN** no alert shows; the API receives the request that sends a request; the banner on Brisbane's screen is still "2 changes made on this phone were never sent to the group."

#### Scenario: a repayment never sent has no first event

- **WHEN** the read-only copy Brisbane stores a repayment recorded only on this phone, whose amount was edited before it became a read-only copy; the copy's only event waiting to upload is that edit's, carrying only the money unit; the link of Brisbane's new invite is opened, and "Send Request" is tapped
- **THEN** no alert shows; the API receives the request that sends a request

#### Scenario: a repayment never sent, and other changes

- **WHEN** the read-only copy Brisbane has three events waiting to upload: the first event of a repayment never sent, the event adding the member Evan, and the event editing the amount of a repayment already sent; "Send Request" is tapped
- **THEN** "Replace This Copy?" shows, the end of its message being "2 changes made on this phone were never sent to the group and will be lost."

### Requirement: SHARING-229.1 (manual) Two real phones: requesting, approving, joining

WHEN a real phone requests to join with an invite link, and a member on another real phone approves, the mobile app SHALL give the new phone all of that group's data, and what each of the two phones records afterwards appears on the other phone too.

#### Scenario: iPhone and Android each as the new phone once

- **WHEN** on two phones with builds installed that connect to the same environment: one taps "Invite with Link" for a group with a few expenses and shares the link; the other taps the link and sends a request; the first opens Members and taps "Approve" in the request's menu; the second switches the app to the background and back; afterwards each of the two adds an expense, and each opens the app again. Separately, this is done again, with the first tapping "Decline" instead
- **THEN** in the run with approval: the Groups root screen of the second shows that group, with the same expenses as the first's, its own row on Members has "(You)", the new member's row on the first's Members has "Joined", and the expense each added is on the other phone too. In the run with rejection: the second's request card shows "Request declined", tapping it shows the explanation, and once "OK" is tapped the request card disappears, and the phone has no such group

### Requirement: SHARING-250.1 A member phone removes other member phones, rotating the key at the same time

WHEN a member phone sends a key rotation request, and it is not refused by SHARING-251.1 to SHARING-253.1, SHARING-261.1 and SHARING-262.1, the API SHALL do all of these in the same transaction, never only some of them: make each phone `remove` lists no longer a member phone of this group, no longer keeping its progress in this group, whether it is waiting for a snapshot (SYNC-162.1), the snapshot for it, the key boxes for it and its handover (SHARING-173.2), and not listing it among the member phones that need a snapshot in the pages returned later; change the group's current key epoch to `epoch`, the group no longer needing a key rotation; store a key box for each item of `boxes`, that is, the recipient device ID, `epoch`, the request's `senderKey` and that box; store the events the request carries as an upload stores them (SYNC-50.1, SYNC-51.1), the uploading device being this member phone, the key epoch being `epoch`, and the received time being the API's time at that moment. It answers that the key is rotated, the response carrying `epoch` and the sequence number of each event in the request. Every member phone of the group can send it, including one that joined by being approved, wherever its own progress is: it need not catch up with the group's latest sequence number. The API does not revoke the group's invite, nor touch its requests: invites are revoked by the phones (SHARING-284.1).

#### Scenario: removing Dana

- **WHEN** Taylor's phone removes Dana at T+1,000
- **THEN** the API answers 200, and the response is `{"epoch":2,"events":[{"id":"<E's event ID>","sequence":1}]}`; Brisbane's member phones are Taylor's phone and Casey's phone, and its key epoch is 2

#### Scenario: the event is stored under the new key epoch

- **WHEN** then Casey's phone downloads Brisbane's events from cursor 0
- **THEN** it gets E: its sequence number is 1, its uploading device ID is Taylor's phone's, its key epoch is 2, and its received time is T+1,000

#### Scenario: later uploads must use the new key epoch

- **WHEN** then Taylor's phone uploads a new event under key epoch 1, and then uploads it under key epoch 2
- **THEN** the earlier one is refused, with the reason key epoch, the response saying the group's current key epoch is 2; the later one is stored, with sequence number 2

#### Scenario: a phone whose progress is behind can remove too

- **WHEN** Brisbane has three events, and Taylor's phone's progress is cursor 0; it removes Dana
- **THEN** the key is rotated, and E's sequence number is 4

#### Scenario: removing two at once

- **WHEN** Taylor's phone sends a key rotation request whose `remove` is Casey's phone and Dana's phone, and whose `boxes` has only BT, for Taylor's phone
- **THEN** the key is rotated; Brisbane's only member phone is Taylor's phone

#### Scenario: no events

- **WHEN** Taylor's phone removes Dana, with `events` an empty array
- **THEN** the response is `{"epoch":2,"events":[]}`; Brisbane still has no events, and its key epoch is 2

#### Scenario: a phone that joined by being approved removes another

- **WHEN** Casey's phone became a member phone by being approved by Taylor's phone; it sends a key rotation request whose `remove` is Taylor's phone, and whose `boxes` are for Casey's phone and Dana's phone
- **THEN** the key is rotated; Taylor's phone is not a member phone

#### Scenario: what the removed phone leaves behind

- **WHEN** Dana's phone became a member phone by being approved, and the API stores its handover and a complete snapshot for it, and also stores a box an earlier key rotation left for it; Taylor's phone removes Dana
- **THEN** the box of that handover, the content of any chunk of that snapshot and that key box cannot be found in the database, whether as raw bytes, hexadecimal or Base64; Casey's phone's progress and the box for it are still there

#### Scenario: the invite is still there

- **WHEN** Brisbane has a valid invite with code A, and another phone's request P; Taylor's phone removes Dana
- **THEN** reading code A still gets the card, and listing requests still gets P

#### Scenario: a phone waiting for a snapshot is removed

- **WHEN** the sequence number Brisbane is cleared to is 5, and Casey's phone and Dana's phone have each downloaded from cursor 2 and got the answer that a snapshot is needed; Taylor's phone removes Dana, then downloads from cursor 5
- **THEN** that page's `x-snapshot-needed-by` has only Casey's phone's device ID

### Requirement: SHARING-251.1 A key rotation request must name every member phone of the group

IF an item of a key rotation request's `remove` is not a member phone of this group, or is the very phone sending the request; or the device IDs of `boxes` are not exactly this group's member phones minus those `remove` lists, with the phone sending the request among them, no more and no fewer, THEN the API SHALL refuse it, with the reason different member phones, the response carrying the device ID of every current member phone of this group, in ascending order (comparing character by character); nothing changes. So when the member list changes after a phone prepares its request—a phone is approved and joins, leaves, or is removed by another—the request no longer holds, and the phone updates by the list in the response and tries again (SHARING-274.2).

#### Scenario: the box for a remaining phone is missing

- **WHEN** Taylor's phone sends a key rotation request whose `remove` is Dana's phone, and whose `boxes` has only BT, for Taylor's phone
- **THEN** it is refused, with the reason different member phones (409), and the response is `{"error":"devices","devices":["0f8fad5b-d9cb-469f-a165-70867728950e","2d6f0a7e-3c1b-4e8a-9f52-6b7c8d9e0f1a","7c9e6679-7425-40de-944b-e07fc1f90ae7"]}`; Dana's phone is still a member phone, the key epoch is still 1, and E is not stored

#### Scenario: no box for itself

- **WHEN** Taylor's phone removes Dana, with `boxes` having only BC, for Casey's phone
- **THEN** it is refused, with the reason different member phones

#### Scenario: one extra box

- **WHEN** Taylor's phone removes Dana, with `boxes` having, besides BT and BC, a box for a registered phone that is not a member phone
- **THEN** it is refused, with the reason different member phones

#### Scenario: remove lists a phone that is not a member phone, or itself

- **WHEN** `remove` is a registered phone that is not a member phone, or `ffffffff-ffff-4fff-bfff-ffffffffffff`, which the API has never seen, with `boxes` for the three member phones; or `remove` is Taylor's phone itself, with `boxes` for Casey's phone and Dana's phone
- **THEN** each is refused, with the reason different member phones; Brisbane's three member phones are all still there

#### Scenario: a phone joins after the request is prepared

- **WHEN** after Taylor's phone has prepared the request removing Dana, Casey's phone approves another phone's request; Taylor's phone sends that request
- **THEN** it is refused, with the reason different member phones, and the response's `devices` has four device IDs, the newly joined one among them

#### Scenario: a phone leaves after the request is prepared

- **WHEN** after Taylor's phone has prepared the request removing Dana, Casey's phone leaves; Taylor's phone sends that request; then sends it again with `boxes` changed to only BT
- **THEN** the earlier one is refused, with the reason different member phones, and the response's `devices` is Taylor's phone and Dana's phone; for the later one, the key is rotated

### Requirement: SHARING-252.1 The new key epoch is the one after the group's current one

IF the `epoch` of a key rotation request is not the group's current key epoch plus 1, THEN the API SHALL refuse it, with the reason key epoch, the response carrying the group's current key epoch (the same reason as SYNC-55.1's), and change nothing. So when two phones each rotate the key once from the same key epoch, only one succeeds, and the other gets the epoch after the rotation. A request whose `epoch` is not between 2 and 9,007,199,254,740,991 is malformed, and is refused as SHARING-261.1 says, never reaching this rule.

#### Scenario: not the next one

- **WHEN** Brisbane's key epoch is 1, and Taylor's phone removes Dana with `epoch` 3 or 9007199254740991
- **THEN** each is refused, with the reason key epoch (409), and the response is `{"error":"epoch","epoch":1}`; Dana's phone is still a member phone

#### Scenario: already rotated

- **WHEN** after Taylor's phone removes Dana, Casey's phone sends a key rotation request whose `epoch` is 2, whose `remove` is empty, and whose `boxes` are for Taylor's phone and Casey's phone
- **THEN** it is refused, with the reason key epoch, and the response says the group's current key epoch is 2

### Requirement: SHARING-253.1 The key is not rotated when no phone is to be removed and the group does not need a key rotation

IF the `remove` of a key rotation request is empty, and the group does not need a key rotation, THEN the API SHALL refuse it, with the reason rotation not needed, and change nothing. Member phones rotate the key only when a phone has left.

#### Scenario: no rotation needed

- **WHEN** Brisbane does not need a key rotation, and Taylor's phone sends a key rotation request whose `epoch` is 2, whose `remove` is empty, and whose `boxes` are for the three member phones
- **THEN** it is refused, with the reason rotation not needed (409), and the response is `{"error":"rotation-not-needed"}`; the key epoch is still 1

#### Scenario: after a phone has left

- **WHEN** after Dana's phone leaves, Taylor's phone sends a key rotation request whose `epoch` is 2, whose `remove` is empty, and whose `boxes` are BT and BC
- **THEN** the key is rotated, and the response is `{"epoch":2,"events":[{"id":"<E's event ID>","sequence":1}]}`; Brisbane no longer needs a key rotation

### Requirement: SHARING-254.1 A member phone leaves

WHEN a member phone sends the leave request, the API SHALL, in the same transaction, make it no longer a member phone of this group, and no longer keep its progress in this group, whether it is waiting for a snapshot (SYNC-162.1), the snapshot for it, the key boxes for it and its handover; when the group still has other member phones, it records the group as needing a key rotation, and the key epoch does not change. It answers that the phone has left, the response carrying that phone's device ID. The leave request has no body, and carries no events and no key epoch: the API does not look at whether the group is full, how far this phone's progress has reached, or whether the group already needs a key rotation, and a member phone always succeeds in leaving. Who has left is written as an event by the phone that rotates the group's key (SHARING-271.1).

#### Scenario: Dana leaves

- **WHEN** Dana's phone sends `POST /groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8/leave`
- **THEN** the API answers 200, and the response is `{"deviceId":"2d6f0a7e-3c1b-4e8a-9f52-6b7c8d9e0f1a"}`; Brisbane's member phones are Taylor's phone and Casey's phone, the key epoch is still 1, and the group needs a key rotation

#### Scenario: a phone leaves all the same when the group is full and its progress is behind

- **WHEN** the size of the events Brisbane stores is exactly 10,485,760 bytes, and Dana's phone has never downloaded; Dana's phone leaves
- **THEN** it has left

#### Scenario: leaving one after another

- **WHEN** after Dana's phone leaves, Casey's phone leaves too
- **THEN** each has left; Brisbane has only one member phone, Taylor's phone, and still needs a key rotation

#### Scenario: what a phone that has left leaves behind

- **WHEN** the API stores a complete snapshot for Dana's phone and a key box; Dana's phone leaves
- **THEN** neither the content of any chunk of that snapshot nor that box can be found in the database; the other phones' progress and boxes are all still there

### Requirement: SHARING-255.1 Deletes the group when its last member phone leaves

WHEN the phone that leaves is the group's last member phone, the API SHALL delete this group in the same transaction: the group, its events, snapshots, key boxes, invites' cards, requests and handovers are no longer kept; the codes of its invites are still codes the API has seen (SHARING-80.1). After that, this group ID is the same as one that was never created: a download is refused, with the reason not a member; the request that creates the group (SYNC-45.2) creates a new group, whose key epoch is 1 and which has no events.

#### Scenario: a group with only one member phone

- **WHEN** Brisbane has only one member phone, Taylor's phone, and has two events, a valid invite with code A and Casey's phone's request P; Taylor's phone leaves
- **THEN** it has left; the content of those two events, the card and P cannot be found in the database; reading code A is refused, with the reason no such invite; Taylor's phone downloading Brisbane is refused, with the reason not a member

#### Scenario: leaving one by one to the last

- **WHEN** Dana's phone, Casey's phone and Taylor's phone leave in order
- **THEN** Brisbane is still there after the first two times; after the third time, none of Brisbane's events can be found in the database

#### Scenario: creating the same group ID again

- **WHEN** then Casey's phone creates Brisbane and uploads an event; then creates an invite using code A
- **THEN** the group is created, Casey's phone is its only member phone, that event's sequence number is 1, and the key epoch is 1; creating an invite using code A is refused, with the reason no such invite

### Requirement: SHARING-256.1 A group that needs a key rotation has its key rotated first, and only then accepts uploads, approvals and downloads that have caught up

WHILE a group needs a key rotation, the API SHALL refuse these three kinds of requests, with the reason rotation needed, the response carrying the device ID of every current member phone of this group, in ascending order; it changes nothing, and does not record progress for a download either. These kinds are: an upload carrying events this group does not have yet (SYNC-50.1); an approval request (SHARING-173.2); a download whose `after` equals the group's latest sequence number (SYNC-57.3). A download whose `after` is less than the group's latest sequence number gets a page, the answer that a snapshot is needed, or the answer to continue from here as usual (SYNC-136.2, SYNC-171.1), so a phone that has not caught up yet first receives all the events, and only at the next sync after that is it its turn to rotate. An upload carrying only events the group already has is answered with their sequence numbers as usual (SYNC-51.1). Listing and rejecting requests, creating and revoking invites, uploading and downloading snapshots, getting keys and leaving all go on as usual. Once a key rotation request succeeds (SHARING-250.1), these three kinds of requests are handled as usual. So the key the phone that left knows no longer encrypts any new event.

#### Scenario: an upload

- **WHEN** after Dana's phone leaves, Taylor's phone uploads a new event under key epoch 1
- **THEN** it is refused, with the reason rotation needed (409), and the response is `{"error":"rotation-needed","devices":["0f8fad5b-d9cb-469f-a165-70867728950e","7c9e6679-7425-40de-944b-e07fc1f90ae7"]}`; that event is not stored

#### Scenario: a download that has caught up

- **WHEN** Brisbane has three events, and Dana's phone leaves; Casey's phone downloads from cursor 3 at T+1,000
- **THEN** it is refused, with the reason rotation needed, the response carrying the same two device IDs; in the database, Casey's phone has no progress added because of this request

#### Scenario: a download that has not caught up

- **WHEN** Brisbane has three events, and Dana's phone leaves; Casey's phone downloads from cursor 0 and from cursor 2
- **THEN** it gets the events with sequence numbers 1 to 3 and the event with sequence number 3 respectively, each saying there are no events after them

#### Scenario: an approval

- **WHEN** Brisbane has a valid invite with code A, another phone has sent request P, and Taylor's phone has uploaded a complete snapshot for it; after Dana's phone leaves, Taylor's phone approves that request
- **THEN** it is refused, with the reason rotation needed; request P is still there, and that phone is not a member phone

#### Scenario: only events the group already has

- **WHEN** Brisbane has event A; after Dana's phone leaves, Taylor's phone uploads A again
- **THEN** the API answers with A's sequence number 1

#### Scenario: requests as usual

- **WHEN** after Dana's phone leaves, Taylor's phone lists requests, creates an invite with code B, uploads S for Casey's phone and gets keys
- **THEN** each is answered as usual

#### Scenario: after the rotation

- **WHEN** after Dana's phone leaves, Taylor's phone sends a key rotation request whose `epoch` is 2, whose `remove` is empty, and whose `boxes` are BT and BC; after that, it uploads a new event under key epoch 2, and Casey's phone downloads from cursor 1
- **THEN** that event is stored, with sequence number 2; Casey's phone gets it

### Requirement: SHARING-257.1 A phone that is no longer a member phone has every request for this group refused

WHEN a phone is removed (SHARING-250.1) or leaves (SHARING-254.1), the API SHALL, from that transaction on, refuse every request it sends for this group, with the reason not a member, the response being exactly the same as the one a phone that has never been a member phone gets: uploading, downloading, the three snapshot requests, creating and revoking invites, listing, approving and rejecting requests, rotating the key, getting keys and leaving. Its device identity, and whether it is a member phone of other groups, do not change; it can still read invites and send requests, and once approved, it is a member phone of this group again, its progress counted from that approval (SHARING-173.2).

#### Scenario: after being removed

- **WHEN** after Taylor's phone removes Dana, Dana's phone sends to Brisbane: an upload, a download, asking whether there is a snapshot, uploading a chunk of a snapshot, downloading a chunk of a snapshot, creating an invite, revoking an invite, listing requests, approving, rejecting, rotating the key, getting keys and leaving
- **THEN** all thirteen requests are refused, with the reason not a member (403), the responses being exactly the same as when a registered phone that has never been a member phone sends the same requests; apart from the records of these requests, the database is unchanged

#### Scenario: after leaving

- **WHEN** after Dana's phone leaves, it downloads Brisbane from cursor 0, then leaves again
- **THEN** the two requests are each refused, with the reason not a member

#### Scenario: other groups are not affected

- **WHEN** Dana's phone is also a member phone of Tokyo; after Taylor's phone removes it from Brisbane, it uploads an event in Tokyo
- **THEN** that event is stored

#### Scenario: the removed phone has not joined yet

- **WHEN** Dana's phone became a member phone by being approved under code A, and has never downloaded; after Taylor's phone removes Dana, Dana's phone asks for the result of code A
- **THEN** the response is `{"state":"none"}`, not that it is approved

#### Scenario: approved again

- **WHEN** after Taylor's phone removes Dana, Dana's phone sends a request under code A, and Casey's phone uploads a complete snapshot for it and approves it; Dana's phone gets keys with `after` 0
- **THEN** Dana's phone is a member phone; it gets a page with no boxes, and the boxes from before it was removed are not in it

### Requirement: SHARING-259.1 A member phone gets the key boxes for it

WHEN a member phone sends the request that gets keys, the API SHALL return the key boxes this group stores for it whose key epoch is greater than `after`, in ascending order of key epoch, each carrying the key epoch, the sender's box public key (`senderKey`) and the box; a page holds at most 100, and says whether there are more after this page. In the same request, the API no longer keeps this phone's boxes in this group whose key epoch is not greater than `after`: `after` is the largest epoch for which the phone has saved the group key. Other phones' boxes do not change. The response carries `Cache-Control: no-store`.

#### Scenario: rotated once

- **WHEN** after Taylor's phone removes Dana, Casey's phone sends `GET /groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8/keys?after=1`; Taylor's phone sends the same request
- **THEN** Casey's phone gets `{"keys":[{"epoch":2,"senderKey":"<K in hexadecimal>","box":"<BC in hexadecimal>"}],"more":false}`, with `Cache-Control: no-store` in the headers; the box Taylor's phone gets is BT

#### Scenario: asking again

- **WHEN** Casey's phone asks again with `after=1`
- **THEN** it gets the same response; the database still has exactly one copy of BC

#### Scenario: once it is saved

- **WHEN** then Casey's phone asks with `after=2`
- **THEN** it gets `{"keys":[],"more":false}`; BC cannot be found in the database, and there is still exactly one copy of BT

#### Scenario: rotated two times

- **WHEN** after Taylor's phone removes Dana, another phone becomes a member phone by being approved, and Taylor's phone removes it with `epoch` 3; Casey's phone asks with `after=1`, then with `after=2`
- **THEN** the earlier one gets the two boxes of key epochs 2 and 3, in this order; the later one gets only key epoch 3's

#### Scenario: after is 0

- **WHEN** after Taylor's phone removes Dana, Casey's phone asks with `after=0`
- **THEN** it gets key epoch 2's box

#### Scenario: no boxes

- **WHEN** Brisbane's key has never been rotated, and Taylor's phone asks with `after=1`
- **THEN** it gets `{"keys":[],"more":false}`

#### Scenario: at most 100 on a page

- **WHEN** Brisbane's key has been rotated 101 times, each time with a box for Casey's phone; Casey's phone asks with `after=1`, then with `after=101`
- **THEN** the earlier one gets the 100 boxes of key epochs 2 to 101, saying there are more after them; the later one gets the one of key epoch 102, saying there are none after it

### Requirement: SHARING-260.2 A key box is kept until the phone takes it, or until it is no longer a member phone

The API SHALL keep a key box until one of these two things happens: the recipient phone gets keys with an `after` not less than its key epoch (SHARING-259.1), or the recipient phone is no longer a member phone of this group: it is removed or leaves (SHARING-250.1, SHARING-254.1), or, having downloaded no events for more than 30 days after it was approved, is treated by the cleanup as having left (sync's SYNC-152.1). The cleanup does not delete it because of how much time has passed (sync's SYNC-141.6): however long a member phone that has joined stays offline, when it comes back it can get every key rotated while it was away.

#### Scenario: one year later

- **WHEN** Taylor's phone removes Dana at T; the cleanup runs at T+365D; after that, Casey's phone gets keys with `after=1`
- **THEN** it gets key epoch 2's box BC

#### Scenario: after the recipient phone leaves

- **WHEN** after Taylor's phone removes Dana, Casey's phone leaves
- **THEN** BC cannot be found in the database; there is still exactly one copy of BT

#### Scenario: the recipient phone was approved but has never downloaded events

- **WHEN** Casey's phone was approved by Taylor's phone at T, and has never downloaded events; Taylor's phone removes Dana at T+10D; the cleanup runs at T+30D+1
- **THEN** BC cannot be found in the database; there is still exactly one copy of BT (sync's SYNC-152.1)

### Requirement: SHARING-261.1 A key rotation request, a leave request or a request that gets keys is malformed

IF a key rotation request, a leave request or a request that gets keys is malformed, THEN the API SHALL refuse it, with the reason invalid body: the group ID is not a lowercase version 4 UUID; the URL of a key rotation request or of a leave request carries a query; a leave request carries a body; the body of a key rotation request is not a JSON object with exactly the five fields `epoch`, `remove`, `senderKey`, `boxes` and `events`, `epoch` is not an integer between 2 and 9,007,199,254,740,991, `remove` is not an array of 0 to 19 distinct lowercase version 4 UUIDs, `senderKey` is not 32 bytes in lowercase hexadecimal, `boxes` is not an array of 1 to 20 items each with exactly the two fields `deviceId` and `box`, a `deviceId` is not a lowercase version 4 UUID or is a duplicate in `boxes`, a `box` is not 41 to 1,024 bytes in lowercase hexadecimal, the same device ID is in `remove` and in `boxes` at once, or `events` is not 0 to 100 events that meet the rules for uploaded events (SYNC-53.1: each with a distinct event ID and 41 to 65,536 bytes of content), differing from an upload only in that it may have none; the query of a request that gets keys is not exactly one `after`, or its value is not an integer between 0 and 9,007,199,254,740,991 written in decimal (with no sign, no decimal point, no extra 0s and no `%`).

#### Scenario: the path and the query

- **WHEN** Taylor's phone rotates the key, leaves and gets keys with the uppercase `9B2F6C1E-8D47-4F3A-B1C5-2E7D90A4F6B8` or with `brisbane` as the group ID; the URLs of rotating the key and of leaving are followed by `?x=1`; getting keys has no query, or its query is `after=`, `after=-1`, `after=1.5`, `after=01`, `after=abc`, `after=%31`, `after=9007199254740992`, `epoch=1`, `after=1&x=1` or `after=1&after=1`
- **THEN** each is refused, with the reason invalid body (400); Brisbane's member phones and key epoch do not change

#### Scenario: leaving with a body

- **WHEN** Dana's phone's leave request carries the body `{}`
- **THEN** it is refused, with the reason invalid body; Dana's phone is still a member phone

#### Scenario: the body of a key rotation request

- **WHEN** the body of removing Dana is: 0 bytes, `{}`, an array, or text that is not JSON; missing any one of the five fields; an extra `"cursor":0`; `epoch` is 0, 1, 1.5 or the text `2`; `remove` is not an array, has 20 items, has two items that are duplicates, or has one item that is `dana`; `senderKey` is 31 bytes, or uppercase hexadecimal; `boxes` is an empty array, has 21 items, has two items with the same `deviceId`, has one item with an extra `"epoch":2`, or has one item whose `box` is 40 bytes or 1,025 bytes; Dana's phone is in `remove` and in `boxes` at once; `events` is not an array, has 101 events, has two events with the same event ID, or has one event whose content is 40 bytes
- **THEN** each is refused, with the reason invalid body; Dana's phone is still a member phone, and the key epoch is still 1

### Requirement: SHARING-262.1 The reason when a key rotation request, a leave request or a request that gets keys has more than one problem

IF a key rotation request, a leave request or a request that gets keys has more than one problem that would get it refused, THEN the API SHALL report the reason that comes first in this order: the checks on signed requests (SHARING-31.2); invalid body (SHARING-261.1); not a member (SHARING-257.1); different member phones (SHARING-251.1); key epoch (SHARING-252.1); rotation not needed (SHARING-253.1); group full, that is, once the events the request carries are stored, the size of the events the group stores would exceed the limit (SYNC-56.1). A request refused for a reason other than the checks on signed requests has already passed those checks: it counts toward this device's request count (SHARING-37.1), and when sent again as it is, it is a replayed request (SHARING-36.1); apart from that, every group, its member phones, key epoch, events, snapshots, boxes, invites, requests and handovers are as they were before the request was received.

#### Scenario: unsigned or unregistered

- **WHEN** the key rotation request, the leave request and the request that gets keys carry none of the four fields of a signed request, or are signed by a phone not registered yet
- **THEN** all six requests are refused, with the reason signature, and the database is unchanged

#### Scenario: the form before whether it is a member

- **WHEN** a registered phone that is not a member phone sends to Brisbane a key rotation request whose body is `{}`, a leave request that carries a body, and a request that gets keys with no query
- **THEN** each is refused, with the reason invalid body

#### Scenario: whether it is a member before the others

- **WHEN** a registered phone that is not a member phone sends to Brisbane and to Tokyo, which has not been created yet, each of: a request that removes Dana with `epoch` 9, a leave request, and a request that gets keys with `after=1`
- **THEN** all six requests are refused, with the reason not a member, and the two groups get exactly the same responses

#### Scenario: then, in order, different member phones, key epoch, rotation not needed, group full

- **WHEN** the size of the events Brisbane stores is only 199 bytes short of the limit, and it does not need a key rotation; Taylor's phone sends a key rotation request whose `epoch` is 3, whose `remove` is empty, whose `boxes` has only BT, and whose `events` is the 200-byte E; sends it again with `boxes` changed to boxes for the three member phones; then with `epoch` changed to 2; then with `remove` changed to Dana's phone and `boxes` changed to BT and BC
- **THEN** the reasons of the four times are, in order, different member phones, key epoch, rotation not needed and group full (413); Dana's phone is still a member phone, and the key epoch is still 1

#### Scenario: a refused request uses up the nonce

- **WHEN** Taylor's phone removes Dana with `epoch` 3, and is refused, with the reason key epoch; the same request is sent again as it is
- **THEN** it is refused the second time, with the reason replayed

### Requirement: SHARING-263.1 About removing, leaving and rotating the key, the API stores only member phones, key epochs and key boxes

The API SHALL store about removing, leaving and rotating the key only: the group's current member phones, the current key epoch, whether it needs a key rotation, the events the requests carry (SHARING-250.1), and, for each key box, the recipient device ID, the key epoch, the sender's box public key and the box. It stores neither the boxes, public keys and events that refused key rotation requests carry, nor the requests' other headers; the progress of a phone that left, and the snapshots, boxes and handovers for it, are not kept (SHARING-250.1, SHARING-254.1). The new group key and the previous group key used to compute the boxes' salt are in no request (SHARING-272.1), so the API cannot open the boxes; which phone represents which member, and who removed whom, are written only in the encrypted events.

#### Scenario: the database after removing

- **WHEN** Taylor's phone removes Dana, the request carrying `User-Agent: TaylorsPhone/1.0` and `X-Member-Name: Dana-Kim`
- **THEN** the content of BT, BC, K and E can be found in the database, exactly one copy each; `TaylorsPhone` and `Dana-Kim` cannot be found

#### Scenario: a refused key rotation

- **WHEN** Taylor's phone removes Dana with `epoch` 3; or, when Dana is removed, `boxes` has only BT
- **THEN** the content of the box, public key and events these two requests carry cannot be found in the database, whether as raw bytes, hexadecimal or Base64

#### Scenario: the database after leaving

- **WHEN** Dana's phone leaves, the request carrying `X-Reason: moving-out`
- **THEN** `moving-out` cannot be found in the database, and there is no data that records Brisbane's group ID together with the device ID of Dana's phone

### Requirement: SHARING-264.1 The same path with another method is not a key rotation request, a leave request or a request that gets keys

IF a signed request goes to `/groups/<group ID>/rotation` or `/groups/<group ID>/leave` with a method other than `POST`, or to `/groups/<group ID>/keys` with a method other than `GET`, THEN the API SHALL treat it as a request whose path has no route, answer not found, and change no group. The same holds for `HEAD`: it is not getting keys.

#### Scenario: other methods

- **WHEN** Taylor's phone sends `GET`, `HEAD`, `DELETE` and a `PUT` that carries a key rotation's body to `/groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8/rotation`; `GET`, `HEAD`, `PUT` and `DELETE` to `/groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8/leave`; and `HEAD`, `POST`, `PUT` and `DELETE` to `/groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8/keys?after=1`
- **THEN** each of the twelve requests gets not found (404), not any kind of refusal; Brisbane's three member phones are all still there, and its key epoch is still 1

### Requirement: SHARING-265.1 Key rotation, approval and leave requests that arrive together give the same result as ones that arrive one after another

WHEN several key rotation, approval or leave requests for the same group arrive together, the API SHALL make the result the same as that of one of the orders of handling them one after another: of several requests that rotate the key under the same key epoch, only one succeeds; of an approval and a key rotation that arrive together: when the new phone has become a member phone, the key rotation request that has no box for it is refused, with the reason different member phones, and when the key rotation succeeds first, the approval under the old key epoch is refused (SHARING-179.1). So no member phone in the group is missing its box for that key epoch, and no phone that has left gets a new box.

#### Scenario: two member phones remove the same phone at the same time

- **WHEN** five groups each have three member phones; in each group, two of them each send, at the same time, a key rotation request removing the third, each with `epoch` 2, and with `boxes` being the two it sealed itself
- **THEN** in each group, exactly one request gets the answer that the key is rotated, and the other is refused, with the reason different member phones or key epoch; each group's key epoch is 2, the stored boxes are only the two of the request that succeeded, and the events are only those it carried

#### Scenario: a key rotation and an approval at the same time

- **WHEN** five groups each have Taylor's phone and another member phone, a request, and a full snapshot for the requesting phone; Taylor's phone approves that request, and the other member phone at the same time sends a key rotation request removing Taylor's phone, whose `boxes` has only its own
- **THEN** each group is one of these two: the request is approved, the key rotation is refused, with the reason different member phones, all three phones are member phones, and the key epoch is 1; or the key is rotated, the approval is refused, with the reason not a member, the request is still there, the only member phone is the other one, and the key epoch is 2

#### Scenario: leaving and a key rotation at the same time

- **WHEN** five groups each have three member phones; one of them leaves, and another one at the same time sends a key rotation request removing it, whose `boxes` are those for the other two
- **THEN** in each group, that phone is not a member phone; the key rotation request gets the answer that the key is rotated, or is refused, with the reason different member phones, in which case the group needs a key rotation, and the key epoch is still 1

### Requirement: SHARING-270.2 After the removal is confirmed, syncs and prepares the key rotation request, then sends it

WHEN the user taps "Remove" in the confirmation for removing (GROUPS-150.1), the mobile app SHALL do these things in order: sync this shared ledger once (SYNC-68.3), going on whether or not this sync is done; then, in one SQLite transaction, by the local data at that moment, find the phones leaving and the phones staying, prepare the events (SHARING-271.1), and generate the new group key and seal each box (SHARING-272.1); send the key rotation request (SHARING-250.1), whose `epoch` is this phone's key epoch in this shared ledger (SYNC-94.1) plus 1, whose `remove` is the phones to remove, and whose `senderKey`, `boxes` and `events` are as SHARING-271.1 and SHARING-272.1 say. The phones to remove are every other phone in the roster that represents this member (SYNC-251.2), whatever that record's user ID; the phones staying are every remaining phone in the roster that represents some member, plus this phone itself. Before the API answers that the key is rotated, the local data does not change because of this removal: that member is still a member, there are no extra events waiting to upload, and this phone's key epoch does not change either. IF at that moment this group is already a read-only copy (sync's SYNC-302.1)—the sync before the removal made it a read-only copy, or it was already one while the confirmation was open and the screen had not yet redrawn—THEN the mobile app SHALL not send the key rotation request, not change the local data, keep that member a member, and show the same alert as when changing a read-only copy's members (sync's SYNC-460.1): the title "Read-only Copy" and the message "This group is a read-only copy. Its members can't be changed.", without showing "Unable to Remove Member" (SHARING-274.2); this check comes before the roster check below. IF at that moment no other phone in the roster represents this member any longer—the sync brought the event of their leaving—THEN the mobile app SHALL not send the key rotation request: when they are still a member of the group, it removes them from the group as GROUPS-26.2 says; when they are already a former member, it does nothing. This phone need not have caught up with the group's latest sequence number: when the sync gets the answer that a snapshot is needed (SYNC-136.2), or this phone is still waiting for a snapshot (SYNC-164.1), it sends all the same.

#### Scenario: removing Dana

- **WHEN** on Members, Dana's row is tapped, "Remove from Group" is chosen, and then "Remove" is tapped
- **THEN** the API receives, in order: Brisbane's download; one `POST /groups/<Brisbane's group ID>/rotation`, whose `epoch` is 2, whose `remove` has only D, and whose `boxes` has only the one for this phone

#### Scenario: before the API answers

- **WHEN** the API has not yet answered the key rotation request
- **THEN** Members still lists Dana, and Dana's row has "Joined"; the local data has no events waiting to upload, and the secure store has no group key of Brisbane's key epoch 2

#### Scenario: another phone that stays

- **WHEN** another phone, E, has been approved to represent Casey, and Taylor's phone has synced; Taylor's phone removes Dana
- **THEN** the key rotation request's `remove` has only D, and its `boxes` are the two for this phone and E

#### Scenario: two phones represent the same member

- **WHEN** in the roster, D and another phone, E, each represent Dana; Taylor's phone removes Dana
- **THEN** the key rotation request's `remove` is D and E

#### Scenario: another phone represents someone else with your user ID

- **WHEN** D's roster record's user ID is Taylor's user ID, so Dana has no user ID on this phone; Taylor's phone removes Dana
- **THEN** the confirmation for removing shows first (GROUPS-150.1); after "Remove" is tapped, the API receives the key rotation request, whose `remove` is D

#### Scenario: after the sync, they no longer have a phone

- **WHEN** another phone, E, represents Casey; after Dana's phone left, E rotated the group's key; on Taylor's phone, which has not synced yet, "Remove" is tapped in Dana's confirmation
- **THEN** the API receives Brisbane's download, and receives no key rotation request; Members does not list Dana anymore, and no alert shows

#### Scenario: a phone that is itself waiting for a snapshot

- **WHEN** Brisbane's events were all deleted in the cleanup, and the sequence number the group is cleared to is above this phone's cursor, so its download gets the answer that a snapshot is needed; it removes Dana
- **THEN** the API still receives the key rotation request, and answers that the key is rotated; Dana's phone is not a member phone

#### Scenario: the sync before the removal makes the group a read-only copy

- **WHEN** while Dana's confirmation is open, the API stops counting this phone as one of Brisbane's member phones; "Remove" is tapped
- **THEN** the API receives Brisbane's download, answers that this phone is not a member (SYNC-300.1), and after that receives no key rotation request; "Read-only Copy" and "This group is a read-only copy. Its members can't be changed." show, with no "Unable to Remove Member"; Dana is still a member of Brisbane, and the local data has no events waiting to upload

#### Scenario: already a read-only copy while the confirmation is open

- **WHEN** while Dana's confirmation is open, Brisbane becomes a read-only copy because of leaving, lapsed authorization or not being a member, and Members has not redrawn yet; "Remove" is tapped
- **THEN** the API receives no key rotation request; "Read-only Copy" and "This group is a read-only copy. Its members can't be changed." show; Dana is still a member of Brisbane, and the local data has no events waiting to upload

### Requirement: SHARING-271.1 The events a key rotation carries say who left

WHEN preparing the key rotation request, the mobile app SHALL make `events`, in order, these events, each with a new event ID, each encrypted with the new group key and the new key epoch as SYNC-67.1 says: for each member whom no phone staying represents, but whom some phone leaving represents, as long as their "whether it is removed from the group" is still no, one event changing it to yes (SYNC-34.1); for each phone leaving, one event changing its roster record to represent no one (SYNC-250.2). The phones leaving are the phones to remove (SHARING-270.2), plus every phone in the roster that represents some member but is not among the phones staying: it has left, or was removed by another phone and those events were not kept. Each event carries the version it is based on, its format version is 1, and its stamp is a new stamp taken with the corrected time and this phone's device ID (SYNC-2.1), one after another; the latest stamp the phone has seen is recorded as they are taken, and they are checked first as events waiting to upload are (SYNC-84.1, SYNC-85.1), as with the events an approval carries (SHARING-196.2). When there are no phones leaving, `events` is an empty array.

#### Scenario: removing Dana

- **WHEN** the phone's clock and the API's time are T+60,000, and Taylor's phone removes Dana
- **THEN** the key rotation request has two events, which can be decrypted with the new group key and the associated data of key epoch 2, in order: the member Dana's event, changing only "whether it is removed from the group" to yes; roster record D's event, changing its representation to representing no one. The two events each carry the version they are based on, and their stamps are, in order, `T+60000/0/<this phone's device ID>` and the one with counter 1; they cannot be decrypted with the group key of key epoch 1

#### Scenario: another phone still represents them

- **WHEN** in the roster, D and another phone, E, each represent Dana; D has left, and no phone has rotated the group's key; Taylor's phone rotates the group's key (SHARING-275.1), and the API says the member phones are this phone and E, so only D is leaving
- **THEN** the key rotation request's `remove` is empty, and it has only one event: roster record D changed to represent no one; there is no member event for Dana

#### Scenario: a phone that has already left

- **WHEN** Dana's phone has left, and no phone has rotated the group's key; another phone, E, represents Casey; Taylor's phone rotates the group's key (SHARING-275.1), and the API says the member phones are this phone and E
- **THEN** the key rotation request's `remove` is empty, and its events are, in order, Dana's member event and roster record D's event

#### Scenario: they have already been removed from the group

- **WHEN** another phone first changed Dana's "whether it is removed from the group" to yes, and Dana is still a member because Dana has a phone (SYNC-36.4); Taylor's phone removes Dana
- **THEN** the key rotation request has only one event: roster record D changed to represent no one

### Requirement: SHARING-272.1 The new group key is sealed in a box for each phone staying

WHEN preparing the key rotation request, the mobile app SHALL use 32 bytes that `expo-crypto` gives as the new group key, a new one each time a request is prepared; and seal a box (SHARING-8.1) for each phone staying, this phone having one too: the sender's private key is this phone's box private key (SHARING-136.1), and `senderKey` is its public key; the recipient's public key is the box public key in that phone's roster record, and for its own box, this phone's box public key; the salt is the key derived from the 32 bytes of this phone's group key of its current key epoch in this shared ledger, with the purpose `shared-expense/group-key/rotation/v1` and no salt given when deriving (SHARING-12.1); the context is four lines joined by newlines (`0x0A`), with no newline after the last line, encoded in UTF-8: `shared-expense/group-key/rotation/v1`, the group ID, the recipient device ID, and the new key epoch written in decimal; the nonce is 24 bytes that `expo-crypto` gives, a new one for each box. The box's content is the JSON object `{"keys":[{"epoch":<new key epoch>,"key":"<the new group key's 64 lowercase hexadecimal characters>"}]}` (`JSON.stringify`, with no extra spaces, encoded in UTF-8). Someone without the previous group key cannot compute the salt, so when the API swaps the public key or the box, the recipient phone cannot open it; when the recipient phone can open it, it knows that the phone that handed it over has the previous key, and so was a member phone at that time. IF one of the phones staying has no record in the roster that represents some member, or this phone has no group key of the current key epoch, THEN the mobile app SHALL not send the key rotation request (SHARING-274.2, SHARING-275.1).

#### Scenario: the phones staying can open it

- **WHEN** another phone, E, represents Casey; Taylor's phone removes Dana
- **THEN** opening the box for E with E's box private key, the request's `senderKey`, the salt derived from Brisbane's group key of key epoch 1, and the context of the four lines `shared-expense/group-key/rotation/v1`, Brisbane's group ID, E and `2` gives `{"keys":[{"epoch":2,"key":"<64 lowercase hexadecimal characters>"}]}`; opening the one for this phone itself with this phone's box private key and the context with its own device ID gives the same key; that key is the 32 bytes that `expo-crypto` gave, not the key of key epoch 1

#### Scenario: without the previous key, it cannot be opened

- **WHEN** the box for E is opened with no salt given, with a salt derived from other 32 bytes instead, with the context's group ID replaced by Tokyo's, with the device ID replaced by this phone's, with the key epoch replaced by `3`, or with `senderKey` replaced by another public key
- **THEN** in each case, it cannot be opened

#### Scenario: the removed phone has no box

- **WHEN** Taylor's phone removes Dana
- **THEN** `boxes` has none for D; no box in the request can be opened with the box private key of Dana's phone

#### Scenario: new each time

- **WHEN** the first key rotation request is refused, with the reason different member phones, and Taylor's phone sends again (SHARING-274.2)
- **THEN** the group keys that opening the two requests' boxes gives are different, and the 2nd to 25th bytes of every box are different too

### Requirement: SHARING-273.1 Once the key is rotated, stores the new group key, then syncs

WHEN the API answers that the key is rotated, the mobile app SHALL store the new group key for this shared ledger as SYNC-94.1 says, with the key epoch being the response's `epoch`, then sync this shared ledger: it downloads the events it has just sent and applies them as usual (SYNC-28.3), and only then are the member who left and the roster records changed in the local data. Afterwards, the removed member is a former member, Members does not list them anymore (GROUPS-24.5), their payments and shares do not change (GROUPS-66.1), and invites from before this leaving are revoked (SHARING-284.1). IF the new group key cannot be stored in the secure store, THEN the mobile app SHALL sync as usual: it gets this key back with the box for itself (SHARING-278.1).

#### Scenario: after removing Dana

- **WHEN** there is Dinner, paid by Dana and shared by three people; Taylor's phone removes Dana, and the API answers that the key is rotated
- **THEN** the members on Members, from top to bottom, are "Taylor (You)", "Casey" and "Blake"; Dana is a former member, and Dinner's payments and shares are unchanged; the secure store has `group-key.<Brisbane's group ID>.2`; when Brisbane has no invites, the local data has no events waiting to upload

#### Scenario: bookkeeping with the new key afterwards

- **WHEN** Lunch is then added, and a sync runs
- **THEN** the upload request's key epoch is 2, and that event can be decrypted with the new group key

#### Scenario: the answer does not arrive

- **WHEN** the API rotates the key, but the response does not reach the phone; the app is relaunched afterwards
- **THEN** first "Unable to Remove Member" shows (SHARING-274.2), and Members still lists Dana; after the relaunch, this phone gets the box for itself, stores the group key of key epoch 2, and Members does not list Dana anymore

#### Scenario: the key cannot be stored

- **WHEN** the API answers that the key is rotated, but the secure store cannot be written to at that moment; once it recovers, the app is relaunched
- **THEN** after the relaunch, the secure store has the group key of key epoch 2, and Members does not list Dana anymore

### Requirement: SHARING-274.2 Updates and tries again when the member list or the key epoch has changed, and explains when the removal does not succeed

IF the API refuses the key rotation request sent for a removal, THEN the mobile app SHALL act by the reason, show no alert, and send again this way at most two times for one removal: when the reason is different member phones, sync this shared ledger again, take the response's `devices` as the group's current member phones, prepare the request again as SHARING-270.2 to SHARING-272.1 say and send it, the phones staying then being that list without the phones to remove, and the phones to remove counting only those still in the list; when the reason is key epoch, get the new keys (SHARING-278.1), sync again, prepare the request again and send it; when the reason is rotation not needed, treat the removal as done, and sync this shared ledger. IF the sync before sending again makes this group a read-only copy, THEN the mobile app SHALL not send again, as SHARING-270.2 says, not change the local data, and show the "Read-only Copy" alert. IF the removal is not completed, and this group is not a read-only copy, THEN the mobile app SHALL not change the local data because of it, keep that member, and show an alert titled "Unable to Remove Member": when the sync or the key rotation request gets no response, the message is "Connect to the internet and try again."; in other cases—still refused after sending again two times, a phone staying has no record in the roster, there is no current group key, other refusals, and a response the phone cannot read—it is "Something went wrong. Try again later.".

#### Scenario: no network

- **WHEN** the phone has no network, and "Remove" is tapped in Dana's confirmation
- **THEN** "Unable to Remove Member" shows, with the message "Connect to the internet and try again."; Members still lists Dana; the local data has no events waiting to upload

#### Scenario: a phone joins after the request is prepared

- **WHEN** the API refuses the first key rotation request, with the reason different member phones, the list having another phone, E, in addition; by then, the events of E's roster record are already on the API
- **THEN** no alert shows; the API then receives Brisbane's download and the second key rotation request, whose `boxes` are those for this phone and E; after the API answers that the key is rotated, Members does not list Dana anymore

#### Scenario: the phone to remove is already gone

- **WHEN** Dana's phone leaves after Taylor's phone has synced; Taylor's phone removes Dana, the API refuses the first request, with the reason different member phones, and the list has only this phone
- **THEN** the second key rotation request's `remove` is empty, its `boxes` has only the one for this phone, and its events are Dana's member event and roster record D's event; after the API answers that the key is rotated, Members does not list Dana anymore

#### Scenario: someone else rotated the key first

- **WHEN** another member phone, E, has just removed some other phone, Brisbane's key epoch is 2, and this phone does not have that key yet; Taylor's phone removes Dana, and the API refuses the first request, with the reason key epoch
- **THEN** the API then receives the request that gets keys, Brisbane's download and the second key rotation request, whose `epoch` is 3; the boxes' salt is derived from the group key of key epoch 2

#### Scenario: rotation not needed

- **WHEN** the request prepared again has no phone leaving, and the API refuses it, with the reason rotation not needed
- **THEN** no alert shows; the API then receives Brisbane's download

#### Scenario: the sync before sending again makes the group a read-only copy

- **WHEN** the API refuses the first key rotation request, with the reason different member phones; by then, the API no longer counts this phone as one of Brisbane's member phones
- **THEN** the API receives only one key rotation request in all; "Read-only Copy" and "This group is a read-only copy. Its members can't be changed." show, with no "Unable to Remove Member"; Dana is still a member of Brisbane

#### Scenario: refused every time

- **WHEN** the API refuses the key rotation request every time, with the reason different member phones
- **THEN** the API receives three key rotation requests in all; afterwards "Unable to Remove Member" shows, with the message "Something went wrong. Try again later."; Members still lists Dana

#### Scenario: a phone staying is not in the roster

- **WHEN** the API answers different member phones, and the list has a phone that still has no record in the roster after this phone syncs
- **THEN** no key rotation request is sent again; "Unable to Remove Member" shows, with the message "Something went wrong. Try again later."

#### Scenario: other cases

- **WHEN** the API refuses the key rotation request, with the reason group full; or answers 500
- **THEN** in each case, "Unable to Remove Member" shows, with the message "Something went wrong. Try again later."; Members still lists Dana, and the secure store has no group key of key epoch 2

#### Scenario: no current group key

- **WHEN** the secure store has no group key of this phone's key epoch in Brisbane; "Remove" is tapped in Dana's confirmation
- **THEN** the API receives no key rotation request; "Unable to Remove Member" shows, with the message "Something went wrong. Try again later."; Members still lists Dana, and on the API, D is still a member phone

### Requirement: SHARING-275.1 Rotates the group's key when the API says the group needs a key rotation

WHEN a sync of a shared ledger ends, and its download or upload was refused, with the reason rotation needed (SHARING-256.1; a refusal as sync's SYNC-62.3 judges it, a malformed one being treated as another response as SYNC-71.4 and SYNC-78.2 say), the mobile app SHALL rotate the group's key: in the same SQLite transaction, take the response's `devices` as the phones staying, prepare the request as SHARING-271.1 and SHARING-272.1 say, and send the key rotation request, whose `epoch` is this phone's key epoch in this shared ledger plus 1, and whose `remove` is empty. Once the API answers that the key is rotated, it stores the new group key as SHARING-273.1 says, and syncs this shared ledger again: it downloads from the cursor, then uploads under the new key epoch. IF a phone in `devices` has no record in this phone's roster that represents some member, or this phone has no group key of the current key epoch, THEN the mobile app SHALL not send it, nor sync again: another member phone will rotate the key. IF the key rotation request is refused, with the reason key epoch or rotation not needed, THEN the mobile app SHALL sync this shared ledger again, first getting the key when the reason is key epoch and it does not have that key (SHARING-278.1): another phone has already rotated the key; on other refusals and when it gets no response, it does not sync again, the events waiting to upload are all kept, and it rotates the key at the next sync. When the sync after one such rotation is refused again, with the reason rotation needed, it does not rotate again, and waits for the next sync; none of this shows any message.

#### Scenario: the phone that opens the app rotates the group's key

- **WHEN** after Dana's phone has left, Taylor's phone relaunches the app
- **THEN** the API receives, in order: Brisbane's download, refused, with the reason rotation needed; a key rotation request, whose `epoch` is 2, whose `remove` is empty, and whose `boxes` has only the one for this phone; Brisbane's download. Afterwards Members does not list Dana anymore, and the secure store has the group key of key epoch 2; no alert shows

#### Scenario: the phone that saves a change rotates the group's key

- **WHEN** after Dana's phone has left, Taylor's phone adds Lunch; in this sync, the API answers its download as usual, and its upload is refused, with the reason rotation needed
- **THEN** the API then receives a key rotation request and an upload under key epoch 2; Lunch's event is stored, and can be decrypted with the new group key

#### Scenario: another phone rotated the key first

- **WHEN** the API refuses this phone's key rotation request, with the reason key epoch, the response saying the group's current key epoch is 2
- **THEN** the API then receives the request that gets keys and Brisbane's download; no key rotation request is sent again

#### Scenario: that phone is not in the roster

- **WHEN** the API says the group needs a key rotation, and `devices` has a phone that has no record in this phone's roster
- **THEN** the API receives no key rotation request; no alert shows, and the events waiting to upload are all kept

#### Scenario: the rotation does not succeed

- **WHEN** the key rotation request gets no response, or the API answers 500
- **THEN** this sync sends no more requests; the secure store has no group key of key epoch 2; the key is rotated at the next sync

#### Scenario: no current group key

- **WHEN** after Dana's phone has left, Taylor's phone's secure store has no group key of its key epoch in Brisbane; it syncs
- **THEN** the API receives Brisbane's download and refuses it, with the reason rotation needed; afterwards it receives no key rotation request, nor any other request

### Requirement: SHARING-276.2 Once leaving is confirmed, syncs and sends the leave request, and the group becomes a read-only copy

WHEN the user taps "Leave" in the confirmation for leaving (GROUPS-152.2), the mobile app SHALL first sync this shared ledger once (SYNC-68.3), so that the changes not yet uploaded are sent first, going on whether or not this sync is done; then send the leave request (SHARING-254.1). IF this shared ledger is waiting for the move to finish (SHARING-355.2), and this sync did not get the answer that the move is done, THEN the mobile app SHALL not send the leave request, keep this shared ledger waiting for the move to finish, and show SHARING-277.1's "Unable to Leave Group": the message is "Connect to the internet and try again." when the finish request gets no response, and "Something went wrong. Try again later." in other cases; when finishing the move is refused and the shared ledger becomes a read-only copy (SHARING-356.2), only the alert there shows. At that point the API may not yet treat this phone as a member phone, or may already do so with the response not having arrived: whether leaving succeeded or was refused, this ledger would no longer match the other ledgers of the same move, and the finish request after it would be refused. Once the API answers that the phone has left, this shared ledger becomes a read-only copy on this phone, with the reason leaving (SYNC-300.1); Members closes, and the group's screen shows the read-only copy's banner (GROUPS-155.5). IF the API refuses the leave request, with the reason not a member, THEN the mobile app SHALL make it a read-only copy, with the reason not a member: this phone has already been removed. Leaving writes no event: who left is written by the phone that stays and rotates the group's key (SHARING-271.1).

#### Scenario: leaving

- **WHEN** "Taylor (You)" is tapped on Members, "Leave Group" is chosen, and then "Leave" is tapped
- **THEN** the API receives, in order, Brisbane's download and `POST /groups/<Brisbane's group ID>/leave` with no body; once it answers, Members closes, and Brisbane's screen shows "You left this group. This copy is read-only and won't update."; leaving adds no events waiting to upload to the local data

#### Scenario: uploading before leaving

- **WHEN** Lunch was added while the phone had no network; once it has a network, it leaves
- **THEN** before the leave request is sent, Lunch's event has been uploaded; after Dana's phone syncs, it has Lunch

#### Scenario: already removed

- **WHEN** Dana's phone has removed Taylor's phone, and Taylor's phone has not synced yet; it taps "Leave"
- **THEN** Brisbane becomes a read-only copy, and the banner is "You're no longer a member of this group. This copy is read-only and won't update."

#### Scenario: removed only after the sync

- **WHEN** Taylor's phone taps "Leave"; the API answers the sync before leaving as usual, and before the leave request arrives, Dana's phone removes Taylor's phone
- **THEN** the API receives, in order, Brisbane's download and the leave request, and refuses the leave request, with the reason not a member; Brisbane becomes a read-only copy, with the reason not a member

#### Scenario: no network while waiting for the move to finish

- **WHEN** Dana's phone sends the data, there is no network when the new phone replaces its data, and Brisbane is waiting for the move to finish; still with no network, "Dana (You)" is tapped on Members, "Leave Group" is chosen, and then "Leave" is tapped
- **THEN** "Unable to Leave Group" shows, with the message "Connect to the internet and try again."; the API receives no leave request; Brisbane is still waiting for the move to finish, and is not a read-only copy

#### Scenario: the API cannot answer for now while waiting for the move to finish

- **WHEN** Brisbane is waiting for the move to finish; "Leave" is tapped, and the finish request gets 500
- **THEN** the message is "Something went wrong. Try again later."; the API receives no leave request; Brisbane is still waiting for the move to finish

#### Scenario: waiting for the move to finish, and this time it finishes

- **WHEN** Brisbane is waiting for the move to finish; with a network now, "Leave" is tapped
- **THEN** the API receives, in order, the finish request, Brisbane's download and the leave request; Brisbane becomes a read-only copy, with the reason leaving

#### Scenario: what the phone staying sees

- **WHEN** after Taylor's phone has left, Dana's phone relaunches the app
- **THEN** Dana's phone rotates the group's key (SHARING-275.1); afterwards its Members is "Casey", "Blake" and "Dana (You)", and Taylor is a former member

### Requirement: SHARING-277.1 Explains why when leaving does not succeed, and this phone is still a member

IF the leave request gets no response, is stopped by a refusal whose reason is not "not a member", or gets a response the phone cannot read, THEN the mobile app SHALL keep this shared ledger as it was before "Leave" was tapped, still syncing as usual, and show an alert titled "Unable to Leave Group": the message is "Connect to the internet and try again." when there is no response, and "Something went wrong. Try again later." in other cases.

#### Scenario: no network

- **WHEN** the phone has no network, and "Leave" is tapped in the confirmation for leaving
- **THEN** "Unable to Leave Group" shows, with the message "Connect to the internet and try again."; Brisbane is not a read-only copy, and members can still be added on Members

#### Scenario: a response the phone cannot read

- **WHEN** the API answers the leave request with 500
- **THEN** the message is "Something went wrong. Try again later."; Brisbane is not a read-only copy

#### Scenario: the phone has left on the API, but the answer does not arrive

- **WHEN** the API accepted the leaving, but the response does not reach the phone; the app is relaunched afterwards
- **THEN** first "Unable to Leave Group" shows; after the relaunch, Brisbane's download is refused, with the reason not a member, and it becomes a read-only copy (SYNC-300.1)

### Requirement: SHARING-278.1 Gets a key epoch's group key from the API when it does not have it

WHEN a sync of a shared ledger ends, and its download stopped before an event of a key epoch for which this phone has no group key (SYNC-73.1), or its upload was refused, with the reason key epoch, and this phone does not have the group key of the epoch the response gives (SYNC-79.1), or it has fallen behind and the snapshot for it that it learns of on asking is of a key epoch for which this phone has no group key (SYNC-170.1); or a key rotation request is refused, with the reason key epoch (SHARING-274.2, SHARING-275.1), the mobile app SHALL first make this phone's key epoch in this shared ledger (SYNC-94.1) catch up with the secure store: while the group key of the next epoch can be read by its name (SYNC-66.1), the key epoch the local data records moves to that epoch, one at a time, until the next one cannot be read; then send the request that gets keys (SHARING-259.1), whose `after` is the key epoch at that moment; open and verify the response's boxes one by one in ascending order of key epoch (SHARING-279.1, SHARING-280.1), storing each key as SYNC-94.1 says as soon as it is verified; when the API says there are more, continue getting keys with the key epoch at that moment. Opening a box (SHARING-9.1) uses this phone's box private key, that box's `senderKey` in the response, the salt derived from the group key of the previous epoch—the box's key epoch minus 1—that this phone stores, and SHARING-272.1's context, in which the device ID is this phone's and the key epoch is that box's. Once at least one is stored, it syncs this shared ledger again (SYNC-68.3): the download continues from the cursor, the upload is sent under the new key epoch, and a phone waiting for a snapshot imports that snapshot in this sync (SYNC-170.1); when none is stored, it does not sync again, and waits for the next sync. None of this shows any message. Catching up with the secure store first is for a phone whose local data has gone back to an earlier state (SYNC-92.2): while it waits for a snapshot, it has no events to decrypt, and its key epoch does not catch up as SYNC-305.1 says; the API may have deleted the boxes it has got (SHARING-259.1), and the first box left does not connect to the epoch it records (SHARING-279.1): it could then never import that snapshot.

#### Scenario: the download stops at a new key epoch

- **WHEN** Dana's phone has removed another phone, E, with a key rotation request that has a box for Taylor's phone and two events; Taylor's phone syncs
- **THEN** the API receives, in order: Brisbane's download; `GET /groups/<Brisbane's group ID>/keys?after=1`; Brisbane's download, with the same cursor as the one before. Afterwards the secure store has the group key of key epoch 2, those two events are applied, and this phone's key epoch is 2

#### Scenario: the upload is refused

- **WHEN** Brisbane's key epoch is 2, the API stores a box for Taylor's phone, and Brisbane has no events of key epoch 2; Taylor's phone adds Lunch and then syncs
- **THEN** the first upload is refused, with the reason key epoch; the API then receives the request that gets keys and an upload under key epoch 2, and Lunch's event is stored

#### Scenario: rotated two times while offline

- **WHEN** while Taylor's phone is offline, Brisbane's key is rotated two times, each of the two times with a box for it, and key epochs 2 and 3 each have events; it syncs
- **THEN** there is only one request that gets keys, whose `after` is 1; the secure store has the group keys of key epochs 2 and 3, and the box of key epoch 3 was opened with the salt derived from key epoch 2's key; the events of each of the two epochs are applied

#### Scenario: getting keys again later

- **WHEN** then Brisbane's key is rotated again, and Taylor's phone syncs again
- **THEN** the `after` of the request that gets keys is 3; the two boxes given to it before cannot be found in the database

#### Scenario: the snapshot waited for is of a new key epoch

- **WHEN** Dana's phone has fallen behind and has only the group key of key epoch 1; Taylor's phone has removed another phone, E, with a key rotation request that has a box for Dana's phone, and has then uploaded a snapshot of key epoch 2 for Dana's phone; Dana's phone syncs
- **THEN** the API receives, in order: Brisbane's download; the request that asks whether there is a snapshot; `GET /groups/<Brisbane's group ID>/keys?after=1`; Brisbane's download; the request that asks whether there is a snapshot; the downloads of that snapshot's chunks. Afterwards the secure store has the group key of key epoch 2, and Dana's phone has imported the snapshot and is no longer waiting for a snapshot

#### Scenario: after a restore, the snapshot waited for is of a newer key epoch

- **WHEN** Dana's phone keeps a copy of its local data at key epoch 1; the group's key is then rotated two times, it gets the keys each time, the secure store has the group keys of key epochs 1 to 3, and the API has deleted the box of key epoch 2 for it; the local data is swapped back to that copy, the group's key is rotated again, it has fallen behind, and the snapshot for it is of key epoch 4; it syncs
- **THEN** the `after` of the request that gets keys is 3; the secure store has the group key of key epoch 4, and it has imported the snapshot and is no longer waiting for a snapshot

#### Scenario: no box for it

- **WHEN** the download stops before an event of key epoch 2, and the API answers with a page with no boxes
- **THEN** this phone does not sync again; no alert shows, and it gets the keys at the next sync

### Requirement: SHARING-279.1 A box that cannot be opened or whose content is invalid is not stored

IF the key epoch of a box it gets is not this phone's key epoch in this shared ledger plus 1, or the box cannot be opened (SHARING-10.1, SHARING-11.1)—including when this phone has no group key of the previous epoch—or the opened content is not a JSON object whose `keys` has exactly one item, or that item's `epoch` is not this box's key epoch, or its `key` is not 64 lowercase hexadecimal characters, THEN the mobile app SHALL not store the key of this box or of any box after it, not continue getting keys, leave this phone's key epoch unchanged, and show no message; later syncs get the keys again as SHARING-278.1 says. IF that box is of a format version unsupported by this phone (SHARING-4.2), THEN the mobile app SHALL likewise not store it, and show on this shared ledger's screen the line about waiting for an app update (SYNC-75.2).

#### Scenario: the API swapped something

- **WHEN** in the response to getting keys, the `senderKey` of the box of key epoch 2 is another public key; or the box was sealed with a salt derived from other 32 bytes; or it is the one for another phone; or it has one bit changed
- **THEN** in each case, the secure store has no group key of key epoch 2, and this phone's key epoch is still 1; no alert shows; the next sync sends the request that gets keys again, whose `after` is 1

#### Scenario: invalid content

- **WHEN** the box can be opened, and its content is `{}`, `{"keys":[]}`, `{"keys":[{"epoch":3,"key":"<64 hexadecimal characters>"}]}`, `{"keys":[{"epoch":2,"key":"abc"}]}`, or has two items
- **THEN** in each case, the result is the same as in the previous scenario

#### Scenario: epochs that are not consecutive

- **WHEN** this phone's key epoch is 1, and the response has only a box of key epoch 3
- **THEN** no key is stored

#### Scenario: when an earlier one cannot be stored, the later ones are not stored either

- **WHEN** the response has boxes of key epochs 2 and 3, and the one of key epoch 2 has one bit changed
- **THEN** the secure store has the group key of neither key epoch 2 nor key epoch 3

#### Scenario: an unsupported format version

- **WHEN** the first byte of the box of key epoch 2 is `0x02`
- **THEN** no key is stored; Brisbane's screen shows "This group has changes from a newer version of the app. Update the app to see them."

### Requirement: SHARING-280.1 A key that cannot decrypt the event the download is stopped at is not stored

IF this phone's download is stopped before an event (SYNC-73.1), and the key of that event's key epoch in the boxes it gets cannot decrypt that event (SHARING-3.1), THEN the mobile app SHALL not store that key or the key of any box after it, leave the cursor where it is, leave none of the records events not applied leave, and show no message: if it stored a wrong key, this phone would skip every event of that epoch as empty content (SYNC-72.1), and getting the right key later could not bring them back. When that event's ciphertext is of a format version unsupported by this phone, it is not checked this way, and SYNC-74.1 applies.

#### Scenario: the key in the box is not the one that encrypted the event

- **WHEN** the download is stopped before an event of key epoch 2; the box for this phone can be opened and its content meets the rules, but the key in it is not the one that encrypted that event
- **THEN** the secure store has no group key of key epoch 2; the cursor stays where it is, and there are no records events not applied leave; the next sync's download has the same cursor

#### Scenario: the right key

- **WHEN** then the box for this phone on the API is replaced by one holding the right key, and it syncs again
- **THEN** that event is applied

### Requirement: SHARING-281.1 When the snapshot's key epoch at joining is newer than the handover's, gets the keys first, then imports

WHEN, on joining (SHARING-217.2), the snapshot for this phone that the API answers with has a key epoch greater than the largest key epoch in the handover's box, the mobile app SHALL first send the request that gets keys (SHARING-259.1), whose `after` is the largest key epoch in the box, and open the boxes one by one as SHARING-278.1 and SHARING-279.1 say, the previous epoch's group key starting from the one in the handover's box; write each key opened into the secure store as SHARING-217.2 says, then import the snapshot. This is what happens when the group's key was rotated after this phone was approved and before it joined. IF it still has no group key of the snapshot's key epoch after this, THEN the mobile app SHALL not import, and joining is not done, with the reason that something went wrong (SHARING-221.1).

#### Scenario: the group's key was rotated after the approval

- **WHEN** Taylor's phone has approved Dana's request; before Dana's phone joins, Taylor's phone removes another phone, with a key rotation request that has a box for D; a member phone then uploads a complete snapshot of key epoch 2 for D; Dana's phone opens that request
- **THEN** the API receives, in order, the request that asks for the result, the request that asks whether there is a snapshot, `GET /groups/<Brisbane's group ID>/keys?after=1` and every chunk of the snapshot; the phone has fully joined, the secure store has Brisbane's group keys of key epochs 1 and 2, and this phone's key epoch is 2

#### Scenario: the snapshot is still of the old key epoch

- **WHEN** the group's key has been rotated, and what the API stores is still the snapshot of key epoch 1 from the approval; Dana's phone opens that request, and syncs after joining
- **THEN** no request that gets keys is sent on joining; it gets the keys only when the sync's download stops before an event of key epoch 2 (SHARING-278.1), and afterwards the events of key epoch 2 are all applied

#### Scenario: cannot get them

- **WHEN** the snapshot's key epoch is 2, and the API answers with a page with no boxes
- **THEN** this phone has no group Brisbane; Join Group shows "Approved", "Brisbane", "Something went wrong. Try again later." and "Try Again"

### Requirement: SHARING-282.1 A request approved but not yet fully joined has been rejected when the API says there is no such request

WHEN a request on the phone is approved but not yet fully joined (SHARING-221.1), and the answer to asking for the result is `{"state":"none"}`, the mobile app SHALL handle it as rejected (SHARING-213.1), not keeping the group keys stored for it in the secure store either: this phone was removed by a member after it was approved and before it joined, and the API has no handover for it (SHARING-257.1).

#### Scenario: removed before joining

- **WHEN** a member has approved Dana's request, and Dana's phone has opened the box and stored the group key, with no network when downloading the snapshot; a member then removes Dana; Dana's phone relaunches the app, and the API answers `{"state":"none"}`
- **THEN** the request card is "Brisbane" and "Request declined"; the secure store has no group key of Brisbane, and S cannot be found in the local data's files; this phone has no group Brisbane

#### Scenario: the phone has a copy of this group

- **WHEN** Dana's phone has a read-only copy of Brisbane, requests with a new invite, is approved, opens the box and stores the group key, and gets no response when downloading the snapshot; a member then removes Dana, and that invite is still valid; Dana's phone asks for the result again, and the API answers `{"state":"none"}`
- **THEN** the request is recorded as rejected; the secure store has no group key of Brisbane of any key epoch; the copy is the same as before the request was sent (SHARING-289.6)

### Requirement: SHARING-284.1 After someone leaves, revokes invites earlier than that leaving

WHEN a sync of a shared ledger ends, and the downloads at the start of this sync are done (SYNC-69.2), and this phone also stores an invite of it that has not yet expired, whose creation stamp (sync) is earlier than the stamp of the "representation" of some record in this shared ledger's roster that represents no one (SYNC-1.1), the mobile app SHALL send the request that revokes that invite (SHARING-82.1), without asking the user and without showing any message: the phone that left knows that link. WHEN the API answers that it is revoked—the API also answers this way for an invite another member phone revoked first (SHARING-82.1)—or refuses it, with the reason no such invite (the API does not give member phones this answer: under SHARING-82.1 it always answers that it is revoked; the phone recognizes it all the same), the mobile app SHALL delete this stored invite and write the event permanently deleting it (SYNC-80.2) in the same SQLite transaction; when Invite is showing it, it closes Invite and returns to Members. In other cases the invite does not change, and it tries again after the next sync. An invite whose creation stamp is later than every leaving is not revoked; when members want to invite someone, they create a new invite as usual (SHARING-91.1). Once it is revoked, the API no longer keeps the requests that invite received that have not been approved (SHARING-174.1), so an approval sent only after a phone has left does not succeed: when the sync before the approval (SHARING-195.3) is refused, with the reason rotation needed, the approval explains as SHARING-200.2's other cases say, and this phone rotates the group's key as usual (SHARING-275.1) and revokes the invite; when "Approve" is tapped again later, this phone no longer has that invite, and explains as SHARING-200.2 says that the request has already been handled. The person requesting has to request again with a new invite; a phone that has already been approved but has not yet fully joined is not affected (SHARING-183.1).

#### Scenario: after a removal

- **WHEN** Brisbane stores the invite with code A; Taylor's phone removes Dana, and the API answers that the key is rotated
- **THEN** after the sync, the API receives a `DELETE` with no body to `/groups/<Brisbane's group ID>/invites/3q2-7wEjRWeJq83vEjRWeA`; there is one more event waiting to upload, an event permanently deleting this invite, which is uploaded at the next sync; no alert shows

#### Scenario: inviting again afterwards

- **WHEN** then "Invite with Link" is tapped on Members
- **THEN** the API receives the request that creates an invite, with a new code; Invite shows the new link; when the phone syncs again afterwards, the API receives no request that revokes the new invite

#### Scenario: removed by another phone

- **WHEN** Dana's phone has removed another phone, E, and the invite with code A has already been revoked on the API; Taylor's phone stores the invite with code A, syncs, and applies those events
- **THEN** Taylor's phone sends the request that revokes the invite with code A; the API answers that it is revoked, and Taylor's phone deletes the stored invite and writes the event permanently deleting it, which is uploaded at the next sync; later syncs no longer send the request that revokes the invite

#### Scenario: the API says there is no such invite

- **WHEN** Taylor's phone removes Dana; the request that revokes the invite with code A is refused, with the reason no such invite
- **THEN** it deletes the stored invite all the same, and writes the event permanently deleting it; later syncs no longer send the request that revokes the invite

#### Scenario: the revocation does not succeed

- **WHEN** the request that revokes the invite gets no response; the phone then syncs again
- **THEN** after the first time, the invite is still there, no extra event is written, and no alert shows; after the second sync, another request that revokes the invite is sent

#### Scenario: Invite is open

- **WHEN** while Invite is showing the invite with code A, this phone syncs and applies the events of another phone removing E
- **THEN** once it is revoked, Invite closes, and Members is shown

#### Scenario: a request not yet approved

- **WHEN** Evan has sent a request with the invite with code A, which is not yet approved; after Dana's phone has left, Taylor's phone, before it syncs, taps "Approve" in Evan's menu; it then taps it again
- **THEN** the first time, the API receives, in order, Brisbane's download, a key rotation request, the download after the key is rotated, and the request that revokes the invite with code A, and receives no approval request; "Unable to Approve" shows, with the message "Something went wrong. Try again later."; the second time, no approval request is sent again, and the message is "This request has already been answered."; the API has no request from Evan, and Evan's phone is not a member phone

#### Scenario: no one has left

- **WHEN** Brisbane's roster has no record that represents no one; Taylor's phone syncs
- **THEN** the API receives no request that revokes an invite

### Requirement: SHARING-285.1 新舊群組鑰匙和離開的成員只以密文離開手機

The mobile app SHALL 不把新的群組鑰匙、用來算 salt 的上一把群組鑰匙和那個 salt、離開的成員的成員 ID 和名稱以明文放進任何請求：網址、簽名的欄位和內容裡都沒有，不論是原始的 bytes、十六進位還是 Base64。API 只從 `remove` 和 `boxes` 得知哪些手機離開、哪些留下。

#### Scenario: 移除、替群組換鑰匙和拿鑰匙

- **WHEN** Taylor 的手機移除 Dana；Dana 的手機退出之後它替群組換鑰匙；它拿鑰匙
- **THEN** API 收到的每個請求裡都找不到 Brisbane 鑰匙世代 1 和 2 的群組鑰匙、從它們導出的 salt、Dana 的成員 ID 和「Dana」

### Requirement: SHARING-286.1 換鑰匙、退出和拿鑰匙的請求等不到回應時在 60 秒後放棄

IF 換鑰匙、退出或拿鑰匙時送出的一個請求送出 60 秒之後還沒有收完回應，THEN the mobile app SHALL 放棄這個請求，把它當成沒有得到回應：移除照 SHARING-274.2，替群組換鑰匙照 SHARING-275.1，退出照 SHARING-277.1，拿鑰匙照 SHARING-278.1 當成沒有拿到。放棄之後才到的回應不算數。這支手機之後送的請求不等被放棄的那一個。每個送出的請求各自算 60 秒，和 SHARING-204.1 一樣。

#### Scenario: 移除一直沒有回應

- **WHEN** 在 Dana 的確認框按「Remove」，API 收下了換鑰匙的請求，卻一直沒有回答；過了 50 秒；再過 15 秒；之後 API 才回答
- **THEN** 50 秒時 Dana 那一列是「Dana」和「Removing…」（GROUPS-151.1）；再過 15 秒，跳出「Unable to Remove Member」，訊息是「Connect to the internet and try again.」；回答到了之後沒有別的提示框

#### Scenario: 退出一直沒有回應

- **WHEN** 在退出的確認框按「Leave」，API 一直沒有回答退出的請求；過了 65 秒
- **THEN** 跳出「Unable to Leave Group」，訊息是「Connect to the internet and try again.」

### Requirement: SHARING-287.1 (manual) 兩支真的手機：移除之後立刻失去存取權，退出之後留下唯讀副本

WHEN 一支真的手機的成員移除另一支真的手機的成員，或一支真的手機退出，the mobile app SHALL 讓離開的那支手機從那一刻起收不到群組之後的任何變更，它上面的群組成為唯讀副本，留下來的手機照常記帳。

#### Scenario: iPhone 和 Android 各當一次被移除的手機

- **WHEN** 在裝了連到同一個環境的 build、已經在同一個共同帳本裡的兩支手機上：第一支打開 Members，點第二支的成員，選「Remove from Group」再按「Remove」；第一支新增一筆支出；第二支把 app 切到背景再回來，再試著新增這個群組的支出。接著讓第二支回來：第一支在 Members 建立新的邀請，第二支打開連結，用原本的名字申請當「New Member」，第一支按「Approve」，在「Add <名稱> Back?」按「Add Back」。兩支手機又在同一個共同帳本裡之後，第二支在 Members 點自己那一列，選「Leave Group」再按「Leave」；第一支把 app 切到背景再回來；最後第二支在群組的畫面按「Delete Copy」再按「Delete」
- **THEN** 移除的那一次：第一支的 Members 不再列出第二支的成員，他記過的支出都還在；第二支回到 app 之後，群組的卡片上是「Read-only copy」，群組的畫面上是「You're no longer a member of this group. This copy is read-only and won't update.」，沒有第一支之後新增的那筆支出，New Expense 選不到這個群組；個人的支出照常新增。回來的那一次：第二支上的群組不再是「Read-only copy」，內容和第一支一樣，有第一支在它離開期間新增的那筆支出；兩支的 Members 都列出第二支的成員和「Joined」，只有一位，他以前記的支出仍在他名下。退出的那一次：第二支的群組的畫面上是「You left this group. This copy is read-only and won't update.」；第一支回到 app 之後，Members 不再列出第二支的成員，之後新增的支出照常同步到別的成員手機；第二支刪除之後，Groups 根畫面沒有這個群組的卡片，它的支出不在 Expenses

### Requirement: SHARING-288.1 同意和前成員同名的新成員之前，問要不要把他加回來

WHEN 使用者在申請的選單按「Approve」，而那個申請要當新成員，名字和這個共同帳本的一位前成員同名（groups），the mobile app SHALL 在同步和送任何請求之前，先跳出和 Members 加回前成員時一樣的提示框（groups 的 GROUPS-34.4）：標題「Add <前成員的名稱> Back?」，內容「<前成員的名稱> was in this group before. Adding them back reconnects their past payments and shares.」，選項是「Cancel」和「Add Back」；同名的前成員不只一位時，問的是最近被移出的那一位。按「Add Back」才照 SHARING-195.3 同意，這次同意把提示框問的那一位前成員加回來，不新增成員（SHARING-196.2）：申請的手機加入之後就是他（SHARING-219.2），成員 ID 和名稱都是原本的，他以前的付款和分攤接在同一個人底下。按「Cancel」關閉提示框，不同步也不送請求，申請還在，Android 上按返回鍵或點提示框外面也一樣。退出過或被移除過的人回來時，在名片上找不到自己，只能當新成員申請；由按同意的成員認出是不是同一個人。真的是另一位同名的人時，成員按「Cancel」，請他換個名字再申請：Members 也不讓人新增和前成員同名的成員（GROUPS-34.4）。IF 照 SHARING-195.3 在 transaction 裡再看一次時，提示框問的那一位已經不是前成員——別人先把他加回來了——THEN the mobile app SHALL 不同意，照 SHARING-200.2 說明：這個申請和一位成員同名（SHARING-194.2）。名字和每一位前成員都不同名的申請，照常同意成新成員，不問。按「Approve」時沒有同名的前成員、同意之前的那次同步才帶來一位時，也不問，照新成員同意：群組裡這時有一位成員和一位前成員同名，和兩支手機各自新增同名的成員時一樣，合併成員不在這裡。

#### Scenario: 回來的人

- **WHEN** Casey 的手機退出了 Brisbane，Casey 是前成員；它用新的邀請申請當新成員，名字是「 casey 」；Taylor 的手機點那一列，按「Approve」
- **THEN** 跳出標題「Add Casey Back?」、內容「Casey was in this group before. Adding them back reconnects their past payments and shares.」的提示框，選項是「Cancel」和「Add Back」；API 還沒有收到 Brisbane 的下載、快照或同意的請求

#### Scenario: 按 Add Back

- **WHEN** 在這個提示框按「Add Back」，API 回答同意好了
- **THEN** Members 列出「Casey」和「Joined」，他的成員 ID 和退出之前一樣，名稱是「Casey」；Brisbane 沒有第二位 Casey；他以前付的 Dinner 仍是「Paid by Casey」

#### Scenario: 按 Cancel

- **WHEN** 在這個提示框按「Cancel」
- **THEN** API 沒有收到任何請求；申請還在，再點那一列，選單照常打開

#### Scenario: 同名的前成員不只一位

- **WHEN** 移除 Blake 之後，把 Casey 改名為「BLAKE」再移除他；一支手機申請當新成員，名字是「blake」；按「Approve」，再按「Add Back」
- **THEN** 提示框的標題是「Add BLAKE Back?」；加回來的是原本的 Casey，名稱是「BLAKE」；原本的 Blake 仍是前成員

#### Scenario: 名字不同

- **WHEN** 申請的名字是「Casey L」；按「Approve」
- **THEN** 沒有跳出提示框；同意好了之後 Brisbane 多了一位成員「Casey L」，Casey 仍是前成員

#### Scenario: 別人先把他加回來了

- **WHEN** 提示框開著時，別支手機在 Members 把 Casey 加回來並上傳；在提示框按「Add Back」
- **THEN** 跳出「Unable to Approve」，訊息是「This group already has a member named Casey. This request can't be approved.」；API 沒有收到同意的請求

### Requirement: SHARING-289.6 被同意之後，匯入的快照取代這支手機上的副本

WHEN 加入時匯入快照（SHARING-217.2 到 SHARING-219.2），而本機資料有群組 ID 和快照的群組 ID 相同的群組，它是唯讀副本，或不是共同帳本，也是這個申請記著的那個副本（SHARING-226.4），the mobile app SHALL 在匯入的同一個 SQLite transaction 裡，先刪掉那個群組和本機資料替它存著的每一樣東西，和刪除唯讀副本時刪的一樣（groups 的 GROUPS-158.1），那個群組是唯讀副本時只留下它的還款（ledger 的 LEDGER-354.4），再匯入快照、刪掉申請（SHARING-219.2）；其中一個存不進去就都不留下，副本和申請都還在，加入沒有做完（SHARING-221.1）。匯入之後和原本沒有這個群組的手機一樣（SYNC-125.4）：它是共同帳本，不是唯讀副本，沒有封存，排在這支手機的群組的最後，內容是快照的；副本裡沒送出的變更、只在那一份裡改過的東西都不在了，使用者送出申請之前確認過（SHARING-226.4）。除了上面留下的還款，副本裡還沒送出的店家（sync 的 SYNC-411.1）也例外，唯讀副本和這支手機自己的一份都一樣。副本裡一筆支出留著時間戳記，或沒有留著、存著店家而它在副本裡的紀錄沒有店家這個單位，而快照裡有同一個支出 ID 的支出時，匯入之後那筆支出存著的店家仍是副本裡的，連同地址和位置，副本裡拿掉了店家、只留著時間戳記的仍沒有店家，留著的時間戳記也和副本裡一樣；快照裡這筆支出的店家這個單位照常存進紀錄。這支手機自己的一份沒有紀錄，它每筆支出的店家都算。加入之後的同步（SHARING-219.2）照 SYNC-411.1 處理它們：留著時間戳記的和快照帶來的店家比先後，比較晚的留下，留下的是它時寫成事件，拿掉店家的也一樣；沒有留著的，快照裡這筆支出有店家這個單位時換成那個值，沒有時用新的時間戳記寫成事件。快照裡沒有的支出，它的店家和留著的時間戳記也不在了。這些店家沒有送出過，別支手機都沒有，所以保留它們不必先問使用者。副本裡其他的店家和支出的其他欄位一樣，匯入之後是快照的（SYNC-125.4）：唯讀副本裡和它的紀錄相同的店家，別支手機都有；寫進事件而沒送出的店家，是使用者確認過會不見的變更。在那之前副本都不變：申請還在等、被拒絕（SHARING-213.1）、邀請不再有效（SHARING-214.1）、申請被取消（SHARING-142.1）或加入沒有做完時，副本都和送出申請之前一樣，唯讀副本仍是唯讀副本。這樣副本不會先不見、加入卻沒成功，兩邊都沒有。回應指的是這支手機上申請沒有記著的副本或群組時，加入在存下鑰匙之前就停下（SHARING-217.2），那個群組不變。

#### Scenario: 唯讀副本

- **WHEN** Casey 的手機被移出 Brisbane，它的唯讀副本有兩個待上傳的事件；之後 Taylor 的手機新增了 Lunch；Casey 的手機用新的邀請申請，Taylor 的手機按「Approve」和「Add Back」；Casey 的手機得知結果
- **THEN** Casey 的手機上 Brisbane 是共同帳本，不是唯讀副本，畫面沒有橫幅，有「Add expense」；它有 Lunch；那兩個待上傳的事件不在了，沒有上傳；你是 Casey，成員 ID 和原本一樣；之後在 Brisbane 新增的支出照常上傳

#### Scenario: 副本裡還沒送出的店家

- **WHEN** Casey 的手機被移出 Brisbane，它的唯讀副本裡 Dinner 有只記在這支手機上的店家 Starbucks Taipei 101，留著的時間戳記是 `T-60000/3/phone-c`，Lunch 拿掉了店家、只留著 `T-60000/4/phone-c`；它重新申請、被同意，快照裡有同一個 ID 的 Dinner 和 Lunch，Dinner 的標題被別支手機改成「Supper」，兩筆都沒有店家這個單位
- **THEN** 送出申請時沒有跳出提示框；Brisbane 是共同帳本；Supper 的店家仍是 Starbucks Taipei 101，地址和位置都不變，Lunch 仍沒有店家；加入之後的同步（SHARING-219.2）寫出兩個待上傳的事件，都只帶店家：Supper 的值是 Starbucks Taipei 101，Lunch 的值是沒有店家，時間戳記的毫秒和計數是 `T-60000` 和 3、`T-60000` 和 4，裝置是這支手機在 Brisbane 的裝置 ID

#### Scenario: 副本裡同步過的店家

- **WHEN** Casey 的手機上 Brisbane 的 Dinner 的店家是 Starbucks Taipei 101，它的紀錄的店家這個單位也是；之後它被移出 Brisbane，別支手機把 Dinner 的店家換成 Night market stall；Casey 的手機重新申請、被同意
- **THEN** Casey 的手機上 Dinner 的店家是 Night market stall，沒有 Starbucks Taipei 101 的地址和位置

#### Scenario: 這支手機自己的一份裡的店家

- **WHEN** 這支手機有不是共同帳本的 Brisbane，群組 ID 和共同帳本 Brisbane 一樣，裡面的 Dinner 有店家 Starbucks Taipei 101；它確認之後送出申請，被同意，快照裡有同一個 ID 的 Dinner，沒有店家這個單位
- **THEN** Dinner 的店家仍是 Starbucks Taipei 101，連同地址和位置；加入之後的同步用新的時間戳記把它寫成待上傳的事件

#### Scenario: 這支手機自己的一份裡的店家，快照也有店家

- **WHEN** 同上，但快照裡的 Dinner 的店家這個單位是 Night market stall
- **THEN** 加入之後的同步沒有替它寫事件；Dinner 的店家是 Night market stall，沒有 Starbucks Taipei 101 的地址和位置

#### Scenario: 這支手機自己的一份

- **WHEN** 這支手機有不是共同帳本的 Brisbane，群組 ID 和共同帳本 Brisbane 一樣，裡面有只在這支手機上的支出 Snack；它申請當沒有手機的 Blake，確認之後送出，被同意
- **THEN** Brisbane 是共同帳本，內容是快照的，沒有 Snack；個人的支出和別的群組都不變

#### Scenario: 被同意之前

- **WHEN** 有副本的手機送出申請之後，申請還在等；或被拒絕；或邀請被撤回
- **THEN** 副本的群組、成員、分類和支出都和送出申請之前完全一樣；唯讀副本仍是唯讀副本，待上傳的事件一個都不少

#### Scenario: 封存的副本

- **WHEN** 唯讀副本 Brisbane 是封存的；這支手機重新加入
- **THEN** Brisbane 不在 Archived Groups，在 Groups 根畫面的最後

#### Scenario: 存不進去

- **WHEN** 匯入快照時資料庫寫不進去；之後可以寫了，再問一次結果
- **THEN** 第一次之後副本和申請都還在，申請是同意了還沒加入好；第二次之後 Brisbane 是共同帳本，申請不在了

### Requirement: SHARING-300.1 成員手機同意接手：同一個請求裡移除舊手機、加入新手機、換鑰匙

WHEN 成員手機送接手的請求，而它沒有被 SHARING-301.1 到 SHARING-304.1 拒絕，the API SHALL 在同一個 transaction 裡做完這幾件事，不會只做一部分：把請求帶的事件照上傳存下（SYNC-50.1、SYNC-51.1），上傳的裝置是這支成員手機，鑰匙世代是 `epoch`，收到時間是這時 API 的時間；讓 `remove` 列出的每支手機不再是這個群組的成員手機，和換鑰匙的請求移除它時一樣（SHARING-250.1）：它在這個群組的進度、它是不是在等快照（SYNC-162.1）、給它的快照、給它的鑰匙的 box 和它的交接都不再存著，之後回傳的一頁不把它列進要快照的成員手機，並記下它是被接手的手機（SHARING-305.1）；把群組現在的鑰匙世代換成 `epoch`；替 `boxes` 的每一項存下一個鑰匙的 box，也就是收件的裝置 ID、`epoch`、請求的 `senderKey` 和那個 box；把申請的手機記成這個群組的成員手機，它的進度是那份快照涵蓋的序號和這時 API 的時間（SYNC-58.1）；記下交接（SHARING-173.2），鑰匙世代是 `epoch`，box 是請求的 `box`；不再存著那個申請。它回答接手好了，回應帶著申請的裝置 ID、`epoch` 和請求裡每個事件的序號。所以沒有哪一刻被移除的手機和申請的手機同時是成員手機，也沒有哪一刻被移除的手機還能上傳和下載、申請的手機卻還不是成員手機；被移除的手機知道的那把鑰匙，不會再加密任何新的事件。API 不知道這些手機各代表誰：它只看到一個請求移除了幾支成員手機、加入了一支。群組的每一支成員手機都可以送，被同意而加入的也可以。API 不撤回群組的邀請，也不動別的申請：邀請由手機撤回（SHARING-284.1）。

#### Scenario: Casey 接手 Dana

- **WHEN** Taylor 的手機在 T+1,000 送「Casey 接手 Dana」
- **THEN** API 回 200，回應是 `{"deviceId":"7c9e6679-7425-40de-944b-e07fc1f90ae7","epoch":2,"events":[{"id":"<E 的事件 ID>","sequence":1}]}`；Brisbane 的成員手機是 Taylor 的手機和 Casey 的手機，鑰匙世代是 2；資料庫裡找不到申請 P，列出申請是沒有申請的一頁

#### Scenario: 新手機成了成員手機

- **WHEN** 接著 Casey 的手機問代號 A 的結果，問 Brisbane 有沒有給它的快照，再從 cursor 0 下載 Brisbane 的事件
- **THEN** 問結果得到 `{"state":"approved","groupId":"9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8","deviceId":"0f8fad5b-d9cb-469f-a165-70867728950e","senderKey":"<K 的十六進位>","epoch":2,"box":"<B 的十六進位>"}`；問到 S；下載得到 E，它的序號是 1，上傳的裝置 ID 是 Taylor 的手機的，鑰匙世代是 2，收到時間是 T+1,000

#### Scenario: 舊手機立刻失去存取權

- **WHEN** 接著 Dana 的手機上傳一個新事件，再從 cursor 0 下載 Brisbane 的事件
- **THEN** 兩個請求都被拒絕，原因是不是成員（403）；Brisbane 仍只有 E 一個事件

#### Scenario: 之後上傳要用新的鑰匙世代

- **WHEN** 接著 Taylor 的手機用鑰匙世代 1 上傳一個新事件，再用鑰匙世代 2 上傳它
- **THEN** 前一次被拒絕，原因是鑰匙世代，回應說群組現在的鑰匙世代是 2；後一次存下，序號是 2

#### Scenario: 留下來的手機拿得到新的鑰匙

- **WHEN** Taylor 的手機送 `GET /groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8/keys?after=1`；Casey 的手機送同樣的請求
- **THEN** Taylor 的手機得到 `{"keys":[{"epoch":2,"senderKey":"<K 的十六進位>","box":"<BT 的十六進位>"}],"more":false}`；Casey 的手機得到沒有 box 的一頁：它的鑰匙在交接的 box 裡

#### Scenario: 進度是快照涵蓋的序號

- **WHEN** Brisbane 有三個事件，S 涵蓋的序號是 2，Taylor 的手機用 cursor 3 送「Casey 接手 Dana」
- **THEN** 接手好了，E 的序號是 4；資料庫裡 Casey 的手機在 Brisbane 的進度是 cursor 2 和這時 API 的時間

#### Scenario: 一次移除兩支

- **WHEN** 另一支手機也是 Brisbane 的成員手機；Taylor 的手機送接手的請求，`remove` 是 Dana 的手機和那一支，`boxes` 只有給 Taylor 的手機的 BT
- **THEN** 接手好了；Brisbane 的成員手機是 Taylor 的手機和 Casey 的手機

#### Scenario: 有 20 支成員手機的群組

- **WHEN** Brisbane 有 20 支成員手機，Dana 的手機是其中一支；Taylor 的手機送接手的請求，`remove` 是 Dana 的手機，`boxes` 是給其餘 19 支的
- **THEN** 接手好了，不是成員手機滿了；Brisbane 仍有 20 支成員手機，Casey 的手機是其中一支

#### Scenario: 被移除的手機留下的東西

- **WHEN** API 存著給 Dana 的手機的完整快照和一次更早的換鑰匙留給它的 box，它也在等快照；Taylor 的手機送接手 Dana 的請求，之後下載
- **THEN** 資料庫裡找不到那份快照任何一塊的內容和那個 box，不論是原始的 bytes、十六進位還是 Base64；那一頁的 `x-snapshot-needed-by` 沒有 Dana 的手機的裝置 ID

#### Scenario: 邀請和別的申請還在

- **WHEN** 別的手機在代號 A 也送出了申請 Q；Taylor 的手機送「Casey 接手 Dana」
- **THEN** 讀代號 A 仍得到名片，列出申請仍得到 Q

#### Scenario: 被同意而加入的手機同意接手

- **WHEN** 「Casey 接手 Dana」之後，別的手機在代號 A 送出申請 Q；Casey 的手機替它上傳完整的快照，送接手的請求，`cursor` 是 1，`epoch` 是 3，`remove` 是 Taylor 的手機，`boxes` 只有給 Casey 的手機的
- **THEN** 接手好了；Taylor 的手機不是成員手機，鑰匙世代是 3

### Requirement: SHARING-301.1 接手的請求要點名要移除的手機和每一支留下來的成員手機

IF 接手的請求的 `remove` 有一項不是這個群組的成員手機，或是送請求的這支手機自己；或 `boxes` 的裝置 ID 不是剛好這個群組的成員手機去掉 `remove` 列出的那些，送請求的手機自己也在裡面，不多也不少，THEN the API SHALL 拒絕，原因是成員手機不一樣，回應帶著這個群組現在每一支成員手機的裝置 ID，由小到大（字元逐一比較，SHARING-251.1 的同一個拒絕）；什麼都不改，申請還在。申請的手機這時還不是成員手機，所以它不在 `boxes` 裡，也不能在 `remove` 裡：它的群組鑰匙在 `box` 裡。

#### Scenario: 少了一支留下來的手機的 box

- **WHEN** 另一支手機 X 也是 Brisbane 的成員手機；Taylor 的手機送「Casey 接手 Dana」，`boxes` 只有 BT
- **THEN** 被拒絕，原因是成員手機不一樣（409），回應是 `{"error":"devices","devices":[…]}`，依裝置 ID 由小到大列出 Taylor 的手機、Dana 的手機和 X，沒有 Casey 的手機；Dana 的手機仍是成員手機，Casey 的手機不是，鑰匙世代仍是 1，E 沒有存下，申請 P 還在

#### Scenario: 沒有給自己的 box

- **WHEN** 另一支手機 X 也是 Brisbane 的成員手機；Taylor 的手機送「Casey 接手 Dana」，`boxes` 只有給 X 的
- **THEN** 被拒絕，原因是成員手機不一樣

#### Scenario: 給了申請的手機 box

- **WHEN** Taylor 的手機送「Casey 接手 Dana」，`boxes` 除了 BT，另外有給 Casey 的手機的
- **THEN** 被拒絕，原因是成員手機不一樣，回應的 `devices` 是 Taylor 的手機和 Dana 的手機

#### Scenario: remove 列了不是成員手機的手機、申請的手機，或自己

- **WHEN** `remove` 是一支註冊過、不是成員手機的手機，或 API 沒見過的 `ffffffff-ffff-4fff-bfff-ffffffffffff`，`boxes` 是給 Taylor 的手機和 Dana 的手機的；或 `remove` 是 Casey 的手機，`boxes` 是給 Taylor 的手機和 Dana 的手機的；或 `remove` 是 Taylor 的手機自己，`boxes` 只有給 Dana 的手機的
- **THEN** 都被拒絕，原因是成員手機不一樣；Brisbane 的兩支成員手機都還在，申請 P 還在

### Requirement: SHARING-302.1 接手的請求照同意和換鑰匙的請求一樣檢查

IF 接手的請求有下面任何一種情況，THEN the API SHALL 拒絕，原因是那一種的，什麼都不改（SHARING-304.1）：群組的成員手機、鑰匙世代、事件和申請都和這個請求到之前一樣。路徑裡的那支手機在這個群組沒有申請，或請求帶的 `request` 不是那個申請現在的內容的 SHA-256：沒有這個申請（SHARING-174.1）。`cursor` 比群組最新的序號小：沒有跟上（SHARING-176.1）。群組需要換鑰匙：需要換鑰匙，回應帶著群組現在的成員手機（SHARING-256.1），留下來的成員手機先替它換過（SHARING-275.1），才收接手。`epoch` 不是群組現在的鑰匙世代加 1：鑰匙世代，回應帶著群組現在的鑰匙世代（SHARING-252.1）。`snapshotId` 不是這個群組替申請的那支手機存著的完整快照的快照 ID，或那份快照涵蓋的序號比群組清到的序號小：沒有快照（SHARING-177.1）。請求帶的事件存下之後，群組存著的事件的大小會超過上限：群組滿了（SYNC-56.1）。接手不看群組有幾支成員手機（SHARING-178.1）：它至少移除一支，成員手機不會變多。

#### Scenario: 沒有這個申請

- **WHEN** Taylor 的手機拒絕 Casey 之後送「Casey 接手 Dana」；或 Casey 的手機在代號 A 再送申請 Q 之後，Taylor 的手機仍用 P 的 SHA-256 送；或 Taylor 的手機撤回了代號 A 之後送
- **THEN** 都被拒絕，原因是沒有這個申請（404），回應是 `{"error":"no-request"}`；Dana 的手機仍是成員手機，鑰匙世代仍是 1

#### Scenario: 沒有跟上

- **WHEN** Brisbane 有三個事件，S 涵蓋的序號是 2；Taylor 的手機用 cursor 2 送「Casey 接手 Dana」，再用 cursor 3 送
- **THEN** 前一次被拒絕，原因是沒有跟上（409），回應是 `{"error":"behind"}`，申請 P 還在，Dana 的手機仍是成員手機；後一次接手好了

#### Scenario: 群組需要換鑰匙

- **WHEN** 另一支手機 X 也是 Brisbane 的成員手機；X 退出之後，Taylor 的手機送「Casey 接手 Dana」
- **THEN** 被拒絕，原因是需要換鑰匙（409），回應的 `devices` 是 Taylor 的手機和 Dana 的手機；申請 P 還在，Casey 的手機不是成員手機

#### Scenario: 鑰匙世代不是下一個

- **WHEN** Taylor 的手機送「Casey 接手 Dana」，`epoch` 是 3
- **THEN** 被拒絕，原因是鑰匙世代（409），回應是 `{"error":"epoch","epoch":1}`；Dana 的手機仍是成員手機

#### Scenario: 沒有快照

- **WHEN** S 沒有上傳過；或接手帶的快照 ID 是 Taylor 的手機給別支手機的完整快照的；Taylor 的手機送「Casey 接手 Dana」
- **THEN** 都被拒絕，原因是沒有快照（404），回應是 `{"error":"no-snapshot"}`；申請 P 還在，Dana 的手機仍是成員手機

#### Scenario: 群組滿了

- **WHEN** Brisbane 存著的事件的大小離上限只剩 199 bytes，S 涵蓋群組最新的序號；Taylor 的手機用群組最新的序號當 `cursor`，帶著 200 bytes 的 E 送「Casey 接手 Dana」
- **THEN** 被拒絕，原因是群組滿了（413）；申請 P 還在，Dana 的手機仍是成員手機

### Requirement: SHARING-303.1 接手的請求寫得不對

IF 接手的請求寫得不對，THEN the API SHALL 拒絕，原因是內容不對：群組 ID 或路徑裡的裝置 ID 不是小寫的第 4 版 UUID；網址帶了查詢；內容不是剛好有 `request`、`cursor`、`snapshotId`、`senderKey`、`epoch`、`box`、`remove`、`boxes` 和 `events` 九個欄位的 JSON 物件；`request` 或 `senderKey` 不是 32 bytes 的小寫十六進位寫法；`cursor` 不是 0 到 9,007,199,254,740,991 之間的整數；`snapshotId` 不是小寫的第 4 版 UUID；`epoch` 不是 2 到 9,007,199,254,740,991 之間的整數；`box` 不是 41 到 65,536 bytes 的小寫十六進位寫法；`remove` 不是 1 到 19 個不重複的小寫第 4 版 UUID 的陣列；`boxes` 不是 1 到 19 項的陣列、每一項剛好有 `deviceId` 和 `box` 兩個欄位，`deviceId` 不是小寫的第 4 版 UUID 或在 `boxes` 裡重複，`box` 不是 41 到 1,024 bytes 的小寫十六進位寫法；同一個裝置 ID 同時在 `remove` 和 `boxes` 裡；`events` 不合上傳的事件的規定（SYNC-53.1：1 到 100 個，各有不重複的事件 ID 和 41 到 65,536 bytes 的內容）；或 `cursor` 比群組最新的序號大。

#### Scenario: 路徑和查詢

- **WHEN** Taylor 的手機送「Casey 接手 Dana」時，群組 ID 是大寫的 `9B2F6C1E-8D47-4F3A-B1C5-2E7D90A4F6B8` 或 `brisbane`；路徑裡的裝置 ID 是 `casey` 或大寫的 `7C9E6679-7425-40DE-944B-E07FC1F90AE7`；或網址後面帶 `?x=1`
- **THEN** 都被拒絕，原因是內容不對（400）；申請 P 還在，Dana 的手機仍是成員手機

#### Scenario: 接手的內容

- **WHEN** 「Casey 接手 Dana」的內容是：0 bytes、`{}`、一個陣列、不是 JSON 的文字；少了九個欄位裡的任何一個；多帶 `"name":"Casey"`；`request` 是 63 或 65 個字元、大寫的十六進位，或數字；`senderKey` 是 31 bytes；`cursor` 是 -1、1.5 或文字 `0`；`snapshotId` 是 `snapshot`；`epoch` 是 0、1、1.5 或文字 `2`；`box` 是 40 bytes 或 65,537 bytes；`remove` 不是陣列、是空的陣列、有 20 項、有重複的兩項，或有一項是 `dana`；`boxes` 是空的陣列、有 20 項、有兩項的 `deviceId` 相同、有一項多帶 `"epoch":2`、有一項的 `box` 是 40 bytes 或 1,025 bytes；Dana 的手機同時在 `remove` 和 `boxes` 裡；`events` 是空的陣列、101 個事件、兩個事件 ID 相同的事件，或一個內容是 40 bytes 的事件
- **THEN** 都被拒絕，原因是內容不對；申請 P 還在，Dana 的手機仍是成員手機，鑰匙世代仍是 1，資料庫裡找不到「Casey」

#### Scenario: box 最小和最大

- **WHEN** 另一支手機 X 也是 Brisbane 的成員手機；Taylor 的手機送「Casey 接手 Dana」，`box` 是 65,536 bytes，`boxes` 是給 Taylor 的手機的 41 bytes 和給 X 的 1,024 bytes
- **THEN** 接手好了

#### Scenario: cursor 比群組最新的序號大

- **WHEN** Brisbane 有三個事件，Taylor 的手機用 cursor 4 送「Casey 接手 Dana」
- **THEN** 被拒絕，原因是內容不對，不是沒有跟上

### Requirement: SHARING-304.1 接手的請求有不只一個問題時的原因

IF 接手的請求有不只一個會讓它被拒絕的問題，THEN the API SHALL 回報這個順序裡最前面的原因：對簽名的請求的檢查（SHARING-31.2）；寫法上的內容不對，也就是 SHARING-303.1 裡除了 `cursor` 的大小以外的每一項；不是成員，也就是打的群組沒有把這支手機記成成員手機，或沒有這個群組，兩種情況的回應一模一樣（SHARING-180.1）；`cursor` 比群組最新的序號大的內容不對；沒有這個申請；沒有跟上；需要換鑰匙；成員手機不一樣（SHARING-301.1）；鑰匙世代；沒有快照；群組滿了。被對簽名的請求的檢查以外的原因拒絕的請求，已經通過那些檢查：它算進這支裝置的請求數（SHARING-37.1），原樣再送一次是重送（SHARING-36.1）；除此之外，每個群組、它的成員手機、鑰匙世代、事件、快照、box、邀請、申請、交接和被接手的手機的紀錄都和收到它之前一樣。

#### Scenario: 沒簽名或沒註冊

- **WHEN** 「Casey 接手 Dana」沒帶簽名的四個欄位，或由還沒註冊的手機簽名
- **THEN** 兩個請求都被拒絕，原因是簽名，資料庫不變

#### Scenario: 寫法先於是不是成員

- **WHEN** 一支註冊過、不是成員手機的手機對 Brisbane 送內容是 `{}` 的接手的請求
- **THEN** 被拒絕，原因是內容不對

#### Scenario: 是不是成員先於其他

- **WHEN** 一支註冊過、不是成員手機的手機，對 Brisbane 和還沒有建立的 Tokyo 各送「Casey 接手 Dana」，`epoch` 是 9；Casey 的手機自己送「Casey 接手 Dana」
- **THEN** 三個請求都被拒絕，原因是不是成員（403），兩個群組得到的回應一模一樣；申請 P 還在

#### Scenario: cursor 太大先於沒有這個申請

- **WHEN** Brisbane 有三個事件；Taylor 的手機拒絕 Casey 之後，用 cursor 4 送「Casey 接手 Dana」
- **THEN** 被拒絕，原因是內容不對，不是沒有這個申請

#### Scenario: 之後依序是沒有這個申請、沒有跟上、需要換鑰匙、成員手機不一樣

- **WHEN** Brisbane 有三個事件，另一支手機 X 也是成員手機，X 退出了，所以群組需要換鑰匙；Casey 的手機在代號 A 再送了申請 Q。Taylor 的手機送接手 Casey 的請求，`request` 是 P 的 SHA-256，`cursor` 是 2，`epoch` 是 9，`remove` 是 Dana 的手機，`boxes` 只有給 X 的，快照 ID 是沒有上傳過的；把 `request` 改成 Q 的 SHA-256 再送；再把 `cursor` 改成 3 再送；Taylor 的手機替群組換了鑰匙、群組最新的序號是 4 之後，把 `cursor` 改成 4 再送
- **THEN** 四次的原因依序是沒有這個申請、沒有跟上、需要換鑰匙、成員手機不一樣

#### Scenario: 之後依序是鑰匙世代、沒有快照、群組滿了

- **WHEN** Brisbane 存著的事件的大小離上限只剩 199 bytes，群組最新的序號是 n。Taylor 的手機用 cursor n 送「Casey 接手 Dana」，`epoch` 是 3、快照 ID 是沒有上傳過的、`events` 是 200 bytes 的 E；把 `epoch` 改成 2 再送；再把快照 ID 改成涵蓋序號 n 的完整快照的再送
- **THEN** 三次的原因依序是鑰匙世代、沒有快照、群組滿了；Dana 的手機仍是成員手機，鑰匙世代仍是 1

#### Scenario: 被拒絕的請求用掉了 nonce

- **WHEN** Taylor 的手機送「Casey 接手 Dana」，`epoch` 是 3，被拒絕，原因是鑰匙世代；同一個請求原樣再送一次
- **THEN** 第二次被拒絕，原因是重送

### Requirement: SHARING-305.1 被接手的手機對這個群組的請求都被拒絕，回應說它被接手了

WHEN 接手的請求移除了一支手機（SHARING-300.1），the API SHALL 從那個 transaction 起拒絕它對這個群組的每個請求，原因是不是成員，狀態碼和內容和從來不是成員手機的手機得到的一模一樣（SHARING-257.1）：上傳、下載、快照的三個請求、建立和撤回邀請、列出、同意和拒絕申請、接手、換鑰匙、拿鑰匙、列出成員手機（sync 的 SYNC-310.1）和退出；並記著它是這個群組被接手的手機：它的上傳和下載（sync 的 SYNC-49.3）這樣被拒絕時，回應另外帶著標頭 `x-replaced`，值是 `takeover`，手機就是從同步的這兩種請求得知自己不再是成員的（sync 的 SYNC-300.1、SYNC-330.2）；它別的請求被這樣拒絕時不帶這個標頭，退出也一樣，回應和別的不是成員手機的手機得到的一模一樣（SHARING-85.1、SHARING-180.1、SHARING-262.1、sync 的 SYNC-110.1）。所以只有它自己，從它本來就知道的群組，多知道一件事：那個群組還在，而它是被接手的；群組被刪除之後標頭不再出現。API 記到這兩件事之一發生為止：那支手機又成為這個群組的成員手機（SHARING-173.2、SHARING-300.1），或這個群組被刪除（SHARING-255.1）；清除不因為過了多久而刪它（sync 的 SYNC-141.6）。被換鑰匙的請求移除的手機（SHARING-250.1）、退出的手機（SHARING-254.1）和從來不是成員手機的手機，得到的回應都不帶這個標頭，上傳和下載也一樣；被接手的手機對別的群組的請求、和不是因為「不是成員」而得到的回應也不帶。它的裝置身分、它在別的群組的成員手機資格都不變；它仍可以讀邀請、送申請，被同意或接手別人之後又是這個群組的成員手機。

#### Scenario: 被接手之後上傳和下載

- **WHEN** 「Casey 接手 Dana」之後，Dana 的手機對 Brisbane 上傳一個事件，再從 cursor 0 下載；一支註冊過、從來不是成員手機的手機送同樣的兩個請求
- **THEN** 四個請求都被拒絕，原因是不是成員（403），內容都是 `{"error":"not-a-member"}`；Dana 的手機得到的兩個回應有標頭 `x-replaced: takeover`，另一支手機得到的沒有這個標頭

#### Scenario: 每個請求

- **WHEN** 「Casey 接手 Dana」之後，Dana 的手機對 Brisbane 送：上傳、下載、問有沒有快照、上傳一塊快照、下載一塊快照、建立邀請、撤回邀請、列出申請、同意、拒絕、接手、換鑰匙、拿鑰匙和退出
- **THEN** 十四個請求都被拒絕，原因是不是成員（403），內容都是 `{"error":"not-a-member"}`；上傳和下載的回應有 `x-replaced: takeover`，其餘十二個沒有這個標頭，退出也沒有；資料庫除了這些請求的紀錄都不變

#### Scenario: 被移除和退出的手機沒有這個標頭

- **WHEN** 另外兩支手機 X 和 Y 也是 Brisbane 的成員手機；Taylor 的手機用換鑰匙的請求移除 X，Y 退出；X 和 Y 各從 cursor 0 下載 Brisbane
- **THEN** 兩個都被拒絕，原因是不是成員，回應都沒有 `x-replaced`

#### Scenario: 別的群組和別的回應

- **WHEN** Dana 的手機也是 Tokyo 的成員手機；「Casey 接手 Dana」之後，它在 Tokyo 上傳一個事件，對還沒有建立的群組下載，再對 Brisbane 送一個寫得不對的下載（`after=abc`）
- **THEN** Tokyo 的事件存下；另外兩個回應分別是不是成員和內容不對，都沒有 `x-replaced`

#### Scenario: 一年之後

- **WHEN** 「Casey 接手 Dana」在 T；在 T+365D 清除；之後 Dana 的手機從 cursor 0 下載 Brisbane
- **THEN** 被拒絕，原因是不是成員，回應仍有 `x-replaced: takeover`

#### Scenario: 又成為成員手機之後

- **WHEN** 「Casey 接手 Dana」之後，Dana 的手機在代號 A 送出申請，Taylor 的手機替它上傳完整的快照並同意它；之後 Taylor 的手機用換鑰匙的請求移除 Dana 的手機，Dana 的手機從 cursor 0 下載 Brisbane
- **THEN** 被拒絕，原因是不是成員，回應沒有 `x-replaced`：它這一次是被移除的

#### Scenario: 接手回來

- **WHEN** 「Casey 接手 Dana」之後，Dana 的手機在代號 A 送出申請，Taylor 的手機替它上傳完整的快照，送接手的請求，`remove` 是 Casey 的手機；之後 Casey 的手機和 Dana 的手機各從 cursor 0 下載 Brisbane
- **THEN** Casey 的手機被拒絕，原因是不是成員，回應有 `x-replaced: takeover`；Dana 的手機得到一頁

#### Scenario: 接手回來之後又被移除

- **WHEN** 接著 Taylor 的手機用換鑰匙的請求移除 Dana 的手機，Dana 的手機從 cursor 0 下載 Brisbane
- **THEN** 被拒絕，原因是不是成員，回應沒有 `x-replaced`：API 在它接手回來時就不再記著它被接手過；Casey 的手機再下載，回應仍有 `x-replaced: takeover`

#### Scenario: 群組刪除之後

- **WHEN** 「Casey 接手 Dana」之後，Casey 的手機和 Taylor 的手機依序退出，Brisbane 被刪除；Dana 的手機從 cursor 0 下載 Brisbane。之後另一支手機用同一個群組 ID 建立群組，Dana 的手機再下載
- **THEN** 兩次都被拒絕，原因是不是成員，回應都沒有 `x-replaced`

### Requirement: SHARING-306.1 關於接手，API 只多存被接手的手機是哪一支

The API SHALL 關於一次接手只存 SHARING-300.1 說的東西：請求帶的事件、群組現在的成員手機和鑰匙世代、新的成員手機的進度、交接的代號、兩個裝置 ID、交出方的 box 公開金鑰、鑰匙世代和 box（SHARING-186.1），每個鑰匙的 box 的收件裝置 ID、鑰匙世代、交出方的 box 公開金鑰和 box（SHARING-263.1），和每支被接手的手機的群組 ID 和裝置 ID；請求帶的申請內容的 SHA-256、同意了的申請的內容、被拒絕的接手帶的 box、公開金鑰和事件，和請求的其他標頭都不存；被移除的手機的進度、給它的快照、box 和交接都不留。被接手的手機的紀錄不說它是被哪一支手機接手的，也不說什麼時候。新的群組鑰匙、算 salt 用的值和邀請的字串都不在任何請求裡，所以 API 打不開任何一個 box；哪支手機代表哪位成員，只寫在加密的事件裡。

#### Scenario: 接手之後的資料庫

- **WHEN** Taylor 的手機送「Casey 接手 Dana」，請求帶著 `User-Agent: TaylorsPhone/1.0` 和 `X-Member-Name: Dana-Kim`
- **THEN** 資料庫裡找得到 B、BT 和 E 的內容，各剛好一份，也找得到 K；找不到申請 P、P 的 SHA-256、`TaylorsPhone` 和 `Dana-Kim`

#### Scenario: 被接手的手機的紀錄

- **WHEN** Dana 的手機從 cursor 0 下載過 Brisbane；Taylor 的手機送「Casey 接手 Dana」
- **THEN** 資料庫裡同時帶著 Brisbane 的群組 ID 和 Dana 的手機的裝置 ID 的只有一列，那一列裡沒有 Casey 的手機和 Taylor 的手機的裝置 ID

#### Scenario: 被拒絕的接手

- **WHEN** Taylor 的手機送「Casey 接手 Dana」，`epoch` 是 3；或 `boxes` 另外有給 Casey 的手機的
- **THEN** 資料庫裡找不到這兩個請求帶的 box、公開金鑰和事件的內容，不論是原始的 bytes、十六進位還是 Base64；沒有被接手的手機的紀錄

### Requirement: SHARING-307.1 同樣的路徑配上別的方法，不是接手的請求

IF 簽名的請求打 `/groups/<群組 ID>/requests/<裝置 ID>/takeover` 而方法不是 `POST`，THEN the API SHALL 把它當成路徑沒有路由的請求，回答找不到，不改任何申請和成員手機。`HEAD` 也一樣。

#### Scenario: 別的方法

- **WHEN** Taylor 的手機對 `/groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8/requests/7c9e6679-7425-40de-944b-e07fc1f90ae7/takeover` 送 `GET`、`HEAD`、`DELETE` 和帶著接手的內容的 `PUT`
- **THEN** 四個請求都得到找不到（404），不是任何一種拒絕；申請 P 還在，Dana 的手機仍是成員手機，Casey 的手機不是

### Requirement: SHARING-308.1 同時到的接手和別的請求，結果和一個接一個到的一樣

WHEN 同一個群組的接手的請求，和另一個接手、同意、拒絕、換鑰匙、退出或上傳的請求同時送到，the API SHALL 讓結果和它們一個接一個處理的某一種順序一樣：排在後面的那一個照它到的時候群組的樣子檢查，被拒絕的原因照 SHARING-304.1 的順序，換鑰匙和退出的照 SHARING-262.1 的。所以：兩個接手只有一個成功；另一個，送它的手機被成功的那一個移除了，是不是成員；送它的手機還是成員手機、兩個接手的是同一個申請，是沒有這個申請；兩個接手的是不同的申請、送它的手機還是成員手機，是沒有跟上，因為成功的那一個存下了新事件，群組最新的序號變大了（它帶的事件都是群組已經有的時序號不變，sync 的 SYNC-51.1，這時另一個照後面的原因看）。同一個申請的接手和同意或拒絕只有一個成功；另一個被拒絕，送它的手機被成功的接手移除了是不是成員，否則是沒有這個申請。接手和移除同一支手機的換鑰匙只有一個成功：接手排在前面，換鑰匙被拒絕，送它的手機被接手移除了是不是成員，否則是成員手機不一樣；換鑰匙排在前面，接手被拒絕，送它的手機被移除了是不是成員，否則換鑰匙帶了事件時是沒有跟上，沒有帶事件時（SHARING-261.1）是成員手機不一樣。被接手的手機同時上傳時：上傳排在前面，存下了群組還沒有的事件，接手就被拒絕，原因是沒有跟上；上傳的都是群組已經有的事件時序號不變（sync 的 SYNC-51.1），上傳和接手都成功；接手排在前面，上傳被拒絕，原因是不是成員。被接手的手機同時退出時，不是退出好了、接手被拒絕、原因是需要換鑰匙，就是接手好了、退出被拒絕、原因是不是成員。所以群組裡不會有被接手的手機在接手之後存下的事件，不會有兩支手機都接手了同一支，也不會有成員手機少了它那個鑰匙世代的 box 或交接。

#### Scenario: 兩支成員手機同時讓兩支新手機接手同一支

- **WHEN** 五個群組各有三支成員手機和兩個申請，各有給申請的手機的完整快照；其中兩支成員手機用同一個 cursor 和 `epoch` 2，同時各送一個接手的請求，各接手一個申請，`remove` 都是第三支
- **THEN** 每個群組都剛好一個請求得到接手好了，另一個被拒絕，原因是沒有跟上；每個群組的鑰匙世代是 2，成員手機是原本那兩支和成功的那個申請的手機，被拒絕的那個申請還在，事件只有成功的那個請求帶的

#### Scenario: 同一個申請的接手和同意同時

- **WHEN** 五個群組各有三支成員手機、一個申請和它的完整快照；一支成員手機送接手的請求，`remove` 是第三支，另一支同時送同意的請求
- **THEN** 每個群組都是這兩種之一：接手好了，同意被拒絕，原因是沒有這個申請，第三支不是成員手機，鑰匙世代是 2；或同意好了，接手被拒絕，原因是沒有這個申請，第三支仍是成員手機，鑰匙世代是 1。兩種裡申請的手機都是成員手機，都剛好有一個交接

#### Scenario: 接手和被接手的手機的上傳同時

- **WHEN** 五個群組各有兩支成員手機、一個申請和它的完整快照；一支成員手機送接手的請求，`remove` 是另一支，另一支同時用鑰匙世代 1 上傳一個新事件
- **THEN** 每個群組都是這兩種之一：接手好了，上傳被拒絕，原因是不是成員，群組的事件只有接手帶的；或上傳存下了，接手被拒絕，原因是沒有跟上，另一支仍是成員手機，鑰匙世代仍是 1

#### Scenario: 接手和被接手的手機的退出同時

- **WHEN** 五個群組各有三支成員手機、一個申請和它的完整快照；一支成員手機送接手的請求，`remove` 是第三支，第三支同時退出
- **THEN** 每個群組第三支都不是成員手機；接手得到接手好了、退出被拒絕、原因是不是成員，或退出好了、接手被拒絕、原因是需要換鑰匙，這時申請還在，申請的手機不是成員手機

#### Scenario: 兩支成員手機同時同意同一個要接手的申請

- **WHEN** 五個群組各有三支成員手機、一個申請和它的完整快照；其中兩支成員手機用同一個 cursor、同一份快照和 `epoch` 2，同時各送接手那個申請的請求，`remove` 都是第三支
- **THEN** 每個群組都剛好一個請求得到接手好了，另一個被拒絕，原因是沒有這個申請；鑰匙世代是 2，申請的手機剛好有一個交接，事件只有成功的那個請求帶的

#### Scenario: 被接手的手機同時送接手

- **WHEN** 五個群組各有兩支成員手機和兩個申請，各有給申請的手機的完整快照；兩支成員手機用同一個 cursor 和 `epoch` 2，同時各送一個接手的請求，各接手一個申請，`remove` 都是對方
- **THEN** 每個群組都剛好一個請求得到接手好了，另一個被拒絕，原因是不是成員，回應不帶 `x-replaced`（SHARING-305.1：只有上傳和下載帶）；成員手機是成功的那一支和它接手的申請的手機

#### Scenario: 同一個申請的接手和拒絕同時

- **WHEN** 五個群組各有三支成員手機、一個申請和它的完整快照；一支成員手機送接手的請求，`remove` 是第三支，另一支同時送拒絕那個申請的請求
- **THEN** 每個群組都是這兩種之一：接手好了，拒絕被拒絕，原因是沒有這個申請；或拒絕好了，接手被拒絕，原因是沒有這個申請，第三支仍是成員手機，鑰匙世代是 1，申請的手機不是成員手機

#### Scenario: 接手和換鑰匙同時

- **WHEN** 五個群組各有三支成員手機、一個申請和它的完整快照；一支成員手機送接手的請求，`remove` 是第三支，`epoch` 是 2；另一支同時送換鑰匙的請求，`remove` 也是第三支，`epoch` 是 2
- **THEN** 每個群組的鑰匙世代都是 2，第三支都不是成員手機，都是這兩種之一：接手好了，換鑰匙被拒絕，原因是成員手機不一樣，申請的手機是成員手機；或換鑰匙好了，接手被拒絕，原因是沒有跟上，申請還在，申請的手機不是成員手機

#### Scenario: 接手和不帶事件的換鑰匙同時

- **WHEN** 同上，換鑰匙的請求不帶事件
- **THEN** 每個群組都是這兩種之一：接手好了，換鑰匙被拒絕，原因是成員手機不一樣；或換鑰匙好了，接手被拒絕，原因是成員手機不一樣，回應的 `devices` 是留下來的那兩支，申請還在

#### Scenario: 被接手的手機同時再上傳已經有的事件

- **WHEN** 五個群組各有兩支成員手機、一個申請和它的完整快照，第二支已經上傳過事件 F，序號 1；第一支用 cursor 1 送接手的請求，`remove` 是第二支，第二支同時再上傳 F
- **THEN** 每個群組接手都好了；第二支的上傳不是得到 F 原本的序號 1，就是被拒絕，原因是不是成員；群組的事件是 F 和接手帶的那一個

#### Scenario: 被接手的手機同時同意同一個申請

- **WHEN** 五個群組各有兩支成員手機、一個申請和它的完整快照；第一支送接手的請求，`remove` 是第二支，第二支同時送同意那個申請的請求
- **THEN** 每個群組都是這兩種之一：接手好了，同意被拒絕，原因是不是成員，申請的手機剛好有一個交接；或同意好了，接手被拒絕，原因是沒有這個申請，第二支仍是成員手機

### Requirement: SHARING-320.1 選有手機的成員是要接手，沒有別的手機能同意時不能送出

WHILE 表單選著一位有手機的成員，the mobile app SHALL 在「A member of this group has to approve your request.」的位置改顯示：名片上另外還有有手機的成員時，「Another member of this group has to approve your request. When they do, <成員名稱>'s current phone will lose access to this group right away.」；名片上沒有別的有手機的成員時，「No other member has joined this group from a phone, so no one can approve this request.」，並停用「Send Request」，按了沒有反應：只有別的成員的手機能同意接手（SHARING-194.2）。成員名稱是名片上的。WHEN 使用者選著一位有手機的成員按「Send Request」，而它沒有被 SHARING-127.1 和上面那一句擋下，the mobile app SHALL 照 SHARING-134.2 存下並送出，這個申請是要接手的申請：本機資料記著它要接手，重新啟動 app 之後還記著，送出的內容帶著 `takeover`（SHARING-135.2）。名字欄位的名字和名片上的成員同名時也照常送出：SHARING-128.1 只管選著「New Member」的時候。選著「New Member」或沒有手機的成員時送出的申請不是要接手的申請。有手機的成員不會被預設選著（SHARING-126.1），要使用者自己按了才選。

#### Scenario: 選有手機的成員

- **WHEN** 名片上 Taylor 和 Casey 都有手機；在 Brisbane 的表單按「Taylor, Already joined」那一列
- **THEN** 「Send Request」上面是「Another member of this group has to approve your request. When they do, Taylor's current phone will lose access to this group right away.」，沒有「A member of this group has to approve your request.」；「Send Request」可以按

#### Scenario: 送出要接手的申請

- **WHEN** 接著按「Send Request」
- **THEN** API 收到送出申請的請求；解開它，`memberId` 是 Taylor 的成員 ID，`takeover` 是 `true`；Join Group 顯示「Waiting for Approval」

#### Scenario: 沒有別的手機能同意

- **WHEN** Brisbane 的名片上只有 Taylor 有手機；在表單按「Taylor, Already joined」那一列，再按「Send Request」
- **THEN** 「Send Request」上面是「No other member has joined this group from a phone, so no one can approve this request.」；「Send Request」是停用的，按了之後 API 沒有多收到請求，本機資料沒有申請，這支手機沒有裝置身分

#### Scenario: 改選回去

- **WHEN** 接著按「Casey」，再按「Send Request」
- **THEN** 那一句回到「A member of this group has to approve your request.」；申請送出了，解開的明文沒有 `takeover` 這個欄位

#### Scenario: 名字和要接手的成員同名

- **WHEN** 名字是「Taylor」的手機打開 Brisbane 的連結，名片上 Taylor 和 Casey 都有手機；不改選就按「Send Request」；再按「Taylor, Already joined」那一列，按「Send Request」
- **THEN** 先是選著「New Member」，名字欄位下方顯示「A member with this name already exists.」，沒有送出（SHARING-128.1）；改選之後這句話消失，申請送出了，是要接手 Taylor 的申請

#### Scenario: 重新啟動之後還記著

- **WHEN** 名片上 Taylor 和 Casey 都有手機；沒有網路時選「Taylor, Already joined」那一列、按「Send Request」，關閉 Join Group，重新啟動 app；有網路之後在 Groups 根畫面按申請的卡片，再按「Try Again」
- **THEN** 送出的申請解開之後，`memberId` 是 Taylor 的成員 ID，`takeover` 是 `true`

### Requirement: SHARING-321.1 授權失效的手機送出申請時，先換一個新的裝置身分

WHEN 使用者在表單按「Send Request」而它沒有被 SHARING-127.1、SHARING-128.1 或 SHARING-320.1 擋下，或替還沒送出的申請按「Try Again」，而這支手機授權失效（SHARING-29.1），the mobile app SHALL 先替這支手機換一個新的裝置身分，再照常繼續（SHARING-226.4、SHARING-134.2）：新的裝置 ID 和 seed 照 SHARING-20.1 產生和存放，seed 先存進 secure store；然後在同一個 SQLite transaction 裡，把這支手機上還不是唯讀副本的每個共同帳本記成唯讀副本，原因是授權失效（sync 的 SYNC-301.1、SYNC-302.1），刪掉本機資料存著的每個申請，正要再送的那一個除外，並把本機資料的裝置 ID 換成新的、把註冊好了的記號拿掉，時間差不變。那些申請屬於舊的裝置身分：這支手機問不到它們的結果，也取消不了，同意了還沒加入好的那些也打不開給舊身分的交接。那個 transaction 之前，先替要刪的每一個申請，刪掉 secure store 裡記在它的代號底下的東西，不管那個申請現在是哪一種：先刪 `join-keys.<代號>` 說的每一把群組鑰匙（SHARING-282.1 說是哪些），每一把都刪掉了才刪 `join-keys.<代號>` 本身。有一樣刪不掉就不換身分，照下面存不進去的情況處理：這時還沒有產生新的 seed，申請和 `join-keys.<代號>` 都還在，下次再按時從頭再刪。所以不管停在哪裡，留下的都是還有申請和代號指著的鑰匙，不會有找不到來處的鑰匙；那些申請本來就做不完。API 上舊的裝置身分可能還是哪個群組的成員手機、還存著它的申請：那裡的成員照常移除它（SHARING-270.2）或同意別人接手它。換好之後這支手機有裝置身分，不再是授權失效：接著的請求先註冊（SHARING-22.1），用新的裝置 ID 和新的公開金鑰簽名，申請帶的 `boxKey` 也是從新的 seed 導出的（SHARING-136.1）。舊的裝置 ID 不再出現在這支手機送的任何請求裡：換身分之前用它備好、還沒簽名送出的請求，和正要再送一次的請求（SHARING-27.2 因為時鐘、SHARING-28.1 因為請求太多）都不送；secure store 裡別的裝置 ID 的項目不動。唯讀副本、它們的原因和待上傳的事件都不因為換裝置身分而變（SYNC-302.1）；這支手機之後被同意加入時，匯入的快照照 SHARING-289.6 取代那個群組的副本。除了這兩個時候，授權失效的手機不換裝置身分：打開 app、打開邀請連結、匯入匯出檔，和別的功能要送請求時都不換（SHARING-29.1、SHARING-106.2）。IF 上面那些 secure store 的項目有一樣刪不掉，seed 存不進 secure store，或那個 transaction 存不進去，THEN the mobile app SHALL 讓這支手機和之前一樣是授權失效，裝置 ID、共同帳本和申請都不變，已經存進 secure store 的新 seed 刪掉，照 SHARING-141.2 提示。替還沒送出的申請按「Try Again」時，舊的裝置身分之前送的那一次可能其實到了 API（SHARING-139.2）：再送的用新的裝置 ID，API 上就有兩個申請（SHARING-112.1），成員的手機兩列都列出來，名字和選的成員一樣，分不出哪一個是舊的。兩個都可以照常處理；申請的人照下面再送、再被同意之後，代表那位成員的是新的裝置身分：成員同意了舊的那一個時，加入的是舊身分：這支手機沒有它的 seed，不能替它加入好（匯出檔來自的那支手機還在、還有 seed 的話，是那支手機加入）；新的那一個這時選的是一位有手機的成員——要當新成員的則和他同名——所以不是要接手的不能同意（SHARING-194.2），申請的手機問結果時請使用者重選（SHARING-212.2），改選「<名稱>, Already joined」接手他；本來就要接手的，那次接手之後另一個申請不能再同意（SHARING-194.2：它的邀請等著被撤回），邀請撤回之後（SHARING-284.1）申請的手機問結果時得知邀請不再有效，用新的邀請再申請接手。所以兩個都要接手時，成員先同意哪一個，就是哪一個裝置身分代表那位成員，另一個不會再把它換掉。

#### Scenario: 匯入舊手機的匯出檔之後申請

- **WHEN** 一支手機匯入了 Taylor 的手機的匯出檔，所以它授權失效，裝置 ID 是 Taylor 的手機的，Brisbane 在它上面是唯讀副本，沒有待上傳的事件；它打開 Brisbane 的新邀請的連結，按「Send Request」
- **THEN** API 依序收到三個請求：沒有簽名的讀邀請、對 `/devices` 的 `POST`，和送出申請的 `PUT`，後兩個的裝置 ID 相同，是 `expo-crypto` 的 `randomUUID` 給的，不是 Taylor 的手機的；secure store 裡有名稱裡有新的裝置 ID 的項目；Join Group 顯示「Waiting for Approval」；Brisbane 仍是唯讀副本，原因仍是授權失效

#### Scenario: 申請用新的 seed

- **WHEN** 接著解開那個送出申請的請求
- **THEN** 明文的 `boxKey` 是從新的 seed 導出的 box 私鑰的公開金鑰；附加資料裡的裝置 ID 是新的

#### Scenario: 還不是唯讀副本的共同帳本

- **WHEN** 這支手機邀請過人加入自己的群組 Paris，所以 Paris 是共同帳本；之後 secure store 裡沒有了它的 seed，app 還沒有再為 Paris 同步過；打開 Brisbane 的連結，按「Send Request」
- **THEN** 這支手機的裝置 ID 是新的；Paris 是唯讀副本，原因是授權失效；從按下去起，API 沒有收到 Paris 的任何請求

#### Scenario: 換身分的途中開始的同步

- **WHEN** 授權失效的手機上，Paris 還不是唯讀副本，Brisbane 是唯讀副本；它打開 Brisbane 的新邀請的連結，按「Send Request」；新的 seed 還沒存進 secure store 時，使用者離開 app 又回來，app 開始同步 Paris（SYNC-89.4）；之後在提示框按「Cancel」
- **THEN** 這支手機的裝置 ID 是新的，還沒有註冊；Paris 是唯讀副本，原因是授權失效；從按下去起，API 沒有收到任何請求

#### Scenario: 舊的申請刪掉

- **WHEN** 授權失效的手機的本機資料存著一個等待同意的 Tokyo 的申請；它打開 Brisbane 的連結，按「Send Request」
- **THEN** 本機資料只有 Brisbane 的申請，Groups 根畫面沒有 Tokyo 的申請的卡片；從按下去起，API 沒有收到代號 B 的任何請求

#### Scenario: 別的時候不換

- **WHEN** 授權失效的手機重新啟動 app，打開 Brisbane 的連結看表單再關閉；之後再打開連結，按「Send Request」
- **THEN** 關閉表單之後這支手機仍是授權失效，裝置 ID 和之前一樣，secure store 裡沒有多出項目，API 沒有多收到註冊的請求；按了「Send Request」之後裝置 ID 才換成新的

#### Scenario: 有副本時換了之後才確認

- **WHEN** 授權失效的手機上，唯讀副本 Brisbane 有兩個待上傳的事件，是它自己建立的邀請和新增的成員 Dana 的；它打開 Brisbane 的新邀請的連結，按「Send Request」；在提示框按「Cancel」
- **THEN** 跳出「Replace This Copy?」，訊息說有 2 個變更沒有送出（SHARING-226.4）；按了「Cancel」之後 API 只收到讀邀請的請求，本機資料沒有申請；這支手機有裝置身分，裝置 ID 是新的，還沒有註冊

#### Scenario: 同意了還沒加入好的舊申請

- **WHEN** 這支手機的 secure store 沒有了 seed；本機資料存著代號 B 的申請，secure store 裡有 `join-keys.<代號 B>` 和它說的 Tokyo 鑰匙世代 1 的群組鑰匙，是同意了的申請加入到一半留下的（SHARING-217.2）；它打開 Brisbane 的連結，按「Send Request」
- **THEN** 本機資料只有 Brisbane 的申請；secure store 裡沒有 Tokyo 的群組鑰匙，也沒有 `join-keys.<代號 B>`；從按下去起，API 沒有收到代號 B 的任何請求

#### Scenario: 存不進去時不留下新的 seed

- **WHEN** 授權失效的手機打開 Brisbane 的連結，按「Send Request」，新的 seed 存進了 secure store，本機資料的那個 transaction 卻存不進去
- **THEN** 跳出「Unable to Send Request」（SHARING-141.2）；這支手機仍是授權失效，裝置 ID 和之前一樣；secure store 裡沒有多出項目；API 只收到讀邀請的請求

#### Scenario: 舊的身分送的那一次其實到了

- **WHEN** 一支手機申請當沒有手機的 Casey，API 收下了，回應沒有送到手機，所以申請仍是還沒送出的；之後它的 secure store 沒有了 seed；它替那個申請按「Try Again」。Taylor 的手機列出申請，同意舊裝置 ID 的那一個；新的那一個的手機問結果，使用者改選「Casey, Already joined」再送；Taylor 的手機同意它
- **THEN** Taylor 的手機先列出兩個申請，名字和選的成員都一樣，裝置 ID 不同；同意舊的那一個之後，新的那一個的選單的內容是「Casey has already joined from another phone. This request can't be approved.」；最後那次同意是接手：`remove` 是舊的裝置 ID，Brisbane 的成員手機是原本的那幾支和新的裝置 ID，沒有舊的裝置 ID；這支手機加入好了，它是 Casey，它存著的 Brisbane 現在的鑰匙世代的群組鑰匙和 Taylor 的手機的一樣

#### Scenario: 兩個都要接手，先同意新的那一個

- **WHEN** 舊的裝置身分 X 要接手 Dana 的申請其實到了 API；這支手機沒有了 seed，按「Try Again」，新的裝置身分 N 也送出要接手 Dana 的申請；Taylor 的手機同意 N 的，之後它撤回那個邀請的請求沒有成功，X 的申請還列著，再同意 X 的
- **THEN** N 的接手好了；X 的不能同意，沒有送出接手的請求；代表 Dana 的仍是 N

#### Scenario: 舊申請的鑰匙刪不掉

- **WHEN** 這支手機的 secure store 沒有了 seed，有 `join-keys.<代號 B>` 和它說的 Tokyo 的群組鑰匙；secure store 這時刪不了項目，寫得進去；它打開 Brisbane 的連結，按「Send Request」；之後 secure store 又能刪了，再按一次
- **THEN** 第一次跳出「Unable to Send Request」，裝置 ID 和之前一樣，代號 B 的申請、`join-keys.<代號 B>` 和那把鑰匙都還在，secure store 沒有多出項目，API 沒有多收到請求；第二次申請送出了，那兩個項目都不在了

#### Scenario: 舊的身分正要再送的請求

- **WHEN** Dana 的手機的時鐘比 API 快 10 分鐘；它同步 Brisbane，下載被拒絕，原因是時鐘；手機再送之前，secure store 沒有了 seed，它用 Taylor 的手機建立的新邀請送出要接手 Dana 的申請
- **THEN** 它換了新的裝置身分；被拒絕的那個下載沒有再送，之後 API 沒有收到帶著舊的裝置 ID 的請求

### Requirement: SHARING-322.1 按 Approve 同意要接手的申請時，備好接手的請求再送出

WHEN 使用者在要接手的申請的選單按「Approve」，the mobile app SHALL 照 SHARING-195.3 的步驟做，前一步沒做成就不做下一步，只有最後送的不是同意的請求：同步這個共同帳本，上傳了事件就再同步一次；在同一個 SQLite transaction 裡，照那一刻的本機資料再看一次這個申請能不能同意（SHARING-194.2）、記下這支手機在這個共同帳本的 cursor、找出要離開的手機和留下來的手機、備好事件（SHARING-323.1），並讀出快照的內容（SHARING-197.1）；替申請的手機上傳那份快照；產生新的群組鑰匙並裝好 box（SHARING-324.1）；送接手的請求（SHARING-300.1），路徑帶著群組 ID 和申請的裝置 ID，`request` 是選單打開時那一列的申請的內容的 SHA-256，`cursor` 是那個 transaction 裡記下的 cursor，也就是那份快照涵蓋的序號，`snapshotId` 是剛上傳的那份快照的，`epoch` 是這支手機在這個共同帳本的鑰匙世代（SYNC-94.1）加 1，`remove` 是要離開的手機，`senderKey`、`box`、`boxes` 和 `events` 照 SHARING-323.1 和 SHARING-324.1。要離開的手機，是那一刻名冊裡代表選的成員的每一支別的手機（SYNC-251.2），不看那筆紀錄的使用者 ID；留下來的手機，是名冊裡代表某位成員的其餘每一支手機，加上這支手機自己；申請的手機兩邊都不算。這支手機不送同意的請求，也不另外送換鑰匙的請求：移除舊手機、加入新手機和換鑰匙是同一個請求。API 回答接手好了之前，本機資料不因為這次接手而變：名冊、成員、待上傳的事件和這支手機的鑰匙世代都不變，secure store 裡沒有新的群組鑰匙。已經照從這裡接著的回答往下同步的手機（SYNC-173.1）是跟得上的手機，照常同意接手；還在等快照的手機照 SHARING-326.1。

#### Scenario: 同意接手

- **WHEN** 新手機申請接手 Dana，Taylor 的手機同意接手
- **THEN** API 依序收到：Brisbane 的下載；給 N 的快照的每一塊；一個 `POST /groups/<Brisbane 的群組 ID>/requests/<N>/takeover`，它的 `request` 是那個申請的內容的 SHA-256，`cursor` 等於那份快照涵蓋的序號，`snapshotId` 是那份快照的，`epoch` 是 2，`remove` 只有 D，`boxes` 只有給這支手機的那一個。API 沒有收到同意的請求和換鑰匙的請求

#### Scenario: API 回答之前

- **WHEN** API 還沒回答接手的請求
- **THEN** Members 的成員仍是 Taylor、Casey、Blake 和 Dana，Dana 那一列有「Joined」；名冊裡 D 仍代表 Dana，沒有 N 的紀錄；本機資料沒有待上傳的事件，secure store 裡沒有 Brisbane 鑰匙世代 2 的群組鑰匙

#### Scenario: 留下來的別支手機

- **WHEN** 另一支手機 E 被同意代表 Casey，Taylor 的手機同步過；新手機申請接手 Dana，Taylor 的手機同意接手
- **THEN** 接手的請求的 `remove` 只有 D，`boxes` 是給這支手機和 E 的兩個，沒有給 N 的

#### Scenario: 兩支手機代表同一位成員

- **WHEN** 名冊裡有兩支別的手機的紀錄都代表 Casey；新手機申請接手 Casey，這支手機同意接手
- **THEN** 接手的請求的 `remove` 是那兩支手機，`boxes` 只有給這支手機的

#### Scenario: 同意之前先上傳自己的變更

- **WHEN** Taylor 的手機沒有網路時新增了 Dinner；有網路之後列出申請，同意接手
- **THEN** 接手的請求送出之前，Dinner 的事件已經上傳，這支手機也下載過它；那份快照有 Dinner，涵蓋的序號是 Dinner 的事件的序號

#### Scenario: 接著同步之後的手機

- **WHEN** Brisbane 的事件在清除裡都刪了，Taylor 的手機和 Dana 的手機都落後，Dana 的手機先下載過、cursor 不比 Taylor 的手機的大；Taylor 的手機同步，得到從這裡接著的回答並接著同步；之後新手機申請接手 Dana，Taylor 的手機同意接手
- **THEN** API 回答接手好了；Dana 的手機不是成員手機，N 是

### Requirement: SHARING-323.1 接手帶的事件把名冊裡的舊手機換成新手機

WHEN 備接手的請求，the mobile app SHALL 讓 `events` 依序是這些事件，各有新的事件 ID，各照 SYNC-67.1 用新的群組鑰匙和新的鑰匙世代加密：這支手機自己的名冊紀錄的第一個事件，本機資料的名冊裡還沒有它時才有，內容和 SHARING-196.2 的一樣，所以快照的名冊裡一定有同意的這支手機（SHARING-218.1）；申請的手機的名冊紀錄的事件，紀錄的 ID 是申請的裝置 ID，代表的是選的成員的成員 ID，和申請的 `userId` 和 `boxKey`（SYNC-250.2），名冊裡已經有這支手機的紀錄時帶著根據的版本；再來是每一支要離開的手機各一個把它的名冊紀錄改成不代表任何人的事件，帶著根據的版本，依裝置 ID 由小到大（SYNC-1.1 比裝置 ID 的比法）。沒有成員紀錄的事件：選的成員的名稱和「是否被移出群組」都不改，接手前後都有手機代表他，他一直是群組的成員（SYNC-36.4）。每個事件的格式版本是 1，判定為可以套用，時間戳記是用校正後的時間和這支手機的裝置 ID 取的新時間戳記（SYNC-2.1），一個接一個；取的時候就記下手機看過的最新時間戳記，並和待上傳的事件一樣先檢查過（SYNC-84.1、SYNC-85.1），和同意帶的事件一樣（SHARING-196.2）。替申請的手機上傳的快照照 SHARING-197.1 帶著這些事件的紀錄，用的是這支手機現在的鑰匙世代的群組鑰匙：快照在接手的請求之前上傳，那時群組還沒有換鑰匙（SYNC-106.1）。

#### Scenario: 接手 Dana

- **WHEN** 手機的時鐘和 API 的時間是 T+60,000，新手機申請接手 Dana，Taylor 的手機同意接手
- **THEN** 名冊裡已經有這支手機的紀錄，所以接手的請求有兩個事件，用新的群組鑰匙和鑰匙世代 2 的附加資料解得開，依序是：名冊紀錄 N 的第一個事件，代表 Dana 的成員 ID、新手機的使用者 ID 和它的 box 公開金鑰，沒有根據的版本；名冊紀錄 D 的事件，把代表改成不代表任何人，帶著根據的版本。兩個時間戳記的毫秒都是 T+60,000，裝置 ID 都是這支手機的，後一個的計數器比前一個大 1；用鑰匙世代 1 的群組鑰匙解不開；沒有成員紀錄的事件

#### Scenario: 兩支手機代表同一位成員

- **WHEN** 名冊裡有兩支別的手機的紀錄都代表 Casey，沒有這支手機的紀錄；新手機申請接手 Casey，這支手機同意接手
- **THEN** 接手的請求有四個事件：這支手機自己的名冊紀錄、新手機的名冊紀錄，再來是那兩支手機的名冊紀錄改成不代表任何人的事件，依它們的裝置 ID 由小到大

#### Scenario: 離開過的手機回來接手

- **WHEN** 新手機以前在 Brisbane 裡，名冊裡 N 的紀錄不代表任何人；它申請接手 Dana，Taylor 的手機同意接手
- **THEN** 名冊紀錄 N 的事件帶著根據的版本，是它改成不代表任何人的那個時間戳記

#### Scenario: 快照帶著這些紀錄

- **WHEN** Taylor 的手機同意接手 Dana
- **THEN** 給 N 的快照用 Brisbane 鑰匙世代 1 的群組鑰匙解得開；它的紀錄裡，名冊紀錄 N 代表 Dana，名冊紀錄 D 不代表任何人，這兩個單位的值和時間戳記都和接手的請求裡那兩個事件的一樣；成員 Dana 的紀錄和 Taylor 的手機原本的一樣

#### Scenario: 名冊裡還沒有這支手機

- **WHEN** 名冊裡有別支手機代表 Casey 的紀錄，沒有這支手機的紀錄；新手機申請接手 Casey，這支手機同意接手
- **THEN** 接手的請求有三個事件：這支手機自己的名冊紀錄的第一個事件在最前面，再來是新手機的和別支手機的

### Requirement: SHARING-324.1 接手時，新的群組鑰匙裝在給留下來的手機和新手機的 box 裡

WHEN 備接手的請求，the mobile app SHALL 用 `expo-crypto` 給的 32 bytes 當新的群組鑰匙，每次按「Approve」都是新的；`boxes` 是照 SHARING-272.1 替每一支留下來的手機各裝的 box，這支手機自己也有一個，要離開的手機和申請的手機都沒有；`senderKey` 是這支手機的 box 公開金鑰；`box` 是照 SHARING-198.1 裝給申請的手機的 box，其中情境的最後一行是新的鑰匙世代，內容是從那份快照的鑰匙世代到新的鑰匙世代的每一把群組鑰匙，依世代由小到大，新的那一把在最後。所以申請的手機用同一個 box 打得開快照，也解得開接手之後的事件；要離開的手機沒有上一把之後的任何鑰匙，請求裡沒有它打得開的 box。IF 這支手機沒有現在的鑰匙世代的群組鑰匙，THEN the mobile app SHALL 不上傳快照，也不送接手的請求（SHARING-326.1）。

#### Scenario: 新手機打得開

- **WHEN** 新手機申請接手 Dana，Taylor 的手機同意接手
- **THEN** 用新手機的 box 私鑰、請求的 `senderKey`、從 S 導出的交接的 salt，和 `shared-expense/invite/handover/v1`、代號 A、Brisbane 的群組 ID、`2` 這四行的情境打開 `box`，得到 `{"keys":[{"epoch":1,"key":"<Brisbane 鑰匙世代 1 的群組鑰匙>"},{"epoch":2,"key":"<64 個小寫十六進位字元>"}]}`；鑰匙世代 2 的那一把是 `expo-crypto` 給的 32 bytes，不是鑰匙世代 1 的那一把

#### Scenario: 留下來的手機打得開

- **WHEN** 另一支手機 E 代表 Casey；Taylor 的手機同意接手 Dana
- **THEN** 用 E 的 box 私鑰、請求的 `senderKey`、從 Brisbane 鑰匙世代 1 的群組鑰匙導出的 salt，和 `shared-expense/group-key/rotation/v1`、Brisbane 的群組 ID、E、`2` 這四行的情境打開給 E 的 box，得到 `{"keys":[{"epoch":2,"key":"<新的群組鑰匙>"}]}`，和 `box` 裡鑰匙世代 2 的是同一把；給這支手機自己的那一個也是

#### Scenario: 舊手機打不開

- **WHEN** Taylor 的手機同意接手 Dana
- **THEN** `boxes` 裡沒有 D 的，也沒有 N 的；用 Dana 的手機的 box 私鑰打不開 `box` 和 `boxes` 裡的任何一個

#### Scenario: 每次都是新的

- **WHEN** 第一次同意接手時 API 回 500；再按一次「Approve」
- **THEN** 兩個接手的請求的 `box` 解開的鑰匙世代 2 的群組鑰匙不同

### Requirement: SHARING-325.1 API 回答接手好了之後存下新的群組鑰匙，再同步

WHEN API 回答接手好了，the mobile app SHALL 照 SYNC-94.1 替這個共同帳本存下新的群組鑰匙，鑰匙世代是回應的 `epoch`，再同步這個共同帳本一次：下載到自己剛才送出的事件並照常套用（SYNC-28.3），名冊是這時才改進本機資料的；再列出申請（SHARING-190.2）。之後選的成員仍是群組的成員，不是前成員，Members 照常列出他，他那一列有沒有第二行照 GROUPS-24.5：有，除非申請的手機的使用者 ID 和這支手機的一樣（sync 的 SYNC-251.2），他的名稱、付款和分攤都不變（GROUPS-66.1）；名冊裡代表他的是申請的手機，要離開的手機不代表任何人；比這次接手早的邀請被撤回（SHARING-284.1），名片照常更新（SHARING-109.2）。IF 新的群組鑰匙存不進 secure store，THEN the mobile app SHALL 照常同步：它用給自己的那個 box 拿回這把鑰匙（SHARING-278.1）。

#### Scenario: 接手好了之後

- **WHEN** 有 Dana 付、Taylor、Casey、Blake 和 Dana 分攤的 Dinner；新手機申請接手 Dana，Taylor 的手機同意接手，API 回答接手好了
- **THEN** Members 的成員由上而下仍是「Taylor (You)」、「Casey」、「Blake」和「Dana」，Dana 那一列有「Joined」；Dinner 仍是「Paid by Dana」；沒有申請那一區；secure store 裡有 `group-key.<Brisbane 的群組 ID>.2`；名冊裡 N 代表 Dana，D 不代表任何人

#### Scenario: 比接手早的邀請被撤回

- **WHEN** 接著這次同步結束
- **THEN** API 收到對 `/groups/<Brisbane 的群組 ID>/invites/3q2-7wEjRWeJq83vEjRWeA` 沒有內容的 `DELETE`（SHARING-284.1）

#### Scenario: 之後用新的鑰匙記帳

- **WHEN** 接著新增 Lunch 並同步
- **THEN** 上傳的請求的鑰匙世代是 2，用新的群組鑰匙解得開那個事件

#### Scenario: 回答沒有送到

- **WHEN** API 接手好了，回應卻沒送到手機；之後重新啟動 app
- **THEN** 先是跳出「Unable to Approve」，訊息是「Connect to the internet and try again.」（SHARING-326.1）；重新啟動之後這支手機拿到給它自己的 box，存下鑰匙世代 2 的群組鑰匙，名冊裡 N 代表 Dana

#### Scenario: 鑰匙存不進去

- **WHEN** API 回答接手好了，secure store 這時卻寫不進去；恢復之後重新啟動 app
- **THEN** 重新啟動之後 secure store 裡有鑰匙世代 2 的群組鑰匙，名冊裡 N 代表 Dana

### Requirement: SHARING-326.1 接手沒成功時說明原因，申請還在

IF 接手沒有做完，THEN the mobile app SHALL 不因此改本機資料，收到的申請還在，並照 SHARING-200.2 說明和處理——那一條說同意的請求的地方，在這裡是接手的請求，提示框的標題一樣是「Unable to Approve」——只有這幾點不同。同意之前最後那一次同步結束之後，這個共同帳本在等快照（SYNC-165.1）時，不上傳快照，也不送接手的請求，訊息是「This phone is still catching up with this group, so it can't approve this request yet. If <成員名稱>'s old phone is the only other phone in this group, remove <成員名稱> from the group and send a new invite link. When they ask to join as a new member named <成員名稱>, choose Add Back.」，成員名稱是選的成員的：等快照的手機做不出給新手機的快照；那一次同步沒有得到回應、而這個共同帳本在那之前就在等快照時，也是這一句，不是沒有網路的那一句，因為有了網路它也同意不了；它把那位成員移除之後（SHARING-270.2，不必跟上）就能照從這裡接著的回答往下同步，回來的人再用新的邀請當新成員申請，名字要和那位前成員的名稱一樣，同意的成員才會被問要不要把他加回來（SHARING-288.1）：按「Add Back」之後他是原本那一位，成員 ID 不變，以前的付款和分攤都在他名下；名字不一樣時新增的是另一位成員。API 拒絕接手、原因是沒有跟上時，再同步，再在同一個 transaction 裡看一次：這個申請仍可以同意，要離開的手機、留下來的手機和這支手機的鑰匙世代也都和備請求時一樣，才用同一份快照、同樣的事件和同樣的 box 再送，`cursor` 是這次記下的；有一項不一樣就不再送，不能同意了時訊息是 SHARING-194.2 那個原因的那一句，否則是其他情況的那一句。一次接手這樣最多再送兩次。API 拒絕接手、原因是沒有快照時，也先再同步、再在同一個 transaction 裡照同樣的幾項看一次，都一樣才重新讀出並上傳一份快照，用同樣的事件和同樣的 box 再送一次，`snapshotId` 是新的那一份的，`cursor` 是這次記下的；有一項不一樣就照上面那樣不再送，再被拒絕就照其他情況。所以因為沒有跟上或沒有快照再送的快照、事件和 box，和被拒絕的那個請求的是照同一份名冊和同一把新鑰匙備的；因為時鐘或時間差重做的那一次照 SHARING-395.1 是重新備的，這一條說的「備請求時」在那之後指的是重做的那一次。API 拒絕接手、原因是成員手機不一樣或鑰匙世代時不再送，照其他情況，訊息是「Something went wrong. Try again later.」；使用者再按「Approve」時從頭再做。這支手機沒有現在的鑰匙世代的群組鑰匙時（SHARING-324.1）也照其他情況。接手不會因為成員手機滿了被拒絕（SHARING-302.1）。接手的請求送出 60 秒之後還沒有收完回應時，照 SHARING-204.1 放棄它，當成沒有得到回應。

#### Scenario: 沒有網路

- **WHEN** 手機沒有網路，新手機申請接手 Dana 的那一列還在，在它的選單按「Approve」
- **THEN** 跳出「Unable to Approve」，訊息是「Connect to the internet and try again.」；那一列還在；本機資料的名冊不變，沒有待上傳的事件

#### Scenario: 這支手機在等快照

- **WHEN** Taylor 的手機落後了，Brisbane 在等快照；收到的申請有新手機要接手 Dana 的，在它的選單按「Approve」
- **THEN** API 收到 Brisbane 的下載和問有沒有快照的請求，沒有收到快照的分塊和接手的請求；跳出「Unable to Approve」，訊息是「This phone is still catching up with this group, so it can't approve this request yet. If Dana's old phone is the only other phone in this group, remove Dana from the group and send a new invite link. When they ask to join as a new member named Dana, choose Add Back.」；那一列還在

#### Scenario: 在等快照，又沒有網路

- **WHEN** Brisbane 在等快照，之後手機沒有網路；在新手機要接手 Dana 的申請的選單按「Approve」
- **THEN** 跳出「Unable to Approve」，訊息是在等快照的那一句，不是「Connect to the internet and try again.」；那一列還在

#### Scenario: 別的成員已經處理過

- **WHEN** API 拒絕接手的請求，原因是沒有這個申請；之後列出時 API 上沒有申請
- **THEN** 跳出「Unable to Approve」，訊息是「This request has already been answered.」；Members 沒有申請那一區

#### Scenario: 沒有跟上時再同步、再送

- **WHEN** API 拒絕第一個接手的請求，原因是沒有跟上，這時 Brisbane 多了別支手機的一筆支出的事件
- **THEN** 沒有跳出提示框；API 接著收到 Brisbane 的下載和第二個接手的請求，它的 `cursor` 比第一個大 1，`snapshotId`、`epoch`、`remove`、`box`、`boxes` 和 `events` 和第一個一樣；API 回答接手好了之後，名冊裡 N 代表 Dana

#### Scenario: 沒有跟上，名冊也變了

- **WHEN** API 拒絕第一個接手的請求，原因是沒有跟上，這時 Brisbane 多了另一支手機 E 被同意代表 Casey 的事件
- **THEN** API 接著收到 Brisbane 的下載，沒有收到第二個接手的請求；跳出「Unable to Approve」，訊息是「Something went wrong. Try again later.」；那一列還在，再按一次「Approve」時 `boxes` 有給 E 的

#### Scenario: 同步之後變成不能同意

- **WHEN** 新手機申請接手 Dana；按「Approve」之後的那次同步，下載到 Dana 的手機離開、Dana 被移出群組的事件，而撤回那個邀請的請求還沒有成功（SHARING-284.1）
- **THEN** API 沒有收到快照的分塊和接手的請求；訊息是「The member this request chose is no longer in this group. This request can't be approved.」

#### Scenario: 一直沒有跟上

- **WHEN** API 每次都拒絕接手的請求，原因是沒有跟上
- **THEN** API 一共收到三個接手的請求；之後跳出「Unable to Approve」，訊息是「Something went wrong. Try again later.」

#### Scenario: 其他情況

- **WHEN** API 拒絕接手的請求，原因是成員手機不一樣；或原因是鑰匙世代；或回 500；或這支手機的 secure store 裡沒有它在 Brisbane 的鑰匙世代的群組鑰匙
- **THEN** 都跳出「Unable to Approve」，訊息是「Something went wrong. Try again later.」；那一列還在；前三種 API 只收到一個接手的請求，最後一種沒有收到

#### Scenario: 接手一直沒有回應

- **WHEN** 在那個申請的選單按「Approve」，API 收下了接手的請求，卻一直沒有回答；過了 50 秒；再過 15 秒
- **THEN** 50 秒時那一列是「Dana K.」和「Approving…」；再過 15 秒，跳出「Unable to Approve」，訊息是「Connect to the internet and try again.」

#### Scenario: 沒有快照時重新上傳再送

- **WHEN** API 拒絕第一個接手的請求，原因是沒有快照；名冊和鑰匙世代都沒有變
- **THEN** 沒有跳出提示框；API 接著收到 Brisbane 的下載、另一份快照的分塊和第二個接手的請求，它的 `snapshotId` 是新的那一份的，`epoch`、`remove`、`box`、`boxes` 和 `events` 和第一個一樣；API 再拒絕、原因是沒有快照時，跳出「Unable to Approve」，訊息是「Something went wrong. Try again later.」，API 一共收到兩個接手的請求

#### Scenario: 接手好了，回應沒有送到

- **WHEN** API 做完了接手，回應沒有送到 Taylor 的手機；之後重新啟動 app
- **THEN** 先跳出「Unable to Approve」，訊息是「Connect to the internet and try again.」，本機資料的名冊和鑰匙世代不變；重新啟動之後的同步拿回給這支手機的 box（SHARING-278.1），鑰匙世代是 2，名冊裡 N 代表 Dana，Dana 的舊手機不代表任何人，Members 沒有那個申請

#### Scenario: 同步之後邀請已經撤回

- **WHEN** 新手機申請接手 Dana；這支手機同步時下載到 Dana 的手機離開、Dana 被移出群組的事件，撤回那個邀請的請求成功了
- **THEN** Members 沒有那個申請；撤回成功之前就開著的選單按了「Approve」的話，跳出「Unable to Approve」，訊息是「This request has already been answered.」（SHARING-200.2）

### Requirement: SHARING-327.1 接手的鑰匙和成員只以密文離開手機

The mobile app SHALL 不把新的群組鑰匙、用來算 salt 的上一把群組鑰匙和那個 salt、選的成員的成員 ID 和名稱、申請的名字、申請的使用者 ID 和 box 公開金鑰、邀請的字串、申請金鑰和交接的 salt 以明文放進任何請求：網址、簽名的欄位和內容裡都沒有，不論是原始的 bytes、十六進位還是 Base64。API 只從路徑、`remove` 和 `boxes` 得知哪一支手機加入、哪些離開、哪些留下；一個要接手的申請，名字寫成 JSON 之後在 55 bytes 以內時，密文和別的申請一樣長；更長時 API 從長度只知道它要接手或名字很長（SHARING-135.2）。

#### Scenario: 申請接手和同意接手

- **WHEN** Brisbane 有成員 Danielle Montgomery，她的手機加入了；新手機申請接手她，名字是「Dana K.」；Taylor 的手機列出申請，同意接手
- **THEN** 手機送給 API 的每個請求裡都找不到「Dana K.」、「Danielle Montgomery」、她的成員 ID、新手機的使用者 ID 和 box 公開金鑰、Brisbane 鑰匙世代 1 和 2 的群組鑰匙、從它們導出的 salt、S、申請金鑰和交接的 salt

### Requirement: SHARING-328.1 (manual) 三支真的手機：接手之後舊手機立刻失去存取權，新手機就是那位成員

WHEN 一支真的手機的成員同意另一支真的手機接手第三支真的手機的成員，the mobile app SHALL 讓新手機有那個群組的全部資料、就是原本那位成員，舊手機從那一刻起收不到群組之後的任何變更，它上面的群組在它下一次同步時成為唯讀副本，橫幅說明它被接手了（sync 的 SYNC-330.2）。

#### Scenario: iPhone 和 Android 都當過新手機和舊手機

- **WHEN** 在裝了連到同一個環境的 build 的三支手機上，前兩支已經在同一個有幾筆支出的共同帳本裡：第一支在 Members 建立新的邀請並分享連結；第三支打開連結，選第二支的成員那一列（「Already joined」），送出申請；第一支打開 Members，點那個申請，按「Approve」；第三支把 app 切到背景再回來；第一支和第三支各新增一筆支出，再各打開 app 一次；第二支把 app 切到背景再回來，再試著新增這個群組的支出。之後第二支和第三支對調再做一次
- **THEN** 第一支的申請那一列寫著要接手誰，選單寫著對方原本的手機會立刻失去存取權；同意之後它的 Members 仍只有原本那幾位成員，被接手的那一位那一列仍有第二行（GROUPS-24.5）。第三支的 Groups 根畫面出現那個群組，Members 上自己那一列是那位成員的名稱和「(You)」，他以前付的支出仍在他名下；第一支和第三支各自新增的支出在對方的手機上也有。第二支回到 app 之後，群組的卡片上是「Read-only copy」，畫面上是「Another phone took over your place in this group. This copy is read-only and won't update.」，沒有那兩筆新的支出，New Expense 選不到這個群組

### Requirement: SHARING-330.1 接手之後，新手機就是原本那位成員

WHEN 被同意接手的手機加入好了（SHARING-216.1 到 SHARING-219.2），而留下來的成員手機都同步過，the mobile app SHALL 讓每支手機上這個共同帳本一模一樣（sync 的 SYNC-91.1 列的每一項），選的成員仍是原本那一位：他的成員 ID 和名稱不變，群組沒有多出成員，也沒有人成為前成員；他以前的付款和分攤仍在他名下，Balances 上每個人的已付、份額和淨額都和接手之前一樣；新手機上他那一列是他的名稱加上「 (You)」，別的成員手機上他那一列有第二行（GROUPS-24.5；使用者 ID 和新手機一樣的成員手機上沒有，sync 的 SYNC-251.2）。新手機新增的支出別的成員手機都有，別的成員手機新增的它也有。新手機不沿用舊手機的裝置 ID、待上傳的事件和不套用的事件的紀錄（ADR-0047）：它寫的事件，時間戳記的裝置 ID 是它自己的。新手機上原本有這個群組的副本時，匯入的快照取代它（SHARING-289.6）。被接手的舊手機之後可以用新的邀請連結再申請，和別的手機一樣（SHARING-305.1）。

#### Scenario: 新手機是 Dana

- **WHEN** 有 Dana 付 80.00 USD、Taylor、Casey、Blake 和 Dana 分攤的 Supper；新手機申請接手 Dana，申請的名字是「Dana K.」；Taylor 的手機同意接手，新手機得知結果並加入，兩支手機都同步
- **THEN** 新手機上 Brisbane 的成員依序是 Taylor、Casey、Blake 和 Dana，沒有叫「Dana K.」的成員，也沒有前成員；Dana 的成員 ID 是原本的，兩支手機上他存著的使用者 ID 都是新手機的，所以新手機上他是「Dana (You)」，Taylor 的手機上他那一列有第二行（GROUPS-24.5）；兩支手機上 Brisbane 的資料一模一樣，也和接手之前 Taylor 的手機上的一樣：Supper 仍是 Dana 付的，每個人的已付、份額和淨額都沒有變

#### Scenario: 之後各自記帳

- **WHEN** 接著新手機在 Brisbane 新增 Lunch，Taylor 的手機新增 Taxi，兩支手機各同步兩次
- **THEN** 兩支手機都有 Lunch 和 Taxi，各一筆；Lunch 的事件的時間戳記的裝置 ID 是 N；API 上那兩個事件的鑰匙世代都是 2

#### Scenario: 舊手機

- **WHEN** 接著 Dana 的手機重新啟動 app，再試著在 Brisbane 新增支出
- **THEN** API 拒絕它的下載，原因是不是成員；Brisbane 是唯讀副本，橫幅是「Another phone took over your place in this group. This copy is read-only and won't update.」（groups 的 GROUPS-155.5），沒有 Lunch 和 Taxi，沒有「Add expense」；secure store 裡沒有 Brisbane 的群組鑰匙

#### Scenario: 匯入過舊手機的匯出檔的新手機

- **WHEN** 新手機先匯入 Dana 的手機的匯出檔，裡面有個人支出 Coffee，Brisbane 在匯入之後是唯讀副本，原因是授權失效，有一個待上傳的事件；它打開 Brisbane 的新邀請的連結，選「Dana, Already joined」那一列，按「Send Request」，在「Replace This Copy?」按「Send Request」；Taylor 的手機同意接手，新手機得知結果
- **THEN** 新手機上 Brisbane 是共同帳本，不是唯讀副本，Members 上是「Dana (You)」；那個待上傳的事件不在了，沒有上傳；Coffee 還在；之後它在 Brisbane 新增的支出照常上傳，Taylor 的手機收得到

#### Scenario: 舊手機再接手回來

- **WHEN** 新手機接手 Dana 之後，Dana 的手機用 Taylor 的手機建立的新邀請，選「Dana, Already joined」那一列申請；Taylor 的手機同意接手；三支手機都打開 app 一次
- **THEN** Dana 的手機上 Brisbane 又是共同帳本，Members 上是「Dana (You)」；新手機上它成為唯讀副本，橫幅是被接手的那一句；Taylor 的手機的 Members 仍是四位成員，名冊裡代表 Dana 的只有 D

### Requirement: SHARING-363.1 配對碼是 `semove1-`、換機 ID 和新手機的 box 公開金鑰

WHEN 用一個換機 ID 和一把 box 公開金鑰寫出配對碼，the domain package SHALL 回傳 `semove1-<換機 ID>-<公開金鑰的 64 個小寫十六進位字元>`，共 137 個字元；換機 ID 不是 64 個小寫十六進位字元，或公開金鑰不是 32 bytes 時丟出錯誤，不寫出配對碼（SHARING-15.1）。WHEN 讀一段文字是不是配對碼，the domain package SHALL 先去掉裡面每個空白字元（空格、tab 和換行），剩下的剛好是上面的寫法時，它是配對碼，回傳的是它的換機 ID 和公開金鑰的 32 bytes；不然不是配對碼。大寫的十六進位字元、別的開頭和多出來的字元都讓它不是配對碼。配對碼不是連結，裡面沒有秘密：換機 ID 只是房間的名字，公開金鑰可以給任何人。

#### Scenario: 寫出

- **WHEN** 換機 ID 是 32 個 `ab`（64 個字元），公開金鑰是 `0faa684ed28867b97f4a6a2dee5df8ce974e76b7018e3f22a1c4cf2678570f20`
- **THEN** 配對碼是 `semove1-abababababababababababababababababababababababababababababababab-0faa684ed28867b97f4a6a2dee5df8ce974e76b7018e3f22a1c4cf2678570f20`

#### Scenario: 讀回來，貼上時多了空白

- **WHEN** 讀上面那個配對碼；或前後各多一個空格和一個換行的；或第 40 個字元後面多了一個換行的
- **THEN** 都是配對碼，換機 ID 是 32 個 `ab`，公開金鑰是那 32 bytes

#### Scenario: 不是配對碼

- **WHEN** 讀空字串；`semove2-` 開頭、其餘一樣的；換機 ID 少一個字元的；公開金鑰多一個字元的；換機 ID 的一個字元換成大寫 `A` 的；中間的 `-` 換成 `_` 的；最後多了 `!` 的；`https://api.example.com/t#0123456789ABCDEFGHJKMNPQRSTV`；或邀請連結 `https://api.example.com/i/3q2-7wEjRWeJq83vEjRWeA#3q2-7wEjRWeJq83vEjRWeA`
- **THEN** 都不是配對碼

#### Scenario: 寫不出來

- **WHEN** 用 63 個字元的換機 ID、有大寫字母的換機 ID，或 31 bytes、33 bytes 的公開金鑰寫配對碼
- **THEN** 都丟出錯誤

### Requirement: SHARING-364.1 驗證碼是六位數字，從 4 個隨機 bytes 算出，salt 從它導出

WHEN 用 4 個隨機 bytes 算驗證碼，the domain package SHALL 把它們讀成一個高位在前的 32 bit 無號整數：它小於 4,294,000,000 時，驗證碼是它除以 1,000,000 的餘數，寫成六位十進位數字，不足的在前面補 `0`；不然沒有驗證碼，呼叫者換 4 個新的隨機 bytes 再算一次。所以 `000000` 到 `999999` 每一個的機率一樣。bytes 不是剛好 4 個時丟出錯誤（SHARING-15.1）。WHEN 讀一段文字是不是驗證碼，the domain package SHALL 只在它剛好是六個 `0` 到 `9` 的字元時說是。WHEN 從驗證碼導出 box 的 salt，the domain package SHALL 照 SHARING-12.1 導出：密鑰材料是那六個字元，用途是 `shared-expense/transfer/verification/v1`，沒有 salt。

#### Scenario: 算出驗證碼

- **WHEN** 隨機 bytes 是 `00000000`、`0001e240`、`000f4240`、`075bcd15` 或 `fff13d7f`
- **THEN** 驗證碼分別是 `000000`、`123456`、`000000`、`456789` 和 `999999`

#### Scenario: 太大的數要重來

- **WHEN** 隨機 bytes 是 `fff13d80` 或 `ffffffff`
- **THEN** 都沒有驗證碼

#### Scenario: 長度不對的隨機 bytes

- **WHEN** 用 3 個或 5 個 bytes 算驗證碼
- **THEN** 都丟出錯誤

#### Scenario: 是不是驗證碼

- **WHEN** 讀 `482915`、`000000`；`48291`、`4829150`、`48291a`、`482 915`、`４８２９１５`（全形數字）或空字串
- **THEN** 只有前兩個是驗證碼

#### Scenario: salt

- **WHEN** 驗證碼是 `482915`；或 `482916`
- **THEN** salt 分別是 `064d81aca8809e59e46933b576c4b241c2b6350bac82892504e73fc82c21a5dc` 和 `c7b904921cdea336271bea031b2cd23ef9319be2e6ce8f58db1091203c79269f`

### Requirement: SHARING-365.1 打包金鑰裝在給新手機的 box 裡，驗證碼不對就打不開

WHEN 舊手機的 box 私鑰、新手機的 box 公開金鑰、換機 ID、驗證碼、一個 nonce 和一把 32 bytes 的打包金鑰交來，the domain package SHALL 把打包金鑰裝成 box（SHARING-8.1）：情境是 ASCII 的 `shared-expense/transfer/key/v1`、一個換行（`0x0a`）和換機 ID 相連的 bytes；salt 是從驗證碼導出的（SHARING-364.1）；打包金鑰不是 32 bytes、換機 ID 不是 64 個小寫十六進位字元，或驗證碼不是六位數字時丟出錯誤。WHEN 新手機用自己的 box 私鑰、舊手機的 box 公開金鑰、換機 ID 和驗證碼打開一個 box，the domain package SHALL 在它是用同一個換機 ID 和驗證碼、對這把私鑰的公開金鑰裝的，而且裝的剛好是 32 bytes 時，回傳那 32 bytes；別的情況都回報解不開，不回傳任何內容（SHARING-10.1、SHARING-11.1）。

#### Scenario: 裝好的 box

- **WHEN** 舊手機的 box 私鑰是 32 個 `0x11`，新手機的 box 私鑰是 32 個 `0x22`（公開金鑰是 `0faa684ed28867b97f4a6a2dee5df8ce974e76b7018e3f22a1c4cf2678570f20`），換機 ID 是 32 個 `ab`，驗證碼是 `482915`，nonce 是 24 個 `0x33`，打包金鑰是 32 個 `0x44`
- **THEN** box 是 `0133333333333333333333333333333333333333333333333319579c675ded5f2050f6543e9f1bd55d63df934733acef1bd01cad5b8b3bdf30b1723fc4351f5273487b060a32c76b12`，共 73 bytes

#### Scenario: 新手機打開

- **WHEN** 新手機用它的私鑰、舊手機的公開金鑰 `7b4e909bbe7ffe44c465a220037d608ee35897d31ef972f07f74892cb0f73f13`、同一個換機 ID 和 `482915` 打開那個 box
- **THEN** 得到 32 個 `0x44`

#### Scenario: 打不開

- **WHEN** 打開時驗證碼是 `482916`；或換機 ID 是 32 個 `ac`；或舊手機的公開金鑰換成新手機自己的；或用舊手機的私鑰打開；或 box 的最後一個 byte 被改過；或 box 是 0 bytes；或舊手機的公開金鑰是 32 個 `0x00`
- **THEN** 都回報解不開

#### Scenario: 裝的不是 32 bytes

- **WHEN** 一個照同樣的情境和 salt 裝的 box，裝的是 31 bytes
- **THEN** 回報解不開

#### Scenario: 裝不成

- **WHEN** 裝的時候打包金鑰是 31 bytes；或驗證碼是 `48291`；或換機 ID 是 63 個字元
- **THEN** 都丟出錯誤

### Requirement: SHARING-334.1 打包是版本、群組鑰匙和匯出檔連成的一串 bytes

WHEN 把一個匯出檔的 bytes 和一組群組鑰匙寫成打包，the domain package SHALL 回傳依序是這些的 bytes：一個 byte 的格式版本 `0x01`；4 bytes，是下一段的長度，高位在前；群組鑰匙那一段，是 JSON（`JSON.stringify`，沒有多餘的空白）的 UTF-8 編碼，內容是 `{"keys":[…]}`，每一項是 `{"groupId":"<群組 ID>","epoch":<鑰匙世代>,"key":"<那把鑰匙的 64 個小寫十六進位字元>"}`，依群組 ID 由小到大（字元逐一比較），同一個群組的依鑰匙世代由小到大；最後是匯出檔的 bytes。WHEN 讀一串 bytes 是不是打包，the domain package SHALL 只在這些都成立時回傳它的群組鑰匙和匯出檔的 bytes：第一個 byte 是 `0x01`；接著的 4 bytes 說的長度不比剩下的 bytes 多；那一段是 UTF-8 的 JSON，剛好是上面的樣子，沒有別的欄位，群組 ID 是小寫的第 4 版 UUID，鑰匙世代是 1 到 9,007,199,254,740,991 之間的整數，鑰匙是 64 個小寫十六進位字元，同一個群組 ID 和鑰匙世代只出現一次。不然它不是打包。WHEN 算一塊的附加資料，the domain package SHALL 回傳四行 ASCII 文字以換行（`0x0a`）相連、最後一行後面沒有換行的 bytes，依序是 `shared-expense/transfer/v1`、換機 ID，以及這一塊的編號和塊數的十進位寫法。

#### Scenario: 寫成打包再讀回來

- **WHEN** 匯出檔的 bytes 是 `53514c697465`，群組鑰匙是群組 `9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8` 鑰匙世代 2 的 32 個 `0x22` 和鑰匙世代 1 的 32 個 `0x11`，和群組 `1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d` 鑰匙世代 1 的 32 個 `0x33`，依這個順序交來
- **THEN** 打包以 `0x01` 開頭；群組鑰匙那一段是 `{"keys":[{"groupId":"1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d","epoch":1,"key":"3333…"},{"groupId":"9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8","epoch":1,"key":"1111…"},{"groupId":"9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8","epoch":2,"key":"2222…"}]}`，長度的 4 bytes 是它的 bytes 數；最後 6 bytes 是 `53514c697465`。讀回來得到同樣的三把鑰匙和同樣的匯出檔 bytes

#### Scenario: 沒有群組鑰匙，或匯出檔是空的

- **WHEN** 群組鑰匙一把都沒有，匯出檔是 0 bytes
- **THEN** 打包是 `01` `0000000b` 和 `{"keys":[]}` 的 UTF-8 bytes，共 16 bytes；讀回來得到沒有鑰匙和 0 bytes 的匯出檔

#### Scenario: 不是打包

- **WHEN** 讀 0 bytes；只有 `01`；第一個 byte 是 `02` 的打包；長度寫得比剩下的 bytes 多的；群組鑰匙那一段不是 JSON 的；那一段是 `{"keys":[],"seed":"00"}` 的；鑰匙是 63 個十六進位字元的；群組 ID 是大寫的；鑰匙世代是 0 的；或同一個群組 ID 和鑰匙世代出現兩次的
- **THEN** 都不是打包

#### Scenario: 附加資料

- **WHEN** 換機 ID 是 `789828385e23f6f5972eb03bf6ace05482bdd079dbadb7ff9d7461d878c440c4`，編號是 0，塊數是 2
- **THEN** 附加資料是 `shared-expense/transfer/v1`、那個換機 ID、`0` 和 `2` 四行以 `0x0a` 相連的 ASCII bytes，最後沒有換行

### Requirement: SHARING-335.2 換機 API 的請求內容、回應和拒絕的判定

The domain package SHALL 判定一個值是不是換機 API 的某一種請求內容或回應，the API 用它檢查同意和完成換機的請求（SHARING-319.2），手機 app 用它檢查 API 的回應。值剛好有那一種的欄位和型別、沒有別的東西時才是。同意換機的請求內容是 `groups`：1 到 100 項的陣列，每一項剛好有 `groupId`、`epoch` 和 `cursor`，群組 ID 是小寫的第 4 版 UUID、不重複，鑰匙世代是 1 到 9,007,199,254,740,991 之間的整數，cursor 是 0 到 9,007,199,254,740,991 之間的整數。開始了和同意了的回應都是到期的時間 `expiresAtMs`（0 到 9,007,199,254,740,991 之間的整數）。完成換機的請求內容是 `groups`：1 到 100 項的陣列，每一項剛好有 `groupId` 和 `events`，群組 ID 不重複，`events` 是 1 到 100 個照上傳的寫法寫的事件，事件 ID 在整個請求裡不重複（SYNC-53.1）。換機好了的回應是 `groups`，每一項是 `groupId` 和 `events`，`events` 的每一項是事件 ID `id` 和序號 `sequence`。換機 API 自己的拒絕是它的原因：`no-transfer`、`transfer-expired`、`transfer-used`、`transfer-stale` 或 `transfer-taken`，沒有別的欄位；它們的狀態碼依序是 404、410、409、409 和 409。換機 ID 是 64 個小寫十六進位字元。

#### Scenario: 同意換機的請求內容

- **WHEN** 值是 `{"groups":[{"groupId":"9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8","epoch":1,"cursor":0}]}`
- **THEN** 是同意換機的請求內容

#### Scenario: 不是同意換機的請求內容

- **WHEN** 上面的值改掉一處：`groups` 是空的陣列、有 101 項、有兩項同一個群組 ID、有一項多了 `name`、少了 `cursor`、`epoch` 是 0、`epoch` 是 `"1"`、`cursor` 是 -1、`cursor` 是 `0.5`、群組 ID 是大寫的；多了欄位 `count`；或值是 `{}`
- **THEN** 都不是

#### Scenario: 完成換機的請求內容

- **WHEN** 值是 `{"groups":[{"groupId":"9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8","events":[{"id":"<事件 ID>","content":"<內容的十六進位>"}]}]}`
- **THEN** 是完成換機的請求內容

#### Scenario: 不是完成換機的請求內容

- **WHEN** 上面的值改掉一處：`groups` 是空的陣列、有兩項同一個群組 ID；一項的 `events` 是空的陣列、有 101 個事件、多了 `epoch`；兩個群組的事件用了同一個事件 ID；多了欄位 `token`；或多了欄位 `count`
- **THEN** 都不是

#### Scenario: 回應

- **WHEN** 值是 `{"expiresAtMs":1794984120000}`；或 `{"groups":[{"groupId":"9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8","events":[{"id":"<事件 ID>","sequence":1}]}]}`
- **THEN** 分別是開始了或同意了的回應，和換機好了的回應；`{"expiresAtMs":-1}`、`{"expiresAtMs":"1"}`、`{"expiresAtMs":1,"index":0}`、`{}` 和 `{"groups":[{"groupId":"9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8","events":[{"id":"<事件 ID>"}]}]}` 都不是

#### Scenario: 拒絕和狀態碼

- **WHEN** 值是 `{"error":"no-transfer"}`、`{"error":"transfer-expired"}`、`{"error":"transfer-used"}`、`{"error":"transfer-stale"}` 或 `{"error":"transfer-taken"}`
- **THEN** 都是換機 API 的拒絕，狀態碼依序是 404、410、409、409 和 409；`{"error":"no-transfer","retryAfterMs":1}`、`{"error":"too-many-guesses","retryAfterMs":1000}` 和 `{"error":"transfer"}` 都不是

#### Scenario: 換機 ID

- **WHEN** 值是 64 個小寫十六進位字元；63 個；65 個；或 64 個裡有大寫字母
- **THEN** 只有第一個是換機 ID

### Requirement: SHARING-366.1 換機的訊息的判定

The domain package SHALL 判定一段文字是不是兩支手機在換機的房間裡互相送的某一種訊息，手機 app 用它檢查對方送來的每一則文字訊息。文字是 JSON 的物件，剛好有那一種的欄位和型別、沒有別的東西時才是：`{"type":"hello","boxKey":"<64 個小寫十六進位字元>"}`；`{"type":"key","box":"<146 個小寫十六進位字元>"}`；`{"type":"wrong-code"}`；`{"type":"ready"}`；`{"type":"start","count":<1 到 256 之間的整數>}`；`{"type":"ack","index":<0 到 255 之間的整數>}`；`{"type":"done"}`；`{"type":"stop"}`。`type` 的值也定義在 `packages/domain` 的程式裡。一塊的內容不是文字訊息：它是一則二進位訊息，41 到 262,144 bytes。

#### Scenario: 八種訊息

- **WHEN** 文字是 `{"type":"hello","boxKey":"0faa684ed28867b97f4a6a2dee5df8ce974e76b7018e3f22a1c4cf2678570f20"}`；`{"type":"key","box":"<146 個小寫十六進位字元>"}`；`{"type":"wrong-code"}`；`{"type":"ready"}`；`{"type":"start","count":1}`；`{"type":"start","count":256}`；`{"type":"ack","index":0}`；`{"type":"ack","index":255}`；`{"type":"done"}`；或 `{"type":"stop"}`
- **THEN** 都是換機的訊息，種類是它的 `type`

#### Scenario: 不是訊息

- **WHEN** 文字是 `not json`；`[]`；`"hello"`；`{}`；`{"type":"hi"}`；`{"type":"hello"}`；`boxKey` 是 63 個字元或有大寫字母的 `hello`；`box` 是 144 個或 148 個字元的 `key`；`{"type":"start","count":0}`；`{"type":"start","count":257}`；`{"type":"start","count":"2"}`；`{"type":"ack","index":-1}`；`{"type":"ack","index":256}`；`{"type":"ack","index":1.5}`；`{"type":"ready","count":1}`；或 `{"type":"stop","reason":"x"}`
- **THEN** 都不是換機的訊息

### Requirement: SHARING-367.1 新手機開始一個換機

WHEN 一支註冊過的手機送開始換機的請求，API 沒有存著這個換機 ID 的換機，而請求沒有被 SHARING-319.2 拒絕，the API SHALL 在一個 transaction 裡：刪掉這支手機之前開始、還沒完成的每個換機，連同別支手機對它們的同意；記下這個換機，也就是換機 ID、開始它的裝置 ID 和開始的時間（這時 API 的時間）。它回答開始了，回應是 `{"expiresAtMs":<開始的時間加 600,000>}`。WHEN 開始這個換機的手機對它再送一次，而它沒有被 SHARING-313.2 拒絕，the API SHALL 回答一樣，什麼都不改，被同意了之後也是。IF 別支手機對存著的換機 ID 送這個請求，而它沒有被 SHARING-313.2 拒絕，THEN the API SHALL 拒絕，原因是換機被佔用了，什麼都不改。所以一支手機同時只有一個還沒完成的換機：新手機再顯示一次 QR code，前一個就不能用了。API 不看這支手機是不是哪個群組的成員手機。

#### Scenario: 開始

- **WHEN** 新手機開始 X
- **THEN** API 回 200，回應是 `{"expiresAtMs":<T+600,000>}`；資料庫裡有換機 X，開始它的是新手機，沒有手機同意它

#### Scenario: 再送一次

- **WHEN** 新手機開始 X 之後，在 T+500 再送一次；Dana 同意 X 之後，新手機在 T+900 又送一次
- **THEN** 兩次的回應都是 `{"expiresAtMs":<T+600,000>}`；X 仍是 Dana 的手機同意的

#### Scenario: 再開始一個

- **WHEN** Dana 同意 X 之後，新手機送另一個換機 ID Y 的開始換機的請求；再送完成 X 的請求
- **THEN** Y 開始了；資料庫裡找不到 X；完成 X 被拒絕，原因是沒有這個換機，Dana 的手機仍是 Brisbane 的成員手機

#### Scenario: 別支手機的換機不動

- **WHEN** 另一支註冊過的手機開始了它自己的換機 Z；新手機開始 X
- **THEN** Z 還在

#### Scenario: 別支手機用同一個換機 ID

- **WHEN** 新手機開始 X 之後，Casey 的手機送 `PUT /transfers/<X>`
- **THEN** 被拒絕，原因是換機被佔用了（409），回應是 `{"error":"transfer-taken"}`；X 仍是新手機開始的

#### Scenario: 成員手機也能開始

- **WHEN** Casey 的手機送一個新的換機 ID 的開始換機的請求
- **THEN** 開始了

### Requirement: SHARING-368.1 舊手機同意一個換機

WHEN 一支註冊過的手機對別支手機開始的換機送同意的請求，還沒有手機同意那個換機，而請求沒有被 SHARING-311.2、SHARING-313.2 和 SHARING-319.2 拒絕，the API SHALL 在一個 transaction 裡：刪掉這支手機之前同意、還沒完成的每個換機；記下這支手機同意了這個換機、同意的時間（這時 API 的時間），和 `groups` 的每一項的群組 ID、鑰匙世代和 cursor。它回答同意了，回應是 `{"expiresAtMs":<同意的時間加 3,600,000>}`：開始這個換機的手機要在那之前完成它（SHARING-314.2）。WHEN 同意它的手機再送一次，`groups` 和同意時的一樣，順序也一樣，the API SHALL 回答一樣，什麼都不改，群組在那之後變了也一樣：SHARING-311.2 只管要記下同意的那一次，之後變了的由完成換機的請求擋下（SHARING-313.2）；IF `groups` 和同意時的不一樣，THEN the API SHALL 拒絕，原因是內容不對。IF 別支手機已經同意了這個換機，THEN the API SHALL 拒絕，原因是換機被佔用了。被拒絕的請求什麼都不改，這支手機之前同意的換機也還在。同意不動任何群組：成員手機、鑰匙世代和事件都不變，同意的手機照常上傳和下載，到完成換機的請求為止。所以一支舊手機同時只同意一個還沒完成的換機，一個換機只有一支舊手機。

#### Scenario: 同意

- **WHEN** Dana 同意 X
- **THEN** API 回 200，回應是 `{"expiresAtMs":<T+500+3,600,000>}`；資料庫裡換機 X 是 Dana 的手機同意的，Brisbane 那一項的鑰匙世代是 1、cursor 是 0

#### Scenario: 群組不動

- **WHEN** Dana 同意 X 之後，Dana 的手機上傳一個新事件，再從 cursor 0 下載 Brisbane
- **THEN** 都照常；Brisbane 的成員手機仍是 Taylor 的手機、Casey 的手機和 Dana 的手機，不需要換鑰匙

#### Scenario: 再送一次

- **WHEN** Dana 同意 X 之後，Dana 的手機在 T+800 再送同樣的請求
- **THEN** 回應和第一次的一樣

#### Scenario: 群組變了之後再送一次

- **WHEN** Dana 同意 X 之後，Taylor 的手機用換鑰匙的請求移除 Casey 的手機，鑰匙世代成為 2；Dana 的手機在 T+800 再送同樣的請求
- **THEN** 回應和第一次的一樣，不是換機作廢了

#### Scenario: 再送的不一樣

- **WHEN** Dana 同意 X 之後，Dana 的手機再送一次，`cursor` 是 1
- **THEN** 被拒絕，原因是內容不對（400）；資料庫裡 X 的 Brisbane 那一項 cursor 仍是 0

#### Scenario: 兩個群組

- **WHEN** Dana 的手機也是 Tokyo 的成員手機，Tokyo 有三個事件、鑰匙世代是 2；新手機開始 X，Dana 的手機送同意的請求，`groups` 是 Brisbane 的 `{"epoch":1,"cursor":0}` 和 Tokyo 的 `{"epoch":2,"cursor":3}`
- **THEN** 同意了，兩項都記下

#### Scenario: 別支手機先同意了

- **WHEN** 新手機開始 X，Casey 的手機先同意了它；Dana 的手機再送同意的請求
- **THEN** 被拒絕，原因是換機被佔用了（409），回應是 `{"error":"transfer-taken"}`；X 仍是 Casey 的手機同意的

#### Scenario: 再同意另一個

- **WHEN** Dana 同意 X 之後，另一支註冊過的手機開始 Y，Dana 的手機同意 Y；新手機送完成 X 的請求
- **THEN** Y 是 Dana 的手機同意的；資料庫裡找不到 X；完成 X 被拒絕，原因是沒有這個換機

#### Scenario: 被拒絕時之前同意的還在

- **WHEN** Dana 同意 X 之後，另一支註冊過的手機開始 Y，Casey 的手機先同意了 Y；Dana 的手機再同意 Y
- **THEN** 被拒絕，原因是換機被佔用了；X 仍是 Dana 的手機同意的

### Requirement: SHARING-311.2 同意換機時，群組要和這支手機現在在裡面的一樣

IF 同意的請求要記下一筆同意（SHARING-368.1），而 `groups` 列的群組 ID 不是剛好這支手機現在是成員手機的每一個群組，不多也不少；或有一項的 `epoch` 不是那個群組現在的鑰匙世代；或有一項的 `cursor` 比那個群組最新的序號大；或有一個群組需要換鑰匙（SHARING-256.1），THEN the API SHALL 拒絕，原因是換機作廢了；什麼都不改，這支手機之前同意的換機也還在。不是任何群組的成員手機的手機，`groups` 列什麼都對不上，所以同意不了換機。

#### Scenario: 少列或多列了群組

- **WHEN** Dana 的手機也是 Tokyo 的成員手機，它送的同意只列了 Brisbane；或 Dana 的手機只是 Brisbane 的成員手機，它另外列了 Casey 的手機建立的 Tokyo，或還沒有建立的群組
- **THEN** 都被拒絕，原因是換機作廢了（409），回應是 `{"error":"transfer-stale"}`；資料庫裡 X 沒有被同意

#### Scenario: 鑰匙世代或 cursor 對不上

- **WHEN** Brisbane 的鑰匙世代是 2，Dana 的手機列的是 1；或 Brisbane 沒有事件，它列的 `cursor` 是 1
- **THEN** 都被拒絕，原因是換機作廢了

#### Scenario: 群組需要換鑰匙

- **WHEN** Casey 的手機退出了 Brisbane，還沒有手機替它換鑰匙；新手機開始 X，Dana 的手機送同意的請求
- **THEN** 被拒絕，原因是換機作廢了

#### Scenario: 不是成員手機的手機

- **WHEN** 新手機開始 X；另一支註冊過、不是任何群組的成員手機的手機送同意的請求，`groups` 列的是 Brisbane
- **THEN** 被拒絕，原因是換機作廢了

#### Scenario: 之前同意的還在

- **WHEN** Dana 同意 X 之後，Brisbane 換了鑰匙；另一支註冊過的手機開始 Y，Dana 的手機用舊的鑰匙世代同意 Y
- **THEN** 被拒絕；資料庫裡 X 仍是 Dana 的手機同意的

### Requirement: SHARING-313.2 沒有、過期、用過和作廢的換機都不能用

IF 同意、連上或完成換機的請求打的換機 ID，API 沒有存著它的換機；或同意的請求是開始那個換機的手機自己送的；或完成換機的請求不是開始它的手機送的，或還沒有手機同意它，THEN the API SHALL 拒絕，原因是沒有這個換機。IF 那個換機完成過，THEN 開始、同意、連上和完成換機的請求的原因是換機用過了，只有開始它的手機再送完成換機的請求時不同（SHARING-316.2）。IF 還沒有手機同意它，而這時 API 的時間不比它開始的時間加 600,000 早；或有手機同意了，而這時 API 的時間不比同意的時間加 3,600,000 早，THEN 這四種請求的原因是換機過期了。IF 完成換機時，同意它的手機現在是成員手機的群組，不是剛好同意時 `groups` 列的那些；或其中一個群組現在的鑰匙世代不是同意時列的那一個；或其中一個群組需要換鑰匙，THEN 原因是換機作廢了：同意之後有群組換過鑰匙、有成員手機退出，或那支手機加入、離開了群組，都要從新手機再顯示一次 QR code 重來。一個換機有不只一種情況時，原因是這一條先說的那一種。被拒絕的請求什麼都不改：換機還在，到清除刪掉它（sync 的 SYNC-321.2）、開始它的手機再開始一個（SHARING-367.1），或同意它的手機再同意一個（SHARING-368.1）為止。

#### Scenario: 沒有這個換機

- **WHEN** Dana 的手機對 API 沒有存著的換機 ID 送同意的請求；新手機對它連上，再送完成換機的請求
- **THEN** 三個請求都被拒絕，原因是沒有這個換機（404），回應都是 `{"error":"no-transfer"}`

#### Scenario: 開始的手機自己同意

- **WHEN** Casey 的手機開始 X，再自己送同意的請求，`groups` 是 Brisbane 的
- **THEN** 被拒絕，原因是沒有這個換機；X 沒有被同意

#### Scenario: 還沒有手機同意

- **WHEN** 新手機開始 X，沒有手機同意它；新手機送完成 X 的請求
- **THEN** 被拒絕，原因是沒有這個換機；Dana 的手機仍是 Brisbane 的成員手機

#### Scenario: 不是開始它的手機

- **WHEN** Dana 同意 X 之後，另一支註冊過、不是成員手機的手機送完成 X 的請求；Dana 的手機自己也送
- **THEN** 都被拒絕，原因是沒有這個換機；Brisbane 的成員手機沒有變。接著新手機完成 X，換機好了

#### Scenario: 十分鐘內沒有手機同意

- **WHEN** 新手機開始 X；Dana 的手機在 T+600,000 送同意的請求；新手機在 T+600,000 連上 X，再送一次開始 X 的請求
- **THEN** 三個請求都被拒絕，原因是換機過期了（410），回應是 `{"error":"transfer-expired"}`

#### Scenario: 十分鐘的最後一毫秒

- **WHEN** 新手機開始 X；Dana 的手機在 T+599,999 送同意的請求
- **THEN** 同意了，回應是 `{"expiresAtMs":<T+599,999+3,600,000>}`

#### Scenario: 同意之後是一小時

- **WHEN** Dana 同意 X；新手機在 T+500+3,599,999 連上 X；在 T+500+3,600,000 再連上一次，再送完成 X 的請求
- **THEN** 第一次連上了；後兩個請求都被拒絕，原因是換機過期了；Dana 的手機仍是 Brisbane 的成員手機

#### Scenario: 用過

- **WHEN** 新手機完成 X 之後，Dana 的手機再送同意 X 的請求；Casey 的手機連上 X；新手機再送開始 X 的請求
- **THEN** 三個請求都被拒絕，原因是換機用過了（409），回應是 `{"error":"transfer-used"}`；Brisbane 的成員手機仍是 Taylor 的手機、Casey 的手機和新手機

#### Scenario: 群組換過鑰匙

- **WHEN** Dana 同意 X 之後，Taylor 的手機用換鑰匙的請求移除 Casey 的手機，鑰匙世代成為 2；新手機送完成 X 的請求
- **THEN** 被拒絕，原因是換機作廢了（409），回應是 `{"error":"transfer-stale"}`；Dana 的手機仍是成員手機，新手機不是

#### Scenario: 有手機退出、群組還沒換鑰匙

- **WHEN** Dana 同意 X 之後，Casey 的手機退出 Brisbane；新手機送完成 X 的請求
- **THEN** 被拒絕，原因是換機作廢了

#### Scenario: 舊手機加入或離開了群組

- **WHEN** Dana 同意 X 之後，Dana 的手機被同意加入 Tokyo；或 Taylor 的手機移除了 Dana 的手機；新手機送完成 X 的請求
- **THEN** 都被拒絕，原因是換機作廢了

#### Scenario: 用過又過期

- **WHEN** 新手機完成 X；Casey 的手機在 T+2H 連上 X
- **THEN** 被拒絕，原因是換機用過了

### Requirement: SHARING-369.1 換機的連線：開始它的手機是收的一邊，別的手機是送的一邊

WHEN 一支註冊過的手機送連上一個換機的請求，也就是 `GET /transfers/<換機 ID>/socket` 的 WebSocket 升級請求，而它沒有被 SHARING-313.2 和 SHARING-319.2 拒絕，the API SHALL 回 101，把這條連線交給這個換機的房間：開始這個換機的手機是收的一邊，別的手機是送的一邊，不必是任何群組的成員手機，也不必同意過。升級請求是簽名的請求，和別的請求通過一樣的檢查（SHARING-31.2），算在這支手機一分鐘的 60 個請求裡（SHARING-37.1）；連上之後的訊息不簽名，也不算在裡面。回的 101 不帶 `Sec-WebSocket-Extensions`，請求要求了壓縮也一樣：房間轉送的是密文，壓不小。IF 房間裡那一邊已經有一條連線，THEN the API SHALL 拒絕這個請求，原因是換機被佔用了，原本那條連線不受影響。IF 送的一邊要連上時，收的一邊沒有連著，THEN the API SHALL 拒絕，原因是沒有這個換機。被拒絕的請求得到的是那個拒絕的狀態碼和內容，不是 101。

#### Scenario: 兩邊連上

- **WHEN** 新手機開始 X 之後連上 X；Dana 的手機再連上 X
- **THEN** 兩個請求都得到 101，兩條連線都開著

#### Scenario: 沒有簽名

- **WHEN** 新手機開始 X 之後，一個沒有簽名欄位的 `GET /transfers/<X>/socket` 升級請求到了
- **THEN** 照 SHARING-32.1 被拒絕，不是 101

#### Scenario: 送的一邊先到

- **WHEN** 新手機開始 X，還沒有連上；Dana 的手機連上 X
- **THEN** 被拒絕，原因是沒有這個換機（404）

#### Scenario: 第二支送的手機

- **WHEN** 新手機和 Dana 的手機都連著 X；Casey 的手機連上 X
- **THEN** 被拒絕，原因是換機被佔用了（409），回應是 `{"error":"transfer-taken"}`；Dana 的手機的連線還開著，它送的訊息新手機照常收到

#### Scenario: 開始的手機連兩次

- **WHEN** 新手機連著 X，再連上一次
- **THEN** 第二個請求被拒絕，原因是換機被佔用了；第一條連線還開著

#### Scenario: 不是成員手機的手機也能是送的一邊

- **WHEN** 新手機連著 X；另一支註冊過、不是任何群組的成員手機的手機連上 X
- **THEN** 得到 101

#### Scenario: 不協商壓縮

- **WHEN** 新手機連上 X，升級請求帶著 `Sec-WebSocket-Extensions: permessage-deflate; client_max_window_bits`
- **THEN** 得到 101，回應沒有 `Sec-WebSocket-Extensions`

#### Scenario: 算一個請求

- **WHEN** 新手機註冊滿一分鐘之後，在同一分鐘內連同開始 X 的請求一共送了 59 個請求，再連上 X；連上之後送 100 則訊息，再送一個別的請求
- **THEN** 連上了；最後那個請求被拒絕，原因是請求太多：升級請求是第 60 個，訊息不算

### Requirement: SHARING-370.1 房間把一邊的訊息原樣轉給另一邊，一邊關了另一邊也關

WHILE 一個換機的房間兩邊都連著，the API SHALL 把一邊送來的每一則訊息原樣送給另一邊，除了 SHARING-371.1 不轉送的：文字訊息還是文字訊息，二進位訊息還是二進位訊息，內容一個 byte 都不變，順序和送來的一樣。API 不解讀訊息的內容，也不存。WHEN 一邊的連線關閉，不管是誰關的、為什麼關，the API SHALL 關閉另一邊的連線；房間關閉一條連線時，那一邊就空出來，不等連線真的斷了，所以接著的升級請求不會因為它得到換機被佔用了（SHARING-369.1）。收的一邊在送的一邊連上之前送的訊息不轉送，也不留到之後。

#### Scenario: 轉送

- **WHEN** 新手機和 Dana 的手機都連著 X；Dana 的手機送文字訊息 `{"type":"hello","boxKey":"<64 個十六進位字元>"}`，新手機送文字訊息 `{"type":"ready"}`，Dana 的手機送一則 300 bytes 的二進位訊息
- **THEN** 新手機依序收到那則文字訊息和那 300 bytes 的二進位訊息，內容一模一樣；Dana 的手機收到 `{"type":"ready"}`

#### Scenario: 不解讀

- **WHEN** Dana 的手機送文字訊息 `not json`，和 41 個 `0x00` 的二進位訊息
- **THEN** 新手機都原樣收到

#### Scenario: 一邊關了

- **WHEN** 兩邊都連著，Dana 的手機關閉連線；或新手機關閉連線
- **THEN** 另一邊的連線也關閉

#### Scenario: 之前的訊息不留

- **WHEN** 新手機連著 X，送了文字訊息 `early`；Dana 的手機連上，送 `{"type":"stop"}`；新手機再送 `{"type":"ready"}`
- **THEN** 新手機收到 `{"type":"stop"}`；Dana 的手機收到的第一則訊息是 `{"type":"ready"}`，不是 `early`

#### Scenario: 關了之後重新連上

- **WHEN** 兩邊都連著 X，Dana 的手機關閉連線；新手機再連上 X，Dana 的手機再連上 X
- **THEN** 兩個請求都得到 101：關了的連線不佔著那一邊

### Requirement: SHARING-371.1 房間裡最多一塊在等，超過限制就關閉兩條連線

The API SHALL 讓一個換機的房間裡，送的一邊的二進位訊息一次只有一則在等收的一邊：它轉送一則二進位訊息之後，收的一邊送來任何一則訊息之前，送的一邊又送來二進位訊息時，不轉送那一則，並關閉兩條連線。IF 任何一邊送的一則文字訊息超過 1,024 bytes，或送的一邊的一則二進位訊息不到 41 bytes 或超過 262,144 bytes，或收的一邊送了二進位訊息，或任何一條連線送來的訊息超過 300 則，THEN the API SHALL 不轉送那一則，並關閉兩條連線。所以不管手機的資料多大、收的一邊多慢，房間裡等著的不超過一塊。房間不數塊數：一個換機最多 256 塊是手機自己守的（SHARING-342.2、SHARING-366.1），300 則只是擋住送個不停的連線。

#### Scenario: 一塊確認了才有下一塊

- **WHEN** 兩邊都連著 X；Dana 的手機送一則 300 bytes 的二進位訊息，新手機送 `{"type":"ack","index":0}`，Dana 的手機再送一則 100 bytes 的二進位訊息
- **THEN** 新手機收到兩則二進位訊息，連線都還開著

#### Scenario: 沒等確認就送下一塊

- **WHEN** Dana 的手機接連送兩則二進位訊息，新手機什麼都沒有送
- **THEN** 新手機只收到第一則；兩條連線都關閉

#### Scenario: 收的一邊送什麼都算

- **WHEN** Dana 的手機送一則二進位訊息，新手機送文字訊息 `x`，Dana 的手機再送一則二進位訊息
- **THEN** 新手機收到兩則二進位訊息

#### Scenario: 大小的邊界

- **WHEN** Dana 的手機送 1,024 bytes 的文字訊息；或 41 bytes 的二進位訊息；或 262,144 bytes 的二進位訊息
- **THEN** 新手機都收到，連線還開著

#### Scenario: 太大或太小

- **WHEN** Dana 的手機送 1,025 bytes 的文字訊息；或 40 bytes 的二進位訊息；或 262,145 bytes 的二進位訊息
- **THEN** 新手機都沒有收到那一則；兩條連線都關閉

#### Scenario: 收的一邊送二進位訊息

- **WHEN** 新手機送一則 100 bytes 的二進位訊息
- **THEN** Dana 的手機沒有收到；兩條連線都關閉

#### Scenario: 第 301 則

- **WHEN** Dana 的手機送了 300 則文字訊息 `x`，再送第 301 則
- **THEN** 新手機收到 300 則；兩條連線都關閉

#### Scenario: 收的一邊也一樣

- **WHEN** 新手機送 1,025 bytes 的文字訊息；或新手機送了 300 則文字訊息 `x`，再送第 301 則
- **THEN** Dana 的手機都沒有收到那一則；兩條連線都關閉

### Requirement: SHARING-314.2 完成換機：同一個請求裡把舊手機換成新手機

WHEN 開始一個換機的手機送完成換機的請求，而它沒有被 SHARING-313.2、SHARING-315.2 和 SHARING-319.2 拒絕，the API SHALL 在同一個 transaction 裡做完這幾件事，不會只做一部分。對那個換機的每個群組：把請求裡那個群組的事件照上傳存下（SYNC-50.1、SYNC-51.1），上傳的裝置是送請求的這支手機，鑰匙世代是群組現在的鑰匙世代，收到時間是這時 API 的時間；讓同意換機的手機不再是這個群組的成員手機，和換鑰匙的請求移除它時一樣（SHARING-250.1）：它在這個群組的進度、它是不是在等快照、給它的快照、給它的鑰匙的 box 和它的交接都不再存著，並記下它是被換機取代的手機（SHARING-317.1）；把送請求的手機記成這個群組的成員手機，它的進度是同意時那個群組的 `cursor` 和這時 API 的時間（SYNC-58.1），API 記著它是這個群組被接手或被換機取代的手機時，不再記著；把群組記成需要換鑰匙（SHARING-256.1）。另外記下這個換機完成過，和完成的時間。它回答換機好了，回應是 `{"groups":[…]}`，依請求的順序，每一項是群組 ID 和請求裡那個群組每個事件的序號。所以沒有哪一刻兩支手機同時是成員手機，也沒有哪一刻舊手機還能上傳和下載、新手機卻還不是成員手機；群組的成員手機一樣多；舊手機知道的那把鑰匙，在留下來的成員手機替群組換過鑰匙之前（SHARING-275.1），不會再加密任何新的事件：需要換鑰匙的群組不收上傳。API 不知道這兩支手機代表誰，也沒有經手過它打得開的資料：它只知道舊手機同意了，而送請求的是開始這個換機的手機。同意換機的手機的裝置身分、它在別的請求裡的資格都不變。

#### Scenario: 新手機完成 X

- **WHEN** 新手機完成 X
- **THEN** API 回 200，回應是 `{"groups":[{"groupId":"9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8","events":[{"id":"<E 的事件 ID>","sequence":1}]}]}`；Brisbane 的成員手機是 Taylor 的手機、Casey 的手機和新手機，鑰匙世代仍是 1，需要換鑰匙

#### Scenario: 新手機下載得到事件，上傳要等換鑰匙

- **WHEN** 接著新手機從 cursor 0 下載 Brisbane，再上傳一個新事件
- **THEN** 下載得到 E，它的序號是 1，上傳的裝置 ID 是新手機的，鑰匙世代是 1，收到時間是 T+1,000；上傳被拒絕，原因是需要換鑰匙，回應列出 Taylor 的手機、Casey 的手機和新手機

#### Scenario: 舊手機立刻失去存取權

- **WHEN** 接著 Dana 的手機上傳一個新事件，再從 cursor 0 下載 Brisbane
- **THEN** 兩個請求都被拒絕，原因是不是成員（403）

#### Scenario: 換鑰匙之後照常

- **WHEN** 接著新手機送換鑰匙的請求，`epoch` 是 2，`remove` 是空的，`boxes` 是給 Taylor 的手機、Casey 的手機和新手機的；再用鑰匙世代 2 上傳一個新事件
- **THEN** 換好了；事件存下，序號是 2

#### Scenario: 進度是同意時的 cursor

- **WHEN** Brisbane 有三個事件；新手機開始 X，Dana 的手機同意 X，`cursor` 是 2；新手機完成 X
- **THEN** E 的序號是 4；資料庫裡新手機在 Brisbane 的進度是 cursor 2 和這時 API 的時間，沒有 Dana 的手機的進度

#### Scenario: 兩個群組

- **WHEN** Dana 的手機也是 Tokyo 的成員手機，它的同意列了兩個群組；新手機送完成換機的請求，`groups` 依序是 Tokyo 的事件 F 和 Brisbane 的事件 E
- **THEN** 換機好了，回應依序是 Tokyo 的 F 和 Brisbane 的 E 的序號；新手機是兩個群組的成員手機，Dana 的手機都不是，兩個群組都需要換鑰匙

#### Scenario: 舊手機留下的快照和 box

- **WHEN** API 存著給 Dana 的手機的完整快照和一次更早的換鑰匙留給它的 box；新手機完成 X
- **THEN** 資料庫裡找不到那份快照任何一塊的內容和那個 box

#### Scenario: 舊手機在等快照

- **WHEN** Dana 的手機在等快照，Taylor 的手機下載的一頁的 `x-snapshot-needed-by` 有它的裝置 ID；新手機完成 X，之後 Taylor 的手機再下載
- **THEN** 那一頁的 `x-snapshot-needed-by` 沒有 Dana 的手機的裝置 ID

#### Scenario: 有 20 支成員手機的群組

- **WHEN** Brisbane 有 20 支成員手機，Dana 的手機是其中一支；新手機完成 X
- **THEN** 換機好了，不是成員手機滿了；Brisbane 仍有 20 支成員手機

#### Scenario: 邀請和申請還在

- **WHEN** Brisbane 有代號 A 的有效邀請，別的手機在它底下送出了申請 Q；新手機完成 X
- **THEN** 讀代號 A 仍得到名片，列出申請仍得到 Q

#### Scenario: 舊手機在別的地方照常

- **WHEN** 新手機完成 X 之後，Dana 的手機建立一個新的群組，上傳一個事件
- **THEN** 都照常：它的裝置身分沒有變

### Requirement: SHARING-315.2 完成換機的請求被拒絕時什麼都不改

IF 完成換機的請求有下面任何一種情況，THEN the API SHALL 拒絕，原因是那一種的，什麼都不改：每個群組的成員手機、鑰匙世代、事件和需不需要換鑰匙，和換機和它的同意，都和這個請求到之前一樣，同意換機的手機仍可以上傳和下載。`groups` 列的群組 ID 不是剛好同意時列的那些，不多也不少：內容不對。送請求的手機已經是其中一個群組的成員手機：已經是成員。請求帶的事件存下之後，有一個群組存著的事件的大小會超過上限：群組滿了（SYNC-56.1）。完成換機不看群組有幾支成員手機（SHARING-178.1）：它換掉一支，成員手機不會變多。

#### Scenario: 群組對不上

- **WHEN** Dana 的手機的同意列了 Brisbane 和 Tokyo；新手機送完成換機的請求，`groups` 只有 Brisbane；或另外多了第三個群組
- **THEN** 都被拒絕，原因是內容不對（400）；兩個群組的成員手機都沒有變

#### Scenario: 已經是成員

- **WHEN** Casey 的手機開始 X，Dana 的手機同意 X；Casey 的手機送完成 X 的請求
- **THEN** 被拒絕，原因是已經是成員（409），回應是 `{"error":"already-a-member"}`；Brisbane 的成員手機沒有變，E 沒有存下

#### Scenario: 群組滿了

- **WHEN** Brisbane 存著的事件離上限剩 100 bytes；新手機完成 X
- **THEN** 被拒絕，原因是群組滿了（413）；Dana 的手機仍是成員手機，新手機不是

#### Scenario: 一個群組滿了，另一個也不動

- **WHEN** Dana 的手機的同意列了 Brisbane 和 Tokyo，Tokyo 存著的事件離上限剩 100 bytes；新手機送完成換機的請求
- **THEN** 被拒絕，原因是群組滿了；Brisbane 的事件沒有存下，兩個群組的成員手機都沒有變

#### Scenario: 被拒絕之後還能完成

- **WHEN** 新手機送完成 X 的請求，`groups` 另外多了一個群組，被拒絕；接著送對的
- **THEN** 換機好了

### Requirement: SHARING-316.2 完成換機的手機再送一次，得到一樣的回答

WHEN 完成過一個換機的那支手機，再對它送完成換機的請求，`groups` 列的群組和事件 ID 和它完成時的一樣，the API SHALL 回答換機好了，回應和第一次的一樣：每個事件的序號是它存下時的序號；什麼都不改，事件不再存一次，群組不因此又需要換鑰匙。所以新手機沒有收到回應時，再送就知道其實已經成功。API 記著它完成時替每個群組存下的每個事件的事件 ID 與序號，到清除刪掉這筆紀錄為止（sync 的 SYNC-322.2）：只要這支手機還是那個換機的任何一個群組的成員手機，紀錄就留著，不管過了多久，也不管那些事件是不是已經被清除刪掉。IF `groups` 列的群組不一樣，或有一個群組的事件 ID 不是剛好它完成時替那個群組存下的那些，THEN the API SHALL 拒絕，原因是內容不對。別支手機得到的是沒有這個換機（SHARING-313.2）。

#### Scenario: 回應沒送到

- **WHEN** 新手機完成 X；它在 T+2,000 再送一次同樣的請求
- **THEN** 回應和第一次的一模一樣；Brisbane 仍只有 E 一個事件

#### Scenario: 換過鑰匙、過了一小時之後再送

- **WHEN** 新手機完成 X 之後替 Brisbane 換了鑰匙；它在 T+2H 再送一次同樣的請求
- **THEN** 回應和第一次的一樣，不是換機過期了，也不是換機作廢了；Brisbane 的鑰匙世代仍是 2，不需要換鑰匙

#### Scenario: 帶了別的事件

- **WHEN** 新手機完成 X 之後再送一次，事件換成另一個事件 ID 的
- **THEN** 被拒絕，原因是內容不對；那個事件沒有存下

#### Scenario: 別支手機

- **WHEN** 新手機完成 X 之後，Casey 的手機用同樣的內容送完成 X 的請求
- **THEN** 被拒絕，原因是沒有這個換機

### Requirement: SHARING-317.1 被換機取代的手機對那些群組的上傳和下載，回應說它被換機取代了

WHEN 完成換機的請求換掉了一支手機（SHARING-314.2），the API SHALL 從那個 transaction 起，對那個換機的每個群組，把它和被接手的手機一樣對待（SHARING-305.1），只有 `x-replaced` 的值不同：它對這個群組的每個請求都被拒絕，原因是不是成員，狀態碼和內容和從來不是成員手機的手機得到的一模一樣；它的上傳和下載這樣被拒絕時，回應另外帶著標頭 `x-replaced`，值是 `transfer`；別的請求被這樣拒絕時不帶，退出也不帶。API 記到這兩件事之一發生為止：那支手機又成為這個群組的成員手機（被同意、接手別人，或換機搬進來），或這個群組被刪除；清除不因為過了多久而刪它（sync 的 SYNC-141.6）。一支手機在一個群組最多記著一種：後來的蓋掉先前的。

#### Scenario: 被換機取代之後上傳和下載

- **WHEN** 新手機完成 X 之後，Dana 的手機對 Brisbane 上傳一個事件，再從 cursor 0 下載；一支註冊過、從來不是成員手機的手機送同樣的兩個請求
- **THEN** 四個請求都被拒絕，原因是不是成員（403），內容都是 `{"error":"not-a-member"}`；Dana 的手機得到的兩個回應有標頭 `x-replaced: transfer`，另一支手機得到的沒有這個標頭

#### Scenario: 別的請求

- **WHEN** 新手機完成 X 之後，Dana 的手機對 Brisbane 送：問有沒有快照、建立邀請、列出申請、換鑰匙、拿鑰匙、列出成員手機和退出
- **THEN** 七個請求都被拒絕，原因是不是成員，都沒有 `x-replaced`

#### Scenario: 兩個群組都記著

- **WHEN** Dana 的手機的換機列了 Brisbane 和 Tokyo；新手機完成它之後，Dana 的手機各從 cursor 0 下載兩個群組
- **THEN** 兩個回應都有 `x-replaced: transfer`

#### Scenario: 一年之後

- **WHEN** 新手機在 T+1,000 完成 X；在 T+365D 清除；之後 Dana 的手機從 cursor 0 下載 Brisbane
- **THEN** 被拒絕，原因是不是成員，回應仍有 `x-replaced: transfer`

#### Scenario: 搬回去

- **WHEN** 新手機完成 X 並替 Brisbane 換了鑰匙之後，Dana 的手機開始另一個換機 Y，新手機同意 Y，Dana 的手機完成 Y；之後兩支手機各從 cursor 0 下載 Brisbane
- **THEN** 新手機被拒絕，回應有 `x-replaced: transfer`；Dana 的手機得到一頁

#### Scenario: 被換機取代之後又被接手

- **WHEN** 新手機完成 X 並替 Brisbane 換了鑰匙之後，Dana 的手機被同意加入 Brisbane，之後又被接手的請求移除；它從 cursor 0 下載 Brisbane
- **THEN** 回應的 `x-replaced` 是 `takeover`

### Requirement: SHARING-319.2 換機 API 的請求寫得不對，和有不只一個問題時的原因

IF 換機 API 的請求寫得不對，THEN the API SHALL 拒絕，原因是內容不對，什麼都不改：路徑裡的換機 ID 不是 64 個小寫十六進位字元；網址帶了查詢；開始換機的請求帶了內容；同意或完成換機的請求內容不是 JSON，或不是 SHARING-335.2 說的那一種；連上的請求不是 WebSocket 的升級請求。IF 一個請求有不只一個問題，THEN the API SHALL 回答下面最先符合的原因：先是對簽名的請求的檢查（SHARING-31.2）；再來是寫得不對；再來是沒有這個換機；再來是換機用過了，只有開始它的手機送完成換機的請求時不是拒絕，照 SHARING-316.2 回答，不再往下看；再來是換機過期了（這三個都照 SHARING-313.2）。之後，開始換機是換機被佔用了（SHARING-367.1）；同意依序是換機被佔用了、再送的和同意時不一樣（SHARING-368.1）和換機作廢了（SHARING-311.2）；連上是那一邊已經連著，或收的一邊沒有連著（SHARING-369.1）；完成換機依序是換機作廢了（SHARING-313.2）、群組對不上、已經是成員和群組滿了（SHARING-315.2）。

#### Scenario: 路徑寫得不對

- **WHEN** 新手機送 `PUT /transfers/<63 個十六進位字元>`、`PUT /transfers/<X 的大寫>`、`PUT /transfers/<X>?a=1`、`POST /transfers/<X>/approval?a=1`、`POST /transfers/<X>/finish?a=1`，和 `GET /transfers/<X>/socket?a=1` 的升級請求
- **THEN** 都被拒絕，原因是內容不對（400）；資料庫裡沒有換機 X

#### Scenario: 內容寫得不對

- **WHEN** 新手機送 `PUT /transfers/<X>`，內容是 `{}`；新手機開始 X 之後，Dana 的手機送 `POST /transfers/<X>/approval`，內容是 `not json`、`{}`，或 `groups` 是空的陣列的；Dana 同意 X 之後，新手機送 `POST /transfers/<X>/finish`，內容是 `{}`，或多了 `token` 的
- **THEN** 都被拒絕，原因是內容不對；帶了內容的那個開始換機的請求沒有開始 X

#### Scenario: 不是升級請求

- **WHEN** 新手機開始 X 之後，送一個簽名的、不是升級請求的 `GET /transfers/<X>/socket`
- **THEN** 被拒絕，原因是內容不對（400）

#### Scenario: 寫得不對比沒有這個換機先

- **WHEN** Dana 的手機對 API 沒有存著的換機 ID 送同意的請求，內容是 `{}`
- **THEN** 被拒絕，原因是內容不對

#### Scenario: 過期又被佔用

- **WHEN** 新手機開始 X；Casey 的手機在 T+600,000 送 `PUT /transfers/<X>`
- **THEN** 被拒絕，原因是換機過期了，不是換機被佔用了

#### Scenario: 被佔用又作廢

- **WHEN** 新手機開始 X，Casey 的手機先同意了它；Dana 的手機送同意的請求，`epoch` 是 2
- **THEN** 被拒絕，原因是換機被佔用了，不是換機作廢了

#### Scenario: 再送的不一樣，剛好也作廢了

- **WHEN** Dana 同意 X 之後，Taylor 的手機移除 Casey 的手機，鑰匙世代成為 2；Dana 的手機再送同意的請求，`epoch` 是 2
- **THEN** 被拒絕，原因是內容不對，不是同意了

#### Scenario: 過期又作廢

- **WHEN** Dana 同意 X 之後，Taylor 的手機移除 Casey 的手機，鑰匙世代成為 2；新手機在 T+500+3,600,000 送完成 X 的請求
- **THEN** 被拒絕，原因是換機過期了，不是換機作廢了

#### Scenario: 作廢，群組也對不上

- **WHEN** Dana 同意 X 之後，Casey 的手機退出 Brisbane；新手機送完成 X 的請求，`groups` 另外多了一個群組
- **THEN** 被拒絕，原因是換機作廢了，不是內容不對

#### Scenario: 群組對不上，送的又是成員手機

- **WHEN** Casey 的手機開始 X，Dana 的手機同意 X；Casey 的手機送完成 X 的請求，`groups` 另外多了一個群組
- **THEN** 被拒絕，原因是內容不對，不是已經是成員

#### Scenario: 已經是成員，群組也滿了

- **WHEN** Brisbane 存著的事件離上限剩 100 bytes；Casey 的手機開始 X，Dana 的手機同意 X；Casey 的手機送完成 X 的請求
- **THEN** 被拒絕，原因是已經是成員，不是群組滿了

### Requirement: SHARING-329.2 關於換機，API 只存換機 ID、裝置 ID、時間和群組的三項，房間轉送的都不存

The API SHALL 關於一個換機只存這些：換機 ID；開始它的裝置 ID 和開始的時間；同意它的裝置 ID、同意的時間，和每個群組的群組 ID、鑰匙世代和 cursor；它完成過時，完成的時間，和它替每個群組存下的每個事件的事件 ID 與序號；以及 SHARING-314.2 說的群組的變動，和每支被換機取代的手機的群組 ID 和裝置 ID。房間轉送的訊息一則都不存，不論是文字還是二進位：手機的 box 公開金鑰、裝著打包金鑰的 box 和每一塊的內容都不在資料庫裡。請求的其他標頭不存；被拒絕的請求帶的內容不存。打包金鑰和驗證碼不在任何請求和訊息裡，所以 API 解不開任何一塊。刪除了的換機不留在資料庫裡。

#### Scenario: 轉送之後的資料庫

- **WHEN** 新手機和 Dana 的手機連著 X，請求帶著 `User-Agent: DanasPhone/1.0`；Dana 的手機送 `{"type":"hello","boxKey":"<B 的十六進位>"}`、`{"type":"key","box":"<K 的十六進位>"}` 和一則內容是 C 的二進位訊息，B 是 32 bytes、K 是 73 bytes、C 是 300 bytes 的隨機 bytes，新手機都收到了
- **THEN** 資料庫裡找不到 B、K、C 和 `DanasPhone`，不論是原始的 bytes、十六進位還是 Base64

#### Scenario: 完成之後的資料庫

- **WHEN** 新手機完成 X
- **THEN** 資料庫裡找得到 X、新手機的裝置 ID 和 E 的內容

#### Scenario: 被拒絕的請求

- **WHEN** Dana 同意 X 之後，新手機送完成 X 的請求，`groups` 另外多了一個群組，那個群組的事件是 F
- **THEN** 資料庫裡找不到 F 的內容

#### Scenario: 被取代的換機

- **WHEN** Dana 同意 X 之後，新手機開始另一個換機 Y
- **THEN** 資料庫裡找不到 X，不論是文字還是它的 32 bytes

### Requirement: SHARING-336.2 同樣的路徑配上別的方法，不是換機的請求

IF 簽名的請求打 `/transfers/<換機 ID>`、`/transfers/<換機 ID>/approval`、`/transfers/<換機 ID>/socket` 或 `/transfers/<換機 ID>/finish`，而方法不是那個路徑的請求用的那一個（依序是 `PUT`、`POST`、`GET` 和 `POST`），THEN the API SHALL 把它當成路徑沒有路由的請求，回答找不到，什麼都不改。`HEAD` 也一樣。`/transfers/<換機 ID>/chunks/<編號>` 和 `/t` 也沒有路由。

#### Scenario: 別的方法

- **WHEN** Dana 同意 X 之後，新手機對 `/transfers/<X>` 送 `GET`、`POST`、`DELETE` 和 `HEAD`，對 `/transfers/<X>/approval` 送 `GET`、`PUT`、`DELETE` 和 `HEAD`，對 `/transfers/<X>/socket` 送 `POST`、`PUT`、`DELETE` 和 `HEAD`，對 `/transfers/<X>/finish` 送 `GET`、`PUT`、`DELETE` 和 `HEAD`
- **THEN** 十六個請求都得到找不到（404），不是任何一種拒絕；X 和 Dana 的手機的同意都還在，Dana 的手機仍是成員手機

#### Scenario: 以前的路徑

- **WHEN** 新手機送簽名的 `GET /transfers/<X>/chunks/0` 和 `PUT /transfers/<X>/chunks/0`；有人送沒有簽名的 `GET /t`
- **THEN** 前兩個得到找不到（404）；第三個照 SHARING-32.1 被拒絕，不是下載頁

### Requirement: SHARING-337.2 同時到的完成換機和別的請求，結果和一個接一個到的一樣

WHEN 完成換機的請求和別的請求同時到——同一個請求再送一次、那些群組的換鑰匙、接手、同意加入、退出、上傳和下載，或同意換機的手機同意另一個換機——the API SHALL 讓結果和它們一個接一個到的某一種順序一樣：一個換機最多完成一次；同意換機的手機在每個群組裡，要嘛還是成員手機、新手機不是，要嘛反過來，沒有哪個群組換了、另一個沒換；請求都有回答，不會互相卡住。WHEN 兩支手機同時同意同一個換機，the API SHALL 只記下一支的同意。

#### Scenario: 同一個請求同時到兩次

- **WHEN** Dana 同意 X 之後，新手機同時送兩個一樣的完成 X 的請求
- **THEN** 兩個都得到換機好了，回應一樣；Brisbane 只有 E 一個事件，三支成員手機是 Taylor 的手機、Casey 的手機和新手機

#### Scenario: 完成和換鑰匙同時到

- **WHEN** Dana 同意 X 之後，新手機送完成 X 的請求，Taylor 的手機同時送移除 Casey 的手機的換鑰匙的請求
- **THEN** 兩種結果之一：換機好了，換鑰匙被拒絕，原因是成員手機不一樣；或換鑰匙好了，完成換機被拒絕，原因是換機作廢了，Dana 的手機仍是成員手機

#### Scenario: 完成和舊手機同意另一個換機同時到

- **WHEN** Dana 同意 X 之後，另一支註冊過的手機開始 Y；新手機送完成 X 的請求，Dana 的手機同時送同意 Y 的請求
- **THEN** 兩種結果之一：換機好了，同意 Y 被拒絕，原因是換機作廢了；或 Y 被同意了，完成 X 被拒絕，原因是沒有這個換機，Dana 的手機仍是成員手機

#### Scenario: 兩個群組的換機和其中一個群組的退出同時到

- **WHEN** Dana 的手機的同意列了 Brisbane 和 Tokyo；新手機送完成它的請求，Casey 的手機同時退出 Brisbane
- **THEN** 兩個請求都有回答；新手機要嘛是兩個群組的成員手機，要嘛都不是

#### Scenario: 兩支手機同時同意

- **WHEN** 新手機開始 X；Dana 的手機和 Casey 的手機同時送同意 X 的請求
- **THEN** 剛好一個得到同意了，另一個被拒絕，原因是換機被佔用了；資料庫裡 X 只有一支手機的同意

### Requirement: SHARING-340.2 Move to a New Phone 照這支手機在不在共同帳本裡顯示

WHEN 使用者在 Settings 根畫面點「Move to a New Phone」（shell 的 SHELL-71.3），the mobile app SHALL 在 Settings 分頁推入標題是「Move to a New Phone」的畫面，內容照打開時的本機資料，之後本機資料變了也跟著變。這支手機有等著完成換機的共同帳本時照 SHARING-357.2；換機正在進行時照那時的那一條（SHARING-373.1、SHARING-377.1、SHARING-378.1 和 SHARING-382.2）。否則，這支手機在至少一個共同帳本裡時，是舊手機那一邊，由上而下是：「Move everything on this phone to a new phone, including your place in your shared groups. Afterward, this phone keeps your personal expenses and a read-only copy of each shared group.」；「On the new phone, go to Settings > Move to a New Phone and tap Show QR Code. Then scan it here.」；角色為 button、名稱為「Scan QR Code」的按鈕；「Can't scan? On the new phone, tap Share Code, send the code to this phone, and paste it here.」；一個文字欄位，無障礙名稱是「Code from New Phone」，提示文字是「Paste code」，不自動修正拼字，也不自動大寫；和角色為 button、名稱為「Continue」的按鈕。否則是新手機那一邊，由上而下是：「Move everything from your old phone to this one, including your place in your shared groups.」；「Tap Show QR Code. Then, on your old phone, go to Settings > Move to a New Phone and scan it.」；角色為 button、名稱為「Show QR Code」的按鈕；和「This moves a phone that is in a shared group. To move only personal expenses, use Export Data on the old phone and Import Data on this one.」。打開這個畫面不送任何請求，也不問相機的權限。

#### Scenario: 在共同帳本裡的手機

- **WHEN** Dana 的手機點「Move to a New Phone」
- **THEN** 畫面的標題是「Move to a New Phone」，由上而下是那兩段說明、「Scan QR Code」、「Can't scan?」開頭的那一段、名稱是「Code from New Phone」的文字欄位和「Continue」；沒有「Show QR Code」；API 沒有收到任何請求，系統沒有被問相機的權限

#### Scenario: 剛裝好的手機

- **WHEN** 新手機點「Move to a New Phone」
- **THEN** 由上而下是那兩段說明、「Show QR Code」和最後那段說明；沒有「Scan QR Code」、文字欄位和「Continue」；這支手機仍沒有裝置身分

#### Scenario: 只有唯讀副本和不是共同帳本的群組

- **WHEN** 手機上 Brisbane 是唯讀副本，Tokyo 不是共同帳本；點「Move to a New Phone」
- **THEN** 是新手機那一邊

#### Scenario: 畫面開著時成為唯讀副本

- **WHEN** Dana 的手機開著這個畫面時，一次同步讓 Brisbane 成為唯讀副本
- **THEN** 畫面不必重新打開就換成新手機那一邊

### Requirement: SHARING-373.1 按 Show QR Code 時開始換機、連上房間，顯示配對碼的 QR code

WHEN 使用者按「Show QR Code」，而這支手機沒有被 SHARING-362.3 擋下，the mobile app SHALL 用 `expo-crypto` 的 `getRandomValues` 或 `getRandomBytesAsync` 給的 32 bytes 當換機 ID（寫成 64 個小寫十六進位字元），送開始換機的請求（SHARING-367.1）——這支手機沒有裝置身分時，這是它第一個請求，所以先產生裝置身分並註冊（SHARING-20.1、SHARING-22.1）——API 回答開始了之後，連上那個換機的房間（SHARING-369.1），升級請求帶著和別的請求一樣寫法的簽名（SHARING-25.1），沒有內容；連上之後畫面由上而下顯示：配對碼（SHARING-363.1；換機 ID 和這支手機的 box 公開金鑰，SHARING-136.1）的 QR code，無障礙名稱是「Move QR code」；「On your old phone, go to Settings > Move to a New Phone and scan this code.」；角色為 button、名稱為「Share Code」的按鈕；「If the old phone can't scan, share the code to it and paste it there.」；和角色為 button、名稱為「Cancel」的按鈕。從按下到連上之前，畫面是 SHARING-382.2 的「Preparing…」。seed 和 box 私鑰不在配對碼裡，也不在任何請求和訊息裡。IF 開始換機的請求沒有得到回應、app 建置時沒有給 API 的網址，或房間連不上，THEN the mobile app SHALL 不顯示 QR code，跳出標題「Unable to Show QR Code」的提示框，內容「Connect to the internet and try again.」；IF 開始換機的請求被拒絕或得到看不懂的回應，THEN 內容是「Something went wrong. Try again.」。這兩種之後畫面回到 SHARING-340.2 的新手機那一邊，本機資料除了裝置身分都不變。

#### Scenario: 顯示

- **WHEN** 新手機按「Show QR Code」
- **THEN** API 依序收到註冊、`PUT /transfers/<換機 ID>`（沒有內容）和 `GET /transfers/<同一個換機 ID>/socket` 的升級請求，後兩個是新手機的裝置 ID 簽的；畫面由上而下是 QR code、那段說明、「Share Code」、「If the old phone can't scan」開頭的那一段和「Cancel」；QR code 的內容是 `semove1-<那個換機 ID>-<這支手機的 seed 導出的 box 公開金鑰>`

#### Scenario: 已經有裝置身分的手機

- **WHEN** 這支手機註冊過，不在任何共同帳本裡；按「Show QR Code」
- **THEN** API 沒有收到註冊；開始換機的請求是這支手機原本的裝置 ID 簽的

#### Scenario: 沒有網路

- **WHEN** 新手機沒有網路，按「Show QR Code」
- **THEN** 跳出「Unable to Show QR Code」，內容是「Connect to the internet and try again.」；關掉之後畫面是新手機那一邊，沒有 QR code

#### Scenario: 沒有 API 的網址

- **WHEN** app 建置時沒有給 API 的網址，按「Show QR Code」
- **THEN** 跳出同一個提示框；這支手機仍沒有裝置身分

#### Scenario: 房間連不上

- **WHEN** API 回答開始了，房間的連線開不起來
- **THEN** 跳出「Unable to Show QR Code」，內容是「Connect to the internet and try again.」；沒有 QR code

#### Scenario: 被拒絕或看不懂

- **WHEN** API 對開始換機的請求回 500；或回 200 和 `{"ok":true}`；或拒絕，原因是換機被佔用了
- **THEN** 都跳出「Unable to Show QR Code」，內容是「Something went wrong. Try again.」；沒有送連上的請求

#### Scenario: 什麼不在外面

- **WHEN** 新手機顯示了 QR code
- **THEN** 配對碼、它送出的每個請求的網址、標頭和內容裡，都找不到 seed 和 box 私鑰，不論是原始的 bytes、十六進位還是 Base64

### Requirement: SHARING-374.1 QR code 顯示到舊手機送來東西、過期或取消為止

WHILE 新手機顯示著 QR code 或驗證碼（SHARING-378.1），the mobile app SHALL 只把換機 ID、配對碼和驗證碼記在記憶體裡，不寫進本機資料和 secure store：離開這個畫面再回來，仍顯示同一個，不送新的請求；app 重新啟動之後不再顯示。WHEN 手機校正後的時間不比 API 回的 `expiresAtMs` 早，而這支手機還沒有送過 `ready`（SHARING-380.1），the mobile app SHALL 結束這一次換機：對方連著時送 `stop`，關閉連線，畫面回到 SHARING-340.2，並跳出標題「QR Code Expired」、內容「Show a new QR code to try again.」的提示框。送過 `ready` 之後不再看這個時間。再按「Show QR Code」是另一個換機 ID：API 上前一個就不能用了（SHARING-367.1）。

#### Scenario: 離開再回來

- **WHEN** 新手機在 T 顯示了 QR code；回到 Settings 根畫面，再點「Move to a New Phone」
- **THEN** 顯示同一個 QR code；API 沒有收到新的請求

#### Scenario: 重新啟動之後

- **WHEN** 接著重新啟動 app，點「Move to a New Phone」
- **THEN** 畫面是新手機那一邊，沒有 QR code

#### Scenario: 十分鐘

- **WHEN** 新手機在 T 顯示了 QR code；手機的時鐘走到 T+599,999，再走到 T+600,000
- **THEN** 前一刻 QR code 還在；後一刻連線關閉，跳出「QR Code Expired」，內容是「Show a new QR code to try again.」，畫面是新手機那一邊

#### Scenario: 顯示著驗證碼時過期

- **WHEN** 新手機顯示著驗證碼，對方還沒有送 `key`；手機的時鐘走到 T+600,000
- **THEN** 對方收到 `{"type":"stop"}`，連線關閉；跳出「QR Code Expired」

#### Scenario: 送過 ready 之後

- **WHEN** 新手機顯示著驗證碼，對方在 T+590,000 送來對的 box，新手機回了 `ready`；手機的時鐘走到 T+600,000
- **THEN** 沒有「QR Code Expired」，連線還開著，畫面仍是「Waiting for your old phone…」

#### Scenario: 再顯示一次

- **WHEN** QR code 過期之後再按「Show QR Code」
- **THEN** API 收到另一個換機 ID 的開始換機的請求；QR code 的內容和原本的不同

### Requirement: SHARING-375.1 按 Share Code 把配對碼交給系統的分享畫面

WHEN 使用者按「Share Code」，the mobile app SHALL 打開系統的分享畫面，交給它的內容只有配對碼的文字（SHARING-363.1），沒有別的文字。分享畫面開著和關掉都不結束這一次換機，也不送任何請求。

#### Scenario: 分享

- **WHEN** 新手機顯示著 QR code，按「Share Code」
- **THEN** 系統的分享畫面打開，交給它的內容是那個配對碼，和 QR code 的內容一樣，沒有別的字；QR code 還在，連線還開著

### Requirement: SHARING-376.1 按 Scan QR Code 時問相機的權限，在 app 裡掃

WHEN 使用者按「Scan QR Code」，the mobile app SHALL 在系統還沒有決定過這個 app 能不能用相機時請系統問使用者，iOS 上的說明是「The camera scans the QR code on your new phone when you move your data to it.」。能用相機時，the mobile app SHALL 蓋上一個標題是「Scan QR Code」的畫面，由上而下是相機的畫面（無障礙名稱是「QR code scanner」，只認 QR code）、「Point the camera at the QR code on your new phone.」和角色為 button、名稱為「Cancel」的按鈕。WHEN 掃描器讀到一個 QR code，它的文字是配對碼（SHARING-363.1），the mobile app SHALL 關掉掃描器，照 SHARING-341.2 繼續，之後再讀到的都不算；它的文字不是配對碼時，留在掃描器，在那句話下面顯示「This isn't a QR code from Move to a New Phone.」，繼續掃。按「Cancel」關掉掃描器，什麼都不做。IF 使用者不允許，或之前就不允許，THEN the mobile app SHALL 不開掃描器，跳出標題「Camera Access Needed」的提示框，內容「To scan, allow camera access for this app in the Settings app. You can also paste the code instead.」。app 只在掃描器開著時用相機，不存它看到的畫面。換機不從連結開始：系統交來的 `shared-expense-tracker://t` 連結照 SHARING-74.1，和別的不認得的路徑一樣，不打開 Move to a New Phone，也不送任何請求。

#### Scenario: 第一次按

- **WHEN** 系統還沒有決定過相機的權限；Dana 的手機按「Scan QR Code」，使用者允許
- **THEN** 系統被問了一次；蓋上標題是「Scan QR Code」的畫面，有相機的畫面、那句話和「Cancel」；API 沒有收到任何請求

#### Scenario: 之前允許過

- **WHEN** 系統已經允許這個 app 用相機；按「Scan QR Code」
- **THEN** 系統沒有再被問；掃描器打開

#### Scenario: 掃到配對碼

- **WHEN** 掃描器讀到內容是 P 的 QR code
- **THEN** 掃描器關掉；API 收到 Brisbane 的下載：照 SHARING-341.2 開始了

#### Scenario: 同一個 QR code 被讀到好幾次

- **WHEN** 掃描器接連三次回報內容是 P 的 QR code
- **THEN** 只開始一次：API 只收到一次 Brisbane 的同步，之後只有一個連上 X 的請求

#### Scenario: 掃到別的 QR code

- **WHEN** 掃描器讀到內容是邀請連結的 QR code；或內容是 `hello` 的
- **THEN** 掃描器還開著，那句話下面多了「This isn't a QR code from Move to a New Phone.」；API 沒有收到任何請求。接著讀到 P，掃描器關掉，照常開始

#### Scenario: 按 Cancel

- **WHEN** 掃描器開著，按「Cancel」
- **THEN** 掃描器關掉，畫面是舊手機那一邊；API 沒有收到任何請求

#### Scenario: 不允許

- **WHEN** 系統問相機的權限時使用者不允許；或之前就不允許，按「Scan QR Code」
- **THEN** 都沒有打開掃描器；跳出「Camera Access Needed」，內容是「To scan, allow camera access for this app in the Settings app. You can also paste the code instead.」

#### Scenario: 相機權限的說明

- **WHEN** 讀 app 的設定
- **THEN** 給 iOS 的相機用途說明是「The camera scans the QR code on your new phone when you move your data to it.」

#### Scenario: 連結不開始換機

- **WHEN** 系統把 `shared-expense-tracker://t#<P>` 交給 Dana 的手機的 app；或 `shared-expense-tracker://t#0123456789ABCDEFGHJKMNPQRSTV`
- **THEN** 沒有打開 Move to a New Phone，也沒有打開 Join Group；API 沒有收到任何請求

### Requirement: SHARING-347.2 文字欄位裡是配對碼時才能按 Continue

WHILE 「Code from New Phone」欄位的文字照 SHARING-363.1 讀不是配對碼，the mobile app SHALL 讓「Continue」停用；是配對碼時可以按。WHEN 使用者按「Continue」，the mobile app SHALL 用欄位裡的配對碼照 SHARING-341.2 繼續，和掃到它一樣。輸入時不改使用者貼上的字。

#### Scenario: 還沒貼上

- **WHEN** 文字欄位是空的；或貼上了邀請連結；或貼上了少最後一個字元的 P
- **THEN** 「Continue」都是停用的

#### Scenario: 貼上了

- **WHEN** 貼上 P；或前後各多一個換行的 P
- **THEN** 「Continue」都可以按；文字欄位仍是貼上的那些字

#### Scenario: 按 Continue

- **WHEN** 貼上 P，按「Continue」
- **THEN** API 收到 Brisbane 的下載，之後收到連上 X 的請求；系統沒有被問相機的權限

### Requirement: SHARING-341.2 讀到配對碼之後先同步，共同帳本有沒送出的變更就不繼續

WHEN 舊手機讀到配對碼，也就是掃到它（SHARING-376.1）或按了「Continue」（SHARING-347.2），the mobile app SHALL 先把這支手機在裡面的每個共同帳本同步一次（SYNC-68.3），連同那次同步結束時照 SHARING-275.1 和 SHARING-278.1 接著做的換鑰匙、拿鑰匙和再一次同步，一個接一個，都結束之後才往下做（SHARING-342.2）：同意的請求要列群組現在的鑰匙世代（SHARING-311.2），別支手機換過鑰匙時，這支手機要先拿到那把鑰匙。IF 這裡面有一個請求沒有得到回應（SYNC-316.2），接著做的那些也算，或 app 建置時沒有給 API 的網址，THEN the mobile app SHALL 不往下做，跳出提示框，標題「Unable to Move Data」，內容「Connect to the internet and try again.」。IF 同步都得到了回應，而寫成匯出檔的那個時間點的資料裡（SHARING-342.2），這支手機在裡面的共同帳本還有待上傳的事件，或 API 確認過、cursor 還沒有涵蓋的事件（sync 的 SYNC-161.1），THEN the mobile app SHALL 刪掉這一次的暫存檔，從同步再做一次：同步自己可能寫下事件（SHARING-284.1），再同步一次才送得出去。IF 第二次仍有，THEN the mobile app SHALL 不往下做，刪掉暫存檔，跳出同一個標題的提示框，內容「Some changes in your shared groups haven't been sent yet. Try again later.」：打包裡不能有還沒上傳的事件，新手機沒辦法替舊手機上傳它們（sync 的 SYNC-65.1）；確認過而 cursor 還沒有涵蓋的事件之後可能變回待上傳的事件，所以也不能有。看的是匯出檔的那個時間點，所以同步之後、寫匯出檔之前存下的變更也算。IF 同步之後這支手機不在任何共同帳本裡，THEN the mobile app SHALL 不往下做，不跳出提示框，畫面照 SHARING-340.2 成為新手機那一邊。唯讀副本待上傳的事件不算，它們不會上傳（SYNC-302.1）。到這裡這支手機還沒有連上房間，什麼都沒有送給新手機，本機資料除了同步寫下的都不變。

#### Scenario: 先同步

- **WHEN** Dana 的手機也在 Tokyo 裡；讀到 P
- **THEN** API 先收到 Brisbane 和 Tokyo 各一次同步的下載，之後才收到連上 X 的請求

#### Scenario: 沒有網路

- **WHEN** 手機沒有網路，讀到 P
- **THEN** 跳出「Unable to Move Data」，內容是「Connect to the internet and try again.」；畫面仍是舊手機那一邊；API 沒有收到連上 X 的請求

#### Scenario: 沒有 API 的網址

- **WHEN** app 建置時沒有給 API 的網址，讀到 P
- **THEN** 跳出同一個提示框

#### Scenario: 接著的那一次同步沒有回應

- **WHEN** 別支手機換過鑰匙；Dana 的手機讀到 P，第一次同步得到了回應，它拿到新的群組鑰匙之後的那一次同步沒有得到回應
- **THEN** 跳出「Unable to Move Data」，內容是「Connect to the internet and try again.」；API 沒有收到連上 X 的請求

#### Scenario: 還有沒送出的變更

- **WHEN** Dana 的手機在 Brisbane 新增了 Lunch；API 拒絕它的上傳，原因是群組滿了；讀到 P
- **THEN** API 收到兩輪 Brisbane 的同步；之後跳出「Unable to Move Data」，內容是「Some changes in your shared groups haven't been sent yet. Try again later.」；API 沒有收到連上 X 的請求，手機上沒有留下暫存檔

#### Scenario: 同步自己寫下的事件，第二次送出了

- **WHEN** Dana 的手機讀到 P 之後的第一次同步，照 SHARING-284.1 寫下一個撤回邀請的事件，那一次同步沒有上傳它
- **THEN** 沒有提示框：第二次同步上傳了它，接著照常連上 X

#### Scenario: 同步時送出了

- **WHEN** Dana 的手機離線時在 Brisbane 新增了 Lunch；有網路之後讀到 P
- **THEN** 第一次同步上傳了 Lunch 的事件，接著照常連上 X，沒有再同步一次

#### Scenario: 別的成員換機之後

- **WHEN** Dana 搬到了新手機，新手機替 Brisbane 換了鑰匙；Taylor 的手機在那之後還沒有同步過，讀到另一支新手機的配對碼
- **THEN** Taylor 的手機的下載停在鑰匙世代 2 的事件前，它拿到鑰匙世代 2 的群組鑰匙，再同步一次，之後才連上房間

#### Scenario: 同步時發現自己被移除

- **WHEN** Taylor 的手機移除了 Dana 的手機；Dana 的手機讀到 P
- **THEN** Brisbane 成為唯讀副本；沒有提示框，畫面成為新手機那一邊；API 沒有收到連上 X 的請求

#### Scenario: 唯讀副本的不算

- **WHEN** Dana 的手機另外有唯讀副本 Tokyo，它有兩個待上傳的事件；讀到 P
- **THEN** 照常連上 X

### Requirement: SHARING-342.2 同步之後把全部資料和群組鑰匙寫成打包，切成一段一段

WHEN SHARING-341.2 的同步之後可以往下做，the mobile app SHALL 把這支手機的全部資料寫成一個匯出檔，和「Export Data」寫的一樣，是同一個時間點的資料，帶著匯出時間（backup 的 BACKUP-3.1、BACKUP-4.1）；從 secure store 讀出這支手機在裡面的每個共同帳本存著的每一把群組鑰匙（sync 的 SYNC-66.1、SYNC-94.1）；把兩者寫成打包（SHARING-334.1），從頭每 262,103 bytes 切成一段。唯讀副本的群組鑰匙不在打包裡。seed 不在打包裡。匯出檔是暫存檔，這一次換機結束之後刪掉（backup 的 BACKUP-21.1 的同一種檔案）；寫打包不改本機資料。IF 打包超過 256 段（67,098,368 bytes），THEN the mobile app SHALL 不往下做，刪掉暫存檔，跳出標題「Unable to Move Data」的提示框，內容「This phone has more data than can be moved this way.」。IF secure store 裡少了一個共同帳本現在的鑰匙世代的群組鑰匙，或匯出檔寫不出來，THEN 內容是「Something went wrong. Try again.」。這兩種都還沒有連上房間。

#### Scenario: 太大

- **WHEN** 手機上的資料讓打包超過 67,098,368 bytes，讀到 P
- **THEN** 跳出「Unable to Move Data」，內容是「This phone has more data than can be moved this way.」；API 沒有收到連上 X 的請求

#### Scenario: 沒有群組鑰匙

- **WHEN** secure store 裡沒有 Brisbane 鑰匙世代 1 的群組鑰匙，讀到 P
- **THEN** 跳出「Unable to Move Data」，內容是「Something went wrong. Try again.」；API 沒有收到連上 X 的請求

#### Scenario: 本機資料不變

- **WHEN** Dana 的手機讀到 P，準備好了
- **THEN** 本機資料除了同步寫下的，和讀到之前一樣

### Requirement: SHARING-377.1 打包好了之後連上房間、送 hello，等使用者輸入驗證碼

WHEN 打包好了，the mobile app SHALL 連上配對碼的換機 ID 的房間（SHARING-369.1），升級請求帶著和別的請求一樣寫法的簽名（SHARING-25.1），連上之後送 `{"type":"hello","boxKey":"<這支手機的 box 公開金鑰>"}`（SHARING-136.1、SHARING-366.1），畫面由上而下顯示：「Enter the code shown on your new phone.」；一個文字欄位，無障礙名稱是「Verification Code」，用數字鍵盤；角色為 button、名稱為「Move to New Phone」的按鈕，欄位裡是驗證碼（SHARING-364.1）時才可以按；和角色為 button、名稱為「Cancel」的按鈕。從讀到配對碼到這裡，畫面是 SHARING-382.2 的「Preparing…」。IF 房間連不上，THEN the mobile app SHALL 刪掉暫存檔，跳出標題「Unable to Move Data」的提示框，內容「This phone couldn't reach your new phone. Make sure it still shows the QR code, or show a new one, then try again.」，畫面回到 SHARING-340.2。到這裡這支手機送出去的只有它的 box 公開金鑰。

#### Scenario: 連上並送 hello

- **WHEN** Dana 的手機讀到 P，準備好了
- **THEN** API 在同步的請求之後收到 `GET /transfers/<X>/socket` 的升級請求，是 Dana 的手機的裝置 ID 簽的；對方收到的第一則訊息是 `{"type":"hello","boxKey":"<Dana 的手機的 seed 導出的 box 公開金鑰>"}`；畫面由上而下是「Enter the code shown on your new phone.」、名稱是「Verification Code」的文字欄位、「Move to New Phone」和「Cancel」

#### Scenario: 六位數字才能按

- **WHEN** 欄位是空的；或輸入 `48291`；或輸入 `482915`
- **THEN** 前兩個「Move to New Phone」是停用的；第三個可以按

#### Scenario: 房間連不上

- **WHEN** Dana 的手機讀到 P，房間的連線開不起來
- **THEN** 跳出「Unable to Move Data」，內容是「This phone couldn't reach your new phone. Make sure it still shows the QR code, or show a new one, then try again.」；畫面是舊手機那一邊；手機上沒有留下暫存檔

#### Scenario: 還沒有送別的

- **WHEN** Dana 的手機準備好了，使用者還沒有按「Move to New Phone」
- **THEN** 對方只收到那一則 `hello`；API 沒有收到同意的請求

### Requirement: SHARING-378.1 新手機收到 hello 時顯示六位數字的驗證碼

WHEN 新手機顯示著 QR code，對方送來的第一則訊息是 `hello`（SHARING-366.1），the mobile app SHALL 用 `expo-crypto` 的 `getRandomValues` 或 `getRandomBytesAsync` 給的 4 bytes 照 SHARING-364.1 算出驗證碼，沒有驗證碼時再要 4 bytes，到有為止；記下 `hello` 的 box 公開金鑰；畫面改成由上而下顯示：「Enter this code on your old phone.」；驗證碼，前三個和後三個數字之間一個空格；和角色為 button、名稱為「Cancel」的按鈕，不再有 QR code 和「Share Code」。驗證碼不放進任何請求和訊息。所以只看到 QR code 的人沒有它：它在有手機連上之後才出現。

#### Scenario: 顯示

- **WHEN** 新手機顯示著 QR code；對方連上，送 `{"type":"hello","boxKey":"<64 個十六進位字元>"}`；`expo-crypto` 給的 4 bytes 是 `0001e240`
- **THEN** 畫面由上而下是「Enter this code on your old phone.」、`123 456` 和「Cancel」；沒有 QR code 和「Share Code」

#### Scenario: 第一組 bytes 不能用

- **WHEN** `expo-crypto` 先給 `ffffffff`，再給 `075bcd15`
- **THEN** 畫面上的驗證碼是 `456 789`

#### Scenario: 前面是 0

- **WHEN** `expo-crypto` 給的 4 bytes 是 `000f4240`
- **THEN** 畫面上的驗證碼是 `000 000`

#### Scenario: 不在外面

- **WHEN** 新手機顯示著驗證碼
- **THEN** 它送出的每個請求和每則訊息裡都找不到那六個數字相連的字串

### Requirement: SHARING-379.1 按 Move to New Phone 時把打包金鑰裝成 box 送出，驗證碼不對時再輸入

WHEN 使用者按「Move to New Phone」，the mobile app SHALL 用打包金鑰——這一次換機第一次按時 `expo-crypto` 給的 32 bytes，之後每次都是同一把——照 SHARING-365.1 裝成 box：用這支手機的 box 私鑰、配對碼的 box 公開金鑰和換機 ID、欄位裡的驗證碼，nonce 是 `expo-crypto` 給的 24 bytes，每次一個新的；送 `{"type":"key","box":"<它的十六進位>"}`；等對方回答時欄位和「Move to New Phone」停用。WHEN 對方回 `wrong-code`，the mobile app SHALL 跳出標題「Incorrect Code」、內容「That code doesn't match the one on your new phone. Check it and try again.」的提示框，清空欄位，讓使用者再輸入。WHEN 對方回 `ready`，the mobile app SHALL 照 SHARING-381.1 繼續。驗證碼和打包金鑰不在任何請求裡，訊息裡也只有那個 box。IF 配對碼的公開金鑰裝不成 box（SHARING-11.1），THEN the mobile app SHALL 照 SHARING-344.2 停下來，內容是那裡的「This QR code can't be used.」那一句。

#### Scenario: 送出 box

- **WHEN** Dana 的手機準備好了；輸入 `482915`，按「Move to New Phone」
- **THEN** 對方收到 `{"type":"key","box":"…"}`；用新手機的 box 私鑰、`hello` 的公開金鑰、X 和 `482915` 打得開它（SHARING-365.1），裡面是 32 bytes；欄位和「Move to New Phone」是停用的

#### Scenario: 驗證碼不對

- **WHEN** 輸入 `111111`，按「Move to New Phone」；對方回 `{"type":"wrong-code"}`
- **THEN** 跳出「Incorrect Code」，內容是「That code doesn't match the one on your new phone. Check it and try again.」；關掉之後欄位是空的，可以再輸入；API 沒有收到同意的請求

#### Scenario: 再輸入一次

- **WHEN** 接著輸入 `482915`，按「Move to New Phone」
- **THEN** 對方收到第二個 `key`；它的 box 用 `482915` 打得開，裡面的 32 bytes 和第一個 box 用 `111111` 打開的一樣；兩個 box 的 nonce 不同

#### Scenario: 不在請求裡

- **WHEN** Dana 的手機送出了 box
- **THEN** 它送出的每個請求的網址、標頭和內容裡都找不到驗證碼和打包金鑰；訊息裡找不到驗證碼

### Requirement: SHARING-380.1 新手機打開 box：對了回 ready，不對回 wrong-code，第五次不對就結束

WHEN 新手機顯示著驗證碼，對方送來 `key`，the mobile app SHALL 照 SHARING-365.1 用這支手機的 box 私鑰、`hello` 的公開金鑰、換機 ID 和畫面上的驗證碼打開它的 box：打得開時記下打包金鑰，送 `{"type":"ready"}`，畫面照 SHARING-382.2；打不開時送 `{"type":"wrong-code"}`，畫面和驗證碼都不變。IF 這是這一次換機第五個打不開的 box，THEN the mobile app SHALL 不送 `wrong-code`，照 SHARING-349.2 結束這一次換機，提示框的內容是「The wrong code was entered too many times. Show a new QR code and try again. Your data was not changed.」。所以不知道畫面上那六個數字的手機，一次換機最多試五次。

#### Scenario: 對的驗證碼

- **WHEN** 新手機顯示著驗證碼 `123 456`；對方送來用 `123456` 裝的 box
- **THEN** 對方收到 `{"type":"ready"}`；畫面是「Waiting for your old phone…」

#### Scenario: 不對的驗證碼

- **WHEN** 對方送來用 `654321` 裝的 box；接著送來用 `123456` 裝的
- **THEN** 對方先收到 `{"type":"wrong-code"}`，畫面仍顯示 `123 456`；再收到 `{"type":"ready"}`

#### Scenario: 別的換機 ID 的 box

- **WHEN** 對方送來用 `123456` 和另一個換機 ID 裝的 box
- **THEN** 對方收到 `{"type":"wrong-code"}`

#### Scenario: 第五次

- **WHEN** 對方接連送來五個打不開的 box
- **THEN** 對方收到四則 `{"type":"wrong-code"}` 和一則 `{"type":"stop"}`，連線關閉；新手機跳出「Unable to Move Data」，內容是「The wrong code was entered too many times. Show a new QR code and try again. Your data was not changed.」，畫面是新手機那一邊

### Requirement: SHARING-381.1 對方回 ready 之後先送同意的請求，再送 start 和每一塊

WHEN 對方回 `ready`，the mobile app SHALL 送同意的請求（SHARING-368.1），`groups` 是這支手機在裡面的每個共同帳本的群組 ID、這支手機在它裡面的鑰匙世代和 cursor，都是寫匯出檔時本機資料記著的，依群組 ID 由小到大；API 回答同意了之後，送 `{"type":"start","count":<段數>}`，再依編號送每一塊：每一段各自用打包金鑰加密成一塊的內容（SHARING-1.1），nonce 是 `expo-crypto` 給的 24 bytes，每一塊各一個，附加資料照 SHARING-334.1，一塊是一則二進位訊息；對方回了前一塊的 `{"type":"ack","index":<它的編號>}` 才送下一塊。唯讀副本不在 `groups` 裡。IF API 拒絕同意的請求，原因是換機作廢了，THEN the mobile app SHALL 從 SHARING-341.2 的同步再做一次——同步、寫匯出檔、打包——再送一次同意的請求，`groups` 是新的匯出檔的；這一次還被這樣拒絕，才照 SHARING-344.2 停下來：第一次同步可能才剛知道群組換過鑰匙。每一塊都被確認之後，這支手機等對方的 `done`（SHARING-383.1）。打包金鑰、seed 和群組鑰匙都不在任何請求裡；同意的請求送出之前，沒有任何一塊離開手機。

#### Scenario: Dana 的手機

- **WHEN** Dana 的手機有個人支出 Coffee；讀到 P，輸入 `482915`，按「Move to New Phone」，對方回 `ready`
- **THEN** API 收到 `POST /transfers/<X>/approval`，內容是 `{"groups":[{"groupId":"9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8","epoch":1,"cursor":<這支手機在 Brisbane 的 cursor>}]}`；之後對方收到 `{"type":"start","count":<段數>}`——打包不超過一段時是 1——和每一塊；用 box 裡的打包金鑰和附加資料解得開它們，連起來是打包：它的匯出檔和同一刻按「Export Data」得到的一樣，有 Brisbane 和 Coffee；它的群組鑰匙只有 Brisbane 鑰匙世代 1 的那一把，和 secure store 裡的一樣

#### Scenario: 好幾塊

- **WHEN** 手機上有 900 筆支出，打包比一段大
- **THEN** 對方收到的 `count` 是段數；它回了一塊的 `ack` 之後才收到下一塊，每一塊各一次；除了最後一塊，每一塊的內容都是 262,144 bytes；每一塊解開之後連起來是那個打包；每一塊的 nonce 都不同

#### Scenario: 沒有 ack 就不送下一塊

- **WHEN** 打包有三塊，對方收到第 0 塊之後沒有回 `ack`
- **THEN** 對方沒有收到第 1 塊

#### Scenario: 好幾把鑰匙

- **WHEN** Brisbane 換過一次鑰匙，secure store 裡有它鑰匙世代 1 和 2 的群組鑰匙；Dana 的手機另外有唯讀副本 Tokyo
- **THEN** 打包裡有 Brisbane 的兩把鑰匙，沒有 Tokyo 的；`groups` 只有 Brisbane，`epoch` 是 2

#### Scenario: 先同意再送

- **WHEN** API 還沒有回答同意的請求
- **THEN** 對方沒有收到 `start` 和任何一塊

#### Scenario: 作廢時再做一次

- **WHEN** API 對第一個同意的請求回答換機作廢了；Dana 的手機再同步時下載到鑰匙世代 2 的事件，拿到新的群組鑰匙
- **THEN** API 收到第二個同意的請求，`epoch` 是 2；API 回答同意了之後，對方收到 `start` 和每一塊，打包裡有鑰匙世代 2 的群組鑰匙

#### Scenario: 什麼不在請求裡

- **WHEN** Dana 的手機搬完了
- **THEN** 它送出的每個請求的網址、標頭和內容裡，都找不到打包金鑰、seed、群組鑰匙和「Coffee」，不論是原始的 bytes、十六進位還是 Base64

### Requirement: SHARING-344.2 舊手機搬不了時告訴對方，並說明

IF 舊手機連上房間之後有下面的情況，THEN the mobile app SHALL 不再往下做，送 `{"type":"stop"}` 再關閉連線，刪掉暫存檔，畫面回到 SHARING-340.2，並跳出標題「Unable to Move Data」的提示框，內容照原因。同意的請求沒有得到回應：「Connect to the internet and try again.」。同意的請求被拒絕，原因是沒有這個換機、換機過期了、換機用過了或換機被佔用了，或配對碼的公開金鑰裝不成 box（SHARING-379.1）：「This QR code can't be used. Show a new one on your new phone and try again.」。其他的情況——同意的請求兩次都得到換機作廢了（SHARING-381.1）、別的拒絕、看不懂的回應，或對方送來的不是這時該有的訊息（不是 SHARING-366.1 的訊息、二進位訊息，或種類、編號不是這時等的那一個）——內容是「Something went wrong. Try again.」。SHARING-381.1 再做一次時，SHARING-341.2 和 SHARING-342.2 說的那幾種情況也照這一條停下來，內容是它們各自的那一句。這些情況本機資料都不變，這支手機仍在它的共同帳本裡；送過的同意留在 API 上，沒有人用它，到它過期（SHARING-313.2）。

#### Scenario: 同意的請求沒有回應

- **WHEN** 對方回 `ready` 之後，同意的請求沒有得到回應
- **THEN** 對方收到 `{"type":"stop"}`，連線關閉；跳出「Unable to Move Data」，內容是「Connect to the internet and try again.」；畫面是舊手機那一邊；手機上沒有留下暫存檔

#### Scenario: QR code 不能用了

- **WHEN** API 對同意的請求回答沒有這個換機；換機過期了；換機用過了；或換機被佔用了
- **THEN** 內容都是「This QR code can't be used. Show a new one on your new phone and try again.」

#### Scenario: 兩次都作廢

- **WHEN** API 對兩個同意的請求都回答換機作廢了
- **THEN** 內容是「Something went wrong. Try again.」；API 沒有收到第三個

#### Scenario: 看不懂的回應

- **WHEN** API 對同意的請求回 500；或回 200 和 `{"ok":true}`
- **THEN** 內容都是「Something went wrong. Try again.」

#### Scenario: 對方送來不該有的訊息

- **WHEN** Dana 的手機等著 `ready`，對方送來 `{"type":"ack","index":0}`；或 `not json`；或一則二進位訊息；或它送了第 0 塊，對方回 `{"type":"ack","index":1}`
- **THEN** 都跳出「Unable to Move Data」，內容是「Something went wrong. Try again.」；對方收到 `{"type":"stop"}`

#### Scenario: 之後還能再搬

- **WHEN** 接著讀到另一個配對碼，照常做完
- **THEN** 照常：這支手機仍在 Brisbane 裡

### Requirement: SHARING-348.2 新手機收到 start 之後一塊一塊收、解開並確認

WHEN 新手機送過 `ready` 之後收到 `start`，the mobile app SHALL 記下塊數；之後每收到一則二進位訊息，把它當成下一個編號的那一塊，用打包金鑰和 SHARING-334.1 的附加資料解開（SHARING-2.1），解得開就送 `{"type":"ack","index":<它的編號>}`；收滿塊數之後把解開的連起來讀成打包（SHARING-334.1），照 SHARING-349.2 檢查，可以用就照 SHARING-351.2 確認。收和解開都不寫本機資料和 secure store；匯出檔的 bytes 寫成暫存檔，換機結束之後刪掉（backup 的 BACKUP-21.1）。收滿之後這支手機不再需要對方：對方再送來的訊息不看，連線這時被關閉也不算斷了（SHARING-384.1），接下來的事照常。

#### Scenario: 每一塊

- **WHEN** Dana 的手機送來資料
- **THEN** 對方依序收到 `{"type":"ready"}` 和每一塊的 `{"type":"ack","index":<它的編號>}`——打包不超過一段時只有 `{"type":"ack","index":0}`；之後跳出確認框（SHARING-351.2）；本機資料除了裝置身分的紀錄都沒有變

#### Scenario: 三塊

- **WHEN** 打包有三塊
- **THEN** 對方每送一塊，就收到那一塊的 `ack`，編號依序是 0、1、2；第三個之後才跳出確認框

#### Scenario: 收滿之後連線關了

- **WHEN** 確認框跳出之後連線關閉；使用者按「Replace」
- **THEN** 沒有提示框；照 SHARING-352.2 取代資料，照 SHARING-354.2 送完成換機的請求

#### Scenario: 收滿之後對方再送來訊息

- **WHEN** 對方送來 `start` 和每一塊——打包不超過一段時塊數是 1——確認框跳出之後，對方又送來第 0 塊，再送來 `{"type":"start","count":2}`
- **THEN** 確認框還在，沒有別的提示框；新手機沒有送 `stop`，本機資料沒有變

### Requirement: SHARING-349.2 收到的東西用不了時告訴對方，並說明，資料不變

IF 新手機在收滿每一塊之前，或檢查打包時有下面的情況，THEN the mobile app SHALL 結束這一次換機：對方連著時送 `{"type":"stop"}`，關閉連線，不跳出確認框，本機資料和 secure store 都不變（裝置身分除外，SHARING-373.1），刪掉這一次的暫存檔，畫面回到 SHARING-340.2，並跳出標題「Unable to Move Data」的提示框，內容照原因。對方送來的不是這時該有的訊息——第一則不是 `hello`、不是 SHARING-366.1 的訊息、種類不是這時等的那一個、`start` 之前就來了二進位訊息——或有一塊解不開（SHARING-3.1、SHARING-4.2）、解開的不是打包（SHARING-334.1）、打包裡的匯出檔照 backup 的 BACKUP-15.1、BACKUP-24.1 或 BACKUP-16.7 不能用，或打包少了匯出檔裡一個不是唯讀副本的共同帳本記著的鑰匙世代的群組鑰匙：「The data from your old phone can't be used. Show a new QR code and try again. Your data was not changed.」。第五個打不開的 box 照 SHARING-380.1 的那一句。打包裡的匯出檔比 app 新時（backup 的 BACKUP-17.1）：「Your old phone has a newer version of the app. Update the app on this phone, then try again. Your data was not changed.」；比 app 舊的照 BACKUP-18.1 升級之後匯入。

#### Scenario: 第一則不是 hello

- **WHEN** 新手機顯示著 QR code，對方連上，送 `{"type":"ready"}`；或 `not json`
- **THEN** 都跳出「Unable to Move Data」，內容是「The data from your old phone can't be used. Show a new QR code and try again. Your data was not changed.」；對方收到 `{"type":"stop"}`，連線關閉；畫面是新手機那一邊

#### Scenario: 順序不對

- **WHEN** 新手機顯示著驗證碼，對方送來第二則 `hello`；或送來 `start`；或新手機送過 `ready` 之後，對方沒有送 `start` 就送來一則二進位訊息
- **THEN** 都是同一個提示框；本機資料沒有變

#### Scenario: 解不開或不是打包

- **WHEN** 第 0 塊被換成別的 300 bytes；或兩塊的內容對調；或解開的 bytes 第一個是 `0x02`
- **THEN** 都跳出「Unable to Move Data」，內容是「The data from your old phone can't be used. Show a new QR code and try again. Your data was not changed.」

#### Scenario: 匯出檔不能用

- **WHEN** 打包裡的匯出檔不是 SQLite 資料庫；或多了一張 app 沒有的表
- **THEN** 都是「The data from your old phone can't be used.」開頭的那一句；沒有跳出確認框

#### Scenario: 少了鑰匙

- **WHEN** 打包的匯出檔記著 Brisbane 的鑰匙世代是 2，打包裡只有鑰匙世代 1 的群組鑰匙
- **THEN** 是「The data from your old phone can't be used.」開頭的那一句

#### Scenario: 舊手機的 app 比較新

- **WHEN** 打包裡的匯出檔的 migration 紀錄比這支手機的 app 多一筆
- **THEN** 內容是「Your old phone has a newer version of the app. Update the app on this phone, then try again. Your data was not changed.」

#### Scenario: 舊手機的 app 比較舊

- **WHEN** 打包裡的匯出檔的 migration 紀錄比這支手機的 app 少最後一筆
- **THEN** 照常跳出確認框，按「Replace」之後本機資料是升級過的

### Requirement: SHARING-382.2 換機進行中，兩支手機都顯示進行到哪裡

WHILE 換機正在進行，而畫面不是 QR code（SHARING-373.1）、驗證碼（SHARING-378.1）或驗證碼的欄位（SHARING-377.1），the mobile app SHALL 在 Move to a New Phone 顯示一行進度，沒有能開始另一次換機的按鈕；那一行底下是角色為 button、名稱為「Cancel」的按鈕，下面說沒有的那幾個時候除外。新手機：從按「Show QR Code」到連上是「Preparing…」；送過 `ready`、還沒有收到 `start` 是「Waiting for your old phone…」；收到 `start` 之後是「Receiving… <百分比>%」，百分比是解開了的塊數乘以 100 除以塊數，無條件捨去；收滿每一塊之後是「Receiving… 100%」，到使用者回答確認框（SHARING-351.2）或這一次換機結束為止，這時沒有「Cancel」：要取消就按確認框的「Cancel」；使用者按了「Replace」之後是「Finishing…」，到這一次換機結束為止，也沒有「Cancel」：資料已經取代了，等的只有完成換機的請求（SHARING-354.2、SHARING-355.2）。舊手機：從讀到配對碼到顯示驗證碼的欄位是「Preparing…」；對方回 `ready` 之後、送 `start` 之前是「Starting…」；送了 `start` 之後是「Sending… <百分比>%」，百分比是對方確認了的塊數乘以 100 除以塊數，無條件捨去；每一塊都被確認之後是「Waiting for your new phone…」，這時沒有「Cancel」：資料都在新手機上了，接下來由它決定。

#### Scenario: 新手機收三塊

- **WHEN** 新手機送過 `ready`；對方送 `{"type":"start","count":3}`，再一塊一塊送
- **THEN** 收到 `start` 之前是「Waiting for your old phone…」；之後依序是「Receiving… 0%」、「Receiving… 33%」和「Receiving… 66%」，第三塊之後跳出確認框；這幾行底下都有「Cancel」，沒有「Show QR Code」

#### Scenario: 新手機收滿之後

- **WHEN** Dana 的手機送來資料，打包是一塊；確認框開著
- **THEN** 那一行是「Receiving… 100%」，底下沒有「Cancel」，也沒有「Show QR Code」

#### Scenario: 按了 Replace 之後

- **WHEN** 接著按「Replace」，完成換機的請求還沒有得到回應
- **THEN** 那一行是「Finishing…」，底下沒有「Cancel」，也沒有「Show QR Code」

#### Scenario: 舊手機送四塊

- **WHEN** Dana 的手機的打包有四塊；對方一塊一塊確認
- **THEN** 讀到 P 之後是「Preparing…」；對方回 `ready` 之後是「Starting…」；送了 `start` 之後依序是「Sending… 0%」、「Sending… 25%」、「Sending… 50%」和「Sending… 75%」；第四塊被確認之後是「Waiting for your new phone…」，沒有「Cancel」

### Requirement: SHARING-351.2 取代資料之前顯示摘要並確認

WHEN 打包收滿了、可以用（SHARING-349.2），而這支手機沒有被 SHARING-394.1 擋下，the mobile app SHALL 在寫入任何資料之前跳出確認框：標題「Replace All Data?」，內容「The data on your old phone is from <匯出時間> and has <群組數> and <支出數>. Moving it here replaces all the data on this phone, and your old phone will lose access to your shared groups. This cannot be undone.」，選項是「Cancel」和破壞性的「Replace」；匯出時間、群組數和支出數是打包裡的匯出檔的，寫法照 backup 的 BACKUP-11.3。WHEN 使用者按「Cancel」，the mobile app SHALL 不寫入任何資料，不送完成換機的請求，刪掉暫存檔，對方連著時送 `{"type":"stop"}`，關閉連線，畫面回到 SHARING-340.2；舊手機的同意留在 API 上，沒有人用它。

#### Scenario: Dana 的資料

- **WHEN** Dana 的手機送來資料，它的匯出檔有 1 個群組和 1 筆不在垃圾桶裡的支出
- **THEN** 跳出「Replace All Data?」，內容是「The data on your old phone is from Nov 18, 2026 at 2:32 PM and has 1 group and 1 expense. Moving it here replaces all the data on this phone, and your old phone will lose access to your shared groups. This cannot be undone.」，選項是 Cancel 和破壞性的 Replace；本機資料還沒有改變

#### Scenario: 按 Cancel

- **WHEN** 接著按「Cancel」
- **THEN** 本機資料和 secure store 都沒有變，API 沒有收到完成換機的請求，手機上沒有留下暫存檔；對方收到 `{"type":"stop"}`，連線關閉；畫面是新手機那一邊，沒有提示框

### Requirement: SHARING-352.2 按 Replace 時先存群組鑰匙，再在一個 transaction 裡取代全部資料

WHEN 使用者在確認框按「Replace」，而這支手機沒有被 SHARING-394.1 擋下，the mobile app SHALL 先把打包裡每一把群組鑰匙存進 secure store，和同步存它們的寫法一樣（sync 的 SYNC-66.1、SYNC-94.1）；都存好了，才在一個 SQLite transaction 裡把本機資料的全部內容換成打包裡的匯出檔的內容，照 backup 的 BACKUP-13.3、BACKUP-27.1 和 BACKUP-18.1，只有這幾處不同。裝置身分的紀錄仍是這支手機自己的，裝置 ID、註冊好了的記號和時間差都不變，不換成匯出檔裡的（SHARING-46.1 不適用）。匯出檔裡不是唯讀副本的每個共同帳本，這支手機在裡面用的裝置 ID 記成這支手機的，並記成等著完成換機，連同這一次的換機 ID；它們不因為 backup 的 BACKUP-29.1 成為唯讀副本。匯出檔裡的申請都不寫入：它們是舊手機的裝置身分送的，留在舊手機上。同一個 transaction 寫下完成換機要帶的事件（SHARING-353.1）。匯出檔裡的唯讀副本仍是唯讀副本，原因不變；其他的資料，連同本機身分和每筆紀錄的時間戳記，都是匯出檔裡的；時間戳記仍是舊手機的裝置 ID，所以舊手機新增的支出在這支手機上不算這支手機記的（ADR-0035），和接手之後一樣。換機 ID 不是秘密，它記在本機資料裡，匯出檔也帶著（backup）。IF secure store 有一樣存不進去，THEN the mobile app SHALL 不取代資料，跳出標題「Unable to Move Data」的提示框，內容「Your data could not be moved. Your data was not changed.」。IF transaction 失敗，THEN 本機資料不變（backup 的 BACKUP-20.1），跳出同一個提示框。這兩種情況都不送完成換機的請求，對方連著時送 `{"type":"stop"}` 再關閉連線，並把這一次存進 secure store 的群組鑰匙刪掉，所以不留下找不到來處的鑰匙；刪不掉的留著，沒有東西用它們，下一次換機會蓋掉。

#### Scenario: 取代

- **WHEN** 新手機原本有個人支出 Tea；Dana 的手機送來資料，它在確認框按「Replace」
- **THEN** 完成換機的請求還沒有得到回應時：secure store 裡有 Brisbane 鑰匙世代 1 的群組鑰匙；本機資料裡有 Coffee，沒有 Tea；本機身分是 Dana 的手機的；裝置身分的裝置 ID 仍是新手機的；Brisbane 是共同帳本，不是唯讀副本，這支手機在裡面用的裝置 ID 是新手機的，它等著完成換機，記著的換機 ID 是 X；每筆紀錄的時間戳記和 Dana 的手機上的一樣

#### Scenario: 先存鑰匙

- **WHEN** 按「Replace」
- **THEN** 寫本機資料的第一個 statement 執行時，secure store 裡已經有那把群組鑰匙

#### Scenario: 存不進 secure store

- **WHEN** secure store 存不了東西；按「Replace」
- **THEN** 跳出「Unable to Move Data」，內容是「Your data could not be moved. Your data was not changed.」；本機資料仍有 Tea，沒有 Coffee；API 沒有收到完成換機的請求；對方收到 `{"type":"stop"}`

#### Scenario: 存到第二把鑰匙時才存不進去

- **WHEN** 打包裡有 Brisbane 鑰匙世代 1 和 2 的群組鑰匙，secure store 存得下第一把，存第二把時失敗；按「Replace」
- **THEN** 跳出同一個提示框；本機資料沒有變；secure store 裡沒有 Brisbane 的群組鑰匙

#### Scenario: 寫到一半失敗

- **WHEN** 取代資料的 transaction 在第三個 statement 失敗
- **THEN** 跳出同一個提示框；本機資料和按之前一樣；secure store 裡沒有 Brisbane 的群組鑰匙；API 沒有收到完成換機的請求

#### Scenario: 匯出檔裡的唯讀副本和申請

- **WHEN** Dana 的手機另外有唯讀副本 Tokyo（原因是退出），和一個等待同意的申請；它送來資料，新手機按了「Replace」
- **THEN** 新手機上 Tokyo 是唯讀副本，原因是退出，沒有等著完成換機；本機資料裡沒有那個申請，Join Group 的卡片也沒有

#### Scenario: 舊手機的 app 比較舊

- **WHEN** 打包裡的匯出檔少了最後一筆 migration
- **THEN** 取代之後本機資料跑過那一筆，Brisbane 等著完成換機

### Requirement: SHARING-394.1 新手機在共同帳本裡時不取代資料，請使用者先退出

IF 新手機的打包收滿了、可以用（SHARING-349.2）的時候，或使用者在確認框（SHARING-351.2）按「Replace」的時候，這支手機在至少一個共同帳本裡——它不是唯讀副本，這支手機在裡面；例如換機進行中，這支手機等待同意的申請被同意，它加入了那個群組（SHARING-393.2）——THEN the mobile app SHALL 結束這一次換機：不跳出確認框，或已經按了「Replace」也不存群組鑰匙、不寫入任何資料；不送完成換機的請求，刪掉這一次的暫存檔，對方連著時送 `{"type":"stop"}`，關閉連線；本機資料和 secure store 都不變（裝置身分除外，SHARING-373.1）；畫面照 SHARING-340.2，這時是舊手機那一邊；並跳出標題「Leave Shared Groups First」的提示框。內容在這樣的共同帳本只有一個時是「This phone is still a member of <名稱>, and moving the data here would remove that group from it. Leave the group first, then try again.」；有幾個時是「This phone is still a member of <名稱>, and moving the data here would remove those groups from it. Leave them first, then try again.」，名稱的順序和連接照 backup 的 BACKUP-28.1。舊手機的同意留在 API 上，沒有人用它，和在確認框按「Cancel」一樣（SHARING-351.2）。只有唯讀副本時不擋。

不擋的話，取代之後這支手機原本在裡面的共同帳本被換掉，API 卻仍把這支手機當成它的成員手機：別的成員看到一支不再同步的手機，要有人把它移除。匯入有同一條（backup 的 BACKUP-28.1）。

#### Scenario: 收滿之前加入了

- **WHEN** Dana 的手機的資料裡的共同帳本是 Osaka；新手機送出加入 Brisbane 的申請，在等待同意時按「Show QR Code」；Brisbane 的成員手機同意了它，它加入 Brisbane；之後 Dana 的手機送來資料
- **THEN** 沒有跳出「Replace All Data?」；跳出「Leave Shared Groups First」，內容是「This phone is still a member of Brisbane, and moving the data here would remove that group from it. Leave the group first, then try again.」；對方收到 `{"type":"stop"}`，連線關閉；API 沒有收到完成換機的請求；本機資料裡 Brisbane 仍是共同帳本，沒有 Osaka 和 Coffee；手機上沒有留下暫存檔；畫面是舊手機那一邊，有「Scan QR Code」

#### Scenario: 確認框跳出之後才加入

- **WHEN** 同樣送出申請之後顯示 QR code；Dana 的手機送來資料，跳出「Replace All Data?」之後，Brisbane 的成員手機同意了它，它加入 Brisbane；接著按「Replace」
- **THEN** 跳出同一個「Leave Shared Groups First」；本機資料裡 Brisbane 仍是共同帳本，沒有 Osaka 和 Coffee；secure store 裡沒有 Osaka 的群組鑰匙；API 沒有收到完成換機的請求；對方收到 `{"type":"stop"}`

#### Scenario: 幾個共同帳本

- **WHEN** 新手機先有還不是共同帳本的群組 Tokyo；顯示 QR code 之後它加入 Brisbane，Tokyo 也成為共同帳本；之後 Dana 的手機送來資料
- **THEN** 跳出「Leave Shared Groups First」，內容是「This phone is still a member of Tokyo and Brisbane, and moving the data here would remove those groups from it. Leave them first, then try again.」：Tokyo 在這支手機上建立得比較早

#### Scenario: 只有唯讀副本

- **WHEN** 新手機上 Brisbane 是唯讀副本，原因是退出；按「Show QR Code」，Dana 的手機送來資料
- **THEN** 跳出「Replace All Data?」

### Requirement: SHARING-353.1 完成換機要帶的事件讓這支手機在名冊裡代表原本那位成員

WHEN 取代資料的 transaction 寫下完成換機要帶的事件（SHARING-352.2），the mobile app SHALL 替每個等著完成換機的共同帳本寫一個事件，各有新的事件 ID，是它待上傳的事件：這支手機的名冊紀錄的事件，紀錄的 ID 是這支手機的裝置 ID，代表的是你在這個共同帳本裡的那位成員的成員 ID（sync 的 SYNC-251.2，照匯出檔說的）、匯出檔的本機身分的使用者 ID，和這支手機的 box 公開金鑰（SHARING-136.1），名冊裡已經有這支手機的紀錄時帶著根據的版本。舊手機的名冊紀錄不改，仍代表那位成員：換機好了之後替群組換鑰匙的手機，照 SHARING-271.1 把它當成要離開的手機，寫下把它改成不代表任何人的事件，用新的鑰匙世代加密；所以每支成員手機下載到那個事件時，都照 SHARING-278.1 拿到新的群組鑰匙，沒有手機的鑰匙世代落在後面。沒有成員紀錄的事件：那位成員的名稱和「是否被移出群組」都不改，換機前後都有手機代表他（SHARING-323.1 的同一個做法）。每個事件的格式版本是 1，判定為可以套用，時間戳記是用校正後的時間和這支手機的裝置 ID 取的新時間戳記（SYNC-2.1），有好幾個共同帳本時一個接一個，比匯出檔記著的手機看過的最新時間戳記大；這筆名冊紀錄在同一個 transaction 裡照事件改好。所以取代一完成，這支手機上你仍是原本那位成員。

#### Scenario: Dana 的換機

- **WHEN** 手機的時鐘和 API 的時間是 T+60,000；Dana 的手機送來資料，新手機按了「Replace」
- **THEN** Brisbane 有一個待上傳的事件：名冊紀錄 N（新手機的裝置 ID）的第一個事件，代表 Dana 的成員 ID、Dana 的手機的使用者 ID 和新手機的 box 公開金鑰，沒有根據的版本；時間戳記的毫秒是 T+60,000，裝置 ID 是 N；沒有成員紀錄的事件，名冊紀錄 D 仍代表 Dana；Members 上是「Dana (You)」

#### Scenario: 建立群組的手機沒有自己的名冊紀錄

- **WHEN** 舊手機是建立 Brisbane 的那一支，匯出檔的名冊裡沒有它的紀錄；它送來資料，新手機按了「Replace」
- **THEN** Brisbane 的那個待上傳的事件是名冊紀錄 N 的第一個事件，代表建立群組的那位成員

#### Scenario: 兩個共同帳本

- **WHEN** 舊手機在 Brisbane 和 Tokyo 裡
- **THEN** 兩個共同帳本各有自己的一個事件，事件 ID 不同，時間戳記一個接一個

#### Scenario: 這支手機以前在這個群組裡

- **WHEN** 匯出檔的名冊裡 N 的紀錄不代表任何人
- **THEN** 名冊紀錄 N 的事件帶著根據的版本，是它改成不代表任何人的那個時間戳記

### Requirement: SHARING-354.2 取代之後送完成換機的請求，好了之後告訴舊手機，共同帳本照常同步

WHEN 取代資料的 transaction 完成，the mobile app SHALL 送完成換機的請求：路徑裡是本機資料記著的換機 ID，`groups` 是每個等著完成換機的共同帳本，依群組 ID 由小到大，每一項的 `events` 是 SHARING-353.1 替它寫下的事件，依寫下的順序，各照 SYNC-67.1 用這個共同帳本這支手機的鑰匙世代的群組鑰匙加密；之後才寫下的待上傳事件不在裡面。WHEN API 回答換機好了，the mobile app SHALL 在一個 SQLite transaction 裡，把那些共同帳本都記成不再等著完成換機，不再記著換機 ID，並把那些事件記成 API 確認過的，序號是回應裡的（SYNC-77.1、SYNC-161.1）；房間的連線還開著時送 `{"type":"done"}`，再關閉它；然後把每個共同帳本同步一次（SYNC-68.3）：API 說需要換鑰匙時，這支手機跟上之後替群組換（SHARING-275.1）。請求有了結果或等不到回應之後（SHARING-359.2），the mobile app SHALL 照 backup 的 BACKUP-14.1 回到 app 載入後的樣子，顯示搬進來的資料，不顯示完成的提示；被拒絕時的提示框照 SHARING-356.2，在那之後跳出。換機沒有好的時候不送 `done`：連線照原樣留著，到 app 回到載入後的樣子時關閉。

#### Scenario: 完成

- **WHEN** Dana 的手機送來資料，新手機按了「Replace」
- **THEN** API 收到 `POST /transfers/<X>/finish`，是新手機簽的，內容只有 `groups`，裡面只有 Brisbane，它的一個事件用 Brisbane 鑰匙世代 1 的群組鑰匙解得開，是 SHARING-353.1 的那一個；API 回答換機好了之後，Brisbane 不再等著完成換機，沒有待上傳的事件；對方收到 `{"type":"done"}`，連線關閉；選中 Expenses 分頁，清單上有 Coffee，沒有提示框

#### Scenario: 好了之後同步並換鑰匙

- **WHEN** 接著的同步裡，API 對 Brisbane 回答需要換鑰匙
- **THEN** 新手機送換鑰匙的請求，`epoch` 是 2，`remove` 是空的，帶著一個事件：名冊紀錄 D 改成不代表任何人；換好之後 secure store 裡有 Brisbane 鑰匙世代 2 的群組鑰匙

#### Scenario: 等著的時候新增的支出不在請求裡

- **WHEN** 完成換機的請求第一次沒有得到回應；使用者在 Brisbane 新增 Lunch；再送完成換機的請求
- **THEN** 兩次請求的 `events` 都只有那一個名冊的事件，事件 ID 一樣；換機好了之後的同步才上傳 Lunch

#### Scenario: 沒有好就不送 done

- **WHEN** 完成換機的請求沒有得到回應；或被拒絕，原因是換機作廢了
- **THEN** 對方都沒有收到 `{"type":"done"}`

### Requirement: SHARING-355.2 等著完成換機的共同帳本不下載也不上傳，同步它時先送完成換機的請求

WHILE 一個共同帳本等著完成換機，the mobile app SHALL 不替它送下載、上傳、快照、拿鑰匙和換鑰匙的請求；WHEN 它要同步（SYNC-88.1、SYNC-89.4、SYNC-318.1，和別的 requirement 說的「先同步」），the mobile app SHALL 改送完成換機的請求（SHARING-354.2），同一個換機的幾個共同帳本同時要同步時只送一個；API 回答換機好了，才照常同步（sync 的 SYNC-68.3）。API 這時還沒有把這支手機當成成員手機：它替這個群組送的別的請求——列出申請和成員手機、邀請、同意和移除——會被拒絕，原因是不是成員，照各自的 requirement 處理，都不改本機資料；退出的請求在換機好了之前不送（SHARING-276.2）。這個請求算這次同步的請求：它沒有得到回應時，這次同步停在沒有得到回應的請求，畫面照 sync 的 SYNC-316.2 說明。所以 app 下次打開時自己再試一次，不必使用者做什麼。等著完成換機的共同帳本照常記帳和修改，寫下的事件等換機好了才上傳（SYNC-165.1 的同一個做法）；它不是唯讀副本，Members 和群組的畫面照共同帳本顯示。IF 請求得到的不是換機好了，也不是 SHARING-356.2 的拒絕——沒有得到回應、5xx、看不懂的回應、請求太多或時鐘——THEN the mobile app SHALL 讓那些共同帳本仍等著完成換機，換機 ID 留著，下次同步再送。IF 要送完成換機的請求時這支手機授權失效（SHARING-29.1），THEN the mobile app SHALL 不送它，在一個 SQLite transaction 裡把每個等著完成換機的共同帳本記成唯讀副本，原因是授權失效（sync 的 SYNC-301.1、SYNC-302.1），不再等著完成換機，不再記著換機 ID，不跳出提示框：這支手機簽不了請求，再等也完成不了。匯入讓這支手機授權失效時（backup 的 BACKUP-29.1），匯出檔裡等著完成換機的共同帳本在匯入完成時就是這樣，不等同步。之後這支手機沒有等著完成換機的共同帳本，Move to a New Phone 照 SHARING-340.2。完成換機的請求只靠這支手機的簽名和本機資料記著的換機 ID，所以等著完成換機時匯出的檔案，之後在同一支手機匯入，也照這一條再送一次。

#### Scenario: 沒有網路時取代了資料

- **WHEN** 新手機按了「Replace」，完成換機的請求送不出去
- **THEN** 回到 app 載入後的樣子，清單上有 Coffee；Brisbane 仍等著完成換機，它的畫面有一行「Connect to the internet to sync this group. New changes stay on this phone until then.」；API 沒有收到 Brisbane 的下載和上傳

#### Scenario: 重新啟動之後自己完成

- **WHEN** 接著有了網路，重新啟動 app
- **THEN** API 收到完成換機的請求，內容和 SHARING-354.2 的一樣；換機好了之後 API 才收到 Brisbane 的下載

#### Scenario: 等著的時候記帳

- **WHEN** Brisbane 等著完成換機，沒有網路；在它裡面新增 Lunch
- **THEN** 存得下，Lunch 的事件是待上傳的事件，時間戳記的裝置 ID 是新手機的；API 沒有收到上傳

#### Scenario: 兩個共同帳本只送一個請求

- **WHEN** 舊手機在 Brisbane 和 Tokyo 裡；新手機取代資料時沒有網路，之後有了網路，重新啟動 app
- **THEN** API 只收到一個完成換機的請求，`groups` 是這兩個群組

#### Scenario: API 一時回答不了

- **WHEN** 完成換機的請求得到 500；或看不懂的回應
- **THEN** Brisbane 都仍等著完成換機，不是唯讀副本，本機資料還記著換機 ID；沒有提示框

#### Scenario: 往下拉

- **WHEN** Brisbane 等著完成換機，在它的畫面往下拉
- **THEN** API 收到完成換機的請求

#### Scenario: 等著的時候匯出，換機好了之後匯入

- **WHEN** Brisbane 等著完成換機時按「Export Data」；之後有了網路，換機好了；再在這支手機匯入那個匯出檔
- **THEN** Brisbane 又等著完成換機；接著的同步送完成換機的請求，換機 ID 和事件 ID 和第一次的一樣；API 回答換機好了之後，Brisbane 不再等著完成換機，照常同步

#### Scenario: 備份還原到另一支手機

- **WHEN** Brisbane 等著完成換機；這支手機的本機資料被複製到另一支手機，那支手機的 secure store 是空的；在那支手機上打開 app
- **THEN** Brisbane 是唯讀副本，原因是授權失效，本機資料不再記著換機 ID；app 沒有發出任何網路請求，沒有提示框；Move to a New Phone 是新手機那一邊，有「Show QR Code」，沒有「Try Again」

#### Scenario: 等著的時候匯出，在另一支手機匯入

- **WHEN** Brisbane 等著完成換機時按「Export Data」；一支 secure store 裡沒有那個 seed 的手機匯入那個匯出檔
- **THEN** 匯入完成時 Brisbane 就是唯讀副本，原因是授權失效，本機資料不記著換機 ID；Move to a New Phone 是新手機那一邊

### Requirement: SHARING-356.2 完成換機被拒絕時，那些共同帳本成為唯讀副本，並說明舊手機還能用

IF 完成換機的請求被拒絕，原因是沒有這個換機、換機過期了、換機作廢了、已經是成員、群組滿了或內容不對，THEN the mobile app SHALL 在一個 SQLite transaction 裡把每個等著完成換機的共同帳本記成唯讀副本，原因是不是成員（sync 的 SYNC-302.1），不再等著完成換機，不再記著換機 ID，沒有記著被接手或被換機取代（sync 的 SYNC-330.2）；並跳出提示框，標題「Shared Groups Weren't Moved」，內容「Your data is on this phone, but your shared groups couldn't be moved here. They are read-only copies on this phone, and your old phone still has access. To move them, show a new QR code on this phone and scan it with your old phone.」。API 不會對開始換機的手機回答換機用過了：它完成過的換機，再送得到的是同一個回答（SHARING-316.2）。舊手機沒有被換掉（SHARING-315.2），照常同步；使用者從這支手機再顯示一次 QR code，再搬一次，那一次取代這支手機上的全部資料，連同這些副本。這個提示框在 app 回到載入後的樣子之後跳出（SHARING-354.2）；同步時才被拒絕的（SHARING-355.2），在那次同步結束時跳出。

#### Scenario: 作廢

- **WHEN** 新手機按「Replace」；API 對完成換機的請求回答換機作廢了
- **THEN** Brisbane 是唯讀副本，橫幅是「You're no longer a member of this group. This copy is read-only and won't update.」，它那個名冊的事件仍是待上傳的事件；本機資料不再記著換機 ID；清單上有 Coffee；跳出「Shared Groups Weren't Moved」和那段內容

#### Scenario: 每一種原因

- **WHEN** API 回答沒有這個換機；換機過期了；已經是成員；群組滿了；或內容不對
- **THEN** 每一種 Brisbane 都成為唯讀副本，都跳出同一個提示框

#### Scenario: 過了一小時才連上線

- **WHEN** 新手機取代資料時沒有網路；一小時之後有了網路，重新啟動 app，API 對完成換機的請求回答換機過期了
- **THEN** Brisbane 成為唯讀副本；這次同步結束時跳出「Shared Groups Weren't Moved」

#### Scenario: 之後再搬一次

- **WHEN** 接著點「Move to a New Phone」
- **THEN** 是新手機那一邊，有「Show QR Code」

### Requirement: SHARING-357.2 有等著完成換機的共同帳本時，Move to a New Phone 說明並可以再試

WHILE 這支手機有等著完成換機的共同帳本，the mobile app SHALL 讓 Move to a New Phone 由上而下顯示「Your data is on this phone. Connect to the internet to finish moving your shared groups.」和角色為 button、名稱為「Try Again」的按鈕，沒有「Show QR Code」、「Scan QR Code」、文字欄位和「Continue」。WHEN 使用者按「Try Again」，the mobile app SHALL 送完成換機的請求（SHARING-354.2），結果照 SHARING-354.2 到 SHARING-356.2；沒有得到回應時跳出標題「Unable to Move Data」、內容「Connect to the internet and try again.」的提示框；這支手機授權失效時照 SHARING-355.2，不送請求，也不跳出提示框。不再有等著完成換機的共同帳本時，畫面照 SHARING-340.2。

#### Scenario: 等著完成

- **WHEN** Brisbane 等著完成換機；點「Move to a New Phone」
- **THEN** 由上而下是「Your data is on this phone. Connect to the internet to finish moving your shared groups.」和「Try Again」；沒有「Show QR Code」和「Scan QR Code」

#### Scenario: 再試成功

- **WHEN** 有了網路，按「Try Again」
- **THEN** API 收到完成換機的請求；換機好了之後，畫面成為舊手機那一邊：這支手機在 Brisbane 裡

#### Scenario: 再試仍沒有網路

- **WHEN** 沒有網路，按「Try Again」
- **THEN** 跳出「Unable to Move Data」，內容是「Connect to the internet and try again.」；畫面不變

#### Scenario: 再試時才知道授權失效

- **WHEN** Brisbane 等著完成換機，Move to a New Phone 開著；secure store 裡這支手機的 seed 不見了；按「Try Again」
- **THEN** API 沒有收到請求；Brisbane 是唯讀副本，原因是授權失效；畫面是新手機那一邊，沒有提示框

### Requirement: SHARING-358.2 換機、匯出和匯入一次只進行一個

WHILE 換機正在進行，the mobile app SHALL 讓 Move to a New Phone 上沒有「Show QR Code」、「Scan QR Code」和「Continue」，或讓它們停用，「Try Again」在它的請求還沒有結果時也停用，Settings 根畫面的「Export Data」和「Import Data」停用；離開這個畫面不中斷它，提示框和確認框照樣跳出。WHILE 匯出或匯入正在進行（backup 的 BACKUP-8.1、BACKUP-22.1），「Move to a New Phone」那一列停用。所以連按兩次只做一次。

#### Scenario: 連按兩次 Show QR Code

- **WHEN** 連按兩次「Show QR Code」
- **THEN** API 只收到一個開始換機的請求

#### Scenario: 連按兩次 Move to New Phone

- **WHEN** Dana 的手機輸入驗證碼之後連按兩次「Move to New Phone」
- **THEN** 對方只收到一個 `key`

#### Scenario: 換機進行中

- **WHEN** 新手機顯示著 QR code；回到 Settings 根畫面
- **THEN** 「Export Data」和「Import Data」是停用的；按「Cancel」之後都恢復

#### Scenario: 舊手機準備中

- **WHEN** Dana 的手機讀到 P，同步的請求還沒有回應
- **THEN** 畫面是「Preparing…」，沒有「Scan QR Code」和「Continue」；Settings 根畫面的「Export Data」和「Import Data」是停用的

#### Scenario: 匯出中

- **WHEN** 點「Export Data」，分享畫面還開著
- **THEN** 「Move to a New Phone」是停用的；分享畫面關閉之後恢復

### Requirement: SHARING-359.2 換機的請求和對方的回答等不到時，到期限就放棄

IF 開始、同意或完成換機的請求送出 60,000 毫秒之後還沒有得到回應，或房間的連線 60,000 毫秒還沒有連上，THEN the mobile app SHALL 放棄它，照沒有得到回應或連不上處理（SHARING-373.1、SHARING-377.1、SHARING-344.2、SHARING-355.2），之後才到的回應不算。IF 手機等著對方自己會回的訊息——舊手機送了 `key` 之後等 `ready` 或 `wrong-code`，送了一塊之後等它的 `ack`；新手機收到 `start` 之後等第 0 塊，送了 `ack` 之後等下一塊——60,000 毫秒沒有等到，THEN the mobile app SHALL 照連線斷了處理（SHARING-384.1）。新手機送了 `ready` 之後等 `start`，等的是舊手機的同意的請求，舊手機可能還要再同步、再打包、再送一次（SHARING-381.1），所以等得比較久：IF 手機校正後的時間到了開始換機的回應的 `expiresAtMs` 加 60,000 毫秒，還沒有等到 `start`，THEN the mobile app SHALL 照連線斷了處理；API 過了 `expiresAtMs` 就不接受同意（SHARING-313.2），在那之前送出的同意的請求最多再等 60,000 毫秒，所以到那時還沒有 `start`，就不會有了。舊手機的每一塊都被確認之後等 `done`，等的是新手機的使用者按「Replace」：IF 手機校正後的時間到了 API 回答同意了的那個回應的 `expiresAtMs`，還沒有等到 `done`，THEN the mobile app SHALL 照連線斷了處理，也就是 SHARING-384.1 的「Check Your New Phone」；過了那時新手機完成不了這個換機（SHARING-313.2），`done` 不會來了。等使用者的時候不算：新手機等舊手機連上、等 `key`，到 QR code 過期為止（SHARING-374.1）；舊手機等使用者輸入驗證碼，沒有期限。

#### Scenario: 開始換機

- **WHEN** 開始換機的請求一直沒有回應
- **THEN** 60,000 毫秒之後跳出「Unable to Show QR Code」，內容是「Connect to the internet and try again.」

#### Scenario: 同意

- **WHEN** 同意的請求一直沒有回應
- **THEN** 60,000 毫秒之後跳出「Unable to Move Data」，內容是「Connect to the internet and try again.」

#### Scenario: 完成換機

- **WHEN** 完成換機的請求一直沒有回應
- **THEN** 60,000 毫秒之後回到 app 載入後的樣子，Brisbane 仍等著完成換機；之後那個請求得到換機好了的回應，Brisbane 仍等著，到下一次同步再送一次才完成

#### Scenario: 對方不回

- **WHEN** Dana 的手機送了 `key`，對方一直沒有回；或它送了第 0 塊，對方一直沒有回 `ack`
- **THEN** 59,999 毫秒時畫面不變；60,000 毫秒時跳出 SHARING-384.1 連線斷了的提示框

#### Scenario: 舊手機不送 start

- **WHEN** 新手機顯示了 QR code，開始換機的回應的 `expiresAtMs` 是 E；它在 T+30,000 送了 `ready`，對方一直沒有送 `start`
- **THEN** E+59,999 時畫面仍是「Waiting for your old phone…」，沒有提示框，連線還開著；E+60,000 時跳出 SHARING-384.1 連線斷了的提示框

#### Scenario: 舊手機送到一半不送

- **WHEN** 新手機收到 `start`，對方一直沒有送第 0 塊；或它送了第 0 塊的 `ack`，對方一直沒有送第 1 塊
- **THEN** 59,999 毫秒時畫面不變；60,000 毫秒時跳出 SHARING-384.1 連線斷了的提示框

#### Scenario: 等使用者的時候

- **WHEN** Dana 的手機顯示著驗證碼的欄位，使用者五分鐘沒有按；或它的每一塊都被確認了，對方五分鐘沒有送 `done`
- **THEN** 都沒有提示框，連線還開著

#### Scenario: 新手機一直沒有說好了

- **WHEN** Dana 的手機的每一塊都被確認了，API 回答同意了的回應的 `expiresAtMs` 是 A；對方一直沒有送 `done`
- **THEN** A 的前一毫秒畫面仍是「Waiting for your new phone…」，沒有提示框；到了 A，跳出「Check Your New Phone」，連線關閉，Brisbane 仍是共同帳本

### Requirement: SHARING-383.1 新手機說換機好了時，舊手機同步並說明

WHEN 舊手機的每一塊都被確認之後，對方送來 `done`，the mobile app SHALL 關閉連線，刪掉暫存檔，把這支手機在裡面的每個共同帳本同步一次（SYNC-68.3、SYNC-89.4）：API 回答它不是成員、帶著 `x-replaced: transfer` 的那些成為唯讀副本，記著被換機取代（sync 的 SYNC-330.2）；同步都結束之後，不管結果，跳出標題「Move Complete」、內容「Your data is on your new phone. This phone keeps your personal expenses and a read-only copy of each shared group.」的提示框，畫面照 SHARING-340.2。`done` 本身不改本機資料：共同帳本只因為 API 的回答成為唯讀副本，那次同步沒有得到回應時，到下一次同步才會。

#### Scenario: 好了

- **WHEN** Dana 的手機的每一塊都被確認了；API 上新手機完成了換機；對方送 `{"type":"done"}`
- **THEN** API 收到 Brisbane 的下載，回答不是成員，帶著 `x-replaced: transfer`；Brisbane 成為唯讀副本，橫幅是「You moved this group to another phone. This copy is read-only and won't update.」；跳出「Move Complete」，內容是「Your data is on your new phone. This phone keeps your personal expenses and a read-only copy of each shared group.」；關掉之後畫面是新手機那一邊；Coffee 還在

#### Scenario: 同步沒有回應

- **WHEN** 對方送 `done`，接著 Brisbane 的下載沒有得到回應
- **THEN** 仍跳出「Move Complete」；Brisbane 還不是唯讀副本，下一次同步得到那個回答時才是

#### Scenario: API 上其實還沒有換

- **WHEN** 對方送 `done`，API 對 Brisbane 的下載照常回答一頁
- **THEN** Brisbane 仍是共同帳本，不是唯讀副本

### Requirement: SHARING-384.1 取消、對方停下來和連線斷了的時候，兩支手機的資料都不變

WHEN 使用者在換機進行中按「Cancel」，the mobile app SHALL 結束這一次換機：對方連著時送 `{"type":"stop"}`，關閉連線，刪掉暫存檔，畫面回到 SHARING-340.2，不跳出提示框。新手機還沒有收到 `hello` 時沒有對方，不送任何訊息。WHEN 對方送來 `stop`，the mobile app SHALL 關閉連線，刪掉暫存檔，畫面回到 SHARING-340.2，並跳出標題「Unable to Move Data」的提示框：舊手機上的內容是「The move was stopped on your new phone. Nothing was moved from this phone.」，新手機上是「The move was stopped on your old phone. Your data was not changed.」。WHEN 連線關閉，而這支手機沒有先送出或收到 `stop` 或 `done`，或等對方等到了期限（SHARING-359.2），the mobile app SHALL 照連線斷了處理：關閉連線，刪掉暫存檔，畫面回到 SHARING-340.2，並跳出提示框。舊手機在每一塊都被確認之前，標題是「Unable to Move Data」，內容「The connection to your new phone was lost. Nothing was moved from this phone. Show a new QR code on the new phone and try again.」；每一塊都被確認之後，標題是「Check Your New Phone」，內容「The connection to your new phone was lost. Look at the new phone to see whether the move finished.」。新手機在收滿每一塊之前，標題是「Unable to Move Data」，內容「The connection was lost. Your data was not changed. Show a new QR code and try again.」；收滿之後連線關閉不算斷了（SHARING-348.2）。這幾種情況兩支手機原本的資料都不變，新手機還沒有按「Replace」，舊手機仍在它的共同帳本裡；要再搬就從新手機再顯示一次 QR code。

#### Scenario: 新手機按 Cancel

- **WHEN** 新手機顯示著 QR code，按「Cancel」；或顯示著驗證碼時按；或顯示「Receiving… 33%」時按
- **THEN** 連線關閉，後兩種對方先收到 `{"type":"stop"}`，第一種新手機沒有送出任何訊息；畫面是新手機那一邊，沒有提示框；本機資料沒有變，手機上沒有留下暫存檔

#### Scenario: 舊手機按 Cancel

- **WHEN** Dana 的手機顯示著驗證碼的欄位，按「Cancel」；或顯示「Sending… 25%」時按
- **THEN** 對方收到 `{"type":"stop"}`，連線關閉；畫面是舊手機那一邊，沒有提示框；手機上沒有留下暫存檔

#### Scenario: 對方停下來

- **WHEN** Dana 的手機顯示「Sending… 25%」時，對方送 `{"type":"stop"}`；或新手機顯示「Receiving… 33%」時，對方送 `{"type":"stop"}`
- **THEN** Dana 的手機跳出「Unable to Move Data」，內容是「The move was stopped on your new phone. Nothing was moved from this phone.」；新手機跳出同一個標題，內容是「The move was stopped on your old phone. Your data was not changed.」

#### Scenario: 連線斷了

- **WHEN** Dana 的手機顯示著驗證碼的欄位時連線關閉；或顯示「Sending… 25%」時關閉
- **THEN** 都跳出「Unable to Move Data」，內容是「The connection to your new phone was lost. Nothing was moved from this phone. Show a new QR code on the new phone and try again.」；Brisbane 仍是共同帳本

#### Scenario: 新手機這一邊斷了

- **WHEN** 新手機顯示著 QR code 時連線關閉；或顯示著驗證碼時關閉；或顯示「Receiving… 33%」時關閉
- **THEN** 都跳出「Unable to Move Data」，內容是「The connection was lost. Your data was not changed. Show a new QR code and try again.」；畫面是新手機那一邊；本機資料沒有變

#### Scenario: 每一塊都確認了之後斷了

- **WHEN** Dana 的手機顯示「Waiting for your new phone…」時連線關閉，沒有收到 `done`
- **THEN** 跳出「Check Your New Phone」，內容是「The connection to your new phone was lost. Look at the new phone to see whether the move finished.」；Brisbane 仍是共同帳本，到下一次同步 API 說它被換機取代為止

### Requirement: SHARING-385.1 換機進行中螢幕保持開著

WHILE 換機正在進行——新手機從按「Show QR Code」起，舊手機從讀到配對碼起，到這一次結束為止——the mobile app SHALL 請系統不要自動鎖定螢幕；這一次結束之後不再這樣請求。螢幕鎖定會讓 app 離開前景、連線關閉，換機就要重來。

#### Scenario: 新手機

- **WHEN** 新手機顯示了 QR code；之後按「Cancel」
- **THEN** 顯示 QR code 時 app 請系統保持螢幕開著；按「Cancel」之後不再請求

#### Scenario: 舊手機

- **WHEN** Dana 的手機讀到 P，準備好了；之後搬完了，跳出「Move Complete」
- **THEN** 讀到 P 之後、顯示驗證碼的欄位時，app 請系統保持螢幕開著；「Move Complete」跳出時不再請求

#### Scenario: 沒有開始就不請求

- **WHEN** 打開 Move to a New Phone，什麼都沒有按
- **THEN** app 沒有請系統保持螢幕開著

### Requirement: SHARING-386.1 請求還沒有結果時按 Cancel，當下就結束，之後不再送這一次換機的請求和訊息

WHEN 使用者按「Cancel」時，這一次換機有請求還沒有結果——註冊、開始換機的請求、SHARING-341.2 的同步和它接著做的那些、連上房間的升級請求，或同意的請求——the mobile app SHALL 當下就照 SHARING-384.1 結束這一次換機，不等那個請求：畫面在按下時回到 SHARING-340.2，對方連著時送 `{"type":"stop"}` 再關閉連線，刪掉暫存檔；那個請求之後不管是成功、被拒絕、沒有得到回應還是等到了期限（SHARING-359.2），都不跳出提示框。按下之後，這一次換機還沒有送出的請求和訊息都不送，那一則 `stop` 除外：不送開始換機的請求，不連上房間，不送 `hello`，不送同意的請求——SHARING-381.1 再做一次的那一個也是——不送 `start` 和任何一塊。升級請求在按下之後才得到 101 的，連線馬上關閉，不送任何訊息。已經送出的請求不收回：開始了的換機和送到了的同意留在 API 上，沒有人用，到它們過期（SHARING-313.2）；同步寫下的本機資料和註冊好的裝置身分照常留著（SHARING-373.1）。按下之後就可以開始另一次換機。使用者按了取消之後，app 不替他送出同意，也不拿一個他已經放棄的請求的結果來打擾他。

#### Scenario: 新手機，開始換機的請求一直沒有回應

- **WHEN** 新手機按「Show QR Code」，開始換機的請求還沒有得到回應；按「Cancel」；之後 60,000 毫秒過去
- **THEN** 按下時畫面就是新手機那一邊；一直沒有提示框；API 沒有收到連上的請求

#### Scenario: 新手機，取消之後 API 才回答

- **WHEN** 新手機按「Show QR Code」，開始換機的請求還沒有得到回應；按「Cancel」；之後 API 回答開始了
- **THEN** 沒有 QR code，沒有提示框；API 沒有收到連上的請求

#### Scenario: 取消之後再顯示一次

- **WHEN** 接著再按「Show QR Code」，API 照常回答
- **THEN** 顯示 QR code，它的換機 ID 和前一個不同

#### Scenario: 舊手機準備中

- **WHEN** Dana 的手機讀到 P，Brisbane 的下載還沒有得到回應；按「Cancel」；之後下載得到回應
- **THEN** 按下時畫面就是舊手機那一邊；沒有提示框；API 沒有收到連上 X 的請求；手機上沒有留下暫存檔

#### Scenario: 舊手機準備中，同步一直沒有回應

- **WHEN** Dana 的手機讀到 P，Brisbane 的下載還沒有得到回應；按「Cancel」；之後 60,000 毫秒過去
- **THEN** 一直沒有提示框；API 沒有收到連上 X 的請求

#### Scenario: 同意的請求還沒有回答

- **WHEN** 對方回 `ready` 之後，同意的請求還沒有得到回應；Dana 的手機按「Cancel」；之後 API 回答同意了
- **THEN** 按下時對方收到 `{"type":"stop"}`，連線關閉，畫面是舊手機那一邊；沒有提示框；對方沒有收到 `start` 和任何一塊

#### Scenario: 再做一次的時候

- **WHEN** API 對第一個同意的請求回答換機作廢了，Dana 的手機再同步，Brisbane 的下載還沒有得到回應；按「Cancel」；之後下載得到回應
- **THEN** 對方收到 `{"type":"stop"}`，連線關閉；API 只收到一個同意的請求；沒有提示框

### Requirement: SHARING-387.1 新手機收滿之後寫不出暫存檔時告訴對方，並說明，資料不變

IF 新手機收滿每一塊之後，打包裡的匯出檔寫不成暫存檔（SHARING-348.2）——放它的資料夾建不出來也算——THEN the mobile app SHALL 照 SHARING-349.2 結束這一次換機：對方連著時送 `{"type":"stop"}`，關閉連線，不跳出確認框，本機資料和 secure store 都不變，刪掉這一次已經寫下的暫存檔，畫面回到 SHARING-340.2，並跳出標題「Unable to Move Data」的提示框，內容「Your data could not be moved. Your data was not changed.」，和 SHARING-352.2 寫不進去時的同一句。手機沒有空間時最先碰到的就是這裡：打包最多 64 MiB。舊手機照 SHARING-384.1 得知對方停下來了，仍在它的共同帳本裡。

#### Scenario: 手機沒有空間放暫存檔

- **WHEN** 新手機沒有空間放暫存檔；Dana 的手機送來資料
- **THEN** 沒有確認框；跳出「Unable to Move Data」，內容是「Your data could not be moved. Your data was not changed.」；對方收到 `{"type":"stop"}`，連線關閉；畫面是新手機那一邊；本機資料沒有變

### Requirement: SHARING-360.2 換機之後，新手機就是原本那位成員，每支手機一模一樣

WHEN 新手機搬好了（SHARING-373.1 到 SHARING-354.2），而每支成員手機都同步過，the mobile app SHALL 讓每支手機上這個共同帳本一模一樣（sync 的 SYNC-91.1 列的每一項），你仍是舊手機原本那位成員：他的成員 ID 和名稱不變，群組沒有多出成員，也沒有人成為前成員；他以前的付款和分攤仍在他名下，每個人的已付、份額和淨額都和換機之前一樣；新手機上他那一列是他的名稱加上「 (You)」；名冊裡代表他的是新手機，舊手機的紀錄不代表任何人。新手機上的個人支出、分類、設定和別的群組，都是舊手機寫匯出檔那一刻的，也就是它讀到配對碼、同步完的時候。之後各支手機照常記帳和同步；舊手機寫匯出檔之後、完成換機之前別人上傳的變更，新手機同步之後都有。舊手機下一次同步時，那些共同帳本成為唯讀副本，記著它是被換機取代的（sync 的 SYNC-330.2），secure store 裡不再有它們的群組鑰匙（SYNC-302.1）；它的個人支出照常能看、能改。

#### Scenario: 新手機是 Dana

- **WHEN** 有 Dana 付 80.00 USD、Taylor、Casey、Blake 和 Dana 分攤的 Supper；Dana 的手機搬到新手機；新手機和 Taylor 的手機都同步
- **THEN** 新手機上 Brisbane 的成員依序是 Taylor、Casey、Blake 和 Dana，Members 上是「Dana (You)」，沒有前成員；兩支手機上 Brisbane 的資料一模一樣：Supper 仍是 Dana 付的，每個人的已付、份額和淨額都沒有變；名冊裡代表 Dana 的只有新手機；API 上 Brisbane 的鑰匙世代是 2，成員手機是 Taylor 的手機和新手機；新手機上有 Coffee

#### Scenario: 寫匯出檔之後別人記的帳

- **WHEN** Dana 的手機送出資料之後、新手機按「Replace」之前，Taylor 的手機新增 Taxi 並同步；之後新手機搬好，再同步
- **THEN** 新手機上有 Taxi

#### Scenario: 之後各自記帳

- **WHEN** 接著新手機在 Brisbane 新增 Lunch，Taylor 的手機新增 Tram，兩支手機各同步兩次
- **THEN** 兩支手機都有 Lunch 和 Tram，各一筆；Lunch 的事件的時間戳記的裝置 ID 是新手機的；API 上那兩個事件的鑰匙世代都是 2

#### Scenario: 舊手機

- **WHEN** 接著 Dana 的手機重新啟動 app，再試著在 Brisbane 新增支出
- **THEN** API 拒絕它的下載，原因是不是成員，回應帶著 `x-replaced: transfer`；Brisbane 是唯讀副本，橫幅是「You moved this group to another phone. This copy is read-only and won't update.」（groups 的 GROUPS-155.5），沒有 Lunch 和 Tram，沒有「Add expense」；secure store 裡沒有 Brisbane 的群組鑰匙；Coffee 還在，個人支出照常能新增

#### Scenario: 別的成員手機先換鑰匙

- **WHEN** 新手機搬好之後還沒有同步，Taylor 的手機先同步
- **THEN** Taylor 的手機下載到新手機的名冊紀錄的事件，替群組換鑰匙，`boxes` 是給它自己和新手機的，帶著把名冊紀錄 D 改成不代表任何人的事件；之後新手機同步，下載停在那個事件前，照 SHARING-278.1 拿到鑰匙世代 2 的群組鑰匙，兩支手機的資料一模一樣

#### Scenario: 只有一支成員手機的群組

- **WHEN** Brisbane 只有 Dana 的手機一支成員手機；它搬到新手機，新手機同步
- **THEN** 新手機替群組換鑰匙，`boxes` 只有給它自己的；之後在 Brisbane 新增的支出照常上傳

### Requirement: SHARING-361.2 (manual) 兩支真的手機：掃 QR code 搬到新手機

WHEN 使用者在一支真的手機上按「Show QR Code」，用另一支在共同帳本裡的真的手機按「Scan QR Code」掃它，iPhone 和 Android 手機各當一次新手機，the mobile app SHALL 在舊手機第一次按時由系統問相機的權限，掃到之後舊手機顯示驗證碼的欄位、新手機顯示六位數字；輸入並按「Move to New Phone」之後兩支手機都顯示進度，新手機跳出確認框，按「Replace」之後它是原本那位成員，舊手機當場跳出「Move Complete」，它的共同帳本是唯讀副本，橫幅是被換機取代的那一句；從顯示 QR code 到結束，兩支手機放著不碰都不會自動鎖定螢幕。系統只問相機的權限，不問麥克風的。另外做一次不用相機的：新手機按「Share Code」把配對碼傳到舊手機，在舊手機貼上、按「Continue」，一樣搬得過去。再做一次兩支手機都用行動網路的：QR code 顯示了大約九分鐘才掃，一樣搬得過去，連線沒有因為閒著而斷。

### Requirement: SHARING-362.3 授權失效的手機按 Show QR Code 時，先換一個新的裝置身分

WHEN 使用者按「Show QR Code」，而這支手機授權失效（SHARING-29.1），the mobile app SHALL 先照 SHARING-321.1 替這支手機換一個新的裝置身分，再照常繼續（SHARING-373.1）：它上面還不是唯讀副本的共同帳本成為唯讀副本，原因是授權失效，本機資料存著的每個申請連同 secure store 裡記在它們底下的東西都刪掉。IF 換不成，也就是 SHARING-321.1 說的那幾種情況，THEN the mobile app SHALL 讓這支手機和之前一樣是授權失效，裝置 ID、共同帳本和申請都不變（SHARING-321.1），不送任何請求，並跳出標題「Unable to Show QR Code」、內容「Something went wrong. Try again.」的提示框，不是 SHARING-141.2 送申請時的那一個；關掉之後畫面仍是新手機那一邊。

#### Scenario: 匯入過舊手機的匯出檔的手機

- **WHEN** 一支手機匯入了 Dana 的手機的匯出檔，所以它授權失效，Brisbane 在它上面是唯讀副本；按「Show QR Code」
- **THEN** API 收到一個新的裝置 ID 的註冊，再收到那個裝置 ID 簽的開始換機的請求；QR code 的配對碼裡的 box 公開金鑰是新的 seed 導出的

#### Scenario: 之後搬好了

- **WHEN** 接著 Dana 的手機送來資料，按「Replace」，API 回答換機好了
- **THEN** Brisbane 是共同帳本，不是唯讀副本，這支手機在裡面用的裝置 ID 是新的那一個

#### Scenario: 換不成新的裝置身分

- **WHEN** 那支授權失效的手機的 secure store 存不了東西；按「Show QR Code」
- **THEN** 跳出「Unable to Show QR Code」，內容是「Something went wrong. Try again.」；API 沒有收到註冊和開始換機的請求；裝置 ID 不變，Brisbane 仍是唯讀副本，原因是授權失效

### Requirement: SHARING-390.2 有申請的手機連上那個群組的房間

WHEN 一支註冊過的手機送 `GET /invites/<代號>/socket` 的 WebSocket 升級請求，而它在這個有效的邀請底下有申請，the API SHALL 回 101，把這條連線當成這支手機的申請的手機的連線，交給這個邀請的群組的房間（sync 的門鈴）：它只收到申請的通知（SHARING-391.1），帳本的通知不送給它（sync 的 SYNC-361.1），它在連線上照 sync 的 SYNC-364.1，只送 `ping`，送別的訊息就被關閉。升級請求是簽名的請求，和別的請求通過一樣的檢查（SHARING-31.2），算在這支手機一分鐘的 60 個請求裡（SHARING-37.1），連上之後的訊息不簽名也不算；回的 101 不帶 `Sec-WebSocket-Extensions`。IF 這個請求不該連上，THEN the API SHALL 拒絕，回報這個順序裡最前面的原因：代號不是 16 bytes 的 base64url 寫法、網址帶了查詢，或這個 `GET` 不是 WebSocket 升級請求，原因是內容不對（路徑後面只有 `?`、沒有別的字元的請求輪不到這裡：它組不出要簽的 bytes，在交給路由之前就因為簽名被拒絕，SHARING-18.1、SHARING-34.2）；代號不是有效的邀請的代號，原因是沒有這個邀請（404），API 沒見過的代號、過期的和撤回的邀請得到的回應一模一樣；這支手機是那個邀請的群組的成員手機，原因是已經是成員（409）；這支手機在這個邀請沒有申請，原因是沒有這個申請（404，`no-request`）。被拒絕的請求得到的是那個拒絕的狀態碼和內容，不是 101。WHEN 一支在這個房間已經有一條申請的手機的連線的手機又連上一次，the API SHALL 關閉它原本那一條，留下新的。同樣的路徑配上別的方法不是這個請求：API 把它當成路徑沒有路由的請求，回答找不到。

#### Scenario: 連上

- **WHEN** Casey 的手機連上代號 A 的房間；之後 Taylor 的手機拒絕它的申請
- **THEN** 升級請求得到 101，連線開著；它收到 `{"type":"requests"}`

#### Scenario: 沒有簽名

- **WHEN** 一個沒有簽名欄位的 `GET /invites/3q2-7wEjRWeJq83vEjRWeA/socket` 升級請求到了
- **THEN** 照 SHARING-32.1 被拒絕，不是 101；同一個請求由 Casey 的手機簽了名就連上

#### Scenario: 沒有申請

- **WHEN** 一支註冊過、在代號 A 沒有申請的手機連上代號 A 的房間；另一次，Casey 的手機取消了申請，或 Taylor 的手機拒絕了它，之後 Casey 的手機再連
- **THEN** 都被拒絕，原因是沒有這個申請（404），回應是 `{"error":"no-request"}`

#### Scenario: 成員手機

- **WHEN** Taylor 的手機連上代號 A 的房間；另一次，Taylor 的手機同意了 Casey 的申請，之後 Casey 的手機再連
- **THEN** 都被拒絕，原因是已經是成員（409）

#### Scenario: 沒有這個邀請

- **WHEN** Casey 的手機連上沒有人建立過的代號 B 的房間；另一次，Taylor 的手機撤回了代號 A 的邀請，Casey 的手機和 Taylor 的手機各連上代號 A 的房間
- **THEN** 都被拒絕，原因是沒有這個邀請（404）：邀請不在了的時候，成員手機得到的也是這個原因

#### Scenario: 邀請到期的那一刻

- **WHEN** API 的時間是 T+604,799,999，Casey 的手機連上代號 A 的房間；另一次，API 的時間是 T+604,800,000
- **THEN** 第一次得到 101；第二次被拒絕，原因是沒有這個邀請

#### Scenario: 別的群組的邀請

- **WHEN** Tokyo 有代號 B 的有效邀請；Casey 的手機連上代號 B 的房間
- **THEN** 被拒絕，原因是沒有這個申請：它的申請在代號 A

#### Scenario: 寫得不對

- **WHEN** 升級請求的代號少一個字元；多一個字元；最後一個字元是 16 bytes 的寫法不會有的 `B`；裡面有 `.`；或路徑後面有 `?x=1`
- **THEN** 都被拒絕，原因是內容不對（400）

#### Scenario: 路徑後面只有 `?`

- **WHEN** Casey 的手機送 `GET /invites/3q2-7wEjRWeJq83vEjRWeA/socket?` 的升級請求，簽的就是這段路徑；之後它送沒有 `?` 的同一個請求
- **THEN** 第一個被拒絕，原因是簽名（401），不是內容不對；第二個得到 101

#### Scenario: 寫得不對排在別的原因前面

- **WHEN** Casey 的手機連上沒有人建立過的代號 B 的房間，路徑後面有 `?x=1`；Taylor 的手機連上代號 A 的房間，路徑後面有 `?x=1`
- **THEN** 都被拒絕，原因是內容不對（400）；沒有 `?x=1` 時，前者的原因是沒有這個邀請，後者是已經是成員

#### Scenario: 不是升級請求，和別的方法

- **WHEN** Casey 的手機送簽名的 `GET /invites/3q2-7wEjRWeJq83vEjRWeA/socket`，沒有要求升級成 WebSocket；它再對同一個路徑送簽名的 `POST`
- **THEN** 第一個被拒絕，原因是內容不對；第二個 API 回答找不到，和路徑沒有路由的請求一樣

#### Scenario: 不協商壓縮

- **WHEN** 升級請求帶著 `Sec-WebSocket-Extensions: permessage-deflate; client_max_window_bits`
- **THEN** 得到 101，回應沒有 `Sec-WebSocket-Extensions`

#### Scenario: 算一個請求

- **WHEN** Casey 的手機送出申請滿一分鐘之後，在同一分鐘內送了 59 個請求，再連上代號 A 的房間；連上之後送 100 則 `ping`，再送一個別的請求
- **THEN** 連上了，100 則 `ping` 各得到一則 `pong`；最後那個請求被拒絕，原因是請求太多

#### Scenario: 同一支手機再連一次

- **WHEN** Casey 的手機連著代號 A 的房間，又連上一次；之後 Taylor 的手機拒絕它的申請
- **THEN** 第一條連線被關閉，沒有收到通知；第二條收到申請的通知

#### Scenario: 送別的訊息

- **WHEN** Taylor 的手機和 Casey 的手機都連著；Casey 的手機送 `{"type":"requests"}`
- **THEN** Casey 的手機的連線被關閉；Taylor 的手機的連線沒有收到任何訊息，還開著

### Requirement: SHARING-391.1 申請變了時通知成員手機，申請有了結果時通知那支申請的手機

WHEN 一個群組的一個申請被存下或換了內容（SHARING-112.1、SHARING-113.1），被申請的手機取消（SHARING-117.2），被成員手機拒絕（SHARING-172.1），被同意（SHARING-173.2）或接手（SHARING-300.1）的請求同意，或成員手機撤回了這個群組有效的邀請（SHARING-82.1），the API SHALL 在那個請求做完之後，對這個群組的房間裡每一條成員手機的連線送一則申請的通知，送這個請求的手機自己的連線除外。通知是文字訊息 `{"type":"requests"}`，不帶申請的內容、裝置 ID、代號和個數。WHEN 一個申請被拒絕、同意或接手，the API SHALL 另外對那支申請的手機在這個房間的連線送一則申請的通知；別的申請的手機不通知，申請被存下、換了內容和取消的時候也不通知任何申請的手機。WHEN 邀請被撤回，或群組在最後一支成員手機退出時被刪除（SHARING-255.1），the API SHALL 對那個邀請底下每一支申請的手機的連線各送一則申請的通知：它們問結果時得知邀請不再有效。WHEN 建立邀請的請求把一個有效的邀請的名片換成它帶的那一張（SHARING-78.1：它的 cursor 大於或等於存著的），the API SHALL 對那個邀請底下每一支申請的手機的連線各送一則申請的通知，連線照舊：名片上的成員變了，申請可能要重選（SHARING-212.2）；新建立的邀請、名片沒有換掉的請求（它的 cursor 比存著的小）都不通知，成員手機的連線不因為名片收到通知。WHEN 一支手機在一個邀請底下不再有申請——它取消了，被拒絕、同意或接手了，邀請被撤回了，或群組在最後一支成員手機退出時被刪除了——the API SHALL 關閉它的申請的手機的連線，該通知它的時候先送通知再關閉；之後它再連，照 SHARING-390.2 被拒絕。被拒絕的請求，和什麼都沒有改的撤回（沒有這個有效的邀請），不通知任何人，也不關閉任何連線。通知只送給這個群組的房間；那時已經不是成員手機的手機的連線照 sync 的 SYNC-362.1 收不到，被關閉。

#### Scenario: 有人申請

- **WHEN** Taylor 的手機和 Dana 的手機連著 Brisbane 的房間；另一支手機在代號 A 送出申請
- **THEN** 兩條連線各收到一則文字訊息 `{"type":"requests"}`

#### Scenario: 換了內容

- **WHEN** Taylor 的手機連著 Brisbane 的房間，Casey 的手機連著代號 A 的房間；Casey 的手機再送一次申請，內容不同；之後 Taylor 的手機拒絕它
- **THEN** 換內容之後 Taylor 的手機的連線收到一則申請的通知；Casey 的手機的連線到被關閉為止只收到一則，是被拒絕的那一則

#### Scenario: 取消

- **WHEN** Taylor 的手機連著 Brisbane 的房間，Casey 的手機連著代號 A 的房間；Casey 的手機取消申請
- **THEN** Taylor 的手機的連線收到一則申請的通知；Casey 的手機的連線被關閉，關閉之前沒有收到任何訊息

#### Scenario: 拒絕

- **WHEN** Taylor 的手機和 Dana 的手機連著 Brisbane 的房間，Casey 的手機連著代號 A 的房間；Taylor 的手機拒絕 Casey；之後 Dana 的手機上傳一個新的事件
- **THEN** Casey 的手機的連線收到一則申請的通知，接著被關閉；Dana 的手機的連線收到一則申請的通知；Taylor 的手機的連線收到的下一則訊息是 Dana 上傳的帳本的通知

#### Scenario: 同意

- **WHEN** Taylor 的手機連著 Brisbane 的房間，Casey 的手機連著代號 A 的房間；Taylor 的手機同意 Casey；之後 Dana 的手機上傳一個新的事件
- **THEN** Casey 的手機的連線收到一則申請的通知，接著被關閉；Taylor 的手機的連線只收到 Dana 上傳的帳本的通知

#### Scenario: 接手

- **WHEN** Casey 的手機連著代號 A 的房間；Taylor 的手機送接手的請求，讓 Casey 的手機接手 Dana 的手機
- **THEN** Casey 的手機的連線收到一則申請的通知，接著被關閉

#### Scenario: 別的申請的手機

- **WHEN** Evan 的手機也在代號 A 有申請，連著代號 A 的房間，Taylor 的手機連著 Brisbane 的房間；另一支手機送出申請又取消，又一支手機送出申請、被 Taylor 的手機拒絕，Casey 的手機再送一次申請、被 Taylor 的手機同意；之後 Taylor 的手機拒絕 Evan
- **THEN** Taylor 的手機的連線收到四則申請的通知：兩次送出、一次取消和一次換內容，它自己拒絕和同意的不算；Evan 的手機的連線到被關閉為止只收到一則，是它自己被拒絕的那一則

#### Scenario: 被拒絕的請求

- **WHEN** Taylor 的手機連著 Brisbane 的房間，Casey 的手機連著代號 A 的房間；Casey 的手機送內容是 `{}` 的申請；或 Dana 的手機送出申請；或 Dana 的手機拒絕 Casey、`request` 是別的內容的 SHA-256；或 Dana 的手機送內容是 `{}` 的同意；之後 Dana 的手機上傳一個新的事件
- **THEN** 那個請求被拒絕；Taylor 的手機的連線收到的下一則訊息是 Dana 上傳的帳本的通知；Casey 的手機的連線還開著，沒有收到任何訊息

#### Scenario: 別的群組的房間

- **WHEN** Taylor 的手機連著 Brisbane 的房間，也連著 Tokyo 的房間；有人申請加入 Brisbane；之後 Dana 的手機上傳一個新的事件到 Tokyo
- **THEN** Brisbane 的連線收到申請的通知；Tokyo 的連線收到的下一則訊息是帳本的通知

#### Scenario: 撤回邀請

- **WHEN** Casey 的手機和另一支有申請的手機連著代號 A 的房間，Taylor 的手機和 Dana 的手機連著 Brisbane 的房間；Taylor 的手機撤回代號 A 的邀請；之後 Dana 的手機上傳一個新的事件
- **THEN** 兩支申請的手機的連線各收到一則申請的通知，接著被關閉；Casey 的手機再連，被拒絕，原因是沒有這個邀請；Dana 的手機的連線收到一則申請的通知；Taylor 的手機的連線收到的下一則訊息是 Dana 上傳的帳本的通知

#### Scenario: 什麼都沒有改的撤回

- **WHEN** Taylor 的手機和 Dana 的手機連著 Brisbane 的房間，Casey 的手機連著代號 A 的房間；Dana 的手機撤回沒有人建立過的代號 B；之後 Dana 的手機上傳一個新的事件
- **THEN** 撤回好了；Taylor 的手機的連線收到的下一則訊息是帳本的通知；Casey 的手機的連線還開著，沒有收到任何訊息

#### Scenario: 新建立的邀請

- **WHEN** Brisbane 沒有邀請；Taylor 的手機和 Casey 的手機連著 Brisbane 的房間；Dana 的手機用代號 A 建立邀請；接著有人申請
- **THEN** 兩條連線收到的第一則訊息都是那一則申請的通知

#### Scenario: 名片換了

- **WHEN** Casey 的手機和另一支有申請的手機連著代號 A 的房間，Taylor 的手機連著 Brisbane 的房間；Dana 的手機替代號 A 送另一張名片，cursor 和存著的一樣是 0，API 換成這一張；之後 Dana 的手機上傳一個新的事件，Taylor 的手機拒絕 Casey
- **THEN** 名片換了之後兩支申請的手機的連線各收到一則申請的通知，都還開著；Casey 的手機的連線到被關閉為止一共收到兩則；Taylor 的手機的連線收到的下一則訊息是 Dana 上傳的帳本的通知，沒有因為名片收到通知

#### Scenario: 名片沒有換

- **WHEN** Brisbane 有一個事件，Dana 的手機用 cursor 1 替代號 A 送過名片；Casey 的手機連著代號 A 的房間；Taylor 的手機用 cursor 0 送另一張名片，API 留著原本那一張；之後 Taylor 的手機拒絕 Casey
- **THEN** Casey 的手機的連線到被關閉為止只收到一則申請的通知，是被拒絕的那一則

#### Scenario: 群組被刪除

- **WHEN** Brisbane 只有 Taylor 的手機一支成員手機，Casey 的手機和另一支有申請的手機連著代號 A 的房間；Taylor 的手機退出
- **THEN** 兩支申請的手機的連線各收到一則申請的通知，接著被關閉；Casey 的手機再連，被拒絕，原因是沒有這個邀請

### Requirement: SHARING-392.1 成員的手機收到申請的通知時列出申請

WHEN 一個共同帳本的門鈴連線（sync 的 SYNC-370.2）收到申請的通知，the mobile app SHALL 照 SHARING-190.2 列出它的申請一次，不同步，不送事件 API 的請求；SHARING-190.2 不列出的時候——封存的共同帳本、這支手機沒有存著它還沒到期的邀請，或它有申請正在處理（SHARING-202.1）——這裡也不送請求。列完之後，收到的申請照 SHARING-190.2 取代上一次的，群組的畫面和 Members 不必關閉再打開就跟著換（groups 的 GROUPS-130.2、GROUPS-131.2）；列出沒有成功時照 SHARING-190.2，收到的申請不變，不顯示任何提示。同一個共同帳本因為通知而開始的列出，兩次開始之間至少隔 5,000 毫秒，算的是經過的時間：上一次這樣開始還不到 5,000 毫秒時收到的通知，等滿 5,000 毫秒才列一次，等的時候再收到幾則都只有這一次。等著的這一次在等滿 5,000 毫秒時列出，不論收到通知的那條連線還在不在；等的時候 app 進到背景，或本機資料的全部內容被取代（sync 的 SYNC-370.2），就不列這一次，和 sync 的 SYNC-372.1 一樣：回到前景之後連線接上的那一次同步照 SHARING-190.2 列出。IF 該列的時候這個共同帳本已經有一個列出的請求還沒有結束，THEN the mobile app SHALL 等它結束之後再列這一次：通知說的是那個請求送出之後才發生的事。

#### Scenario: 收到通知

- **WHEN** Dana 申請當新成員；房間通知申請變了；之後打開 Brisbane 的畫面
- **THEN** 通知到的時候 API 馬上收到一個 `GET /groups/<Brisbane 的群組 ID>/requests`，沒有收到事件 API 的請求；Brisbane 的畫面一打開就有「1 person wants to join」，這時 API 沒有再收到請求

#### Scenario: 群組的畫面開著

- **WHEN** Brisbane 的畫面開著，沒有申請的按鈕；Dana 申請當新成員；房間通知申請變了
- **THEN** 不到 1 秒，畫面上出現「1 person wants to join」

#### Scenario: Members 開著

- **WHEN** Brisbane 的 Members 開著，沒有申請；Dana 申請當新成員，房間通知申請變了；5 秒後 Dana 的手機取消申請，房間再通知一次
- **THEN** 第一則通知之後不到 1 秒，Members 的「Requests」那一區有 Dana 那一列；第二則之後不到 1 秒，沒有那一區

#### Scenario: 沒有邀請的共同帳本

- **WHEN** Tokyo 是從來沒有邀請的共同帳本，它的門鈴連線接著；Tokyo 的房間通知申請變了，過了 1 秒；Brisbane 的房間通知申請變了
- **THEN** API 沒有收到列出 Tokyo 的申請的請求；收到一個列出 Brisbane 的

#### Scenario: 封存的共同帳本

- **WHEN** 房間通知申請變了，API 收到一個列出的請求；封存 Brisbane；5 秒後房間再通知一次，過了 1 秒
- **THEN** 封存之後 API 沒有收到列出 Brisbane 的申請的請求

#### Scenario: 正在處理申請

- **WHEN** 在 Brisbane 的 Members 對 Dana 的申請按「Approve」，API 還沒回答同意的請求；房間通知申請變了，過了 1 秒
- **THEN** 從按下去起 API 沒有收到列出申請的請求

#### Scenario: 5 秒內的通知

- **WHEN** 房間通知申請變了，手機開始列出；1 秒後房間再通知兩次；從第一則通知算起過了 4,999 毫秒，再過 1 毫秒，再過 1 分鐘
- **THEN** 4,999 毫秒時 API 只收到一個列出的請求；5,000 毫秒時收到第二個；之後 1 分鐘沒有第三個

#### Scenario: 等的時候連線斷了

- **WHEN** 房間通知申請變了，手機開始列出；1 秒後 Dana 申請當新成員，房間再通知一次，接著連線斷了，之後的升級請求都被拒絕；從第一則通知算起過了 4,999 毫秒，再過 1 毫秒
- **THEN** 4,999 毫秒時 API 只收到一個列出的請求；5,000 毫秒時收到第二個；打開 Brisbane 的畫面，有「1 person wants to join」

#### Scenario: 上一個列出還沒有結束

- **WHEN** API 不回答列出的請求；房間通知申請變了，再通知一次；從第一則通知算起過了 6 秒；Dana 申請當新成員；API 回答了
- **THEN** 6 秒時 API 只收到一個列出的請求；回答之後收到第二個；打開 Brisbane 的畫面，有「1 person wants to join」

#### Scenario: 列出沒有成功

- **WHEN** Dana 申請當新成員，房間通知申請變了，手機列出了；手機沒有網路，5 秒後房間再通知一次；打開 Brisbane 的畫面；回到 Expenses 分頁，網路回來，Evan 也申請了，5 秒後房間再通知一次
- **THEN** 沒有網路的那一次，手機試了，API 沒有收到請求，沒有提示框，Brisbane 的畫面仍是「1 person wants to join」；最後一則通知到的時候 API 收到一個列出的請求，Brisbane 的畫面是「2 people want to join」

### Requirement: SHARING-393.2 等待同意的申請保持一條門鈴連線，接上和收到通知時問結果

WHILE app 在前景，the mobile app SHALL 替本機資料裡每個等待同意或要重選的申請保持一條申請的手機的連線：一條 WebSocket，網址是 API 的網址把 `https` 換成 `wss`、後面接 `/invites/<代號>/socket`，升級請求帶著和別的請求一樣寫法的簽名（SHARING-25.1），用這支手機的裝置身分，沒有內容。app 打開時替每一個開始連，申請成為等待同意的時候（API 回答申請送出了，或問結果得知 API 已經收下它，SHARING-211.1）替它開始連，一個申請同時最多一條連線或一次嘗試。app 進到背景時關閉、回到前景時再連，本機資料的全部內容被取代時關閉，取代完成的那一刻本機資料裡的申請到 app 下一次打開才再連，取代之後才成為等待同意的申請照上一句在那時開始連，secure store 一時讀不了時當成接不上，接不上和斷了的時候隔一段時間再試，連線上的 `ping`，都照 sync 的 SYNC-370.2、SYNC-373.1 和 SYNC-374.1，只是這裡接上時做的是問結果，不是同步；接不上的時候不顯示任何提示，也不因此問結果。WHEN 這條連線接上，每一次接上都算，或它收到申請的通知，the mobile app SHALL 替那個申請問一次結果（SHARING-210.2 的請求），照問到的處理（SHARING-211.1 到 SHARING-221.1）：被同意了就加入，Join Group 關著時照 SHARING-220.1 不打開任何畫面；Join Group 和申請的卡片不必關閉再打開就跟著換（SHARING-225.1、groups 的 GROUPS-108.2）；問不到時照 SHARING-215.1，申請不變。IF 那時這個申請已經在問結果，THEN the mobile app SHALL 等那一次有了結果，再問一次：通知說的是那一次問了之後才發生的事。同一個申請因為通知而開始的問結果，兩次開始之間至少隔 5,000 毫秒，算的是經過的時間：上一次這樣開始還不到 5,000 毫秒時收到的通知，等滿 5,000 毫秒才問一次，等的時候再收到幾則都只有這一次；連線接上時的那一次不算在這裡面。等著的這一次在等滿 5,000 毫秒時問，不論收到通知的那條連線還在不在：申請被同意、拒絕或邀請被撤回時，房間通知之後接著就關閉連線（SHARING-391.1），這一次照樣問，手機最晚在這時得知。IF 等的時候 app 進到背景，或本機資料的全部內容被取代（sync 的 SYNC-370.2），THEN the mobile app SHALL 不問等著的這一次：回到前景時照 SHARING-210.2 和連線接上時各問一次。等著的一次，不論等的是滿 5,000 毫秒還是前一次有結果，該問的時候這個申請已經不是等待同意或要重選的，就不問。WHEN 申請不再是等待同意或要重選的——加入了、同意了還沒加入好、被拒絕、邀請不再有效，或被使用者取消而刪掉了——the mobile app SHALL 關閉它的連線，不再替它連；加入的群組照 sync 的 SYNC-370.2 有它自己的連線。還沒送出的申請不連。IF 這個 build 沒有設定 API 的網址，或這支手機授權失效（SHARING-29.1），THEN the mobile app SHALL 不送升級請求。

#### Scenario: 送出之後連上

- **WHEN** 送出申請
- **THEN** 手機開了一條連線，網址是 `wss://api.example.test/invites/3q2-7wEjRWeJq83vEjRWeA/socket`，升級請求的裝置 ID 是這支手機的，簽名通過 API 的檢查；連線接上時 API 收到一個 `GET /invites/3q2-7wEjRWeJq83vEjRWeA/request`；Join Group 仍顯示「Waiting for Approval」

#### Scenario: 被同意

- **WHEN** 送出申請之後關閉 Join Group，停在 Groups 根畫面；Taylor 的手機同意了它；房間通知申請變了；之後過了一小時
- **THEN** 通知到的時候 API 馬上收到一個問結果的請求；Dana 的手機加入 Brisbane，申請的卡片換成群組的卡片，沒有打開任何畫面；申請的連線由手機關閉，Brisbane 的門鈴連線接上；那一小時沒有再替那個申請連

#### Scenario: 兩個等待同意的申請

- **WHEN** 這支手機送出了 Brisbane 的申請（代號 A）和 Tokyo 的申請（代號 B），都在等待同意；代號 B 的房間通知申請變了
- **THEN** 兩個申請各有一條連線接著；API 只多收到一個問結果的請求，是 `GET /invites/<代號 B>/request`

#### Scenario: 資料被取代之後才送出的申請

- **WHEN** API 有房間；一支新手機收下 Dana 的手機的資料，按「Replace」，API 回答換機好了；之後它送出加入 Brisbane 的申請
- **THEN** app 沒有重新啟動，也沒有到過背景，手機就替那個申請開一條連線，接上

#### Scenario: 等的時候資料被取代

- **WHEN** 送出申請之後匯出資料；房間通知申請變了，手機問結果；1 秒後房間再通知一次；不到 5 秒，匯入剛才的匯出檔，裡面那個申請仍在等待同意，app 回到載入後的樣子（backup 的 BACKUP-14.1）；過了一小時；app 到過背景又回來
- **THEN** 匯入完成時申請的連線由手機關閉；app 回到載入後的樣子之後的那一小時，API 沒有收到任何請求，手機也沒有替那個申請開新的連線：等著的那一次沒有問；回到前景之後新的連線接上

#### Scenario: 等待的畫面開著時被拒絕

- **WHEN** Join Group 顯示「Waiting for Approval」；Taylor 的手機拒絕了它；房間通知申請變了；之後過了一小時
- **THEN** 不到 1 秒，Join Group 換成「Request Declined」那一頁（SHARING-213.1）；連線由手機關閉，那一小時沒有再連

#### Scenario: 邀請被撤回

- **WHEN** Join Group 顯示「Waiting for Approval」；Taylor 的手機撤回了邀請；房間通知申請變了
- **THEN** 不到 1 秒，Join Group 換成「Invite No Longer Valid」那一頁（SHARING-214.1）；連線由手機關閉

#### Scenario: 還在等

- **WHEN** 送出申請之後停在 Groups 根畫面；房間通知申請變了，API 回答還在等；過了 20 秒
- **THEN** API 只多收到一個問結果的請求；卡片仍是「Waiting for approval」，連線還接著，沒有提示框

#### Scenario: 要重選的申請

- **WHEN** 送出申請之後停在 Groups 根畫面；名片上多了一位叫 Dana 的成員；房間通知申請變了；卡片成為「Choose again」，5 秒後房間再通知一次
- **THEN** API 多收到兩個問結果的請求；連線還是原本那一條，接著

#### Scenario: 5 秒內的通知

- **WHEN** 送出申請之後停在 Groups 根畫面；房間通知申請變了，手機問結果；1 秒後房間再通知兩次；從第一則通知算起過了 4,999 毫秒，再過 1 毫秒，再過 1 分鐘
- **THEN** 4,999 毫秒時 API 只多收到一個問結果的請求；5,000 毫秒時收到第二個；之後 1 分鐘沒有第三個

#### Scenario: 正在問結果

- **WHEN** 送出申請之後停在 Groups 根畫面；API 不回答問結果的請求；房間通知申請變了；Taylor 的手機同意了它，房間再通知一次；從第一則通知算起過了 6 秒；之後 API 把第一個問結果的請求回答成還在等
- **THEN** 6 秒時 API 只多收到一個問結果的請求；回答之後再收到一個，Dana 的手機加入 Brisbane

#### Scenario: 等的時候被同意，連線被關閉

- **WHEN** 送出申請之後停在 Groups 根畫面；房間通知申請變了，手機問結果，API 回答還在等；2 秒後 Taylor 的手機同意了它，房間再通知一次，接著關閉連線，之後的升級請求都被拒絕；從第一則通知算起過了 4,999 毫秒，再過 1 毫秒
- **THEN** 4,999 毫秒時 API 只多收到一個問結果的請求，Dana 的手機還沒有加入；5,000 毫秒時收到第二個，Dana 的手機加入 Brisbane

#### Scenario: 等的時候進到背景

- **WHEN** 送出申請之後停在 Groups 根畫面；房間通知申請變了，手機問結果；1 秒後房間再通知一次；app 進到背景，過了一小時；回到前景，新的連線接上，再過 1 分鐘
- **THEN** 在背景的那一小時 API 沒有多收到問結果的請求；回到前景之後多收到兩個，app 打開時的一個和連線接上時的一個，沒有第三個

#### Scenario: 前一次問到同意了

- **WHEN** 送出申請之後停在 Groups 根畫面；Taylor 的手機同意了它；API 不回答問結果的請求；房間通知申請變了，再通知一次；之後 API 回答了，過了 1 分鐘
- **THEN** Dana 的手機加入 Brisbane；API 只多收到一個問結果的請求

#### Scenario: 同意了還沒加入好

- **WHEN** 送出申請之後停在 Groups 根畫面；Taylor 的手機同意了它，API 沒有給它的快照；房間通知申請變了；之後過了一小時
- **THEN** 卡片成為「Approved」，Dana 的手機還沒有加入；申請的連線由手機關閉，那一小時沒有再替它連

#### Scenario: 連線斷了又接上

- **WHEN** 送出申請之後停在 Groups 根畫面；房間關閉連線；Taylor 的手機同意了它；過了 999 毫秒，再過 1 毫秒
- **THEN** 999 毫秒時手機沒有再試，也沒有問結果；1,000 毫秒時新的連線接上，API 收到一個問結果的請求，Dana 的手機加入 Brisbane；沒有提示框

#### Scenario: 進到背景再回來

- **WHEN** 送出申請之後停在 Groups 根畫面；app 進到背景，過了一小時；回到前景
- **THEN** 進到背景時連線由手機關閉，那一小時沒有嘗試；回到前景之後新的連線接上，API 多收到兩個問結果的請求：app 打開時的一個（SHARING-210.2），和連線接上時的一個

#### Scenario: 重新啟動

- **WHEN** 送出申請之後重新啟動 app
- **THEN** 手機替那個申請開一條新的連線；API 多收到兩個問結果的請求

#### Scenario: 還沒送出的申請

- **WHEN** 沒有網路時按了「Send Request」；網路回來，過了 1 分鐘；按「Try Again」，API 回答申請送出了
- **THEN** 那 1 分鐘手機沒有替它開連線；送出之後開一條，接上

#### Scenario: 取消申請

- **WHEN** Join Group 顯示「Waiting for Approval」；按「Cancel Request」並確認，API 回答取消好了；之後過了一小時
- **THEN** 連線由手機關閉，那一小時沒有再連

#### Scenario: 授權失效

- **WHEN** 送出申請之後，secure store 裡這支手機的身分不見了；重新啟動 app，過了一小時
- **THEN** 重新啟動之後手機沒有送出任何升級請求

#### Scenario: 一直被拒絕

- **WHEN** API 拒絕每一個升級請求；送出申請，關閉 Join Group，過了 30 秒
- **THEN** 手機在申請送出時、之後的第 1、6 和 21 秒各試一次；API 沒有收到問結果的請求；沒有提示框

#### Scenario: ping

- **WHEN** 申請的連線接上之後過了 29,999 毫秒，再過 1 毫秒，到第 60,000 毫秒
- **THEN** 手機在第 30,000 和第 60,000 毫秒各送一則 `ping`，之前沒有送；連線還接著，API 沒有多收到問結果的請求
