# Sharing

## Purpose

Shared ledgers recognize phones by their keys, and content leaves a phone only once it is encrypted (ADR-0015, ADR-0022). This spec has eighteen parts: the encryption tools of `packages/domain` (SHARING-1.1 to 16.1); the mobile app's device identity, and how it signs every request it sends to the API (SHARING-19.2 to 30.1, 43.1, 45.1, 46.1); how the API registers phones, checks signatures and limits requests (SHARING-31.2 to 42.2, 44.1, 47.1 to 51.1); the groundwork of invite links (SHARING-60.3 to 76.1); how the API stores a shared ledger's invite and its card (SHARING-77.1 to 89.1); how the mobile app makes a group a shared ledger, and creates and revokes invites (SHARING-90.1 to 111.1); how the API stores join requests under an invite (SHARING-112.1 to 122.1); how the mobile app lets someone who has an invite link see the group, choose who they are, send a request and wait for approval (SHARING-123.1 to 145.1); how the API lets member phones list, approve and reject requests, and tells the requesting phone the result (SHARING-170.1 to 188.1); how the mobile app lets members approve or reject requests, and lets the requesting phone learn the result and join (SHARING-190.2 to 229.1); how the API lets member phones remove other member phones, leave and rotate the key (SHARING-250.1 to 265.1); how the mobile app removes members who have a phone, leaves, rotates a group's key and gets the new keys (SHARING-270.2 to 289.6); how the API lets a member phone approve a takeover, remove the old phone and rotate the key in one request (SHARING-300.1 to 308.1); and how the mobile app lets someone take over a member who already has a phone and lets members approve the takeover, and how a phone whose authorization has lapsed gets a new device identity (SHARING-320.1 to 330.1); the pairing code, the verification code, the bundle, and the move API and its rooms (SHARING-311.2 to 319.2, 329.3, 334.1 to 337.3, 363.1 to 371.1, 420.1 to 422.1); how the mobile app shows and scans the QR code, and moves the data, and its places in shared ledgers, to the new phone live (SHARING-340.2 to 362.3, 373.1 to 387.1); how the API lets a phone with a request connect to the group's room, and whom it notifies when requests change (SHARING-390.2, 391.1); and what the mobile app does when it receives a request notification (SHARING-392.1, 393.2). The mobile app and the API assemble the bytes to sign with the same function of `packages/domain` (SHARING-17.1, 18.1). The device identity and signatures have no screen: what a phone whose authorization has lapsed shows on screen, besides not being able to invite (SHARING-106.3), is not in this spec.

The encryption tools: encrypting and decrypting content with a key, signing with a private key, sealing content into a box only another phone can open, and deriving keys from key material. The tools sit in an entry point of their own in `packages/domain`, for the mobile app; they store nothing, do not connect to the network, and do not generate keys, private keys, nonces or salts themselves (SHARING-14.1). The algorithms are XChaCha20-Poly1305 (draft-irtf-cfrg-xchacha-03), Ed25519 (RFC 8032), X25519 (RFC 7748) and HKDF-SHA-256 (RFC 5869). Bytes are a `Uint8Array`, written in hexadecimal: `0x01` is one byte, a run without `0x` is bytes in order, and `…` is a part left out. A key is a 32-byte symmetric key. A nonce is 24 bytes the caller gives, and must be a new random value for each encryption or each box sealed. Associated data is bytes that are not encrypted but must be given exactly the same when decrypting; it may be empty. A ciphertext has the format of SHARING-1.1, and its first byte is the format version. A signing private key is a 32-byte Ed25519 private key, and a box private key a 32-byte X25519 private key; each has a 32-byte public key (SHARING-5.1, 7.1). A shared secret is the 32 bytes X25519 computes from one box private key and another box public key. A box is a ciphertext a sender seals for a recipient (SHARING-8.1): the context is bytes given when sealing the box, and may be empty; the salt is 32 bytes that may also be given when sealing the box; opening it needs the two to be the same as when it was sealed. Key material is what a key is derived from, and a purpose is bytes that tell keys apart; the two may each be a string (SHARING-12.1). Decrypting a ciphertext or opening a box can fail in two ways: it cannot be decrypted (SHARING-3.1, 10.1, 11.1), or the format version is unsupported (SHARING-4.2); neither of the two returns any content. When `packages/domain` refuses, it throws an error and outputs no result. An input that is not bytes is always refused first (SHARING-16.1), except that the key material and the purpose of a key derivation may also be strings; the other rules all speak of inputs that are. Not giving an input means it is absent or is `undefined`; only the salt may be left out. The inputs SHARING-15.1 lists (keys, private keys, nonces, a box's salt, and the recipient's public key when sealing a box) are also always refused first when their length is wrong; the bytes to decrypt, the box to open and the sender's public key are reported on as the other rules say, whatever their length.

A device identity is the identity by which a phone is known to the API: a device ID and a seed. The device ID is a lowercase version 4 UUID, stored in the local data (shell); the seed is a 32-byte random value, stored only in `expo-secure-store` (called the secure store below), and neither the local data nor the API has it. The signing private key is derived from the seed (SHARING-21.1), and its public key is this phone's public key; the box private key is derived from the seed too, with a different purpose (SHARING-136.1). A phone is in one of three states: it has no device identity when the local data has no device ID; it has a device identity when the local data has a device ID and the secure store has its seed; its authorization has lapsed when the local data has a device ID but the secure store does not have its seed (SHARING-29.1); a phone whose authorization has lapsed gets a new device identity when the user sends a join request (SHARING-321.1), and at no other time. Sending a request is what the mobile app's other features do to reach the API: they hand over the API's URL, a method, a path and an optional body, and get the API's response, or learn that no response came or that nothing was sent (SHARING-22.1 to 30.1); the body is bytes, and when text is handed over, its UTF-8 encoding is used. Sending a request fails when the caller gets an error, none of the results above (SHARING-24.1, 25.1, 30.1, 45.1). The mobile app reaches the API with the runtime's global `fetch`. Registering is the phone giving its device ID and public key to the API (SHARING-22.1, 38.1). The phone's clock is the phone's own time; the clock offset is the API's time minus the phone's clock, which the API tells the phone (SHARING-27.2), and is 0 until it is known; the corrected time is the phone's clock plus the clock offset. Relaunching the app is quitting the app and opening it again, with what is in the local data and the secure store still there.

A signed request is an HTTP request carrying four fields: the device ID, the request time, the request nonce and the signature. The request time is the time at signing, in milliseconds since 1970-01-01T00:00:00Z; the request nonce is a 16-byte random value, written as 32 lowercase hexadecimal characters, and has nothing to do with the nonces of encryption; the signature is the signing private key's signature (SHARING-6.1) of the bytes to sign (SHARING-17.1), written as 128 lowercase hexadecimal characters. The method is the HTTP method, such as `GET` and `POST`. The path is the part of the request's URL from the `/` after the host to the end, including the `?` and the query when there is a query; it may only be written in a form that is not rewritten when sent or received (SHARING-18.1), so what the phone signs and what the API receives are the same text. The request's body is the HTTP body, 0 bytes when there is none; for a `GET` or `HEAD` request, the API always takes the body as 0 bytes and does not read any HTTP body it carries (SHARING-51.1): the phone does not send a `GET` or `HEAD` with a body (SHARING-45.1), and whether the API can get such a body depends on whether it runs on Node or on Cloudflare Workers. The body hash is the SHA-256 of the body's bytes. The declared body length is the number of bytes the request's `Content-Length` gives; with no `Content-Length` the length is not declared, and then, however the body is sent, its length is known only when its end has arrived; HTTP/1.1's chunked transfer (`Transfer-Encoding: chunked`) is one such way. The body limit is 1,048,576 bytes (1 MiB), the one limit for every request that is not to a public route (SHARING-48.2); the API refuses a body that is too large without waiting for the rest of it (SHARING-49.1), so it need not keep a body over the limit in memory, however large a body someone who has not signed sends. How the four fields go into a request, the body of a registration, and the format of each of the API's responses are all defined in the code of `packages/domain`, and the mobile app and the API use the same copy.

The API's time is the API's own clock when it handles a request, in milliseconds since 1970-01-01T00:00:00Z. A request passes the checks when it is a signed request and none of SHARING-32.1 to 37.1 and 48.2 refuses it; a registration request must also not be refused by SHARING-39.1 to 41.1 and 47.1, nor be of the kind SHARING-44.1 describes, which the API does not register; only a request that passes the checks is handed to its route. When a requirement here says the API refuses a request, the API answers with a refusal that carries a reason and does not do what the request asks, and the database is exactly as it was before the request arrived; the reason is signature, clock, replayed, too many requests, invalid body, too large or too many registrations. A request that passes the checks and is then refused by its route itself is not covered here: having passed the checks, it counts toward the device's request count and has used up its nonce, and the route's requirement says itself what does not change when it refuses (SYNC-60.4, SHARING-87.2, SHARING-119.1, SHARING-182.2, SHARING-262.1). A public route is a route that needs no signature: `GET /health`, and the routes whose own requirements state that they need no signature (SHARING-60.3 to 62.1, 76.1, 83.2, 338.1); a public route does not read the request's body (SHARING-50.1). The IP is the IPv4 or IPv6 address a request comes from: on Cloudflare Workers, the address Cloudflare puts in `CF-Connecting-IP`; on Node, the connection's source address; never another header the request carries itself. The IP hash key is a confidential text the API's environment gives it, used to compute a keyed hash of the IP (SHARING-42.2, 44.1).

In the scenarios of SHARING-17.1 to 51.1, T is `2026-11-18T06:32:00Z`, that is, 1794983520000; unless stated otherwise, the phone's clock and the API's time are T, and the API's URL is `https://api.example.test`. Taylor's phone's device ID is `0f8fad5b-d9cb-469f-a165-70867728950e` and Casey's phone's is `7c9e6679-7425-40de-944b-e07fc1f90ae7`, and each has its own signing private key; in the API's scenarios, unless stated otherwise, requests come from `203.0.113.7`, and Taylor's phone is registered. `/no-such-route` is a path with no route.

The groundwork of invite links (ADR-0023): when an invite link is tapped, a phone with the app installed opens the app directly, and someone without it sees the download page (SHARING-60.3 to 76.1). An invite link is `https://<host>/i/<code>#<secret>` (ADR-0015): the host is the API's domain in this environment, the code is the segment after `/i/` in the path, and the part after `#` stays only on the phone that opens the link: the browser sends it to no server. The API serves three things: the two verification files iOS and Android use to confirm that this domain's links are opened by the app (SHARING-60.3, 61.1), and the download page (SHARING-62.1 to 68.1); anyone can get them, without the request needing a signature or a device identity, and the same holds when asked with `HEAD` (SHARING-76.1). Their content comes from this environment's app configuration: the iOS apps that open invite links, each written as `<Team ID>.<bundle ID>`; the Android apps that open invite links, each with a package name and the SHA-256 fingerprint of the certificate that signs it; and one download link each for iPhone and for Android. Each of these may be absent. The download page is the web page the API answers to an invite link's path; the page's text is the words it shows people, not counting those in `<head>`, `<script>` and `<style>`. To the mobile app, an invite link is one of these two kinds of link the system hands it: a link whose scheme is `https` and whose path starts with `/i/`, whatever the host, because the system hands the app only links of verified domains; and a link starting with `shared-expense-tracker://i/`, the kind the download page's "Open in App" carries (SHARING-66.1). The system hands a link to the app at two moments: launching the app with it when the app is not running, and handing it over while the app is running. SHARING-60.3 to 69.1 and 76.1 do not look at what the code and the part after `#` are, or at whether the invite exists: the download page is the same for every code. When the mobile app receives an invite link it opens Join Group (SHARING-71.2 to 73.2); Join Group's content depends on the link, see SHARING-123.1 to 145.1. In the scenarios of SHARING-60.3 to 76.1, the API's URL is `https://links.example.test`, and "the full link" is `https://links.example.test/i/3q2-7wEjRWeJq83vEjRWeA#AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8`, whose code and part after `#` are only examples with a real length and real characters; "the half link" is its part without the `#` and what follows, `https://links.example.test/i/3q2-7wEjRWeJq83vEjRWeA`. In the scenarios of SHARING-71.2 to 74.1, the app was built without the API's URL, and the phone has no shared ledgers and no requests: so the full link shows "Connect to the internet to join this group." in Join Group (SHARING-133.1) and the half link shows "This invite link can't be used. Ask the person who sent it to send it again." (SHARING-123.1), and neither of the two makes a network request.

Invites (ADR-0015, ADR-0026): a member of a shared ledger creates an invite and gives its link or QR code to others; an invite can be used by several people. The code is a 16-byte random value and the secret after `#` a 32-byte random value, each generated by the phone that creates the invite and written in base64url without `=` (the fifth section of RFC 4648), 22 and 43 characters respectively; the last character of the 16 bytes written this way can only be `A`, `Q`, `g` or `w`, and that of the 32 bytes only one of `AEIMQUYcgkosw048`. The card is the group name and member list the phone has encrypted (SHARING-95.2), so that someone with the link can see which group they would join before requesting; the API does not interpret it; it is 41 to 65,536 bytes, written in lowercase hexadecimal in requests and responses. The card's cursor is the cursor in this group of the phone that uploaded the card, at that time (sync).

The invite API is three requests. Creating an invite and revoking are signed requests, which pass the checks on signed requests before SHARING-77.1 to 89.1 come in: creating an invite is `PUT /groups/<group ID>/invites/<code>`, with a JSON body, and it also updates the card; revoking is `DELETE /groups/<group ID>/invites/<code>`, with no body. Reading an invite is `GET /invites/<code>`, a public route (SHARING-83.2): someone with the link can read the card before having a device identity, and someone without the link's secret cannot decrypt it. Groups, member phones and a group's latest sequence number are those of sync's event API. An invite on the API is what the API records for a group: the code, the expiry time, whether it has been revoked, and the card and the card's cursor. The expiry time is the API's time at creation plus 604,800,000 milliseconds, that is, 7 days. A valid invite is an invite that has not been revoked and whose expiry time the API's time is still before; a group has at most one at a time. A code the API has seen is the code of any invite the API records, whether that invite is valid or not. The API answering that an invite is created, or that it is revoked, means status code 200. The invite API refusing a request means answering with a refusal that carries a reason and not doing what the request asks: the reason is invalid body (400), not a member (403, the same reason as sync's), invite exists (409, `invite-exists`) or no such invite (404, `no-invite`). Which fields the request bodies and each response have, and their types, are defined in the code of `packages/domain`, and the mobile app and the API use the same copy.

The API's scenarios (SHARING-77.1 to 89.1) follow sync's API scenarios: T, Taylor's and Casey's phones, Brisbane and Tokyo are as there, and, unless stated otherwise, Brisbane has been created by Taylor's phone and Tokyo has not been created yet. Code A is `3q2-7wEjRWeJq83vEjRWeA`, code B is `AAECAwQFBgcICQoLDA0ODw` and code C is `__7dzLuqmYh3ZlVEMyIRAA`. Cards X, Y, Z and W are each 200 random bytes, different from each other; unless stated otherwise, a card's cursor is 0. When a scenario says a phone is a member phone of a group it did not create, the test has recorded it as a member phone directly.

The mobile app's side (SHARING-90.1 to 111.1): the API's URL is the URL the environment variable `EXPO_PUBLIC_API_URL` gives when the app is built, without a trailing `/`, such as `https://api.example.test`; the invite link's host is its host. A group key is the 32-byte key a shared ledger's phones encrypt events with, one for each key epoch (ADR-0015); here only epoch 1's is generated, and how events are encrypted with it is not in this spec (sync). An invite on the phone is the invite the local data stores for a shared ledger: the code, the secret after `#` and the expiry time; it is valid while the corrected time is before the expiry time. An invite is one kind of a shared ledger's records: creating and revoking it are written as events (SYNC-80.2), and other member phones store it too once they apply the events (SYNC-81.1), so every member sees the same link, and every member can revoke it. For events waiting to upload, shared ledgers, the corrected time and applying, see sync. Invite is the screen opened from Members. Preparing the invite is what the phone does after "Invite with Link" or "Try Again" is tapped: with a valid invite it shows it (SHARING-100.1); without one it creates one, first making the group a shared ledger when it is not one yet (SHARING-92.1); its result is Invite showing the invite, or showing a sentence that explains why not.

In the mobile app's scenarios (SHARING-90.1 to 111.1), T, the phone's clock and the API's time are as in SHARING-17.1's scenarios, the API's URL is `https://api.example.test`, the name is Taylor, and the phone's region is the United States and its time zone `Asia/Taipei`. Brisbane and Tokyo are groups Taylor created; unless stated otherwise, they are not shared ledgers yet, the phone has no device identity, and the API answers as SHARING-31.2 to 89.1 and SYNC-45.3 say. "The invite is created" means Invite shows the invite link.

Requesting to join (ADR-0015, ADR-0032): someone who has an invite link sees on their own phone which group they would join, chooses who they are, sends a request and waits for a member to approve it. For how members see requests and approve or reject them, and how the requesting phone learns the result, see SHARING-170.1 to SHARING-229.1; for taking over a member who already has a phone, see SHARING-300.1 to SHARING-330.1.

The request API (SHARING-112.1 to 122.1): a request on the API is what the API records for an invite and a phone: the invite's code, the requesting phone's device ID, the time it was received and the request's content; a phone has at most one under an invite. The request's content is the name, the choice and the public key the phone has encrypted (SHARING-135.2); the API does not interpret it; it is 41 to 65,536 bytes, written in lowercase hexadecimal in the request. Only a valid invite has requests: when an invite is revoked, the API no longer keeps its requests; once an invite has expired, its requests no longer count. The request API is two signed requests, which pass the checks on signed requests before SHARING-112.1 to 122.1 come in: sending a request is `PUT /invites/<code>/request`, with the JSON body `{"request":"<hexadecimal>"}`; cancelling a request is `DELETE /invites/<code>/request`, with no body. Each of the two speaks of "this phone's request under this invite", and which phone it is depends on the request's device ID. The API answering that the request is sent, or that it is cancelled, means status code 200, with the response `{"code":"<code>"}`. The request API refusing a request means answering with a refusal that carries a reason and not doing what the request asks: the reason is invalid body (400), no such invite (404, `no-invite`), already a member (409, `already-a-member`) or requests full (409, `requests-full`). Which fields the request bodies and each response have, and their types, are defined in the code of `packages/domain`, and the mobile app and the API use the same copy.

The request API's scenarios follow the invite API's scenarios. Unless stated otherwise: Brisbane has a valid invite with code A, which Taylor's phone created at T; Casey's phone is registered and is not a member phone of Brisbane. Requests P, Q and R are each 200 random bytes, different from each other. "Another phone" is a phone registered separately that is not a member phone of any group.

The mobile app requesting to join (SHARING-123.1 to 145.1): Join Group is the screen the mobile app opens when it receives an invite link (SHARING-71.2), and its content is what shows below the header. The link's code is the segment of the invite link's path after `/i/`, up to a `?`, a `#` or the end; the link's secret is the part after the first `#`. A well-formed link is an invite link whose code is 16 bytes and whose secret is 32 bytes, written in base64url, with no `=` in either, the kind SHARING-94.1 generates; what the host is, and whether there is a query, are not looked at. Reading the invite is the mobile app sending an unsigned `GET /invites/<code>` to the API's URL (SHARING-83.2, SHARING-124.1): it is not sending a request: it carries none of the four fields of a signed request, creates no device identity and does not register. For the card key, the card's associated data and the card content, see SHARING-95.2; the members on the card are the members the decrypted card lists, in order: those whose `hasDevice` is `true` are members with a phone, and those with `false` members without a phone. The same name is as groups defines it: the same once trimmed and lowercased. For your name and your user ID, see shell. A request on the phone is a request the local data stores: the invite's code and the link's secret, the group name, the request's name, the chosen member's member ID (none when a new member is chosen), whether it is a takeover (SHARING-320.1), and whether the API has answered that it was sent: one it has answered is a sent request, and one it has not answered yet an unsent request. It is part of the local data, so it is still there after the app is relaunched, and export files carry it (backup). The request key is the key derived from the link's secret (SHARING-135.2). The box private key is the X25519 private key this phone derives from its seed (SHARING-136.1). The mobile app sends or cancels a request only when the user opens the link, taps "Send Request" or "Try Again", or cancels the request: it does not send a request again on its own; it asks for a request's result when the app opens and when that request is opened (SHARING-210.2), and also when that request's doorbell connection is established and when it receives a notification (SHARING-393.2).

In the scenarios of the mobile app requesting to join, T, the phone's clock, the API's time and the API's URL are as in SHARING-90.1's scenarios, and the phone's region is the United States. This phone is Dana's phone: unless stated otherwise, the name is "Dana", and it has no device identity, no groups and no requests. Brisbane is a shared ledger Taylor created on another phone, whose members are, in order, Taylor (with a phone, member ID `1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed`), Casey (without a phone, `6ec0bd7f-11c0-43da-975e-2a8ad9ebae0b`) and Blake (without a phone, `3f2504e0-4f89-41d3-9a0c-0305e82c3301`). Its valid invite has code A, `3q2-7wEjRWeJq83vEjRWeA`, created at T; the secret S is `AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8`, that is, the 32 bytes `000102…1e1f`; the API stores Brisbane's card, encrypted with S's card key. "Brisbane's link" is `https://api.example.test/i/3q2-7wEjRWeJq83vEjRWeA#AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8`; "opening Brisbane's link" is the system handing over this link while the app is on the Expenses root screen. Tokyo is another shared ledger, with Taylor as its one member, with a phone; its valid invite has code B, `AAECAwQFBgcICQoLDA0ODw`, the secret S2 is `ICEiIyQlJicoKSorLC0uLzAxMjM0NTY3ODk6Ozw9Pj8`, and "Tokyo's link" is written the same way. "The form" is Join Group showing the group name, the name field and the members (SHARING-125.2). Unless stated otherwise, "sending the request" is opening Brisbane's link and tapping "Send Request" without changing the name or the choice, and the API answering that the request is sent. Unless stated otherwise, the API answers as SHARING-31.2 to 122.1 say.

Approving or rejecting (ADR-0015, ADR-0039): any member of a shared ledger can see join requests on their own phone and approve or reject them; once one is approved, the new phone gets the group key and all the data, and in the group it is the member chosen in the request, which every member can see. When two members handle the same request at the same time, the API goes by the one that arrives first. Request notifications are not covered here; for taking over a member who already has a phone, see SHARING-300.1 to SHARING-330.1, and for removing phones, see SHARING-250.1 to SHARING-289.6.

The approval API (SHARING-170.1 to 188.1) is four signed requests, which pass the checks on signed requests first. Only the group's member phones can use the first three: listing requests is `GET /groups/<group ID>/requests`, and continuing the list is `GET /groups/<group ID>/requests?after=<device ID>`; rejecting is `DELETE /groups/<group ID>/requests/<device ID>?request=<SHA-256 of that request's content>`, with no body; approving is `POST /groups/<group ID>/requests/<device ID>/approval`, with a JSON body. The device ID in the path is the requesting phone's. The fourth is the requesting phone asking for the result: `GET /invites/<code>/request`. A group's requests are the requests under the group's valid invite; a group with no valid invite has none. An approval's body has seven fields: `request` is the SHA-256 of that request's content, written as 64 lowercase hexadecimal characters, so that the API can tell whether what is approved is the content it now stores, and the `request` a rejection's URL carries is this too; `cursor` is the approving phone's cursor in this group; `snapshotId` is the snapshot ID of the snapshot it uploaded for the requesting phone (sync); `senderKey` is its box public key, 32 bytes in lowercase hexadecimal; `epoch` is the key epoch; `box` is the box holding the group key that only the requesting phone can open (SHARING-198.1), 41 to 65,536 bytes in lowercase hexadecimal, which the API does not interpret; `events` is events written as an upload writes them (SYNC-53.1), which the API does not interpret either. A handover is what the API records for an approved phone: the invite's code, the requesting device ID, the approving device ID, the sender's box public key, the key epoch and the box. The API keeps it until that phone downloads that group's events (SHARING-185.1), or is no longer a member phone of that group: it is removed or leaves (SHARING-250.1, SHARING-254.1), or, having downloaded no events for more than 30 days after it was approved, is treated by the cleanup as having left (sync's SYNC-152.1). The API answering with a listed page, that a request is rejected, that it is approved, or with the result asked for, means status code 200. The approval API refusing a request means answering with a refusal that carries a reason and not doing what the request asks: the reason is invalid body (400), not a member (403), no such request (404, `no-request`), behind (409, `behind`), key rotation needed (409, `rotation-needed`, SHARING-256.1), key epoch (409, the same reason as sync's), no snapshot (404, the same reason as sync's), member phones full (409, `members-full`) or group full (413, the same reason as sync's); asking for the result also has no such invite (404) and already a member (409). Which fields the request bodies and each response have, and their types, are defined in the code of `packages/domain`, and the mobile app and the API use the same copy.

The approval API's scenarios follow the request API's scenarios and the snapshot scenarios of sync's API. Unless stated otherwise: Brisbane has a valid invite with code A and no events; Casey's phone has sent request P under code A, and it is not a member phone; S is a complete snapshot from Taylor's phone for Casey's phone, covering sequence number 0. K is 32 random bytes and B 200 random bytes, and E is a 200-byte event. "Approving Casey" is Taylor's phone sending `POST /groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8/requests/7c9e6679-7425-40de-944b-e07fc1f90ae7/approval`, with the body `{"request":"<P's SHA-256>","cursor":0,"snapshotId":"<S's snapshot ID>","senderKey":"<K in hexadecimal>","epoch":1,"box":"<B in hexadecimal>","events":[{"id":"<E's event ID>","content":"<E's content in hexadecimal>"}]}`; "rejecting Casey" is it sending `DELETE /groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8/requests/7c9e6679-7425-40de-944b-e07fc1f90ae7?request=<P's SHA-256>`, with no body.

The mobile app approving or rejecting (SHARING-190.2 to 204.1): a received request is a request a member's phone has listed from the API and decrypted with the invite's secret (SHARING-191.3); it is kept only in memory, not stored in the local data. The request's name is the `name` of the request's plaintext, the chosen member is the member `memberId` points to, a request whose `memberId` is `null` is a request to be a new member, and one whose `takeover` is `true` is a takeover request (SHARING-135.2, SHARING-191.3). For the roster, roster records and members with a phone, see sync (SYNC-250.2, SYNC-251.2). Handling a request is sending an approval or a rejection for it until there is a result. Its screens are in groups: the button on the group's screen (GROUPS-130.2), the requests section of Members (GROUPS-131.2) and the request's menu (GROUPS-132.2). The scenarios here follow SHARING-90.1's mobile app scenarios: this phone is Taylor's phone; Brisbane's members are, in order, Taylor, Casey and Blake; an invite has been made for it already, so it is a shared ledger with a valid invite, whose code is A and secret S; unless stated otherwise, Brisbane has no events waiting to upload, and on the API its one member phone is Taylor's phone. Dana's phone is another registered phone, with device ID D and user ID `c9bf9e57-1685-4c89-bafb-ff5af830be8a`, and its own seed; "Dana requests to be a new member" is the API having D's request under code A, whose content is `{"name":"Dana","memberId":null,"userId":"c9bf9e57-1685-4c89-bafb-ff5af830be8a","boxKey":"<Dana's phone's box public key>"}` encrypted with S's request key, padded with spaces as SHARING-135.2 says; "Dana requests to be Casey" has Casey's member ID as its `memberId`. "Listing requests" is what this phone does as SHARING-190.2 says after syncing Brisbane.

The mobile app learning the result and joining (SHARING-210.2 to 229.1): asking for the result is the requesting phone sending `GET /invites/<code>/request` for a request in the local data. A request on the phone has four more states, six in all with the original two: not sent, waiting for approval, must choose again (SHARING-212.2), approved but not yet fully joined (SHARING-221.1), rejected (SHARING-213.1) and invite no longer valid (SHARING-214.1); the last two keep only the group name, and are deleted once the user has seen them. The handover salt is 32 bytes derived from the link's secret (SHARING-198.1). Joining is the requesting phone, once it learns of the approval, opening the box, storing the group key and importing the snapshot, making that group a shared ledger on this phone. The scenarios here follow those of the mobile app requesting to join (SHARING-123.1): this phone is Dana's phone, and after "sending the request" the local data stores Brisbane's request, waiting for approval.

Removing, leaving and rotating the key (ADR-0015, ADR-0041): any member of a shared ledger can remove another member's phone from the group, and can leave themselves; from that moment on, the API refuses every request for this group from the phone that left (SHARING-257.1), and the group left on it becomes a read-only copy (sync). After a phone leaves, the group's key is rotated to a group key the phone that left does not know: on a removal, by the removing phone in the same request (SHARING-250.1); after leaving, by the first remaining member phone to sync (SHARING-256.1, SHARING-275.2). The member who left, and the expenses they recorded, stay in the group, and they become a former member (groups). The phone that left can delete the read-only copy (groups' GROUPS-157.2 to GROUPS-159.1), or request to join again with a new invite link (ADR-0042): before sending, it confirms that the copy on this phone will be replaced (SHARING-226.4), and once approved, the imported snapshot replaces it (SHARING-289.6); the person coming back does not find themselves on the card, and the approving member recognizes them and adds the original former member back (SHARING-288.1). For taking over a member who already has a phone, see SHARING-300.1 to SHARING-330.1; switching phones is not covered here.

The removal API (SHARING-250.1 to 265.1) is three signed requests, which pass the checks on signed requests first, and which only the group's member phones can use: rotating the key is `POST /groups/<group ID>/rotation`, with a JSON body, and it also removes other member phones; leaving is `POST /groups/<group ID>/leave`, with no body; getting keys is `GET /groups/<group ID>/keys?after=<key epoch>`. The body of a key rotation request has five fields: `epoch` is the new key epoch; `remove` is the device IDs of the member phones to remove, and may have none; `senderKey` is the box public key of the phone sending the request, 32 bytes in lowercase hexadecimal; `boxes` is a box for each remaining member phone, the phone sending the request having one too, each item being the recipient device ID (`deviceId`) and the box of 41 to 1,024 bytes in lowercase hexadecimal, which the API does not interpret; `events` is events written as an upload writes them (SYNC-53.1), and may have none. A key box is what the API records for a member phone and a key epoch: the recipient device ID, the key epoch, the sender's box public key and the box. A group needs a key rotation from when a member phone leaves or is replaced by moving to a new phone (SHARING-314.2) until a remaining member phone rotates its key (sync). The API answering that the key is rotated, that the phone has left, or with a page of keys, means status code 200. These three requests being refused means answering with a refusal that carries a reason and not doing what the request asks: the reason is invalid body (400), not a member (403), different member phones (409, `devices`, the response carrying the group's current member phones), key epoch (409, the same reason as sync's), rotation not needed (409, `rotation-not-needed`) or group full (413, the same reason as sync's); key rotation needed (409, `rotation-needed`, the response also carrying the group's current member phones) is the refusal uploads, approvals and downloads get while the group needs a key rotation (SHARING-256.1). Which fields the request bodies and each response have, and their types, are defined in the code of `packages/domain`, and the mobile app and the API use the same copy.

The removal API's scenarios follow the approval API's scenarios. Unless stated otherwise: Brisbane has no invite and no events, its key epoch is 1, and it needs no key rotation; Casey's phone and Dana's phone are its member phones too, recorded directly by the test; Dana's phone's device ID is `2d6f0a7e-3c1b-4e8a-9f52-6b7c8d9e0f1a`, and it is registered. K is 32 random bytes; BT, BC and BD are each 120 random bytes, different from each other, the boxes for Taylor's phone, Casey's phone and Dana's phone; E is a 200-byte event. "Removing Dana" is Taylor's phone sending `POST /groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8/rotation`, with the body `{"epoch":2,"remove":["2d6f0a7e-3c1b-4e8a-9f52-6b7c8d9e0f1a"],"senderKey":"<K in hexadecimal>","boxes":[{"deviceId":"0f8fad5b-d9cb-469f-a165-70867728950e","box":"<BT in hexadecimal>"},{"deviceId":"7c9e6679-7425-40de-944b-e07fc1f90ae7","box":"<BC in hexadecimal>"}],"events":[{"id":"<E's event ID>","content":"<E's content in hexadecimal>"}]}`; other key rotation requests have the same fields as it except where stated otherwise. A phone "leaving" is it sending `POST /groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8/leave`, with no body. D is a day, 86,400,000 milliseconds.

The mobile app removing, leaving, rotating the key and coming back (SHARING-270.2 to 289.6): for the phones leaving and the phones staying, see SHARING-270.2 and SHARING-271.1. For a phone that has left requesting to join again, and for adding back the person coming back as the original former member, see SHARING-226.4, SHARING-288.1 and SHARING-289.6. Rotating a group's key is a member phone sending a key rotation request whose `remove` is empty (SHARING-275.2). For the roster, roster records, representing no one and the members another phone represents, see sync (SYNC-250.2, SYNC-251.2); for this phone's key epoch in a shared ledger, see SYNC-94.1; for read-only copies, see SYNC-300.1 to SYNC-302.1. The confirmations of removing and leaving, and Members while removing or leaving is in progress, are in groups (GROUPS-150.1 to GROUPS-152.2). The scenarios here follow those of the mobile app approving or rejecting (SHARING-190.2): this phone is Taylor's phone. Unless stated otherwise: Dana's phone has joined Brisbane as SHARING-195.3 to SHARING-219.2 say, as the new member Dana after Blake, so the roster has two entries, Taylor's phone's and D's; on the API, Brisbane's member phones are these two, its key epoch is 1, and it needs no key rotation; Taylor's phone has synced and has no events waiting to upload; Brisbane's invite (code A) is still valid. Saying another phone did something means it did so as this spec says and has synced, or the test sent the same requests for it.

Taking over (ADR-0015, ADR-0047): a member's phone is gone, and they open an invite link on a new phone, choose their own original member, who already has a phone, and send a takeover request; once another member approves, the new phone is that member, whose member ID, name, payments and shares do not change; from that moment the phone that represented them loses access, and the group's key is rotated to a group key that phone does not know. These three things are one request to the API (SHARING-300.1). The old phone learns at its next sync that it was taken over, and the group left on it becomes a read-only copy (sync's SYNC-300.1, SYNC-330.2), with a banner saying why (groups' GROUPS-155.5); to come back, it requests again with a new invite link, as a removed phone does. Only other members' phones can approve: there is no takeover when the card has no other member with a phone (SHARING-320.1), and the own phone of the member being taken over cannot approve either (SHARING-194.2).

The takeover API (SHARING-300.1 to 308.1) is one signed request, which passes the checks on signed requests first, and which only the group's member phones can use: a takeover is `POST /groups/<group ID>/requests/<device ID>/takeover`, with a JSON body, and the device ID in the path is the requesting phone's. Its body has nine fields: `request`, `cursor`, `snapshotId`, `senderKey`, `box` and `events` are as in the approval request; `epoch` is the new key epoch, that is, the one after the group's current one; `remove` is the device IDs of the member phones to remove, at least one; `boxes` is a box for each remaining member phone, the phone sending the request having one too, written as in the key rotation request; the requesting phone is not among them: its group key is in `box`. A phone taken over is a phone that the API records as removed by a request of the takeover API, and that has not become a member phone of this group again since (SHARING-305.1); the header `x-replaced` and its value `takeover` are defined in the code of `packages/domain`, and the mobile app and the API use the same copy. The API answering that the takeover is done means status code 200. A request of the takeover API being refused means answering with a refusal that carries a reason and not doing what the request asks: the reason is invalid body (400), not a member (403), no such request (404, `no-request`), behind (409, `behind`), key rotation needed (409, `rotation-needed`), different member phones (409, `devices`), key epoch (409), no snapshot (404) or group full (413), each the same reason as the approval API's and the removal API's. Which fields the request's body and the response have, and their types, are defined in the code of `packages/domain`, and the mobile app and the API use the same copy.

The takeover API's scenarios follow the approval API's scenarios and the removal API's scenarios. Unless stated otherwise: Brisbane has a valid invite with code A and no events, its key epoch is 1, and it needs no key rotation; Taylor's phone and Dana's phone are its member phones, Dana's phone recorded directly by the test; Casey's phone has sent request P under code A, and it is not a member phone; S is a complete snapshot from Taylor's phone for Casey's phone, covering sequence number 0. K is 32 random bytes, B 200 random bytes and BT 120 random bytes, and E is a 200-byte event. "Casey takes over Dana" is Taylor's phone sending `POST /groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8/requests/7c9e6679-7425-40de-944b-e07fc1f90ae7/takeover`, with the body `{"request":"<P's SHA-256>","cursor":0,"snapshotId":"<S's snapshot ID>","senderKey":"<K in hexadecimal>","epoch":2,"box":"<B in hexadecimal>","remove":["2d6f0a7e-3c1b-4e8a-9f52-6b7c8d9e0f1a"],"boxes":[{"deviceId":"0f8fad5b-d9cb-469f-a165-70867728950e","box":"<BT in hexadecimal>"}],"events":[{"id":"<E's event ID>","content":"<E's content in hexadecimal>"}]}`; other requests of the takeover API have the same fields as it except where stated otherwise.

The mobile app taking over (SHARING-320.1 to 330.1): a takeover request is a request that chose a member with a phone on the form (SHARING-320.1), and its plaintext has one more field, `takeover` (SHARING-135.2); so is a received request whose `takeover` is `true` (SHARING-191.3). For the phones leaving and the phones staying, see SHARING-322.1. Getting a new device identity is what a phone whose authorization has lapsed does as SHARING-321.1 says. The requesting side's scenarios follow those of the mobile app requesting to join (SHARING-123.1): this phone is Dana's phone, and, unless stated otherwise, only Taylor has a phone on Brisbane's card. The members' side's scenarios follow those of the mobile app removing (SHARING-270.2): this phone is Taylor's phone; Dana's phone has joined Brisbane as SHARING-195.3 to SHARING-219.2 say, as the member Dana after Blake; the roster has two entries, Taylor's phone's and D's; the key epoch is 1; and Brisbane's invite (code A) is still valid; the new phone is another registered phone, with device ID N and user ID `5c0a7e1d-3b2f-4d6a-8e9c-1f0b2a3c4d5e`, and its own seed; "the new phone requests to take over Dana" is the API having N's request under code A, whose content is `{"name":"Dana K.","memberId":"<Dana's member ID>","userId":"5c0a7e1d-3b2f-4d6a-8e9c-1f0b2a3c4d5e","boxKey":"<the new phone's box public key>","takeover":true}` encrypted with S's request key, padded with spaces as SHARING-135.2 says; "approving the takeover" is Taylor's phone, after listing requests, tapping "Approve" in that request's menu.

Moving to a new phone (ADR-0015, ADR-0048, ADR-0050, ADR-0051): while the old phone is still there, the user moves all of this phone's data, and its place in every shared ledger, to a new phone. The new phone shows a QR code, which the old phone scans in the app; the new phone then shows a six-digit verification code, and once the user types it on the old phone, the old phone bundles and encrypts the data and sends it live to the new phone, chunk by chunk, through a room on the API, which does not store it. Once the new phone has received and confirmed everything, it replaces all its own data, then asks the API to finish the move: from that moment on, the new phone is a member phone of those groups and the old phone is not, and the groups need a key rotation. The old phone learns of it from the new phone right away and syncs once, and the shared ledgers left on it become read-only copies (sync's SYNC-300.1, SYNC-330.2), while the personal ledger carries on as usual. This phone being in a shared ledger is as backup defines it: that shared ledger is not a read-only copy on this phone. A phone in no shared ledger cannot move its data out this way; it uses export and import (backup), so it does not connect to a server. Moving to a new phone does not start from a link: no link the app receives starts a move.

The move ID is 32 random bytes the new phone chooses, written as 64 lowercase hexadecimal characters; it is this move's name on the API and the room's name, and is in the path of each of the move's requests. The pairing code is the QR code's content, a text: `semove1-<move ID>-<the new phone's box public key>` (SHARING-363.1); it holds nothing secret. The verification code is six digits the new phone generates only after the old phone has connected (SHARING-364.1), and it shows only on the new phone's screen; the old phone uses it as the salt with which it seals the bundle key into a box for the new phone (SHARING-365.1), so the new phone cannot open what a phone that does not know the verification code sends. The bundle key is 32 bytes the old phone generates. The bundle is what the old phone hands to the new phone: an export file (backup) and the group key of every shared ledger this phone is in, without the seed; it is written as a run of bytes, cut into pieces, and each piece is encrypted with the bundle key into one chunk (SHARING-334.1). A move has at most 256 chunks, and each chunk's content is 41 to 262,144 bytes, so at most 64 MiB in all. A room is where the API relays messages (ADR-0050): one for each move, with two WebSocket connections, the receiving side being the new phone and the sending side the old phone; a message is a text message (the eight kinds of SHARING-366.1) or a binary message (one chunk's content). The peer is the phone on the other side of the room.

The move API (SHARING-311.2 to 319.2, SHARING-329.3, SHARING-336.2, SHARING-337.3, SHARING-367.2 to 371.1, SHARING-420.1 to 422.1) is four signed requests, which pass the checks on signed requests first. Starting a move is `PUT /transfers/<move ID>`, with no body, which the new phone sends. Approving is `POST /transfers/<move ID>/approval`, which the old phone sends, with a JSON body of one field: `groups` is every group this phone is in, 1 to 100 items, each a group ID (`groupId`) and this phone's key epoch (`epoch`) and cursor (`cursor`) in that group at bundling, with no group ID repeated. Connecting is the WebSocket upgrade request `GET /transfers/<move ID>/socket`, signed in the same way as other requests, with no body. Finishing the move is `POST /transfers/<move ID>/finish`, which the new phone sends, with a JSON body of one field: `groups` is every group of that move, each item a group ID (`groupId`) and events written as an upload writes them (`events`, SYNC-53.1), 1 to 100 of them. The phone that started a move is the phone that sent its start request, that is, the new phone; the phone that approved a move is the phone the API records as having approved it, that is, the old phone; a finished move is also called a used move. The API answering that the move has started, that it is approved, or that the move is done, means status code 200. These requests being refused means answering with a refusal that carries a reason and not doing what the request asks: the reason is invalid body (400), no such move (404, `no-transfer`), move expired (410, `transfer-expired`), move used (409, `transfer-used`), move stale (409, `transfer-stale`), move taken (409, `transfer-taken`), already a member (409, the same refusal as SHARING-115.1's) or group full (413, the same refusal as SYNC-56.1's); their forms and status codes are defined in the code of `packages/domain`, and the mobile app and the API use the same copy (SHARING-335.2). A phone replaced by moving to a new phone is a phone that the API records as replaced by a finish request, and that has not become a member phone of that group again since (SHARING-317.1); the value `transfer` of `x-replaced` is defined in the code of `packages/domain` too.

The move API's scenarios follow the removal API's scenarios: Brisbane has no invite and no events, its key epoch is 1, it needs no key rotation, and Taylor's phone, Casey's phone and Dana's phone are its member phones. Unless stated otherwise: Dana's phone is not a member phone of any other group; the new phone is another registered phone, with device ID `6ba7b810-9dad-41d1-80b4-00c04fd430c8`, and is not a member phone of any group; X is 32 random bytes in hexadecimal, used as the move ID; E is a 200-byte event. "The new phone starts X" is the new phone sending `PUT /transfers/<X>` at T, with no body. "Dana approves X" is Dana's phone, after the new phone starts X, sending `POST /transfers/<X>/approval` at T+500, with the body `{"groups":[{"groupId":"9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8","epoch":1,"cursor":0}]}`. "The new phone finishes X" is the new phone, after Dana approves X, sending `POST /transfers/<X>/finish` at T+1,000, with the body `{"groups":[{"groupId":"9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8","events":[{"id":"<E's event ID>","content":"<E's content in hexadecimal>"}]}]}`. "Connecting to X" is sending the upgrade request `GET /transfers/<X>/socket`; "connected to X" is it having got 101 with the connection still open; unless stated otherwise, the new phone connects first, then Dana's phone. Other move requests have the same fields as these except where stated otherwise. H is an hour, 3,600,000 milliseconds.

The mobile app moving to a new phone (SHARING-340.2 to 362.3, SHARING-373.1 to 387.1, SHARING-394.1): the entry is "Move to a New Phone" in the DATA section of the Settings root screen (shell's SHELL-71.3), which pushes a screen titled "Move to a New Phone". When this phone is in a shared ledger, that screen lets it scan the new phone's QR code (the old phone's side); when it is in no shared ledger, the screen lets it show a QR code (the new phone's side). A shared ledger waiting for the move to finish is a shared ledger for which the new phone has replaced all its data and the API has not yet answered that the move is done (SHARING-352.2, SHARING-355.2); it is not a read-only copy, and this phone is in it. A move is in progress, on the new phone from when "Show QR Code" is tapped, and on the old phone from when it reads the pairing code (by scanning it, or by tapping "Continue"), until this move ends: the user taps "Cancel", an alert that ends this move shows, or, after the new phone has replaced all its data, the finish request has a result or gets no response. In the old phone's side's scenarios, this phone is Dana's phone: the name is Dana, Brisbane is its shared ledger, in which it is the member Dana, the roster has its own entry (device ID D), the key epoch is 1, it has synced and has no events waiting to upload, and the system has already allowed the app to use the camera; the phone's first preferred language and region are English (United States), the device is in Taipei, and the phone's clock and the API's time are T, that is, `2026-11-18T06:32:00Z`. The peer there is a new phone the test plays: it has started the move X and is connected to X, P is the pairing code written from X and its box public key, and the verification code on its screen is `482915`; unless stated otherwise, the API answers that the move is approved as SHARING-368.1 says, and the peer answers a box sealed with `482915` with `ready`, one sealed with another verification code with `wrong-code`, and each chunk it receives with its `ack`. "Dana's phone reads P" is the scanner reading a QR code whose content is P; "all set" is it having done what SHARING-341.3, SHARING-342.2 and SHARING-377.1 say, up to showing the verification code's field; "all moved" is then typing `482915` and tapping "Move to New Phone", every chunk being confirmed, and the peer then sending `done`. In the new phone's side's scenarios, this phone is the new phone: unless stated otherwise, a phone that has just installed the app and has no device identity yet; "has shown the QR code" is it tapping "Show QR Code" at T, the API answering that the move has started, and it connecting to the room. The peer there is Dana's phone, which the test plays: "Dana's phone sends the data" is the peer connecting to X, sending `hello`, sending `key` with the box holding the bundle key sealed with the verification code on the new phone's screen, sending `start` after it receives `ready`, then sending the chunks one by one, each only after it receives the `ack` of the one before; its bundle holds Brisbane, Dana's personal expense Coffee 4.50 USD and the group key of key epoch 1, and on the API Dana's phone has approved X.

The request doorbell (SHARING-390.2 to 393.2, ADR-0050, ADR-0052): for a group's room, doorbell connections, member phones' connections, notifications, `ping` and `pong`, see sync (SYNC-360.2 to SYNC-374.1). A requesting phone's connection is the doorbell connection to a group's room of a phone that has a request under that group's valid invite (SHARING-390.2): it lets a phone waiting for approval learn the result at once while the app is open. The request notification is `{"type":"requests"}`, which the room sends to member phones' connections when this group's requests change, and to the requesting phone's connection when its request has a result, its invite is revoked or the card changes (SHARING-391.1); it does not say which request it is or what it became: the phones ask with the requests that list requests and ask for the result, as before (SHARING-392.1, SHARING-393.2). The API's scenarios (SHARING-390.2, 391.1) follow the takeover API's scenarios: Brisbane has a valid invite with code A, Casey's phone has sent request P under code A and is not a member phone, Taylor's phone and Dana's phone are member phones, and S is a complete snapshot from Taylor's phone for Casey's phone. "Connecting to code A's room" is sending the upgrade request `GET /invites/3q2-7wEjRWeJq83vEjRWeA/socket`; "connected" is it having got 101 with the connection still open; a member phone being "connected" is it being connected to Brisbane's room (sync's SYNC-360.2). The mobile app's scenarios: the members' side (SHARING-392.1) follows the scenarios of the mobile app approving or rejecting: unless stated otherwise, this phone is Taylor's phone, Brisbane's doorbell connection is established, and the app is on the Expenses root screen; the requesting side (SHARING-393.2) follows the scenarios of the mobile app learning the result and joining: this phone is Dana's phone, after "sending the request" Join Group shows "Waiting for Approval", and that request's doorbell connection is established. "The room notifies that requests changed" is that connection receiving `{"type":"requests"}`.

## Requirements

### Requirement: SHARING-1.1 A ciphertext is the format version, the nonce and XChaCha20-Poly1305's result, in that order

WHEN content is encrypted with a key, a nonce and associated data, the domain package SHALL output a ciphertext: in order, the format version `0x01`, the nonce, and the result of XChaCha20-Poly1305 encrypting the content with the key, the nonce and the associated data, that is, bytes as long as the content followed by a 16-byte authentication tag.

#### Scenario: the draft's test vector

- **WHEN** the 114 bytes `Ladies and Gentlemen of the class of '99: If I could offer you only one tip for the future, sunscreen would be it.` are encrypted with the key `808182838485868788898a8b8c8d8e8f909192939495969798999a9b9c9d9e9f`, the nonce `404142434445464748494a4b4c4d4e4f5051525354555657` and the associated data `50515253c0c1c2c3c4c5c6c7`
- **THEN** the ciphertext is 155 bytes: `01`, the nonce, the 114 bytes `bd6d179d3e83d43b9576579493c0e939572a1700252bfaccbed2902c21396cbb731c7f1b0b4aa6440bf3a82f4eda7e39ae64c6708c54c216cb96b72e1213b4522f8c9ba40db5d945b11b69b982c1bb9e3f3fac2bc369488f76b2383565d3fff921f9664c97637da9768812f615c68b13b52e`, which A.3.1 of draft-irtf-cfrg-xchacha-03 lists, and last the authentication tag `c0875924c1c7987947deafd8780acf49`

#### Scenario: empty content

- **WHEN** 0 bytes of content are encrypted with the key `808182838485868788898a8b8c8d8e8f909192939495969798999a9b9c9d9e9f`, the nonce `404142434445464748494a4b4c4d4e4f5051525354555657` and the associated data `50515253c0c1c2c3c4c5c6c7`
- **THEN** the ciphertext is 41 bytes: `01`, the nonce and the authentication tag `e4c5191f68fd06d9592f83754480d19d`

#### Scenario: the ciphertext is 41 bytes longer than the content

- **WHEN** content of 1, 1,000, 65,536 and 262,144 bytes is encrypted
- **THEN** the ciphertexts are 42, 1,041, 65,577 and 262,185 bytes respectively, each starting with `01` and that encryption's nonce

#### Scenario: each input is a part of a larger block of bytes

- **WHEN** the first scenario's key `808182838485868788898a8b8c8d8e8f909192939495969798999a9b9c9d9e9f`, nonce `404142434445464748494a4b4c4d4e4f5051525354555657`, associated data `50515253c0c1c2c3c4c5c6c7` and content, the 114 bytes `Ladies and Gentlemen of the class of '99: If I could offer you only one tip for the future, sunscreen would be it.`, are each a part from the middle of a larger block of bytes
- **THEN** the ciphertext is the same as the first scenario's: `01`, the nonce, `bd6d179d3e83d43b9576579493c0e939572a1700252bfaccbed2902c21396cbb731c7f1b0b4aa6440bf3a82f4eda7e39ae64c6708c54c216cb96b72e1213b4522f8c9ba40db5d945b11b69b982c1bb9e3f3fac2bc369488f76b2383565d3fff921f9664c97637da9768812f615c68b13b52e` and the authentication tag `c0875924c1c7987947deafd8780acf49`

### Requirement: SHARING-2.1 A ciphertext can be decrypted with the key and associated data it was encrypted with

WHEN a ciphertext is decrypted with the key and associated data it was encrypted with, the domain package SHALL return the content before encryption.

#### Scenario: the draft's test vector

- **WHEN** the 155-byte ciphertext of SHARING-1.1's first scenario, which is `01`, the nonce `404142434445464748494a4b4c4d4e4f5051525354555657`, `bd6d179d3e83d43b9576579493c0e939572a1700252bfaccbed2902c21396cbb731c7f1b0b4aa6440bf3a82f4eda7e39ae64c6708c54c216cb96b72e1213b4522f8c9ba40db5d945b11b69b982c1bb9e3f3fac2bc369488f76b2383565d3fff921f9664c97637da9768812f615c68b13b52e` and the authentication tag `c0875924c1c7987947deafd8780acf49`, in that order, is decrypted with that scenario's key `808182838485868788898a8b8c8d8e8f909192939495969798999a9b9c9d9e9f` and associated data `50515253c0c1c2c3c4c5c6c7`
- **THEN** the result is the 114 bytes `Ladies and Gentlemen of the class of '99: If I could offer you only one tip for the future, sunscreen would be it.`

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
- **THEN** each verifies; with other content, a signature with one bit altered, or another private key's public key, none verifies

#### Scenario: each input is a part of a larger block of bytes

- **WHEN** the private key of RFC 8032's TEST 3, `c5aa8df43f9f837bedb7442f31dcb7b166d38535076f094b85ce3a2e0b4458f7`, and the two-byte message `af82` are each a part from the middle of a larger block of bytes
- **THEN** the public key is `fc51cd8e6218a1a38da47ed00230f0580816ed13ba3303ac5deb911548908025` and the signature is `6291d657deec24024827e69c3abe01a30ce548a284743a445e3680d7db5ac3ac18ff9b538d16f290ae67f760984dc6594a7c15e9716ed28dc027beceea1ec40a`, the same as the RFC lists

### Requirement: SHARING-7.1 The box private key's public key

WHEN the public key of a box private key is computed, the domain package SHALL return the 32 bytes that RFC 7748's X25519 computes from that private key and the base point 9.

#### Scenario: RFC 7748 6.1's Alice and Bob

- **WHEN** the box private keys are Alice's `77076d0a7318a57d3c16c17251b26645df4c2f87ebc0992ab177fba51db92c2a` and Bob's `5dab087e624a8a4b79e17f8b83800ee66f3bb1292618b6fd1c2f8b27ff88e0eb`
- **THEN** the public keys are `8520f0098930a754748b7ddcb43ef75a0dbf3a0d26381af4eba4a98eaa9b4e6a` and `de9edb7d7b7dc1b4d35b61c2ece435373f8343c85b78674dadfc7e146f882b4f` respectively

### Requirement: SHARING-8.1 A box is a ciphertext encrypted with a key derived from the shared secret of the sender and the recipient

WHEN a sender seals content into a box with its own box private key, the recipient's box public key, a context, a nonce and an optional salt, the domain package SHALL output the ciphertext of that content (SHARING-1.1), with empty associated data and, as the key, the first 32 bytes of HKDF-SHA-256's output: IKM is the shared secret of that private key and that public key, salt is the salt given, or 32 `0x00` bytes when none is given, and info is, in order, the ASCII `shared-expense/box/v1`, the public key of the sender's private key (SHARING-7.1), the 32 bytes of the recipient's public key that the caller gave, and the context.

#### Scenario: Alice seals for Bob

- **WHEN** the sender's private key is Alice's `77076d0a7318a57d3c16c17251b26645df4c2f87ebc0992ab177fba51db92c2a` (SHARING-7.1), the recipient's public key is Bob's `de9edb7d7b7dc1b4d35b61c2ece435373f8343c85b78674dadfc7e146f882b4f`, the context is `a0a1a2a3a4a5a6a7`, the nonce is `000102030405060708090a0b0c0d0e0f1011121314151617`, there is no salt, and the content is `101112131415161718191a1b1c1d1e1f202122232425262728292a2b2c2d2e2f`
- **THEN** the shared secret is `4a5d9d5ba4ce2de1728e3bf480350f25e07e21c947d19e3376f09b3c1e161742`, which RFC 7748 6.1 lists, the key is `49e763afbe9c2920c85d73d8f4902a34e2bcb9ccf33df3be706e3907581295b6`, and the box is 73 bytes: `01`, the nonce, then `dddc128ed1cb022029f654454a4935c7948b28d3f64a09c0a15eb723e2cd6b40430fd540da3c06987c365f1077aafd30`

#### Scenario: adding a salt

- **WHEN** the sender's private key is Alice's `77076d0a7318a57d3c16c17251b26645df4c2f87ebc0992ab177fba51db92c2a` (SHARING-7.1), the recipient's public key is Bob's `de9edb7d7b7dc1b4d35b61c2ece435373f8343c85b78674dadfc7e146f882b4f`, the context is `a0a1a2a3a4a5a6a7`, the nonce is `000102030405060708090a0b0c0d0e0f1011121314151617`, the content is `101112131415161718191a1b1c1d1e1f202122232425262728292a2b2c2d2e2f`, and the salt is `505152535455565758595a5b5c5d5e5f606162636465666768696a6b6c6d6e6f`
- **THEN** the key is `02f7d8ed3df11ac7508be233d508b1850cbcd59e7ef5d33583c3ff16c4b8ab1f`, and the box, after `01` and the nonce, is `61b3d7e611ddb3cf5578d4239d2d9d3e4d2d4e0d843b71ed1e8cad9c7d5b21ebde39f4fe2d8f662086f1a1e393d48aa0`

#### Scenario: giving no salt equals 32 0x00 bytes

- **WHEN** the sender's private key is Alice's `77076d0a7318a57d3c16c17251b26645df4c2f87ebc0992ab177fba51db92c2a` (SHARING-7.1), the recipient's public key is Bob's `de9edb7d7b7dc1b4d35b61c2ece435373f8343c85b78674dadfc7e146f882b4f`, the context is `a0a1a2a3a4a5a6a7`, the nonce is `000102030405060708090a0b0c0d0e0f1011121314151617`, the content is `101112131415161718191a1b1c1d1e1f202122232425262728292a2b2c2d2e2f`, and 32 `0x00` bytes are given as the salt
- **THEN** the box is exactly the same as with no salt given: `01`, the nonce, then `dddc128ed1cb022029f654454a4935c7948b28d3f64a09c0a15eb723e2cd6b40430fd540da3c06987c365f1077aafd30`

#### Scenario: various contents, contexts and salts

- **WHEN** Alice's private key `77076d0a7318a57d3c16c17251b26645df4c2f87ebc0992ab177fba51db92c2a` seals, for Bob's public key `de9edb7d7b7dc1b4d35b61c2ece435373f8343c85b78674dadfc7e146f882b4f` and with the nonce `000102030405060708090a0b0c0d0e0f1011121314151617`, content of 0 bytes, the 32 bytes `101112131415161718191a1b1c1d1e1f202122232425262728292a2b2c2d2e2f` and 1,000 bytes that count up from `09` and wrap after `ff`, the context being empty, the 8 bytes `a0a1a2a3a4a5a6a7` or 100 bytes that count up from `21`, with the salt `505152535455565758595a5b5c5d5e5f606162636465666768696a6b6c6d6e6f` or without
- **THEN** each box equals the result of deriving a key (SHARING-12.1) from the shared secret `4a5d9d5ba4ce2de1728e3bf480350f25e07e21c947d19e3376f09b3c1e161742`, with the info, in order, the ASCII `shared-expense/box/v1`, Alice's public key `8520f0098930a754748b7ddcb43ef75a0dbf3a0d26381af4eba4a98eaa9b4e6a`, Bob's public key and the context, and with that salt, or 32 `0x00` bytes when there is none, then encrypting the content with that key, that nonce and empty associated data (SHARING-1.1)

#### Scenario: the highest bit of the recipient's public key is 1

- **WHEN** the sender's private key is `4b66e9d4d1b4673c5ad22691957d6af5c11b6421e0ea01d42ca4169e7918ba0d` of RFC 7748 5.2's second vector, the recipient's public key is that vector's `e5210f12786811d3f4b7959d0538ae2c31dbe7106fc03c3efc4cd549c715a493` (the highest bit of its last byte is 1), the context is `a0a1a2a3a4a5a6a7`, the nonce is `000102030405060708090a0b0c0d0e0f1011121314151617`, the content is `101112131415161718191a1b1c1d1e1f202122232425262728292a2b2c2d2e2f`, and there is no salt
- **THEN** the shared secret is `95cbde9476e8907d7aade45cb4b873f88b595a68799fa152e6f8f7647aac7957`, which the RFC lists (X25519 ignores that bit), the info holds the 32 bytes as given, the key is `6cb4fc97fadfb1b5789476ffe91b13f642458597b69b87056dea97b61e56d5b4`, and the box, after `01` and the nonce, is `bb4113dee6e0799c425c8973f940b5cbe70a567d9b8be2bc19e146faed7377159d1b18097924a880b0cb5a1ae9be208e`

#### Scenario: each input is a part of a larger block of bytes

- **WHEN** the first scenario's private key `77076d0a7318a57d3c16c17251b26645df4c2f87ebc0992ab177fba51db92c2a`, public key `de9edb7d7b7dc1b4d35b61c2ece435373f8343c85b78674dadfc7e146f882b4f`, context `a0a1a2a3a4a5a6a7`, nonce `000102030405060708090a0b0c0d0e0f1011121314151617` and content `101112131415161718191a1b1c1d1e1f202122232425262728292a2b2c2d2e2f`, and the second scenario's salt `505152535455565758595a5b5c5d5e5f606162636465666768696a6b6c6d6e6f`, are each a part from the middle of a larger block of bytes, and a box is sealed without the salt, then with it
- **THEN** the box is the same as in those two scenarios: without the salt, `01`, the nonce, then `dddc128ed1cb022029f654454a4935c7948b28d3f64a09c0a15eb723e2cd6b40430fd540da3c06987c365f1077aafd30`; with the salt, `01`, the nonce, then `61b3d7e611ddb3cf5578d4239d2d9d3e4d2d4e0d843b71ed1e8cad9c7d5b21ebde39f4fe2d8f662086f1a1e393d48aa0`

### Requirement: SHARING-9.1 The recipient can open a box

WHEN a recipient opens a box with its own box private key, the sender's box public key, and the context and salt used when the box was sealed, the domain package SHALL return the content sealed in it; the key is derived as SHARING-8.1 says, the sender's public key in the info being the 32 bytes the caller gave, and the recipient's being the public key of that private key.

#### Scenario: Bob opens Alice's box

- **WHEN** Bob opens the box of SHARING-8.1's first scenario, `01000102030405060708090a0b0c0d0e0f1011121314151617dddc128ed1cb022029f654454a4935c7948b28d3f64a09c0a15eb723e2cd6b40430fd540da3c06987c365f1077aafd30`, with Bob's own private key `5dab087e624a8a4b79e17f8b83800ee66f3bb1292618b6fd1c2f8b27ff88e0eb`, Alice's public key `8520f0098930a754748b7ddcb43ef75a0dbf3a0d26381af4eba4a98eaa9b4e6a` and the context `a0a1a2a3a4a5a6a7`; and, adding the salt `505152535455565758595a5b5c5d5e5f606162636465666768696a6b6c6d6e6f`, opens the box of its second scenario, `01000102030405060708090a0b0c0d0e0f101112131415161761b3d7e611ddb3cf5578d4239d2d9d3e4d2d4e0d843b71ed1e8cad9c7d5b21ebde39f4fe2d8f662086f1a1e393d48aa0`
- **THEN** the result is `101112131415161718191a1b1c1d1e1f202122232425262728292a2b2c2d2e2f` the two times

#### Scenario: giving no salt and 32 0x00 bytes are the same salt

- **WHEN** Bob opens the box of SHARING-8.1's first scenario, `01000102030405060708090a0b0c0d0e0f1011121314151617dddc128ed1cb022029f654454a4935c7948b28d3f64a09c0a15eb723e2cd6b40430fd540da3c06987c365f1077aafd30`, sealed with no salt, with Bob's own private key `5dab087e624a8a4b79e17f8b83800ee66f3bb1292618b6fd1c2f8b27ff88e0eb`, Alice's public key `8520f0098930a754748b7ddcb43ef75a0dbf3a0d26381af4eba4a98eaa9b4e6a`, the context `a0a1a2a3a4a5a6a7`, and 32 `0x00` bytes given as the salt
- **THEN** it can be opened all the same: the result is `101112131415161718191a1b1c1d1e1f202122232425262728292a2b2c2d2e2f`

#### Scenario: various contents, contexts and salts

- **WHEN** content of 0, 32 and 1,000 bytes is sealed between two other phones, the context being empty, 8 bytes or 100 bytes, with a salt or without, and the recipient then opens it accordingly
- **THEN** the result is the content sealed in it each time

#### Scenario: RFC 7748 5.2's two vectors

- **WHEN** the recipient's private key is the scalar of a vector of 5.2, `a546e36bf0527c9d3b16154b82465edd62144c0ac1fc5a18506a2244ba449ac4` or `4b66e9d4d1b4673c5ad22691957d6af5c11b6421e0ea01d42ca4169e7918ba0d`, the sender's public key is that vector's u, `e6db6867583030db3594c1a424b15f7c726624ec26b3353b10a903a6d0ab1c4c` or `e5210f12786811d3f4b7959d0538ae2c31dbe7106fc03c3efc4cd549c715a493`, and the box is made as SHARING-8.1 says, with the result the vector lists, `c3da55379de9c6908e94ea4df28d084f32eccf03491c71f754b4075577a28552` or `95cbde9476e8907d7aade45cb4b873f88b595a68799fa152e6f8f7647aac7957`, as the shared secret, the context `a0a1a2a3a4a5a6a7`, the nonce `000102030405060708090a0b0c0d0e0f1011121314151617`, no salt and the content `101112131415161718191a1b1c1d1e1f202122232425262728292a2b2c2d2e2f`
- **THEN** the box of each of the two vectors can be opened, and the result is `101112131415161718191a1b1c1d1e1f202122232425262728292a2b2c2d2e2f`; the highest bit of the second vector's u is 1, and its box can be opened all the same

#### Scenario: each input is a part of a larger block of bytes

- **WHEN** Bob opens the box of SHARING-8.1's second scenario, `01000102030405060708090a0b0c0d0e0f101112131415161761b3d7e611ddb3cf5578d4239d2d9d3e4d2d4e0d843b71ed1e8cad9c7d5b21ebde39f4fe2d8f662086f1a1e393d48aa0`, with the private key `5dab087e624a8a4b79e17f8b83800ee66f3bb1292618b6fd1c2f8b27ff88e0eb`, the public key `8520f0098930a754748b7ddcb43ef75a0dbf3a0d26381af4eba4a98eaa9b4e6a`, the context `a0a1a2a3a4a5a6a7`, the salt `505152535455565758595a5b5c5d5e5f606162636465666768696a6b6c6d6e6f` and the box each a part from the middle of a larger block of bytes
- **THEN** it can be opened all the same: the result is `101112131415161718191a1b1c1d1e1f202122232425262728292a2b2c2d2e2f`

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
- **THEN** the result is the same as in the previous scenario: sealing a box for it is refused, and for a box made as SHARING-8.1 says with 32 `0x00` bytes as the shared secret and claiming it as the sender, opening that box with Bob naming it as the sender reports that the box cannot be decrypted; these fourteen are all the 32-byte values whose shared secret is always 32 `0x00` bytes

### Requirement: SHARING-12.1 Derives a key from key material and a purpose

WHEN a key is derived from some key material and a purpose, the domain package SHALL return the first 32 bytes of HKDF-SHA-256's output: the IKM is the key material, the info is the purpose, and the salt is the salt given, or 32 `0x00` bytes when none is given; key material or a purpose that is a string is used as its UTF-8 encoding, so the same inputs give the same key, and different purposes give different keys.

#### Scenario: the same inputs

- **WHEN** a key is derived two times from the string `example-link-secret` and the purpose `example/card`
- **THEN** the two keys are each `a5337fd9990df31b2111febc0f48a24fd4892e5fcb4cdedff0e9213f7176b799`

#### Scenario: a different purpose

- **WHEN** a key is derived from the string `example-link-secret` and the purpose `example/request`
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

- **WHEN** the IKM, salt and info of RFC 5869 A.1, which are 22 bytes that are each `0b`, 13 bytes that count up from `00` and 10 bytes that count up from `f0`, are each a part from the middle of a larger block of bytes
- **THEN** the key is likewise `3cb25f25faacd57a90434f64d0362f2a2d2d0a90cf1a5a4c5db02d56ecc4c5bf`

### Requirement: SHARING-13.1 Every algorithm passes its standard test vectors

The domain package SHALL give, for each algorithm's standard test vectors, the results the standard lists: for XChaCha20-Poly1305, A.3.1 of draft-irtf-cfrg-xchacha-03; for Ed25519, the five tests of RFC 8032 7.1; for X25519, the two single-iteration vectors of RFC 7748 5.2, the result after one iteration, and 6.1; for HKDF-SHA-256, A.1 to A.3 of RFC 5869.

#### Scenario: XChaCha20-Poly1305

- **WHEN** the plaintext of A.3.1, the 114 bytes `Ladies and Gentlemen of the class of '99: If I could offer you only one tip for the future, sunscreen would be it.`, is encrypted with its key `808182838485868788898a8b8c8d8e8f909192939495969798999a9b9c9d9e9f`, nonce `404142434445464748494a4b4c4d4e4f5051525354555657` and associated data `50515253c0c1c2c3c4c5c6c7`, and the result is then decrypted
- **THEN** after `01` and the nonce, the ciphertext is the ciphertext and authentication tag A.3.1 lists, `bd6d179d3e83d43b9576579493c0e939572a1700252bfaccbed2902c21396cbb731c7f1b0b4aa6440bf3a82f4eda7e39ae64c6708c54c216cb96b72e1213b4522f8c9ba40db5d945b11b69b982c1bb9e3f3fac2bc369488f76b2383565d3fff921f9664c97637da9768812f615c68b13b52e` and `c0875924c1c7987947deafd8780acf49`, and decrypting gives back the original plaintext

#### Scenario: Ed25519

- **WHEN** public keys are computed from the private keys of TEST 1 `9d61b19deffd5a60ba844af492ec2cc44449c5697b326919703bac031cae7f60`, TEST 2 `4ccd089b28ff96da9db6c346ec114e0f5b8a319f35aba624da8cf6ed4fb8a6fb`, TEST 3 `c5aa8df43f9f837bedb7442f31dcb7b166d38535076f094b85ce3a2e0b4458f7`, TEST 1024 `f5e5767cf153319517630f226876b86c8160cc583bc013744c6bf255f5cc0ee5` and TEST SHA(abc) `833fe62409237b9d62ec77587520911e9a759cec1d19755b7da901b96dca3d42`, and each signs its own message, in that order 0 bytes, `72`, `af82`, `08b8b2b733424243760fe426a4b54908632110a66c2f6591eabd3345e3e4eb98fa6e264bf09efe12ee50f8f54e9f77b1e355f6c50544e23fb1433ddf73be84d879de7c0046dc4996d9e773f4bc9efe5738829adb26c81b37c93a1b270b20329d658675fc6ea534e0810a4432826bf58c941efb65d57a338bbd2e26640f89ffbc1a858efcb8550ee3a5e1998bd177e93a7363c344fe6b199ee5d02e82d522c4feba15452f80288a821a579116ec6dad2b3b310da903401aa62100ab5d1a36553e06203b33890cc9b832f79ef80560ccb9a39ce767967ed628c6ad573cb116dbefefd75499da96bd68a8a97b928a8bbc103b6621fcde2beca1231d206be6cd9ec7aff6f6c94fcd7204ed3455c68c83f4a41da4af2b74ef5c53f1d8ac70bdcb7ed185ce81bd84359d44254d95629e9855a94a7c1958d1f8ada5d0532ed8a5aa3fb2d17ba70eb6248e594e1a2297acbbb39d502f1a8c6eb6f1ce22b3de1a1f40cc24554119a831a9aad6079cad88425de6bde1a9187ebb6092cf67bf2b13fd65f27088d78b7e883c8759d2c4f5c65adb7553878ad575f9fad878e80a0c9ba63bcbcc2732e69485bbc9c90bfbd62481d9089beccf80cfe2df16a2cf65bd92dd597b0707e0917af48bbb75fed413d238f5555a7a569d80c3414a8d0859dc65a46128bab27af87a71314f318c782b23ebfe808b82b0ce26401d2e22f04d83d1255dc51addd3b75a2b1ae0784504df543af8969be3ea7082ff7fc9888c144da2af58429ec96031dbcad3dad9af0dcbaaaf268cb8fcffead94f3c7ca495e056a9b47acdb751fb73e666c6c655ade8297297d07ad1ba5e43f1bca32301651339e22904cc8c42f58c30c04aafdb038dda0847dd988dcda6f3bfd15c4b4c4525004aa06eeff8ca61783aacec57fb3d1f92b0fe2fd1a85f6724517b65e614ad6808d6f6ee34dff7310fdc82aebfd904b01e1dc54b2927094b2db68d6f903b68401adebf5a7e08d78ff4ef5d63653a65040cf9bfd4aca7984a74d37145986780fc0b16ac451649de6188a7dbdf191f64b5fc5e2ab47b57f7f7276cd419c17a3ca8e1b939ae49e488acba6b965610b5480109c8b17b80e1b7b750dfc7598d5d5011fd2dcc5600a32ef5b52a1ecc820e308aa342721aac0943bf6686b64b2579376504ccc493d97e6aed3fb0f9cd71a43dd497f01f17c0e2cb3797aa2a2f256656168e6c496afc5fb93246f6b1116398a346f1a641f3b041e989f7914f90cc2c7fff357876e506b50d334ba77c225bc307ba537152f3f1610e4eafe595f6d9d90d11faa933a15ef1369546868a7f3a45a96768d40fd9d03412c091c6315cf4fde7cb68606937380db2eaaa707b4c4185c32eddcdd306705e4dc1ffc872eeee475a64dfac86aba41c0618983f8741c5ef68d3a101e8a3b8cac60c905c15fc910840b94c00a0b9d0` and `ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f`
- **THEN** the public keys and the signatures are the same as the RFC lists: in that order, the public keys `d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a`, `3d4017c3e843895a92b70aa74d1b7ebc9c982ccf2ec4968cc0cd55f12af4660c`, `fc51cd8e6218a1a38da47ed00230f0580816ed13ba3303ac5deb911548908025`, `278117fc144c72340f67d0f2316e8386ceffbf2b2428c9c51fef7c597f1d426e` and `ec172b93ad5e563bf4932c70e1245034c35467ef2efd4d64ebf819683467e2bf`, and the signatures `e5564300c360ac729086e2cc806e828a84877f1eb8e5d974d873e065224901555fb8821590a33bacc61e39701cf9b46bd25bf5f0595bbe24655141438e7a100b`, `92a009a9f0d4cab8720e820b5f642540a2b27b5416503f8fb3762223ebdb69da085ac1e43e15996e458f3613d0f11d8c387b2eaeb4302aeeb00d291612bb0c00`, `6291d657deec24024827e69c3abe01a30ce548a284743a445e3680d7db5ac3ac18ff9b538d16f290ae67f760984dc6594a7c15e9716ed28dc027beceea1ec40a`, `0aab4c900501b3e24d7cdf4663326a3a87df5e4843b2cbdb67cbf6e460fec350aa5371b1508f9f4528ecea23c436d94b5e8fcd4f681e30a6ac00a9704a188a03` and `dc2a4459e7369633a52b1bf277839a00201009a3efbf3ecb69bea2186c26b58909351fc9ac90b3ecfdfbc7c66431e0303dca179c138ac17ad9bef1177331a704`

#### Scenario: X25519's 5.2

- **WHEN** with the scalar of each of the two single-iteration vectors of 5.2, `a546e36bf0527c9d3b16154b82465edd62144c0ac1fc5a18506a2244ba449ac4` and `4b66e9d4d1b4673c5ad22691957d6af5c11b6421e0ea01d42ca4169e7918ba0d`, as the box private key and its u, `e6db6867583030db3594c1a424b15f7c726624ec26b3353b10a903a6d0ab1c4c` and `e5210f12786811d3f4b7959d0538ae2c31dbe7106fc03c3efc4cd549c715a493`, as the peer's public key, a box is sealed, and a box the peer sealed is opened, each box with the context `a0a1a2a3a4a5a6a7`, the nonce `000102030405060708090a0b0c0d0e0f1011121314151617`, no salt and the content `101112131415161718191a1b1c1d1e1f202122232425262728292a2b2c2d2e2f`
- **THEN** the boxes' keys all come from the results the RFC lists, `c3da55379de9c6908e94ea4df28d084f32eccf03491c71f754b4075577a28552` and `95cbde9476e8907d7aade45cb4b873f88b595a68799fa152e6f8f7647aac7957`: the boxes sealed are `01000102030405060708090a0b0c0d0e0f1011121314151617a021ddb343b5ac4627fb81a59dad919a871e69efea840a413b5669546faf50dff21344b607fde4390498f33714dd7c47` and `01000102030405060708090a0b0c0d0e0f1011121314151617bb4113dee6e0799c425c8973f940b5cbe70a567d9b8be2bc19e146faed7377159d1b18097924a880b0cb5a1ae9be208e`, and the boxes the peer sealed, made as SHARING-8.1 says with those results as the shared secrets, open to `101112131415161718191a1b1c1d1e1f202122232425262728292a2b2c2d2e2f`

#### Scenario: X25519 after one iteration

- **WHEN** the public key is computed from the box private key `0900000000000000000000000000000000000000000000000000000000000000`
- **THEN** it is the result after one iteration that 5.2 lists, `422c8e7a6227d7bca1350b3e2bb7279f7897b87bb6854b783c60e80311ae3079`; the results after 1,000 and 1,000,000 iterations need X25519 to be computed directly, which the tools have no function for, so they are not in this requirement

#### Scenario: X25519's 6.1

- **WHEN** public keys are computed from the two private keys of 6.1, Alice's `77076d0a7318a57d3c16c17251b26645df4c2f87ebc0992ab177fba51db92c2a` and Bob's `5dab087e624a8a4b79e17f8b83800ee66f3bb1292618b6fd1c2f8b27ff88e0eb`, Alice seals a box for Bob with the context `a0a1a2a3a4a5a6a7`, the nonce `000102030405060708090a0b0c0d0e0f1011121314151617`, no salt and the content `101112131415161718191a1b1c1d1e1f202122232425262728292a2b2c2d2e2f`, and Bob then opens it
- **THEN** the public keys are the same as the RFC lists, `8520f0098930a754748b7ddcb43ef75a0dbf3a0d26381af4eba4a98eaa9b4e6a` and `de9edb7d7b7dc1b4d35b61c2ece435373f8343c85b78674dadfc7e146f882b4f`, the box's key comes from the shared secret the RFC lists, `4a5d9d5ba4ce2de1728e3bf480350f25e07e21c947d19e3376f09b3c1e161742`, so the box is `01000102030405060708090a0b0c0d0e0f1011121314151617dddc128ed1cb022029f654454a4935c7948b28d3f64a09c0a15eb723e2cd6b40430fd540da3c06987c365f1077aafd30` (the first scenario of SHARING-8.1), and Bob opens the box to `101112131415161718191a1b1c1d1e1f202122232425262728292a2b2c2d2e2f`

#### Scenario: HKDF-SHA-256

- **WHEN** keys are derived with the IKM of A.1, A.2 and A.3 as the key material and the info as the purpose, together with each one's salt: for A.1, an IKM of 22 bytes that are each `0b`, an info of 10 bytes that count up from `f0` and a salt of 13 bytes that count up from `00`; for A.2, an IKM of 80 bytes that count up from `00`, an info of 80 bytes that count up from `b0` and a salt of 80 bytes that count up from `60`; for A.3, an IKM of 22 bytes that are each `0b`, an info of 0 bytes and a salt of 0 bytes
- **THEN** the keys are the first 32 bytes of each one's listed OKM: `3cb25f25faacd57a90434f64d0362f2a2d2d0a90cf1a5a4c5db02d56ecc4c5bf`, `b11e398dc80327a1c8e7f78c596a49344f012eda2d4efad8a050cc4c19afa97c` and `8da4e775a563c18f715f802a063c5a31b8a11f5c5ee1879ec3454e5f3c738d2d`

### Requirement: SHARING-14.1 Keys, private keys, nonces and salts come only from the caller

The domain package SHALL take as keys, private keys, nonces and salts only the bytes the caller gives it, and generate none of them itself: the same inputs give the same result every time, the same results are computed in a runtime without Web Crypto, Node's `crypto` module or `Buffer` (for example Hermes), and `Math.random` is never used at any time.

#### Scenario: the same inputs

- **WHEN** encrypting, sealing a box, signing, computing the two kinds of public key and deriving a key are each done three times with the same inputs
- **THEN** the results are exactly the same each time, and `Math.random` is not called

#### Scenario: a runtime like Hermes

- **WHEN** the runtime has had no Web Crypto or `Buffer` since before the tools were loaded, importing Node's `crypto` module fails, and these are done: the 114 bytes `Ladies and Gentlemen of the class of '99: If I could offer you only one tip for the future, sunscreen would be it.` are encrypted with the key `808182838485868788898a8b8c8d8e8f909192939495969798999a9b9c9d9e9f`, the nonce `404142434445464748494a4b4c4d4e4f5051525354555657` and the associated data `50515253c0c1c2c3c4c5c6c7`; the 155-byte ciphertext of SHARING-1.1's first scenario is decrypted with that key and that associated data; the signing public key of the private key `4ccd089b28ff96da9db6c346ec114e0f5b8a319f35aba624da8cf6ed4fb8a6fb` is computed, and that private key signs the single byte `72`; the box public key of Alice's private key `77076d0a7318a57d3c16c17251b26645df4c2f87ebc0992ab177fba51db92c2a` is computed; that private key seals the content `101112131415161718191a1b1c1d1e1f202122232425262728292a2b2c2d2e2f` for Bob's public key `de9edb7d7b7dc1b4d35b61c2ece435373f8343c85b78674dadfc7e146f882b4f`, with the context `a0a1a2a3a4a5a6a7`, the nonce `000102030405060708090a0b0c0d0e0f1011121314151617` and no salt; Bob's private key `5dab087e624a8a4b79e17f8b83800ee66f3bb1292618b6fd1c2f8b27ff88e0eb` opens the box `01000102030405060708090a0b0c0d0e0f101112131415161761b3d7e611ddb3cf5578d4239d2d9d3e4d2d4e0d843b71ed1e8cad9c7d5b21ebde39f4fe2d8f662086f1a1e393d48aa0` with Alice's public key, that context and the salt `505152535455565758595a5b5c5d5e5f606162636465666768696a6b6c6d6e6f`; and a key is derived from the string `example-link-secret` and the purpose `example/card`
- **THEN** the results are all the same as the scenarios of SHARING-1.1, 2.1, 6.1, 7.1, 8.1, 9.1 and 12.1, and RFC 8032's TEST 2, list: the ciphertext is `01`, the nonce, `bd6d179d3e83d43b9576579493c0e939572a1700252bfaccbed2902c21396cbb731c7f1b0b4aa6440bf3a82f4eda7e39ae64c6708c54c216cb96b72e1213b4522f8c9ba40db5d945b11b69b982c1bb9e3f3fac2bc369488f76b2383565d3fff921f9664c97637da9768812f615c68b13b52e` and the authentication tag `c0875924c1c7987947deafd8780acf49`; decrypting gives those 114 bytes; the signing public key is `3d4017c3e843895a92b70aa74d1b7ebc9c982ccf2ec4968cc0cd55f12af4660c` and the signature `92a009a9f0d4cab8720e820b5f642540a2b27b5416503f8fb3762223ebdb69da085ac1e43e15996e458f3613d0f11d8c387b2eaeb4302aeeb00d291612bb0c00`; the box public key is `8520f0098930a754748b7ddcb43ef75a0dbf3a0d26381af4eba4a98eaa9b4e6a`; the box sealed is `01000102030405060708090a0b0c0d0e0f1011121314151617dddc128ed1cb022029f654454a4935c7948b28d3f64a09c0a15eb723e2cd6b40430fd540da3c06987c365f1077aafd30`; the box opened gives `101112131415161718191a1b1c1d1e1f202122232425262728292a2b2c2d2e2f`; and the key is `a5337fd9990df31b2111febc0f48a24fd4892e5fcb4cdedff0e9213f7176b799`; `Math.random` is not called

#### Scenario: Ed25519 in a runtime like Hermes

- **WHEN** in a runtime that has had no Web Crypto or `Buffer` since before the tools were loaded, and where importing Node's `crypto` module fails, public keys are computed from the private keys of the five tests of RFC 8032 7.1, TEST 1 `9d61b19deffd5a60ba844af492ec2cc44449c5697b326919703bac031cae7f60`, TEST 2 `4ccd089b28ff96da9db6c346ec114e0f5b8a319f35aba624da8cf6ed4fb8a6fb`, TEST 3 `c5aa8df43f9f837bedb7442f31dcb7b166d38535076f094b85ce3a2e0b4458f7`, TEST 1024 `f5e5767cf153319517630f226876b86c8160cc583bc013744c6bf255f5cc0ee5` and TEST SHA(abc) `833fe62409237b9d62ec77587520911e9a759cec1d19755b7da901b96dca3d42`, and each signs its own message, in that order 0 bytes, `72`, `af82`, `08b8b2b733424243760fe426a4b54908632110a66c2f6591eabd3345e3e4eb98fa6e264bf09efe12ee50f8f54e9f77b1e355f6c50544e23fb1433ddf73be84d879de7c0046dc4996d9e773f4bc9efe5738829adb26c81b37c93a1b270b20329d658675fc6ea534e0810a4432826bf58c941efb65d57a338bbd2e26640f89ffbc1a858efcb8550ee3a5e1998bd177e93a7363c344fe6b199ee5d02e82d522c4feba15452f80288a821a579116ec6dad2b3b310da903401aa62100ab5d1a36553e06203b33890cc9b832f79ef80560ccb9a39ce767967ed628c6ad573cb116dbefefd75499da96bd68a8a97b928a8bbc103b6621fcde2beca1231d206be6cd9ec7aff6f6c94fcd7204ed3455c68c83f4a41da4af2b74ef5c53f1d8ac70bdcb7ed185ce81bd84359d44254d95629e9855a94a7c1958d1f8ada5d0532ed8a5aa3fb2d17ba70eb6248e594e1a2297acbbb39d502f1a8c6eb6f1ce22b3de1a1f40cc24554119a831a9aad6079cad88425de6bde1a9187ebb6092cf67bf2b13fd65f27088d78b7e883c8759d2c4f5c65adb7553878ad575f9fad878e80a0c9ba63bcbcc2732e69485bbc9c90bfbd62481d9089beccf80cfe2df16a2cf65bd92dd597b0707e0917af48bbb75fed413d238f5555a7a569d80c3414a8d0859dc65a46128bab27af87a71314f318c782b23ebfe808b82b0ce26401d2e22f04d83d1255dc51addd3b75a2b1ae0784504df543af8969be3ea7082ff7fc9888c144da2af58429ec96031dbcad3dad9af0dcbaaaf268cb8fcffead94f3c7ca495e056a9b47acdb751fb73e666c6c655ade8297297d07ad1ba5e43f1bca32301651339e22904cc8c42f58c30c04aafdb038dda0847dd988dcda6f3bfd15c4b4c4525004aa06eeff8ca61783aacec57fb3d1f92b0fe2fd1a85f6724517b65e614ad6808d6f6ee34dff7310fdc82aebfd904b01e1dc54b2927094b2db68d6f903b68401adebf5a7e08d78ff4ef5d63653a65040cf9bfd4aca7984a74d37145986780fc0b16ac451649de6188a7dbdf191f64b5fc5e2ab47b57f7f7276cd419c17a3ca8e1b939ae49e488acba6b965610b5480109c8b17b80e1b7b750dfc7598d5d5011fd2dcc5600a32ef5b52a1ecc820e308aa342721aac0943bf6686b64b2579376504ccc493d97e6aed3fb0f9cd71a43dd497f01f17c0e2cb3797aa2a2f256656168e6c496afc5fb93246f6b1116398a346f1a641f3b041e989f7914f90cc2c7fff357876e506b50d334ba77c225bc307ba537152f3f1610e4eafe595f6d9d90d11faa933a15ef1369546868a7f3a45a96768d40fd9d03412c091c6315cf4fde7cb68606937380db2eaaa707b4c4185c32eddcdd306705e4dc1ffc872eeee475a64dfac86aba41c0618983f8741c5ef68d3a101e8a3b8cac60c905c15fc910840b94c00a0b9d0` and `ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f`
- **THEN** the public keys and the signatures are the same as the RFC lists: in that order, the public keys `d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a`, `3d4017c3e843895a92b70aa74d1b7ebc9c982ccf2ec4968cc0cd55f12af4660c`, `fc51cd8e6218a1a38da47ed00230f0580816ed13ba3303ac5deb911548908025`, `278117fc144c72340f67d0f2316e8386ceffbf2b2428c9c51fef7c597f1d426e` and `ec172b93ad5e563bf4932c70e1245034c35467ef2efd4d64ebf819683467e2bf`, and the signatures `e5564300c360ac729086e2cc806e828a84877f1eb8e5d974d873e065224901555fb8821590a33bacc61e39701cf9b46bd25bf5f0595bbe24655141438e7a100b`, `92a009a9f0d4cab8720e820b5f642540a2b27b5416503f8fb3762223ebdb69da085ac1e43e15996e458f3613d0f11d8c387b2eaeb4302aeeb00d291612bb0c00`, `6291d657deec24024827e69c3abe01a30ce548a284743a445e3680d7db5ac3ac18ff9b538d16f290ae67f760984dc6594a7c15e9716ed28dc027beceea1ec40a`, `0aab4c900501b3e24d7cdf4663326a3a87df5e4843b2cbdb67cbf6e460fec350aa5371b1508f9f4528ecea23c436d94b5e8fcd4f681e30a6ac00a9704a188a03` and `dc2a4459e7369633a52b1bf277839a00201009a3efbf3ecb69bea2186c26b58909351fc9ac90b3ecfdfbc7c66431e0303dca179c138ac17ad9bef1177331a704`; Web Crypto's `Ed25519` also verifies these signatures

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

- **WHEN** the salt is `undefined` when Alice's private key `77076d0a7318a57d3c16c17251b26645df4c2f87ebc0992ab177fba51db92c2a` seals the content `101112131415161718191a1b1c1d1e1f202122232425262728292a2b2c2d2e2f` for Bob's public key `de9edb7d7b7dc1b4d35b61c2ece435373f8343c85b78674dadfc7e146f882b4f` with the context `a0a1a2a3a4a5a6a7` and the nonce `000102030405060708090a0b0c0d0e0f1011121314151617`; when Bob's private key `5dab087e624a8a4b79e17f8b83800ee66f3bb1292618b6fd1c2f8b27ff88e0eb` opens the box `01000102030405060708090a0b0c0d0e0f1011121314151617dddc128ed1cb022029f654454a4935c7948b28d3f64a09c0a15eb723e2cd6b40430fd540da3c06987c365f1077aafd30` with Alice's public key `8520f0098930a754748b7ddcb43ef75a0dbf3a0d26381af4eba4a98eaa9b4e6a` and that context; or when a key is derived from the string `example-link-secret` and the purpose `example/card`
- **THEN** it is the same as giving no salt (SHARING-8.1, 9.1, 12.1): the box sealed is `01000102030405060708090a0b0c0d0e0f1011121314151617dddc128ed1cb022029f654454a4935c7948b28d3f64a09c0a15eb723e2cd6b40430fd540da3c06987c365f1077aafd30`, the box opens to `101112131415161718191a1b1c1d1e1f202122232425262728292a2b2c2d2e2f`, and the key is `a5337fd9990df31b2111febc0f48a24fd4892e5fcb4cdedff0e9213f7176b799`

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

- **WHEN** in the first scenario, whose method is `POST`, path `/devices`, body hash `6909fde5637134de28fc345ef65c422aeb3133035e2dcf77fd56b044348bf87b`, device ID `0f8fad5b-d9cb-469f-a165-70867728950e`, request time 1794983520000 and request nonce `000102030405060708090a0b0c0d0e0f`, the method is changed to `PUT`, the path to `/devices?x=1`, one bit of the body hash is changed, its first byte `69` becoming `e9`, the device ID is changed to `7c9e6679-7425-40de-944b-e07fc1f90ae7`, the request time to 1794983520001, or the nonce to `000102030405060708090a0b0c0d0e10`, one at a time
- **THEN** the bytes are different each time from the first scenario's 188 bytes, the ASCII of the seven lines `shared-expense/request/v1`, `POST`, `/devices`, `6909fde5637134de28fc345ef65c422aeb3133035e2dcf77fd56b044348bf87b`, `0f8fad5b-d9cb-469f-a165-70867728950e`, `1794983520000`, `000102030405060708090a0b0c0d0e0f`, with one `0x0a` between each

#### Scenario: each input is a part of a larger block of bytes

- **WHEN** the body hash of the first scenario, `6909fde5637134de28fc345ef65c422aeb3133035e2dcf77fd56b044348bf87b`, is a part from the middle of a larger block of bytes, and the method is `POST`, the path `/devices`, the device ID `0f8fad5b-d9cb-469f-a165-70867728950e`, the request time 1794983520000 and the request nonce `000102030405060708090a0b0c0d0e0f`
- **THEN** the bytes are the same as the first scenario's: the ASCII of the seven lines `shared-expense/request/v1`, `POST`, `/devices`, `6909fde5637134de28fc345ef65c422aeb3133035e2dcf77fd56b044348bf87b`, `0f8fad5b-d9cb-469f-a165-70867728950e`, `1794983520000`, `000102030405060708090a0b0c0d0e0f`, with one `0x0a` between each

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

- **WHEN** the seed `expo-crypto` gives is some other 32 bytes, 32 `0xff` bytes, and the phone sends a request for the first time
- **THEN** the public key the registration request carries is computed from that seed in the same way, as the public key of the signing private key derived from it with the purpose `shared-expense/device/signing/v1` and no salt, and differs from `6fd0e31e547724487390b224a27934039e75568c032ed392a162b0537e9217f8`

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

IF, while the device identity is being created, the seed cannot be saved to the secure store, or the device ID cannot be saved to the local data, THEN the mobile app SHALL make this sending of a request fail, send no network request, and leave the local data with no device ID: this phone still has no device identity, its authorization has not lapsed, and it creates a device identity anew the next time a request is to be sent. The app never uses an entry in the secure store whose name does not contain the local data's device ID.

#### Scenario: the seed cannot be saved

- **WHEN** a phone that has no device identity sends a request while the secure store cannot be written to
- **THEN** sending the request fails, no network request is sent, and this phone has no device identity; once the secure store recovers, sending again creates the device identity, registers, and sends the request

#### Scenario: the device ID cannot be saved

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

- **WHEN** a registered phone's clock offset is 3,600,000, the API's time being 3,600,000 milliseconds ahead of the phone's clock, and the phone sends another request when its clock reaches T+60,000
- **THEN** the API receives it only once, with request time T+3,660,000

#### Scenario: the very first request is off

- **WHEN** a phone that has no device identity is an hour behind the API, its clock being T and the API's time T+3,600,000, and sends a request
- **THEN** the API receives, in this order: the registration with request time T, which it refuses with the reason clock, the registration with request time T+3,600,000, and the original request with request time T+3,600,000; the caller gets the original request's response

#### Scenario: the retry is refused too

- **WHEN** the time in the API's first response is T+3,600,000, the retry is again refused with the reason clock, and the time in this response is T+7,200,000
- **THEN** the API receives this request only two times, the caller gets the second refusal, and the clock offset is 7,200,000

#### Scenario: the clock is later set right

- **WHEN** a phone whose clock offset is 3,600,000 sets its clock to T, the same as the API's time, then sends another request
- **THEN** the first time, the request time is T+3,600,000, an hour later than the API's time, and the request is refused; the retry, with request time T, passes, and the clock offset becomes 0

#### Scenario: the response does not carry a valid time

- **WHEN** a phone's clock offset is 3,600,000, the API refuses its request with the reason clock, and the API's time in the response is missing, is the text `soon`, is -1 or is 1.5
- **THEN** the phone does not send again, the clock offset is unchanged, still 3,600,000, and the caller gets this response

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

- **WHEN** the phone's clock is T; a registered phone sends a `POST` to `/example/items` with the body `first`, and also hands over a body to send after the correction, which gives `second`; the API refuses the request with the reason clock, the time in its response being T+3,600,000, and the retry is again refused with the reason clock, the time in this response being T+7,200,000
- **THEN** the phone has asked the caller for a body only once, and the API receives this request only two times, first with the body `first`, then with the body `second`

#### Scenario: a retry after too many requests keeps the body

- **WHEN** the API refuses a `POST` whose body is `first` with the reason too many requests, saying to wait 0 milliseconds, and the caller has also handed over a body to send after the correction
- **THEN** the retry's body is still `first`, and the phone does not ask the caller for a body

#### Scenario: no body is asked for when the registration is refused

- **WHEN** a phone that has no device identity is an hour behind the API, sends a `POST` with the body `first`, and also hands over a body to send after the correction
- **THEN** when the registration request is refused and when it is sent again after the correction, the phone does not ask the caller for a body; the original request is sent only once, with the body `first`

#### Scenario: asking for the body fails

- **WHEN** the phone's clock is T and the API's time is T+3,600,000; a registered phone sends a `POST` to `/example/items` with the body `first`, the API refuses it with the reason clock, and the caller fails when the phone asks it for the body after the correction
- **THEN** sending a request fails, and the API receives this request only once; the clock offset has already been changed, to 3,600,000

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

- **WHEN** a phone whose authorization has lapsed, a registered phone's local data having been copied to it while its secure store is empty, sends a request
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

- **WHEN** a registered phone got an error when reading the secure store, and reading the device identity and sending a request both failed; after the secure store recovers, the phone sends another request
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

- **WHEN** five requests have all four fields well-formed: three were signed by Taylor's phone, one with one bit of its signature changed and its request time also an hour early, one with a correct signature and its request time an hour early, and one going to `/no-such-route//x`; two were signed by Casey's phone, which is not registered yet, one going to `/no-such-route`, and one a registration request whose body is not JSON. All five declare no body length, and each sends 1,048,577 bytes in chunks, then sends nothing more and does not end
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

- **WHEN** a `GET /no-such-route` signed by Taylor's phone is sent with the device ID written in uppercase; with the request time written as `01794983520000`, `1794983520000.0`, `+1794983520000`, `1.79498352e12` or `17949835 20000`, with a space in the middle; with the nonce written in uppercase; or with the signature written in uppercase, one character short, or in Base64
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

- **WHEN** the `POST /no-such-route?after=41` that Taylor's phone signed, whose body is the UTF-8 encoding of `{"note":"晚餐"}`, is sent with the method changed to `PUT`; with the path changed to `/no-such-route2`; or with the query changed to `?after=42`, removed, or with `&limit=1` added
- **THEN** each is refused, with the reason signature

#### Scenario: the body altered

- **WHEN** the `POST /no-such-route?after=41` that Taylor's phone signed, whose body is the UTF-8 encoding of `{"note":"晚餐"}`, is sent with one byte of its body changed, one byte added at the end, the last byte missing, or no body
- **THEN** each is refused, with the reason signature

#### Scenario: the fields altered

- **WHEN** the `POST /no-such-route?after=41` that Taylor's phone signed, whose body is the UTF-8 encoding of `{"note":"晚餐"}`, is sent with its request time plus 1, its nonce replaced by another, or one bit of its signature changed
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

IF 60 requests of a device have already passed the checks fewer than 60,000 milliseconds ago by the API's time, THEN the API SHALL refuse its next request with the reason too many requests, and carry in the response the number of milliseconds to wait: how long until the earliest of those 60 is 60,000 milliseconds old. No request that did not pass the checks counts among the 60; of registration requests, requests whose path has no route, and requests that the route itself refuses only after they pass the checks (SYNC-60.4), every one that passes the checks counts. The same holds for requests that arrive together: no more than 60 of them pass the checks.

#### Scenario: the 61st

- **WHEN** starting at T, Taylor's phone sends a request every 500 milliseconds, 60 in all, the last one at T+29,500, and all of them pass the checks; at T+30,000 it sends one more
- **THEN** this one is refused with the reason too many requests, saying to wait 30,000 milliseconds

#### Scenario: after the wait

- **WHEN** starting at T, Taylor's phone sends a request every 500 milliseconds, 60 in all, the last one at T+29,500, and all of them pass the checks; it then sends one at T+59,999 and two at T+60,000
- **THEN** the one at T+59,999 is refused, saying to wait 1 millisecond; the first one at T+60,000 passes the checks, and the second is refused, saying to wait 500 milliseconds

#### Scenario: two devices are counted separately

- **WHEN** Casey's phone is registered too, 60 requests from Taylor's phone have already passed the checks at T, and Casey's phone sends a request at T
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

- **WHEN** Casey's phone is not registered yet, and five registration requests from it, each with a different nonce, arrive together from `198.51.100.30`, an IP that has registered no new device before
- **THEN** all five get the answer that it is registered, and the database has stored Casey's public key only once; this IP can then still register 29 new devices, and is refused only when it registers one more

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

- **WHEN** `198.51.100.20` registered 30 new devices at T; it registers a new device at T+3,599,999, and registers again at T+3,600,000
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

- **WHEN** after registering, Casey's phone creates Tokyo, whose group ID is `c4a1e2d3-5b6f-4a7c-9d8e-0f1a2b3c4d5e`, then leaves Tokyo; it is Tokyo's only member phone, so Tokyo is deleted (SHARING-255.1); next it creates four new groups, and then one more, all at T
- **THEN** after leaving, `c4a1e2d3-5b6f-4a7c-9d8e-0f1a2b3c4d5e` cannot be found in the database, whether as text or as its 16 bytes; the four new groups are all created, and the last one is refused with the reason too many groups, a phone creating at most 5 groups within 24 hours (SYNC-378.1): the record of creating Tokyo still counts

### Requirement: SHARING-43.1 (manual) Android's backups and device-to-device transfers do not take the seed along

WHEN Android's Auto Backup or device-to-device transfer moves the app's data to another installation, the mobile app SHALL let the local data be carried over as usual and the entries in the secure store not be carried over, so after the restore the phone's authorization has lapsed (SHARING-29.1).

#### Scenario: restored to another phone

- **WHEN** an Android phone that has a device identity and has recorded expenses makes a backup, the app is installed on another Android phone, and this backup is restored
- **THEN** the expenses and groups are all on the other phone, and that phone's authorization has lapsed

#### Scenario: uninstalled and installed again

- **WHEN** an Android phone that has a device identity and has recorded expenses makes a backup, uninstalls the app, then installs it again and restores from this backup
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
- **THEN** the request is sent as usual, with no body, and the signed body hash is the SHA-256 of 0 bytes, `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`

### Requirement: SHARING-46.2 Importing an export file replaces the device ID and the registered flag with the file's

WHEN the user imports an export file (BACKUP-13.4), the mobile app SHALL replace this phone's device ID and registered flag with the export file's, like the rest of the local data, and when the export file has none of them, the phone has none of them; the clock offset stays this phone's own (backup's BACKUP-86.1); the entries in the secure store are left untouched, and no network request at all is made during the process. The export file carries these two and the clock offset of the phone that exported it (BACKUP-3.1), and carries neither the seed nor the signing private key. So after the import: if the export file's device ID has a seed in this phone's secure store, this phone has a device identity; if not, its authorization has lapsed (SHARING-29.1); if the export file has no device ID, the phone has no device identity, and a new one is created the next time a request is sent (SHARING-20.1). This phone's original seed stays in the secure store and is no longer used (SHARING-24.1).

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

- **WHEN** a registered phone exports, and then imports the export file it just made
- **THEN** this phone has a device identity, and its device ID is unchanged; the next request is sent right away and passes, without registering first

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

- **WHEN** a `GET /no-such-route` and a `HEAD /no-such-route` that Taylor's phone signed, with the signature made over a body of 0 bytes, do not declare the body length, send 1,024 bytes in chunks, then send no more, and do not end
- **THEN** each passes the checks, and the API answers not found without waiting for it to end

#### Scenario: the body sent to the end

- **WHEN** a `GET /no-such-route` and a `HEAD /no-such-route` that Taylor's phone signed, with the signature made over a body of 0 bytes, carry the 3 bytes `00ff10` as the body, sent to the end with the length declared, or sent in chunks to the end without the length declared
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

- **WHEN** the configured iOS apps are, in order, `ABCDE12345.com.tomchen.sharedexpensetracker` and `FGHIJ67890.com.example.other`, and `GET /.well-known/apple-app-site-association` is requested without a signature
- **THEN** `details` has only one item, whose `appIDs` are these two, in order

#### Scenario: no iOS app configured

- **WHEN** this environment has no iOS app configured, and `GET /.well-known/apple-app-site-association` is requested without a signature
- **THEN** it answers 200, and the body is `{"applinks":{"details":[]}}`

### Requirement: SHARING-61.1 `assetlinks.json` lists the Android apps that open invite links

WHEN someone requests `GET /.well-known/assetlinks.json`, the API SHALL answer 200 right away without requiring a signature, without a redirect, with the `Content-Type` `application/json` and the body a JSON array that has one item for each Android app configured for this environment, in order: `relation` is `["delegate_permission/common.handle_all_urls"]`, and in `target`, `namespace` is `android_app`, `package_name` is the app's package name, and `sha256_cert_fingerprints` are, in order, its certificate fingerprints, written as configured; when not one Android app is configured, it is an empty array.

#### Scenario: one Android app, two fingerprints

- **WHEN** the Android app configured for this environment is `com.tomchen.sharedexpensetracker`, with the fingerprints, in order, `14:6D:E9:83:C5:73:06:50:D8:EE:B9:95:2F:34:FC:64:16:A0:83:42:E6:1D:BE:A8:8A:04:96:B2:3F:CF:44:E5` and `FA:C6:17:45:DC:09:03:78:6F:B9:ED:E6:2A:96:2B:39:9F:73:48:F0:BB:6F:89:9B:83:32:66:75:91:03:3B:9C`, and `GET /.well-known/assetlinks.json` is requested without a signature
- **THEN** it answers 200, the `Content-Type` is `application/json`, and the body is an array with only one item: `relation` is `["delegate_permission/common.handle_all_urls"]`, and `target` has `namespace` as `android_app`, `package_name` as `com.tomchen.sharedexpensetracker` and `sha256_cert_fingerprints` as these two fingerprints, in order, with no other fields

#### Scenario: two Android apps

- **WHEN** the configured Android apps are, in order, `com.tomchen.sharedexpensetracker`, with the one fingerprint `14:6D:E9:83:C5:73:06:50:D8:EE:B9:95:2F:34:FC:64:16:A0:83:42:E6:1D:BE:A8:8A:04:96:B2:3F:CF:44:E5`, and `com.example.other`, with the one fingerprint `FA:C6:17:45:DC:09:03:78:6F:B9:ED:E6:2A:96:2B:39:9F:73:48:F0:BB:6F:89:9B:83:32:66:75:91:03:3B:9C`, and `GET /.well-known/assetlinks.json` is requested without a signature
- **THEN** it answers 200, and the array has these two items, in order, each with its own package name and fingerprint: `[{"relation":["delegate_permission/common.handle_all_urls"],"target":{"namespace":"android_app","package_name":"com.tomchen.sharedexpensetracker","sha256_cert_fingerprints":["14:6D:E9:83:C5:73:06:50:D8:EE:B9:95:2F:34:FC:64:16:A0:83:42:E6:1D:BE:A8:8A:04:96:B2:3F:CF:44:E5"]}},{"relation":["delegate_permission/common.handle_all_urls"],"target":{"namespace":"android_app","package_name":"com.example.other","sha256_cert_fingerprints":["FA:C6:17:45:DC:09:03:78:6F:B9:ED:E6:2A:96:2B:39:9F:73:48:F0:BB:6F:89:9B:83:32:66:75:91:03:3B:9C"]}}]`

#### Scenario: no Android app configured

- **WHEN** this environment has no Android app configured, and `GET /.well-known/assetlinks.json` is requested without a signature
- **THEN** it answers 200, and the body is `[]`

### Requirement: SHARING-62.1 An invite link's path is answered with the download page, the same for every code

WHEN someone requests `GET /i/<code>`, the code being a non-empty segment of the path that contains no `/`, the API SHALL answer 200 right away without requiring a signature, without a redirect, with the `Content-Type` `text/html; charset=utf-8` and the body the download page, setting no cookie; whatever the code is, whether this invite exists, and whatever query and headers the request carries, the body and the `Content-Security-Policy` it answers are exactly the same.

#### Scenario: the full link's path

- **WHEN** `GET /i/3q2-7wEjRWeJq83vEjRWeA` is requested, without a signature
- **THEN** it answers 200, the `Content-Type` is `text/html; charset=utf-8`, there is no `Set-Cookie`, and the body is the download page

#### Scenario: various codes

- **WHEN** the code is `a`, 2,000 `a` characters, `abc.png` or `%3Cscript%3Ealert(1)%3C%2Fscript%3E`
- **THEN** the body and the `Content-Security-Policy` it answers are exactly the same as those answered to `GET /i/3q2-7wEjRWeJq83vEjRWeA`, the previous scenario's; the body contains neither `3q2-7wEjRWeJq83vEjRWeA` nor `alert(1)`

#### Scenario: with a query

- **WHEN** `GET /i/3q2-7wEjRWeJq83vEjRWeA?openExternalBrowser=1` or `GET /i/3q2-7wEjRWeJq83vEjRWeA?fbclid=IwAR0abc&utm_source=line` is requested
- **THEN** the body and the `Content-Security-Policy` it answers are exactly the same as those answered to `GET /i/3q2-7wEjRWeJq83vEjRWeA` without a query

#### Scenario: whatever the device is

- **WHEN** `GET /i/3q2-7wEjRWeJq83vEjRWeA` is requested, and the request's `User-Agent` is Safari on an iPhone, Chrome on Android or LINE's in-app browser, or there is no `User-Agent`; the `Accept-Language` is `zh-TW`, or there is none
- **THEN** the body and the `Content-Security-Policy` it answers are exactly the same each time, the same as those answered to `GET /i/3q2-7wEjRWeJq83vEjRWeA` in the first scenario, whatever the `User-Agent` and the `Accept-Language`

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
- **THEN** "Open in App" links to `shared-expense-tracker://i/3q2-7wEjRWeJq83vEjRWeA#AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8`, the same as in the previous scenario, without the query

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
- **THEN** the body it answers is exactly the same as the body answered to `GET /i/3q2-7wEjRWeJq83vEjRWeA` without that `User-Agent`, which a browser gets, and contains neither the requested code nor any information about the group or its members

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

- **WHEN** after the app, on the Settings tab, goes to the background, the link of an invite another phone has just created for the group Brisbane in this environment is tapped
- **THEN** the app comes back to the foreground, and Join Group covers Settings, showing "Brisbane" and its members

#### Scenario: iPhone's camera

- **WHEN** the QR code of the link of an invite another phone has just created for the group Brisbane in this environment is scanned with the camera, and the link that pops up in the camera is tapped
- **THEN** the app opens, and Join Group shows "Brisbane" and its members

#### Scenario: Android

- **WHEN** the link of an invite another phone has just created for the group Brisbane in this environment is tapped in "Messages", or `adb shell am start -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d '<link>'` is run with it
- **THEN** the app opens, with no browser appearing and no question about which app to open it with; Join Group shows "Brisbane" and its members; `adb shell pm get-app-links com.tomchen.sharedexpensetracker` lists this host as `verified`

#### Scenario: a link copied only partway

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
- **THEN** Join Group opens, with the same content as for the full link, "Connect to the internet to join this group." and "Try Again"; when what is handed over is `shared-expense-tracker://i/3q2-7wEjRWeJq83vEjRWeA`, the content is "This invite link can't be used. Ask the person who sent it to send it again."

#### Scenario: launching the app with a link

- **WHEN** the app is not running, and the system launches the app with the full link, or with `shared-expense-tracker://i/3q2-7wEjRWeJq83vEjRWeA#AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8`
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

#### Scenario: text typed partway on a form

- **WHEN** the full link is received after "Bris" is typed on New Group's form, and then "Close" in Join Group is tapped
- **THEN** it goes back to New Group's form, and the name field is still "Bris"

#### Scenario: a pushed screen

- **WHEN** the full link is received while the app is on Archived Groups, pushed from Settings, and then "Close" is tapped
- **THEN** it goes back to Archived Groups, and the Settings tab's stack is still the "Settings" root screen and "Archived Groups"

### Requirement: SHARING-73.2 An invite link received again while Join Group is open

IF the system hands over an invite link again while Join Group is open, THEN the mobile app SHALL still have only one Join Group open, and closing it once goes back to the screen it originally covered: when the link handed over differs from the one Join Group is showing in its code or its secret, Join Group changes to how it looks when just opened for the newly handed-over link, and the name and the choice filled in partway for the original link are not kept; when the code and the secret are the same, Join Group does not change, the name and the choice filled in partway are kept, and the invite is not read again. A request already stored is not affected.

#### Scenario: another link

- **WHEN** the full link is received while the app is on the Settings root screen, and the half link is received while Join Group is open
- **THEN** there is only one Join Group, whose content is "This invite link can't be used. Ask the person who sent it to send it again."; tapping "Close" once goes back to the Settings root screen

#### Scenario: the same link again

- **WHEN** the full link is received while the app is on the Settings root screen, and the same full link is received again while Join Group is open
- **THEN** there is only one Join Group, its content unchanged, still "Connect to the internet to join this group." and "Try Again"; tapping "Close" once goes back to the Settings root screen

#### Scenario: received again after closing

- **WHEN** after Join Group is closed, the half link is received again
- **THEN** Join Group opens again, with the half link's content, "This invite link can't be used. Ask the person who sent it to send it again."

#### Scenario: the same link again while the form is filled in partway

- **WHEN** the app was built with the API's URL `https://api.example.test`, the name is "Dana", and the API stores the card of Brisbane, whose members are, in order, Taylor, with a phone, and Casey and Blake, each without a phone; after opening Brisbane's link, `https://api.example.test/i/3q2-7wEjRWeJq83vEjRWeA#AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8`, changing the name field to "Dana K." and choosing "Casey", the system hands over that link again
- **THEN** the name field is still "Dana K.", and "Casey" is still chosen; the API has received no extra request that reads the invite

#### Scenario: another group's link while the form is filled in partway

- **WHEN** the app was built with the API's URL `https://api.example.test`, the name is "Dana", and the API stores the cards of Brisbane and of Tokyo, whose one member is Taylor, with a phone; after opening Brisbane's link, `https://api.example.test/i/3q2-7wEjRWeJq83vEjRWeA#AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8`, and changing the name field to "Dana K.", the system hands over Tokyo's link, `https://api.example.test/i/AAECAwQFBgcICQoLDA0ODw#ICEiIyQlJicoKSorLC0uLzAxMjM0NTY3ODk6Ozw9Pj8`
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

- **WHEN** the system launches the app with `shared-expense-tracker:///i/3q2-7wEjRWeJq83vEjRWeA#AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8`, `shared-expense-tracker:///i/invite` or `shared-expense-tracker:///i/invite?link=hello`
- **THEN** Join Group is not opened

### Requirement: SHARING-75.2 (manual) In a browser that does not open the app on its own, "Open in App" opens the app

WHEN the user, on a phone with the app installed, sees the download page in a browser that does not open the app on its own, such as the in-app browser in a LINE chat, and then taps "Open in App", the mobile app SHALL be opened and open Join Group (SHARING-71.2); when the link is the link of an invite another phone has just created in this environment, Join Group shows that group's name and members (SHARING-125.2), so the part after `#` has been handed to the app along with it.

#### Scenario: LINE (iPhone)

- **WHEN** another phone creates an invite for the group Brisbane in this environment; its link is tapped in a LINE chat on an iPhone, and after LINE's in-app browser shows the download page, "Open in App" is tapped
- **THEN** the app opens, and Join Group shows "Brisbane" and its members

#### Scenario: LINE (Android)

- **WHEN** another phone creates an invite for the group Brisbane in this environment; its link is tapped in a LINE chat on Android, and after LINE's in-app browser shows the download page, "Open in App" is tapped
- **THEN** the app opens, and Join Group shows "Brisbane" and its members

#### Scenario: Safari's address bar

- **WHEN** another phone creates an invite for the group Brisbane in this environment; its link is pasted into the address bar of Safari on an iPhone, and after Safari shows the download page, "Open in App" is tapped
- **THEN** the app opens, and Join Group shows "Brisbane" and its members

#### Scenario: the app not installed

- **WHEN** the same link is tapped on a phone without the app installed
- **THEN** the browser shows the download page; tapping the download link goes to the URL configured for this environment

### Requirement: SHARING-76.1 `HEAD` gets the same response as `GET`, with no body

WHEN someone requests `/.well-known/apple-app-site-association`, `/.well-known/assetlinks.json` or `/i/<code>` with `HEAD`, the API SHALL answer without requiring a signature, with the same status, `Content-Type` and `Content-Security-Policy` as for `GET` on the same path, and with no body.

#### Scenario: the two verification files and the download page

- **WHEN** `HEAD /.well-known/apple-app-site-association`, `HEAD /.well-known/assetlinks.json` and `HEAD /i/3q2-7wEjRWeJq83vEjRWeA` are requested, without a signature
- **THEN** the three each answer 200, with the `Content-Type` the same as with `GET`, `application/json` for the two verification files and `text/html; charset=utf-8` for the download page, and the download page's `Content-Security-Policy` the same as with `GET` too, each with no body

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

- **WHEN** Taylor's phone has created Brisbane and Tokyo, and creates an invite in Brisbane with code A and a 41-byte card, and an invite in Tokyo with code B and a 65,536-byte card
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

- **WHEN** Brisbane has five events, and the invite with code A stores card Y with cursor 5; Taylor's phone sends card Z with cursor 3 using code A
- **THEN** the API answers that the invite is created, and the response's cursor is 5; reading code A still gets card Y

#### Scenario: the same cursor

- **WHEN** Brisbane has five events, and the invite with code A stores card Y with cursor 5; Taylor's phone sends card Z with cursor 5 using code A
- **THEN** the API answers that the invite is created, and the response's cursor is 5; reading code A gets card Z

#### Scenario: the expiry time is not pushed back

- **WHEN** the invite with code A is created at T, and Taylor's phone sends a new card with code A at T+259,200,000 (3 days later)
- **THEN** the response's expiry time is still 1795588320000

#### Scenario: arriving together

- **WHEN** Brisbane has no invite, and five requests from Taylor's phone that create an invite with code A arrive together at T
- **THEN** the five are each answered that the invite is created, with the same expiry time, 1795588320000; afterwards creating one with code B is refused, with the reason invite exists

### Requirement: SHARING-79.1 The group already has another valid invite

IF the code of the request that creates an invite is one the API has not seen, and this group already has a valid invite, THEN the API SHALL refuse it, with the reason invite exists; the original invite does not change, and this code is afterwards still one the API has not seen; when several member phones of a group create invites at the same time with different codes, only one is created.

#### Scenario: the second invite

- **WHEN** Brisbane has a valid invite with code A and card X, and the member phone Casey's phone creates an invite with code B and card Y
- **THEN** it is refused, with the reason invite exists (409); reading code B is refused, with the reason no such invite; reading code A gets card X, the same card as before

#### Scenario: a refused code can still be used afterwards

- **WHEN** Brisbane has a valid invite with code A, and the member phone Casey's phone's request that creates an invite with code B has been refused, with the reason invite exists; then Taylor's phone revokes code A, and Casey's phone creates an invite with code B again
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

- **WHEN** Casey's phone has created Tokyo and its invite with code B and card Y; Taylor's phone creates an invite in Brisbane with code B and card X
- **THEN** it is refused, with the reason no such invite; reading code B still gets card Y, the card Casey's phone uploaded; afterwards Taylor's phone creates one in Brisbane with code A, and the invite is created

#### Scenario: another group's revoked invite

- **WHEN** Casey's phone has created Tokyo and its invite with code B; after Casey's phone revokes Tokyo's invite with code B, Taylor's phone creates an invite in Brisbane with code B
- **THEN** it is refused, with the reason no such invite

### Requirement: SHARING-81.1 An invite is no longer valid after 7 days

WHILE the API's time is before the invite's expiry time, and the invite has not been revoked, the API SHALL treat it as a valid invite; once the API's time reaches the expiry time, it is no longer valid: it cannot be read, and its group can create a new invite.

#### Scenario: one millisecond before expiry

- **WHEN** the invite with code A is created at T; at T+604,799,999, Casey's phone reads code A, and Taylor's phone creates an invite with code B
- **THEN** code A's card is read; creating with code B is refused with the reason invite exists

#### Scenario: the millisecond of expiry

- **WHEN** the invite with code A is created at T; at T+604,800,000, Casey's phone reads code A, and Taylor's phone creates an invite with code B
- **THEN** reading code A is refused with the reason no such invite; the invite with code B is created, and its expiry time is 1796193120000

### Requirement: SHARING-82.1 Revoking an invite

WHEN a member phone sends the request that revokes an invite, the API SHALL make this group's valid invite with this code no longer valid at once, no longer store its card, and answer that it is revoked, with a response that carries the code; every member phone of the group can revoke, whichever phone created the invite. When this group has no valid invite with this code (it has already been revoked, it has already expired, the API has not seen this code, or it is the code of another group's invite), the API only answers that it is revoked, and changes nothing.

#### Scenario: another member phone revokes

- **WHEN** Taylor's phone has created Brisbane's invite with code A and card X, and Casey's phone, a member phone, sends `DELETE /groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8/invites/3q2-7wEjRWeJq83vEjRWeA`, with no body
- **THEN** the API answers that it is revoked (200), and the response is `{"code":"3q2-7wEjRWeJq83vEjRWeA"}`; reading code A right after is refused with the reason no such invite; card X cannot be found in the database; Taylor's phone creates with code B, and the invite is created

#### Scenario: revoking again

- **WHEN** Taylor's phone has created Brisbane's invite with code A, revoked it, and then created an invite with code B and card Y; then Taylor's phone sends the request that revokes code A again
- **THEN** the answer is that it is revoked; the invite with code B is unchanged, and reading code B gets card Y

#### Scenario: another group's invite

- **WHEN** Casey's phone has created Tokyo and its invite with code B and card Y; Taylor's phone sends the request that revokes Brisbane's code B
- **THEN** the answer is that it is revoked; reading code B still gets Tokyo's card, card Y

#### Scenario: a code the API has not seen

- **WHEN** Brisbane has no invite, and Taylor's phone sends the request that revokes code A, then creates an invite with code A
- **THEN** the revoking gets the answer that it is revoked; the invite is created

### Requirement: SHARING-83.2 Reading an invite by its code, with no signature needed

WHEN someone sends a request that reads an invite, and the code is a valid invite's, the API SHALL return this invite's expiry time and the card the API stores, with no signature needed: the request need not carry the four fields of a signed request, and when it carries them, they are not checked, the request does not count toward any device's request count, and it uses up no nonce; the response carries no group ID, and says `Cache-Control: no-store`. Reading an invite does not change the database, nor does it read the request's body (SHARING-50.1).

#### Scenario: no signature

- **WHEN** Brisbane has an invite with code A and card X, created at T; someone sends an unsigned `GET /invites/3q2-7wEjRWeJq83vEjRWeA`
- **THEN** the API answers 200, and the response is `{"expiresAtMs":1795588320000,"card":"<card X in hexadecimal>"}`, with `Cache-Control: no-store` in the headers; the response does not contain Brisbane's group ID

#### Scenario: signed by a phone that has never registered

- **WHEN** Brisbane has an invite with code A and card X, created at T; a phone that has never registered signs a `GET /invites/3q2-7wEjRWeJq83vEjRWeA` and sends it
- **THEN** it gets the same response as an unsigned request: 200, with `{"expiresAtMs":1795588320000,"card":"<card X in hexadecimal>"}`

#### Scenario: a signed request sent again as it is

- **WHEN** Casey's phone sends a signed request that reads code A, then sends it again as it is
- **THEN** the two times get the same response, and the second time is not a replayed request

#### Scenario: not counted toward the request count

- **WHEN** Brisbane has an invite with code A and card X, created at T; at T, Casey's phone has sent 60 signed requests that read code A, and then sends one request that revokes Brisbane's code B
- **THEN** all 60 get card X; the request that revokes is refused with the reason not a member, not too many requests

#### Scenario: reading changes nothing

- **WHEN** someone reads code A three times, with signed and unsigned requests among them
- **THEN** the three responses are the same; the database is exactly as it was before

#### Scenario: carrying a body

- **WHEN** Brisbane has an invite with code A and card X, created at T; an unsigned request that reads code A declares a body of 1,048,577 bytes, and not one byte is sent
- **THEN** the status and body it gets are the same as without a body: 200 and `{"expiresAtMs":1795588320000,"card":"<card X in hexadecimal>"}`

### Requirement: SHARING-84.1 No such valid invite

IF the code of a request that reads an invite is not a valid invite's, THEN the API SHALL refuse it with the reason no such invite; a code the API has not seen, an expired invite and a revoked invite get exactly the same response.

#### Scenario: three kinds of code

- **WHEN** the invite with code A has been revoked, the invite with code B has expired, and code C is one the API has not seen; Casey's phone reads each once
- **THEN** all three requests are refused with the reason no such invite (404), with exactly the same responses

### Requirement: SHARING-85.1 A phone that is not a member phone cannot create or revoke invites

IF the group that a request that creates an invite or revokes one goes to does not record this phone as a member phone, or there is no such group, THEN the API SHALL refuse it with the reason not a member (the same reason as SYNC-49.3's); the responses in these two cases are exactly the same, and do not differ by whether the code is any invite's, so a phone that is not a member phone cannot tell whether the group exists or whether it has an invite.

#### Scenario: not a member phone

- **WHEN** Brisbane has a valid invite with code A and card X, and Tokyo has not been created yet; Casey's phone, which is not a member phone, sends to each of the two groups: creating an invite with code A, creating an invite with code B, and revoking code A
- **THEN** all six requests are refused with the reason not a member (403), and the two groups get exactly the same responses; reading code A gets card X, the same card as before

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

- **WHEN** Brisbane has a valid invite with code A and card X, and Taylor's phone sends the request that revokes it, with the body `{}`
- **THEN** it is refused with the reason invalid body; reading code A still gets its card, card X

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

- **WHEN** Casey's phone registers at T, and is not a member phone of Brisbane; the 59 requests that revoke Brisbane's code A that it then sends at T are all refused with the reason not a member, and then it sends one more, also at T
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

- **WHEN** Brisbane has a valid invite with code A and card X, and Taylor's phone sends `GET`, `HEAD`, and `POST` and `PATCH` carrying a body that creates an invite, to `/groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8/invites/3q2-7wEjRWeJq83vEjRWeA`, and sends `HEAD`, `DELETE`, and `PUT` and `POST` carrying a body that creates an invite, to `/invites/3q2-7wEjRWeJq83vEjRWeA`
- **THEN** all eight requests get not found (404), not any kind of refusal; reading code A still gets its card, card X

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

- **WHEN** "Invite with Link" is tapped on Brisbane's Members, and the API has not answered the request that creates the group yet
- **THEN** Invite's content is only "Creating link…"

#### Scenario: closing

- **WHEN** after "Invite with Link" is tapped on Brisbane's Members, "Close" is tapped on Invite, or on iOS it is swiped down, or on Android the back button is pressed
- **THEN** Invite closes, and Brisbane's Members shows

#### Scenario: tapping again with no result yet

- **WHEN** Invite is closed before the API answers, "Invite with Link" is tapped again, and only after that does the API answer
- **THEN** Invite shows the invite link; the API receives only one registration request, one request that creates a group and one request that creates an invite

### Requirement: SHARING-92.1 The group becomes a shared ledger the first time the invite is prepared

WHEN preparing the invite, and the group is not a shared ledger yet, the mobile app SHALL do these things in order: send the request that creates the group (SYNC-45.3), whose path carries this group's group ID, with no body, first creating and registering a device identity when this phone has none (SHARING-20.1, SHARING-22.1); once the API answers that the group is created, generate the group key (SHARING-93.1), then make the group a shared ledger (SYNC-20.2), with this phone's device ID and the corrected time at that moment; then create the invite (SHARING-94.1 to SHARING-97.1). Unless the API answers that the group is created, the group does not become a shared ledger. When the group is already a shared ledger, preparing the invite does not send the request that creates the group again.

#### Scenario: a new phone invites for the first time

- **WHEN** on a phone that has no device identity, "Invite with Link" is tapped on Brisbane's Members
- **THEN** the API receives three requests in order: a `POST` to `/devices`, a `PUT` with no body to `/groups/<Brisbane's group ID>`, and a `PUT` to `/groups/<Brisbane's group ID>/invites/<code>`, the three with the same device ID; Invite shows the invite link

#### Scenario: from then on, changes are written as events

- **WHEN** on a phone that has no device identity, "Invite with Link" is tapped on Brisbane's Members when the phone's clock and the API's time are T, and the invite is created; then, when the phone's clock is T+60,000, Brisbane is renamed to "Brissie"
- **THEN** there is one more event waiting to upload, a group event, whose stamp's device ID is this phone's device ID, and the milliseconds of the version its name is based on are T, the corrected time at the moment "Invite with Link" was tapped

#### Scenario: a group that already has data

- **WHEN** Brisbane has Casey, Blake and the expense Dinner, "Invite with Link" is tapped, and the invite is created
- **THEN** the only event waiting to upload is the invite's, with no event for Dinner, the members or the categories; only when Dinner's title is afterwards changed to "Supper" is there one more event waiting to upload, an expense event

#### Scenario: using the corrected time

- **WHEN** the phone's clock is T and the API's time is T+600,000, 10 minutes ahead of the phone's clock, "Invite with Link" is tapped on Brisbane, and after the invite is created, Brisbane is renamed
- **THEN** in the renaming event, the milliseconds of the version its name is based on are T+600,000, the phone's clock plus 600,000

#### Scenario: another group

- **WHEN** Brisbane is already a shared ledger, and "Invite with Link" is tapped on Tokyo's Members
- **THEN** the API receives the request that creates Tokyo and the request that creates Tokyo's invite, and does not receive a registration request again

#### Scenario: already a shared ledger

- **WHEN** after Brisbane's invite is revoked, "Invite with Link" is tapped again
- **THEN** the API receives only one more request, the request that creates an invite, and no request that creates the group

### Requirement: SHARING-93.1 The group key is stored in the secure store

WHEN a group is about to become a shared ledger, the mobile app SHALL first have its group key for key epoch 1: 32 bytes that `expo-crypto`'s `getRandomValues` or `getRandomBytesAsync` gives, never `getRandomBytes` or `Math.random`; it is stored in the entry in the secure store named `group-key.<group ID>.1`, whose value is 64 lowercase hexadecimal characters, set to be readable after the first unlock and to stay on this phone only (`AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`), and reading it needs no user authentication. When the secure store already has this entry, and its value is also 64 lowercase hexadecimal characters, the phone reuses it and generates no other. The group key is not written to the local data, and is not put in any request. IF the key cannot be saved to the secure store, THEN the mobile app SHALL not let the group become a shared ledger.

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

- **WHEN** the secure store already has `group-key.<Brisbane's group ID>.1`, whose value is `000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f` in hexadecimal, and Brisbane is not a shared ledger yet; "Invite with Link" is tapped, and the invite is created
- **THEN** this entry's value is unchanged, still `000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f` in hexadecimal

#### Scenario: cannot be saved to the secure store

- **WHEN** on a phone that has a device identity, the secure store cannot be written to, and "Invite with Link" is tapped on Brisbane
- **THEN** Invite shows "Something went wrong. Try again later." (SHARING-106.3); Brisbane is not a shared ledger, and renaming it afterwards writes no event; once the secure store recovers and "Try Again" is tapped, the invite is created

### Requirement: SHARING-94.1 An invite's code, secret and link

WHEN creating an invite, the mobile app SHALL use 16 bytes that `expo-crypto`'s `getRandomValues` or `getRandomBytesAsync` gives as the code, and another 32 bytes it gives as the secret after `#`, never `getRandomBytes` or `Math.random`; the two are each written in base64url without `=`, 22 and 43 characters respectively. The invite link is the API's URL, `/i/`, the code, `#` and the secret. Each invite's code and secret are newly generated.

#### Scenario: the link's form

- **WHEN** the API's URL is `https://api.example.test`, and Brisbane's invite is created
- **THEN** the link Invite shows is `https://api.example.test/i/`, 22 base64url characters, `#` and 43 base64url characters; the former part is the code in the path of the request that creates the invite, and decodes to the 16 bytes `expo-crypto` gave, and the latter part decodes to the 32 bytes `expo-crypto` gave

#### Scenario: every invite is different

- **WHEN** after Brisbane's invite is revoked, another one is created, and one is created for Tokyo too
- **THEN** the three invites' codes are all different, and so are the secrets after `#`

### Requirement: SHARING-95.2 The request that creates an invite carries the encrypted card

WHEN creating an invite, the mobile app SHALL send the request that creates an invite (SHARING-77.1): the path carries the group ID and the code, and the body is the card's cursor and the card. The card is the ciphertext of the card content encrypted with the card key (SHARING-1.1): the card key is derived from those 32 bytes after `#`, with the purpose `shared-expense/invite/card/v1` and no salt (SHARING-12.1); the nonce is 24 bytes that `expo-crypto` gives, a new one for each encryption; the associated data is `shared-expense/invite/card/v1`, a newline (`0x0A`) and the code, encoded in UTF-8. The card content is a JSON object (JavaScript's `JSON.stringify`, with no extra spaces, encoded in UTF-8) with two fields in order: `name` is the group name; `members` lists each member of the group in the order of Members (GROUPS-24.5), each with, in order, `id` (the member ID), `name` (the member name) and `hasDevice` (`true` when this member has a phone, otherwise `false`: the member stores a user ID, or another phone's entry in this shared ledger's roster represents them, whatever that entry's user ID is, sync's SYNC-251.2). Former members are not on the card. The card's cursor is this phone's cursor in this group (sync), and is 0 when it has not yet downloaded this group's events.

#### Scenario: Brisbane's card

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, and "Invite with Link" is tapped
- **THEN** the body of the request that creates the invite is `{"cursor":0,"card":"<hexadecimal>"}`; decrypting the card with the card key derived from the secret after `#` in the link and with the associated data `shared-expense/invite/card/v1`, a newline (`0x0A`) and the code in the request's path, encoded in UTF-8, gives `{"name":"Brisbane","members":[{"id":"<Taylor's member ID>","name":"Taylor","hasDevice":true},{"id":"<Casey's member ID>","name":"Casey","hasDevice":false},{"id":"<Blake's member ID>","name":"Blake","hasDevice":false}]}`; the card's 2nd to 25th bytes are the 24 bytes `expo-crypto` gave

#### Scenario: a former member

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, and after Blake is removed from Brisbane, "Invite with Link" is tapped
- **THEN** the card's `members` has only Taylor and Casey

#### Scenario: your name in the group

- **WHEN** after your member in Brisbane is renamed to "Tay", "Invite with Link" is tapped
- **THEN** on the card, your member's `name` is "Tay", and its `hasDevice` is `true`

#### Scenario: another phone represents a member with your user ID

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order; Brisbane's roster record `phone-b` represents Casey, and its user ID is this phone's user ID, so Casey stores no user ID, and Casey's row on Members has no second line (SYNC-251.2, groups' GROUPS-24.5); "Invite with Link" is tapped
- **THEN** on the card, Casey's `hasDevice` is `true`, and Blake's is `false`

### Requirement: SHARING-96.1 The secret after `#` does not leave the phone

The mobile app SHALL put neither the secret after `#` nor the card key in any request: they are not in the URL, the signed request's fields or the body, whether as raw bytes, hexadecimal or Base64. The group name and member names do not appear in plaintext in any request either.

#### Scenario: creating, updating the card and revoking

- **WHEN** Brisbane has the member Casey, an invite is created, Brisbane is renamed to "Brissie" (SHARING-109.2), and then the invite is revoked
- **THEN** neither the secret after `#` nor the card key can be found in any request the API receives, nor can "Brisbane", "Brissie" or "Casey"

### Requirement: SHARING-97.1 Once the invite is created, stores it and writes its event

WHEN the API answers that the invite is created, the mobile app SHALL, in the same SQLite transaction, store this invite—the code, the secret after `#` and the expiry time the API answered—and write the invite's first event (SYNC-80.2, SYNC-21.1), and also remove in this transaction the copy of the code and secret stored before the request was sent (SHARING-105.1); if any of them cannot be saved, none of them is kept, and that copy is still there. When the API does not answer that the invite is created, the phone stores no invite and writes no event.

#### Scenario: the invite's event

- **WHEN** at T, Brisbane's "Invite with Link" is tapped, and the invite is created
- **THEN** there is exactly one event waiting to upload, belonging to Brisbane: the record's kind is invite, the record's ID is the code, the value of the "link" unit is the secret after `#` and the expiry time T+604,800,000, with no version it is based on; the stamp's milliseconds are T, and its device ID is this phone's device ID

#### Scenario: not created

- **WHEN** the request that creates the invite gets no response
- **THEN** there are no events waiting to upload

### Requirement: SHARING-98.1 Invite shows the invite's link and QR code

WHILE Invite shows an invite, the mobile app SHALL show, from top to bottom: this invite link's QR code, with the accessibility label "Invite link QR code"; the text of the whole invite link; a button with the role button and the accessibility label "Share Link"; "Anyone with this link can ask to join. A member has to approve each request."; "Expires " followed by the expiry time's date in the phone's time zone, in the phone region's date format (LEDGER-30.3); and a button with the role button and the accessibility label "Revoke Link".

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

- **WHEN** after Brisbane's invite is created, the phone has no network, the app is relaunched, and "Invite with Link" is tapped on Brisbane's Members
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

- **WHEN** Brisbane's invite is created at T, and "Invite with Link" is tapped when the phone's clock and the API's time are T+604,800,000
- **THEN** the API receives a request that creates an invite, whose code differs from the original one; Invite shows the new link and "Expires Dec 2, 2026"; there is one more event waiting to upload, the new invite's event

### Requirement: SHARING-102.1 Revoking an invite

WHEN the user taps "Revoke Link" on Invite, the mobile app SHALL first show an alert: the title "Revoke Link?", the message "People who haven't joined yet won't be able to use this link.", and the buttons "Cancel" and the destructive "Revoke". Only when "Revoke" is tapped does it send the request that revokes this invite (SHARING-82.1); once the API answers that it is revoked, it deletes this stored invite and writes the event permanently deleting it (SYNC-80.2) in the same SQLite transaction, then closes Invite and returns to Members. Tapping "Cancel" does nothing.

#### Scenario: revoking

- **WHEN** "Revoke Link" is tapped on Brisbane's Invite, and then "Revoke"
- **THEN** the API receives a `DELETE` with no body to `/groups/<Brisbane's group ID>/invites/<code>`; there is one more event waiting to upload, an event permanently deleting this invite; Invite closes, and Members is shown

#### Scenario: inviting again after revoking

- **WHEN** after "Revoke Link" and then "Revoke" are tapped on Brisbane's Invite and the API answers that the invite is revoked, "Invite with Link" is tapped next
- **THEN** the API receives the request that creates an invite, with a new code; Invite shows the new link

#### Scenario: tapping Cancel

- **WHEN** "Cancel" is tapped in the alert
- **THEN** the API receives no request that revokes it, Invite still shows the original link, and no more events are written

### Requirement: SHARING-103.1 The invite stays when revoking does not succeed

IF the request that revokes the invite gets no answer that it is revoked, or the API answers that it is revoked but it cannot be saved to the local data, THEN the mobile app SHALL keep this invite, write no event, keep showing it on Invite, and show an alert titled "Unable to Revoke Link": when there is no response, the message is "Connect to the internet and try again.", and otherwise "Something went wrong. Try again later.". It can be revoked again afterwards.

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

- **WHEN** "Invite with Link" is tapped on Brisbane's Members, and the API created the group, but the response did not reach the phone; afterwards "Try Again" is tapped on Invite
- **THEN** first "Connect to the internet to invite people to this group." is shown, and Brisbane is not a shared ledger yet; after the tap, the API receives the request that creates this group again, and Invite shows the invite link

#### Scenario: the response to creating the invite is not received

- **WHEN** "Invite with Link" is tapped on Brisbane's Members, and the API created the group and then the invite, but the response to creating the invite did not reach the phone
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
- **THEN** when it is refused, Invite shows "Something went wrong. Try again later." (SHARING-106.3); the last request that creates an invite to be sent has the same path as the first, and Invite shows this code's link

#### Scenario: the API creates the invite, but the phone cannot store it

- **WHEN** the API answers that the invite is created, but the local data cannot be written to at that moment; after it recovers, "Try Again" is tapped on Invite
- **THEN** first "Something went wrong. Try again later." shows (SHARING-106.3), and there are no events waiting to upload; after the tap, the second request that creates an invite the API receives has the same path as the first, Invite shows this code's link, and there is exactly one event waiting to upload

### Requirement: SHARING-106.3 The explanation when the invite cannot be prepared

IF, when preparing the invite, the API's answer is not that it is created, or something cannot be saved, THEN the mobile app SHALL show an explanation in Invite, and no link:

- Creating the group or creating the invite is refused with the reason not a member (for example, the group ID is already another phone's group, SYNC-47.3), or this phone's authorization has lapsed (SHARING-29.1): "This group can't be shared from this phone.", with no "Try Again".
- Creating the invite is refused with the reason invite exists: "Another member has already created an invite link. It appears here after this phone syncs." and "Try Again".
- Creating the group is refused with the reason too many groups (SYNC-378.1): "This phone can share up to 5 groups in 24 hours. Try again later.", with no "Try Again". The app does not send the request that creates the group again on its own, and does not record how long to wait: as SHARING-92.1 says, the group does not become a shared ledger, its data are all still there, and expenses can be recorded in it as usual; the next time "Invite with Link" is tapped, preparing the invite carries on as usual from the step of creating the group.
- Creating the group is refused with the reason no new groups (SYNC-461.1): "New groups can't be shared right now. Try again later.", with no "Try Again". As with too many groups, the app does not send again on its own, the group does not become a shared ledger, its data are all still there, expenses can be recorded in it as usual, and the next time "Invite with Link" is tapped, preparing the invite carries on as usual from the step of creating the group. Only the status code 507 with a body that is exactly `{"error":"no-new-groups"}` is this refusal; any other 507 is a response the phone cannot read.
- Creating the invite is refused with the reason no such invite: the app sends again with a new code and secret; when that is refused again, with the reason no such invite again, it follows the next item, and with another reason, it follows the item for that reason. Only a refusal that carries this reason counts: a 404 that carries no reason is a response the phone cannot read.
- Any other case (registering does not succeed, too many requests, a response the phone cannot read, something cannot be saved to the secure store or the local data): "Something went wrong. Try again later." and "Try Again".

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

- **WHEN** Brisbane is a shared ledger, this phone does not store an invite for it, and the API has refused the request that creates an invite, with the reason invite exists; next, another phone's event creating an invite with code B, `AAECAwQFBgcICQoLDA0ODw`, the secret `AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8` and the expiry time T+604,800,000 is applied, and "Try Again" is tapped
- **THEN** Invite shows that invite's link, `https://api.example.test/i/AAECAwQFBgcICQoLDA0ODw#AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8`, and the API receives no further request that creates an invite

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

- **WHEN** Brisbane has Casey and the expense Dinner, and the API has refused the request that creates Brisbane, which this phone sent after registering, with the reason too many groups; next, the API answers as usual, and "Invite with Link" is tapped again on Brisbane's Members
- **THEN** the API receives one more request that creates Brisbane, with the same path as the refused one, and receives no further registration request; Invite shows the invite link, Brisbane is a shared ledger, and Casey and Dinner are still there

#### Scenario: the too-many-groups refusal is malformed

- **WHEN** the API refuses the request that creates Brisbane with the status code 429 and the body `{"error":"too-many-groups","retryAfterMs":0}`, or `{"error":"too-many-groups"}`
- **THEN** this is a response the phone cannot read: Invite shows "Something went wrong. Try again later." and "Try Again"

#### Scenario: no new groups

- **WHEN** Brisbane has Casey and the expense Dinner, "Invite with Link" is tapped on its Members, and the API refuses the request that creates Brisbane with the status code 507 and the body `{"error":"no-new-groups"}`
- **THEN** Invite shows "New groups can't be shared right now. Try again later.", with no "Try Again" and no link; the API receives only the registration and one request that creates a group in all; Brisbane is not a shared ledger, and Casey and Dinner are still there; the secure store has no group key for it; after Invite is closed, an expense added in Brisbane can be saved, and no event is written

#### Scenario: Invite with Link tapped again after no new groups

- **WHEN** next, the API answers as usual, and "Invite with Link" is tapped again on Brisbane's Members
- **THEN** the API receives one more request that creates Brisbane, with the same path as the refused one; Invite shows the invite link, and Brisbane is a shared ledger

#### Scenario: the no-new-groups refusal is malformed

- **WHEN** the API refuses the request that creates Brisbane with the status code 507 and the body `{"error":"no-new-groups","retryAfterMs":1000}`, or no body; or with the status code 503 and the body `{"error":"no-new-groups"}`
- **THEN** this is a response the phone cannot read: Invite shows "Something went wrong. Try again later." and "Try Again"

### Requirement: SHARING-107.1 A group with more than 20 members cannot become a shared ledger

IF, when preparing the invite, the group is not a shared ledger yet and it has more than 20 members, former members not counted, THEN the mobile app SHALL make no network request, not let the group become a shared ledger, and show "A shared group can have up to 20 members. Remove members to invite people." in Invite, with no "Try Again"; with exactly 20, it prepares the invite as usual.

#### Scenario: 21 members

- **WHEN** Brisbane has you and 20 members, is not a shared ledger yet, and "Invite with Link" is tapped
- **THEN** Invite shows "A shared group can have up to 20 members. Remove members to invite people."; the app makes no network request, and Brisbane is not a shared ledger

#### Scenario: after one is removed

- **WHEN** Brisbane has you and 20 members and is not a shared ledger yet; after "Invite with Link" is tapped, one member is removed, and "Invite with Link" is tapped again
- **THEN** Invite shows the invite link, and the card has 20 members

### Requirement: SHARING-108.1 People cannot be invited when the card is too large

IF preparing the invite has to create an invite (SHARING-92.1, SHARING-101.1), and the card would be more than 65,536 bytes, that is, the card content's byte count plus the 41 bytes encryption adds exceeds it, THEN the mobile app SHALL make no network request, not let a group that is not a shared ledger yet become one, and show "The group and member names are too long to invite people. Shorten them and try again." in Invite, with no "Try Again".

#### Scenario: exactly 65,536 bytes

- **WHEN** in a group with only you, the group name's length makes the card exactly 65,536 bytes, and "Invite with Link" is tapped
- **THEN** the invite is created

#### Scenario: one byte more

- **WHEN** in a group with only you, the group name, all `b` characters, has one more character than the length that makes the card exactly 65,536 bytes, and "Invite with Link" is tapped
- **THEN** Invite shows "The group and member names are too long to invite people. Shorten them and try again."; the app makes no network request, and the group is not a shared ledger

#### Scenario: a valid invite already exists

- **WHEN** in a shared ledger that stores a valid invite, the group name and member names have since grown so long that the card would be more than 65,536 bytes, and "Invite with Link" is tapped
- **THEN** Invite shows the stored invite as usual (SHARING-100.1), and not "The group and member names are too long to invite people. Shorten them and try again."

### Requirement: SHARING-109.2 Updates the card when the group name or the members change

WHEN the group name, or the list, order or names of the group's members, or whether they have a phone (SHARING-95.2's `hasDevice`), changes on this phone (changed on this phone, or changed by applying a received event), and this phone stores a valid invite of this group, the mobile app SHALL send the request that creates an invite again with the new card, for the invite SHARING-100.1 would show (SHARING-78.1, SHARING-95.2), without waiting for the user to open Invite, and without showing any message. IF this request does not get the answer that the invite is created, THEN it sends again the next time these data change, or the next time the invite for this group is prepared. It does not send when these data have not changed; nor when the new card would be more than 65,536 bytes (SHARING-108.1), in which case it sends once the card no longer exceeds it.

#### Scenario: renaming the group

- **WHEN** after Brisbane's invite is created, Brisbane is renamed "Brissie"
- **THEN** the API receives one more request that creates an invite, with the same code as before; when its card is decrypted, `name` is "Brissie"; the card's nonce differs from the previous card's; no alert shows

#### Scenario: members change

- **WHEN** the name is "Taylor", Casey and Blake are added to Brisbane in that order, and Brisbane's invite is created; next, Dana is added, Casey is renamed "Casey Lee", and then Blake is removed
- **THEN** the API receives three more requests that create an invite; the card of the last one has Taylor, Casey Lee and Dana, in that order

#### Scenario: applying another phone's event

- **WHEN** after Brisbane's invite is created, another phone's event adding Evan to Brisbane is applied
- **THEN** the API receives one more request that creates an invite; the card's last member is Evan, and `hasDevice` is `false`

#### Scenario: renamed with no network

- **WHEN** after Brisbane's invite is created, while the phone has no network, Brisbane is renamed "Bris"; afterwards the phone has a network, and "Invite with Link" is tapped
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

- **WHEN** after Brisbane's invite is created, the group name is changed to 40,000 `g` characters, then your member name is changed to 40,000 `m` characters, and afterwards the member name is changed back to "Tay"
- **THEN** after the group name is changed, the API receives the new card, whose `name` is the 40,000 `g` characters; after the member name is changed, the API receives no further request that creates an invite, and no alert shows; after the change back to "Tay", the API receives the new card, which holds the 40,000-character group name and "Tay"

#### Scenario: another phone represents a member with your user ID

- **WHEN** this phone stores a valid invite of Brisbane; the first event of roster record `phone-b` is applied, in which it represents Casey with this phone's user ID, so Casey stores no user ID (sync's SYNC-251.2)
- **THEN** this phone sends the request that creates an invite again, and in the new card Casey's `hasDevice` is `true`

### Requirement: SHARING-110.1 (manual) Scanning the QR code and sharing the link

WHEN the user gives the invite to someone else on a real phone, the mobile app SHALL let the share sheet send the full invite link, and let the QR code on Invite open the same link when another phone's camera scans it.

#### Scenario: once each on iPhone and Android

- **WHEN** on a phone with a build installed that connects to an environment, "Invite with Link" is tapped for a group, and "Share Link" is tapped to send it to another phone with a messaging app; the QR code on Invite is then scanned with that other phone's camera; on Android, the back button is also pressed
- **THEN** the share sheet opens; the message received is the full link, the secret after `#` included; the camera recognizes the same link, and tapping it opens the app's Join Group (SHARING-70.2, SHARING-71.2), or, on a phone without the app installed, opens the download page; Android's back button closes Invite and returns to Members

### Requirement: SHARING-111.1 An invite's request is given up after 60 seconds without a response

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

- **WHEN** Casey's phone has sent request P under code A; then Casey's phone sends request Q under code A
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

- **WHEN** 20 other phones have each sent a request under code A; then one of those 20 phones sends request Q under code A
- **THEN** the API answers that the request is sent; the database has exactly one copy of request Q

#### Scenario: after one is cancelled

- **WHEN** 20 other phones have each sent a request under code A, and Casey's phone's request P under code A has been refused, with the reason requests full; then one of those 20 phones cancels its request, and Casey's phone sends request P again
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

- **WHEN** Casey's phone has sent request P under code A, another phone has sent request Q, and Casey's phone has cancelled its request; then Casey's phone sends the request that cancels a request again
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

- **WHEN** Casey's phone has sent request P under code A, and S is a complete snapshot from Taylor's phone for Casey's phone, covering sequence number 0; after Taylor's phone approves Casey (SHARING-173.2), sending `POST /groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8/requests/7c9e6679-7425-40de-944b-e07fc1f90ae7/approval` with the body `{"request":"<P's SHA-256>","cursor":0,"snapshotId":"<S's snapshot ID>","senderKey":"<32 random bytes in hexadecimal>","epoch":1,"box":"<200 random bytes in hexadecimal>","events":[{"id":"<an event's event ID>","content":"<its content in hexadecimal>"}]}`, Casey's phone sends the request that cancels a request under code A; later, code A is revoked, or the API's time reaches T+604,800,000, and it sends that request again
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
- **THEN** each time Join Group's content is only "This invite link can't be used. Ask the person who sent it to send it again.", and the app has sent no network request

#### Scenario: a wrong code

- **WHEN** the system hands over `https://api.example.test/i/abc#AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8`, `https://api.example.test/i/#AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8` or `https://api.example.test/i/3q2-7wEjRWeJq83vEjRWeA/x#AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8`
- **THEN** each time Join Group's content is only "This invite link can't be used. Ask the person who sent it to send it again.", and the app has sent no network request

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

WHEN the API returns the invite, and its card can be decrypted with the card's associated data and the card key derived from the link's secret (SHARING-95.2), the mobile app SHALL show the form on Join Group, from top to bottom: the group name; the name field, with the accessibility label "Your name" and your name brought in, showing "Enter your name" when it has no text; "Join as"; a row with the role button and the accessibility label "New Member", which is not there when the card has 20 or more members (SHARING-129.2); one row for each member on the card, in the card's order, each row a button with the role button: the row of a member without a phone shows the member's name, and its accessibility label is the member's name; the row of a member with a phone shows the member's name and "Already joined", its accessibility label is the member's name, a comma, a space and "Already joined", and choosing it is to take over this member (SHARING-320.1); "A member of this group has to approve your request.", replaced by SHARING-320.1's sentence while a member with a phone is chosen; and a button with the role button and the accessibility label "Send Request". Among the "New Member" row and the member rows, at most one row is chosen at a time (for which row is chosen by default, see SHARING-126.1 and SHARING-129.2): the chosen row has a checkmark icon on its right, the SF Symbol `checkmark` on iOS and Material Symbols' `check` on Android, and its accessibility state is selected; the other rows have no checkmark; tapping one of these rows chooses it instead.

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

- **WHEN** on Brisbane's form, the name field is changed to " casey ", with "New Member" chosen, and "Send Request" is tapped, so that "A member with this name already exists." shows; then "Casey" is tapped, and then "Send Request"
- **THEN** "A member with this name already exists." disappears; the request is sent, and the member chosen in the request is Casey

#### Scenario: the same name as a member with a phone

- **WHEN** on Brisbane's form, the name field is changed to "TAYLOR", and "Send Request" is tapped
- **THEN** "A member with this name already exists." shows, and nothing is sent

#### Scenario: changing the name

- **WHEN** on Brisbane's form, the name field is changed to "TAYLOR", with "New Member" chosen, and "Send Request" is tapped, so that "A member with this name already exists." appears; after it appears, the name field is changed to "Taylor B."
- **THEN** "A member with this name already exists." disappears; when "Send Request" is tapped, the request is sent

#### Scenario: with a member chosen, the name may be the same as someone else's

- **WHEN** on Brisbane's form, the name field is changed to "Taylor", "Casey" is chosen, and "Send Request" is tapped
- **THEN** "A member with this name already exists." does not show, and the request is sent

### Requirement: SHARING-129.2 Cannot join as a new member when the card has 20 members

WHILE the card has 20 or more members, the mobile app SHALL not show the "New Member" row on the form, and show a sentence below the members: when the card has members without a phone, "A shared group can have up to 20 members. You can join as one of the members above."; when every member on the card has a phone, "This group is full. A shared group can have up to 20 members.", the member rows being buttons as usual, and choosing one of them is to take over that member (SHARING-320.1). In each of the two cases, no row is chosen by default, unless your name is the same name as one of the members without a phone (SHARING-126.1). When the card has fewer than 20 members, it SHALL show "New Member" as usual, and not show these two sentences.

#### Scenario: 20 members, two without a phone

- **WHEN** the card has 20 members, of whom Casey and Blake have no phone, and a phone whose name is "Dana" opens its link
- **THEN** the form has no "New Member", and below the members is "A shared group can have up to 20 members. You can join as one of the members above."; no row is chosen, and "Send Request" is disabled; after "Casey" is tapped, it can be tapped

#### Scenario: 20 members, the name the same as one of them

- **WHEN** the card has 20 members, of whom Casey and Blake have no phone, and a phone whose name is "casey" opens its link
- **THEN** the one chosen is "Casey", and "Send Request" can be tapped

#### Scenario: 20 members, each with a phone

- **WHEN** each of the 20 members on the card has a phone
- **THEN** Join Group shows the form: the group name, the name field, "Join as" and one row for each of the 20 members, each a button whose accessibility label ends with ", Already joined", and below them "This group is full. A shared group can have up to 20 members.", with no "New Member"; no row is chosen, and "Send Request" is disabled

#### Scenario: choosing one of 20 members who each have a phone

- **WHEN** each of the 20 members on the card, "Member 1" to "Member 20", has a phone; then one member's row among them, that of "Member 3", is tapped
- **THEN** that member's row is chosen, and "Send Request" can be tapped; below "This group is full. A shared group can have up to 20 members." is "Another member of this group has to approve your request. When they do, Member 3's current phone will lose access to this group right away." (SHARING-320.1)

#### Scenario: 19 members

- **WHEN** the card has 19 members
- **THEN** the form has "New Member", and has neither "A shared group can have up to 20 members. You can join as one of the members above." nor "This group is full. A shared group can have up to 20 members."

### Requirement: SHARING-130.2 A phone that is already a member opens that group directly

IF the system hands over a well-formed link, and this phone's local data stores, for a shared ledger that is not a read-only copy, an invite whose code and secret are the same as the link's, whether or not it has expired, THEN the mobile app SHALL not open Join Group, send no network request, and open that group's screen directly. IF, after the invite is read and the card is decrypted, a member on the card has the member ID of a member or a former member of a shared ledger on this phone that is not a read-only copy, THEN it SHALL close Join Group and open that group's screen, without showing the form. Opening that group's screen is the same as the system handing over the link of that screen: `shared-expense-tracker://groups/<group ID>` for an unarchived group (GROUPS-14.1), and `shared-expense-tracker://settings/archived-groups/<group ID>` for an archived group (GROUPS-54.1). In each of the two cases, no device identity is created and no request is stored. When this phone is a member but does not store this link's invite locally, and the invite is no longer valid either—for example, the phone deleted the invite locally after it was revoked, or this phone joined through a snapshot, which does not carry expired invites—there is no card to recognize the group by, and it shows that this link cannot be used, as SHARING-132.1 says. A read-only copy does not count: this phone is no longer in that shared ledger; for the link of an invite the copy stores, the invite is read as for any other link, and when the card has that ledger's members, the form shows as usual, so that this phone can request to join again (SHARING-226.4, SHARING-289.6).

#### Scenario: an invite this phone created

- **WHEN** Taylor's phone has created an invite for Brisbane, and while the app is on the Settings root screen, the system hands over this invite's link
- **THEN** Join Group is not opened; the tab bar has Groups selected, and Brisbane's screen shows; the API receives no further request

#### Scenario: launching the app with a link

- **WHEN** Taylor's phone has created an invite for Brisbane, and the system launches the app with this invite's link
- **THEN** once the local data is open, the tab bar has Groups selected, and Brisbane's screen shows, with no Join Group

#### Scenario: an expired invite

- **WHEN** Taylor's phone has created an invite for Brisbane at T; after the phone's clock is T+604,800,000, the system hands over this invite's link
- **THEN** Join Group is not opened; the tab bar has Groups selected, and Brisbane's screen shows; no network request is sent

#### Scenario: a different secret

- **WHEN** Taylor's phone has created an invite for Brisbane, and the system hands over a link with this invite's code and the secret S2
- **THEN** Join Group opens and the invite is read; the card cannot be decrypted, and the content is "This invite link can't be used. Ask the person who sent it to send it again." (SHARING-132.1)

#### Scenario: an invite not yet synced

- **WHEN** Brisbane is a shared ledger on Taylor's phone, and this phone does not store its invite; another phone has created an invite with code B for Brisbane, whose card has Taylor's member ID; the system hands over this invite's link
- **THEN** Join Group opens, reads the invite and then closes, and Brisbane's screen shows; this phone stores nothing more

#### Scenario: only a former member on the card is one this phone knows

- **WHEN** Brisbane is a shared ledger on Taylor's phone, and Blake has been removed; on the card of an invite another phone created for Brisbane, only Blake's member ID is one on this phone; the system hands over this invite's link
- **THEN** Join Group closes, and Brisbane's screen shows

#### Scenario: an archived group

- **WHEN** Taylor's phone has created an invite for Brisbane and then archived Brisbane, and the system hands over the link of this invite
- **THEN** the tab bar has Settings selected, and Brisbane's screen shows, with "Restore Group" on it

#### Scenario: the link after revoking

- **WHEN** Taylor's phone has revoked Brisbane's invite, and the system hands over that invite's link
- **THEN** Join Group's content is only "This invite link can't be used. Ask the person who sent it to send it again.", and Brisbane's screen is not opened

#### Scenario: a read-only copy

- **WHEN** Brisbane is a read-only copy on this phone; another phone has created an invite with code B for Brisbane, whose card has Casey's member ID; the system hands over this invite's link
- **THEN** Join Group shows Brisbane's form (SHARING-125.2), does not close, and Brisbane's screen is not opened

#### Scenario: an invite a read-only copy stores

- **WHEN** the read-only copy Brisbane still stores an invite with code A in the local data; the system hands over its link
- **THEN** Join Group opens, and the API receives the request that reads the invite; while the invite is still valid, the form shows, and when it has been revoked, Join Group's content is only "This invite link can't be used. Ask the person who sent it to send it again." (SHARING-132.1)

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
- **THEN** Join Group's content is only "This invite link can't be used. Ask the person who sent it to send it again.", and no data is left on this phone

#### Scenario: invalid card content

- **WHEN** the card the API stores can be decrypted with S, and its content is `{"name":"Brisbane"}`, `{"name":"Brisbane","members":[]}`, `{"name":"","members":[{"id":"1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed","name":"Taylor","hasDevice":true}]}`, `{"name":"Brisbane","members":[{"id":"taylor","name":"Taylor","hasDevice":true}]}`, `{"name":"Brisbane","members":[{"id":"1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed","name":"Taylor","hasDevice":"yes"}]}`, or text that is not JSON
- **THEN** each time Join Group's content is only "This invite link can't be used. Ask the person who sent it to send it again."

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
- **THEN** the API receives no registration request; the device ID of the request that sends a request is this phone's original one, the device ID its registration request carried

#### Scenario: no result yet

- **WHEN** the API has not yet answered the request that sends a request
- **THEN** Join Group's content is only "Sending request…"; the local data already stores this request, as an unsent one

#### Scenario: the stored request

- **WHEN** with no network, the name field is changed to " Dana K. ", "Blake" is chosen, and "Send Request" is tapped; Join Group is closed, and the app is relaunched; once there is a network, the request card is tapped on the Groups root screen, and then "Try Again"
- **THEN** the local data stores one request with this code; the request card is "Open request to join Brisbane"; the request sent after "Try Again" is tapped can be decrypted with S's request key, its name is "Dana K.", and the chosen member is Blake's member ID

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
- **THEN** in the request's plaintext, `boxKey` is `bc908a559c76aef30842db38b5e1844f63847c087cf94b793fe477da10d44e75`, that is, the public key of the box private key `e7ae1fd80468c3fe2fb3fd20bbaf65a290e1e910a794db36f1ad02b5442aaa66`; the public key the registration request carries is still SHARING-21.1's, `6fd0e31e547724487390b224a27934039e75568c032ed392a162b0537e9217f8`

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

- **WHEN** after Brisbane's link is opened, the phone has no network, and "Send Request" is tapped, so the local data stores an unsent request; then the phone has a network, and "Try Again" is tapped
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
- **THEN** the phone asks for the result, the API answers that it is approved, and the phone joins (SHARING-216.1): Brisbane is a shared ledger on this phone, and Join Group closes; the request in the local data has not been deleted as a refused one

#### Scenario: cannot get the result

- **WHEN** the API refuses the request that sends a request, with the reason already a member; then the request that asks for the result gets no response, or the API answers 500
- **THEN** the request in the local data is still there, unsent, and the Groups root screen still has its card; Join Group has, from top to bottom, "Your request hasn't been sent.", "Connect to the internet and try again." ("Something went wrong. Try again later." when the API answers 500), "Try Again" and "Cancel Request", with no "This phone is already in this group."

#### Scenario: invalid body or too large

- **WHEN** the API refuses the request that sends a request, with the reason invalid body or too large
- **THEN** Join Group's content is only "Something went wrong. Try again later."; the local data has no request

### Requirement: SHARING-141.2 Staying on the form when a request cannot be sent

IF, when the user taps "Send Request", the device identity cannot be created (SHARING-24.1), a phone whose authorization has lapsed cannot get a new device identity (SHARING-321.1), or the request cannot be saved to the local data, THEN the mobile app SHALL send no network request, keep no request, keep showing the form on Join Group, with neither the name field nor the chosen row changed, and show an alert titled "Unable to Send Request" with the message "Something went wrong. Try again later.". IF, when the user taps "Try Again" for an unsent request, a phone whose authorization has lapsed cannot get a new device identity, THEN it SHALL send no network request, show the same alert, keep the request, and not change what Join Group shows. Lapsed authorization itself does not block sending: this phone gets a new device identity as SHARING-321.1 says, then sends as usual.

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
- **THEN** "Unable to Send Request" shows, with the message "Something went wrong. Try again later."; apart from reading the invite, the API receives no request; this phone's authorization has still lapsed, its device ID is the same as before "Send Request" was tapped, the local data has no request, and Join Group still shows Brisbane's form

#### Scenario: authorization has lapsed when Try Again is tapped

- **WHEN** "Send Request" was tapped with no network, and Join Group was closed; afterwards, this phone's secure store no longer has its seed; once the phone has a network, Brisbane's link is opened again and "Try Again" is tapped
- **THEN** no alert shows; the API receives the registration request and the request that sends a request, the two with the same device ID, which is not this phone's original one; Join Group shows "Waiting for Approval"

#### Scenario: cannot get a new device identity when Try Again is tapped

- **WHEN** "Send Request" was tapped with no network, and Join Group was closed; afterwards, this phone's secure store no longer has its seed; once the phone has a network, Brisbane's link is opened again, and the secure store cannot be written to when "Try Again" is tapped
- **THEN** "Unable to Send Request" shows, with the message "Something went wrong. Try again later."; the API receives no request; Join Group still shows "Your request hasn't been sent.", "Try Again" and "Cancel Request", and the request in the local data is still there

### Requirement: SHARING-142.1 Cancelling a request

WHEN the user taps "Cancel Request" on Join Group, the mobile app SHALL first show an alert: the title "Cancel Request?", the message "You'll need the invite link to ask again.", and the buttons "Keep Waiting" and the destructive "Cancel Request". Only when "Cancel Request" is tapped in the alert does it send the request that cancels a request (SHARING-117.2), the path carrying the request's code; once the API answers that the request is cancelled, it deletes this request from the local data and closes Join Group. An unsent request also first sends the request that cancels a request: the API may already have accepted it. Tapping "Keep Waiting" does nothing. A request has only one request on the way at a time: while the request that cancels a request has no result yet, confirming the cancellation again or tapping "Try Again" sends no further request, and waits for the result of the same cancellation. When Join Group is closed while the request that cancels a request has no result yet, and is opened again for the same request (from the link, or from the request card, GROUPS-108.2), Join Group SHALL show that request, still waiting for the result of the same cancellation; when the result arrives, it is as if Join Group had never been closed: once the request is cancelled, the request is deleted and Join Group closes, and if it does not succeed, an alert shows as SHARING-143.2 says.

#### Scenario: cancelling

- **WHEN** after sending the request, "Cancel Request" is tapped, and then "Cancel Request" in the alert
- **THEN** the API receives a `DELETE` to `/invites/3q2-7wEjRWeJq83vEjRWeA/request` with no body; Join Group closes; the local data has no request, and the Groups root screen has no request card

#### Scenario: opening the link again after cancelling

- **WHEN** after sending the request, "Cancel Request" is tapped, and then "Cancel Request" in the alert, and the API answers that the request is cancelled; then Brisbane's link is opened
- **THEN** Join Group shows Brisbane's form

#### Scenario: tapping Keep Waiting

- **WHEN** after sending the request, "Cancel Request" is tapped, and then "Keep Waiting" in the alert
- **THEN** the API receives no request that cancels a request, Join Group still shows "Waiting for Approval", and the request in the local data is still there

#### Scenario: confirming again before there is a result

- **WHEN** while the API has not yet answered the request that cancels a request, the cancellation is confirmed again; only afterwards does the API answer that the request is cancelled
- **THEN** the API receives only one request that cancels a request; Join Group closes, and the local data has no request

#### Scenario: closing and opening again before there is a result

- **WHEN** after sending the request, "Cancel Request" is tapped, and then "Cancel Request" in the alert; while the API has not yet answered the request that cancels a request, "Close" is tapped, and then Brisbane's link is opened again, or the request card is tapped on the Groups root screen; only afterwards does the API answer that the request is cancelled
- **THEN** before the answer arrives, Join Group shows "Waiting for Approval" and "Brisbane", and the API receives no extra request that cancels a request; after the answer arrives, Join Group closes, the local data has no request, and the Groups root screen has no request card

#### Scenario: tapping Try Again before there is a result

- **WHEN** the API accepted the request, but the response did not reach the phone; "Cancel Request" is tapped and confirmed, and while the API has not yet answered the request that cancels a request, "Try Again" is tapped; only afterwards does the API answer that the request is cancelled
- **THEN** the API receives no extra request that sends a request; Join Group closes, the local data has no request, and the API has no request of this phone either

#### Scenario: an unsent request

- **WHEN** the API accepted the request, but the response did not reach the phone; "Cancel Request" is tapped on Join Group, and then "Cancel Request" in the alert
- **THEN** the API receives the request that cancels a request, and the API no longer has this phone's request; Join Group closes, and the local data has no request

### Requirement: SHARING-143.2 The request stays when cancelling does not succeed

IF the request that cancels a request gets no answer that the request is cancelled, or the API answers that the request is cancelled but it cannot be saved to the local data, THEN the mobile app SHALL keep the request in the local data, not change what Join Group shows, and show an alert titled "Unable to Cancel Request": when there is no response, the message is "Connect to the internet and try again.", and otherwise "Something went wrong. Try again later.". It can be cancelled again afterwards. IF the request that cancels a request is refused, with the reason already a member (SHARING-117.2), THEN the mobile app SHALL show no alert, keep the request, ask for its result once (SHARING-210.2), and act on what it learns: a member approved it before this, so this phone will join (SHARING-216.1); the same holds while Join Group is closed. When the result of the cancellation arrives while Join Group is closed, or shows another link or another request, it SHALL still apply the result to the local data—deleting the request once it is cancelled, keeping it if it did not succeed—but show no alert, neither open nor close Join Group, and not change what it shows; a Join Group that was closed and opened again for the same request is not among these: it waits for the result of the same cancellation as SHARING-142.1 says. IF this phone's authorization has lapsed (SHARING-29.1), THEN it SHALL send no request, and directly delete this request from the local data and close Join Group: it can no longer do anything for that device identity.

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

- **WHEN** after sending the request, "Cancel Request" is tapped, and then "Cancel Request" in the alert; while the API has not yet answered the request that cancels a request, "Close" is tapped, and then Brisbane's link is opened again, or the request card is tapped on the Groups root screen; afterwards the API answers with 500
- **THEN** "Unable to Cancel Request" shows, with the message "Something went wrong. Try again later."; Join Group still shows "Waiting for Approval", and the request in the local data is still there

#### Scenario: Join Group has already changed to another link when the result arrives

- **WHEN** while the API has not yet answered the request that cancels Brisbane's request, the system hands over Tokyo's link; afterwards the API answers with 500, or answers that the request is cancelled
- **THEN** in neither of the two cases does an alert show, and Join Group still shows Tokyo's form; when the API answers with 500, Brisbane's request is still in the local data, and when it answers that the request is cancelled, it is not

#### Scenario: authorization has lapsed

- **WHEN** after sending the request, this phone's secure store no longer has its seed; "Cancel Request" is tapped, and then "Cancel Request" in the alert
- **THEN** the API receives no request that cancels a request; Join Group closes, and the local data has no request

#### Scenario: cancelling meets an approval

- **WHEN** while Join Group shows "Waiting for Approval", a member approves this request; before this phone has learned of it by asking, "Cancel Request" is tapped, and then "Cancel Request" in the alert
- **THEN** the API refuses the request that cancels a request, with the reason already a member; no alert shows; the API then receives the request that asks for the result, and answers that it is approved; this phone has fully joined, Brisbane being a shared ledger on it, Join Group closes, and Brisbane's screen shows on the Groups tab (SHARING-220.1)

### Requirement: SHARING-144.2 Bookkeeping as usual while waiting, and the request is still there after a relaunch

WHILE the local data stores a request, the mobile app SHALL let the user add and change personal and group data as usual, sending no network request because of it; closing Join Group does not cancel the request; after the app is relaunched, the request is still there, and when the app opens it only asks for the request's result (SHARING-210.2), neither sending it again nor cancelling it.

#### Scenario: bookkeeping while waiting

- **WHEN** after sending the request, Join Group is closed, a personal expense is added, and the group "Paris" is created and an expense is added in it
- **THEN** each of these can be stored; the API receives no extra request, and the request in the local data is still there

#### Scenario: relaunching

- **WHEN** after sending the request, Join Group is closed; then the app is relaunched, and the request card is tapped on the Groups root screen (GROUPS-108.2)
- **THEN** Join Group shows "Waiting for Approval" and "Brisbane"; the API receives no extra request that sends or cancels a request

#### Scenario: requests for two groups

- **WHEN** after Brisbane's request is sent, Tokyo's link is opened and "Send Request" is tapped
- **THEN** the local data stores two requests; when Brisbane's link is opened again, Join Group shows the one for Brisbane

### Requirement: SHARING-145.1 A request for joining is given up after 60 seconds without a response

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

- **WHEN** after Taylor's phone approves Casey at T+1,000, Casey's phone asks whether Brisbane has a snapshot for it, and then downloads Brisbane's events from cursor 0
- **THEN** it gets S; the download gets E: its sequence number is 1, its uploading device ID is Taylor's phone's, its key epoch is 1, and its received time is T+1,000

#### Scenario: the progress is the sequence number the snapshot covers

- **WHEN** Brisbane has three events, S covers sequence number 2, and Taylor's phone approves Casey with cursor 3 at T+1,000
- **THEN** the request is approved, and E's sequence number is 4; in the database, Casey's phone's progress in Brisbane is cursor 2 and T+1,000, the API's time at that moment, so the cleanup does not delete the events with sequence numbers 3 and 4 (SYNC-134.3)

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

- **WHEN** five groups each have Taylor's phone and another member phone, no events, one request, and one complete snapshot for the requesting phone; the two member phones, each carrying this snapshot's snapshot ID, cursor 0 and key epoch 1, and each carrying its own one event, approve the same request at the same time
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

- **WHEN** five groups each have Taylor's phone and another member phone, no events, two requests, and a complete snapshot for each of them; the two member phones each approve one request at the same time, with the same cursor, 0, and key epoch 1, and each carrying one event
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

IF a request of the approval API has more than one problem that would get it refused, THEN the API SHALL report the reason that comes first in this order: the checks on signed requests (SHARING-31.2); invalid body for its form, that is, every item of SHARING-181.1 except the size of `cursor`; not a member (SHARING-180.1); invalid body for a `cursor` greater than the group's latest sequence number; no such request (SHARING-174.1); behind (SHARING-176.1); key rotation needed (SHARING-256.1); key epoch (SHARING-179.1); no snapshot (SHARING-177.1); member phones full (SHARING-178.1); group full (SHARING-179.1). A request that asks for the result follows SHARING-183.1's order after its form. A request refused for a reason other than the checks on signed requests has already passed those checks: it counts toward this device's request count (SHARING-37.1), and when sent again as it is, it is a replayed request (SHARING-36.1); apart from that, every group, invite, request, snapshot and handover is as it was before the request was received.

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

#### Scenario: key rotation needed comes after behind and before key epoch

- **WHEN** Brisbane has three events, another member phone has left, and request P is still there; Taylor's phone approves Casey with cursor 2, `epoch` 2 and S's snapshot ID; sends again with the cursor changed to 3
- **THEN** the reasons of the two times are, in order, behind and key rotation needed; request P is still there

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
- **THEN** the API still answers that it is approved: `{"state":"approved","groupId":"9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8","deviceId":"0f8fad5b-d9cb-469f-a165-70867728950e","senderKey":"<K in hexadecimal>","epoch":1,"box":"<B in hexadecimal>"}`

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

WHEN a sync of an unarchived shared ledger ends, and the download at the start of this sync is done (SYNC-69.3), or the user opens its Members, the mobile app SHALL list its requests: send the request that lists requests (SHARING-170.1), and when the API says there are more, continue the list with the device ID of the last request on that page (SHARING-171.1), until the API says there are no more; once the list is done, the received requests are the ones readable this time (SHARING-191.3), replacing those of the time before. Whether it lists after a sync depends only on the download at the start of the sync, that is, the downloads before the upload: when it is done, it lists when this sync ends, and it still lists when the upload after it gets no confirmation, the download after the upload (SYNC-160.2) gets no response, or the snapshot for another member phone (SYNC-166.1) is not uploaded; a sync whose download at the start is not done does not list. IF this phone stores no invite of this shared ledger that has not yet expired, that is, an invite for which the corrected time is earlier than the expiry time, THEN the mobile app SHALL not send the request that lists requests, and there are no received requests: without the invite's secret, it cannot decrypt any request. IF the request that lists requests gets no response, is refused, or gets a response the phone cannot read, THEN the mobile app SHALL keep the received requests as they were before listing, and show no message. An archived shared ledger does not list, and has no received requests. A shared ledger with a request being handled (SHARING-202.1) does not list either, after a sync and on opening Members alike, so the received requests are not replaced partway through handling; once the handling is done, SHARING-199.1 to SHARING-201.1 apply, and later syncs and openings of Members list as usual.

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

- **WHEN** Dana's phone has joined Brisbane as the new member Dana, and the new phone requests to take over Dana, the plaintext of its request having the `name` "Dana K.", Dana's member ID as `memberId` and `takeover` `true`; followed by listing requests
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

WHILE a received request is any of the kinds below, the mobile app SHALL not let it be approved: its menu has no "Approve", and its message is the sentence for that reason (GROUPS-132.2), judged by the local data as it is now, the first kind that matches in order. The chosen member is not a member of this shared ledger, for example because they were removed: "The member this request chose is no longer in this group. This request can't be approved.". The chosen member is you, takeover requests included: "You're already in this group as <member name>. This request can't be approved.". A request that is not a takeover request, whose chosen member already has a phone, that is, stores a user ID, or is represented by another phone's entry in the roster, whatever that entry's user ID is (SYNC-251.2, the same definition as the card's `hasDevice`, SHARING-95.2): "<member name> has already joined from another phone. This request can't be approved.". A takeover request, when no other phone's entry in the roster represents the chosen member (SYNC-251.2, whatever that entry's user ID is): "<member name> hasn't joined from a phone, so there is nothing to take over. This request can't be approved.". A request to be a new member, when the shared ledger already has 20 or more members (GROUPS-105.1): "A shared group can have up to 20 members. This request can't be approved.". A request to be a new member, when the request's name and a member's are the same name (groups), members with and without a phone alike: "This group already has a member named <member name>. This request can't be approved.". The request's invite is one this phone is to revoke and has not managed to revoke yet, that is, its creation stamp is earlier than the stamp of the "representation" of some entry in the roster that represents no one (SHARING-284.1): "This invite is no longer valid. Ask them to request again with a new link. This request can't be approved."; the phone that left knows that link, and the requests sent before it left no longer count either, takeover requests or not. A takeover request can be approved only when the chosen member is a member another phone represents and is not you, and the invite is not one to be revoked; approving it is a takeover (SHARING-322.1). Your own member stores your user ID from when you created the group or joined, even while the roster has no entry for this phone yet, so a request that chose a member with a phone but is not a takeover request cannot be approved on any member phone; a request to take over you can be approved only by another member's phone. The approver cannot change the choice for it, nor make it a takeover or not a takeover: the requesting phone finds out when it asks for the result, and asks the user to choose again (SHARING-212.2).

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

- **WHEN** Dana's phone has joined Brisbane as the new member Dana, and the new phone requests to take over Dana, the plaintext of its request having the `name` "Dana K."; that row is tapped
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

WHEN the user taps "Approve" in the menu of a request that is not a takeover request, the mobile app SHALL do these steps in order, not doing the next when the one before did not succeed (a takeover request follows SHARING-322.1, and what it sends last is a request of the takeover API): sync this shared ledger (SYNC-68.4), and when this sync uploaded events, sync again, so that this phone's cursor is past the events it has just uploaded: it syncs again all the same when the download after the upload (SYNC-160.2) in the first sync gets no response, and whether syncing succeeded depends only on this last sync: it succeeded when the download at its start was done and it did not stop at a request that got no response (SHARING-200.2); then, in one SQLite transaction, check again, by the local data at that moment, whether this request can be approved (SHARING-194.2), record this phone's cursor in this shared ledger, prepare the events the approval is to write (SHARING-196.2), and read out the snapshot's content (SHARING-197.1, SYNC-114.5); upload that snapshot for the requesting phone; send the approval request (SHARING-173.2): the path carries the group ID and the requesting device ID, `request` is the SHA-256 of the content of the request in that row when the menu opened, `cursor` is the cursor recorded in that transaction, that is, the sequence number that snapshot covers, `snapshotId` is that of the snapshot just uploaded, `epoch` is this phone's key epoch in this shared ledger, and `senderKey` and `box` are as SHARING-198.1 says. So the check, the events, the snapshot and `cursor` are of one moment: when another sync after this—the app coming back to the foreground, or a change being saved—has moved this phone's cursor forward, what is sent is still the recorded one, the API says it is behind (SHARING-176.1), and this phone checks again as SHARING-200.2 says; it does not approve by data it has not checked. `request` names the content the member saw: when the requesting phone changes the content after the menu opened, the API says there is no such request (SHARING-174.1). During the time the snapshot is uploaded and the approval request sent, this shared ledger syncs as usual (SYNC-88.1, SYNC-89.4), without waiting for the approval to finish. Before the API answers that it is approved, the local data does not change because of this approval: there are no extra members, roster records or events waiting to upload.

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

WHEN sending the approval request, the mobile app SHALL make `events`, in order, the first event of each of these records, each encrypted with the group key as SYNC-67.1 says, each with a new event ID: this phone's own roster record, only when the roster in the local data does not have it yet, representing your member ID, your user ID and this phone's box public key; the new member's member record, only for a request to be a new member, whose member ID is a new lowercase version 4 UUID, whose name is the request's name, and which is not removed from the group (SYNC-34.1)—when the user tapped "Add Back" for this request (SHARING-288.1), this one is replaced by an event adding that former member back, which changes only their "whether it is removed from the group" to no, carries the version it is based on, and does not change their name; the requesting phone's roster record, whose record ID is the requesting device ID, representing the member ID of the chosen member, of that new member or of the former member added back, and the request's `userId` and `boxKey` (SYNC-250.2). Each event's format version is 1, it is judged as one that can be applied, and its stamp is a new stamp taken with the corrected time and this phone's device ID (SYNC-2.1), one after another; the latest stamp the phone has seen is recorded as they are taken, so when the approval does not succeed, these stamps are not given to other changes either. Like events waiting to upload, they are checked before they go into the snapshot and the approval request (SYNC-84.2, SYNC-85.3): those ahead of the corrected time at the moment they were taken by more than 300,000 milliseconds are replaced with new stamps as SYNC-85.3 says, and after the replacing, the latest stamp the phone has seen is the last one put in. This happens only when the latest stamp the phone has seen is ahead, yet no record holds it; without the replacing, no phone would apply events whose stamps are later than their received times by more than 10 minutes (SYNC-9.1), while the API had already recorded the requesting phone as a member phone, and the roster would not have it.

#### Scenario: the first approval, as a new member

- **WHEN** the phone's clock and the API's time are T+60,000, and Taylor's phone approves someone for the first time, and what it approves is Dana's request to be a new member
- **THEN** the approval request has three events, which can be decrypted with Brisbane's group key, in order: a roster record whose ID is this phone's device ID, representing Taylor's member ID, Taylor's user ID and this phone's box public key; a member record whose ID is a new lowercase version 4 UUID, with the name "Dana", not removed from the group; a roster record whose ID is D, representing that new member ID, Dana's user ID and Dana's box public key. The three events have no version they are based on, and their stamps are, in order, `T+60000/0/<this phone's device ID>`, `T+60000/1/<this phone's device ID>` and `T+60000/2/<this phone's device ID>`

#### Scenario: a member chosen

- **WHEN** Taylor's phone approves someone for the first time, and what it approves is Dana's request to be Casey
- **THEN** the approval request has two events: this phone's own roster record, and D's roster record, representing Casey's member ID; there is no member record

#### Scenario: adding a former member back

- **WHEN** Casey is a former member of Brisbane, removed on Taylor's phone; after Taylor's phone has approved others, it approves a request to be a new member whose name is "Casey", and "Add Back" was tapped in the alert (SHARING-288.1)
- **THEN** the approval request has two events: the event of Casey's member record, with only the unit "whether it is removed from the group", whose value is no, and the version it is based on is the stamp of Casey's removal, whose device ID is this phone's; the requesting phone's roster record, representing Casey's original member ID. There is no new member record

#### Scenario: this phone is already in the roster

- **WHEN** after Taylor's phone has approved Dana, another phone E requests to be Blake, and Taylor's phone approves it
- **THEN** the approval request has only one event: E's roster record

#### Scenario: the stamps are no longer given to other changes

- **WHEN** the phone's clock and the API's time are T+60,000, and Taylor's phone approves someone for the first time, approving Dana's request to be a new member; the approval request, with its three events, gets no response; afterwards Brisbane is renamed in the same millisecond
- **THEN** the renaming event's stamp is later than those of the three events: its milliseconds are T+60,000 too, and its counter is greater than each of theirs

#### Scenario: the latest stamp seen is 9 minutes ahead

- **WHEN** the phone's clock and the API's time are T+60,000; Taylor's phone has approved Dana, and Dana's phone has joined; Dana's phone uploaded two events: one permanently deleting an expense Taylor's phone does not have, and one changing that expense's title to "Late", whose stamp is 9 minutes later than the API's time; after Taylor's phone syncs, it approves another phone's request to be Blake
- **THEN** the approval request has only one event, whose stamp is `T+60001/0/<this phone's device ID>`: its milliseconds are the corrected time at that moment plus 1, with counter 0, not the millisecond 9 minutes later; the stamp of that roster record in the snapshot is also `T+60001/0/<this phone's device ID>`

#### Scenario: the latest stamp seen is an hour ahead

- **WHEN** Taylor's phone's clock is set to T+3,660,000, and Dinner is then added, at which point a copy of the local data is kept; after syncing, the local data is switched back to that copy, and the phone syncs until it has no events waiting to upload; when the API's time is T+240,000, Dana's request to be a new member is approved, Dana's phone joins, and the two phones each sync
- **THEN** the milliseconds of the stamps of the approval request's three events are each not later than T+240,000 by more than 300,000; on each of the two phones, Brisbane's members include Dana, Brisbane is exactly the same on the two phones, and neither has any records events not applied leave

### Requirement: SHARING-197.1 The snapshot uploaded when approving carries the records the approval writes

WHEN uploading a snapshot for the requesting phone while approving, the mobile app SHALL upload it as SYNC-114.5 to SYNC-120.1 say, with the requesting device ID as the recipient device ID; besides every record the local data keeps for this shared ledger, the snapshot's records include the records of the events of SHARING-196.2: each unit's value and stamp, and the creation stamp, are that event's, and they are not records that existed when the group became a shared ledger. So the new phone has its own roster record and the member it represents as soon as it imports the snapshot, and nothing changes when it later downloads those events (SYNC-126.1). IF uploading the snapshot reports events waiting to upload, no key, the snapshot too large, snapshots full, or failure (SYNC-115.1, SYNC-118.2, SYNC-120.1), THEN the mobile app SHALL not send the approval request (SHARING-200.2).

#### Scenario: the snapshot has the new member and two roster records

- **WHEN** Taylor's phone approves someone for the first time, and what it approves is Dana's request to be a new member
- **THEN** once the snapshot for D is decrypted, its records include the member Dana and two roster records, each unit's value and stamp the same as those of the three events in the approval request; the other records are each of Taylor's phone's original records

#### Scenario: the snapshot cannot be uploaded

- **WHEN** the zeroth chunk of the snapshot upload is refused, with the reason snapshots full
- **THEN** the API receives no approval request; "Unable to Approve" shows, with the message "Something went wrong. Try again later." (SHARING-200.2)

### Requirement: SHARING-198.1 The group key is in a box only the requesting phone can open

WHEN sending the approval request, the mobile app SHALL make `box` a box sealed like this (SHARING-8.1): the sender's private key is this phone's box private key (SHARING-136.1), and `senderKey` is its public key; the recipient's public key is the request's `boxKey`; the salt is the handover salt, that is, the key derived from the 32 bytes of the invite's secret, with the purpose `shared-expense/invite/handover/v1` and no salt given when deriving (SHARING-12.1); the context is four lines joined by newlines (`0x0A`), with no newline after the last line, encoded in UTF-8: `shared-expense/invite/handover/v1`, the invite's code, the group ID, and `epoch` written in decimal; the nonce is 24 bytes that `expo-crypto` gives, a new one each time. The box's content is the JSON object `{"keys":[{"epoch":<key epoch>,"key":"<the group key's 64 lowercase hexadecimal characters>"}]}` (`JSON.stringify`, with no extra spaces, encoded in UTF-8): one item for each group key from that snapshot's key epoch to `epoch`, in ascending order of epoch. Someone without the invite's secret cannot compute the handover salt, so when the API swaps the public key or the box, the requesting phone cannot open it.

#### Scenario: the requesting phone can open it

- **WHEN** Taylor's phone approves Dana
- **THEN** opening `box` with Dana's phone's box private key, the request's `senderKey`, the handover salt derived from S, and the context of the four lines `shared-expense/invite/handover/v1`, code A, Brisbane's group ID and `1` gives `{"keys":[{"epoch":1,"key":"<Brisbane's group key of key epoch 1>"}]}`; `senderKey` is the public key of this phone's box private key; the 2nd to the 25th byte of `box` are the 24 bytes that `expo-crypto` gave

#### Scenario: without the secret it cannot be opened

- **WHEN** it is opened with no salt, with the salt derived from S2 instead, with code B in place of the context's code, with Tokyo's group ID in place of the group ID, or with another public key in place of `senderKey`
- **THEN** in each case, it cannot be opened

### Requirement: SHARING-199.1 Syncs after the API answers that it is approved, and only then does the new member enter the local data

WHEN the API answers that it is approved, the mobile app SHALL sync this shared ledger once, downloading the events it has just sent and applying them as usual (SYNC-28.4): only then are the new member and the roster records stored in the local data; then it lists requests again (SHARING-190.2). After that, Members lists the new member, members with a phone show "Joined" (GROUPS-24.5), and the card is updated for the new members too (SHARING-109.2).

#### Scenario: after approving Dana

- **WHEN** Taylor's phone approves Dana's request to be a new member, and the API answers that it is approved
- **THEN** the members on Members, from top to bottom, are "Taylor (You)", "Casey", "Blake" and "Dana", and Dana's row has "Joined"; there is no requests section; the local data has no events waiting to upload; the API receives a new card, whose last member is Dana, whose `hasDevice` is `true`

#### Scenario: after approving Dana as Casey

- **WHEN** Taylor's phone approves Dana's request to be Casey
- **THEN** Members still has three members, and Casey's row has "Joined"; on the new card, Casey's `hasDevice` is `true`

### Requirement: SHARING-200.2 Explains why when the approval does not succeed, and the request is still there

IF the approval is not done, THEN the mobile app SHALL not change the local data because of it, keep the received request, and show an alert titled "Unable to Approve", with a message depending on the reason: when the last sync before the approval stopped at a request that got no response, or uploading the snapshot for the requesting phone or sending the approval request got no response, "Connect to the internet and try again."; when the API refuses the approval with the reason no such request, "This request has already been answered.", and it lists requests again (SHARING-190.2), which is what happens when another member has handled it, or the requesting phone has cancelled it or changed its content; with the reason member phones full, "This group is full. A shared group can have up to 20 members."; when, after the sync, this phone no longer has that request's invite—the sync brought a revocation, or the invite has expired by the corrected time—it uploads no snapshot and sends no approval, the message is "This request has already been answered.", and it lists requests again (SHARING-190.2), so it is no longer a received request: when the invite is no longer valid, the API no longer keeps its requests (SHARING-174.1); when, after the sync, this request can no longer be approved, the sentence for that reason in SHARING-194.2; in other cases—the download at the start of the last sync got a response but was not done, there are still events waiting to upload after the sync, there is no group key, the snapshot uploaded for the requesting phone is too large or snapshots are full, other refusals, and a response the phone cannot read—"Something went wrong. Try again later.". The last sync is SHARING-195.3's second sync, or the first when there is no second; its requests are the download at the start of the sync, the download of the snapshot for this phone when it has fallen behind (SYNC-164.2), the uploads of events, and the download after the upload (SYNC-160.2). It stops at a request that got no response when the last of these requests it sent got no response: when a download or the snapshot download gets no response, the sync ends there; when a batch of the upload gets no response, the sync also ends there if no earlier batch in this sync was confirmed, and if an earlier batch was confirmed, it still downloads again as SYNC-160.2 says, and when that download gets a response, this sync does not stop at a request that got no response; there are then still events waiting to upload, which falls under other cases. When the download after the upload in the last sync gets a response that is not a page (SYNC-160.2), the approval goes on as usual: this phone's cursor does not yet cover the events it has just uploaded, and when the API says it is behind, it syncs again and sends again as below. The snapshot the sync uploads at its end for another member phone (SYNC-166.1) is not for this approval: whether it gets no response, is refused, is too large, or snapshots are full, the approval goes on as usual, and no alert shows. IF the API refuses the approval with the reason behind, THEN the mobile app SHALL show no alert, sync again, check again in one transaction as SHARING-195.3 says whether it can be approved and record the cursor, and send the approval request again with the same snapshot and the same events, `cursor` being the one recorded this time; when it can no longer be approved, it does not send again, and the message is the sentence for that reason in SHARING-194.2. One approval sends again this way at most two times; when it is still behind the third time, it falls under other cases. IF the reason is no snapshot, THEN the mobile app SHALL upload a snapshot again and send again, and when it is refused again, it falls under other cases.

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

- **WHEN** Taylor's phone has one event waiting to upload, and "Approve" is tapped in Dana's menu; while the first sync downloads after its upload, 101 more changes are saved, and the second sync uploads them in two batches (SYNC-76.2): the API confirms the 100 of the earlier batch, the later batch gets no response, and the download after the upload gets a page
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

- **WHEN** Dana requests to be a new member, and "Approve" is tapped in Dana's menu; the API refuses the first approval request, with the reason behind, and Brisbane has one more event from another phone at that time
- **THEN** no alert shows; the API then receives Brisbane's download and the second approval request, whose `cursor` is 1 above the first's, and whose `snapshotId` and `events` are the same as the first's; after the API answers that it is approved, Dana is a member

#### Scenario: behind every time

- **WHEN** the API refuses the approval request every time, with the reason behind
- **THEN** the API receives three approval requests in all; afterwards "Unable to Approve" shows, with the message "Something went wrong. Try again later."

#### Scenario: uploading again when there is no snapshot

- **WHEN** the API refuses the first approval request, with the reason no snapshot
- **THEN** the API then receives every chunk of another snapshot and the second approval request, whose `snapshotId` is the new snapshot's; when it is refused again, with the reason no snapshot, "Something went wrong. Try again later." shows

#### Scenario: other cases

- **WHEN** Dana requests to be a new member, and "Approve" is tapped in Dana's menu; Brisbane has events waiting to upload that cannot be uploaded (group full, SYNC-82.1); or the API refuses the approval with the reason key epoch; or it answers 500
- **THEN** in each case, "Unable to Approve" shows, with the message "Something went wrong. Try again later."; Dana's row is still there

### Requirement: SHARING-395.1 When one of an approval's requests is refused with the reason clock, or the clock offset changes after the stamps are taken, redoes the events and the snapshot, and does not send the original body

WHEN approving a request (SHARING-195.3; a takeover request follows SHARING-322.1) takes stamps in that transaction, the mobile app SHALL record, in the same transaction, the clock offset the local data stores at that moment (SHARING-27.2): the stamps of this approval's events are taken by it. IF afterwards the request that uploads a chunk of the snapshot for the requesting phone, or the approval request or the request of the takeover API, is refused by the API with the reason clock, and the response carries the API's time, THEN the mobile app SHALL change the clock offset and store it as SHARING-27.2 says, but not send the original body again, and instead redo as below: SHARING-27.2 asks the caller for the body after storing the clock offset, and a chunk of the snapshot gives no body at that moment, so it is that requirement's "When the caller fails as it is asked for the body, sending a request fails, and the request is not sent again"; the approval request and the request of the takeover API give, at that moment, the body after the redo. The same holds when the chunk that sync's SYNC-377.1 sends again after waiting is refused this way: it is not sent again under that requirement. IF, before starting to upload a snapshot for the requesting phone, or before sending the approval request or the request of the takeover API—the times it uploads again and sends again because of behind or no snapshot count too (SHARING-200.2, SHARING-326.1)—the clock offset the local data stores is not the one recorded when the stamps were taken, THEN the mobile app SHALL not send that request, and redo as below too: the clock offset was then changed by a request that is not one of this approval's requests, such as another shared ledger's sync, listing requests, or the sync done when it is behind; this approval's requests are signed with the new clock offset and are not refused, yet stamps taken by the old clock offset may be later than the API's time by more than 10 minutes.

Redoing is: after the clock offset is stored, redo SHARING-195.3's transaction—in the same SQLite transaction, check again, by the local data at that moment, whether this request can be approved, record this phone's cursor in this shared ledger, record the clock offset at that moment, take new stamps with the corrected time at that moment for the events the approval is to write (SHARING-196.2; a takeover follows SHARING-323.1; checked first all the same), and read out the snapshot carrying these events' records (SHARING-197.1)—then upload this new snapshot for the requesting phone from the zeroth chunk, with a new snapshot ID (sync's SYNC-116.1), and no chunk of the original one is sent any more; then send the approval request or the request of the takeover API: the path and `request` are the same as the original's, and every other field is prepared by this redo: `events` is the events with the new stamps, `snapshotId` is the new snapshot's, `cursor` is the one recorded in the redo, and `epoch`, `senderKey` and `box` are prepared again as SHARING-198.1 says. For a takeover, the redone transaction also finds the phones leaving and the phones staying again (SHARING-322.1), and once the new snapshot is uploaded, it generates another new group key and seals every box again (SHARING-324.1): `remove`, `boxes`, `box` and `events` are all prepared by this time's roster and this key, and `epoch` is the key epoch at that time plus 1; the key prepared the first time and those boxes are no longer used: that key was not stored, and the request carrying it was either not sent or refused by the API. After the redo, the same snapshot, the same events, the same boxes and "when preparing the request" that SHARING-200.2 and SHARING-326.1 speak of all refer to the redone one; how many times it can send again for behind and for no snapshot is counted from beginning to end as those two requirements say, and is not counted anew because of the redo. So a phone whose clock is set ahead after the sync and before the stamps are taken does not hand the API, along with the approval, events whose stamps are later than their received times by more than 10 minutes, which no phone applies (sync's SYNC-9.1). When, in the redo, this request can no longer be approved, or this phone no longer has its invite (including when it has expired by the corrected time), it uploads no snapshot and sends no request, and follows SHARING-200.2's sentence for that reason.

One approval is redone only once, whether because of a refusal or because the clock offset changed: when, after the redo, one of this approval's requests—a chunk of the new snapshot, or the approval request or the request of the takeover API—is again refused with the reason clock, the clock offset is changed and stored all the same, and nothing is sent again or redone again; when, after the redo, at the times stated above, the clock offset is again not the one recorded in the redo, that request is not sent, and nothing is redone again; in each of the two cases the approval does not succeed, and it falls under SHARING-200.2's other cases, a takeover under SHARING-326.1. The own requests of the syncs before the approval and of the syncs done when it is behind (SHARING-195.3, SHARING-200.2) are not this approval's requests: when they are refused with the reason clock, they are corrected and sent again as SHARING-27.2 says, the sync goes on as usual (sync's SYNC-87.2), and the approval does not fail because of it. The sync before the approval comes before the stamps are taken, so when it changes the clock offset, no redo is needed; when the sync done when it is behind changes the clock offset, the approval is redone as above before the approval request or the request of the takeover API is sent again.

#### Scenario: the clock is set 12 minutes ahead after the sync and before the stamps are taken

- **WHEN** the phone's clock and the API's time are T+60,000, Taylor's phone approves someone for the first time, and what it approves is Dana's request to be a new member; after the download of the sync before the approval gets a response, the phone's clock is set to T+780,000
- **THEN** the API receives, in order: the zeroth chunk of one snapshot, with request time T+780,000, refused with the reason clock; the zeroth chunk of another snapshot, with a different snapshot ID and request time T+60,000; one approval request, whose `snapshotId` is the second snapshot's, and whose three events' stamps are, in order, `T+60000/0/<this phone's device ID>`, `T+60001/0/…` and `T+60002/0/…`. The zeroth chunk of the first snapshot is not sent again. The snapshot for D is the second one, and its records' stamps are the same as those of these three events. After Dana's phone joins and the two phones each sync, on each of the two phones Brisbane's members include Dana, Brisbane is exactly the same on the two phones, and neither has any records events not applied leave

#### Scenario: the approval request is refused with the reason clock

- **WHEN** the phone's clock and the API's time are T+60,000, Taylor's phone approves someone for the first time, and what it approves is Dana's request to be a new member; after the snapshot uploaded for D is stored and before the approval request is sent, the phone's clock is set to T+780,000
- **THEN** the API receives, in order: the zeroth chunk of the first snapshot; one approval request, whose three events' stamps are `T+60000/0/…` to `T+60000/2/…`, refused with the reason clock; the zeroth chunk of another snapshot, with a different snapshot ID; the second approval request, whose `request` is the same as the first's, whose `snapshotId` is the second snapshot's, whose `cursor` is the sequence number that snapshot covers, and whose three events' stamps are `T+60000/3/…` to `T+60000/5/…`, the requesting phone's roster record among them representing the member ID of the member record in this request. The API answers that the request is approved; the snapshot for D is the second one. After Dana's phone joins and the two phones each sync, Brisbane's members have only one Dana, and neither of the two phones has any records events not applied leave

#### Scenario: refused with the reason clock again after the redo

- **WHEN** the phone's clock and the API's time are T+60,000, Taylor's phone approves someone for the first time, and what it approves is Dana's request to be a new member; after the download of the sync before the approval gets a response, the phone's clock is set to T+780,000; after the API refuses the zeroth chunk of the first snapshot, the API's time becomes T+3,660,000
- **THEN** the API receives the zeroth chunks of two snapshots in all, with different snapshot IDs, each refused with the reason clock, and receives no approval request; the approval does not succeed: "Unable to Approve" shows, with the message "Something went wrong. Try again later." (SHARING-200.2's other cases); D is not a member phone, the request is still there, and the local data has no Dana and no events waiting to upload; the next request this phone sends has request time T+3,660,000

#### Scenario: it can no longer be approved in the redo

- **WHEN** the phone's clock and the API's time are T+60,000; after Taylor's phone approves Dana's request to be a new member and Dana's phone joins, Evan requests to be Casey, and Taylor's phone approves the request; after the download of the sync before the approval gets a response, the phone's clock is set to T+780,000; while the API has not answered the zeroth chunk of the snapshot yet, another phone uploads a roster record representing Casey, and on Taylor's phone the app comes back to the foreground and syncs
- **THEN** the API receives only the zeroth chunk of one snapshot, refused with the reason clock, and no approval request; the approval does not succeed, with the reason of the kind "Casey has already joined from another phone. This request can't be approved."; Evan's phone is not a member phone, and the request is still there

#### Scenario: in the redo, the invite has expired by the corrected time

- **WHEN** after Dana's request is listed, the API's time and the phone's clock reach 1 minute after the invite expires, and Taylor's phone approves the request; after the download of the sync before the approval gets a response, the phone's clock is set 12 minutes back, and by the corrected time at that moment the invite has not expired yet
- **THEN** the API receives only the zeroth chunk of one snapshot, refused with the reason clock, and no approval request; the approval does not succeed, of the kind "This request has already been answered." (SHARING-200.2); D is not a member phone

#### Scenario: a takeover

- **WHEN** the phone's clock and the API's time are T+60,000; Dana's phone has joined Brisbane as the new member Dana, so the roster has two entries, Taylor's phone's and D's; the new phone, another registered phone with device ID N and user ID `5c0a7e1d-3b2f-4d6a-8e9c-1f0b2a3c4d5e`, requests to take over Dana, the plaintext of its request having the `name` "Dana K.", and Taylor's phone approves the takeover; after the download of the sync before the approval gets a response, the phone's clock is set 12 minutes ahead
- **THEN** the API receives, in order: the zeroth chunk of one snapshot, refused with the reason clock; the zeroth chunk of another snapshot, with a different snapshot ID; one request of the takeover API, whose `snapshotId` is the second snapshot's, and the milliseconds of whose two events' stamps are each not later than the API's time by more than 300,000. The API answers that the takeover is done; after the new phone joins and the two phones each sync, the user ID Dana stores is the new phone's, and neither of the two phones has any records events not applied leave

#### Scenario: the chunk sent again after the wait is refused with the reason clock

- **WHEN** the phone's clock and the API's time are T+60,000, Taylor's phone approves someone for the first time, and what it approves is Dana's request to be a new member; after the download of the sync before the approval gets a response, the phone's clock is set to T+780,000; the API answers 503 to the zeroth chunk of the first snapshot
- **THEN** the phone waits 2,000 milliseconds and sends the same chunk again (sync's SYNC-377.1), with request time T+782,000, and the API refuses it with the reason clock; this chunk has no third time: the API next receives the zeroth chunk of another snapshot, with a different snapshot ID and request time T+60,000, and one approval request, whose `snapshotId` is the second snapshot's, and whose three events' stamps are `T+60000/0/…`, `T+60001/0/…` and `T+60002/0/…`. After Dana's phone joins and the two phones each sync, neither of the two phones has any records events not applied leave

#### Scenario: the request of the takeover API is refused with the reason clock

- **WHEN** the phone's clock and the API's time are T+60,000; Dana's phone has joined Brisbane as the new member Dana, so the roster has two entries, Taylor's phone's and D's; the new phone, another registered phone with device ID N and user ID `5c0a7e1d-3b2f-4d6a-8e9c-1f0b2a3c4d5e`, requests to take over Dana, the plaintext of its request having the `name` "Dana K.", and Taylor's phone approves the takeover; after the snapshot uploaded for the new phone is stored and before the request of the takeover API is sent, the phone's clock is set 12 minutes ahead
- **THEN** the API receives, in order: the zeroth chunk of the first snapshot; one request of the takeover API, refused with the reason clock; the zeroth chunk of another snapshot, with a different snapshot ID; the second request of the takeover API, whose `request` is the same as the first's, whose `snapshotId` is the second snapshot's, whose `epoch` is 2, whose `remove` is Dana's old phone, and whose `boxes` has only the one for Taylor's phone. In the second request, the boxes for Taylor's phone and for the new phone hold the same key, which is not the same as the first request's; its two events can be decrypted with this key, and their stamps, each with milliseconds T+60,000 and this phone's device ID, are each later than both stamps of the first request's events. The API answers that the takeover is done; the group key of epoch 2 that Taylor's phone stores is the second key. After the new phone joins and the two phones each sync, the user ID Dana stores is the new phone's, and neither of the two phones has any records events not applied leave

#### Scenario: one more phone staying when the takeover is redone

- **WHEN** the phone's clock and the API's time are T+60,000; Dana's phone has joined Brisbane as the new member Dana, so the roster has two entries, Taylor's phone's and D's; Evan's phone has requested to be Casey; the new phone, another registered phone with device ID N and user ID `5c0a7e1d-3b2f-4d6a-8e9c-1f0b2a3c4d5e`, requests to take over Dana, the plaintext of its request having the `name` "Dana K.", and Taylor's phone approves the takeover; after the snapshot uploaded for the new phone is stored and before the request of the takeover API is sent, Dana's phone has approved Evan's phone to represent Casey, Taylor's phone has synced it, and then the clock is set 12 minutes ahead
- **THEN** the first request of the takeover API has in `boxes` only the one for Taylor's phone, and it is refused with the reason clock; the second request of the takeover API has in `boxes` the ones for Taylor's phone and for Evan's phone, and its `remove` is Dana's old phone; Evan's phone can open the box for it, which holds the second request's key. The API answers that the takeover is done

#### Scenario: after the stamps are taken and before the snapshot is uploaded, another request changes the clock offset

- **WHEN** the phone's clock and the API's time are T+60,000, Taylor's phone approves someone for the first time, and what it approves is Dana's request to be a new member; after the download of the sync before the approval gets a response, the phone's clock is set to T+780,000; after Taylor's phone takes the stamps and before it sends the zeroth chunk of the first snapshot, another request of this phone that is not one of this approval's requests is refused with the reason clock, and the clock offset is changed to -720,000
- **THEN** none of this approval's requests is refused; the API receives only the zeroth chunk of one snapshot and one approval request, each with request time T+60,000, whose three events' stamps are `T+60000/0/…`, `T+60001/0/…` and `T+60002/0/…`, and the stamps of the records of the snapshot for D are the same as theirs. After Dana's phone joins and the two phones each sync, neither of the two phones has any records events not applied leave

#### Scenario: after the snapshot is stored and before the approval is sent, another request changes the clock offset

- **WHEN** the phone's clock and the API's time are T+60,000, Taylor's phone approves someone for the first time, and what it approves is Dana's request to be a new member; after the snapshot uploaded for D is stored and before the approval request is sent, the phone's clock is set to T+780,000, another request of this phone that is not one of this approval's requests is refused with the reason clock, and the clock offset is changed to -720,000
- **THEN** the API receives, in order: the zeroth chunk of the first snapshot; the zeroth chunk of another snapshot, with a different snapshot ID; one approval request, whose `snapshotId` is the second snapshot's, and whose three events' stamps are `T+60000/3/…` to `T+60000/5/…`. The approval request carrying the first time's events is not sent; none of this approval's requests is refused. The API answers that the request is approved, and the snapshot for D is the second one

#### Scenario: the clock offset changes again after the redo

- **WHEN** the phone's clock and the API's time are T+60,000, Taylor's phone approves someone for the first time, and what it approves is Dana's request to be a new member; after the snapshot uploaded for D is stored and before the approval request is sent, the phone's clock is set to T+780,000, another request of this phone that is not one of this approval's requests is refused with the reason clock, and the clock offset is changed to -720,000; after the second snapshot is stored and before the approval request is sent, the phone's clock is set back to T+60,000, another request of this phone that is not one of this approval's requests is again refused with the reason clock, and the clock offset is changed back to 0
- **THEN** the API receives the zeroth chunks of two snapshots in all, and no approval request; the approval does not succeed: "Unable to Approve" shows, with the message "Something went wrong. Try again later." (SHARING-200.2's other cases); D is not a member phone, the request is still there, and the local data has no Dana and no events waiting to upload

#### Scenario: the sync done when it is behind is refused with the reason clock

- **WHEN** the phone's clock and the API's time are T+60,000, Taylor's phone approves someone for the first time, and what it approves is Dana's request to be a new member; the API refuses the first approval request, with the reason behind; at that moment the phone's clock is set to T+780,000
- **THEN** the download of the following sync is refused with the reason clock, and is sent again after the correction, and the sync succeeds; no alert shows; the API next receives the zeroth chunk of another snapshot, with a different snapshot ID, and the second approval request, whose `snapshotId` is the second snapshot's, whose three events' stamps are newly taken, `T+60000/3/…` to `T+60000/5/…`, each later than the first request's `T+60000/0/…` to `T+60000/2/…`, and whose `cursor` is the one recorded in the redo, the sequence number the second snapshot covers. The API answers that the request is approved, and the snapshot for D is the second one

#### Scenario: the sync before the approval is refused with the reason clock

- **WHEN** the phone's clock and the API's time are T+60,000; after the phone's clock is set to T+780,000, Taylor's phone approves someone for the first time, and what it approves is Dana's request to be a new member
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

- **WHEN** "Decline" is tapped in Dana's menu, and the API answers 500 to the rejection request
- **THEN** "Unable to Decline" shows, with the message "Something went wrong. Try again later."; Dana's row is still there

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

- **WHEN** "Approve" is tapped in Dana's menu; while the API has not answered the approval request yet, Members is closed; afterwards the API answers that the request is approved, or answers 500
- **THEN** in neither of the two cases does an alert show; when it is approved, Members opened again has Dana, and Dana's row has "Joined"; when it answers 500, Members opened again still has Dana's row in the requests section

### Requirement: SHARING-203.1 The request's content and the group key leave the phone only as ciphertext

The mobile app SHALL not put the request's name, the chosen member's member ID, the request's user ID and box public key, the new member's member ID, the group key, the invite's secret, the request key or the handover salt in plaintext into any request: none of them is in the URL, the signed fields or the body, whether as raw bytes, hexadecimal or Base64.

#### Scenario: listing, approving and rejecting

- **WHEN** Dana requests to be a new member, with the name "Dana K."; Taylor's phone lists requests and approves Dana; another phone requests to be Casey, and Taylor's phone rejects it
- **THEN** none of "Dana K.", Dana's user ID and box public key, Casey's member ID, the new member's member ID, Brisbane's group key, S, the request key and the handover salt can be found in any request the API receives

### Requirement: SHARING-204.1 The approval request and the request that asks for the result are given up after 60 seconds without a response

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

WHEN the app opens (sync: launching, or coming back from the background to the foreground), the mobile app SHALL ask for the result once for each request in the local data that is not sent, waiting for approval, must choose again, or approved but not yet fully joined; going back to how the app is after loading when an import finishes (backup's BACKUP-14.1) does not count as the app opening, and importing connects to no server (BACKUP-11.4), so the requests an export file brings are asked about only when the app next opens; WHEN Join Group opens for one such request (from the link, SHARING-131.2; or from the request card, GROUPS-108.2), or the user taps "Try Again" on a request approved but not yet fully joined (SHARING-221.1), the result SHALL be asked for once for that request. Asking for the result is sending the request that asks for the result (SHARING-183.1), with that request's code in the path; it neither sends the request again nor cancels it. It does not ask at these times: this phone's authorization has lapsed (SHARING-29.1); the app was built without the API's URL; that request is being sent or being cancelled (SHARING-134.2, SHARING-142.1); that request is already asking for the result or joining is in progress, in which case what it waits for is the result of that same asking. A request that is rejected or whose invite is no longer valid is not asked about. While there is no result yet, Join Group and the request card show the same as before asking.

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

- **WHEN** the phone has Brisbane's request, under code A, and Tokyo's request, under code B, each sent and waiting for approval, and the app is relaunched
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

WHEN the API answers `{"state":"waiting"}`, the mobile app SHALL record an unsent request as waiting for approval: the API has already accepted it; and read the invite once (the same request as SHARING-124.1's), to see by the card whether this request still fits (SHARING-212.2). When reading the invite gets no response, is refused, gets a response the phone cannot read, or the card cannot be decrypted, the request does not change. The same holds when reading the invite is refused with the reason no such invite: it does not close out the request under SHARING-214.1: a member may have approved it between these two requests and then revoked the invite, in which case the API keeps its handover, and the next time the phone asks for the result, it gets the answer that it is approved (SHARING-183.1); when the invite really is no longer valid and the request was not approved, only the next time it asks for the result does it get no such invite. WHEN the API answers `{"state":"none"}`, a request waiting for approval or one that must choose again has been rejected (SHARING-213.1); an unsent request does not change: the API has not received it, and the mobile app does not send it again either (SHARING-139.2).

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

- **WHEN** the sent request chose Casey; afterwards Casey's `hasDevice` on the card becomes `true`; the app is relaunched, and the API answers `{"state":"waiting"}`; the request card is tapped; then, on the form for choosing again, "Blake" is tapped, and then "Send Request"
- **THEN** the API receives the request that sends a request, with the same path as the original; once it is decrypted, the chosen member is Blake's member ID; Join Group shows "Waiting for Approval"

#### Scenario: the new member's name taken

- **WHEN** the sent request is to be a new member, with the name "Dana"; afterwards the card has one more member without a phone, "dana"; the app is relaunched, the API answers `{"state":"waiting"}`, and that request is opened
- **THEN** Join Group shows the form for choosing again, and the one chosen is the "dana" row (SHARING-126.1)

#### Scenario: the group is full

- **WHEN** the sent request is to be a new member; afterwards the card has 20 members, two of whom have no phone; the app is relaunched, the API answers `{"state":"waiting"}`, and that request is opened
- **THEN** the form has no "New Member", and below the members is "A shared group can have up to 20 members. You can join as one of the members above." (SHARING-129.2)

#### Scenario: no card after a relaunch

- **WHEN** the sent request chose Casey; afterwards Casey's `hasDevice` on the card becomes `true`; the app is relaunched, and the API answers `{"state":"waiting"}`, so the request must choose again; the phone has no network, the app is relaunched, and the request card is tapped; afterwards there is a network, and "Try Again" is tapped
- **THEN** first Join Group's content is only "Connect to the internet to join this group." and "Try Again", and the request card is still "Choose again"; after the tap, it is the form for choosing again, with "Choose again. Your earlier choice is no longer available." at the top

#### Scenario: cannot be sent after choosing again

- **WHEN** the sent request chose Casey, and now must choose again; "Blake" is tapped on the form, the phone has no network, and "Send Request" is tapped; afterwards there is a network, and "Try Again" is tapped
- **THEN** first Join Group has, from top to bottom, "Your request hasn't been sent.", "Connect to the internet and try again.", "Try Again" and "Cancel Request", the request card is still "Choose again", and the member the request in the local data chose is still Casey; after the tap, the request the API receives chose Blake, Join Group shows "Waiting for Approval", and the member the request in the local data chose is Blake

#### Scenario: fitting again

- **WHEN** the sent request chose Casey; afterwards Casey's `hasDevice` on the card becomes `true`; the app is relaunched, and the API answers `{"state":"waiting"}`, so the request must choose again; afterwards Casey's `hasDevice` on the card is `false` again, the app is relaunched, and the API answers `{"state":"waiting"}`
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

- **WHEN** after sending the request, a member rejects it; the app is relaunched, and the API answers `{"state":"none"}`; the request card is tapped, and then "OK"
- **THEN** first Join Group has, from top to bottom, "Request Declined", "Brisbane", "A member of this group declined your request." and "OK"; after the tap, Join Group closes, the Groups root screen has no request card, and the local data has no request; the API has received no further request

#### Scenario: learning it while Join Group is open

- **WHEN** while Join Group shows "Waiting for Approval", the answer to asking for the result is `{"state":"none"}`
- **THEN** Join Group changes to "Request Declined", "Brisbane", "A member of this group declined your request." and "OK", with no "Cancel Request"

#### Scenario: opening the link again

- **WHEN** while the request card is "Request declined", Brisbane's link is opened
- **THEN** Join Group reads the invite, and shows Brisbane's form

### Requirement: SHARING-214.1 Explains when the invite is no longer valid, and leaves none of the group's data

WHEN the request that asks for the result is refused, with the reason no such invite, the mobile app SHALL keep only the group name, as for a rejected request (SHARING-213.1), and record the request as one whose invite is no longer valid: this invite has expired or been revoked, and the API does not say which. While Join Group is showing this request, or when it is opened for it, its content is, from top to bottom, "Invite No Longer Valid", the group name, "This invite has expired or was turned off. Ask a member for a new link.", and "OK"; tapping "OK" deletes the request and closes Join Group. The same holds for an unsent request. Only a refusal of the request that asks for the result carrying this reason counts: a 404 that carries no reason is a response the phone cannot read (SHARING-215.1), and the reading of the invite after asking for the result being refused does not count either (SHARING-211.1).

#### Scenario: the invite revoked

- **WHEN** after sending the request, the invite is revoked; the app is relaunched, and the API refuses the request that asks for the result, with the reason no such invite
- **THEN** the request card is "Brisbane" and "Invite no longer valid"; after it is tapped, Join Group has, from top to bottom, "Invite No Longer Valid", "Brisbane", "This invite has expired or was turned off. Ask a member for a new link." and "OK"; S cannot be found in the local data's files

#### Scenario: after it is seen

- **WHEN** after sending the request, the invite is revoked; the app is relaunched, and the API refuses the request that asks for the result, with the reason no such invite; the request card is tapped, and then "OK"
- **THEN** Join Group closes, there is no request card, and the local data has no request

#### Scenario: an unsent request

- **WHEN** "Send Request" was tapped with no network; afterwards the invite expires, and once there is a network, that request is opened
- **THEN** Join Group has, from top to bottom, "Invite No Longer Valid", "Brisbane", "This invite has expired or was turned off. Ask a member for a new link." and "OK"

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

- **WHEN** the API answers that the request is approved, but `senderKey` is another public key; or `groupId` is another group's; or `epoch` is 2; or the box was sealed by someone else with the salt of another secret; or one bit of the box has been altered
- **THEN** in each case, the secure store has no group key, and the API has received no request that asks whether there is a snapshot; Join Group shows "Approved", "Brisbane", "Something went wrong. Try again later." and "Try Again"

#### Scenario: wrong content in the box

- **WHEN** a member approves Dana's request, and Dana's phone opens that request; the box can be opened, and its content is `{}`, `{"keys":[]}`, `{"keys":[{"epoch":1,"key":"abc"}]}`, or `{"keys":[{"epoch":2,"key":"<64 hexadecimal characters>"},{"epoch":1,"key":"<64 hexadecimal characters>"}]}`
- **THEN** in each case, the secure store has no group key, and the API has received no request that asks whether there is a snapshot; Join Group shows "Approved", "Brisbane", "Something went wrong. Try again later." and "Try Again"

#### Scenario: an unsupported format version

- **WHEN** a member approves Dana's request, and the box's first byte is `0x02`; Dana's phone opens that request
- **THEN** Join Group shows "Approved", "Brisbane" and "Update the app to finish joining this group."

### Requirement: SHARING-217.2 First stores the group keys from the box, then imports the snapshot

WHEN the box is opened, the mobile app SHALL write each group key in it to the entry in the secure store named `group-key.<group ID>.<key epoch>` (SYNC-66.1), with the same settings as in SHARING-93.1, then import the snapshot for that group (SYNC-121.1 to SYNC-128.3, SYNC-477.1, SYNC-478.1, SHARING-218.1, SHARING-219.2). At this point that group is not yet a shared ledger on this phone, so the keys are not stored under SYNC-94.1: the import makes it a shared ledger, and this phone's key epoch in it is the snapshot's (SYNC-124.2). A key is verified before this phone decrypts any event with it: it comes from a box that can be opened, and it can decrypt that snapshot; when the snapshot cannot be decrypted (SYNC-123.1), the group does not become a shared ledger, and this phone does not download its events. IF the keys cannot be saved to the secure store, THEN the mobile app SHALL not import, and joining is not done, with the reason that something went wrong. IF the local data already has a group whose group ID is the response's `groupId`, and it is not the copy this request records (SHARING-226.4)—it is a shared ledger this phone is still in, or a read-only copy the request does not record, or a group the request does not record that is not a shared ledger—THEN the mobile app SHALL store no key and not ask whether that group has a snapshot, and joining is not done, with the reason that something went wrong, and that group and its group keys in the secure store are all the same as before: even with the invite's secret, whoever sealed the box cannot swap the keys of a shared ledger this phone is already in, nor the copy the user did not agree to have replaced when sending the request. When it is the group the request records, and is still a read-only copy or not a shared ledger, the keys are stored as usual, and the import replaces it (SHARING-289.6); when the group the request records is by then a shared ledger this phone is in, nothing is stored, as for any other shared ledger.

#### Scenario: the key in the secure store

- **WHEN** a member approves Dana's request, and Dana's phone has fully joined; afterwards it adds an expense in Brisbane and syncs
- **THEN** the secure store has `group-key.<Brisbane's group ID>.1`, whose value is the 64 lowercase hexadecimal characters of Brisbane's group key, stored with `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`; the key epoch of the upload request is 1, and the other members' phones can decrypt that event

#### Scenario: the snapshot cannot be decrypted

- **WHEN** the box can be opened, but the key in it is not the one that encrypted that snapshot
- **THEN** this phone has no group Brisbane, and has not downloaded Brisbane's events; Join Group shows "Approved", "Brisbane", "Something went wrong. Try again later." and "Try Again"

#### Scenario: cannot be saved to the secure store

- **WHEN** the box is opened, but at that moment the secure store cannot be written to; after it recovers, "Try Again" is tapped
- **THEN** first the API has received no request that asks whether there is a snapshot, and Join Group shows "Something went wrong. Try again later." and "Try Again"; after the tap, the phone has fully joined

#### Scenario: the approval refers to a shared ledger this phone is still in

- **WHEN** Dana's phone has created an invite for its own group Tokyo, Tokyo is a shared ledger, and the secure store has its group key of key epoch 1; it requests to join Brisbane, and when it learns of the approval, the response's `groupId` is Tokyo's group ID, and the box can be opened, holding another key
- **THEN** Tokyo's group key of key epoch 1 in the secure store is the same as before, and there is no other group key; the API has received no request that asks whether there is a snapshot; Join Group shows "Approved", "Brisbane", "Something went wrong. Try again later." and "Try Again"

#### Scenario: the request records a copy, and the approval refers to another group

- **WHEN** Dana's phone has its own copy of Brisbane, which the request records; it also has a group Tokyo that it created itself and that is not a shared ledger; when it learns of the approval, the response's `groupId` is Tokyo's group ID, and the box can be opened
- **THEN** the secure store has no group key, and the API has received no request that asks whether there is a snapshot; Join Group shows "Approved", "Brisbane", "Something went wrong. Try again later." and "Try Again"; its own copy of Brisbane and Tokyo are each the same as before

#### Scenario: the approval refers to a group the request does not record

- **WHEN** Dana's phone requests to join Brisbane, and the request records no copy; it also has a group Tokyo that it created itself and that is not a shared ledger; when it learns of the approval, the response's `groupId` is Tokyo's group ID, and the box can be opened
- **THEN** the secure store has no group key, and the API has received no request that asks whether there is a snapshot; Join Group shows "Approved", "Brisbane", "Something went wrong. Try again later." and "Try Again"; Tokyo is the same as before

### Requirement: SHARING-218.1 Confirms the snapshot's roster before importing

WHEN a snapshot downloaded while joining is judged one that can be imported (SYNC-98.9), the mobile app SHALL confirm its roster records before importing it (SYNC-250.2): it has the record of the approving phone, that is, the one whose ID is the response's `deviceId`, and its box public key is the `senderKey` used to open the box; it has this phone's own record, whose user ID is your user ID, whose box public key is this phone's, and whose member it represents is a member in the snapshot whose two units have arrived and who is not removed from the group. IF any one of these does not hold, THEN the mobile app SHALL not import, and write nothing to the local data, and joining is not done, with the reason that something went wrong.

#### Scenario: the roster matches

- **WHEN** a member approves Dana's request as SHARING-195.3 to SHARING-198.1 say, and Dana's phone opens that request
- **THEN** the phone has fully joined

#### Scenario: the roster does not match

- **WHEN** the snapshot has no roster record of the approving phone; or that record's box public key is not `senderKey`; or there is no roster record of D; or the user ID of D's record is not this phone's; or the member it represents is not in the snapshot, or is removed from the group
- **THEN** in each case, this phone has no group Brisbane, and the local data is unchanged except for the request's state; Join Group shows "Approved", "Brisbane", "Something went wrong. Try again later." and "Try Again"

### Requirement: SHARING-219.2 Deletes the request when importing the snapshot, and you are the chosen member

WHEN importing the snapshot while joining, the mobile app SHALL delete that request from the local data in the same SQLite transaction as the import, so that when either cannot be saved, neither is kept. After the import, that group is a shared ledger on this phone (SYNC-125.4), and your member in the group is the one this phone represents in the roster (SYNC-251.2, GROUPS-9.1): the member the request chose, the member newly added for this request, or the former member the approving member added back for this request (SHARING-288.1), named as in the snapshot, and your name does not change. When this phone has a copy of that group, the import first replaces it (SHARING-289.6). Next, this shared ledger SHALL be synced (SYNC-68.4), and afterwards it is synced as any other shared ledger.

#### Scenario: as a new member

- **WHEN** a member approves Dana's request to be a new member, and Dana's phone relaunches the app
- **THEN** the Groups root screen has "Open Brisbane", and no request card; Brisbane's Members has, from top to bottom, Taylor, Casey, Blake and "Dana (You)", and Taylor's row has "Joined"; the local data has no request; the API receives a download of Brisbane whose cursor is the sequence number the snapshot covers

#### Scenario: a member chosen

- **WHEN** a member approves the request whose name is "Dana" and that chose Casey
- **THEN** Members has "Casey (You)", and no member named Dana; the name field in Settings is still "Dana"

#### Scenario: cannot be saved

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

WHILE a request on the phone is approved but not yet fully joined, the mobile app SHALL store this state in the local data, still there after a relaunch, and have Join Group show for it: while joining is in progress, from top to bottom, "Approved", the group name and "Finishing up…"; when joining is not done, "Approved", the group name, a sentence giving the reason, and a button with the role button and the accessibility label "Try Again", which is absent when the app needs to be updated. The reason: when a request that asks whether there is a snapshot, downloads the snapshot or asks for the result gets no response, "Connect to the internet to finish joining."; when the snapshot or the box has a format version unsupported by this phone (SYNC-123.1, SHARING-216.1), "Update the app to finish joining this group."; in other cases—the API says there is no snapshot, the snapshot cannot be used (SYNC-123.1, SYNC-128.3, SYNC-477.1, SYNC-478.1, SHARING-218.1), the box cannot be opened, or the key or the data cannot be saved—"Something went wrong. Try again later.". A request of this kind has no "Cancel Request": this phone is already a member phone. When joining is not done, this phone has no data of that group; tapping "Try Again" and the app opening ask for the result again and join again (SHARING-210.2).

#### Scenario: joining in progress

- **WHEN** a member has approved; Dana's phone opens that request, and the API has not yet answered the request that downloads the snapshot
- **THEN** Join Group has, from top to bottom, "Approved", "Brisbane" and "Finishing up…", with no "Cancel Request"

#### Scenario: no network partway through the download

- **WHEN** a member has approved; Dana's phone opens that request, and one request that downloads the snapshot gets no response; afterwards there is a network, and "Try Again" is tapped
- **THEN** first, Join Group has, from top to bottom, "Approved", "Brisbane", "Connect to the internet to finish joining." and "Try Again", the request card is "Brisbane" and "Approved", and this phone has no group Brisbane; once it is tapped, the API receives the request that asks for the result, and the phone has fully joined

#### Scenario: after a relaunch

- **WHEN** joining is not done, the phone has no network, and the app is relaunched
- **THEN** the request card is still "Brisbane" and "Approved"

#### Scenario: no snapshot

- **WHEN** the API answers that the request is approved, but, when asked whether there is a snapshot, says there is no snapshot
- **THEN** Join Group shows "Approved", "Brisbane", "Something went wrong. Try again later." and "Try Again"

#### Scenario: the app needs to be updated

- **WHEN** a member has approved, and the snapshot's format version is one unsupported by this phone; Dana's phone opens that request
- **THEN** Join Group shows "Approved", "Brisbane" and "Update the app to finish joining this group.", with no "Try Again"

### Requirement: SHARING-222.1 The API says this phone is already a member

IF asking for the result is refused, with the reason already a member, THEN the mobile app SHALL delete that request from the local data, without asking whether that group has a snapshot; when Join Group is showing it, Join Group's content is only "This phone is already in this group.". This phone is a member phone, yet the API has no handover for it: for example, after it joined, the local data went back to its state before joining (SYNC-92.3).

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
- **THEN** Join Group changes to "Waiting for Approval", "Brisbane", "A member of this group has to approve your request. You can keep using the app while you wait." and "Cancel Request"

### Requirement: SHARING-226.4 Confirming before sending a request when the phone has a copy of this group

WHILE Join Group shows an invite's form, and this phone has a copy of this group, the mobile app SHALL show the form as usual (SHARING-125.2). A copy of this group is a group on this phone where one member on the card has the member ID of one of its members or former members, and it is of two kinds: a read-only copy (sync); and this phone's own copy, that is, a group that is not a shared ledger, such as one from importing an export file made before that group became a shared ledger (backup). WHEN the user taps "Send Request" on the form, and the tap is not blocked by SHARING-127.1 or SHARING-128.1, and this phone's authorization has not lapsed (a phone whose authorization has lapsed first gets a new device identity as SHARING-321.1 says, and only then gets here), the mobile app SHALL, in the two cases below, first show an alert, store no request, and make no network request. When the copy is this phone's own copy: the title "Replace Your Copy?", and the message "This phone has its own copy of <group name>. If your request is approved, the group's version replaces it, and anything changed only in your copy will be lost. To keep it, export your data first.", the group name being the one on the form. When the copy is a read-only copy and has changes that will be lost, that is, it has events waiting to upload that will be lost, or has expenses with a split not yet sent (sync's SYNC-437.3: the split this phone stores for it differs from the one the money unit in its record carries, expenses in the trash included): the title "Replace This Copy?", and the message "If your request is approved, the group's version replaces the read-only copy on this phone.", a space, and then "1 change made on this phone was never sent to the group and will be lost." when there is one, and otherwise "<count> changes made on this phone were never sent to the group and will be lost.". The count is the count of this copy's events waiting to upload that will be lost, that is, its events waiting to upload minus those of repayments never sent, plus the count of expenses with a split not yet sent. A repayment never sent is a repayment for which every event this phone wrote is still among the events waiting to upload, and every unit the local data records for it was written by those events, with no unit coming from a received event, a snapshot or the moment the group became a shared ledger (sync's SYNC-420.1): one recorded and not yet sent (SYNC-421.1), and one whose record is still missing units and that has only this phone's unsent changes (SYNC-427.3), which does not necessarily have a first event. The events waiting to upload that point at it—the one recording it, and those editing, deleting and restoring it (SYNC-422.1, SYNC-423.1)—are not counted, because once the request is approved this repayment is kept whole and sent later (ledger's LEDGER-354.4); events waiting to upload that point at other repayments are counted as usual, since those changes will be gone; the events waiting to upload of other records are all counted. The count on the read-only copy's banner does not subtract them (groups' GROUPS-155.5). A split not yet sent is only on this phone: a read-only copy does not sync, so no event is written for it either (SYNC-437.3), and when the copy is replaced it is gone (SHARING-289.6). In each case the buttons are "Cancel" and "Send Request". Only when "Send Request" is tapped does it store the request and send it as SHARING-134.2 says; tapping "Cancel" closes the alert, with the form, the name field and the chosen row all unchanged, and so does pressing the back button or tapping outside the alert on Android. When a read-only copy has no changes that will be lost, it does not ask, and goes straight on as SHARING-134.2 says: everything it has is either in the group already or still kept after the request is approved. Whether it asked or not, the stored request records this copy's group ID, still recorded after the app is relaunched: when the request is approved, only this copy can be replaced (SHARING-217.2, SHARING-289.6). For this phone's own copy it asks every time, and writes no count: when the request is sent, there is no group's version yet, and the mobile app does not know which things only this copy has. Tapping "Try Again" for an unsent request (SHARING-139.2), and tapping "Send Request" again for a request that must choose again (SHARING-212.2), do not ask again. The copy is replaced only at the moment the request is approved and the snapshot is imported (SHARING-289.6), and until then it does not change. When the member on the card is a member or former member of a shared ledger on this phone that is not a read-only copy, it opens that group as SHARING-130.2 says.

#### Scenario: this phone's own copy

- **WHEN** this phone has a group Brisbane that is not a shared ledger, whose member Taylor's member ID is the member ID of Taylor on the card; Brisbane's link is opened, "Blake" is tapped, and then "Send Request"
- **THEN** Join Group first shows Brisbane's form; once it is tapped, "Replace Your Copy?" shows, with the message "This phone has its own copy of Brisbane. If your request is approved, the group's version replaces it, and anything changed only in your copy will be lost. To keep it, export your data first.", and the buttons "Cancel" and "Send Request"; the API receives only the request that reads the invite, and the local data has no request

#### Scenario: tapping Send Request

- **WHEN** this phone has a group Brisbane that is not a shared ledger, whose member Taylor's member ID is the member ID of Taylor on the card; Brisbane's link is opened, "Blake" is tapped, and then "Send Request"; in the "Replace Your Copy?" alert, "Send Request" is tapped
- **THEN** the API receives the request that sends a request, and Join Group shows "Waiting for Approval"; Brisbane on this phone is exactly as it was before

#### Scenario: tapping Cancel

- **WHEN** this phone has a group Brisbane that is not a shared ledger, whose member Taylor's member ID is the member ID of Taylor on the card; Brisbane's link is opened, "Blake" is tapped, and then "Send Request"; in the "Replace Your Copy?" alert, "Cancel" is tapped
- **THEN** Join Group is still the form, with "Blake" still chosen; the API receives no further requests, and the local data has no request

#### Scenario: only a former member matches

- **WHEN** this phone has a group Brisbane that is not a shared ledger, and has removed Blake from it; only Blake's member ID on the card is one on this phone; Brisbane's link is opened, and "Send Request" is tapped
- **THEN** "Replace Your Copy?" shows, with the message "This phone has its own copy of Brisbane. If your request is approved, the group's version replaces it, and anything changed only in your copy will be lost. To keep it, export your data first.", and the buttons "Cancel" and "Send Request"

#### Scenario: the read-only copy has changes not sent

- **WHEN** Brisbane is a read-only copy on this phone, with one event waiting to upload, the event adding the member Dana; or with three, the events adding the members Dana, Evan and Finn; the link of Brisbane's new invite is opened, and "Send Request" is tapped
- **THEN** "Replace This Copy?" shows, with the message "If your request is approved, the group's version replaces the read-only copy on this phone. 1 change made on this phone was never sent to the group and will be lost." and "If your request is approved, the group's version replaces the read-only copy on this phone. 3 changes made on this phone were never sent to the group and will be lost." respectively

#### Scenario: the read-only copy has a split not yet sent

- **WHEN** the read-only copy Brisbane has no events waiting to upload, this phone stores a By amount split for its Dinner, and the money unit in Dinner's record carries no split; or it also has one event waiting to upload, the event adding the member Dana; the link of Brisbane's new invite is opened, and "Send Request" is tapped
- **THEN** "Replace This Copy?" shows, with the message "If your request is approved, the group's version replaces the read-only copy on this phone. 1 change made on this phone was never sent to the group and will be lost." and "If your request is approved, the group's version replaces the read-only copy on this phone. 2 changes made on this phone were never sent to the group and will be lost." respectively; the API receives no request that sends a request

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

- **WHEN** the read-only copy Brisbane has three events waiting to upload: the first event of a repayment never sent, the event adding the member Evan, and the event editing the amount of a repayment already sent; the link of Brisbane's new invite is opened, and "Send Request" is tapped
- **THEN** "Replace This Copy?" shows, with the message "If your request is approved, the group's version replaces the read-only copy on this phone. 2 changes made on this phone were never sent to the group and will be lost."

### Requirement: SHARING-229.1 (manual) Two real phones: requesting, approving, joining

WHEN a real phone requests to join with an invite link, and a member on another real phone approves, the mobile app SHALL give the new phone all of that group's data, and what each of the two phones records afterwards appears on the other phone too.

#### Scenario: iPhone and Android each as the new phone once

- **WHEN** on two phones with builds installed that connect to the same environment: one taps "Invite with Link" for a group with a few expenses and shares the link; the other taps the link and sends a request; the first opens Members and taps "Approve" in the request's menu; the second switches the app to the background and back; afterwards each of the two adds an expense, and each opens the app again. Separately, this is done again, with the first tapping "Decline" instead
- **THEN** in the run with approval: the Groups root screen of the second shows that group, with the same expenses as the first's, its own row on Members has "(You)", the new member's row on the first's Members has "Joined", and the expense each added is on the other phone too. In the run with rejection: the second's request card shows "Request declined", tapping it shows "Request Declined", the group name, "A member of this group declined your request." and "OK", and once "OK" is tapped the request card disappears, and the phone has no such group

### Requirement: SHARING-250.1 A member phone removes other member phones, rotating the key at the same time

WHEN a member phone sends a key rotation request, and it is not refused by SHARING-251.1 to SHARING-253.1, SHARING-261.1 and SHARING-262.1, the API SHALL do all of these in the same transaction, never only some of them: make each phone `remove` lists no longer a member phone of this group, no longer keeping its progress in this group, whether it is waiting for a snapshot (SYNC-162.1), the snapshot for it, the key boxes for it and its handover (SHARING-173.2), and not listing it among the member phones that need a snapshot in the pages returned later; change the group's current key epoch to `epoch`, the group no longer needing a key rotation; store a key box for each item of `boxes`, that is, the recipient device ID, `epoch`, the request's `senderKey` and that box; store the events the request carries as an upload stores them (SYNC-50.1, SYNC-51.1), the uploading device being this member phone, the key epoch being `epoch`, and the received time being the API's time at that moment. It answers that the key is rotated, the response carrying `epoch` and the sequence number of each event in the request. Every member phone of the group can send it, including one that joined by being approved, wherever its own progress is: it need not catch up with the group's latest sequence number. The API does not revoke the group's invite, nor touch its requests: invites are revoked by the phones (SHARING-284.1).

#### Scenario: removing Dana

- **WHEN** Taylor's phone removes Dana at T+1,000
- **THEN** the API answers 200, and the response is `{"epoch":2,"events":[{"id":"<E's event ID>","sequence":1}]}`; Brisbane's member phones are Taylor's phone and Casey's phone, and its key epoch is 2

#### Scenario: the event is stored under the new key epoch

- **WHEN** after Taylor's phone removes Dana at T+1,000, Casey's phone downloads Brisbane's events from cursor 0
- **THEN** it gets E: its sequence number is 1, its uploading device ID is Taylor's phone's, its key epoch is 2, and its received time is T+1,000

#### Scenario: later uploads must use the new key epoch

- **WHEN** after Taylor's phone removes Dana, E being stored with sequence number 1, Taylor's phone uploads a new event under key epoch 1, and then uploads it under key epoch 2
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

- **WHEN** after Taylor's phone has prepared the request that removes Dana, Casey's phone approves another phone's request; Taylor's phone sends that request
- **THEN** it is refused, with the reason different member phones, and the response's `devices` has four device IDs, the newly joined one among them

#### Scenario: a phone leaves after the request is prepared

- **WHEN** after Taylor's phone has prepared the request that removes Dana, Casey's phone leaves; Taylor's phone sends that request; then sends it again with `boxes` changed to only BT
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

WHEN the phone that leaves is the group's last member phone, the API SHALL delete this group in the same transaction: the group, its events, snapshots, key boxes, invites' cards, requests and handovers are no longer kept; the codes of its invites are still codes the API has seen (SHARING-80.1). After that, this group ID is the same as one that was never created: a download is refused, with the reason not a member; the request that creates the group (SYNC-45.3) creates a new group, whose key epoch is 1 and which has no events.

#### Scenario: a group with only one member phone

- **WHEN** Brisbane has only one member phone, Taylor's phone, and has two events, a valid invite with code A and Casey's phone's request P; Taylor's phone leaves
- **THEN** it has left; the content of those two events, the card and P cannot be found in the database; reading code A is refused, with the reason no such invite; Taylor's phone downloading Brisbane is refused, with the reason not a member

#### Scenario: leaving one by one to the last

- **WHEN** Dana's phone, Casey's phone and Taylor's phone leave in order
- **THEN** Brisbane is still there after the first two times; after the third time, none of Brisbane's events can be found in the database

#### Scenario: creating the same group ID again

- **WHEN** Brisbane has only one member phone, Taylor's phone, and has two events and a valid invite with code A; after Taylor's phone leaves, Casey's phone creates Brisbane and uploads an event; then creates an invite using code A
- **THEN** the group is created, Casey's phone is its only member phone, that event's sequence number is 1, and the key epoch is 1; creating an invite using code A is refused, with the reason no such invite

### Requirement: SHARING-256.1 A group that needs a key rotation has its key rotated first, and only then accepts uploads, approvals and downloads that have caught up

WHILE a group needs a key rotation, the API SHALL refuse these three kinds of requests, with the reason key rotation needed, the response carrying the device ID of every current member phone of this group, in ascending order; it changes nothing, and does not record progress for a download either. These kinds are: an upload carrying events this group does not have yet (SYNC-50.1); an approval request (SHARING-173.2); a download whose `after` equals the group's latest sequence number (SYNC-57.3). A download whose `after` is less than the group's latest sequence number gets a page, the answer that a snapshot is needed, or the answer to continue from here as usual (SYNC-136.2, SYNC-171.1), so a phone that has not caught up yet first receives all the events, and only at the next sync after that is it its turn to rotate. An upload carrying only events the group already has is answered with their sequence numbers as usual (SYNC-51.1). Listing and rejecting requests, creating and revoking invites, uploading and downloading snapshots, getting keys and leaving all go on as usual. Once a key rotation request succeeds (SHARING-250.1), these three kinds of requests are handled as usual. So the key the phone that left knows no longer encrypts any new event.

#### Scenario: an upload

- **WHEN** after Dana's phone leaves, Taylor's phone uploads a new event under key epoch 1
- **THEN** it is refused, with the reason key rotation needed (409), and the response is `{"error":"rotation-needed","devices":["0f8fad5b-d9cb-469f-a165-70867728950e","7c9e6679-7425-40de-944b-e07fc1f90ae7"]}`; that event is not stored

#### Scenario: a download that has caught up

- **WHEN** Brisbane has three events, and Dana's phone leaves; Casey's phone downloads from cursor 3 at T+1,000
- **THEN** it is refused, with the reason key rotation needed, and the response is `{"error":"rotation-needed","devices":["0f8fad5b-d9cb-469f-a165-70867728950e","7c9e6679-7425-40de-944b-e07fc1f90ae7"]}`; in the database, Casey's phone has no progress added because of this request

#### Scenario: a download that has not caught up

- **WHEN** Brisbane has three events, and Dana's phone leaves; Casey's phone downloads from cursor 0 and from cursor 2
- **THEN** it gets the events with sequence numbers 1 to 3 and the event with sequence number 3 respectively, each saying there are no events after them

#### Scenario: an approval

- **WHEN** Brisbane has a valid invite with code A, another phone has sent request P, and Taylor's phone has uploaded a complete snapshot for it; after Dana's phone leaves, Taylor's phone approves that request
- **THEN** it is refused, with the reason key rotation needed; request P is still there, and that phone is not a member phone

#### Scenario: only events the group already has

- **WHEN** Brisbane has event A; after Dana's phone leaves, Taylor's phone uploads A again
- **THEN** the API answers with A's sequence number 1

#### Scenario: requests as usual

- **WHEN** after Dana's phone leaves, Taylor's phone lists requests, creates an invite with code B, uploads S for Casey's phone and gets keys with `after` 1
- **THEN** each is answered 200, as when no key rotation is needed: the requests are listed; the invite with code B is created; S is stored; getting keys gets `{"keys":[],"more":false}`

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

- **WHEN** Brisbane has a valid invite with code A; Dana's phone became a member phone by being approved under code A, and has never downloaded; after Taylor's phone removes Dana, Dana's phone asks for the result of code A
- **THEN** the response is `{"state":"none"}`, not that it is approved

#### Scenario: approved again

- **WHEN** another phone was a member phone of Brisbane too, and Taylor's phone removed it with a key rotation request whose `epoch` is 2 and whose `boxes` has one for Dana's phone; after Taylor's phone removes Dana, with `epoch` 3, Taylor's phone creates an invite with code A; Dana's phone sends a request under code A, and Casey's phone uploads a complete snapshot for it and approves it, with `cursor` 2 and `epoch` 3; Dana's phone gets keys with `after` 0
- **THEN** Dana's phone is a member phone; it gets a page with no boxes, and the boxes from before it was removed are not in it

### Requirement: SHARING-259.1 A member phone gets the key boxes for it

WHEN a member phone sends the request that gets keys, the API SHALL return the key boxes this group stores for it whose key epoch is greater than `after`, in ascending order of key epoch, each carrying the key epoch, the sender's box public key (`senderKey`) and the box; a page holds at most 100, and says whether there are more after this page. In the same request, the API no longer keeps this phone's boxes in this group whose key epoch is not greater than `after`: `after` is the largest epoch for which the phone has saved the group key. Other phones' boxes do not change. The response carries `Cache-Control: no-store`.

#### Scenario: rotated once

- **WHEN** after Taylor's phone removes Dana, Casey's phone sends `GET /groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8/keys?after=1`; Taylor's phone sends the same request
- **THEN** Casey's phone gets `{"keys":[{"epoch":2,"senderKey":"<K in hexadecimal>","box":"<BC in hexadecimal>"}],"more":false}`, with `Cache-Control: no-store` in the headers; the box Taylor's phone gets is BT

#### Scenario: asking again

- **WHEN** after Taylor's phone removes Dana, Casey's phone sends `GET /groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8/keys?after=1`, and then sends it again
- **THEN** each time it gets `{"keys":[{"epoch":2,"senderKey":"<K in hexadecimal>","box":"<BC in hexadecimal>"}],"more":false}`; the database still has exactly one copy of BC

#### Scenario: once it is saved

- **WHEN** after Taylor's phone removes Dana, Casey's phone sends `GET /groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8/keys?after=2`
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

The API SHALL keep a key box until one of these two things happens: the recipient phone gets keys with an `after` not less than its key epoch (SHARING-259.1), or the recipient phone is no longer a member phone of this group: it is removed or leaves (SHARING-250.1, SHARING-254.1), or, having downloaded no events for more than 30 days after it was approved, is treated by the cleanup as having left (sync's SYNC-152.1). The cleanup does not delete it however much time has passed (sync's SYNC-141.6): however long a member phone that has joined stays offline, when it comes back it can get every key rotated while it was away.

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

- **WHEN** five groups each have three member phones; in each group, two of them each send, at the same time, a key rotation request that removes the third, each with `epoch` 2, and with `boxes` being the two it sealed itself
- **THEN** in each group, exactly one request gets the answer that the key is rotated, and the other is refused, with the reason different member phones or key epoch; each group's key epoch is 2, the stored boxes are only the two of the request that succeeded, and the events are only those it carried

#### Scenario: a key rotation and an approval at the same time

- **WHEN** five groups each have Taylor's phone and another member phone, a request, and a complete snapshot for the requesting phone; Taylor's phone approves that request, and the other member phone at the same time sends a key rotation request that removes Taylor's phone, whose `boxes` has only its own
- **THEN** each group is one of these two: the request is approved, the key rotation is refused, with the reason different member phones, all three phones are member phones, and the key epoch is 1; or the key is rotated, the approval is refused, with the reason not a member, the request is still there, the only member phone is the other one, and the key epoch is 2

#### Scenario: leaving and a key rotation at the same time

- **WHEN** five groups each have three member phones; one of them leaves, and another one at the same time sends a key rotation request that removes it, whose `boxes` are those for the other two
- **THEN** in each group, that phone is not a member phone; the key rotation request gets the answer that the key is rotated, or is refused, with the reason different member phones, in which case the group needs a key rotation, and the key epoch is still 1

### Requirement: SHARING-270.2 After the removal is confirmed, syncs and prepares the key rotation request, then sends it

WHEN the user taps "Remove" in the confirmation for removing (GROUPS-150.1), the mobile app SHALL do these things in order: sync this shared ledger once (SYNC-68.4), going on whether or not this sync is done; then, in one SQLite transaction, by the local data at that moment, find the phones leaving and the phones staying, prepare the events (SHARING-271.1), and generate the new group key and seal each box (SHARING-272.1); send the key rotation request (SHARING-250.1), whose `epoch` is this phone's key epoch in this shared ledger (SYNC-94.1) plus 1, whose `remove` is the phones to remove, and whose `senderKey`, `boxes` and `events` are as SHARING-271.1 and SHARING-272.1 say. The phones to remove are every other phone in the roster that represents this member (SYNC-251.2), whatever that record's user ID; the phones staying are every remaining phone in the roster that represents some member, plus this phone itself. Before the API answers that the key is rotated, the local data does not change because of this removal: that member is still a member, there are no extra events waiting to upload, and this phone's key epoch does not change either. IF at that moment this group is already a read-only copy (sync's SYNC-302.1)—the sync before the removal made it a read-only copy, or it was already one while the confirmation was open and the screen had not yet redrawn—THEN the mobile app SHALL not send the key rotation request, not change the local data, keep that member a member, and show the same alert as when changing a read-only copy's members (sync's SYNC-460.1): the title "Read-only Copy" and the message "This group is a read-only copy. Its members can't be changed.", without showing "Unable to Remove Member" (SHARING-274.2); this check comes before the roster check below. IF at that moment no other phone in the roster represents this member any longer—the sync brought the event of their leaving—THEN the mobile app SHALL not send the key rotation request: when they are still a member of the group, it removes them from the group as GROUPS-26.2 says; when they are already a former member, it does nothing. This phone need not have caught up with the group's latest sequence number: when the sync gets the answer that a snapshot is needed (SYNC-136.2), or this phone is still waiting for a snapshot (SYNC-164.2), it sends all the same.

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

WHEN preparing the key rotation request, the mobile app SHALL make `events`, in order, these events, each with a new event ID, each encrypted with the new group key and the new key epoch as SYNC-67.1 says: for each member whom no phone staying represents, but whom some phone leaving represents, as long as their "whether it is removed from the group" is still no, one event changing it to yes (SYNC-34.1); for each phone leaving, one event changing its roster record to represent no one (SYNC-250.2). The phones leaving are the phones to remove (SHARING-270.2), plus every phone in the roster that represents some member but is not among the phones staying: it has left, or was removed by another phone and those events were not kept. Each event carries the version it is based on, its format version is 1, and its stamp is a new stamp taken with the corrected time and this phone's device ID (SYNC-2.1), one after another; the latest stamp the phone has seen is recorded as they are taken, and they are checked first as events waiting to upload are (SYNC-84.2, SYNC-85.3), as with the events an approval carries (SHARING-196.2). When there are no phones leaving, `events` is an empty array.

#### Scenario: removing Dana

- **WHEN** the phone's clock and the API's time are T+60,000, and Taylor's phone removes Dana
- **THEN** the key rotation request has two events, which can be decrypted with the new group key and the associated data of key epoch 2, in order: the member Dana's event, changing only "whether it is removed from the group" to yes; roster record D's event, changing its representation to representing no one. The two events each carry the version they are based on, and their stamps are, in order, `T+60000/0/<this phone's device ID>` and the one with counter 1; they cannot be decrypted with the group key of key epoch 1

#### Scenario: another phone still represents them

- **WHEN** in the roster, D and another phone, E, each represent Dana; D has left, and no phone has rotated the group's key; Taylor's phone rotates the group's key (SHARING-275.2), and the API says the member phones are this phone and E, so only D is leaving
- **THEN** the key rotation request's `remove` is empty, and it has only one event: roster record D changed to represent no one; there is no member event for Dana

#### Scenario: a phone that has already left

- **WHEN** Dana's phone has left, and no phone has rotated the group's key; another phone, E, represents Casey; Taylor's phone rotates the group's key (SHARING-275.2), and the API says the member phones are this phone and E
- **THEN** the key rotation request's `remove` is empty, and its events are, in order, the member Dana's event, changing only "whether it is removed from the group" to yes, and roster record D's event, changing its representation to representing no one

#### Scenario: they have already been removed from the group

- **WHEN** another phone first changed Dana's "whether it is removed from the group" to yes, and Dana is still a member because Dana has a phone (SYNC-36.4); Taylor's phone removes Dana
- **THEN** the key rotation request has only one event: roster record D changed to represent no one

### Requirement: SHARING-272.1 The new group key is sealed in a box for each phone staying

WHEN preparing the key rotation request, the mobile app SHALL use 32 bytes that `expo-crypto` gives as the new group key, a new one each time a request is prepared; and seal a box (SHARING-8.1) for each phone staying, this phone having one too: the sender's private key is this phone's box private key (SHARING-136.1), and `senderKey` is its public key; the recipient's public key is the box public key in that phone's roster record, and for its own box, this phone's box public key; the salt is the key derived from the 32 bytes of this phone's group key of its current key epoch in this shared ledger, with the purpose `shared-expense/group-key/rotation/v1` and no salt given when deriving (SHARING-12.1); the context is four lines joined by newlines (`0x0A`), with no newline after the last line, encoded in UTF-8: `shared-expense/group-key/rotation/v1`, the group ID, the recipient device ID, and the new key epoch written in decimal; the nonce is 24 bytes that `expo-crypto` gives, a new one for each box. The box's content is the JSON object `{"keys":[{"epoch":<new key epoch>,"key":"<the new group key's 64 lowercase hexadecimal characters>"}]}` (`JSON.stringify`, with no extra spaces, encoded in UTF-8). Someone without the previous group key cannot compute the salt, so when the API swaps the public key or the box, the recipient phone cannot open it; when the recipient phone can open it, it knows that the phone that handed it over has the previous key, and so was a member phone at that time. IF one of the phones staying has no entry in the roster that represents some member, or this phone has no group key of the current key epoch, THEN the mobile app SHALL not send the key rotation request (SHARING-274.2, SHARING-275.2).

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

WHEN the API answers that the key is rotated, the mobile app SHALL store the new group key for this shared ledger as SYNC-94.1 says, with the key epoch being the response's `epoch`, then sync this shared ledger: it downloads the events it has just sent and applies them as usual (SYNC-28.4), and only then are the member who left and the roster records changed in the local data. Afterwards, the removed member is a former member, Members does not list them anymore (GROUPS-24.5), their payments and shares do not change (GROUPS-66.1), and invites from before this leaving are revoked (SHARING-284.1). IF the new group key cannot be saved to the secure store, THEN the mobile app SHALL sync as usual: it gets this key back with the box for itself (SHARING-278.2).

#### Scenario: after removing Dana

- **WHEN** Brisbane has no invites, and there is Dinner, paid by Dana and shared by three people; Taylor's phone removes Dana, and the API answers that the key is rotated
- **THEN** the members on Members, from top to bottom, are "Taylor (You)", "Casey" and "Blake"; Dana is a former member, and Dinner's payments and shares are unchanged; the secure store has `group-key.<Brisbane's group ID>.2`; the local data has no events waiting to upload

#### Scenario: bookkeeping with the new key afterwards

- **WHEN** after Taylor's phone removes Dana and the API answers that the key is rotated, to key epoch 2, Lunch is added, and a sync runs
- **THEN** the upload request's key epoch is 2, and that event can be decrypted with the new group key

#### Scenario: the answer does not arrive

- **WHEN** Taylor's phone removes Dana; the API rotates the key, to key epoch 2, but the response does not reach the phone; the app is relaunched afterwards
- **THEN** first "Unable to Remove Member" shows, with the message "Connect to the internet and try again." (SHARING-274.2), and Members still lists Dana; after the relaunch, this phone gets the box for itself, stores the group key of key epoch 2, and Members does not list Dana anymore

#### Scenario: the key cannot be saved

- **WHEN** Taylor's phone removes Dana; the API answers that the key is rotated, to key epoch 2, but the secure store cannot be written to at that moment; once it recovers, the app is relaunched
- **THEN** after the relaunch, the secure store has the group key of key epoch 2, and Members does not list Dana anymore

### Requirement: SHARING-274.2 Updates and tries again when the member list or the key epoch has changed, and explains when the removal does not succeed

IF the API refuses the key rotation request sent for a removal, THEN the mobile app SHALL act by the reason, show no alert, and send again this way at most two times for one removal: when the reason is different member phones, sync this shared ledger again, take the response's `devices` as the group's current member phones, prepare the request again as SHARING-270.2 to SHARING-272.1 say and send it, the phones staying then being that list without the phones to remove, and the phones to remove counting only those still in the list; when the reason is key epoch, get the new keys (SHARING-278.2), sync again, prepare the request again and send it; when the reason is rotation not needed, treat the removal as done, and sync this shared ledger. IF the sync before sending again makes this group a read-only copy, THEN the mobile app SHALL not send again, as SHARING-270.2 says, not change the local data, and show the "Read-only Copy" alert. IF the removal is not done, and this group is not a read-only copy, THEN the mobile app SHALL not change the local data because of it, keep that member, and show an alert titled "Unable to Remove Member": when the sync or the key rotation request gets no response, the message is "Connect to the internet and try again."; in other cases—still refused after sending again two times, a phone staying has no entry in the roster, there is no current group key, other refusals, and a response the phone cannot read—it is "Something went wrong. Try again later.".

#### Scenario: no network

- **WHEN** the phone has no network, and "Remove" is tapped in Dana's confirmation
- **THEN** "Unable to Remove Member" shows, with the message "Connect to the internet and try again."; Members still lists Dana; the local data has no events waiting to upload

#### Scenario: a phone joins after the request is prepared

- **WHEN** Taylor's phone removes Dana; the API refuses the first key rotation request, with the reason different member phones, the list having another phone, E, in addition; by then, the events of E's roster record are already on the API
- **THEN** no alert shows; the API then receives Brisbane's download and the second key rotation request, whose `boxes` are those for this phone and E; after the API answers that the key is rotated, Members does not list Dana anymore

#### Scenario: the phone to remove is already gone

- **WHEN** Dana's phone leaves after Taylor's phone has synced; Taylor's phone removes Dana, the API refuses the first request, with the reason different member phones, and the list has only this phone
- **THEN** the second key rotation request's `remove` is empty, its `boxes` has only the one for this phone, and its events are, in order, the member Dana's event, changing only "whether it is removed from the group" to yes, and roster record D's event, changing its representation to representing no one; after the API answers that the key is rotated, Members does not list Dana anymore

#### Scenario: someone else rotated the key first

- **WHEN** another member phone, E, has just removed some other phone, Brisbane's key epoch is 2, and this phone does not have that key yet; Taylor's phone removes Dana, and the API refuses the first request, with the reason key epoch
- **THEN** the API then receives the request that gets keys, Brisbane's download and the second key rotation request, whose `epoch` is 3; the boxes' salt is derived from the group key of key epoch 2

#### Scenario: rotation not needed

- **WHEN** the request prepared again has no phone leaving, and the API refuses it, with the reason rotation not needed
- **THEN** no alert shows; the API then receives Brisbane's download

#### Scenario: the sync before sending again makes the group a read-only copy

- **WHEN** Taylor's phone removes Dana; the API refuses the first key rotation request, with the reason different member phones; by then, the API no longer counts this phone as one of Brisbane's member phones
- **THEN** the API receives only one key rotation request in all; "Read-only Copy" and "This group is a read-only copy. Its members can't be changed." show, with no "Unable to Remove Member"; Dana is still a member of Brisbane

#### Scenario: refused every time

- **WHEN** Taylor's phone removes Dana; the API refuses the key rotation request every time, with the reason different member phones
- **THEN** the API receives three key rotation requests in all; afterwards "Unable to Remove Member" shows, with the message "Something went wrong. Try again later."; Members still lists Dana

#### Scenario: a phone staying is not in the roster

- **WHEN** the API answers different member phones, and the list has a phone that still has no entry in the roster after this phone syncs
- **THEN** no key rotation request is sent again; "Unable to Remove Member" shows, with the message "Something went wrong. Try again later."

#### Scenario: other cases

- **WHEN** Taylor's phone removes Dana; the API refuses the key rotation request, with the reason group full; or answers 500
- **THEN** in each case, "Unable to Remove Member" shows, with the message "Something went wrong. Try again later."; Members still lists Dana, and the secure store has no group key of key epoch 2

#### Scenario: no current group key

- **WHEN** the secure store has no group key of this phone's key epoch in Brisbane; "Remove" is tapped in Dana's confirmation
- **THEN** the API receives no key rotation request; "Unable to Remove Member" shows, with the message "Something went wrong. Try again later."; Members still lists Dana, and on the API, D is still a member phone

### Requirement: SHARING-275.2 Rotates the group's key when the API says the group needs a key rotation

WHEN a sync of a shared ledger ends, and its download or upload was refused, with the reason key rotation needed (SHARING-256.1; a refusal as sync's SYNC-62.4 judges it, a malformed one being treated as another response as SYNC-71.4 and SYNC-78.2 say), the mobile app SHALL rotate the group's key: in the same SQLite transaction, take the response's `devices` as the phones staying, prepare the request as SHARING-271.1 and SHARING-272.1 say, and send the key rotation request, whose `epoch` is this phone's key epoch in this shared ledger plus 1, and whose `remove` is empty. Once the API answers that the key is rotated, it stores the new group key as SHARING-273.1 says, and syncs this shared ledger again: it downloads from the cursor, then uploads the events due under the new key epoch (SYNC-76.2, SYNC-480.1, SYNC-481.1, SYNC-486.1). Rotation requires a roster entry representing a member for every phone in `devices` and this phone's group key of the current epoch. Without either, the phone sends no rotation request and does not sync again, leaving rotation to another member phone. A refusal for key epoch or rotation not needed also leads to another sync of this shared ledger, first getting the key when the reason is key epoch and it does not have that key (SHARING-278.2): another phone has already rotated the key; on other refusals and when it gets no response, it does not sync again, the events waiting to upload are all kept, and it rotates the key at the next sync. When the sync after one such rotation is refused again, with the reason key rotation needed, it does not rotate again, and waits for the next sync; none of this shows any message.

#### Scenario: the phone that opens the app rotates the group's key

- **WHEN** after Dana's phone has left, Taylor's phone relaunches the app
- **THEN** the API receives, in order: Brisbane's download, refused, with the reason key rotation needed; a key rotation request, whose `epoch` is 2, whose `remove` is empty, and whose `boxes` has only the one for this phone; Brisbane's download. Afterwards Members does not list Dana anymore, and the secure store has the group key of key epoch 2; no alert shows

#### Scenario: the phone that saves a change rotates the group's key

- **WHEN** after Dana's phone has left, Taylor's phone adds Lunch; in this sync, the API answers its download as usual, and its upload is refused, with the reason key rotation needed
- **THEN** the API then receives a key rotation request and an upload under key epoch 2; Lunch's event is stored, and can be decrypted with the new group key

#### Scenario: another phone rotated the key first

- **WHEN** the API refuses this phone's key rotation request, with the reason key epoch, the response saying the group's current key epoch is 2
- **THEN** the API then receives the request that gets keys and Brisbane's download; no key rotation request is sent again

#### Scenario: that phone is not in the roster

- **WHEN** the API says the group needs a key rotation, and `devices` has a phone that has no entry in this phone's roster
- **THEN** the API receives no key rotation request; no alert shows, and the events waiting to upload are all kept

#### Scenario: the rotation does not succeed

- **WHEN** the key rotation request gets no response, or the API answers 500
- **THEN** this sync sends no more requests; the secure store has no group key of key epoch 2; the key is rotated at the next sync

#### Scenario: no current group key

- **WHEN** after Dana's phone has left, Taylor's phone's secure store has no group key of its key epoch in Brisbane; it syncs
- **THEN** the API receives Brisbane's download and refuses it, with the reason key rotation needed; afterwards it receives no key rotation request, nor any other request

### Requirement: SHARING-276.3 Once leaving is confirmed, syncs and sends the leave request, and the group becomes a read-only copy

WHEN the user taps "Leave" in the confirmation for leaving (GROUPS-152.2), the mobile app SHALL first sync this shared ledger once (SYNC-68.4), sending all eligible changes first without an extra hold (SYNC-486.1), going on whether or not this sync is done; then send the leave request (SHARING-254.1). For a shared ledger waiting for the move to finish (SHARING-355.2), that request requires an answer that the move is done. Without it the phone sends no leave request, keeps the ledger waiting and shows SHARING-277.1's "Unable to Leave Group": the message is "Connect to the internet and try again." when the finish request gets no response, and "Something went wrong. Try again later." in other cases; when finishing the move is refused and the shared ledger becomes a read-only copy (SHARING-356.2), only the alert there shows. At that point the API may not yet treat this phone as a member phone, or may already do so with the response not having arrived: whether leaving succeeded or was refused, this ledger would no longer match the other ledgers of the same move, and the finish request after it would be refused. Once the API answers that the phone has left, this shared ledger becomes a read-only copy on this phone, with the reason left (SYNC-300.1); Members closes, and the group's screen shows the read-only copy's banner (GROUPS-155.5). A refusal for nonmembership leaves a read-only copy with the reason not a member because this phone has already been removed. Leaving writes no event: who left is written by the phone that stays and rotates the group's key (SHARING-271.1).

#### Scenario: leaving

- **WHEN** "Taylor (You)" is tapped on Members, "Leave Group" is chosen, and then "Leave" is tapped
- **THEN** the API receives, in order, Brisbane's download and `POST /groups/<Brisbane's group ID>/leave` with no body; once it answers, Members closes, and Brisbane's screen shows "You left this group. This copy is read-only and won't update."; leaving adds no events waiting to upload to the local data

#### Scenario: no upload was possible

- **WHEN** "Window seat", "Aisle" and Taxi are waiting. The API already holds "Window seat". The download before leaving gets no answer, or the upload is refused because the group is full. The API accepts the leave request
- **THEN** the read-only copy keeps all three waiting events. Of the three, the API holds only "Window seat"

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
- **THEN** the API receives, in order, the finish request, Brisbane's download and the leave request; Brisbane becomes a read-only copy, with the reason left

#### Scenario: what the phone staying sees

- **WHEN** after Taylor's phone has left, Dana's phone relaunches the app
- **THEN** Dana's phone rotates the group's key (SHARING-275.2); afterwards its Members is "Casey", "Blake" and "Dana (You)", and Taylor is a former member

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

### Requirement: SHARING-278.2 Gets a key epoch's group key from the API when it does not have it

WHEN a sync of a shared ledger ends, and its download stopped before an event of a key epoch for which this phone has no group key (SYNC-73.2), or its upload was refused, with the reason key epoch, and this phone does not have the group key of the epoch the response gives (SYNC-79.1), or it has fallen behind and the snapshot for it that it learns of on asking is of a key epoch for which this phone has no group key (SYNC-170.2); or a key rotation request is refused, with the reason key epoch (SHARING-274.2, SHARING-275.2), the mobile app SHALL first make this phone's key epoch in this shared ledger (SYNC-94.1) catch up with the secure store: while the group key of the next epoch can be read by its name (SYNC-66.1), the key epoch the local data records moves to that epoch, one at a time, until the next one cannot be read; then send the request that gets keys (SHARING-259.1), whose `after` is the key epoch at that moment; open and verify the response's boxes one by one in ascending order of key epoch (SHARING-279.1, SHARING-280.1), storing each key as SYNC-94.1 says as soon as it is verified; when the API says there are more, continue getting keys with the key epoch at that moment. Opening a box (SHARING-9.1) uses this phone's box private key, that box's `senderKey` in the response, the salt derived from the group key of the previous epoch—the box's key epoch minus 1—that this phone stores, and SHARING-272.1's context, in which the device ID is this phone's and the key epoch is that box's. Once at least one is stored, it syncs this shared ledger again (SYNC-68.4): the download continues from the cursor, the phone uploads the events due under the new key epoch (SYNC-76.2, SYNC-480.1, SYNC-481.1, SYNC-486.1), and a phone waiting for a snapshot imports that snapshot in this sync (SYNC-170.2); when none is stored, it does not sync again, and waits for the next sync. None of this shows any message. Catching up with the secure store first is for a phone whose local data has gone back to an earlier state (SYNC-92.3): while it waits for a snapshot, it has no events to decrypt, and its key epoch does not catch up under SYNC-305.1; the API may have deleted the boxes it has got (SHARING-259.1), and the first box left does not connect to the epoch it records (SHARING-279.1): it could then never import that snapshot.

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

- **WHEN** while Taylor's phone is offline, Brisbane's key is rotated two times, each of the two times with a box for it, and key epochs 2 and 3 each have events; it syncs, and gets those two boxes with one request that gets keys; then Brisbane's key is rotated again, and Taylor's phone syncs again
- **THEN** the `after` of the request that gets keys is 3; the two boxes given to it before cannot be found in the database

#### Scenario: the snapshot waited for is of a new key epoch

- **WHEN** Dana's phone has fallen behind and has only the group key of key epoch 1; Taylor's phone has removed another phone, E, with a key rotation request that has a box for Dana's phone, and has then uploaded a snapshot of key epoch 2 for Dana's phone; Dana's phone syncs
- **THEN** the API receives, in order: Brisbane's download; the request that asks whether there is a snapshot; `GET /groups/<Brisbane's group ID>/keys?after=1`; Brisbane's download; the request that asks whether there is a snapshot; the downloads of that snapshot's chunks. Afterwards the secure store has the group key of key epoch 2, and Dana's phone has imported the snapshot and is no longer waiting for a snapshot

#### Scenario: after a restore, the snapshot waited for is of a newer key epoch

- **WHEN** Dana's phone keeps a copy of its local data at key epoch 1; the group's key is then rotated two times, it gets the keys each time, the secure store has the group keys of key epochs 1 to 3, and the API has deleted the box of key epoch 2 for it; the local data is switched back to that copy, the group's key is rotated again, it has fallen behind, and the snapshot for it is of key epoch 4; it syncs
- **THEN** the `after` of the request that gets keys is 3; the secure store has the group key of key epoch 4, and it has imported the snapshot and is no longer waiting for a snapshot

#### Scenario: no box for it

- **WHEN** the download stops before an event of key epoch 2, and the API answers with a page with no boxes
- **THEN** this phone does not sync again; no alert shows, and it gets the keys at the next sync

### Requirement: SHARING-279.1 A box that cannot be opened or whose content is invalid is not stored

IF the key epoch of a box it gets is not this phone's key epoch in this shared ledger plus 1, or the box cannot be opened (SHARING-10.1, SHARING-11.1)—including when this phone has no group key of the previous epoch—or the opened content is not a JSON object whose `keys` has exactly one item, or that item's `epoch` is not this box's key epoch, or its `key` is not 64 lowercase hexadecimal characters, THEN the mobile app SHALL not store the key of this box or of any box after it, not continue getting keys, leave this phone's key epoch unchanged, and show no message; later syncs get the keys again as SHARING-278.2 says. IF that box is of a format version unsupported by this phone (SHARING-4.2), THEN the mobile app SHALL likewise not store it, and show on this shared ledger's screen the line about waiting for an app update (SYNC-75.2).

#### Scenario: the API swapped something

- **WHEN** in the response to getting keys, the `senderKey` of the box of key epoch 2 is another public key; or the box was sealed with a salt derived from other 32 bytes; or it is the one for another phone; or it has one bit altered
- **THEN** in each case, the secure store has no group key of key epoch 2, and this phone's key epoch is still 1; no alert shows; the next sync sends the request that gets keys again, whose `after` is 1

#### Scenario: invalid content

- **WHEN** this phone's key epoch is 1; in the response to getting keys, the box of key epoch 2 can be opened, and its content is `{}`, `{"keys":[]}`, `{"keys":[{"epoch":3,"key":"<64 hexadecimal characters>"}]}`, `{"keys":[{"epoch":2,"key":"abc"}]}`, or has two items
- **THEN** in each case, the secure store has no group key of key epoch 2, and this phone's key epoch is still 1; no alert shows; the next sync sends the request that gets keys again, whose `after` is 1

#### Scenario: epochs that are not consecutive

- **WHEN** this phone's key epoch is 1, and the response has only a box of key epoch 3
- **THEN** no key is stored

#### Scenario: when an earlier one cannot be stored, the later ones are not stored either

- **WHEN** the response has boxes of key epochs 2 and 3, and the one of key epoch 2 has one bit altered
- **THEN** the secure store has the group key of neither key epoch 2 nor key epoch 3

#### Scenario: an unsupported format version

- **WHEN** the first byte of the box of key epoch 2 is `0x02`
- **THEN** no key is stored; Brisbane's screen shows "This group has changes from a newer version of the app. Update the app to see them."

### Requirement: SHARING-280.1 A key that cannot decrypt the event the download is stopped at is not stored

IF this phone's download is stopped before an event (SYNC-73.2), and the key of that event's key epoch in the boxes it gets cannot decrypt that event (SHARING-3.1), THEN the mobile app SHALL not store that key or the key of any box after it, leave the cursor where it is, leave none of the records events not applied leave, and show no message: if it stored a wrong key, this phone would skip every event of that epoch as empty content (SYNC-72.1), and getting the right key later could not bring them back. When that event's ciphertext is of a format version unsupported by this phone, it is not checked this way, and SYNC-74.2 applies.

#### Scenario: the key in the box is not the one that encrypted the event

- **WHEN** the download is stopped before an event of key epoch 2; the box for this phone can be opened and its content meets the rules, but the key in it is not the one that encrypted that event
- **THEN** the secure store has no group key of key epoch 2; the cursor stays where it is, and there are no records events not applied leave; the next sync's download has the same cursor

#### Scenario: the right key

- **WHEN** the download is stopped before an event of key epoch 2; the box for this phone can be opened and its content meets the rules, but the key in it is not the one that encrypted that event, so no group key of key epoch 2 is stored; then the box for this phone on the API is replaced by one holding the right key, and it syncs again
- **THEN** that event is applied

### Requirement: SHARING-281.1 When the snapshot's key epoch at joining is newer than the handover's, gets the keys first, then imports

WHEN, on joining (SHARING-217.2), the snapshot for this phone that the API answers with has a key epoch greater than the largest key epoch in the handover's box, the mobile app SHALL first send the request that gets keys (SHARING-259.1), whose `after` is the largest key epoch in the box, and open the boxes one by one as SHARING-278.2 and SHARING-279.1 say, the previous epoch's group key starting from the one in the handover's box; write each key opened into the secure store as SHARING-217.2 says, then import the snapshot. This is what happens when the group's key was rotated after this phone was approved and before it joined. IF it still has no group key of the snapshot's key epoch after this, THEN the mobile app SHALL not import, and joining is not done, with the reason that something went wrong (SHARING-221.1).

#### Scenario: the group's key was rotated after the approval

- **WHEN** Taylor's phone has approved Dana's request; before Dana's phone joins, Taylor's phone removes another phone, with a key rotation request that has a box for D; a member phone then uploads a complete snapshot of key epoch 2 for D; Dana's phone opens that request
- **THEN** the API receives, in order, the request that asks for the result, the request that asks whether there is a snapshot, `GET /groups/<Brisbane's group ID>/keys?after=1` and every chunk of the snapshot; the phone has fully joined, the secure store has Brisbane's group keys of key epochs 1 and 2, and this phone's key epoch is 2

#### Scenario: the snapshot is still of the old key epoch

- **WHEN** the group's key has been rotated, and what the API stores is still the snapshot of key epoch 1 from the approval; Dana's phone opens that request, and syncs after joining
- **THEN** no request that gets keys is sent on joining; it gets the keys only when the sync's download stops before an event of key epoch 2 (SHARING-278.2), and afterwards the events of key epoch 2 are all applied

#### Scenario: cannot get them

- **WHEN** Taylor's phone has approved Dana's request; before Dana's phone joins, Taylor's phone removes another phone, and a member phone then uploads a complete snapshot of key epoch 2 for D; Dana's phone opens that request, and the API answers the request that gets keys with a page with no boxes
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

WHEN a sync of a shared ledger ends, and the download at the start of this sync is done (SYNC-69.3), and this phone also stores an invite of it that has not yet expired, whose creation stamp (sync) is earlier than the stamp of the "representation" of some entry in this shared ledger's roster that represents no one (SYNC-1.1), the mobile app SHALL send the request that revokes that invite (SHARING-82.1), without asking the user and without showing any message: the phone that left knows that link. WHEN the API answers that it is revoked—the API also answers this way for an invite another member phone revoked first (SHARING-82.1)—or refuses it, with the reason no such invite (the API does not give member phones this answer: under SHARING-82.1 it always answers that it is revoked; the phone recognizes it all the same), the mobile app SHALL delete this stored invite and write the event permanently deleting it (SYNC-80.2) in the same SQLite transaction; when Invite is showing it, it closes Invite and returns to Members. In other cases the invite does not change, and it tries again after the next sync. An invite whose creation stamp is later than every leaving is not revoked; when members want to invite someone, they create a new invite as usual (SHARING-91.1). Once it is revoked, the API no longer keeps the requests that invite received that have not been approved (SHARING-174.1), so an approval sent only after a phone has left does not succeed: when the sync before the approval (SHARING-195.3) is refused, with the reason key rotation needed, the approval explains as SHARING-200.2's other cases say, and this phone rotates the group's key as usual (SHARING-275.2) and revokes the invite; when "Approve" is tapped again later, this phone no longer has that invite, and explains as SHARING-200.2 says that the request has already been handled. The person requesting has to request again with a new invite; a phone that has already been approved but has not yet fully joined is not affected (SHARING-183.1).

#### Scenario: after a removal

- **WHEN** Brisbane stores the invite with code A; Taylor's phone removes Dana, and the API answers that the key is rotated
- **THEN** after the sync, the API receives a `DELETE` with no body to `/groups/<Brisbane's group ID>/invites/3q2-7wEjRWeJq83vEjRWeA`; there is one more event waiting to upload, an event permanently deleting this invite, which is uploaded at the next sync; no alert shows

#### Scenario: inviting again afterwards

- **WHEN** Brisbane stores the invite with code A; Taylor's phone removes Dana, and the API answers that the key is rotated; after the sync, the invite with code A is revoked on the API, and the event permanently deleting it is uploaded at the next sync; then "Invite with Link" is tapped on Members
- **THEN** the API receives the request that creates an invite, with a new code; Invite shows the new link; when the phone syncs again afterwards, the API receives no request that revokes the new invite

#### Scenario: removed by another phone

- **WHEN** Dana's phone has removed another phone, E, and the invite with code A has already been revoked on the API; Taylor's phone stores the invite with code A, syncs, and applies those events
- **THEN** Taylor's phone sends the request that revokes the invite with code A; the API answers that it is revoked, and Taylor's phone deletes the stored invite and writes the event permanently deleting it, which is uploaded at the next sync; later syncs no longer send the request that revokes the invite

#### Scenario: the API says there is no such invite

- **WHEN** Taylor's phone removes Dana; the request that revokes the invite with code A is refused, with the reason no such invite
- **THEN** it deletes the stored invite all the same, and writes the event permanently deleting it; later syncs no longer send the request that revokes the invite

#### Scenario: the revocation does not succeed

- **WHEN** Brisbane stores the invite with code A; Taylor's phone removes Dana, and the API answers that the key is rotated; the request that revokes the invite with code A gets no response; the phone then syncs again
- **THEN** after the first time, the invite is still there, no extra event is written, and no alert shows; after the second sync, another request that revokes the invite is sent

#### Scenario: Invite is open

- **WHEN** while Invite is showing the invite with code A, this phone syncs and applies the events of another phone removing E
- **THEN** once it is revoked, Invite closes, and Members is shown

#### Scenario: a request not yet approved

- **WHEN** Evan has sent a request with the invite with code A, which is not yet approved; after Dana's phone has left, Taylor's phone, before it syncs, taps "Approve" in Evan's menu; it then taps it again
- **THEN** the first time, the API receives, in order, Brisbane's download, a key rotation request, the download after the key is rotated, and the request that revokes the invite with code A, and receives no approval request; "Unable to Approve" shows, with the message "Something went wrong. Try again later."; the second time, no approval request is sent again, and the message is "This request has already been answered."; the API has no request from Evan, and Evan's phone is not a member phone

#### Scenario: no one has left

- **WHEN** Brisbane's roster has no entry that represents no one; Taylor's phone syncs
- **THEN** the API receives no request that revokes an invite

### Requirement: SHARING-285.1 The new and old group keys and the member who left leave the phone only as ciphertext

The mobile app SHALL not put the new group key, the previous group key used to compute the salt and that salt, or the member ID and name of the member who left in plaintext into any request: none of them is in the URL, the signed fields or the body, whether as raw bytes, hexadecimal or Base64. The API learns which phones leave and which stay only from `remove` and `boxes`.

#### Scenario: removing, rotating the group's key and getting keys

- **WHEN** Taylor's phone removes Dana; after Dana's phone leaves, Taylor's phone rotates the group's key; it gets keys
- **THEN** none of Brisbane's group keys of key epochs 1 and 2, the salts derived from them, Dana's member ID and "Dana" can be found in any request the API receives

### Requirement: SHARING-286.1 Key rotation requests, leave requests and requests that get keys are given up after 60 seconds without a response

IF a request sent when rotating the key, leaving or getting keys has not finished receiving its response 60 seconds after it was sent, THEN the mobile app SHALL give up that request and treat it as having got no response: removing follows SHARING-274.2, rotating the group's key follows SHARING-275.2, leaving follows SHARING-277.1, and getting keys follows SHARING-278.2, as having got no keys. A response that arrives after the request is given up does not count. Requests this phone sends afterwards do not wait for the one given up. Each request sent has its own 60 seconds, as in SHARING-204.1.

#### Scenario: removing never gets a response

- **WHEN** "Remove" is tapped in Dana's confirmation, and the API accepts the key rotation request but never answers; 50 seconds pass; another 15 seconds pass; only afterwards does the API answer
- **THEN** at 50 seconds, Dana's row is "Dana" and "Removing…" (GROUPS-151.1); after another 15 seconds, "Unable to Remove Member" shows, with the message "Connect to the internet and try again."; after the answer arrives, no other alert shows

#### Scenario: leaving never gets a response

- **WHEN** "Leave" is tapped in the confirmation for leaving, and the API never answers the leave request; 65 seconds pass
- **THEN** "Unable to Leave Group" shows, with the message "Connect to the internet and try again."

### Requirement: SHARING-287.1 (manual) Two real phones: access is lost at once after a removal, and a read-only copy stays after leaving

WHEN a member on a real phone removes the member on another real phone, or a real phone leaves, the mobile app SHALL make the phone that left receive none of the group's later changes from that moment on, the group on it becoming a read-only copy, while the phone staying is used for bookkeeping as usual.

#### Scenario: iPhone and Android each as the removed phone once

- **WHEN** on two phones with builds installed that connect to the same environment, already in the same shared ledger: the first opens Members, taps the second's member, chooses "Remove from Group" and then taps "Remove"; the first adds an expense; the second switches the app to the background and back, and then tries to add an expense to this group. Next, the second is brought back: the first creates a new invite on Members, the second opens the link and requests to be "New Member" with its original name, the first taps "Approve", and then, in "Add <name> Back?", taps "Add Back". Once the two phones are in the same shared ledger again, the second taps its own row on Members, chooses "Leave Group" and then taps "Leave"; the first switches the app to the background and back; finally, the second taps "Delete Copy" on the group's screen and then "Delete"
- **THEN** in the run with the removal: the first's Members no longer lists the second's member, and the expenses they recorded are all still there; once the second is back in the app, the group's card shows "Read-only copy", the group's screen shows "You're no longer a member of this group. This copy is read-only and won't update.", the group does not have the expense the first added afterwards, and this group cannot be chosen on New Expense; personal expenses are added as usual. In the run coming back: the group on the second is no longer "Read-only copy", its content is the same as the first's, with the expense the first added while it was away; the Members of each of the two phones lists the second's member and "Joined", and there is only one of them, the expenses they recorded before still being under their name. In the run with leaving: the second's group screen shows "You left this group. This copy is read-only and won't update."; once the first is back in the app, Members no longer lists the second's member, and expenses added afterwards sync to the other member phones as usual; after the second deletes it, the Groups root screen has no card for this group, and its expenses are not in Expenses

### Requirement: SHARING-288.1 Before approving a new member with the same name as a former member, asks whether to add them back

WHEN the user taps "Approve" in a request's menu, and that request is to be a new member, with a name that is the same name as a former member of this shared ledger (groups), the mobile app SHALL, before syncing and sending any request, first show the same alert as when adding a former member back on Members (groups' GROUPS-34.4): the title "Add <former member's name> Back?", the message "<former member's name> was in this group before. Adding them back reconnects their past payments and shares.", and the options "Cancel" and "Add Back"; when more than one former member has the same name, it asks about the one removed most recently. Only when "Add Back" is tapped does it approve as SHARING-195.3 says, and this approval adds back the former member the alert asked about, adding no member (SHARING-196.2): once the requesting phone has joined, it is that former member (SHARING-219.2), with the original member ID and name, and their past payments and shares are connected to the same person. Tapping "Cancel" closes the alert, with no sync and no request sent, and the request still there, and so does pressing the back button or tapping outside the alert on Android. A person who has left or been removed does not find themselves on the card when coming back, and can only request as a new member; the approving member recognizes whether it is the same person. When it really is another person with the same name, the member taps "Cancel" and asks them to request again with a different name: Members does not let anyone add a member with the same name as a former member either (GROUPS-34.4). IF, when it checks again in the transaction as SHARING-195.3 says, the one the alert asked about is no longer a former member—someone else has added them back first—THEN the mobile app SHALL not approve, and explain as SHARING-200.2 says: this request has the same name as a member (SHARING-194.2). A request whose name is not the same name as any former member is approved as a new member as usual, without asking. When no former member has the same name when "Approve" is tapped, and the sync before the approval only then brings one, it does not ask either, and approves as a new member: the group then has a member and a former member with the same name, as when two phones each add a member with the same name; merging members is not covered here.

#### Scenario: the person coming back

- **WHEN** Casey's phone has left Brisbane, and Casey is a former member; it requests to be a new member with a new invite, with the name " casey "; Taylor's phone taps that row, and taps "Approve"
- **THEN** an alert shows with the title "Add Casey Back?" and the message "Casey was in this group before. Adding them back reconnects their past payments and shares.", with the options "Cancel" and "Add Back"; the API has not yet received any download, snapshot or approval request for Brisbane

#### Scenario: tapping Add Back

- **WHEN** Brisbane has Dinner, which Casey paid; Casey's phone has left Brisbane, and Casey is a former member; it requests to be a new member with a new invite, with the name " casey "; Taylor's phone taps that row, and taps "Approve"; in the "Add Casey Back?" alert, "Add Back" is tapped, and the API answers that the request is approved
- **THEN** Members lists "Casey" and "Joined"; Casey's member ID is the same as before leaving, and the name is "Casey"; Brisbane has no second Casey; the Dinner Casey paid before is still "Paid by Casey"

#### Scenario: tapping Cancel

- **WHEN** "Cancel" is tapped in this alert
- **THEN** the API receives no request; the request is still there, and when that row is tapped again, the menu opens as usual

#### Scenario: more than one former member with the same name

- **WHEN** after Blake is removed, Casey is renamed "BLAKE" and then removed; a phone requests to be a new member, with the name "blake"; "Approve" is tapped, and then "Add Back"
- **THEN** the alert's title is "Add BLAKE Back?"; the one added back is the original Casey, with the name "BLAKE"; the original Blake is still a former member

#### Scenario: a different name

- **WHEN** Casey's phone has left Brisbane, and Casey is a former member; it requests to be a new member with a new invite, with the name "Casey L"; Taylor's phone taps that row, and taps "Approve"
- **THEN** no alert shows; once the request is approved, Brisbane has one more member, "Casey L", and Casey is still a former member

#### Scenario: someone else has added them back first

- **WHEN** Casey's phone has left Brisbane, and Casey is a former member; it requests to be a new member with a new invite, with the name " casey "; Taylor's phone taps that row, and taps "Approve"; while the "Add Casey Back?" alert is open, another phone adds Casey back on Members and uploads it; "Add Back" is tapped in the alert
- **THEN** "Unable to Approve" shows, with the message "This group already has a member named Casey. This request can't be approved."; the API receives no approval request

### Requirement: SHARING-289.6 Once approved, the imported snapshot replaces the copy on this phone

WHEN a snapshot is imported while joining (SHARING-217.2 to SHARING-219.2), and the local data has a group whose group ID is the same as the snapshot's group ID, which is a read-only copy or not a shared ledger, and is also the copy this request records (SHARING-226.4), the mobile app SHALL, in the same SQLite transaction as the import, first delete that group and everything the local data stores for it, the same as what deleting a read-only copy deletes (groups' GROUPS-158.1), keeping only its repayments when that group is a read-only copy (ledger's LEDGER-354.4), then import the snapshot and delete the request (SHARING-219.2); when any one of these cannot be saved, none is kept, the copy and the request are still there, and joining is not done (SHARING-221.1). After the import, it is the same as on a phone that never had this group (SYNC-125.4): it is a shared ledger, not a read-only copy, not archived, ordered last among this phone's groups, with the snapshot's content; the changes not sent in the copy, and what was changed only in that copy, are gone, which the user confirmed before sending the request (SHARING-226.4). Apart from the repayments kept above, stores not yet sent in the copy (sync's SYNC-411.3) are an exception too, for a read-only copy and for this phone's own copy alike. When an expense in the copy keeps a stamp, or keeps none but stores a store while its record in the copy has no store unit, and the snapshot has an expense with the same expense ID, then after the import the store that expense stores is still the copy's, along with the address and location, one whose store was removed in the copy, keeping only a stamp, still has no store, and the kept stamp is also the same as in the copy; the snapshot's store unit for this expense goes into the record as usual. This phone's own copy has no records: the store of each of its expenses counts. The sync after joining (SHARING-219.2) handles them as SYNC-411.3 says: one that keeps a stamp is compared for order with the store the snapshot brought, the later one stays, and when it is the one that stays, it is written as an event, a removed store too; for one that keeps none, when this expense in the snapshot has the store unit, the store is replaced with that value, and when it does not, the store is written as an event with a new stamp. For an expense the snapshot does not have, its store and kept stamp are gone too. These stores have never been sent, and no other phone has them, so keeping them need not ask the user first. The copy's other stores, like the expenses' other fields, are the snapshot's after the import (SYNC-125.4): every other phone has the stores in a read-only copy that are the same as in its records; stores written into events but not sent are changes the user confirmed would be gone. Until then, the copy does not change: while the request is still waiting, when it is rejected (SHARING-213.1), when the invite is no longer valid (SHARING-214.1), when the request is cancelled (SHARING-142.1) or when joining is not done, the copy is the same as before the request was sent, and a read-only copy is still a read-only copy. So it never happens that the copy is gone first while joining does not succeed, leaving neither of the two. When what the response points to is a copy or group on this phone that the request does not record, joining stops before storing the keys (SHARING-217.2), and that group does not change.

#### Scenario: a read-only copy

- **WHEN** Casey's phone is removed from Brisbane, and its read-only copy has two events waiting to upload; afterwards Taylor's phone adds Lunch; Casey's phone requests with a new invite, and Taylor's phone taps "Approve" and "Add Back"; Casey's phone learns the result
- **THEN** on Casey's phone, Brisbane is a shared ledger, not a read-only copy, and its screen has no banner and has "Add expense"; it has Lunch; those two events waiting to upload are gone, not uploaded; you are Casey, with the same member ID as before; expenses added to Brisbane afterwards upload as usual

#### Scenario: a store not yet sent in the copy

- **WHEN** Casey's phone is removed from Brisbane, and in its read-only copy, Dinner has the store Starbucks Taipei 101 (the address "No. 7, Section 5, Xinyi Road, Xinyi District, Taipei City, Taiwan 110", latitude 25.033964 and longitude 121.564468) recorded only on this phone, with the kept stamp `T-60000/3/phone-c`, and Lunch has had its store removed, keeping only `T-60000/4/phone-c`; it requests again and is approved, and the snapshot has Dinner and Lunch with the same IDs, Dinner's title having been changed to "Supper" by another phone, and neither of the two having the store unit
- **THEN** no alert shows when the request is sent; Brisbane is a shared ledger; Supper's store is still Starbucks Taipei 101, with the address "No. 7, Section 5, Xinyi Road, Xinyi District, Taipei City, Taiwan 110", latitude 25.033964 and longitude 121.564468, and Lunch still has no store; the sync after joining (SHARING-219.2) writes two events waiting to upload, each carrying only the store: Supper's value is Starbucks Taipei 101, and Lunch's value is no store; the milliseconds and counters of their stamps are `T-60000` and 3, and `T-60000` and 4, and the device is this phone's device ID in Brisbane

#### Scenario: a store in the copy that was synced

- **WHEN** on Casey's phone, the store of Brisbane's Dinner is Starbucks Taipei 101, and so is the store unit of its record; afterwards it is removed from Brisbane, and another phone changes Dinner's store to Night market stall; Casey's phone requests again and is approved
- **THEN** on Casey's phone, Dinner's store is Night market stall, without Starbucks Taipei 101's address and location

#### Scenario: a store in this phone's own copy

- **WHEN** this phone has a Brisbane that is not a shared ledger, with the same group ID as the shared ledger Brisbane, whose Dinner has the store Starbucks Taipei 101, with the address "No. 7, Section 5, Xinyi Road, Xinyi District, Taipei City, Taiwan 110", latitude 25.033964 and longitude 121.564468; it confirms and then sends the request, and is approved, and the snapshot has Dinner with the same ID, without the store unit
- **THEN** Dinner's store is still Starbucks Taipei 101, with the address "No. 7, Section 5, Xinyi Road, Xinyi District, Taipei City, Taiwan 110", latitude 25.033964 and longitude 121.564468; the sync after joining writes it as an event waiting to upload, with a new stamp

#### Scenario: a store in this phone's own copy, the snapshot also having a store

- **WHEN** this phone has a Brisbane that is not a shared ledger, with the same group ID as the shared ledger Brisbane, whose Dinner has the store Starbucks Taipei 101, with the address "No. 7, Section 5, Xinyi Road, Xinyi District, Taipei City, Taiwan 110", latitude 25.033964 and longitude 121.564468; it confirms and then sends the request, and is approved, and the snapshot has Dinner with the same ID, whose store unit is the store name "Night market stall", with the address, latitude and longitude all null
- **THEN** the sync after joining writes no event for it; Dinner's store is Night market stall, without Starbucks Taipei 101's address and location

#### Scenario: this phone's own copy

- **WHEN** this phone has a Brisbane that is not a shared ledger, with the same group ID as the shared ledger Brisbane, holding an expense Snack that is only on this phone; it requests to be Blake, who has no phone, confirms and then sends, and is approved
- **THEN** Brisbane is a shared ledger with the snapshot's content, without Snack; personal expenses and other groups do not change

#### Scenario: before being approved

- **WHEN** after a phone with a copy sends the request, the request is still waiting; or it is rejected; or the invite is revoked
- **THEN** the copy's group, members, categories and expenses are exactly the same as before the request was sent; a read-only copy is still a read-only copy, with none of its events waiting to upload missing

#### Scenario: an archived copy

- **WHEN** the read-only copy Brisbane is archived; this phone joins again
- **THEN** Brisbane is not in Archived Groups, and is last on the Groups root screen

#### Scenario: cannot be saved

- **WHEN** this phone has its own copy of Brisbane, which the request records, and a member has approved the request; the database cannot be written to while the snapshot is imported; afterwards it can be written to, and the result is asked for again
- **THEN** after the first time, the copy and the request are still there, the request being approved but not yet fully joined; after the second time, Brisbane is a shared ledger, and the request is gone

### Requirement: SHARING-300.1 A member phone approves a takeover: removing the old phone, adding the new phone and rotating the key in the same request

WHEN a member phone sends a request of the takeover API, and it is not refused by SHARING-301.1 to SHARING-304.1, the API SHALL do all of these in the same transaction, never only some of them: store the events the request carries as an upload stores them (SYNC-50.1, SYNC-51.1), the uploading device being this member phone, the key epoch being `epoch`, and the received time being the API's time at that moment; make each phone `remove` lists no longer a member phone of this group, as when a key rotation request removes it (SHARING-250.1), no longer keeping its progress in this group, whether it is waiting for a snapshot (SYNC-162.1), the snapshot for it, the key boxes for it and its handover, not listing it among the member phones that need a snapshot in the pages returned later, and recording that it is a phone taken over (SHARING-305.1); change the group's current key epoch to `epoch`; store a key box for each item of `boxes`, that is, the recipient device ID, `epoch`, the request's `senderKey` and that box; record the requesting phone as a member phone of this group, its progress being the sequence number that snapshot covers and the API's time at that moment (SYNC-58.1); record the handover (SHARING-173.2), its key epoch being `epoch` and its box the request's `box`; and no longer keep that request. It answers that the takeover is done, the response carrying the requesting device ID, `epoch` and the sequence number of each event in the request. So there is no moment at which the removed phone and the requesting phone are member phones at the same time, nor any moment at which the removed phone can still upload and download while the requesting phone is not yet a member phone; the key the removed phone knows no longer encrypts any new event. The API does not know whom these phones each represent: all it sees is that a request removed some member phones and added one. Every member phone of the group can send it, including one that joined by being approved. The API does not revoke the group's invite, nor touch other requests: invites are revoked by the phones (SHARING-284.1).

#### Scenario: Casey takes over Dana

- **WHEN** Taylor's phone sends "Casey takes over Dana" at T+1,000
- **THEN** the API answers 200, and the response is `{"deviceId":"7c9e6679-7425-40de-944b-e07fc1f90ae7","epoch":2,"events":[{"id":"<E's event ID>","sequence":1}]}`; Brisbane's member phones are Taylor's phone and Casey's phone, and its key epoch is 2; request P cannot be found in the database, and listing requests gets a page with no requests

#### Scenario: the new phone has become a member phone

- **WHEN** after Taylor's phone sends "Casey takes over Dana" at T+1,000, Casey's phone asks for the result of code A, asks whether Brisbane has a snapshot for it, and then downloads Brisbane's events from cursor 0
- **THEN** asking for the result gets `{"state":"approved","groupId":"9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8","deviceId":"0f8fad5b-d9cb-469f-a165-70867728950e","senderKey":"<K in hexadecimal>","epoch":2,"box":"<B in hexadecimal>"}`; it gets S; the download gets E: its sequence number is 1, its uploading device ID is Taylor's phone's, its key epoch is 2, and its received time is T+1,000

#### Scenario: the old phone loses access at once

- **WHEN** after Taylor's phone sends "Casey takes over Dana", E being stored with sequence number 1, Dana's phone uploads a new event, and then downloads Brisbane's events from cursor 0
- **THEN** the two requests are each refused, with the reason not a member (403); Brisbane still has only one event, E

#### Scenario: later uploads must use the new key epoch

- **WHEN** after Taylor's phone sends "Casey takes over Dana", E being stored with sequence number 1, Taylor's phone uploads a new event under key epoch 1, and then uploads it under key epoch 2
- **THEN** the earlier one is refused, with the reason key epoch, the response saying the group's current key epoch is 2; the later one is stored, with sequence number 2

#### Scenario: the phone staying can get the new key

- **WHEN** after Taylor's phone sends "Casey takes over Dana", Taylor's phone sends `GET /groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8/keys?after=1`; Casey's phone sends the same request
- **THEN** Taylor's phone gets `{"keys":[{"epoch":2,"senderKey":"<K in hexadecimal>","box":"<BT in hexadecimal>"}],"more":false}`; Casey's phone gets a page with no boxes: its key is in the handover's box

#### Scenario: the progress is the sequence number the snapshot covers

- **WHEN** Brisbane has three events, S covers sequence number 2, and Taylor's phone sends "Casey takes over Dana" with cursor 3 at T+1,000
- **THEN** the takeover is done, and E's sequence number is 4; in the database, Casey's phone's progress in Brisbane is cursor 2 and T+1,000, the API's time at that moment

#### Scenario: removing two at once

- **WHEN** another phone is also a member phone of Brisbane; Taylor's phone sends a request of the takeover API whose `remove` is Dana's phone and that phone, and whose `boxes` has only BT, for Taylor's phone
- **THEN** the takeover is done; Brisbane's member phones are Taylor's phone and Casey's phone

#### Scenario: a group with 20 member phones

- **WHEN** Brisbane has 20 member phones, Dana's phone being one of them; Taylor's phone sends a request of the takeover API whose `remove` is Dana's phone, and whose `boxes` are for the other 19
- **THEN** the takeover is done, not member phones full; Brisbane still has 20 member phones, Casey's phone being one of them

#### Scenario: what the removed phone leaves behind

- **WHEN** the API stores a complete snapshot for Dana's phone and a box an earlier key rotation left for it, and it is also waiting for a snapshot; Taylor's phone sends a request of the takeover API that takes over Dana, then downloads
- **THEN** the content of any chunk of that snapshot and that box cannot be found in the database, whether as raw bytes, hexadecimal or Base64; that page's `x-snapshot-needed-by` does not have Dana's phone's device ID

#### Scenario: the invite and other requests are still there

- **WHEN** another phone also sends request Q under code A; Taylor's phone sends "Casey takes over Dana"
- **THEN** reading code A still gets the card, and listing requests still gets Q

#### Scenario: a phone that joined by being approved approves a takeover

- **WHEN** after "Casey takes over Dana", another phone sends request Q under code A; Casey's phone uploads a complete snapshot for it, and sends a request of the takeover API whose `cursor` is 1, whose `epoch` is 3, whose `remove` is Taylor's phone, and whose `boxes` has only the one for Casey's phone
- **THEN** the takeover is done; Taylor's phone is not a member phone, and the key epoch is 3

### Requirement: SHARING-301.1 A request of the takeover API must name the phones to remove and every remaining member phone

IF an item of the `remove` of a request of the takeover API is not a member phone of this group, or is the very phone sending the request; or the device IDs of `boxes` are not exactly this group's member phones minus those `remove` lists, with the phone sending the request among them, no more and no fewer, THEN the API SHALL refuse it, with the reason different member phones, the response carrying the device ID of every current member phone of this group, in ascending order (comparing character by character; the same refusal as SHARING-251.1's); nothing changes, and the request is still there. The requesting phone is not yet a member phone at this point, so it is not in `boxes`, and cannot be in `remove` either: its group key is in `box`.

#### Scenario: the box for a remaining phone is missing

- **WHEN** another phone, X, is also a member phone of Brisbane; Taylor's phone sends "Casey takes over Dana", with `boxes` having only BT
- **THEN** it is refused, with the reason different member phones (409), and the response is `{"error":"devices","devices":[…]}`, listing Taylor's phone, Dana's phone and X in ascending order of device ID, without Casey's phone; Dana's phone is still a member phone, Casey's phone is not, the key epoch is still 1, E is not stored, and request P is still there

#### Scenario: no box for itself

- **WHEN** another phone, X, is also a member phone of Brisbane; Taylor's phone sends "Casey takes over Dana", with `boxes` having only the one for X
- **THEN** it is refused, with the reason different member phones

#### Scenario: a box for the requesting phone

- **WHEN** Taylor's phone sends "Casey takes over Dana", with `boxes` having, besides BT, one for Casey's phone
- **THEN** it is refused, with the reason different member phones, and the response's `devices` is Taylor's phone and Dana's phone

#### Scenario: remove lists a phone that is not a member phone, the requesting phone, or itself

- **WHEN** `remove` is a registered phone that is not a member phone, or `ffffffff-ffff-4fff-bfff-ffffffffffff`, which the API has never seen, with `boxes` for Taylor's phone and Dana's phone; or `remove` is Casey's phone, with `boxes` for Taylor's phone and Dana's phone; or `remove` is Taylor's phone itself, with `boxes` having only the one for Dana's phone
- **THEN** each is refused, with the reason different member phones; Brisbane's two member phones are still there, and request P is still there

### Requirement: SHARING-302.1 A request of the takeover API is checked as approval and key rotation requests are

IF a request of the takeover API is in any of the cases below, THEN the API SHALL refuse it, with the reason of that case, and change nothing (SHARING-304.1): the group's member phones, key epoch, events and requests are all as they were before this request arrived. The phone in the path has no request in this group, or the `request` the request carries is not the SHA-256 of that request's current content: no such request (SHARING-174.1). `cursor` is less than the group's latest sequence number: behind (SHARING-176.1). The group needs a key rotation: key rotation needed, the response carrying the group's current member phones (SHARING-256.1); a remaining member phone rotates its key first (SHARING-275.2), and only then is the takeover accepted. `epoch` is not the group's current key epoch plus 1: key epoch, the response carrying the group's current key epoch (SHARING-252.1). `snapshotId` is not the snapshot ID of a complete snapshot this group stores for the requesting phone, or the sequence number that snapshot covers is less than the sequence number the group is cleared to: no snapshot (SHARING-177.1). Once the events the request carries are stored, the size of the events the group stores would exceed the limit: group full (SYNC-56.1). A takeover does not look at how many member phones the group has (SHARING-178.1): it removes at least one, and the member phones never grow in number.

#### Scenario: no such request

- **WHEN** after Taylor's phone rejects Casey, it sends "Casey takes over Dana"; or after Casey's phone sends request Q again under code A, Taylor's phone still sends it with P's SHA-256; or after Taylor's phone has revoked code A, it sends it
- **THEN** each is refused, with the reason no such request (404), and the response is `{"error":"no-request"}`; Dana's phone is still a member phone, and the key epoch is still 1

#### Scenario: behind

- **WHEN** Brisbane has three events, and S covers sequence number 2; Taylor's phone sends "Casey takes over Dana" with cursor 2, then sends it with cursor 3
- **THEN** the earlier one is refused, with the reason behind (409), the response is `{"error":"behind"}`, request P is still there, and Dana's phone is still a member phone; for the later one, the takeover is done

#### Scenario: the group needs a key rotation

- **WHEN** another phone, X, is also a member phone of Brisbane; after X leaves, Taylor's phone sends "Casey takes over Dana"
- **THEN** it is refused, with the reason key rotation needed (409), and the response's `devices` is Taylor's phone and Dana's phone; request P is still there, and Casey's phone is not a member phone

#### Scenario: the key epoch is not the next one

- **WHEN** Taylor's phone sends "Casey takes over Dana", with `epoch` 3
- **THEN** it is refused, with the reason key epoch (409), and the response is `{"error":"epoch","epoch":1}`; Dana's phone is still a member phone

#### Scenario: no snapshot

- **WHEN** S has never been uploaded; or the snapshot ID the takeover carries is that of a complete snapshot from Taylor's phone for another phone; Taylor's phone sends "Casey takes over Dana"
- **THEN** each is refused, with the reason no snapshot (404), and the response is `{"error":"no-snapshot"}`; request P is still there, and Dana's phone is still a member phone

#### Scenario: the group is full

- **WHEN** the size of the events Brisbane stores is only 199 bytes short of the limit, and S covers the group's latest sequence number; Taylor's phone sends "Casey takes over Dana" with the group's latest sequence number as `cursor`, carrying the 200-byte E
- **THEN** it is refused, with the reason group full (413); request P is still there, and Dana's phone is still a member phone

### Requirement: SHARING-303.1 A request of the takeover API is malformed

IF a request of the takeover API is malformed, THEN the API SHALL refuse it, with the reason invalid body: the group ID or the device ID in the path is not a lowercase version 4 UUID; the URL carries a query; the body is not a JSON object with exactly the nine fields `request`, `cursor`, `snapshotId`, `senderKey`, `epoch`, `box`, `remove`, `boxes` and `events`; `request` or `senderKey` is not 32 bytes in lowercase hexadecimal; `cursor` is not an integer between 0 and 9,007,199,254,740,991; `snapshotId` is not a lowercase version 4 UUID; `epoch` is not an integer between 2 and 9,007,199,254,740,991; `box` is not 41 to 65,536 bytes in lowercase hexadecimal; `remove` is not an array of 1 to 19 distinct lowercase version 4 UUIDs; `boxes` is not an array of 1 to 19 items each with exactly the two fields `deviceId` and `box`, a `deviceId` is not a lowercase version 4 UUID or is a duplicate in `boxes`, a `box` is not 41 to 1,024 bytes in lowercase hexadecimal; the same device ID is in `remove` and in `boxes` at once; `events` does not meet the rules for uploaded events (SYNC-53.1: 1 to 100 of them, each with a distinct event ID and 41 to 65,536 bytes of content); or `cursor` is greater than the group's latest sequence number.

#### Scenario: the path and the query

- **WHEN** Taylor's phone sends "Casey takes over Dana" with the uppercase `9B2F6C1E-8D47-4F3A-B1C5-2E7D90A4F6B8` or with `brisbane` as the group ID; with `casey` or the uppercase `7C9E6679-7425-40DE-944B-E07FC1F90AE7` as the device ID in the path; or with the URL followed by `?x=1`
- **THEN** each is refused, with the reason invalid body (400); request P is still there, and Dana's phone is still a member phone

#### Scenario: the body of a request of the takeover API

- **WHEN** the body of "Casey takes over Dana" is: 0 bytes, `{}`, an array, or text that is not JSON; missing any one of the nine fields; an extra `"name":"Casey"`; `request` is 63 or 65 characters, uppercase hexadecimal, or a number; `senderKey` is 31 bytes; `cursor` is -1, 1.5 or the text `0`; `snapshotId` is `snapshot`; `epoch` is 0, 1, 1.5 or the text `2`; `box` is 40 bytes or 65,537 bytes; `remove` is not an array, is an empty array, has 20 items, has two items that are duplicates, or has one item that is `dana`; `boxes` is an empty array, has 20 items, has two items with the same `deviceId`, has one item with an extra `"epoch":2`, or has one item whose `box` is 40 bytes or 1,025 bytes; Dana's phone is in `remove` and in `boxes` at once; `events` is an empty array, 101 events, two events with the same event ID, or one event whose content is 40 bytes
- **THEN** each is refused, with the reason invalid body; request P is still there, Dana's phone is still a member phone, the key epoch is still 1, and "Casey" cannot be found in the database

#### Scenario: the smallest and largest boxes

- **WHEN** another phone, X, is also a member phone of Brisbane; Taylor's phone sends "Casey takes over Dana" with a `box` of 65,536 bytes, and `boxes` of 41 bytes for Taylor's phone and 1,024 bytes for X
- **THEN** the takeover is done

#### Scenario: the cursor is greater than the group's latest sequence number

- **WHEN** Brisbane has three events, and Taylor's phone sends "Casey takes over Dana" with cursor 4
- **THEN** it is refused, with the reason invalid body, not behind

### Requirement: SHARING-304.1 The reason when a request of the takeover API has more than one problem

IF a request of the takeover API has more than one problem that would get it refused, THEN the API SHALL report the reason that comes first in this order: the checks on signed requests (SHARING-31.2); invalid body for its form, that is, every item of SHARING-303.1 except the size of `cursor`; not a member, that is, the group the request goes to does not record this phone as a member phone, or there is no such group, the responses in the two cases being exactly the same (SHARING-180.1); invalid body for a `cursor` greater than the group's latest sequence number; no such request; behind; key rotation needed; different member phones (SHARING-301.1); key epoch; no snapshot; group full. A request refused for a reason other than the checks on signed requests has already passed those checks: it counts toward this device's request count (SHARING-37.1), and when sent again as it is, it is a replayed request (SHARING-36.1); apart from that, every group, its member phones, key epoch, events, snapshots, boxes, invites, requests, handovers and records of phones taken over are as they were before the request was received.

#### Scenario: unsigned or unregistered

- **WHEN** "Casey takes over Dana" carries none of the four fields of a signed request, or is signed by a phone not registered yet
- **THEN** the two requests are each refused, with the reason signature, and the database is unchanged

#### Scenario: the form before whether it is a member

- **WHEN** a registered phone that is not a member phone sends to Brisbane a request of the takeover API whose body is `{}`
- **THEN** it is refused, with the reason invalid body

#### Scenario: whether it is a member before the others

- **WHEN** a registered phone that is not a member phone sends "Casey takes over Dana", with `epoch` 9, to each of Brisbane and Tokyo, which has not been created yet; Casey's phone itself sends "Casey takes over Dana"
- **THEN** all three requests are refused, with the reason not a member (403), and the two groups get exactly the same responses; request P is still there

#### Scenario: a cursor too large before no such request

- **WHEN** Brisbane has three events; after Taylor's phone rejects Casey, it sends "Casey takes over Dana" with cursor 4
- **THEN** it is refused, with the reason invalid body, not no such request

#### Scenario: then, in order, no such request, behind, key rotation needed, different member phones

- **WHEN** Brisbane has three events, and another phone X is also a member phone; X has left, so the group needs a key rotation; Casey's phone has sent request Q again under code A. Taylor's phone sends a request of the takeover API for Casey, whose `request` is P's SHA-256, whose `cursor` is 2, whose `epoch` is 9, whose `remove` is Dana's phone, whose `boxes` has only the one for X, and whose snapshot ID is one that has never been uploaded; sends it again with `request` changed to Q's SHA-256; then again with `cursor` changed to 3; after Taylor's phone has rotated the group's key and the group's latest sequence number is 4, sends it again with `cursor` changed to 4
- **THEN** the reasons of the four times are, in order, no such request, behind, key rotation needed and different member phones

#### Scenario: then, in order, key epoch, no snapshot, group full

- **WHEN** the size of the events Brisbane stores is only 199 bytes short of the limit, and the group's latest sequence number is n. Taylor's phone sends "Casey takes over Dana" with cursor n, its `epoch` being 3, its snapshot ID one that has never been uploaded, and its `events` the 200-byte E; sends it again with `epoch` changed to 2; then again with the snapshot ID changed to that of a complete snapshot from Taylor's phone for Casey's phone, covering sequence number n
- **THEN** the reasons of the three times are, in order, key epoch, no snapshot and group full; Dana's phone is still a member phone, and the key epoch is still 1

#### Scenario: a refused request uses up the nonce

- **WHEN** Taylor's phone sends "Casey takes over Dana" with `epoch` 3, and is refused, with the reason key epoch; the same request is sent again as it is
- **THEN** it is refused the second time, with the reason replayed

### Requirement: SHARING-305.1 A phone taken over has every request for this group refused, and the response says it was taken over

WHEN a request of the takeover API removes a phone (SHARING-300.1), the API SHALL, from that transaction on, refuse every request it sends for this group, with the reason not a member, the status code and body being exactly the same as those a phone that has never been a member phone gets (SHARING-257.1): uploading, downloading, the three snapshot requests, creating and revoking invites, listing, approving and rejecting requests, taking over, rotating the key, getting keys, listing member phones (sync's SYNC-310.1) and leaving; and record that it is a phone taken over in this group: when its uploads and downloads (sync's SYNC-49.3) are refused this way, the response also carries the header `x-replaced`, whose value is `takeover`, and it is from these two kinds of sync requests that the phone learns it is no longer a member (sync's SYNC-300.1, SYNC-330.2); when its other requests are refused this way, the responses do not carry this header, and the same holds for leaving, the responses being exactly the same as those other phones that are not member phones get (SHARING-85.1, SHARING-180.1, SHARING-262.1, sync's SYNC-110.1). So only that phone itself learns one thing more, from a group it already knew: that the group still exists, and that it was taken over; once the group is deleted, the header no longer appears. The API keeps this record until one of these two things happens: that phone becomes a member phone of this group again (SHARING-173.2, SHARING-300.1), or this group is deleted (SHARING-255.1); the cleanup does not delete it however much time has passed (sync's SYNC-141.6). A phone removed by a key rotation request (SHARING-250.1), a phone that left (SHARING-254.1) and a phone that has never been a member phone get responses that do not carry this header, uploads and downloads included; nor do the responses to a phone taken over's requests for other groups, or the responses it gets for a reason other than "not a member". Its device identity, and whether it is a member phone of other groups, do not change; it can still read invites and send requests, and once it is approved, or takes over someone else, it is a member phone of this group again.

#### Scenario: uploading and downloading after being taken over

- **WHEN** after "Casey takes over Dana", Dana's phone uploads an event to Brisbane, then downloads from cursor 0; a registered phone that has never been a member phone sends the same two requests
- **THEN** all four requests are refused, with the reason not a member (403), each body being `{"error":"not-a-member"}`; the two responses Dana's phone gets have the header `x-replaced: takeover`, and the ones the other phone gets do not have this header

#### Scenario: every request

- **WHEN** after "Casey takes over Dana", Dana's phone sends to Brisbane: an upload, a download, asking whether there is a snapshot, uploading a chunk of a snapshot, downloading a chunk of a snapshot, creating an invite, revoking an invite, listing requests, approving, rejecting, taking over, rotating the key, getting keys and leaving
- **THEN** all fourteen requests are refused, with the reason not a member (403), each body being `{"error":"not-a-member"}`; the responses to the upload and the download have `x-replaced: takeover`, and the other twelve do not have this header, the one to leaving included; apart from the records of these requests, the database is unchanged

#### Scenario: phones removed and phones that left do not have this header

- **WHEN** two other phones, X and Y, are also member phones of Brisbane; Taylor's phone removes X with a key rotation request, and Y leaves; X and Y each download Brisbane from cursor 0
- **THEN** the two are each refused, with the reason not a member, and neither response has `x-replaced`

#### Scenario: other groups and other responses

- **WHEN** Dana's phone is also a member phone of Tokyo; after "Casey takes over Dana", it uploads an event in Tokyo, downloads from a group that has not been created yet, then sends Brisbane a malformed download (`after=abc`)
- **THEN** Tokyo's event is stored; the other two responses are not a member and invalid body respectively, and neither has `x-replaced`

#### Scenario: one year later

- **WHEN** "Casey takes over Dana" is at T; cleanup at T+365D; after that, Dana's phone downloads Brisbane from cursor 0
- **THEN** it is refused, with the reason not a member, and the response still has `x-replaced: takeover`

#### Scenario: after becoming a member phone again

- **WHEN** after "Casey takes over Dana", Dana's phone sends a request under code A, and Taylor's phone uploads a complete snapshot for it and approves it; afterwards Taylor's phone removes Dana's phone with a key rotation request, and Dana's phone downloads Brisbane from cursor 0
- **THEN** it is refused, with the reason not a member, and the response has no `x-replaced`: this time it was removed

#### Scenario: coming back by taking over

- **WHEN** after "Casey takes over Dana", Dana's phone sends a request under code A, and Taylor's phone uploads a complete snapshot for it and sends a request of the takeover API whose `remove` is Casey's phone; afterwards Casey's phone and Dana's phone each download Brisbane from cursor 0
- **THEN** Casey's phone is refused, with the reason not a member, and the response has `x-replaced: takeover`; Dana's phone gets a page

#### Scenario: removed again after coming back by taking over

- **WHEN** after "Casey takes over Dana", Dana's phone sends a request under code A, and Taylor's phone uploads a complete snapshot for it and sends a request of the takeover API whose `remove` is Casey's phone, so Dana's phone has come back by taking over Casey's phone; Casey's phone downloads Brisbane, and the response has `x-replaced: takeover`; then Taylor's phone removes Dana's phone with a key rotation request, and Dana's phone downloads Brisbane from cursor 0
- **THEN** it is refused, with the reason not a member, and the response has no `x-replaced`: the API stopped recording that it had been taken over when it came back by taking over; when Casey's phone downloads again, the response still has `x-replaced: takeover`

#### Scenario: after the group is deleted

- **WHEN** after "Casey takes over Dana", Casey's phone and Taylor's phone leave in that order, and Brisbane is deleted; Dana's phone downloads Brisbane from cursor 0. Afterwards another phone creates a group with the same group ID, and Dana's phone downloads again
- **THEN** each of the two times it is refused, with the reason not a member, and neither response has `x-replaced`

### Requirement: SHARING-306.1 About taking over, the API additionally stores only which phone was taken over

The API SHALL store about a takeover only what SHARING-300.1 says: the events the request carries, the group's current member phones and key epoch, the new member phone's progress, the handover's code, the two device IDs, the sender's box public key, the key epoch and the box (SHARING-186.1), each key box's recipient device ID, key epoch, sender's box public key and box (SHARING-263.1), and the group ID and device ID of each phone taken over; it stores none of the SHA-256 of the request's content that the request carries, the content of the approved request, the boxes, public keys and events a refused takeover carries, or the request's other headers; the progress of a removed phone, and the snapshots, boxes and handovers for it, are not kept. The record of a phone taken over says neither which phone took it over nor when. The new group key, the values used to compute the salt and the invite's secret are in no request, so the API cannot open any box; which phone represents which member is written only in the encrypted events.

#### Scenario: the database after a takeover

- **WHEN** Taylor's phone sends "Casey takes over Dana", the request carrying `User-Agent: TaylorsPhone/1.0` and `X-Member-Name: Dana-Kim`
- **THEN** the content of B, BT and E can be found in the database, exactly one copy each, and K can be found too; request P, P's SHA-256, `TaylorsPhone` and `Dana-Kim` cannot be found

#### Scenario: the record of a phone taken over

- **WHEN** Dana's phone has downloaded Brisbane from cursor 0; Taylor's phone sends "Casey takes over Dana"
- **THEN** only one row in the database carries Brisbane's group ID together with the device ID of Dana's phone, and that row has no device ID of Casey's phone or of Taylor's phone

#### Scenario: a refused takeover

- **WHEN** Taylor's phone sends "Casey takes over Dana" with `epoch` 3; or with `boxes` also having one for Casey's phone
- **THEN** the content of the box, public key and events these two requests carry cannot be found in the database, whether as raw bytes, hexadecimal or Base64; there is no record of a phone taken over

### Requirement: SHARING-307.1 The same path with another method is not a request of the takeover API

IF a signed request goes to `/groups/<group ID>/requests/<device ID>/takeover` with a method other than `POST`, THEN the API SHALL treat it as a request whose path has no route, answer not found, and change no request and no member phone. The same holds for `HEAD`.

#### Scenario: other methods

- **WHEN** Taylor's phone sends `GET`, `HEAD`, `DELETE` and a `PUT` that carries a takeover's body to `/groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8/requests/7c9e6679-7425-40de-944b-e07fc1f90ae7/takeover`
- **THEN** each of the four requests gets not found (404), not any kind of refusal; request P is still there, Dana's phone is still a member phone, and Casey's phone is not

### Requirement: SHARING-308.1 A takeover and other requests that arrive together give the same result as ones that arrive one after another

WHEN a request of the takeover API for a group arrives together with another request for the same group: a request of the takeover API, an approval, rejection, key rotation or leave request, or an upload request, the API SHALL make the result the same as that of one of the orders of handling them one after another: the one placed later is checked against the group's state when it arrives, the reason it is refused for following SHARING-304.1's order, and a key rotation's or a leave's following SHARING-262.1's. So: of two takeovers, only one succeeds; the other gets not a member when the phone sending it was removed by the one that succeeded; no such request when the phone sending it is still a member phone and the two takeovers are for the same request; and behind when the two takeovers are for different requests and the phone sending it is still a member phone, because the one that succeeded stored new events and the group's latest sequence number grew (when the events it carries are all ones the group already has, the sequence number does not change, sync's SYNC-51.1, and the other then goes by the reasons that come later in the order). Of a takeover and an approval or rejection of the same request, only one succeeds; the other is refused, with the reason not a member when the phone sending it was removed by the takeover that succeeded, and otherwise no such request. Of a takeover and a key rotation that removes the same phone, only one succeeds: when the takeover comes first, the key rotation is refused, with the reason not a member when the phone sending it was removed by the takeover, and otherwise different member phones; when the key rotation comes first, the takeover is refused, with the reason not a member when the phone sending it was removed, and otherwise behind when the key rotation carried events, and different member phones when it carried none (SHARING-261.1). When the phone being taken over uploads at the same time: when the upload comes first and stores events the group does not have yet, the takeover is refused, with the reason behind; when what it uploads are all events the group already has, the sequence number does not change (sync's SYNC-51.1), and the upload and the takeover each succeed; when the takeover comes first, the upload is refused, with the reason not a member. When the phone being taken over leaves at the same time, either the phone has left and the takeover is refused, with the reason key rotation needed, or the takeover is done and the leave is refused, with the reason not a member. So the group never has events the phone taken over stored after the takeover, never has two phones that have each taken over the same phone, and never has a member phone missing its box or handover for that key epoch.

#### Scenario: two member phones at the same time let two new phones take over the same phone

- **WHEN** five groups each have three member phones, no events and two requests, with a complete snapshot for each requesting phone; in each group, two of the member phones each send, at the same time, a request of the takeover API with the same cursor, 0, and `epoch` 2, each for one of the requests, each with `remove` being the third and `boxes` having one for each member phone but the third
- **THEN** in each group, exactly one request gets the answer that the takeover is done, and the other is refused, with the reason behind; each group's key epoch is 2, its member phones are the original two and the phone of the request that succeeded, the request whose takeover was refused is still there, and the events are only those the request that succeeded carried

#### Scenario: a takeover and an approval of the same request at the same time

- **WHEN** five groups each have three member phones, no events, one request and a complete snapshot for it; one member phone sends a request of the takeover API whose `cursor` is 0, whose `epoch` is 2, whose `remove` is the third and whose `boxes` has one for each member phone but the third, and another at the same time sends the approval request
- **THEN** each group is one of these two: the takeover is done, the approval is refused, with the reason no such request, the third is not a member phone, and the key epoch is 2; or the request is approved, the takeover is refused, with the reason no such request, the third is still a member phone, and the key epoch is 1. In each of the two, the requesting phone is a member phone and has exactly one handover

#### Scenario: a takeover and an upload by the phone being taken over at the same time

- **WHEN** five groups each have two member phones, no events, one request and a complete snapshot for it; one member phone sends a request of the takeover API whose `cursor` is 0, whose `epoch` is 2, whose `remove` is the other and whose `boxes` has only the one for itself, and the other at the same time uploads a new event under key epoch 1
- **THEN** each group is one of these two: the takeover is done, the upload is refused, with the reason not a member, and the group's events are only those the takeover carried; or the upload is stored, the takeover is refused, with the reason behind, the other is still a member phone, and the key epoch is still 1

#### Scenario: a takeover and the leave of the phone being taken over at the same time

- **WHEN** five groups each have three member phones, no events, one request and a complete snapshot for it; one member phone sends a request of the takeover API whose `cursor` is 0, whose `epoch` is 2, whose `remove` is the third and whose `boxes` has one for each member phone but the third, and the third leaves at the same time
- **THEN** in each group, the third is not a member phone; either the takeover gets the answer that the takeover is done and the leave is refused, with the reason not a member, or the phone has left and the takeover is refused, with the reason key rotation needed, in which case the request is still there and the requesting phone is not a member phone

#### Scenario: two member phones approve the same takeover request at the same time

- **WHEN** five groups each have three member phones, no events, one request and a complete snapshot for it; in each group, two of the member phones, with the same cursor, 0, the same snapshot and `epoch` 2, each send at the same time a request of the takeover API for that request, each with `remove` being the third and `boxes` having one for each member phone but the third
- **THEN** in each group, exactly one request gets the answer that the takeover is done, and the other is refused, with the reason no such request; the key epoch is 2, the requesting phone has exactly one handover, and the events are only those the request that succeeded carried

#### Scenario: the phone being taken over sends a takeover at the same time

- **WHEN** five groups each have two member phones, no events and two requests, with a complete snapshot for each requesting phone; the two member phones each send, at the same time, a request of the takeover API with the same cursor, 0, and `epoch` 2, each for one of the requests, each with `remove` being the other member phone and `boxes` having only the one for itself
- **THEN** in each group, exactly one request gets the answer that the takeover is done, and the other is refused, with the reason not a member, the response not carrying `x-replaced` (SHARING-305.1: only uploads and downloads carry it); the member phones are the one that succeeded and the phone of the request its takeover was for

#### Scenario: a takeover and a rejection of the same request at the same time

- **WHEN** five groups each have three member phones, no events, one request and a complete snapshot for it; one member phone sends a request of the takeover API whose `cursor` is 0, whose `epoch` is 2, whose `remove` is the third and whose `boxes` has one for each member phone but the third, and another at the same time sends the rejection request for that request
- **THEN** each group is one of these two: the takeover is done, and the rejection is refused, with the reason no such request; or the request is rejected, the takeover is refused, with the reason no such request, the third is still a member phone, the key epoch is 1, and the requesting phone is not a member phone

#### Scenario: a takeover and a key rotation at the same time

- **WHEN** five groups each have three member phones, no events, one request and a complete snapshot for it; one member phone sends a request of the takeover API whose `cursor` is 0, whose `remove` is the third, whose `epoch` is 2 and whose `boxes` has one for each member phone but the third; another at the same time sends a key rotation request whose `remove` is also the third, whose `epoch` is 2 and whose `boxes` has one for each member phone but the third, carrying one event
- **THEN** in each group, the key epoch is 2 and the third is not a member phone, and each group is one of these two: the takeover is done, the key rotation is refused, with the reason different member phones, and the requesting phone is a member phone; or the key is rotated, the takeover is refused, with the reason behind, the request is still there, and the requesting phone is not a member phone

#### Scenario: a takeover and a key rotation that carries no events at the same time

- **WHEN** five groups each have three member phones, no events, one request and a complete snapshot for it; one member phone sends a request of the takeover API whose `cursor` is 0, whose `remove` is the third, whose `epoch` is 2 and whose `boxes` has one for each member phone but the third; another at the same time sends a key rotation request whose `remove` is also the third, whose `epoch` is 2 and whose `boxes` has one for each member phone but the third, carrying no events
- **THEN** each group is one of these two: the takeover is done, and the key rotation is refused, with the reason different member phones; or the key is rotated, the takeover is refused, with the reason different member phones, the response's `devices` being the two that stay, and the request is still there

#### Scenario: the phone being taken over uploads an event the group already has again at the same time

- **WHEN** five groups each have two member phones, one request and a complete snapshot for it, and the second phone has already uploaded event F, with sequence number 1; the first sends a request of the takeover API with cursor 1, whose `remove` is the second, and the second at the same time uploads F again
- **THEN** in each group, the takeover is done; the second's upload either gets F's original sequence number 1, or is refused, with the reason not a member; the group's events are F and the one the takeover carried

#### Scenario: the phone being taken over approves the same request at the same time

- **WHEN** five groups each have two member phones, no events, one request and a complete snapshot for it; the first sends a request of the takeover API whose `cursor` is 0, whose `epoch` is 2, whose `remove` is the second and whose `boxes` has only the one for itself, and the second at the same time sends the approval request for that request
- **THEN** each group is one of these two: the takeover is done, the approval is refused, with the reason not a member, and the requesting phone has exactly one handover; or the request is approved, the takeover is refused, with the reason no such request, and the second is still a member phone

### Requirement: SHARING-320.1 Choosing a member with a phone is taking over, and the request cannot be sent when no other phone can approve it

WHILE the form has a member with a phone chosen, the mobile app SHALL show, in place of "A member of this group has to approve your request.": when the card has other members with a phone besides, "Another member of this group has to approve your request. When they do, <member name>'s current phone will lose access to this group right away."; when the card has no other member with a phone, "No other member has joined this group from a phone, so no one can approve this request.", and disable "Send Request", tapping it doing nothing: only other members' phones can approve a takeover (SHARING-194.2). The member name is the one on the card. WHEN the user taps "Send Request" with a member with a phone chosen, and it is not stopped by SHARING-127.1 or the sentence above, the mobile app SHALL store and send the request as SHARING-134.2 says, and this request is a takeover request: the local data records that it is a takeover, and still does after the app is relaunched, and the content sent carries `takeover` (SHARING-135.2). It is sent as usual even when the name in the name field is the same name as a member on the card: SHARING-128.1 applies only while "New Member" is chosen. A request sent while "New Member" or a member without a phone is chosen is not a takeover request. A member with a phone is never chosen by default (SHARING-126.1): it is chosen only once the user taps it.

#### Scenario: choosing a member with a phone

- **WHEN** Taylor and Casey each have a phone on the card; the "Taylor, Already joined" row is tapped on Brisbane's form
- **THEN** above "Send Request" is "Another member of this group has to approve your request. When they do, Taylor's current phone will lose access to this group right away.", and "A member of this group has to approve your request." is not there; "Send Request" can be tapped

#### Scenario: sending a takeover request

- **WHEN** Taylor and Casey each have a phone on the card; the "Taylor, Already joined" row is tapped on Brisbane's form, and then "Send Request"
- **THEN** the API receives the request that sends a request; once it is decrypted, `memberId` is Taylor's member ID and `takeover` is `true`; Join Group shows "Waiting for Approval"

#### Scenario: no other phone can approve

- **WHEN** only Taylor has a phone on Brisbane's card; the "Taylor, Already joined" row is tapped on the form, then "Send Request"
- **THEN** above "Send Request" is "No other member has joined this group from a phone, so no one can approve this request."; "Send Request" is disabled, and after it is tapped, the API receives no further request, the local data has no request, and this phone has no device identity

#### Scenario: choosing back

- **WHEN** only Taylor has a phone on Brisbane's card; the "Taylor, Already joined" row is tapped on the form, and above "Send Request" is "No other member has joined this group from a phone, so no one can approve this request."; then "Casey" is tapped, and then "Send Request"
- **THEN** that sentence goes back to "A member of this group has to approve your request."; the request is sent, and the decrypted plaintext has no `takeover` field

#### Scenario: the name is the same name as the member to take over

- **WHEN** a phone whose name is "Taylor" opens Brisbane's link, Taylor and Casey each having a phone on the card; "Send Request" is tapped without choosing another row; then the "Taylor, Already joined" row is tapped, and "Send Request" is tapped
- **THEN** first "New Member" is chosen, "A member with this name already exists." shows under the name field, and nothing is sent (SHARING-128.1); once the other row is chosen, this sentence disappears, and the request is sent, a takeover request for Taylor

#### Scenario: still recorded after a relaunch

- **WHEN** Taylor and Casey each have a phone on the card; with no network, the "Taylor, Already joined" row is chosen and "Send Request" is tapped, Join Group is closed, and the app is relaunched; once there is a network, the request card is tapped on the Groups root screen, and then "Try Again"
- **THEN** once the request sent is decrypted, `memberId` is Taylor's member ID and `takeover` is `true`

### Requirement: SHARING-321.1 When a phone whose authorization has lapsed sends a request, it first gets a new device identity

WHEN, on a phone whose authorization has lapsed (SHARING-29.1), the user taps "Send Request" on the form and the tap is not blocked by SHARING-127.1, SHARING-128.1 or SHARING-320.1, or taps "Try Again" for an unsent request, the mobile app SHALL first get a new device identity for this phone, then go on as usual (SHARING-226.4, SHARING-134.2): the new device ID and seed are generated and stored as SHARING-20.1 says, the seed being saved to the secure store first; then, in one SQLite transaction, each shared ledger on this phone that is not yet a read-only copy is recorded as a read-only copy, with the reason authorization lapsed (sync's SYNC-301.1, SYNC-302.1), every request the local data stores is deleted except the one about to be sent again, and the device ID in the local data is replaced with the new one and the registered flag removed, with the clock offset unchanged. Those requests belong to the old device identity: this phone cannot get their results by asking, nor cancel them, and for those approved but not yet fully joined, it cannot open the handover for the old identity either. Before that transaction, for each request to be deleted, it first deletes what the secure store keeps under that request's code, whatever kind of request it is now: first every group key `join-keys.<code>` lists (SHARING-282.1 says which), and only once every one of them is deleted, `join-keys.<code>` itself. When any one of them cannot be deleted, it does not change its identity, and handles this as the case below in which something cannot be saved: no new seed has been generated yet at that point, the requests and `join-keys.<code>` are still there, and the next tap deletes again from the start. So wherever it stops, every key left is one that a request and its code still point at, and there is never a key whose origin cannot be found; those requests could never be done anyway. On the API, the old device identity may still be a member phone of some group and still have its requests stored: the members there remove it as usual (SHARING-270.2) or approve someone else taking it over. Once the change is made, this phone has a device identity, and its authorization is no longer lapsed: the requests that follow register first (SHARING-22.1) and are signed with the new device ID and the new public key, and the `boxKey` the request carries is derived from the new seed too (SHARING-136.1). The old device ID no longer appears in any request this phone sends: requests prepared with it before the identity change and not yet signed and sent, and requests about to be sent again (with the reason clock, SHARING-27.2; with the reason too many requests, SHARING-28.1), are not sent; the secure store's entries for other device IDs are left alone. Read-only copies, their reasons and the events waiting to upload do not change because of the device identity change (SYNC-302.1); when this phone is later approved to join, the imported snapshot replaces that group's copy as SHARING-289.6 says. Except at these two times, a phone whose authorization has lapsed does not change its device identity: not when the app opens, when an invite link is opened, when an export file is imported, or when other features are to send a request (SHARING-29.1, SHARING-106.3). IF any one of those secure store entries above cannot be deleted, the seed cannot be saved to the secure store, or that transaction cannot be saved, THEN the mobile app SHALL keep this phone's authorization lapsed as before, with the device ID, the shared ledgers and the requests unchanged, delete the new seed already saved to the secure store, and show the alert as SHARING-141.2 says. When "Try Again" is tapped for an unsent request, the earlier send by the old device identity may in fact have reached the API (SHARING-139.2): the retry uses the new device ID, so the API has two requests (SHARING-112.1), and members' phones list the two rows, with the same name and the same chosen member, unable to tell which is the old one. Each of the two can be handled as usual; once the person requesting sends again as below and is approved again, the device identity representing that member is the new one: when a member approves the old one, what joins is the old identity: this phone does not have its seed and cannot fully join for it (if the phone the export file came from is still there and still has the seed, that phone joins); the new one has by then chosen a member with a phone—or, if it is to be a new member, has the same name as that member—so if it is not a takeover request, it cannot be approved (SHARING-194.2), and when the requesting phone asks for the result, it asks the user to choose again (SHARING-212.2), and the user chooses "<name>, Already joined" instead to take that member over; for one that was a takeover request from the start, after that takeover the other request can no longer be approved (SHARING-194.2: its invite is waiting to be revoked), and once the invite is revoked (SHARING-284.1), the requesting phone learns, when it asks for the result, that the invite is no longer valid, and requests to take over again with a new invite. So when the two are each takeover requests, whichever one a member approves first, that device identity represents that member, and the other does not replace it afterwards.

#### Scenario: requesting after importing the old phone's export file

- **WHEN** a phone has imported Taylor's phone's export file, so its authorization has lapsed, its device ID is Taylor's phone's, and Brisbane is a read-only copy on it, with no events waiting to upload; it opens the link of Brisbane's new invite and taps "Send Request"
- **THEN** the API receives three requests, in order: the unsigned request that reads the invite, a `POST` to `/devices`, and the `PUT` that sends the request; the latter two have the same device ID, the one `expo-crypto`'s `randomUUID` gives, not Taylor's phone's; the secure store has an entry whose name contains the new device ID; Join Group shows "Waiting for Approval"; Brisbane is still a read-only copy, still with the reason authorization lapsed

#### Scenario: the request uses the new seed

- **WHEN** a phone has imported Taylor's phone's export file, so its authorization has lapsed, its device ID is Taylor's phone's, and Brisbane is a read-only copy on it, with no events waiting to upload; it opens the link of Brisbane's new invite and taps "Send Request", getting a new seed and a new device ID, the one `expo-crypto`'s `randomUUID` gives; the `PUT` that sends the request is then decrypted
- **THEN** the plaintext's `boxKey` is the public key of the box private key derived from the new seed; the device ID in the associated data is the new one

#### Scenario: a shared ledger that is not yet a read-only copy

- **WHEN** this phone has invited people to join its own group Paris, so Paris is a shared ledger; afterwards the secure store no longer has its seed, and the app has not synced Paris again since; Brisbane's link is opened, and "Send Request" is tapped
- **THEN** this phone's device ID is a new one; Paris is a read-only copy, with the reason authorization lapsed; from the tap on, the API receives no request for Paris

#### Scenario: a sync started during the identity change

- **WHEN** on a phone whose authorization has lapsed, Paris is not yet a read-only copy, and Brisbane is a read-only copy with two events waiting to upload, those of the invite it created itself and of the member Dana it added; it opens the link of Brisbane's new invite and taps "Send Request"; while the new seed has not yet been saved to the secure store, the user leaves the app and comes back, and the app starts syncing Paris (SYNC-89.4); afterwards "Cancel" is tapped in the "Replace This Copy?" alert
- **THEN** this phone's device ID is a new one, not yet registered; Paris is a read-only copy, with the reason authorization lapsed; from the tap on, the API receives no requests

#### Scenario: old requests are deleted

- **WHEN** the local data of a phone whose authorization has lapsed stores a request for Tokyo, waiting for approval; it opens Brisbane's link and taps "Send Request"
- **THEN** the local data has only Brisbane's request, and the Groups root screen has no request card for Tokyo; from the tap on, the API receives no request for code B

#### Scenario: no change at other times

- **WHEN** a phone whose authorization has lapsed relaunches the app, opens Brisbane's link to see the form, and closes it; afterwards it opens the link again and taps "Send Request"
- **THEN** after the form is closed, this phone's authorization has still lapsed, its device ID is the same as before, the secure store has no extra entries, and the API has received no further registration request; only after "Send Request" is tapped is the device ID replaced with a new one

#### Scenario: with a copy, it confirms only after the change

- **WHEN** on a phone whose authorization has lapsed, the read-only copy Brisbane has two events waiting to upload, those of the invite it created itself and of the member Dana it added; it opens the link of Brisbane's new invite and taps "Send Request"; "Cancel" is tapped in the alert
- **THEN** "Replace This Copy?" shows, with the message "If your request is approved, the group's version replaces the read-only copy on this phone. 2 changes made on this phone were never sent to the group and will be lost." (SHARING-226.4); after "Cancel" is tapped, the API has received only the request that reads the invite, and the local data has no request; this phone has a device identity, with a new device ID, not yet registered

#### Scenario: an old request approved but not yet fully joined

- **WHEN** this phone's secure store no longer has the seed; the local data stores a request with code B, and the secure store has `join-keys.<code B>` and Tokyo's group key of key epoch 1 that it lists, left behind when an approved request's joining stopped partway (SHARING-217.2); it opens Brisbane's link and taps "Send Request"
- **THEN** the local data has only Brisbane's request; the secure store has neither Tokyo's group key nor `join-keys.<code B>`; from the tap on, the API receives no request for code B

#### Scenario: no new seed is left when something cannot be saved

- **WHEN** a phone whose authorization has lapsed opens Brisbane's link and taps "Send Request"; the new seed is saved to the secure store, but that transaction of the local data cannot be saved
- **THEN** "Unable to Send Request" shows (SHARING-141.2); this phone's authorization has still lapsed, and its device ID is the same as before; the secure store has no extra entries; the API has received only the request that reads the invite

#### Scenario: the send by the old identity did in fact arrive

- **WHEN** Brisbane's member phones are Taylor's phone and another phone, which joined as the new member Dana; this phone requests to be Casey, who has no phone; the API accepted it, but the response did not reach the phone, so the request is still unsent; afterwards its secure store no longer has the seed; it taps "Try Again" for that request. Taylor's phone lists requests and approves the one with the old device ID; the new one's phone asks for the result, and the user chooses "Casey, Already joined" instead and sends again; Taylor's phone approves it
- **THEN** Taylor's phone first lists two requests, with the same name and the same chosen member, and different device IDs; after the old one is approved, the message of the new one's menu is "Casey has already joined from another phone. This request can't be approved."; the last approval is a takeover: `remove` is the old device ID, and Brisbane's member phones are Taylor's phone, the phone that joined as Dana and the new device ID, without the old device ID; this phone has fully joined, it is Casey, and the group key of Brisbane's key epoch 2 it stores is the same as Taylor's phone's

#### Scenario: each of the two taking over, the new one approved first

- **WHEN** another phone has joined Brisbane as the new member Dana, under an invite Taylor's phone stores; the request of the old device identity X to take over Dana, sent under that invite, did in fact reach the API; this phone no longer has the seed and taps "Try Again", and the new device identity N also sends a request to take over Dana; Taylor's phone approves N's, afterwards its request that revokes that invite does not succeed, X's request is still listed, and it then approves X's
- **THEN** N's takeover is done; X's cannot be approved, and no request of the takeover API is sent; N is still the one representing Dana

#### Scenario: the old request's keys cannot be deleted

- **WHEN** this phone's secure store no longer has the seed; the local data stores a request with code B, and the secure store has `join-keys.<code B>` and Tokyo's group key of key epoch 1 that it lists; at this time the secure store cannot delete entries, but can be written to; it opens Brisbane's link and taps "Send Request"; afterwards the secure store can delete again, and it taps again
- **THEN** the first time, "Unable to Send Request" shows, the device ID is the same as before, the request with code B, `join-keys.<code B>` and that key are all still there, the secure store has no extra entries, and the API has received no further requests; the second time, the request is sent, and neither of the two entries is there anymore

#### Scenario: a request the old identity is about to send again

- **WHEN** Dana's phone's clock is 10 minutes ahead of the API's time; it syncs Brisbane, and the download is refused, with the reason clock; before the phone sends again, the secure store no longer has the seed, and it sends a request to take over Dana with a new invite Taylor's phone created
- **THEN** it has got a new device identity; the refused download is not sent again, and afterwards the API receives no request carrying the old device ID

### Requirement: SHARING-322.1 When Approve is tapped for a takeover request, prepares the request of the takeover API, then sends it

WHEN the user taps "Approve" in the menu of a takeover request, the mobile app SHALL do SHARING-195.3's steps, not doing the next when the one before did not succeed, except that what it sends last is not the approval request: sync this shared ledger, and when this sync uploaded events, sync again; in one SQLite transaction, check again, by the local data at that moment, whether this request can be approved (SHARING-194.2), record this phone's cursor in this shared ledger, find the phones leaving and the phones staying, prepare the events (SHARING-323.1), and read out the snapshot's content (SHARING-197.1); upload that snapshot for the requesting phone; generate the new group key and seal the boxes (SHARING-324.1); send the request of the takeover API (SHARING-300.1): the path carries the group ID and the requesting device ID, `request` is the SHA-256 of the content of the request in that row when the menu opened, `cursor` is the cursor recorded in that transaction, that is, the sequence number that snapshot covers, `snapshotId` is that of the snapshot just uploaded, `epoch` is this phone's key epoch in this shared ledger (SYNC-94.1) plus 1, `remove` is the phones leaving, and `senderKey`, `box`, `boxes` and `events` are as SHARING-323.1 and SHARING-324.1 say. The phones leaving are every other phone in the roster at that moment that represents the chosen member (SYNC-251.2), whatever that entry's user ID; the phones staying are every remaining phone in the roster that represents some member, plus this phone itself; the requesting phone is counted on neither of the two sides. This phone sends no approval request, nor a separate key rotation request: removing the old phone, adding the new phone and rotating the key are one request. Before the API answers that the takeover is done, the local data does not change because of this takeover: the roster, the members, the events waiting to upload and this phone's key epoch all stay unchanged, and the secure store has no new group key. A phone that has already gone on syncing after the answer to continue from here (SYNC-173.2) is a phone that keeps up, and approves the takeover as usual; a phone still waiting for a snapshot follows SHARING-326.1.

#### Scenario: approving the takeover

- **WHEN** the new phone requests to take over Dana, and Taylor's phone approves the takeover
- **THEN** the API receives, in order: Brisbane's download; every chunk of the snapshot for N; one `POST /groups/<Brisbane's group ID>/requests/<N>/takeover`, whose `request` is the SHA-256 of that request's content, whose `cursor` equals the sequence number that snapshot covers, whose `snapshotId` is that snapshot's, whose `epoch` is 2, whose `remove` has only D, and whose `boxes` has only the one for this phone. The API receives neither an approval request nor a key rotation request

#### Scenario: before the API answers

- **WHEN** the new phone requests to take over Dana, and Taylor's phone approves the takeover; the API has not yet answered the request of the takeover API
- **THEN** the members on Members are still Taylor, Casey, Blake and Dana, and Dana's row has "Joined"; in the roster, D still represents Dana, and there is no entry for N; the local data has no events waiting to upload, and the secure store has no group key of Brisbane's key epoch 2

#### Scenario: another phone that stays

- **WHEN** another phone, E, has been approved to represent Casey, and Taylor's phone has synced; the new phone requests to take over Dana, and Taylor's phone approves the takeover
- **THEN** the `remove` of the request of the takeover API has only D, and its `boxes` are the two for this phone and E, with none for N

#### Scenario: two phones represent the same member

- **WHEN** Dana's phone has not joined Brisbane, and the roster has the entries of two other phones that each represent Casey; the new phone requests to take over Casey, and this phone approves the takeover
- **THEN** the `remove` of the request of the takeover API is those two phones, and its `boxes` has only the one for this phone

#### Scenario: uploading the phone's own changes before approving

- **WHEN** Taylor's phone added Dinner while it had no network; after it has a network, it lists requests and approves the takeover
- **THEN** before the request of the takeover API is sent, Dinner's event has been uploaded, and this phone has downloaded it too; that snapshot has Dinner, and the sequence number it covers is that of Dinner's event

#### Scenario: a phone that has gone on syncing

- **WHEN** Brisbane's events were all deleted in the cleanup, and Taylor's phone and Dana's phone have each fallen behind, Dana's phone having downloaded earlier, with a cursor not greater than Taylor's phone's; Taylor's phone syncs, gets the answer to continue from here, and goes on syncing; afterwards the new phone requests to take over Dana, and Taylor's phone approves the takeover
- **THEN** the API answers that the takeover is done; Dana's phone is not a member phone, and N is

### Requirement: SHARING-323.1 The events a takeover carries replace the old phone in the roster with the new phone

WHEN preparing the request of the takeover API, the mobile app SHALL make `events`, in order, these events, each with a new event ID, each encrypted with the new group key and the new key epoch as SYNC-67.1 says: the first event of this phone's own roster record, only when the roster in the local data does not have it yet, with the same content as in SHARING-196.2, so the snapshot's roster always has this approving phone (SHARING-218.1); the event of the requesting phone's roster record, whose record ID is the requesting device ID, representing the chosen member's member ID and the request's `userId` and `boxKey` (SYNC-250.2), carrying the version it is based on when the roster already has an entry for that phone; then, for each phone leaving, one event changing its roster record to represent no one, carrying the version it is based on, in ascending order of device ID (comparing device IDs as SYNC-1.1 does). There is no event of a member record: neither the chosen member's name nor their "whether it is removed from the group" changes, a phone represents them before and after the takeover, and they stay a member of the group throughout (SYNC-36.4). Each event's format version is 1, it is judged as one that can be applied, and its stamp is a new stamp taken with the corrected time and this phone's device ID (SYNC-2.1), one after another; the latest stamp the phone has seen is recorded as they are taken, and they are checked first as events waiting to upload are (SYNC-84.2, SYNC-85.3), as with the events an approval carries (SHARING-196.2). The snapshot uploaded for the requesting phone carries these events' records as SHARING-197.1 says, and uses the group key of this phone's current key epoch: the snapshot is uploaded before the request of the takeover API, when the group's key has not been rotated yet (SYNC-106.1).

#### Scenario: taking over Dana

- **WHEN** the phone's clock and the API's time are T+60,000, the new phone requests to take over Dana, and Taylor's phone approves the takeover
- **THEN** the roster already has this phone's entry, so the request of the takeover API has two events, which can be decrypted with the new group key and the associated data of key epoch 2, in order: the first event of roster record N, representing Dana's member ID, the new phone's user ID and its box public key, with no version it is based on; roster record D's event, changing its representation to representing no one, carrying the version it is based on. The milliseconds of the two stamps are each T+60,000, their device IDs are each this phone's, and the latter's counter is 1 above the former's; they cannot be decrypted with the group key of key epoch 1; there is no event of a member record

#### Scenario: two phones represent the same member

- **WHEN** the roster has the entries of two other phones that each represent Casey, and no entry for this phone; the new phone requests to take over Casey, and this phone approves the takeover
- **THEN** the request of the takeover API has four events, in order: this phone's own roster record, representing Taylor's member ID; the new phone's roster record, representing Casey's member ID; then, in ascending order of their device IDs, the events changing those two phones' roster records to represent no one, each carrying the version it is based on, the stamp of that phone's entry in the roster

#### Scenario: a phone that left comes back to take over

- **WHEN** the new phone was in Brisbane before, and N's entry in the roster represents no one; it requests to take over Dana, and Taylor's phone approves the takeover
- **THEN** roster record N's event carries the version it is based on, which is the stamp at which it was changed to represent no one

#### Scenario: the snapshot carries these records

- **WHEN** Taylor's phone approves the takeover of Dana
- **THEN** the snapshot for N can be decrypted with Brisbane's group key of key epoch 1; among its records, roster record N represents Dana and roster record D represents no one, the values and stamps of these two units being the same as those of the two events in the request of the takeover API; the member Dana's record is the same as Taylor's phone's original one

#### Scenario: this phone is not in the roster yet

- **WHEN** the roster has another phone's entry representing Casey, and no entry for this phone; the new phone requests to take over Casey, and this phone approves the takeover
- **THEN** the request of the takeover API has three events, in order: the first event of this phone's own roster record, representing Taylor's member ID, with no version it is based on; the new phone's roster record, representing Casey's member ID; the other phone's roster record, changed to represent no one, carrying the version it is based on, the stamp of its entry in the roster

### Requirement: SHARING-324.1 On a takeover, the new group key is sealed in boxes for the phones staying and the new phone

WHEN preparing the request of the takeover API, the mobile app SHALL use 32 bytes that `expo-crypto` gives as the new group key, a new one each time "Approve" is tapped; `boxes` is a box sealed as SHARING-272.1 says for each phone staying, this phone having one too, and neither the phones leaving nor the requesting phone having one; `senderKey` is this phone's box public key; `box` is a box sealed for the requesting phone as SHARING-198.1 says, in which the last line of the context is the new key epoch, and whose content is every group key from that snapshot's key epoch to the new key epoch, in ascending order of epoch, with the new one last. So with the same box, the requesting phone can open the snapshot and can also decrypt the events after the takeover; the phones leaving have no key after the previous one, and the request has no box they can open. IF this phone has no group key of the current key epoch, THEN the mobile app SHALL not upload the snapshot, nor send the request of the takeover API (SHARING-326.1).

#### Scenario: the new phone can open it

- **WHEN** the new phone requests to take over Dana, and Taylor's phone approves the takeover
- **THEN** opening `box` with the new phone's box private key, the request's `senderKey`, the handover salt derived from S, and the context of the four lines `shared-expense/invite/handover/v1`, code A, Brisbane's group ID and `2` gives `{"keys":[{"epoch":1,"key":"<Brisbane's group key of key epoch 1>"},{"epoch":2,"key":"<64 lowercase hexadecimal characters>"}]}`; the key of key epoch 2 is the 32 bytes that `expo-crypto` gave, not the key of key epoch 1

#### Scenario: the phones staying can open it

- **WHEN** another phone, E, represents Casey; Taylor's phone approves the takeover of Dana
- **THEN** opening the box for E with E's box private key, the request's `senderKey`, the salt derived from Brisbane's group key of key epoch 1, and the context of the four lines `shared-expense/group-key/rotation/v1`, Brisbane's group ID, E and `2` gives `{"keys":[{"epoch":2,"key":"<the new group key>"}]}`, the same key as that of key epoch 2 in `box`; opening the box for this phone itself with this phone's box private key, the same `senderKey` and salt, and that context with this phone's device ID in place of E gives the same content

#### Scenario: the old phone cannot open them

- **WHEN** Taylor's phone approves the takeover of Dana
- **THEN** `boxes` has none for D and none for N; neither `box` nor any box in `boxes` can be opened with the box private key of Dana's phone

#### Scenario: new each time

- **WHEN** the first time the takeover is approved, the API answers 500; "Approve" is tapped again
- **THEN** the group keys of key epoch 2 that opening the `box` of the two requests of the takeover API gives are different

### Requirement: SHARING-325.1 Once the API answers that the takeover is done, stores the new group key, then syncs

WHEN the API answers that the takeover is done, the mobile app SHALL store the new group key for this shared ledger as SYNC-94.1 says, with the key epoch being the response's `epoch`, then sync this shared ledger once: it downloads the events it has just sent and applies them as usual (SYNC-28.4), and only then is the roster changed in the local data; then it lists requests again (SHARING-190.2). Afterwards, the chosen member is still a member of the group, not a former member, and Members lists them as usual; whether their row has the second line follows GROUPS-24.5: it does, unless the requesting phone's user ID is the same as this phone's (sync's SYNC-251.2); their name, payments and shares do not change (GROUPS-66.1); in the roster, the phone representing them is the requesting phone, and the phones leaving represent no one; invites earlier than this takeover are revoked (SHARING-284.1), and the card is updated as usual (SHARING-109.2). IF the new group key cannot be saved to the secure store, THEN the mobile app SHALL sync as usual: it gets this key back with the box for itself (SHARING-278.2).

#### Scenario: after the takeover is done

- **WHEN** there is Dinner, paid by Dana and shared by Taylor, Casey, Blake and Dana; the new phone requests to take over Dana, Taylor's phone approves the takeover, and the API answers that the takeover is done
- **THEN** the members on Members, from top to bottom, are still "Taylor (You)", "Casey", "Blake" and "Dana", and Dana's row has "Joined"; Dinner is still "Paid by Dana"; there is no requests section; the secure store has `group-key.<Brisbane's group ID>.2`; in the roster, N represents Dana, and D represents no one

#### Scenario: invites earlier than the takeover are revoked

- **WHEN** the new phone requests to take over Dana, and Taylor's phone approves the takeover; the API answers that the takeover is done, and the sync that follows then ends
- **THEN** the API receives a `DELETE` with no body to `/groups/<Brisbane's group ID>/invites/3q2-7wEjRWeJq83vEjRWeA` (SHARING-284.1)

#### Scenario: bookkeeping with the new key afterwards

- **WHEN** the new phone requests to take over Dana, and Taylor's phone approves the takeover; after the API answers that the takeover is done and Taylor's phone stores the group key of key epoch 2, Lunch is added, and a sync runs
- **THEN** the upload request's key epoch is 2, and that event can be decrypted with the new group key

#### Scenario: the answer does not arrive

- **WHEN** the new phone requests to take over Dana, and Taylor's phone approves the takeover; the takeover is done on the API, the key epoch becoming 2, but the response does not reach the phone; the app is relaunched afterwards
- **THEN** first "Unable to Approve" shows, with the message "Connect to the internet and try again." (SHARING-326.1); after the relaunch, this phone gets the box for itself, stores the group key of key epoch 2, and in the roster, N represents Dana

#### Scenario: the key cannot be saved

- **WHEN** the new phone requests to take over Dana, and Taylor's phone approves the takeover; the API answers that the takeover is done, the key epoch becoming 2, but the secure store cannot be written to at that moment; once it recovers, the app is relaunched
- **THEN** after the relaunch, the secure store has the group key of key epoch 2, and in the roster, N represents Dana

### Requirement: SHARING-326.1 Explains why when the takeover does not succeed, and the request is still there

IF the takeover is not done, THEN the mobile app SHALL not change the local data because of it, keep the received request, and explain and handle it as SHARING-200.2 says—where that requirement speaks of the approval request, here it is the request of the takeover API, and the alert's title is "Unable to Approve" all the same—with only these differences. When, after the last sync before the approval ends, this shared ledger is waiting for a snapshot (SYNC-165.1), it uploads no snapshot and sends no request of the takeover API, and the message is "This phone is still catching up with this group, so it can't approve this request yet. If <member name>'s old phone is the only other phone in this group, remove <member name> from the group and send a new invite link. When they ask to join as a new member named <member name>, choose Add Back.", the member name being the chosen member's: a phone waiting for a snapshot cannot make the snapshot for the new phone; when that sync gets no response and this shared ledger was already waiting for a snapshot before it, it is this sentence too, not the sentence for no network, since it could not approve even with a network; once it removes that member (SHARING-270.2, without needing to catch up), it can go on syncing after the answer to continue from here, and the person coming back requests again as a new member with a new invite, whose name must be the same as that former member's name for the approving member to be asked whether to add them back (SHARING-288.1): after "Add Back" is tapped, they are the original member, with the member ID unchanged and their earlier payments and shares all under their name; with a different name, another member is added. When the API refuses the takeover, with the reason behind, it syncs again and checks again in one transaction: only when this request can still be approved, and the phones leaving, the phones staying and this phone's key epoch are all the same as when preparing the request, does it send again with the same snapshot, the same events and the same boxes, `cursor` being the one recorded this time; when any one of them differs, it does not send again: when it can no longer be approved, the message is the sentence for that reason in SHARING-194.2, and otherwise the sentence for other cases. One takeover sends again this way at most two times. When the API refuses the takeover, with the reason no snapshot, it also first syncs again and checks the same items again in one transaction, and only when they are all the same does it read out and upload a snapshot again and send again with the same events and the same boxes, `snapshotId` being the new snapshot's and `cursor` the one recorded this time; when any one of them differs, it does not send again, as above, and when it is refused again, it falls under other cases. So the snapshot, the events and the boxes sent again because of behind or no snapshot are prepared from the same roster and the same new key as those of the refused request; the one redone for the reason clock or for a change of the clock offset is prepared anew as SHARING-395.1 says, and after the redo, the "when preparing the request" this requirement speaks of refers to the redone one. When the API refuses the takeover, with the reason different member phones or key epoch, it does not send again, and it falls under other cases, with the message "Something went wrong. Try again later."; when the user taps "Approve" again, it starts over from the beginning. When this phone has no group key of the current key epoch (SHARING-324.1), it falls under other cases too. A takeover is never refused with the reason member phones full (SHARING-302.1). When the request of the takeover API has not finished receiving its response 60 seconds after it was sent, it gives the request up as SHARING-204.1 says, and treats it as having got no response.

#### Scenario: no network

- **WHEN** the phone has no network, and the row of the new phone's request to take over Dana is still there; "Approve" is tapped in its menu
- **THEN** "Unable to Approve" shows, with the message "Connect to the internet and try again."; that row is still there; the roster in the local data is unchanged, and there are no events waiting to upload

#### Scenario: this phone is waiting for a snapshot

- **WHEN** Taylor's phone has fallen behind, and Brisbane is waiting for a snapshot; among the received requests is the new phone's request to take over Dana, and "Approve" is tapped in its menu
- **THEN** the API receives Brisbane's download and the request that asks whether there is a snapshot, and receives neither the snapshot's chunks nor a request of the takeover API; "Unable to Approve" shows, with the message "This phone is still catching up with this group, so it can't approve this request yet. If Dana's old phone is the only other phone in this group, remove Dana from the group and send a new invite link. When they ask to join as a new member named Dana, choose Add Back."; that row is still there

#### Scenario: waiting for a snapshot, and no network either

- **WHEN** Brisbane is waiting for a snapshot, and afterwards the phone has no network; "Approve" is tapped in the menu of the new phone's request to take over Dana
- **THEN** "Unable to Approve" shows, with the message "This phone is still catching up with this group, so it can't approve this request yet. If Dana's old phone is the only other phone in this group, remove Dana from the group and send a new invite link. When they ask to join as a new member named Dana, choose Add Back.", not "Connect to the internet and try again."; that row is still there

#### Scenario: another member has already handled it

- **WHEN** the API refuses the request of the takeover API, with the reason no such request; afterwards, when requests are listed, there are no requests on the API
- **THEN** "Unable to Approve" shows, with the message "This request has already been answered."; Members has no requests section

#### Scenario: syncing again and sending again when behind

- **WHEN** the new phone requests to take over Dana, and Taylor's phone approves the takeover; the API refuses the first request of the takeover API, with the reason behind, and Brisbane has one more event at that time, an expense from another phone
- **THEN** no alert shows; the API then receives Brisbane's download and the second request of the takeover API, whose `cursor` is 1 above the first's, and whose `snapshotId`, `epoch`, `remove`, `box`, `boxes` and `events` are the same as the first's; after the API answers that the takeover is done, in the roster, N represents Dana

#### Scenario: behind, and the roster has changed too

- **WHEN** the API refuses the first request of the takeover API, with the reason behind, and Brisbane has one more event at that time, of another phone, E, being approved to represent Casey
- **THEN** the API then receives Brisbane's download, and receives no second request of the takeover API; "Unable to Approve" shows, with the message "Something went wrong. Try again later."; that row is still there, and when "Approve" is tapped again, `boxes` has one for E

#### Scenario: it can no longer be approved after the sync

- **WHEN** the new phone requests to take over Dana; the sync after "Approve" is tapped downloads the events of Dana's phone leaving and of Dana being removed from the group, and the request that revokes that invite has not succeeded yet (SHARING-284.1)
- **THEN** the API receives neither the snapshot's chunks nor a request of the takeover API; the message is "The member this request chose is no longer in this group. This request can't be approved."

#### Scenario: behind every time

- **WHEN** the API refuses the request of the takeover API every time, with the reason behind
- **THEN** the API receives three requests of the takeover API in all; afterwards "Unable to Approve" shows, with the message "Something went wrong. Try again later."

#### Scenario: other cases

- **WHEN** the API refuses the request of the takeover API, with the reason different member phones; or with the reason key epoch; or answers 500; or this phone's secure store has no group key of its key epoch in Brisbane
- **THEN** in each case, "Unable to Approve" shows, with the message "Something went wrong. Try again later."; that row is still there; in the first three, the API receives only one request of the takeover API, and in the last one, it receives none

#### Scenario: the takeover never gets a response

- **WHEN** the row of the new phone's request to take over Dana is there; "Approve" is tapped in its menu, and the API accepts the request of the takeover API but never answers; 50 seconds pass; another 15 seconds pass
- **THEN** at 50 seconds, that row is "Dana K." and "Approving…"; after another 15 seconds, "Unable to Approve" shows, with the message "Connect to the internet and try again."

#### Scenario: uploading again and sending again when there is no snapshot

- **WHEN** the API refuses the first request of the takeover API, with the reason no snapshot; neither the roster nor the key epoch has changed
- **THEN** no alert shows; the API then receives Brisbane's download, another snapshot's chunks and the second request of the takeover API, whose `snapshotId` is the new snapshot's, and whose `epoch`, `remove`, `box`, `boxes` and `events` are the same as the first's; when the API refuses again, with the reason no snapshot, "Unable to Approve" shows, with the message "Something went wrong. Try again later.", and the API has received two requests of the takeover API in all

#### Scenario: the takeover is done, but the response does not arrive

- **WHEN** the new phone requests to take over Dana, and Taylor's phone approves the takeover; the API has done the takeover, but the response did not reach Taylor's phone; the app is relaunched afterwards
- **THEN** first "Unable to Approve" shows, with the message "Connect to the internet and try again.", and in the local data the roster is unchanged, D still representing Dana with no entry for N, and the key epoch is still 1; the sync after the relaunch gets back the box for this phone (SHARING-278.2), the key epoch is 2, in the roster N represents Dana and Dana's old phone represents no one, and Members does not have that request

#### Scenario: after the sync, the invite has already been revoked

- **WHEN** the new phone requests to take over Dana; when this phone syncs, it downloads the events of Dana's phone leaving and of Dana being removed from the group, and the request that revokes that invite succeeds
- **THEN** Members does not have that request; if "Approve" is tapped in a menu that was already open before the revocation succeeded, "Unable to Approve" shows, with the message "This request has already been answered." (SHARING-200.2)

### Requirement: SHARING-327.1 A takeover's keys and member leave the phone only as ciphertext

The mobile app SHALL not put the new group key, the previous group key used to compute the salt and that salt, the chosen member's member ID and name, the request's name, the request's user ID and box public key, the invite's secret, the request key or the handover salt in plaintext into any request: none of them is in the URL, the signed fields or the body, whether as raw bytes, hexadecimal or Base64. The API learns only from the path, `remove` and `boxes` which phone joins, which leave and which stay; for a takeover request, when the name written as JSON is within 55 bytes, the ciphertext is as long as other requests'; when it is longer, the API knows from the length only that it is a takeover request or that the name is long (SHARING-135.2).

#### Scenario: requesting a takeover and approving the takeover

- **WHEN** Brisbane has the member Danielle Montgomery, whose phone has joined; the new phone requests to take over Danielle Montgomery, with the name "Dana K."; Taylor's phone lists requests and approves the takeover
- **THEN** none of "Dana K.", "Danielle Montgomery", Danielle Montgomery's member ID, the new phone's user ID and box public key, Brisbane's group keys of key epochs 1 and 2, the salts derived from them, S, the request key and the handover salt can be found in any request the phones send to the API

### Requirement: SHARING-328.1 (manual) Three real phones: after a takeover, the old phone loses access right away, and the new phone is that member

WHEN a member on a real phone approves another real phone taking over the member of the third real phone, the mobile app SHALL make the new phone have all of that group's data and be that original member; from that moment on, the old phone receives none of the group's later changes, and the group on it becomes a read-only copy at its next sync, with a banner saying it was taken over (sync's SYNC-330.2).

#### Scenario: iPhone and Android each as the new phone and the old phone

- **WHEN** on three phones with builds installed that connect to the same environment, the first two are already in the same shared ledger with a few expenses: the first creates a new invite on Members and shares the link; the third opens the link, chooses the row of the second's member ("Already joined"), and sends the request; the first opens Members, taps that request, and taps "Approve"; the third switches the app to the background and back; the first and the third each add an expense, and each opens the app again; the second switches the app to the background and back, then tries to add an expense to this group. Afterwards, this is done again with the second and the third swapped
- **THEN** on the first, the request's row has "Wants to take over" followed by that member's current name, and the menu's message is "<request's name> wants to take over <member name>. <member name>'s current phone will lose access to this group right away." (groups' GROUPS-131.2, GROUPS-132.2); after the approval, its Members still has only the original members, and the row of the member taken over still has its second line, "Joined", "Last synced today" or "Last synced " followed by a date (GROUPS-24.5). The Groups root screen of the third shows that group, its own row on Members is that member's name and "(You)", and the expenses that member paid before are still under that member's name; the expenses the first and the third each added are on the other's phone too. After the second comes back to the app, the group's card shows "Read-only copy", and the screen shows "Another phone took over your place in this group. This copy is read-only and won't update.", without the two new expenses, and this group cannot be chosen on New Expense

### Requirement: SHARING-330.1 After a takeover, the new phone is the original member

WHEN the phone approved to take over has fully joined (SHARING-216.1 to SHARING-219.2), and the member phones staying have each synced, the mobile app SHALL make this shared ledger exactly the same on every phone (each item sync's SYNC-91.1 lists), the chosen member still being the original one: their member ID and name do not change, the group gains no member, and no one becomes a former member; their earlier payments and shares are still under their name, and on Balances each person's paid, share and net are the same as before the takeover; on the new phone their row is their name followed by " (You)", and on other member phones their row has its second line (GROUPS-24.5; a member phone whose user ID is the same as the new phone's has none, sync's SYNC-251.2). Other member phones have every expense the new phone adds, and the new phone also has every expense other member phones add. The new phone does not carry over the old phone's device ID, events waiting to upload or records of events not applied (ADR-0047): in the events it writes, the stamps' device ID is its own. When the new phone already had a copy of this group, the imported snapshot replaces it (SHARING-289.6). The old phone taken over can later request again with a new invite link, as any other phone can (SHARING-305.1).

#### Scenario: the new phone is Dana

- **WHEN** there is Supper, which Dana paid 80.00 USD for, shared by Taylor, Casey, Blake and Dana; the new phone requests to take over Dana, the request's name being "Dana K."; Taylor's phone approves the takeover, the new phone learns the result and joins, and each of the two phones syncs
- **THEN** on the new phone, Brisbane's members are, in order, Taylor, Casey, Blake and Dana, with no member named "Dana K." and no former member; Dana's member ID is the original one, and on each of the two phones the user ID stored for Dana is the new phone's, so on the new phone Dana is "Dana (You)", and on Taylor's phone Dana's row has its second line (GROUPS-24.5); Brisbane's data is exactly the same on the two phones, and the same as on Taylor's phone before the takeover: Supper is still paid by Dana, and each person's paid, share and net have not changed

#### Scenario: bookkeeping on each phone afterwards

- **WHEN** after the new phone takes over Dana, approved by Taylor's phone, and joins, the new phone adds Lunch in Brisbane, Taylor's phone adds Taxi, and each of the two phones syncs two times
- **THEN** each of the two phones has Lunch and Taxi, one of each; the stamp of Lunch's event has the device ID N; on the API, the key epoch of each of those two events is 2

#### Scenario: the old phone

- **WHEN** after the new phone takes over Dana, approved by Taylor's phone, and joins, the new phone adds Lunch in Brisbane, Taylor's phone adds Taxi, and each of the two phones syncs two times; then Dana's phone relaunches the app, and tries to add an expense in Brisbane
- **THEN** the API refuses its download, with the reason not a member; Brisbane is a read-only copy, with the banner "Another phone took over your place in this group. This copy is read-only and won't update." (groups' GROUPS-155.5), has neither Lunch nor Taxi, and has no "Add expense"; the secure store has no group key of Brisbane

#### Scenario: the new phone that imported the old phone's export file

- **WHEN** the new phone first imports the export file of Dana's phone, which holds the personal expense Coffee; after the import Brisbane is a read-only copy, with the reason authorization lapsed, and has one event waiting to upload; the new phone opens the link of Brisbane's new invite, chooses the "Dana, Already joined" row, taps "Send Request", and taps "Send Request" in "Replace This Copy?"; Taylor's phone approves the takeover, and the new phone learns the result
- **THEN** on the new phone, Brisbane is a shared ledger, not a read-only copy, and Members has "Dana (You)"; that event waiting to upload is gone, without being uploaded; Coffee is still there; the expenses it adds in Brisbane afterwards are uploaded as usual, and Taylor's phone receives them

#### Scenario: the old phone takes over again and is back

- **WHEN** after the new phone takes over Dana, Dana's phone, with a new invite Taylor's phone creates, chooses the "Dana, Already joined" row and sends a request; Taylor's phone approves the takeover; each of the three phones opens the app once
- **THEN** on Dana's phone, Brisbane is a shared ledger again, and Members has "Dana (You)"; on the new phone it becomes a read-only copy, whose banner is "Another phone took over your place in this group. This copy is read-only and won't update." (groups' GROUPS-155.5); Taylor's phone's Members still has four members, and the only entry in the roster that represents Dana is D

### Requirement: SHARING-363.1 The pairing code is `semove1-`, the move ID and the new phone's box public key

WHEN a pairing code is written from a move ID and a box public key, the domain package SHALL return `semove1-<move ID>-<the public key's 64 lowercase hexadecimal characters>`, 137 characters in all; it throws an error, and writes no pairing code, when the move ID is not 64 lowercase hexadecimal characters or the public key is not 32 bytes (SHARING-15.1). WHEN reading whether a text is a pairing code, the domain package SHALL first remove every whitespace character in it (spaces, tabs and newlines); when what remains is exactly the form above, it is a pairing code, and what is returned is its move ID and the public key's 32 bytes; otherwise it is not a pairing code. Uppercase hexadecimal characters, a different prefix and extra characters each make it not a pairing code. A pairing code is not a link, and holds nothing secret: the move ID is only the room's name, and the public key can be given to anyone.

#### Scenario: writing

- **WHEN** the move ID is `ab` repeated 32 times (64 characters), and the public key is `0faa684ed28867b97f4a6a2dee5df8ce974e76b7018e3f22a1c4cf2678570f20`
- **THEN** the pairing code is `semove1-abababababababababababababababababababababababababababababababab-0faa684ed28867b97f4a6a2dee5df8ce974e76b7018e3f22a1c4cf2678570f20`

#### Scenario: read back, with extra whitespace from pasting

- **WHEN** reading the pairing code `semove1-abababababababababababababababababababababababababababababababab-0faa684ed28867b97f4a6a2dee5df8ce974e76b7018e3f22a1c4cf2678570f20`; or that code with one extra space and one extra newline at each end; or that code with an extra newline after the 40th character
- **THEN** each is a pairing code, the move ID being `ab` repeated 32 times, and the public key `0faa684ed28867b97f4a6a2dee5df8ce974e76b7018e3f22a1c4cf2678570f20`

#### Scenario: not a pairing code

- **WHEN** reading an empty string; one starting with `semove2-` and otherwise the same; one whose move ID is one character short; one whose public key has one extra character; one with a character of the move ID changed to an uppercase `A`; one with the `-` in the middle changed to `_`; one with an extra `!` at the end; `https://api.example.com/t#0123456789ABCDEFGHJKMNPQRSTV`; or the invite link `https://api.example.com/i/3q2-7wEjRWeJq83vEjRWeA#3q2-7wEjRWeJq83vEjRWeA`
- **THEN** none is a pairing code

#### Scenario: cannot be written

- **WHEN** a pairing code is written with a move ID of 63 characters, a move ID with uppercase letters, or a public key of 31 bytes or 33 bytes
- **THEN** each throws an error

### Requirement: SHARING-364.1 The verification code is six digits computed from 4 random bytes, and a salt is derived from it

WHEN computing a verification code from 4 random bytes, the domain package SHALL read them as a big-endian 32-bit unsigned integer: when it is less than 4,294,000,000, the verification code is the remainder of dividing it by 1,000,000, written as six decimal digits, padded with `0` in front; otherwise there is no verification code, and the caller computes again with 4 new random bytes. So each of `000000` to `999999` is equally likely. It throws an error when there are not exactly 4 bytes (SHARING-15.1). WHEN reading whether a text is a verification code, the domain package SHALL say it is one only when it is exactly six characters from `0` to `9`. WHEN deriving a box's salt from a verification code, the domain package SHALL derive it as SHARING-12.1 says: the key material is those six characters, the purpose is `shared-expense/transfer/verification/v1`, and there is no salt.

#### Scenario: computing the verification code

- **WHEN** the random bytes are `00000000`, `0001e240`, `000f4240`, `075bcd15` or `fff13d7f`
- **THEN** the verification codes are `000000`, `123456`, `000000`, `456789` and `999999` respectively

#### Scenario: a number too large starts over

- **WHEN** the random bytes are `fff13d80` or `ffffffff`
- **THEN** in each case there is no verification code

#### Scenario: random bytes of the wrong length

- **WHEN** a verification code is computed from 3 or 5 bytes
- **THEN** each throws an error

#### Scenario: whether it is a verification code

- **WHEN** reading `482915`, `000000`; `48291`, `4829150`, `48291a`, `482 915`, `４８２９１５` (full-width digits) or an empty string
- **THEN** only the first two are verification codes

#### Scenario: salt

- **WHEN** the verification code is `482915`; or `482916`
- **THEN** the salts are `064d81aca8809e59e46933b576c4b241c2b6350bac82892504e73fc82c21a5dc` and `c7b904921cdea336271bea031b2cd23ef9319be2e6ce8f58db1091203c79269f` respectively

### Requirement: SHARING-365.1 The bundle key is sealed in a box for the new phone, and the box cannot be opened with a wrong verification code

WHEN the old phone's box private key, the new phone's box public key, a move ID, a verification code, a nonce and a 32-byte bundle key are given, the domain package SHALL seal the bundle key into a box (SHARING-8.1): the context is the bytes of the ASCII `shared-expense/transfer/key/v1`, a newline (`0x0a`) and the move ID, joined together; the salt is the one derived from the verification code (SHARING-364.1); it throws an error when the bundle key is not 32 bytes, the move ID is not 64 lowercase hexadecimal characters, or the verification code is not six digits. WHEN the new phone opens a box with its own box private key, the old phone's box public key, a move ID and a verification code, the domain package SHALL return those 32 bytes when the box was sealed with the same move ID and verification code, for this private key's public key, and what it holds is exactly 32 bytes; in any other case it reports that it cannot be decrypted, and returns no content (SHARING-10.1, SHARING-11.1).

#### Scenario: the sealed box

- **WHEN** the old phone's box private key is 32 `0x11` bytes, the new phone's box private key is 32 `0x22` bytes (its public key being `0faa684ed28867b97f4a6a2dee5df8ce974e76b7018e3f22a1c4cf2678570f20`), the move ID is `ab` repeated 32 times, the verification code is `482915`, the nonce is 24 `0x33` bytes, and the bundle key is 32 `0x44` bytes
- **THEN** the box is `0133333333333333333333333333333333333333333333333319579c675ded5f2050f6543e9f1bd55d63df934733acef1bd01cad5b8b3bdf30b1723fc4351f5273487b060a32c76b12`, 73 bytes in all

#### Scenario: the new phone opens it

- **WHEN** the new phone opens the box `0133333333333333333333333333333333333333333333333319579c675ded5f2050f6543e9f1bd55d63df934733acef1bd01cad5b8b3bdf30b1723fc4351f5273487b060a32c76b12` with its box private key, 32 `0x22` bytes, the old phone's public key `7b4e909bbe7ffe44c465a220037d608ee35897d31ef972f07f74892cb0f73f13`, the move ID `ab` repeated 32 times, and the verification code `482915`
- **THEN** it gets 32 `0x44` bytes

#### Scenario: cannot be opened

- **WHEN** when opening it, the verification code is `482916`; or the move ID is `ac` repeated 32 times; or the old phone's public key is replaced by the new phone's own; or it is opened with the old phone's private key; or the box's last byte has been altered; or the box is 0 bytes; or the old phone's public key is 32 `0x00` bytes
- **THEN** in each case, it reports that it cannot be decrypted

#### Scenario: what it holds is not 32 bytes

- **WHEN** a box sealed with the same context and salt holds 31 bytes
- **THEN** it reports that it cannot be decrypted

#### Scenario: cannot be sealed

- **WHEN** when sealing, the bundle key is 31 bytes; or the verification code is `48291`; or the move ID is 63 characters
- **THEN** each throws an error

### Requirement: SHARING-334.1 The bundle is a run of bytes joining the version, the group keys and the export file

WHEN an export file's bytes and a set of group keys are written as a bundle, the domain package SHALL return bytes that are, in order: a one-byte format version `0x01`; 4 bytes, the length of the next part, big-endian; the group keys' part, which is the UTF-8 encoding of JSON (`JSON.stringify`, with no extra spaces) whose content is `{"keys":[…]}`, each item being `{"groupId":"<group ID>","epoch":<key epoch>,"key":"<that key's 64 lowercase hexadecimal characters>"}`, in ascending order of group ID (comparing character by character), and those of the same group in ascending order of key epoch; and last, the export file's bytes. WHEN reading whether a run of bytes is a bundle, the domain package SHALL return its group keys and the export file's bytes only when all of these hold: the first byte is `0x01`; the length the next 4 bytes give is not larger than the bytes remaining; that part is UTF-8 JSON, exactly as above, with no other fields, the group IDs being lowercase version 4 UUIDs, the key epochs integers between 1 and 9,007,199,254,740,991, and the keys 64 lowercase hexadecimal characters, and the same group ID with the same key epoch appears only once. Otherwise it is not a bundle. WHEN computing a chunk's associated data, the domain package SHALL return the bytes of four lines of ASCII text joined by newlines (`0x0a`), with no newline after the last line, which are, in order, `shared-expense/transfer/v1`, the move ID, and this chunk's number and the chunk count, written in decimal.

#### Scenario: written as a bundle and read back

- **WHEN** the export file's bytes are `53514c697465`, and the group keys are 32 `0x22` bytes of key epoch 2 and 32 `0x11` bytes of key epoch 1 of group `9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8`, and 32 `0x33` bytes of key epoch 1 of group `1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d`, given in this order
- **THEN** the bundle starts with `0x01`; the group keys' part is `{"keys":[{"groupId":"1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d","epoch":1,"key":"3333…"},{"groupId":"9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8","epoch":1,"key":"1111…"},{"groupId":"9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8","epoch":2,"key":"2222…"}]}`, and the 4 bytes of the length are its byte count; the last 6 bytes are `53514c697465`. Reading it back gives the same three keys and the same export file bytes

#### Scenario: no group keys, or an empty export file

- **WHEN** there is no group key at all, and the export file is 0 bytes
- **THEN** the bundle is `01`, `0000000b` and the UTF-8 bytes of `{"keys":[]}`, 16 bytes in all; reading it back gives no keys and an export file of 0 bytes

#### Scenario: not a bundle

- **WHEN** reading 0 bytes; only `01`; a bundle whose first byte is `02`; one whose length is written as larger than the bytes remaining; one whose group keys' part is not JSON; one whose part is `{"keys":[],"seed":"00"}`; one whose key is 63 hexadecimal characters; one whose group ID is uppercase; one whose key epoch is 0; or one in which the same group ID with the same key epoch appears two times
- **THEN** none is a bundle

#### Scenario: associated data

- **WHEN** the move ID is `789828385e23f6f5972eb03bf6ace05482bdd079dbadb7ff9d7461d878c440c4`, the number is 0, and the chunk count is 2
- **THEN** the associated data is the ASCII bytes of the four lines `shared-expense/transfer/v1`, that move ID, `0` and `2`, joined by `0x0a`, with no newline at the end

### Requirement: SHARING-335.2 Judging the move API's request bodies, responses and refusals

The domain package SHALL judge whether a value is a given kind of request body or response of the move API; the API checks the approval request and the finish request with it (SHARING-319.2), and the mobile app checks the API's responses with it. A value is one only when it has exactly the fields and types of that kind, and nothing else. The body of the approval request is `groups`: an array of 1 to 100 items, each with exactly `groupId`, `epoch` and `cursor`, the group IDs being lowercase version 4 UUIDs and distinct, the key epochs integers between 1 and 9,007,199,254,740,991, and the cursors integers between 0 and 9,007,199,254,740,991. The responses that the move has started and that it is approved are each the expiry time `expiresAtMs` (an integer between 0 and 9,007,199,254,740,991). The body of the finish request is `groups`: an array of 1 to 100 items, each with exactly `groupId` and `events`, the group IDs distinct, and `events` being 1 to 100 events written as an upload writes them, with event IDs distinct across the whole request (SYNC-53.1). The response that the move is done is `groups`, each item being `groupId` and `events`, and each item of `events` being the event ID `id` and the sequence number `sequence`. A refusal of the move API's own is its reason: `no-transfer`, `transfer-expired`, `transfer-used`, `transfer-stale` or `transfer-taken`, with no other fields; their status codes are 404, 410, 409, 409 and 409 respectively. A move ID is 64 lowercase hexadecimal characters.

#### Scenario: the body of the approval request

- **WHEN** the value is `{"groups":[{"groupId":"9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8","epoch":1,"cursor":0}]}`
- **THEN** it is the body of the approval request

#### Scenario: not the body of the approval request

- **WHEN** the value above with one thing changed: `groups` is an empty array, has 101 items, has two items with the same group ID, or has an item with an extra `name` or with no `cursor`, `epoch` is 0, `epoch` is `"1"`, `cursor` is -1, `cursor` is `0.5`, or the group ID is uppercase; there is an extra field `count`; or the value is `{}`
- **THEN** none is one

#### Scenario: the body of the finish request

- **WHEN** the value is `{"groups":[{"groupId":"9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8","events":[{"id":"4c1d2e3f-5a6b-4c7d-8e9f-0a1b2c3d4e5f","content":"<content in hexadecimal>"}]}]}`, the content being `ab` repeated 200 times
- **THEN** it is the body of the finish request

#### Scenario: not the body of the finish request

- **WHEN** the value above with one thing changed: `groups` is an empty array, or has two items with the same group ID; an item's `events` is an empty array or has 101 events, or the item has an extra `epoch`; the events of two groups use the same event ID; there is an extra field `token`; or there is an extra field `count`
- **THEN** none is one

#### Scenario: responses

- **WHEN** the value is `{"expiresAtMs":1794984120000}`; or `{"groups":[{"groupId":"9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8","events":[{"id":"4c1d2e3f-5a6b-4c7d-8e9f-0a1b2c3d4e5f","sequence":1}]}]}`
- **THEN** they are, respectively, a response that the move has started or is approved, and a response that the move is done; none of `{"expiresAtMs":-1}`, `{"expiresAtMs":"1"}`, `{"expiresAtMs":1,"index":0}`, `{}` and `{"groups":[{"groupId":"9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8","events":[{"id":"4c1d2e3f-5a6b-4c7d-8e9f-0a1b2c3d4e5f"}]}]}` is one

#### Scenario: refusals and status codes

- **WHEN** the value is `{"error":"no-transfer"}`, `{"error":"transfer-expired"}`, `{"error":"transfer-used"}`, `{"error":"transfer-stale"}` or `{"error":"transfer-taken"}`
- **THEN** each is a refusal of the move API, their status codes being 404, 410, 409, 409 and 409 respectively; none of `{"error":"no-transfer","retryAfterMs":1}`, `{"error":"too-many-guesses","retryAfterMs":1000}` and `{"error":"transfer"}` is one

#### Scenario: move ID

- **WHEN** the value is 64 lowercase hexadecimal characters; 63 of them; 65 of them; or 64 with uppercase letters among them
- **THEN** only the first is a move ID

### Requirement: SHARING-366.1 Judging a move's messages

The domain package SHALL judge whether a text is a given kind of message that the two phones send each other in a move's room; the mobile app checks each text message the peer sends with it. A text is one only when it is a JSON object with exactly the fields and types of that kind, and nothing else: `{"type":"hello","boxKey":"<64 lowercase hexadecimal characters>"}`; `{"type":"key","box":"<146 lowercase hexadecimal characters>"}`; `{"type":"wrong-code"}`; `{"type":"ready"}`; `{"type":"start","count":<an integer between 1 and 256>}`; `{"type":"ack","index":<an integer between 0 and 255>}`; `{"type":"done"}`; `{"type":"stop"}`. The values of `type` are also defined in the code of `packages/domain`. A chunk's content is not a text message: it is a binary message of 41 to 262,144 bytes.

#### Scenario: the eight kinds of messages

- **WHEN** the text is `{"type":"hello","boxKey":"0faa684ed28867b97f4a6a2dee5df8ce974e76b7018e3f22a1c4cf2678570f20"}`; `{"type":"key","box":"<146 lowercase hexadecimal characters>"}`; `{"type":"wrong-code"}`; `{"type":"ready"}`; `{"type":"start","count":1}`; `{"type":"start","count":256}`; `{"type":"ack","index":0}`; `{"type":"ack","index":255}`; `{"type":"done"}`; or `{"type":"stop"}`
- **THEN** each is a move's message, its kind being its `type`

#### Scenario: not a message

- **WHEN** the text is `not json`; `[]`; `"hello"`; `{}`; `{"type":"hi"}`; `{"type":"hello"}`; a `hello` whose `boxKey` is 63 characters or has uppercase letters; a `key` whose `box` is 144 or 148 characters; `{"type":"start","count":0}`; `{"type":"start","count":257}`; `{"type":"start","count":"2"}`; `{"type":"ack","index":-1}`; `{"type":"ack","index":256}`; `{"type":"ack","index":1.5}`; `{"type":"ready","count":1}`; or `{"type":"stop","reason":"x"}`
- **THEN** none is a move's message

### Requirement: SHARING-367.2 The new phone starts a move

WHEN a registered phone sends a start request, the API keeps no move with this move ID, no start request has started this move ID before (SHARING-421.1), and the request is not refused by SHARING-319.2, the API SHALL, in one transaction: delete every move this phone started earlier that is not yet finished, together with other phones' approvals of them; and record this move, that is, the move ID, the device ID of the phone that starts it and the start time (the API's time at that moment). It answers that the move has started, and the response is `{"expiresAtMs":<start time plus 600,000>}`. WHEN the phone that started this move sends the request for it again, and it is not refused by SHARING-313.3, the API SHALL answer the same and change nothing, also after the move has been approved. IF another phone sends this request for a move ID the API keeps, and it is not refused by SHARING-313.3, THEN the API SHALL refuse it, with the reason move taken, and change nothing. So a phone has only one unfinished move at a time: once the new phone shows a QR code again, the earlier one can no longer be used. The API does not look at whether this phone is a member phone of any group.

#### Scenario: starting

- **WHEN** the new phone starts X
- **THEN** the API answers 200, and the response is `{"expiresAtMs":<T+600,000>}`; the database has move X, the phone that started it is the new phone, and no phone has approved it

#### Scenario: sending again

- **WHEN** after the new phone starts X, it sends again at T+500; after Dana approves X, the new phone sends yet again at T+900
- **THEN** each of the two responses is `{"expiresAtMs":<T+600,000>}`; X is still approved by Dana's phone

#### Scenario: starting another

- **WHEN** after Dana approves X, the new phone sends a start request for another move ID, Y; it then sends the finish request for X
- **THEN** Y has started; X cannot be found in the database; finishing X is refused, with the reason no such move, and Dana's phone is still a member phone of Brisbane

#### Scenario: another phone's move is left alone

- **WHEN** another registered phone has started its own move Z; the new phone starts X
- **THEN** Z is still there

#### Scenario: another phone using the same move ID

- **WHEN** after the new phone starts X, Casey's phone sends `PUT /transfers/<X>`
- **THEN** it is refused, with the reason move taken (409), and the response is `{"error":"transfer-taken"}`; X is still the one the new phone started

#### Scenario: a member phone can start one too

- **WHEN** Casey's phone sends a start request for a new move ID
- **THEN** the move has started

### Requirement: SHARING-421.1 A move ID that has been started cannot be started again

IF a registered phone sends a start request for a move ID that an earlier start request started, the API no longer keeps that move, and the request is not malformed (SHARING-319.2), THEN the API SHALL refuse it, with the reason no such move, and change nothing: no move is started and none is deleted, so a move this phone started earlier is still there. This holds whichever phone sends it, the phone that started that move too, and however the move came to be deleted: the phone that started it started another (SHARING-367.2), the phone that approved it approved another (SHARING-368.1), or the cleanup deleted it, expired or finished (sync's SYNC-321.2, SYNC-322.2). While the API still keeps the move, a start request for its move ID is answered as SHARING-367.2 and SHARING-313.3 say. So a move ID is used once, as an invite's code is (SHARING-80.1): once its move is deleted, no phone can start a move under it, and an approval request, a request to connect or a finish request sent for it, however late it arrives, is refused, with the reason no such move (SHARING-313.3). The API recognizes a previously started move ID by its digest (SHARING-329.3). A start request that is refused starts no move, and a move ID no start request has started can still be started.

#### Scenario: a third phone tries a replaced move ID, and the old phone's approval arrives late

- **WHEN** the new phone starts X and is connected to X; at T+100 the new phone starts another move, Y; at T+200 a third registered phone sends a start request for X; then the approval request Dana's phone signed for X arrives, the third phone sends the finish request for X, and Dana's phone connects to X
- **THEN** the third phone's start request is refused, with the reason no such move (404), and the response is `{"error":"no-transfer"}`; the approval request, the finish request and the request to connect are each refused, with the reason no such move; the new phone's connection to X receives no message; Dana's phone is still a member phone of Brisbane, and its download of Brisbane gets a page

#### Scenario: the phone that started it tries it again

- **WHEN** after the new phone starts X, it starts Y at T+100; at T+200 it sends a start request for X; then it sends the start request for Y again, Dana's phone approves Y, and the new phone sends the finish request for Y
- **THEN** the start request for X is refused, with the reason no such move; the one for Y is answered `{"expiresAtMs":<T+100+600,000>}`, Y is approved, and the move is done: the refused request deleted no move

#### Scenario: the old phone approved another move

- **WHEN** after Dana approves X, another registered phone starts Y at T+600, and Dana's phone approves Y; at T+700 a third registered phone, and then the new phone, send a start request for X; then the approval request Dana's phone signed for X arrives
- **THEN** each of the three is refused, with the reason no such move; Y is still approved by Dana's phone: the phone that started Y finishes it, and the move is done

#### Scenario: the cleanup deleted an expired move

- **WHEN** the new phone starts X at T; cleanup at T+600,000; at the API's time T+600,000, the new phone, and then a third registered phone, send a start request for X
- **THEN** each is refused, with the reason no such move, not move expired

#### Scenario: the cleanup deleted a finished move's record

- **WHEN** the new phone finishes X, then leaves Brisbane; the cleanup runs; the new phone, and then a third registered phone, send a start request for X
- **THEN** each is refused, with the reason no such move, not move used

#### Scenario: the previous Worker replaces moves during deployment

- **WHEN** the previous Worker records the new phone starting X at T. After the migration, the same Worker records the phone replacing X with Y at T+100, then Y with Z at T+200. At T+300 the new Worker receives the phone's start requests for X, Y and Z in that order
- **THEN** the requests for X and Y each get 404 `no-transfer`. The request for Z gets 200 with `{"expiresAtMs":<T+200+600,000>}`

#### Scenario: a refused start request does not use up the move ID

- **WHEN** at the API's time T, the new phone sends a start request for X whose request time is T+600,000, and it is refused with the reason clock; it then sends a start request for X whose request time is T
- **THEN** X has started

#### Scenario: malformed comes first

- **WHEN** after the new phone starts X and then Y, it sends a start request for X that carries the body `{}`
- **THEN** it is refused, with the reason invalid body (400), not no such move

### Requirement: SHARING-368.1 The old phone approves a move

WHEN a registered phone sends an approval request for a move another phone started, no phone has approved that move yet, and the request is not refused by SHARING-311.2, SHARING-313.3 and SHARING-319.2, the API SHALL, in one transaction: delete every move this phone approved earlier that is not yet finished; and record that this phone approved this move, the approval time (the API's time at that moment), and the group ID, key epoch and cursor of each item of `groups`. It answers that the move is approved, and the response is `{"expiresAtMs":<approval time plus 3,600,000>}`: the phone that started this move has to finish it before then (SHARING-314.2). WHEN the phone that approved it sends it again, with `groups` the same as at the approval, in the same order too, the API SHALL answer the same and change nothing, even when the groups have changed since: SHARING-311.2 covers only the request that is to record the approval, and what changes after that is stopped at the finish request (SHARING-313.3); IF `groups` is not the same as at the approval, THEN the API SHALL refuse it, with the reason invalid body. IF another phone has already approved this move, THEN the API SHALL refuse it, with the reason move taken. A refused request changes nothing, and the move this phone approved earlier is still there too. Approving does not touch any group: the member phones, the key epoch and the events do not change, and the approving phone uploads and downloads as usual, until the finish request. So an old phone approves only one unfinished move at a time, and a move has only one old phone.

#### Scenario: an approval

- **WHEN** Dana approves X
- **THEN** the API answers 200, and the response is `{"expiresAtMs":<T+500+3,600,000>}`; in the database, move X is approved by Dana's phone, and Brisbane's item has key epoch 1 and cursor 0

#### Scenario: the group is left alone

- **WHEN** after Dana approves X, Dana's phone uploads a new event, then downloads Brisbane from cursor 0
- **THEN** the upload is stored, with sequence number 1, and the download gets that event, saying there are no events after it; Brisbane's member phones are still Taylor's phone, Casey's phone and Dana's phone, and no key rotation is needed

#### Scenario: sending again

- **WHEN** after Dana approves X, Dana's phone sends the same request again at T+800
- **THEN** the response is `{"expiresAtMs":<T+500+3,600,000>}`, the same as the first time's

#### Scenario: sending again after the group changes

- **WHEN** after Dana approves X, Taylor's phone removes Casey's phone with a key rotation request, and the key epoch becomes 2; Dana's phone sends the same request again at T+800
- **THEN** the response is `{"expiresAtMs":<T+500+3,600,000>}`, the same as the first time's, not move stale

#### Scenario: sent again, but different

- **WHEN** after Dana approves X, Dana's phone sends again, with `cursor` being 1
- **THEN** it is refused, with the reason invalid body (400); in the database, the cursor of X's Brisbane item is still 0

#### Scenario: two groups

- **WHEN** Dana's phone is also a member phone of Tokyo, which has three events and key epoch 2; the new phone starts X, and Dana's phone sends the approval request, with `groups` being Brisbane's `{"epoch":1,"cursor":0}` and Tokyo's `{"epoch":2,"cursor":3}`
- **THEN** it is approved, and each of the two items is recorded

#### Scenario: another phone approved first

- **WHEN** the new phone starts X, and Casey's phone approves it first; Dana's phone then sends the approval request
- **THEN** it is refused, with the reason move taken (409), and the response is `{"error":"transfer-taken"}`; X is still approved by Casey's phone

#### Scenario: approving another

- **WHEN** after Dana approves X, another registered phone starts Y, and Dana's phone approves Y; the new phone sends the finish request for X
- **THEN** Y is approved by Dana's phone; X cannot be found in the database; finishing X is refused, with the reason no such move

#### Scenario: when refused, the earlier approval is still there

- **WHEN** after Dana approves X, another registered phone starts Y, and Casey's phone approves Y first; Dana's phone then approves Y
- **THEN** it is refused, with the reason move taken; X is still approved by Dana's phone

### Requirement: SHARING-311.2 When approving a move, the groups must be the same as the ones this phone is in now

IF an approval request is to record an approval (SHARING-368.1), and the group IDs `groups` lists are not exactly every group of which this phone is now a member phone, no more and no fewer; or an item's `epoch` is not that group's current key epoch; or an item's `cursor` is greater than that group's latest sequence number; or a group needs a key rotation (SHARING-256.1), THEN the API SHALL refuse it, with the reason move stale; it changes nothing, and the move this phone approved earlier is still there too. For a phone that is not a member phone of any group, nothing `groups` lists matches, so it cannot approve a move.

#### Scenario: a group left out or added

- **WHEN** the new phone starts X; Dana's phone is also a member phone of Tokyo, and the approval of X it sends lists only Brisbane; or Dana's phone is a member phone of Brisbane only, and its approval of X also lists Tokyo, which Casey's phone created, or a group not created yet
- **THEN** each is refused, with the reason move stale (409), and the response is `{"error":"transfer-stale"}`; in the database, X is not approved

#### Scenario: key epoch or cursor not matching

- **WHEN** the new phone starts X; Brisbane's key epoch is 2, and the approval of X that Dana's phone sends lists key epoch 1 for it; or Brisbane has no events, and the `cursor` that approval lists is 1
- **THEN** each is refused, with the reason move stale

#### Scenario: the group needs a key rotation

- **WHEN** Casey's phone has left Brisbane, and no phone has rotated its key yet; the new phone starts X, and Dana's phone sends the approval request
- **THEN** it is refused, with the reason move stale

#### Scenario: a phone that is not a member phone

- **WHEN** the new phone starts X; another registered phone that is not a member phone of any group sends the approval request, with `groups` listing Brisbane
- **THEN** it is refused, with the reason move stale

#### Scenario: the earlier approval is still there

- **WHEN** after Dana approves X, Brisbane's key is rotated; another registered phone starts Y, and Dana's phone approves Y with the old key epoch
- **THEN** it is refused; in the database, X is still approved by Dana's phone

### Requirement: SHARING-313.3 Moves that do not exist, have expired, have been used or are stale cannot be used

IF the API keeps no move with the move ID an approval request, a request to connect or a finish request is addressed to; or the approval request is sent by the very phone that started that move; or the finish request is not sent by the phone that started it, or no phone has approved it yet, THEN the API SHALL refuse it, with the reason no such move. IF that move has been finished, THEN the reason for start requests, approval requests, requests to connect and finish requests is move used, the only exception being when the phone that started it sends the finish request again (SHARING-316.2). IF no phone has approved it yet, and the API's time at that moment is no earlier than its start time plus 600,000; or a phone has approved it, and the API's time at that moment is no earlier than the approval time plus 3,600,000, THEN the reason for these four kinds of request is move expired. IF, when the move is finished, the groups of which the phone that approved it is now a member phone are not exactly the ones `groups` listed at the approval; or one of the groups listed at the approval has been deleted since the approval (SHARING-255.1), even when a group has been created again under its group ID and that phone is its member phone at the key epoch listed; or an earlier Worker recorded the approval and the API cannot tell whether a group it lists has been deleted since the approval (ADR-0019); or the current key epoch of one of those groups is not the one listed at the approval; or one of those groups needs a key rotation, THEN the reason is move stale: when, after the approval, a group's key has been rotated, a member phone has left, a group has been deleted, or that phone has joined or left a group, the move has to start over from the new phone showing a QR code again. A group a member phone creates again without leaving it (sync's SYNC-46.1) has not been deleted. When more than one case applies to a move, the reason is the one this rule states first. A refused request changes nothing: the move is still there until the cleanup deletes it (sync's SYNC-321.2), the phone that started it starts another (SHARING-367.2), or the phone that approved it approves another (SHARING-368.1).

#### Scenario: no such move

- **WHEN** Dana's phone sends an approval request for a move ID the API does not keep; the new phone connects to it, then sends the finish request
- **THEN** the three requests are each refused, with the reason no such move (404), and each response is `{"error":"no-transfer"}`

#### Scenario: the phone that started it approving it

- **WHEN** Casey's phone starts X, then itself sends the approval request, with `groups` being Brisbane's
- **THEN** it is refused, with the reason no such move; X is not approved

#### Scenario: no phone has approved yet

- **WHEN** the new phone starts X, and no phone approves it; the new phone sends the finish request for X
- **THEN** it is refused, with the reason no such move; Dana's phone is still a member phone of Brisbane

#### Scenario: not the phone that started it

- **WHEN** after Dana approves X, another registered phone that is not a member phone sends the finish request for X; Dana's phone itself sends it too
- **THEN** each is refused, with the reason no such move; Brisbane's member phones do not change. Then the new phone finishes X, and the move is done

#### Scenario: no phone approving within ten minutes

- **WHEN** the new phone starts X; Dana's phone sends the approval request at T+600,000; the new phone connects to X at T+600,000, then sends the start request for X again
- **THEN** the three requests are each refused, with the reason move expired (410), and the response is `{"error":"transfer-expired"}`

#### Scenario: the last millisecond of the ten minutes

- **WHEN** the new phone starts X; Dana's phone sends the approval request at T+599,999
- **THEN** it is approved, and the response is `{"expiresAtMs":<T+599,999+3,600,000>}`

#### Scenario: an hour after the approval

- **WHEN** Dana approves X; the new phone connects to X at T+500+3,599,999; it connects again at T+500+3,600,000, then sends the finish request for X
- **THEN** the first time, it connects; the latter two requests are each refused, with the reason move expired; Dana's phone is still a member phone of Brisbane

#### Scenario: used

- **WHEN** after the new phone finishes X, Dana's phone sends the approval request for X again; Casey's phone connects to X; the new phone sends the start request for X again
- **THEN** the three requests are each refused, with the reason move used (409), and the response is `{"error":"transfer-used"}`; Brisbane's member phones are still Taylor's phone, Casey's phone and the new phone

#### Scenario: the group's key has been rotated

- **WHEN** after Dana approves X, Taylor's phone removes Casey's phone with a key rotation request, and the key epoch becomes 2; the new phone sends the finish request for X
- **THEN** it is refused, with the reason move stale (409), and the response is `{"error":"transfer-stale"}`; Dana's phone is still a member phone, and the new phone is not

#### Scenario: a phone has left, and the group's key is not rotated yet

- **WHEN** after Dana approves X, Casey's phone leaves Brisbane; the new phone sends the finish request for X
- **THEN** it is refused, with the reason move stale

#### Scenario: the old phone has joined or left a group

- **WHEN** after Dana approves X, Dana's phone is approved to join Tokyo; or Taylor's phone removes Dana's phone; the new phone sends the finish request for X
- **THEN** each is refused, with the reason move stale

#### Scenario: the only member phone leaves the group and creates it again

- **WHEN** Dana's phone is Brisbane's only member phone, and Brisbane has no events and key epoch 1; the new phone starts X, and Dana's phone approves it at T+500, with `groups` being Brisbane's `{"epoch":1,"cursor":0}`; Dana's phone leaves Brisbane, so Brisbane is deleted, and sends the request that creates Brisbane again; at T+1,000 the new phone sends the finish request for X, carrying E for Brisbane
- **THEN** it is refused, with the reason move stale (409), and the response is `{"error":"transfer-stale"}`; Dana's phone is still the new Brisbane's only member phone, the new Brisbane has no events, its key epoch is 1 and it needs no key rotation; the new phone's download of Brisbane is refused, with the reason not a member

#### Scenario: one of two groups was deleted and created again

- **WHEN** Dana's phone is the only member phone of Tokyo and of Brisbane, each with no events and key epoch 1; Dana's phone approves X at T+500, listing both at key epoch 1 and cursor 0; Dana's phone leaves Brisbane and creates it again, then sends the same approval request again; at T+1,000 the new phone sends the finish request for X, with `groups` being Tokyo and Brisbane, in order, with one event for each
- **THEN** the approval sent again is answered as the first time, `{"expiresAtMs":<T+500+3,600,000>}` (SHARING-368.1); the finish request is refused, with the reason move stale; neither group has an event, and Dana's phone is still the only member phone of each

#### Scenario: starting over after the group was created again

- **WHEN** after that refusal, the new phone starts another move, Y, at T+1,000; Dana's phone approves Y, listing Tokyo and Brisbane at key epoch 1 and cursor 0; the new phone sends the finish request for Y with one event for each
- **THEN** the move is done, each event has sequence number 1, and the new phone is the only member phone of each group

#### Scenario: creating the group again without leaving it

- **WHEN** Dana's phone is Brisbane's only member phone and approves X, with Brisbane's `{"epoch":1,"cursor":0}`; it sends the request that creates Brisbane again without leaving (sync's SYNC-46.1); at T+1,000 the new phone sends the finish request for X, carrying E
- **THEN** the move is done: the new phone is Brisbane's only member phone, and E has sequence number 1

#### Scenario: an approval whose group history is unknown

- **WHEN** the previous Worker recorded the new phone starting X at T and Dana's phone approving it at T+500, listing Brisbane at key epoch 1 and cursor 0. Only Taylor's and Dana's phones are members of Brisbane. After migration the API cannot tell whether Brisbane has been deleted since the approval. At T+1,000 the new phone repeats the start request and Dana's phone repeats the approval. The new phone then tries to finish X twice, first listing Brisbane and Tokyo and then listing Brisbane alone
- **THEN** the start and approval requests return their original expiry times, T+600,000 and T+500+3,600,000 respectively. Both finish requests get 409 `transfer-stale`. Dana's phone remains a member of Brisbane and the new phone has not joined

#### Scenario: starting over after that refusal

- **WHEN** the new phone starts Y at T+1,000 after that refusal. Dana's phone approves Y listing Brisbane, and the new phone sends the finish request for Y
- **THEN** the move is done and the new phone has replaced Dana's phone in Brisbane

#### Scenario: the approval with unknown history expires and is cleaned up

- **WHEN** the new phone tries to finish X at T+500+3,599,999 and at T+500+3,600,000. Cleanup runs at T+500+3,600,000. The new phone then tries to finish X and to start X again
- **THEN** the first finish gets 409 `transfer-stale` and the second gets 410 `transfer-expired`. After cleanup both requests get 404 `no-transfer` (SHARING-421.1)

#### Scenario: a move finished before the migration

- **WHEN** the previous Worker recorded the new phone finishing X at T+1,000, storing E with sequence number 1. After migration, at T+2H the new phone sends the same finish request again, then a start request for X
- **THEN** the finish request succeeds with sequence number 1 for E (SHARING-316.2). The start request gets 409 `transfer-used`

#### Scenario: the previous Worker records a move after the migration

- **WHEN** after migration the previous Worker records the new phone starting X at T and Dana's phone approving it at T+500, listing Brisbane. At T+1,000 the new phone repeats the start request and Dana's phone repeats the approval
- **THEN** both succeed with their original expiry times, T+600,000 for the start and T+500+3,600,000 for the approval

#### Scenario: used and expired

- **WHEN** the new phone finishes X; Casey's phone connects to X at T+2H
- **THEN** it is refused, with the reason move used

### Requirement: SHARING-369.1 The move's connections: the phone that started it is the receiving side, and other phones are the sending side

WHEN a registered phone sends the request to connect to a move, that is, the WebSocket upgrade request `GET /transfers/<move ID>/socket`, and it is not refused by SHARING-313.3 and SHARING-319.2, the API SHALL answer 101 and hand this connection to this move's room: the phone that started this move is the receiving side, and other phones are the sending side, which need not be a member phone of any group, nor have approved the move. The upgrade request is a signed request, which passes the same checks as other requests (SHARING-31.2) and counts among this phone's 60 requests in one minute (SHARING-37.1); the messages after connecting are not signed and do not count among them either. The 101 answered does not carry `Sec-WebSocket-Extensions`, even when the request asked for compression: what the room relays is ciphertext, which does not compress. IF that side of the room already has a connection, THEN the API SHALL refuse this request, with the reason move taken, and the original connection is not affected. IF the receiving side is not connected when the sending side is to connect, THEN the API SHALL refuse it, with the reason no such move. A refused request gets that refusal's status code and body, not 101.

#### Scenario: the two sides connecting

- **WHEN** after the new phone starts X, it connects to X; Dana's phone then connects to X
- **THEN** the two requests each get 101, and each of the two connections is open

#### Scenario: no signature

- **WHEN** after the new phone starts X, an upgrade request `GET /transfers/<X>/socket` with no signature fields arrives
- **THEN** it is refused as SHARING-32.1 says, not 101

#### Scenario: the sending side arriving first

- **WHEN** the new phone starts X, and has not connected yet; Dana's phone connects to X
- **THEN** it is refused, with the reason no such move (404)

#### Scenario: the second sending phone

- **WHEN** the new phone and Dana's phone are each connected to X; Casey's phone connects to X
- **THEN** it is refused, with the reason move taken (409), and the response is `{"error":"transfer-taken"}`; Dana's phone's connection is still open, and the new phone receives the messages it sends as usual

#### Scenario: the phone that started it connecting two times

- **WHEN** the new phone is connected to X, and connects again
- **THEN** the second request is refused, with the reason move taken; the first connection is still open

#### Scenario: a phone that is not a member phone can be the sending side too

- **WHEN** the new phone is connected to X; another registered phone that is not a member phone of any group connects to X
- **THEN** it gets 101

#### Scenario: compression not negotiated

- **WHEN** the new phone connects to X, with the upgrade request carrying `Sec-WebSocket-Extensions: permessage-deflate; client_max_window_bits`
- **THEN** it gets 101, and the response has no `Sec-WebSocket-Extensions`

#### Scenario: counts as one request

- **WHEN** a full minute after the new phone registers, it sends 59 requests in all in the same minute, the start request for X included, then connects to X; after connecting, it sends 100 messages, then sends another request
- **THEN** it connects; that last request is refused, with the reason too many requests: the upgrade request is the 60th, and the messages do not count

### Requirement: SHARING-370.1 The room relays one side's messages to the other side as they are, and when one side closes, the other closes too

WHILE the two sides of a move's room are each connected, the API SHALL send every message one side sends to the other side as it is, except those SHARING-371.1 does not relay: a text message stays a text message, a binary message stays a binary message, not one byte of the content changes, and the order is the order in which they were sent. The API does not interpret the messages' content, nor store it. WHEN one side's connection closes, whoever closed it and for whatever reason, the API SHALL close the other side's connection; when the room closes a connection, that side becomes free at once, without waiting for the connection to actually drop, so a following upgrade request does not get move taken because of it (SHARING-369.1). Messages the receiving side sends before the sending side connects are not relayed, nor kept until afterwards.

#### Scenario: relaying

- **WHEN** the new phone and Dana's phone are each connected to X; Dana's phone sends the text message `{"type":"hello","boxKey":"<64 hexadecimal characters>"}`, the new phone sends the text message `{"type":"ready"}`, and Dana's phone sends a 300-byte binary message
- **THEN** the new phone receives, in this order, that text message and that 300-byte binary message, with exactly the same content; Dana's phone receives `{"type":"ready"}`

#### Scenario: not interpreted

- **WHEN** the new phone and Dana's phone are each connected to X; Dana's phone sends the text message `not json`, and a binary message of 41 bytes of `0x00`
- **THEN** the new phone receives each as it is

#### Scenario: one side closes

- **WHEN** with the two sides each connected, Dana's phone closes its connection; or the new phone closes its connection
- **THEN** the other side's connection closes too

#### Scenario: earlier messages not kept

- **WHEN** the new phone is connected to X and has sent the text message `early`; Dana's phone connects and sends `{"type":"stop"}`; the new phone then sends `{"type":"ready"}`
- **THEN** the new phone receives `{"type":"stop"}`; the first message Dana's phone receives is `{"type":"ready"}`, not `early`

#### Scenario: connecting again after closing

- **WHEN** the two sides are each connected to X, and Dana's phone closes its connection; the new phone connects to X again, and Dana's phone connects to X again
- **THEN** the two requests each get 101: a closed connection does not hold that side

### Requirement: SHARING-371.1 At most one chunk waits in the room, and going over a limit closes the two connections

The API SHALL let only one binary message from the sending side wait for the receiving side at a time in a move's room: when, after it relays a binary message and before the receiving side sends any message, the sending side sends another binary message, it does not relay that one, and closes the two connections. IF either side sends a text message of more than 1,024 bytes, or the sending side sends a binary message of fewer than 41 bytes or of more than 262,144 bytes, or the receiving side sends a binary message, or either connection sends more than 300 messages, THEN the API SHALL not relay that one, and close the two connections. So however large the phone's data is and however slow the receiving side is, no more than one chunk waits in the room. The room does not count chunks: that a move has at most 256 chunks is kept by the phones themselves (SHARING-342.2, SHARING-366.1); the 300 messages only stop a connection that keeps sending.

#### Scenario: the next chunk only once a chunk is confirmed

- **WHEN** the two sides are each connected to X; Dana's phone sends a 300-byte binary message, the new phone sends `{"type":"ack","index":0}`, and Dana's phone then sends a 100-byte binary message
- **THEN** the new phone receives two binary messages, and the connections are still open

#### Scenario: sending the next chunk without waiting for the confirmation

- **WHEN** the two sides are each connected to X; Dana's phone sends two 300-byte binary messages in a row, and the new phone sends nothing
- **THEN** the new phone receives only the first one; the two connections are closed

#### Scenario: anything the receiving side sends counts

- **WHEN** the two sides are each connected to X; Dana's phone sends a 300-byte binary message, the new phone sends the text message `x`, and Dana's phone then sends another 300-byte binary message
- **THEN** the new phone receives two binary messages

#### Scenario: the size boundaries

- **WHEN** the two sides are each connected to X; Dana's phone sends a 1,024-byte text message; or a 41-byte binary message; or a 262,144-byte binary message
- **THEN** the new phone receives each one, and the connections are still open

#### Scenario: too large or too small

- **WHEN** the two sides are each connected to X; Dana's phone sends a 1,025-byte text message; or a 40-byte binary message; or a 262,145-byte binary message
- **THEN** in each case, the new phone does not receive that message; the two connections are closed

#### Scenario: the receiving side sends a binary message

- **WHEN** the two sides are each connected to X; the new phone sends a 100-byte binary message
- **THEN** Dana's phone does not receive it; the two connections are closed

#### Scenario: the 301st message

- **WHEN** the two sides are each connected to X; Dana's phone has sent 300 text messages `x`, then sends the 301st
- **THEN** the new phone receives 300 of them; the two connections are closed

#### Scenario: the same for the receiving side

- **WHEN** the two sides are each connected to X; the new phone sends a 1,025-byte text message; or the new phone has sent 300 text messages `x`, then sends the 301st
- **THEN** in each case, Dana's phone does not receive that message; the two connections are closed

### Requirement: SHARING-314.2 Finishing a move: replacing the old phone with the new phone in the same request

WHEN the phone that started a move sends the finish request, and it is not refused by SHARING-313.3, SHARING-315.2 and SHARING-319.2, the API SHALL do all of these in the same transaction, never only some of them. For each group of that move: store that group's events in the request as an upload stores them (SYNC-50.1, SYNC-51.1), the uploading device being the phone sending the request, the key epoch being the group's current key epoch, and the received time being the API's time at that moment; make the phone that approved the move no longer a member phone of this group, as when a key rotation request removes it (SHARING-250.1): its progress in this group, whether it is waiting for a snapshot, the snapshot for it, the key boxes for it and its handover are no longer kept, and it is recorded as a phone replaced by moving to a new phone (SHARING-317.1); record the phone sending the request as a member phone of this group, its progress being that group's `cursor` at the approval and the API's time at that moment (SYNC-58.1), and, when the API records it as a phone taken over or a phone replaced by moving to a new phone in this group, no longer recording that; record the group as needing a key rotation (SHARING-256.1). It also records that this move has been finished, and the time it was finished. It answers that the move is done, the response being `{"groups":[…]}`, in the order of the request, each item being a group ID and the sequence number of each of that group's events in the request. So there is no moment at which the two phones are member phones at the same time, nor any moment at which the old phone can still upload and download while the new phone is not yet a member phone; each group has as many member phones as before; before the member phones staying rotate the group's key (SHARING-275.2), the key the old phone knows no longer encrypts any new event: a group that needs a key rotation accepts no uploads. The API does not know whom these two phones represent, and has never handled any data it can open: it knows only that the old phone approved, and that the phone sending the request is the one that started this move. The device identity of the phone that approved the move, and what it may do in other requests, do not change.

#### Scenario: the new phone finishes X

- **WHEN** the new phone finishes X
- **THEN** the API answers 200, and the response is `{"groups":[{"groupId":"9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8","events":[{"id":"<E's event ID>","sequence":1}]}]}`; Brisbane's member phones are Taylor's phone, Casey's phone and the new phone, its key epoch is still 1, and it needs a key rotation

#### Scenario: the new phone's download gets the event, and its upload waits for a key rotation

- **WHEN** after the new phone finishes X at T+1,000, E being stored with sequence number 1, the new phone downloads Brisbane from cursor 0, and then uploads a new event
- **THEN** the download gets E: its sequence number is 1, its uploading device ID is the new phone's, its key epoch is 1, and its received time is T+1,000; the upload is refused, with the reason key rotation needed, the response listing Taylor's phone, Casey's phone and the new phone

#### Scenario: the old phone loses access at once

- **WHEN** after the new phone finishes X, Dana's phone uploads a new event, and then downloads Brisbane from cursor 0
- **THEN** the two requests are each refused, with the reason not a member (403)

#### Scenario: as usual after a key rotation

- **WHEN** after the new phone finishes X, E being stored with sequence number 1, the new phone sends a key rotation request with `epoch` 2, an empty `remove`, no events, and `boxes` for Taylor's phone, Casey's phone and the new phone; and then uploads a new event under key epoch 2
- **THEN** the key is rotated; the event is stored, with sequence number 2

#### Scenario: the progress is the cursor at the approval

- **WHEN** Brisbane has three events; the new phone starts X, and Dana's phone approves X with `cursor` 2; the new phone finishes X
- **THEN** E's sequence number is 4; in the database, the new phone's progress in Brisbane is cursor 2 and T+1,000, the API's time at that moment, and there is no progress of Dana's phone

#### Scenario: two groups

- **WHEN** Dana's phone is also a member phone of Tokyo, which it created, with no events and key epoch 1; the new phone starts X, and Dana's phone's approval lists two groups, Brisbane's `{"epoch":1,"cursor":0}` and Tokyo's `{"epoch":1,"cursor":0}`; the new phone sends the finish request at T+1,000 with `groups` listing, in order, Tokyo's event F and Brisbane's event E
- **THEN** the move is done, the response giving, in order, Tokyo's F with sequence number 1 and Brisbane's E with sequence number 1; the new phone is a member phone of the two groups, Dana's phone is a member phone of neither, and the two groups each need a key rotation

#### Scenario: the snapshot and box the old phone leaves behind

- **WHEN** the API stores a complete snapshot for Dana's phone and a box an earlier key rotation left for it; the new phone finishes X
- **THEN** neither the content of any chunk of that snapshot nor that box can be found in the database

#### Scenario: the old phone is waiting for a snapshot

- **WHEN** Dana's phone is waiting for a snapshot, and the `x-snapshot-needed-by` of a page Taylor's phone downloads has its device ID; the new phone finishes X, and after that Taylor's phone downloads again
- **THEN** that page's `x-snapshot-needed-by` does not have Dana's phone's device ID

#### Scenario: a group with 20 member phones

- **WHEN** Brisbane has 20 member phones, one of which is Dana's phone; the new phone finishes X
- **THEN** the move is done, not member phones full; Brisbane still has 20 member phones

#### Scenario: the invite and the request are still there

- **WHEN** Brisbane has a valid invite with code A, under which another phone has sent request Q; the new phone finishes X
- **THEN** reading code A still gets the card, and listing requests still gets Q

#### Scenario: the old phone carries on as usual elsewhere

- **WHEN** after the new phone finishes X, Dana's phone creates a new group and uploads an event
- **THEN** the group is created, and the event is stored, with sequence number 1, as usual: its device identity has not changed

### Requirement: SHARING-420.1 Finishing a move deletes the new phone's requests in the groups it enters

WHEN a finish request finishes a move (SHARING-314.2), the API SHALL, in the same transaction, delete every request the phone sending it has in each group of that move, with its content: from then on that phone has no request in those groups, so an approval or a rejection of it, and a request of the takeover API for it, are refused, with the reason no such request (SHARING-174.1, SHARING-302.1), and no member phone is left with a request (SHARING-188.1). Other phones' requests in those groups, and this phone's requests in groups the move does not list, stay as they are. A refused finish request deletes no request (SHARING-315.2).

#### Scenario: the phone that asked to take over a member moves from that member's phone instead

- **WHEN** Brisbane has a valid invite with code A, under it the new phone's request P, which asks to take over Dana, and another phone's request Q; the new phone finishes X; Taylor's phone lists Brisbane's requests, then sends an approval for the new phone with P's SHA-256, then sends a request of the takeover API for the new phone with P's SHA-256, whose `remove` is the new phone and whose remaining member phones are Taylor's phone and Casey's phone
- **THEN** the list has Q only; the approval and the takeover are each refused, with the reason no such request (404), and the response is `{"error":"no-request"}`; Brisbane's member phones are still Taylor's phone, Casey's phone and the new phone, its key epoch is still 1, and P's content cannot be found in the database

#### Scenario: after the key rotation, while the invite is still valid

- **WHEN** Brisbane has a valid invite with code A, and under it the new phone's request P; the new phone finishes X, carrying E; Taylor's phone rotates the key with `epoch` 2 and no events, and uploads a complete snapshot for the new phone that covers sequence number 1; while the invite is still valid, Taylor's phone sends an approval for the new phone, and then a request of the takeover API for it that removes the new phone, each with P's SHA-256 and `cursor` 1
- **THEN** each is refused, with the reason no such request; Brisbane still has only E, with sequence number 1, its member phones are Taylor's phone, Casey's phone and the new phone, and its key epoch is 2

#### Scenario: the new phone had cancelled its request

- **WHEN** the new phone has cancelled its request P under code A before it finishes X; afterwards Taylor's phone sends the same approval and takeover
- **THEN** each is refused, with the reason no such request; Brisbane's member phones are still Taylor's phone, Casey's phone and the new phone

#### Scenario: two groups of the move, and a group outside it

- **WHEN** Dana's phone is also a member phone of Tokyo; the new phone has request P under Brisbane's invite with code A, request Q under Tokyo's invite with code B, and request R under the invite with code C of Paris, a group Dana's phone is not in; the new phone finishes X, which lists Brisbane and Tokyo
- **THEN** listing Brisbane's requests and listing Tokyo's requests each get an empty list, and neither P's content nor Q's can be found in the database; listing Paris's requests still gets R

#### Scenario: the finish request is refused

- **WHEN** the new phone has request P under Brisbane's invite with code A and request Q under Tokyo's invite with code B; Tokyo's events are at the size limit; Dana's phone approves X, listing Brisbane and Tokyo; the new phone sends the finish request listing only Brisbane, then the finish request listing Brisbane and Tokyo with one event for each
- **THEN** the first is refused, with the reason invalid body, and the second with the reason group full (SHARING-315.2); listing Brisbane's requests still gets P, and listing Tokyo's still gets Q

### Requirement: SHARING-422.1 Finishing a move closes the connection of a request it deletes, and sends no request notification

WHEN a finish request deletes a phone's request in a group (SHARING-420.1), the API SHALL, once that request is done, close that phone's connection as a requesting phone in that group's room (SHARING-390.2), without sending it a request notification: its request was neither approved nor rejected. The API sends no request notification to the member phones' connections because of it either: they receive what SYNC-361.1 and SYNC-362.1 say for a finish request, and the request is gone the next time a member phone lists the requests. Other requesting phones' connections in that room, and this phone's connections as a requesting phone in the rooms of groups the move does not list, stay open and receive nothing. When that phone connects as a requesting phone again, it is refused as SHARING-390.2 says: it is a member phone. A refused finish request sends no message and closes no connection, even if a later group is full (SHARING-315.2).

#### Scenario: the new phone was waiting for its request

- **WHEN** Brisbane has a valid invite with code A; the new phone has request P under it, and another phone has request Q; the new phone and that phone are each connected to code A's room, and Taylor's phone is connected to Brisbane's room; the new phone finishes X, carrying E; afterwards yet another phone sends a request under code A
- **THEN** the new phone's connection to code A's room is closed, having received no message at all before it is closed; Taylor's phone's connection receives, in order, one ledger notification, for E, and one request notification, for the request sent afterwards, and nothing else; the other requesting phone's connection is still open, having received no message at all; the new phone connects to code A's room again and is refused, with the reason already a member (409)

#### Scenario: requests in two groups of the move

- **WHEN** Dana's phone is also a member of Tokyo. The new phone has request P under Brisbane's invite code A and request Q under Tokyo's invite code B. It connects to both rooms and finishes X, which lists Brisbane and Tokyo
- **THEN** both connections close without receiving a message. Reconnecting to either room gets 409 `already-a-member`

#### Scenario: the second group is full

- **WHEN** Dana's phone is also a member of Tokyo, whose events are at the size limit. Dana's phone approves X listing Brisbane and Tokyo. The new phone has requests P and Q under codes A and B and connects to both rooms. Taylor's phone connects to Brisbane's room. The new phone sends the finish request with one event for Brisbane and one for Tokyo in that order
- **THEN** the request gets 413 `group-full`. Both of the new phone's connections and Taylor's connection stay open and receive no messages

#### Scenario: a request in a group the move does not list

- **WHEN** the new phone also has request R under the invite with code C of Paris, a group Dana's phone is not in, and is connected to code C's room; the new phone finishes X
- **THEN** its connection to code C's room is still open, having received no message at all

#### Scenario: the finish request is refused

- **WHEN** Dana's phone is also a member phone of Tokyo, and approves X listing Brisbane and Tokyo; the new phone has request P under Brisbane's invite with code A, and is connected to code A's room; the new phone sends the finish request listing only Brisbane
- **THEN** it is refused, with the reason invalid body; the new phone's connection to code A's room is still open, having received no message at all

### Requirement: SHARING-315.2 A refused finish request changes nothing

IF any of the following cases applies to the finish request, THEN the API SHALL refuse it with that case's reason, changing nothing: each group's member phones, key epoch and events, whether it needs a key rotation, and the move and its approval are all as they were before this request arrived, and the phone that approved the move can still upload and download. The group IDs `groups` lists are not exactly those listed at the approval, no more and no fewer: invalid body. The phone sending the request is already a member phone of one of the groups: already a member. Once the events the request carries are stored, the size of the events one group stores would exceed the limit: group full (SYNC-56.1). Finishing a move does not look at how many member phones a group has (SHARING-178.1): it replaces one, so the number of member phones does not go up.

#### Scenario: the groups do not match

- **WHEN** Dana's phone's approval lists Brisbane and Tokyo; the new phone sends the finish request with only Brisbane in `groups`; or with another, third group added
- **THEN** in each case it is refused, with the reason invalid body (400); the member phones of the two groups have not changed

#### Scenario: already a member

- **WHEN** Casey's phone starts X, and Dana's phone approves X; Casey's phone sends the finish request for X
- **THEN** it is refused, with the reason already a member (409), the response being `{"error":"already-a-member"}`; Brisbane's member phones have not changed, and E is not stored

#### Scenario: the group is full

- **WHEN** the size of the events Brisbane stores is 100 bytes short of the limit; the new phone finishes X
- **THEN** it is refused, with the reason group full (413); Dana's phone is still a member phone, and the new phone is not

#### Scenario: one group is full, and the other is not touched either

- **WHEN** Dana's phone's approval lists Brisbane and Tokyo, and the size of the events Tokyo stores is 100 bytes short of the limit; the new phone sends the finish request, with one 200-byte event for Brisbane and one 200-byte event for Tokyo
- **THEN** it is refused, with the reason group full; Brisbane's events are not stored, and the member phones of the two groups have not changed

#### Scenario: finishing after being refused

- **WHEN** the new phone sends the finish request for X with an extra group in `groups`, and it is refused; then it sends the right one
- **THEN** the move is done

### Requirement: SHARING-316.2 The phone that finished a move sends again and gets the same answer

WHEN the phone that finished a move sends the finish request for it again, with the groups and event IDs `groups` lists the same as when it finished it, the API SHALL answer that the move is done, with the response the same as the first time's: each event's sequence number is the one it was stored with; it changes nothing, does not store the events again, and the groups do not need a key rotation again because of it. So when the new phone gets no response, sending again lets it learn that it has in fact succeeded. The API records the event ID and sequence number of every event it stored for each group when the move was finished, until the cleanup deletes this record (sync's SYNC-322.2): as long as this phone is still a member phone of any group of that move, the record is kept, however long it has been, and whether or not those events have already been deleted by the cleanup. IF the groups `groups` lists are different, or one group's event IDs are not exactly those it stored for that group when the move was finished, THEN the API SHALL refuse it with the reason invalid body. What another phone gets is no such move (SHARING-313.3).

#### Scenario: the response did not arrive

- **WHEN** the new phone finishes X; it sends the same request again at T+2,000
- **THEN** the response is `{"groups":[{"groupId":"9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8","events":[{"id":"<E's event ID>","sequence":1}]}]}`, exactly the same as the first time's; Brisbane still has only one event, E

#### Scenario: sending again after a key rotation and an hour

- **WHEN** after finishing X, the new phone rotates Brisbane's key; it sends the same request again at T+2H
- **THEN** the response is `{"groups":[{"groupId":"9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8","events":[{"id":"<E's event ID>","sequence":1}]}]}`, the same as the first time's, not move expired, nor move stale; Brisbane's key epoch is still 2, and it needs no key rotation

#### Scenario: carrying other events

- **WHEN** after finishing X, the new phone sends it again, with the event replaced by one with another event ID
- **THEN** it is refused, with the reason invalid body; that event is not stored

#### Scenario: another phone

- **WHEN** after the new phone finishes X, Casey's phone sends the finish request for X with the same body
- **THEN** it is refused, with the reason no such move

### Requirement: SHARING-317.1 A phone replaced by moving to a new phone gets, for its uploads and downloads in those groups, a response saying it was replaced by moving to a new phone

WHEN a finish request replaces a phone (SHARING-314.2), the API SHALL, from that transaction on, treat it for each group of that move as it treats a phone taken over (SHARING-305.1), only the value of `x-replaced` being different: every request it sends for this group is refused, with the reason not a member, with exactly the same status code and body as a phone that has never been a member phone gets; when its uploads and downloads are refused this way, the response also carries the header `x-replaced`, whose value is `transfer`; when other requests are refused this way, it does not, nor does a leave request. The API keeps this record until one of these two things happens: that phone becomes a member phone of this group again (by being approved, by taking over someone, or by moving in as the new phone of a move), or this group is deleted; the cleanup does not delete it however much time has passed (sync's SYNC-141.6). For a phone in a group, at most one kind is recorded: the later one overwrites the earlier one.

#### Scenario: uploading and downloading after being replaced by moving to a new phone

- **WHEN** after the new phone finishes X, Dana's phone uploads an event to Brisbane, then downloads from cursor 0; a registered phone that has never been a member phone sends the same two requests
- **THEN** all four requests are refused, with the reason not a member (403), the body of each being `{"error":"not-a-member"}`; the two responses Dana's phone gets have the header `x-replaced: transfer`, and the ones the other phone gets do not have this header

#### Scenario: other requests

- **WHEN** after the new phone finishes X, Dana's phone sends to Brisbane: asking whether there is a snapshot, creating an invite, listing requests, rotating the key, getting keys, listing member phones and leaving
- **THEN** all seven requests are refused, with the reason not a member, none of them with `x-replaced`

#### Scenario: the two groups are each recorded

- **WHEN** Dana's phone's move lists Brisbane and Tokyo; after the new phone finishes it, Dana's phone downloads each of the two groups from cursor 0
- **THEN** the two responses each have `x-replaced: transfer`

#### Scenario: one year later

- **WHEN** the new phone finishes X at T+1,000; cleanup at T+365D; after that, Dana's phone downloads Brisbane from cursor 0
- **THEN** it is refused, with the reason not a member, the response still having `x-replaced: transfer`

#### Scenario: moving back

- **WHEN** after the new phone finishes X and rotates Brisbane's key, to key epoch 2, with a key rotation request that carries no events, Dana's phone starts another move Y, the new phone approves Y, with Brisbane's item `{"epoch":2,"cursor":1}`, and Dana's phone finishes Y; after that, the two phones each download Brisbane from cursor 0
- **THEN** the new phone is refused, the response having `x-replaced: transfer`; Dana's phone gets a page

#### Scenario: taken over after being replaced by moving to a new phone

- **WHEN** after the new phone finishes X and rotates Brisbane's key, Taylor's phone creates an invite with code A, Dana's phone is approved to join Brisbane under it, and is later removed by a request of the takeover API; it downloads Brisbane from cursor 0
- **THEN** the response's `x-replaced` is `takeover`

### Requirement: SHARING-319.2 A malformed request of the move API, and the reason when a request has more than one problem

IF a request of the move API is malformed, THEN the API SHALL refuse it with the reason invalid body, changing nothing: the move ID in the path is not 64 lowercase hexadecimal characters; the URL carries a query; the start request carries a body; the body of the approval request or of the finish request is not JSON, or not of the kind SHARING-335.2 says; the request to connect is not a WebSocket upgrade request. IF a request has more than one problem, THEN the API SHALL report the reason that comes first in this order: first the checks on signed requests (SHARING-31.2); then malformed; then no such move; then move used, except that when the phone that started the move sends the finish request, it is not refused but answered as SHARING-316.2 says, and nothing further is looked at; then move expired (these three all as SHARING-313.3 says; for a start request, no such move is as SHARING-421.1 says). After that, for starting a move, move taken (SHARING-367.2); for approving, in order, move taken, a resend that differs from the approval (SHARING-368.1) and move stale (SHARING-311.2); for connecting, that side already being connected, or the receiving side not being connected (SHARING-369.1); for finishing the move, in order, move stale (SHARING-313.3), the groups not matching, already a member and group full (SHARING-315.2).

#### Scenario: a malformed path

- **WHEN** the new phone sends `PUT /transfers/<63 hexadecimal characters>`, `PUT /transfers/<X in uppercase>`, `PUT /transfers/<X>?a=1`, `POST /transfers/<X>/approval?a=1`, `POST /transfers/<X>/finish?a=1`, and the upgrade request `GET /transfers/<X>/socket?a=1`
- **THEN** each is refused, with the reason invalid body (400); there is no move X in the database

#### Scenario: a malformed body

- **WHEN** the new phone sends `PUT /transfers/<X>` with the body `{}`; after the new phone starts X, Dana's phone sends `POST /transfers/<X>/approval` with the body `not json`, `{}`, or one whose `groups` is an empty array; after Dana approves X, the new phone sends `POST /transfers/<X>/finish` with the body `{}`, or one with an extra `token`
- **THEN** each is refused, with the reason invalid body; the start request that carried a body did not start X

#### Scenario: not an upgrade request

- **WHEN** after the new phone starts X, it sends a signed `GET /transfers/<X>/socket` that is not an upgrade request
- **THEN** it is refused, with the reason invalid body (400)

#### Scenario: malformed before no such move

- **WHEN** Dana's phone sends an approval request with the body `{}` for a move ID the API does not keep
- **THEN** it is refused, with the reason invalid body

#### Scenario: expired and taken

- **WHEN** the new phone starts X; Casey's phone sends `PUT /transfers/<X>` at T+600,000
- **THEN** it is refused, with the reason move expired, not move taken

#### Scenario: taken and stale

- **WHEN** the new phone starts X, and Casey's phone has approved it first; Dana's phone sends an approval request with `epoch` 2
- **THEN** it is refused, with the reason move taken, not move stale

#### Scenario: the resend differs, and the move happens to be stale too

- **WHEN** after Dana approves X, Taylor's phone removes Casey's phone, and the key epoch becomes 2; Dana's phone sends the approval request again with `epoch` 2
- **THEN** it is refused, with the reason invalid body, not answered that the move is approved

#### Scenario: expired and stale

- **WHEN** after Dana approves X, Taylor's phone removes Casey's phone, and the key epoch becomes 2; the new phone sends the finish request for X at T+500+3,600,000
- **THEN** it is refused, with the reason move expired, not move stale

#### Scenario: stale, and the groups do not match either

- **WHEN** after Dana approves X, Casey's phone leaves Brisbane; the new phone sends the finish request for X with an extra group in `groups`
- **THEN** it is refused, with the reason move stale, not invalid body

#### Scenario: the groups do not match, and the phone sending it is a member phone too

- **WHEN** Casey's phone starts X, and Dana's phone approves X; Casey's phone sends the finish request for X with an extra group in `groups`
- **THEN** it is refused, with the reason invalid body, not already a member

#### Scenario: already a member, and the group is full too

- **WHEN** the size of the events Brisbane stores is 100 bytes short of the limit; Casey's phone starts X, and Dana's phone approves X; Casey's phone sends the finish request for X
- **THEN** it is refused, with the reason already a member, not group full

### Requirement: SHARING-329.3 For a move, the API stores only the move ID and its digest, device IDs, times and each group's items, and stores none of what the room relays

The API SHALL store only these about a move: the move ID; the device ID of the phone that started it, and the start time; the device ID of the phone that approved it, the approval time, and each group's group ID, key epoch and cursor, and whether the group has been deleted since the approval or its history is unknown (SHARING-313.3), kept only for the lifetime of that approval; when it has been finished, the time it was finished, and the event ID and sequence number of each event it stored for each group; and the changes to the groups that SHARING-314.2 describes, and the group ID and device ID of each phone replaced by moving to a new phone; and the SHA-256 digest of the move ID (SHARING-421.1). The API stores the digest when the move starts, in the same transaction, and keeps it permanently. It stores the digest by itself, with no associated move ID, device ID, time, group or message. It stores none of the messages the room relays, whether text or binary: a phone's box public key, the box holding the bundle key and each chunk's content are not in the database. Other headers of the requests are not stored; the body a refused request carries is not stored. The bundle key and the verification code are in no request or message, so the API cannot decrypt any chunk. When the API deletes a move's record, it removes the approval and its group information with it. Only the separate digest remains of the move's own record. The move ID cannot be found in the database, whether as text or as its 32 bytes. Deleting the record does not undo the changes a finished move made to its groups or delete the record of each phone it replaced (sync's SYNC-322.2).

#### Scenario: the database after relaying

- **WHEN** the new phone and Dana's phone are connected to X, the requests carrying `User-Agent: DanasPhone/1.0`; Dana's phone sends `{"type":"hello","boxKey":"<B in hexadecimal>"}`, `{"type":"key","box":"<K in hexadecimal>"}` and a binary message whose content is C, where B is 32, K is 73 and C is 300 random bytes, and the new phone receives them all
- **THEN** B, K, C and `DanasPhone` cannot be found in the database, whether as raw bytes, hexadecimal or Base64

#### Scenario: the database after finishing

- **WHEN** the new phone finishes X
- **THEN** X, the new phone's device ID and E's content can be found in the database

#### Scenario: a refused request

- **WHEN** after Dana approves X, the new phone sends the finish request for X with an extra group in `groups`, whose event is F
- **THEN** F's content cannot be found in the database

#### Scenario: a move replaced

- **WHEN** after Dana approves X, the new phone starts another move, Y
- **THEN** X cannot be found in the database, whether as text or as its 32 bytes

#### Scenario: a move ID that cannot be started again

- **WHEN** after Dana approves X, the new phone starts another move, Y; a third registered phone sends a start request for X, and it is refused (SHARING-421.1)
- **THEN** X still cannot be found in the database, whether as text or as its 32 bytes

#### Scenario: an approved move whose group was deleted is cleaned up

- **WHEN** Dana's phone is the only member phone of G. The new phone starts X at T. Dana's phone approves X at T+500, listing G, and leaves G, so G is deleted. Cleanup runs at T+500+3,600,000 and again 365 days after T. The new phone then tries to start X again
- **THEN** once X has started, the SHA-256 digest of X can be found in the database, once. After the first cleanup the only new value in the database since before X started is the digest. Neither X (as text or as its 32 bytes) nor G's group ID can be found. After the second cleanup the digest is still there, and the start request is refused with the reason no such move.

#### Scenario: a finished move's record is deleted

- **WHEN** the new phone finishes X, then leaves Brisbane. Cleanup runs
- **THEN** the database holds one digest of X and no raw ID for X. Dana's phone's download of Brisbane is still refused with `x-replaced: transfer`, and Taylor's phone's download still gets E

### Requirement: SHARING-336.2 The same path with another method is not a request of the move API

IF a signed request is sent to `/transfers/<move ID>`, `/transfers/<move ID>/approval`, `/transfers/<move ID>/socket` or `/transfers/<move ID>/finish`, and its method is not the one that path's request uses (in order, `PUT`, `POST`, `GET` and `POST`), THEN the API SHALL treat it as a request whose path has no route, answer not found, and change nothing. The same goes for `HEAD`. `/transfers/<move ID>/chunks/<number>` and `/t` have no route either.

#### Scenario: other methods

- **WHEN** after Dana approves X, the new phone sends `GET`, `POST`, `DELETE` and `HEAD` to `/transfers/<X>`, `GET`, `PUT`, `DELETE` and `HEAD` to `/transfers/<X>/approval`, `POST`, `PUT`, `DELETE` and `HEAD` to `/transfers/<X>/socket`, and `GET`, `PUT`, `DELETE` and `HEAD` to `/transfers/<X>/finish`
- **THEN** all 16 requests get not found (404), not any kind of refusal; X and Dana's phone's approval are still there, and Dana's phone is still a member phone

#### Scenario: earlier paths

- **WHEN** the new phone sends a signed `GET /transfers/<X>/chunks/0` and a signed `PUT /transfers/<X>/chunks/0`; someone sends an unsigned `GET /t`
- **THEN** the first two get not found (404); the third is refused as SHARING-32.1 says, and is not the download page

### Requirement: SHARING-337.3 A finish request and other requests that arrive together give the same result as ones that arrive one after another

WHEN a finish request arrives together with other requests—the same request sent again, those groups' key rotations, takeovers, approvals to join, leaves, uploads and downloads, the phone that approved the move approving another move, or the new phone's own request to join one of those groups—the API SHALL make the result the same as that of one of the orders of their arriving one after another: a move is finished at most once; in each group, the phone that approved the move either is still a member phone and the new phone is not, or the other way round, with no group having switched while another has not; the requests are all answered and do not block one another. When both requests would succeed on their own and the new phone submits a request to join under a valid invite, either order is allowed. If the request to join comes first, SHARING-112.1 and SHARING-420.1 apply. If the finish comes first, SHARING-115.1 applies. In either order the move is done, the new phone is a member phone of that group and neither its request nor the content remains. WHEN two phones approve the same move at the same time, the API SHALL record only one phone's approval.

#### Scenario: the same request arriving two times at the same time

- **WHEN** after Dana approves X, the new phone sends two identical finish requests for X at the same time
- **THEN** the two each get the answer that the move is done, with the same response; Brisbane has only one event, E, and the three member phones are Taylor's phone, Casey's phone and the new phone

#### Scenario: a finish and a key rotation at the same time

- **WHEN** after Dana approves X, the new phone sends the finish request for X, and Taylor's phone at the same time sends a key rotation request that removes Casey's phone, with `epoch` 2, `boxes` for Taylor's phone and Dana's phone, and no events
- **THEN** one of these two results: the move is done, and the key rotation is refused, with the reason different member phones; or the key is rotated, and finishing the move is refused, with the reason move stale, and Dana's phone is still a member phone

#### Scenario: a finish and the old phone approving another move at the same time

- **WHEN** after Dana approves X, another registered phone starts Y; the new phone sends the finish request for X, and Dana's phone at the same time sends the approval request for Y
- **THEN** one of these two results: the move is done, and approving Y is refused, with the reason move stale; or Y is approved, and finishing X is refused, with the reason no such move, and Dana's phone is still a member phone

#### Scenario: a move of two groups and a leave from one of them at the same time

- **WHEN** Dana's phone's approval lists Brisbane and Tokyo; the new phone sends the finish request for it, and Casey's phone at the same time leaves Brisbane
- **THEN** the two requests are each answered; the new phone is either a member phone of the two groups, or of neither

#### Scenario: a finish and the new phone's own request to join at the same time

- **WHEN** Brisbane has a valid invite with code A and another phone's request Q under it. After Dana approves X, the new phone sends the finish request for X and request P under code A at the same time
- **THEN** the move is done. P gets either 200 with code A or 409 `already-a-member`. In both cases Brisbane's members are Taylor's phone, Casey's phone and the new phone. The new phone lists only Q and the database contains none of P's content

#### Scenario: two phones approve at the same time

- **WHEN** the new phone starts X; Dana's phone and Casey's phone send the approval request for X at the same time
- **THEN** exactly one gets the answer that the move is approved, and the other is refused, with the reason move taken; in the database, X has only one phone's approval

### Requirement: SHARING-340.2 Move to a New Phone shows according to whether this phone is in a shared ledger

WHEN the user taps "Move to a New Phone" on the Settings root screen (shell's SHELL-71.3), the mobile app SHALL push a screen titled "Move to a New Phone" on the Settings tab, whose content follows the local data at the time it opens, and changes when the local data changes afterwards. When this phone has a shared ledger waiting for the move to finish, it follows SHARING-357.2; while a move is in progress, it follows the requirement for that stage (SHARING-373.1, SHARING-377.1, SHARING-378.1 and SHARING-382.2). Otherwise, when this phone is in at least one shared ledger, it is the old phone's side, which from top to bottom is: "Move everything on this phone to a new phone, including your place in your shared groups. Afterward, this phone keeps your personal expenses and a read-only copy of each shared group."; "On the new phone, go to Settings > Move to a New Phone and tap Show QR Code. Then scan it here."; a button with the role button and the accessibility label "Scan QR Code"; "Can't scan? On the new phone, tap Share Code, send the code to this phone, and paste it here."; a text field, with the accessibility label "Code from New Phone" and the placeholder "Paste code", which does not autocorrect spelling and does not capitalize automatically; and a button with the role button and the accessibility label "Continue". Otherwise it is the new phone's side, which from top to bottom is: "Move everything from your old phone to this one, including your place in your shared groups."; "Tap Show QR Code. Then, on your old phone, go to Settings > Move to a New Phone and scan it."; a button with the role button and the accessibility label "Show QR Code"; and "This moves a phone that is in a shared group. To move only personal expenses, use Export Data on the old phone and Import Data on this one.". Opening this screen sends no request, and does not ask for camera permission.

#### Scenario: a phone in a shared ledger

- **WHEN** Dana's phone taps "Move to a New Phone"
- **THEN** the screen's title is "Move to a New Phone", and from top to bottom are "Move everything on this phone to a new phone, including your place in your shared groups. Afterward, this phone keeps your personal expenses and a read-only copy of each shared group.", "On the new phone, go to Settings > Move to a New Phone and tap Show QR Code. Then scan it here.", "Scan QR Code", "Can't scan? On the new phone, tap Share Code, send the code to this phone, and paste it here.", the text field with the accessibility label "Code from New Phone" and "Continue"; there is no "Show QR Code"; the API has received no request, and the system has not been asked for camera permission

#### Scenario: a phone that has just installed the app

- **WHEN** the new phone taps "Move to a New Phone"
- **THEN** from top to bottom are "Move everything from your old phone to this one, including your place in your shared groups.", "Tap Show QR Code. Then, on your old phone, go to Settings > Move to a New Phone and scan it.", "Show QR Code" and "This moves a phone that is in a shared group. To move only personal expenses, use Export Data on the old phone and Import Data on this one."; there is no "Scan QR Code", text field or "Continue"; this phone still has no device identity

#### Scenario: only read-only copies and groups that are not shared ledgers

- **WHEN** on the phone, Brisbane is a read-only copy, and Tokyo is not a shared ledger; "Move to a New Phone" is tapped
- **THEN** it is the new phone's side

#### Scenario: becoming a read-only copy while the screen is open

- **WHEN** while Dana's phone has this screen open, a sync makes Brisbane a read-only copy
- **THEN** the screen changes to the new phone's side without having to be opened again

### Requirement: SHARING-373.1 Tapping Show QR Code starts a move, connects to the room and shows the pairing code's QR code

WHEN the user taps "Show QR Code", and this phone is not stopped by SHARING-362.3, the mobile app SHALL use 32 bytes from `expo-crypto`'s `getRandomValues` or `getRandomBytesAsync` as the move ID (written as 64 lowercase hexadecimal characters), and send the start request (SHARING-367.2)—when this phone has no device identity, this is its first request, so it first creates a device identity and registers (SHARING-20.1, SHARING-22.1)—and once the API answers that the move has started, connect to that move's room (SHARING-369.1), the upgrade request carrying a signature in the same form as other requests (SHARING-25.1), with no body; once connected, the screen shows from top to bottom: the QR code of the pairing code (SHARING-363.1; the move ID and this phone's box public key, SHARING-136.1), with the accessibility label "Move QR code"; "On your old phone, go to Settings > Move to a New Phone and scan this code."; a button with the role button and the accessibility label "Share Code"; "If the old phone can't scan, share the code to it and paste it there."; and a button with the role button and the accessibility label "Cancel". From the tap until it connects, the screen is SHARING-382.2's "Preparing…". The seed and the box private key are not in the pairing code, nor in any request or message. IF the start request gets no response, the app was built without the API's URL, or the room cannot be connected to, THEN the mobile app SHALL not show the QR code, and show an alert titled "Unable to Show QR Code" with the message "Connect to the internet and try again."; IF the start request is refused or gets a response the phone cannot read, THEN the message is "Something went wrong. Try again.". After these two cases, the screen goes back to SHARING-340.2's new phone's side, and the local data does not change, except for the device identity.

#### Scenario: showing

- **WHEN** the new phone taps "Show QR Code"
- **THEN** the API receives, in order, the registration, `PUT /transfers/<move ID>` (with no body) and the upgrade request `GET /transfers/<the same move ID>/socket`, the latter two signed under the new phone's device ID; the screen from top to bottom is the QR code, "On your old phone, go to Settings > Move to a New Phone and scan this code.", "Share Code", "If the old phone can't scan, share the code to it and paste it there." and "Cancel"; the QR code's content is `semove1-<that move ID>-<the box public key derived from this phone's seed>`

#### Scenario: a phone that already has a device identity

- **WHEN** this phone is registered and not in any shared ledger; "Show QR Code" is tapped
- **THEN** the API receives no registration; the start request is signed under this phone's original device ID

#### Scenario: no network

- **WHEN** the new phone has no network, and "Show QR Code" is tapped
- **THEN** "Unable to Show QR Code" shows, with the message "Connect to the internet and try again."; after it is closed, the screen is the new phone's side, with no QR code

#### Scenario: without the API's URL

- **WHEN** the app was built without the API's URL, and "Show QR Code" is tapped
- **THEN** "Unable to Show QR Code" shows, with the message "Connect to the internet and try again."; this phone still has no device identity

#### Scenario: the room cannot be connected to

- **WHEN** the API answers that the move has started, and the room's connection cannot be opened
- **THEN** "Unable to Show QR Code" shows, with the message "Connect to the internet and try again."; there is no QR code

#### Scenario: refused, or a response the phone cannot read

- **WHEN** the API answers the start request with 500; or with 200 and `{"ok":true}`; or refuses it, with the reason move taken
- **THEN** in each case, "Unable to Show QR Code" shows, with the message "Something went wrong. Try again."; no request to connect is sent

#### Scenario: what does not leave the phone

- **WHEN** the new phone has shown the QR code
- **THEN** neither the seed nor the box private key can be found in the pairing code, or in the URL, headers and body of any request it sent, whether as raw bytes, hexadecimal or Base64

### Requirement: SHARING-374.1 The QR code shows until the old phone sends something, it expires or it is cancelled

WHILE the new phone shows the QR code or the verification code (SHARING-378.1), the mobile app SHALL keep the move ID, the pairing code and the verification code only in memory, not writing them to the local data or the secure store: on leaving this screen and coming back, it still shows the same one, and sends no new request; after the app is relaunched, it no longer shows it. WHEN the phone's corrected time is no earlier than the `expiresAtMs` the API returned, and this phone has not yet sent `ready` (SHARING-380.1), the mobile app SHALL end this move: send `stop` when the peer is connected, close the connection, return the screen to SHARING-340.2, and show an alert titled "QR Code Expired" with the message "Show a new QR code to try again.". After `ready` has been sent, it no longer looks at this time. Tapping "Show QR Code" again gives another move ID: the earlier one can no longer be used on the API (SHARING-367.2).

#### Scenario: leaving and coming back

- **WHEN** the new phone has shown the QR code at T; it goes back to the Settings root screen, and "Move to a New Phone" is tapped again
- **THEN** the same QR code shows; the API has received no new request

#### Scenario: after a relaunch

- **WHEN** then the app is relaunched, and "Move to a New Phone" is tapped
- **THEN** the screen is the new phone's side, with no QR code

#### Scenario: ten minutes

- **WHEN** the new phone has shown the QR code at T, the API answering `{"expiresAtMs":<T+600,000>}`, and the clock offset is 0; the phone's clock reaches T+599,999, then T+600,000
- **THEN** at the former moment, the QR code is still there; at the latter, the connection closes, "QR Code Expired" shows, with the message "Show a new QR code to try again.", and the screen is the new phone's side

#### Scenario: expiring while the verification code shows

- **WHEN** the new phone has shown the QR code at T, the API answering `{"expiresAtMs":<T+600,000>}`, and the clock offset is 0; it shows the verification code, and the peer has not yet sent `key`; the phone's clock reaches T+600,000
- **THEN** the peer receives `{"type":"stop"}`, and the connection closes; "QR Code Expired" shows

#### Scenario: after sending ready

- **WHEN** the new phone shows the verification code, the peer sends the right box at T+590,000, and the new phone answers with `ready`; the phone's clock reaches T+600,000
- **THEN** there is no "QR Code Expired", the connection is still open, and the screen is still "Waiting for your old phone…"

#### Scenario: showing again

- **WHEN** after the QR code expires, "Show QR Code" is tapped again
- **THEN** the API receives a start request with another move ID; the QR code's content is different from the original one's

### Requirement: SHARING-375.1 Tapping Share Code hands the pairing code to the share sheet

WHEN the user taps "Share Code", the mobile app SHALL open the share sheet, and hand it only the pairing code's text (SHARING-363.1) as its content, with no other text. The share sheet being open or being closed neither ends this move nor sends any request.

#### Scenario: sharing

- **WHEN** the new phone shows the QR code, and "Share Code" is tapped
- **THEN** the share sheet opens, and its content is that pairing code, the same as the QR code's content, with no other characters; the QR code is still there, and the connection is still open

### Requirement: SHARING-376.1 Tapping Scan QR Code asks for camera permission and scans in the app

WHEN the user taps "Scan QR Code", the mobile app SHALL, when the system has not yet decided whether this app may use the camera, ask the system to ask the user, the description on iOS being "The camera scans the QR code on your new phone when you move your data to it.". When it may use the camera, the mobile app SHALL cover the screen with a screen titled "Scan QR Code", which from top to bottom has the camera view (with the accessibility label "QR code scanner", recognizing only QR codes), "Point the camera at the QR code on your new phone." and a button with the role button and the accessibility label "Cancel". WHEN the scanner reads a QR code whose text is a pairing code (SHARING-363.1), the mobile app SHALL close the scanner and continue as SHARING-341.3 says, and nothing it reads afterwards counts; when its text is not a pairing code, it stays on the scanner, shows "This isn't a QR code from Move to a New Phone." below that sentence, and keeps scanning. Tapping "Cancel" closes the scanner and does nothing else. IF the user does not allow it, or did not allow it before, THEN the mobile app SHALL not open the scanner, and show an alert titled "Camera Access Needed" with the message "To scan, allow camera access for this app in the Settings app. You can also paste the code instead.". The app uses the camera only while the scanner is open, and does not store what it sees. Moving to a new phone does not start from a link: a `shared-expense-tracker://t` link the system hands over is handled as SHARING-74.1 says, like other unrecognized paths, and does not open Move to a New Phone or send any request.

#### Scenario: the first tap

- **WHEN** the system has not yet decided on camera permission; Dana's phone taps "Scan QR Code", and the user allows it
- **THEN** the system is asked once; a screen titled "Scan QR Code" covers the screen, with the camera view, "Point the camera at the QR code on your new phone." and "Cancel"; the API has received no request

#### Scenario: allowed before

- **WHEN** the system has already allowed this app to use the camera; "Scan QR Code" is tapped
- **THEN** the system is not asked again; the scanner opens

#### Scenario: a pairing code scanned

- **WHEN** the scanner reads a QR code whose content is P
- **THEN** the scanner closes; the API receives Brisbane's download: it has started as SHARING-341.3 says

#### Scenario: the same QR code read several times

- **WHEN** the scanner reports a QR code whose content is P three times in a row
- **THEN** it starts only once: the API receives Brisbane's sync only once, and after it only one request to connect to X

#### Scenario: another QR code scanned

- **WHEN** the scanner reads a QR code whose content is an invite link; or one whose content is `hello`
- **THEN** the scanner is still open, with "This isn't a QR code from Move to a New Phone." added below "Point the camera at the QR code on your new phone."; the API has received no request. Then it reads P: the scanner closes, and the move starts as usual

#### Scenario: tapping Cancel

- **WHEN** with the scanner open, "Cancel" is tapped
- **THEN** the scanner closes, and the screen is the old phone's side; the API has received no request

#### Scenario: not allowed

- **WHEN** the user does not allow it when the system asks for camera permission; or the user did not allow it before, and "Scan QR Code" is tapped
- **THEN** in each case, the scanner does not open; "Camera Access Needed" shows, with the message "To scan, allow camera access for this app in the Settings app. You can also paste the code instead."

#### Scenario: the camera permission's description

- **WHEN** the app's configuration is read
- **THEN** the camera usage description for iOS is "The camera scans the QR code on your new phone when you move your data to it."

#### Scenario: a link does not start a move

- **WHEN** the system hands `shared-expense-tracker://t#<P>` to the app on Dana's phone; or `shared-expense-tracker://t#0123456789ABCDEFGHJKMNPQRSTV`
- **THEN** neither Move to a New Phone nor Join Group opens; the API has received no request

### Requirement: SHARING-347.2 Continue can be tapped only when the text field holds a pairing code

WHILE the text of the "Code from New Phone" field, read under SHARING-363.1, is not a pairing code, the mobile app SHALL keep "Continue" disabled; when it is a pairing code, it can be tapped. WHEN the user taps "Continue", the mobile app SHALL continue as SHARING-341.3 says with the pairing code in the field, the same as when it is scanned. Typing does not change the characters the user pasted.

#### Scenario: nothing pasted yet

- **WHEN** the text field is empty; or an invite link is pasted; or P without its last character is pasted
- **THEN** "Continue" is disabled in each case

#### Scenario: pasted

- **WHEN** P is pasted; or P with one extra newline at each end
- **THEN** "Continue" can be tapped in each case; the text field still holds the characters pasted

#### Scenario: tapping Continue

- **WHEN** P is pasted, and "Continue" is tapped
- **THEN** the API receives Brisbane's download, then the request to connect to X; the system is not asked for camera permission

### Requirement: SHARING-341.3 After reading the pairing code, syncs first, and does not go on when a shared ledger has unsent changes

WHEN the old phone reads a pairing code, that is, by scanning it (SHARING-376.1) or by tapping "Continue" (SHARING-347.2), the mobile app SHALL first sync each shared ledger this phone is in once (SYNC-68.4), without the extra hold on either preparation pass (SYNC-486.1), together with the key rotation, the getting of keys and the sync again that SHARING-275.2 and SHARING-278.2 go on to do when that sync ends, one after another, and go on (SHARING-342.2) only after they have all ended: the approval request has to list the group's current key epoch (SHARING-311.2), and when another phone has rotated the key, this phone has to get that key first. Without a response to every request (SYNC-316.2), follow-up requests included, or without the API URL in the build, preparation stops with an alert titled "Unable to Move Data" with the message "Connect to the internet and try again.". After all responses, any events waiting to upload or confirmed but not yet covered by the cursor (SYNC-161.1) in a shared ledger this phone belongs to at export time (SHARING-342.2) require deleting this attempt's temporary files and repeating preparation from the sync. A sync may itself write events (SHARING-284.1), which can be sent only by syncing again. With such events still present the second time, preparation stops, deletes the temporary files and shows an alert with the same title and the message "Some changes in your shared groups haven't been sent yet. Try again later.": the bundle must not hold events not yet uploaded, since the new phone cannot upload them for the old phone (sync's SYNC-65.1); events that have been confirmed but that the cursor does not cover yet may later become events waiting to upload again, so it must not hold them either. What is looked at is the moment of the export file, so changes saved after the sync and before the export file is written count too. With no shared ledger left after syncing, preparation stops without an alert and the screen becomes the new phone's side as SHARING-340.2 says. A read-only copy's events waiting to upload do not count: they are not uploaded (SYNC-302.1). Up to this point this phone has not connected to the room yet, nothing has been sent to the new phone, and the local data does not change except for what the sync writes.

#### Scenario: syncing first

- **WHEN** Dana's phone is also in Tokyo; it reads P
- **THEN** the API first receives the download of one sync each for Brisbane and Tokyo, and only then the request to connect to X

#### Scenario: no network

- **WHEN** the phone has no network, and reads P
- **THEN** "Unable to Move Data" shows, with the message "Connect to the internet and try again."; the screen is still the old phone's side; the API receives no request to connect to X

#### Scenario: without the API's URL

- **WHEN** the app was built without the API's URL, and it reads P
- **THEN** "Unable to Move Data" shows, with the message "Connect to the internet and try again."

#### Scenario: the sync that follows gets no response

- **WHEN** another phone has rotated the key; Dana's phone reads P, the first sync gets a response, and the sync after it gets the new group key gets no response
- **THEN** "Unable to Move Data" shows, with the message "Connect to the internet and try again."; the API receives no request to connect to X

#### Scenario: changes not sent yet

- **WHEN** Dana's phone has added Lunch in Brisbane; the API refuses its upload, with the reason group full; it reads P
- **THEN** the API receives two rounds of Brisbane's sync; then "Unable to Move Data" shows, with the message "Some changes in your shared groups haven't been sent yet. Try again later."; the API receives no request to connect to X, and no temporary files are left on the phone

#### Scenario: an event the sync itself writes, sent the second time

- **WHEN** the first sync after Dana's phone reads P writes an event that revokes an invite as SHARING-284.1 says, and that sync does not upload it
- **THEN** there is no alert: the second sync uploads it, and the phone then connects to X as usual

#### Scenario: sent during the sync

- **WHEN** Dana's phone added Lunch in Brisbane while offline; once it has a network, it reads P
- **THEN** the first sync uploads Lunch's event, and the phone then connects to X as usual, without syncing again

#### Scenario: after another member moves to a new phone

- **WHEN** Dana has moved to a new phone, and the new phone has rotated Brisbane's key, to key epoch 2, with a key rotation request that has a box for Taylor's phone and carries one event, roster record D changed to represent no one (SHARING-354.2); Taylor's phone, a member phone of Brisbane that has only the group key of key epoch 1, has not synced since then, and reads the pairing code of another new phone
- **THEN** Taylor's phone's download stops before an event of key epoch 2; it gets the group key of key epoch 2, syncs again, and only then connects to the room

#### Scenario: finding during the sync that it has been removed

- **WHEN** Taylor's phone has removed Dana's phone; Dana's phone reads P
- **THEN** Brisbane becomes a read-only copy; there is no alert, and the screen becomes the new phone's side; the API receives no request to connect to X

#### Scenario: a read-only copy's do not count

- **WHEN** Dana's phone also has a read-only copy, Tokyo, which has two events waiting to upload; it reads P
- **THEN** it connects to X as usual

### Requirement: SHARING-342.2 After the sync, writes all the data and the group keys as a bundle, cut into pieces

WHEN, after SHARING-341.3's sync, it can go on, the mobile app SHALL write all of this phone's data as an export file, the same as "Export Data" writes, the data at one moment, carrying the export time (backup's BACKUP-3.1, BACKUP-4.1); read from the secure store every group key stored for each shared ledger this phone is in (sync's SYNC-66.1, SYNC-94.1); and write the two as a bundle (SHARING-334.1), cut into pieces of 262,103 bytes each from the start. The group keys of read-only copies are not in the bundle. The seed is not in the bundle. The export file is a temporary file, deleted after this move ends (the same kind of file as backup's BACKUP-21.1); writing the bundle does not change the local data. IF the bundle is more than 256 pieces (67,098,368 bytes), THEN the mobile app SHALL not go on, delete the temporary files, and show an alert titled "Unable to Move Data" with the message "This phone has more data than can be moved this way.". IF the secure store lacks the group key of a shared ledger's current key epoch, or the export file cannot be written, THEN the message is "Something went wrong. Try again.". In each of these two cases, the phone has not connected to the room yet.

#### Scenario: too large

- **WHEN** the data on the phone makes the bundle more than 67,098,368 bytes, and it reads P
- **THEN** "Unable to Move Data" shows, with the message "This phone has more data than can be moved this way."; the API receives no request to connect to X

#### Scenario: no group key

- **WHEN** the secure store has no group key of key epoch 1 for Brisbane, and the phone reads P
- **THEN** "Unable to Move Data" shows, with the message "Something went wrong. Try again."; the API receives no request to connect to X

#### Scenario: the local data does not change

- **WHEN** Dana's phone reads P, and is all set
- **THEN** the local data, except for what the sync wrote, is the same as before P was read

### Requirement: SHARING-377.1 Once the bundle is ready, connects to the room, sends hello, and waits for the user to type the verification code

WHEN the bundle is ready, the mobile app SHALL connect to the room of the pairing code's move ID (SHARING-369.1), the upgrade request carrying a signature in the same form as other requests (SHARING-25.1), and once connected, send `{"type":"hello","boxKey":"<this phone's box public key>"}` (SHARING-136.1, SHARING-366.1), and show on the screen, from top to bottom: "Enter the code shown on your new phone."; a text field with the accessibility label "Verification Code", using a keyboard of digits; a button with the role button and the accessibility label "Move to New Phone", which can be tapped only when the field holds a verification code (SHARING-364.1); and a button with the role button and the accessibility label "Cancel". From reading the pairing code up to this point, the screen is SHARING-382.2's "Preparing…". IF the room cannot be connected to, THEN the mobile app SHALL delete the temporary files, show an alert titled "Unable to Move Data" with the message "This phone couldn't reach your new phone. Make sure it still shows the QR code, or show a new one, then try again.", and return the screen to SHARING-340.2. Up to this point, the only thing this phone has sent out is its box public key.

#### Scenario: connecting and sending hello

- **WHEN** Dana's phone reads P, and is all set
- **THEN** after the sync's requests, the API receives the upgrade request `GET /transfers/<X>/socket`, signed under Dana's phone's device ID; the first message the peer receives is `{"type":"hello","boxKey":"<the box public key derived from Dana's phone's seed>"}`; from top to bottom, the screen is "Enter the code shown on your new phone.", the text field with the accessibility label "Verification Code", "Move to New Phone" and "Cancel"

#### Scenario: can be tapped only with six digits

- **WHEN** the field is empty; or `48291` is typed; or `482915` is typed
- **THEN** in the first two, "Move to New Phone" is disabled; in the third, it can be tapped

#### Scenario: the room cannot be connected to

- **WHEN** Dana's phone reads P, and the connection to the room cannot be opened
- **THEN** "Unable to Move Data" shows, with the message "This phone couldn't reach your new phone. Make sure it still shows the QR code, or show a new one, then try again."; the screen is the old phone's side; no temporary files are left on the phone

#### Scenario: nothing else sent yet

- **WHEN** Dana's phone is all set, and the user has not tapped "Move to New Phone" yet
- **THEN** the peer has received only that one `hello`; the API has received no approval request

### Requirement: SHARING-378.1 The new phone shows a six-digit verification code when it receives hello

WHEN the new phone is showing the QR code, and the first message the peer sends is `hello` (SHARING-366.1), the mobile app SHALL compute the verification code as SHARING-364.1 says from 4 bytes given by `expo-crypto`'s `getRandomValues` or `getRandomBytesAsync`, asking again for 4 bytes when there is no verification code, until there is one; record the box public key of `hello`; and change the screen to show, from top to bottom: "Enter this code on your old phone."; the verification code, with one space between the first three digits and the last three; and a button with the role button and the accessibility label "Cancel", with the QR code and "Share Code" no longer there. The verification code is put in no request and no message. So a person who has seen only the QR code does not have it: it appears only after a phone has connected.

#### Scenario: showing

- **WHEN** the new phone is showing the QR code; the peer connects and sends `{"type":"hello","boxKey":"<64 hexadecimal characters>"}`; the 4 bytes `expo-crypto` gives are `0001e240`
- **THEN** from top to bottom, the screen is "Enter this code on your old phone.", `123 456` and "Cancel"; there is no QR code and no "Share Code"

#### Scenario: the first set of bytes cannot be used

- **WHEN** the new phone is showing the QR code; the peer connects and sends `{"type":"hello","boxKey":"<64 hexadecimal characters>"}`; `expo-crypto` first gives `ffffffff`, then `075bcd15`
- **THEN** the verification code on the screen is `456 789`

#### Scenario: starting with 0

- **WHEN** the new phone is showing the QR code; the peer connects and sends `{"type":"hello","boxKey":"<64 hexadecimal characters>"}`; the 4 bytes `expo-crypto` gives are `000f4240`
- **THEN** the verification code on the screen is `000 000`

#### Scenario: not sent out

- **WHEN** the new phone is showing the verification code
- **THEN** the string of those six digits in a row cannot be found in any request or any message it sends

### Requirement: SHARING-379.1 When Move to New Phone is tapped, seals the bundle key into a box and sends it, and lets the code be typed again when the verification code is wrong

WHEN the user taps "Move to New Phone", the mobile app SHALL seal the bundle key—32 bytes `expo-crypto` gives at the first tap in this move, the same key every time after that—into a box as SHARING-365.1 says: with this phone's box private key, the pairing code's box public key and move ID, and the verification code in the field, the nonce being 24 bytes `expo-crypto` gives, a new one each time; send `{"type":"key","box":"<it in hexadecimal>"}`; and disable the field and "Move to New Phone" while waiting for the peer to answer. WHEN the peer answers `wrong-code`, the mobile app SHALL show an alert titled "Incorrect Code" with the message "That code doesn't match the one on your new phone. Check it and try again.", clear the field, and let the user type again. WHEN the peer answers `ready`, the mobile app SHALL continue as SHARING-381.1 says. The verification code and the bundle key are in no request, and the messages hold only that box. IF a box cannot be sealed with the pairing code's public key (SHARING-11.1), THEN the mobile app SHALL stop as SHARING-344.2 says, the message being that requirement's sentence "This QR code can't be used.".

#### Scenario: sending the box

- **WHEN** Dana's phone is all set; `482915` is typed, and "Move to New Phone" is tapped
- **THEN** the peer receives `{"type":"key","box":"…"}`; it can be opened with the new phone's box private key, the public key of `hello`, X and `482915` (SHARING-365.1), and holds 32 bytes; the field and "Move to New Phone" are disabled

#### Scenario: the verification code is wrong

- **WHEN** Dana's phone is all set; `111111` is typed, and "Move to New Phone" is tapped; the peer answers `{"type":"wrong-code"}`
- **THEN** "Incorrect Code" shows, with the message "That code doesn't match the one on your new phone. Check it and try again."; once it is closed, the field is empty, and a code can be typed again; the API receives no approval request

#### Scenario: typing again

- **WHEN** Dana's phone is all set; `111111` is typed, "Move to New Phone" is tapped, and the peer answers the box sealed with `111111` with `{"type":"wrong-code"}`; after "Incorrect Code" is closed, `482915` is typed, and "Move to New Phone" is tapped
- **THEN** the peer receives the second `key`; its box can be opened with `482915`, and the 32 bytes in it are the same as those the first box holds when opened with `111111`; the nonces of the two boxes differ

#### Scenario: not in requests

- **WHEN** Dana's phone has sent the box
- **THEN** neither the verification code nor the bundle key can be found in the URL, headers or body of any request it sends; the verification code cannot be found in the messages

### Requirement: SHARING-380.1 The new phone opens the box: it answers ready when it is right and wrong-code when it is wrong, and ends at the fifth wrong one

WHEN the new phone is showing the verification code, and the peer sends `key`, the mobile app SHALL open its box as SHARING-365.1 says with this phone's box private key, the public key of `hello`, the move ID and the verification code on the screen: when it can be opened, record the bundle key, send `{"type":"ready"}`, and change the screen as SHARING-382.2 says; when it cannot be opened, send `{"type":"wrong-code"}`, and neither the screen nor the verification code changes. IF this is the fifth box in this move that cannot be opened, THEN the mobile app SHALL not send `wrong-code`, and end this move as SHARING-349.3 says, the alert's message being "The wrong code was entered too many times. Show a new QR code and try again. Your data was not changed.". So a phone that does not know the six digits on the screen can try at most five times in one move.

#### Scenario: the right verification code

- **WHEN** the new phone is showing the verification code `123 456`; the peer sends a box sealed with `123456`
- **THEN** the peer receives `{"type":"ready"}`; the screen is "Waiting for your old phone…"

#### Scenario: a wrong verification code

- **WHEN** the new phone is showing the verification code `123 456`; the peer sends a box sealed with `654321`; then one sealed with `123456`
- **THEN** the peer first receives `{"type":"wrong-code"}`, and the screen still shows `123 456`; then it receives `{"type":"ready"}`

#### Scenario: a box for another move ID

- **WHEN** the new phone is showing the verification code `123 456`; the peer sends a box sealed with `123456` and another move ID
- **THEN** the peer receives `{"type":"wrong-code"}`

#### Scenario: the fifth time

- **WHEN** the new phone is showing the verification code `123 456`; the peer sends five boxes in a row that cannot be opened
- **THEN** the peer receives four `{"type":"wrong-code"}` and one `{"type":"stop"}`, and the connection closes; on the new phone, "Unable to Move Data" shows, with the message "The wrong code was entered too many times. Show a new QR code and try again. Your data was not changed.", and the screen is the new phone's side

### Requirement: SHARING-381.1 Once the peer answers ready, sends the approval request first, then start and each chunk

WHEN the peer answers `ready`, the mobile app SHALL send the approval request (SHARING-368.1), with `groups` being the group ID of each shared ledger this phone is in, and this phone's key epoch and cursor in it, all as the local data recorded them when the export file was written, in ascending order of group ID; once the API answers that the move is approved, send `{"type":"start","count":<number of pieces>}`, then send each chunk in order of number: each piece encrypted with the bundle key into one chunk's content (SHARING-1.1), the nonce being 24 bytes `expo-crypto` gives, one for each chunk, the associated data as SHARING-334.1 says, and one chunk being one binary message; it sends the next chunk only after the peer has answered the one before with `{"type":"ack","index":<its number>}`. Read-only copies are not in `groups`. IF the API refuses the approval request, with the reason move stale, THEN the mobile app SHALL do it again from SHARING-341.3's sync—syncing, writing the export file, bundling—and send the approval request again, with `groups` from the new export file; only when this one is refused this way too does it stop as SHARING-344.2 says: the first sync may only just have learned that a group's key was rotated. After every chunk is confirmed, this phone waits for the peer's `done` (SHARING-383.1). The bundle key, the seed and the group keys are in no request; before the approval request is sent, no chunk leaves the phone.

#### Scenario: Dana's phone

- **WHEN** Dana's phone has the personal expense Coffee; it reads P, `482915` is typed, "Move to New Phone" is tapped, and the peer answers `ready`
- **THEN** the API receives `POST /transfers/<X>/approval`, with the body `{"groups":[{"groupId":"9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8","epoch":1,"cursor":<this phone's cursor in Brisbane>}]}`; then the peer receives `{"type":"start","count":<number of pieces>}`—1 when the bundle is no more than one piece—and each chunk; they can be decrypted with the bundle key in the box and the associated data, and joined together they are the bundle: its export file is the same as what tapping "Export Data" at the same moment gives, with Brisbane and Coffee; its group keys are only the one of Brisbane's key epoch 1, the same as the one in the secure store

#### Scenario: several chunks

- **WHEN** there are 900 expenses on Dana's phone, and the bundle is larger than one piece; it reads P, `482915` is typed, "Move to New Phone" is tapped, and the peer answers `ready`
- **THEN** the `count` the peer receives is the number of pieces; it receives the next chunk only after it has answered a chunk with `ack`, each chunk once; every chunk's content except the last one's is 262,144 bytes; decrypted and joined together, the chunks are that bundle; every chunk's nonce differs

#### Scenario: no next chunk without an ack

- **WHEN** the bundle has three chunks; Dana's phone reads P, `482915` is typed, "Move to New Phone" is tapped, and the peer answers `ready`; the peer does not answer with `ack` after receiving the zeroth chunk
- **THEN** the peer has not received the first chunk

#### Scenario: several keys

- **WHEN** Brisbane's key has been rotated once, and the secure store has its group keys of key epochs 1 and 2; Dana's phone also has a read-only copy, Tokyo; it reads P, `482915` is typed, "Move to New Phone" is tapped, and the peer answers `ready`
- **THEN** the bundle holds Brisbane's two keys and none of Tokyo's; `groups` has only Brisbane, and `epoch` is 2

#### Scenario: approved first, then sent

- **WHEN** the API has not yet answered the approval request
- **THEN** the peer has received neither `start` nor any chunk

#### Scenario: doing it again when stale

- **WHEN** the API refuses the first approval request, with the reason move stale; when syncing again, Dana's phone downloads events of key epoch 2 and gets the new group key
- **THEN** the API receives the second approval request, with `epoch` being 2; once the API answers that the move is approved, the peer receives `start` and each chunk, and the bundle holds the group key of key epoch 2

#### Scenario: what is not in requests

- **WHEN** Dana's phone has the personal expense Coffee, and is all moved
- **THEN** none of the bundle key, the seed, the group keys and "Coffee" can be found in the URL, headers or body of any request it sends, whether as raw bytes, hexadecimal or Base64

### Requirement: SHARING-344.2 When the old phone cannot move the data, it tells the peer and explains

IF any of the following cases arises after the old phone has connected to the room, THEN the mobile app SHALL go no further, send `{"type":"stop"}` and then close the connection, delete the temporary files, bring the screen back to SHARING-340.2, and show an alert titled "Unable to Move Data", with a message depending on the reason. When the approval request gets no response: "Connect to the internet and try again.". When the approval request is refused, with the reason no such move, move expired, move used or move taken, or when a box cannot be sealed with the pairing code's public key (SHARING-379.1): "This QR code can't be used. Show a new one on your new phone and try again.". In the other cases—the approval request getting move stale each of the two times (SHARING-381.1), another refusal, a response the phone cannot read, or the peer sending a message that is not the one expected at this point (not a message of SHARING-366.1, a binary message, or one whose kind or number is not the one it is waiting for at this point)—the message is "Something went wrong. Try again.". When it is done again under SHARING-381.1, the cases that SHARING-341.3 and SHARING-342.2 describe also stop under this requirement, the message being each one's own sentence. In each of these cases, the local data does not change, and this phone is still in its shared ledgers; an approval already sent stays on the API, and no one uses it, until it expires (SHARING-313.3).

#### Scenario: the approval request gets no response

- **WHEN** after the peer answers `ready`, the approval request gets no response
- **THEN** the peer receives `{"type":"stop"}`, and the connection closes; "Unable to Move Data" shows, with the message "Connect to the internet and try again."; the screen is the old phone's side; no temporary file is left on the phone

#### Scenario: the QR code can no longer be used

- **WHEN** the API answers the approval request with no such move; move expired; move used; or move taken
- **THEN** in each case, the message is "This QR code can't be used. Show a new one on your new phone and try again."

#### Scenario: stale each of the two times

- **WHEN** the API answers each of the two approval requests with move stale
- **THEN** the message is "Something went wrong. Try again."; the API receives no third one

#### Scenario: a response the phone cannot read

- **WHEN** the API answers the approval request with 500; or with 200 and `{"ok":true}`
- **THEN** in each case, the message is "Something went wrong. Try again."

#### Scenario: the peer sends a message it should not

- **WHEN** while Dana's phone is waiting for `ready`, the peer sends `{"type":"ack","index":0}`; or `not json`; or a binary message; or after Dana's phone has sent the zeroth chunk, the peer answers `{"type":"ack","index":1}`
- **THEN** in each case, "Unable to Move Data" shows, with the message "Something went wrong. Try again."; the peer receives `{"type":"stop"}`

#### Scenario: it can still move afterwards

- **WHEN** a move has stopped: after the peer answered `ready`, the API answered the approval request with no such move; Dana's phone then reads another pairing code, and goes through to the end as usual
- **THEN** the peer receives every chunk of the bundle: this phone is still in Brisbane

### Requirement: SHARING-348.2 After receiving start, the new phone receives, decrypts and confirms the chunks one by one

WHEN the new phone, after sending `ready`, receives `start`, the mobile app SHALL record the chunk count; after that, for each binary message it receives, take it as the chunk with the next number, decrypt it with the bundle key and SHARING-334.1's associated data (SHARING-2.1), and, when it can be decrypted, send `{"type":"ack","index":<its number>}`; once it has received as many chunks as the chunk count, join the decrypted chunks and read them as a bundle (SHARING-334.1), check it as SHARING-349.3 says, and, when it can be used, confirm as SHARING-351.2 says. Neither receiving nor decrypting writes to the local data or the secure store; the export file's bytes are written as a temporary file, which is deleted after the move ends (backup's BACKUP-21.1). Once every chunk is received, this phone no longer needs the peer: further messages the peer sends are not looked at, the connection being closed at this point does not count as dropping (SHARING-384.1), and what follows goes on as usual.

#### Scenario: each chunk

- **WHEN** Dana's phone sends the data
- **THEN** the peer receives, in order, `{"type":"ready"}` and each chunk's `{"type":"ack","index":<its number>}`—when the bundle is no more than one piece, only `{"type":"ack","index":0}`; then the confirmation shows (SHARING-351.2); apart from the device identity's record, the local data has not changed

#### Scenario: three chunks

- **WHEN** the bundle has three chunks
- **THEN** each time the peer sends a chunk, it receives that chunk's `ack`, numbered 0, 1 and 2 in order; the confirmation shows only after the third one

#### Scenario: the connection closes after every chunk is received

- **WHEN** the connection closes after the confirmation shows; the user taps "Replace"
- **THEN** there is no alert; the local data is replaced with what Dana's phone sent, Brisbane and Coffee (SHARING-352.2), and the API receives `POST /transfers/<X>/finish` (SHARING-354.2)

#### Scenario: the peer sends more messages after every chunk is received

- **WHEN** the peer sends `start` and every chunk—when the bundle is no more than one piece, the chunk count is 1—and after the confirmation shows, the peer sends the zeroth chunk again, then sends `{"type":"start","count":2}`
- **THEN** the confirmation is still there, and there is no other alert; the new phone has not sent `stop`, and the local data has not changed

### Requirement: SHARING-349.3 When what it receives cannot be used, it tells the peer and explains, and the data does not change

IF any of the following cases arises on the new phone before it has received every chunk, or when it checks the bundle, THEN the mobile app SHALL end this move: send `{"type":"stop"}` if the peer is connected, close the connection, show no confirmation, leave the local data and the secure store unchanged (except for the device identity, SHARING-373.1), delete this move's temporary files, bring the screen back to SHARING-340.2, and show an alert titled "Unable to Move Data", with a message depending on the reason. When the peer sends a message that is not the one expected at this point—the first one is not `hello`, it is not a message of SHARING-366.1, its kind is not the one it is waiting for at this point, or a binary message comes before `start`—or a chunk cannot be decrypted (SHARING-3.1, SHARING-4.2), what is decrypted is not a bundle (SHARING-334.1), the export file in the bundle cannot be used under backup's BACKUP-15.1, BACKUP-24.1 or BACKUP-16.8 (including category names under BACKUP-81.1), or the bundle is missing the group key of the key epoch that one of the export file's shared ledgers that is not a read-only copy records: "The data from your old phone can't be used. Show a new QR code and try again. Your data was not changed.". The fifth box that cannot be opened gets the sentence of SHARING-380.1. When the export file in the bundle is newer than the app (backup's BACKUP-17.1): "Your old phone has a newer version of the app. Update the app on this phone, then try again. Your data was not changed."; one older than the app is imported after an upgrade, as BACKUP-18.1 says.

#### Scenario: the first message is not hello

- **WHEN** while the new phone is showing the QR code, the peer connects and sends `{"type":"ready"}`; or `not json`
- **THEN** in each case, "Unable to Move Data" shows, with the message "The data from your old phone can't be used. Show a new QR code and try again. Your data was not changed."; the peer receives `{"type":"stop"}`, and the connection closes; the screen is the new phone's side

#### Scenario: out of order

- **WHEN** while the new phone is showing the verification code, the peer sends its second `hello`; or sends `start`; or after the new phone has sent `ready`, the peer sends a binary message without sending `start`
- **THEN** in each case, "Unable to Move Data" shows, with the message "The data from your old phone can't be used. Show a new QR code and try again. Your data was not changed."; the local data has not changed

#### Scenario: cannot be decrypted, or not a bundle

- **WHEN** the zeroth chunk is replaced with another 300 bytes; or the bundle has three chunks, and the contents of the zeroth and the first are swapped; or the first of the decrypted bytes is `0x02`
- **THEN** in each case, "Unable to Move Data" shows, with the message "The data from your old phone can't be used. Show a new QR code and try again. Your data was not changed."

#### Scenario: the export file cannot be used

- **WHEN** the export file in the bundle is not an SQLite database; or it has an extra table the app does not have
- **THEN** in each case, "Unable to Move Data" shows, with the message "The data from your old phone can't be used. Show a new QR code and try again. Your data was not changed."; no confirmation shows

#### Scenario: a key missing

- **WHEN** the bundle's export file records Brisbane's key epoch as 2, and the bundle has only the group key of key epoch 1
- **THEN** "Unable to Move Data" shows, with the message "The data from your old phone can't be used. Show a new QR code and try again. Your data was not changed."

#### Scenario: the old phone's app is newer

- **WHEN** the export file in the bundle has one more migration record than this phone's app
- **THEN** the message is "Your old phone has a newer version of the app. Update the app on this phone, then try again. Your data was not changed."

#### Scenario: the old phone's app is older

- **WHEN** the export file in the bundle lacks the last of this phone's app's migration records
- **THEN** the confirmation shows as usual, and after "Replace" is tapped, the local data is upgraded

### Requirement: SHARING-382.2 While a move is in progress, the two phones each show how far it has got

WHILE a move is in progress, and the screen is not the QR code (SHARING-373.1), the verification code (SHARING-378.1) or the verification code's field (SHARING-377.1), the mobile app SHALL show a line of progress on Move to a New Phone, with no button that can start another move; below that line is a button with the role button and the accessibility label "Cancel", except at the times described below as having none. On the new phone: from "Show QR Code" being tapped until it connects, it is "Preparing…"; after sending `ready` and before receiving `start`, "Waiting for your old phone…"; after receiving `start`, "Receiving… <percentage>%", the percentage being the number of chunks decrypted times 100 divided by the chunk count, rounded down; after receiving every chunk, "Receiving… 100%", until the user answers the confirmation (SHARING-351.2) or this move ends, with no "Cancel" at this time: to cancel, the user taps "Cancel" in the confirmation; after the user taps "Replace", "Finishing…", until this move ends, with no "Cancel" either: the data has already been replaced, and all that is waited for is the finish request (SHARING-354.2, SHARING-355.2). On the old phone: from reading the pairing code until the verification code's field shows, "Preparing…"; after the peer answers `ready` and before `start` is sent, "Starting…"; after `start` is sent, "Sending… <percentage>%", the percentage being the number of chunks the peer has confirmed times 100 divided by the chunk count, rounded down; after every chunk has been confirmed, "Waiting for your new phone…", with no "Cancel" at this time: the data is all on the new phone, and what happens next is up to it.

#### Scenario: the new phone receives three chunks

- **WHEN** the new phone has sent `ready`; the peer sends `{"type":"start","count":3}`, then sends the chunks one by one
- **THEN** before `start` is received, it is "Waiting for your old phone…"; after that, in order, "Receiving… 0%", "Receiving… 33%" and "Receiving… 66%", and the confirmation shows after the third chunk; below each of these lines there is "Cancel", and there is no "Show QR Code"

#### Scenario: the new phone after receiving every chunk

- **WHEN** Dana's phone sends the data, and the bundle is one chunk; the confirmation is open
- **THEN** the line is "Receiving… 100%", with no "Cancel" below it, and no "Show QR Code" either

#### Scenario: after Replace is tapped

- **WHEN** "Replace" is then tapped, and the finish request has not got a response yet
- **THEN** the line is "Finishing…", with no "Cancel" below it, and no "Show QR Code" either

#### Scenario: the old phone sends four chunks

- **WHEN** Dana's phone's bundle has four chunks; the peer confirms them one by one
- **THEN** after it reads P, it is "Preparing…"; after the peer answers `ready`, "Starting…"; after `start` is sent, in order, "Sending… 0%", "Sending… 25%", "Sending… 50%" and "Sending… 75%"; after the fourth chunk is confirmed, "Waiting for your new phone…", with no "Cancel"

### Requirement: SHARING-351.2 Shows a summary and asks for confirmation before replacing the data

WHEN the bundle has been fully received and can be used (SHARING-349.3), and this phone is not stopped by SHARING-394.1, the mobile app SHALL, before writing any data, show a confirmation: the title "Replace All Data?", the message "The data on your old phone is from <export time> and has <group count> and <expense count>. Moving it here replaces all the data on this phone, and your old phone will lose access to your shared groups. This cannot be undone.", and the options "Cancel" and the destructive "Replace"; the export time, the group count and the expense count are those of the export file in the bundle, written as backup's BACKUP-11.4 says. WHEN the user taps "Cancel", the mobile app SHALL write no data, send no finish request, delete the temporary files, send `{"type":"stop"}` if the peer is connected, close the connection, and bring the screen back to SHARING-340.2; the old phone's approval stays on the API, and no one uses it.

#### Scenario: Dana's data

- **WHEN** Dana's phone sends the data, its export file written at `2026-11-18T06:32:00Z` and having 1 group and 1 expense not in the trash; the new phone's first preferred language and region are English (United States), and the device is in Taipei
- **THEN** "Replace All Data?" shows, with the message "The data on your old phone is from Nov 18, 2026 at 2:32 PM and has 1 group and 1 expense. Moving it here replaces all the data on this phone, and your old phone will lose access to your shared groups. This cannot be undone.", and the options Cancel and the destructive Replace; the local data has not changed yet

#### Scenario: tapping Cancel

- **WHEN** "Cancel" is then tapped
- **THEN** the local data and the secure store have not changed, the API has not received the finish request, and no temporary file is left on the phone; the peer receives `{"type":"stop"}`, and the connection closes; the screen is the new phone's side, with no alert

### Requirement: SHARING-352.2 When Replace is tapped, it first saves the group keys, then replaces all the data in one transaction

WHEN the user taps "Replace" in the confirmation, and this phone is not stopped by SHARING-394.1, the mobile app SHALL first save every group key in the bundle to the secure store, the same way sync saves them (sync's SYNC-66.1, SYNC-94.1); only once they are all saved, replace, in one SQLite transaction, all the contents of the local data with the contents of the export file in the bundle, as backup's BACKUP-13.4, BACKUP-27.2 and BACKUP-18.1 say, with only these differences. The device identity's record is still this phone's own: the device ID, the registered flag and the clock offset do not change, and are not replaced with the export file's (SHARING-46.2 does not apply). For each shared ledger in the export file that is not a read-only copy, the device ID this phone uses in it is recorded as this phone's, and it is recorded as waiting for the move to finish, together with this move's move ID; these do not become read-only copies because of backup's BACKUP-29.1. None of the requests in the export file is written to the local data: they were sent by the old phone's device identity, and stay on the old phone. The same transaction writes the events the finish request carries (SHARING-353.1). The read-only copies in the export file are still read-only copies, with the same reasons; the rest of the data, the local identity and each record's stamps included, is the export file's; the stamps still have the old phone's device ID, so on this phone the expenses the old phone added do not count as recorded by this phone (ADR-0035), as after a takeover. The move ID is not a secret: it is recorded in the local data, and export files carry it too (backup). IF any one of them cannot be saved to the secure store, THEN the mobile app SHALL not replace the data, and show an alert titled "Unable to Move Data", with the message "Your data could not be moved. Your data was not changed.". IF the transaction fails, THEN the local data does not change (backup's BACKUP-20.1), and the same alert shows. Neither of the two cases sends the finish request; each sends `{"type":"stop"}` if the peer is connected and then closes the connection, and deletes the group keys saved to the secure store this time, so there is never a key whose origin cannot be found; those that cannot be deleted stay, nothing uses them, and the next move overwrites them.

#### Scenario: replacing

- **WHEN** the new phone had the personal expense Tea; Dana's phone sends the data, and the new phone taps "Replace" in the confirmation
- **THEN** when the finish request has not got a response yet: the secure store has Brisbane's group key of key epoch 1; the local data has Coffee, and no Tea; the local identity is Dana's phone's; the device identity's device ID is still the new phone's; Brisbane is a shared ledger, not a read-only copy, the device ID this phone uses in it is the new phone's, it is waiting for the move to finish, and the move ID it records is X; each record's stamps are the same as on Dana's phone

#### Scenario: saving the keys first

- **WHEN** "Replace" is tapped
- **THEN** when the first statement writing the local data runs, the secure store already has that group key

#### Scenario: cannot be saved to the secure store

- **WHEN** the new phone had the personal expense Tea; Dana's phone sends the data, and the secure store cannot save anything; "Replace" is tapped
- **THEN** "Unable to Move Data" shows, with the message "Your data could not be moved. Your data was not changed."; the local data still has Tea, and no Coffee; the API has not received the finish request; the peer receives `{"type":"stop"}`

#### Scenario: only the second key cannot be saved

- **WHEN** the bundle has Brisbane's group keys of key epochs 1 and 2, and the secure store can save the first one, but fails when saving the second one; "Replace" is tapped
- **THEN** "Unable to Move Data" shows, with the message "Your data could not be moved. Your data was not changed."; the local data has not changed; the secure store has no group key of Brisbane

#### Scenario: fails partway through writing

- **WHEN** the transaction replacing the data fails at the third statement
- **THEN** "Unable to Move Data" shows, with the message "Your data could not be moved. Your data was not changed."; the local data is the same as before the tap; the secure store has no group key of Brisbane; the API has not received the finish request

#### Scenario: a read-only copy and a request in the export file

- **WHEN** Dana's phone also has the read-only copy Tokyo (with the reason left), and a request waiting for approval; it sends the data, and the new phone taps "Replace"
- **THEN** on the new phone, Tokyo is a read-only copy, with the reason left, and is not waiting for the move to finish; the local data does not have that request, and there is no request card for Join Group either

#### Scenario: the old phone's app is older

- **WHEN** the export file in the bundle lacks the last migration
- **THEN** after the replacement, the local data has run that migration, and Brisbane is waiting for the move to finish

### Requirement: SHARING-394.1 When the new phone is in a shared ledger, it does not replace the data, and asks the user to leave first

IF, when the new phone's bundle has been fully received and can be used (SHARING-349.3), or when the user taps "Replace" in the confirmation (SHARING-351.2), this phone is in at least one shared ledger—one that is not a read-only copy and that this phone is in; for example, while the move is in progress, this phone's request waiting for approval is approved, and it joins that group (SHARING-393.2)—THEN the mobile app SHALL end this move: show no confirmation, or, when "Replace" has already been tapped, save no group key and write no data; send no finish request, delete this move's temporary files, send `{"type":"stop"}` if the peer is connected, and close the connection; leave the local data and the secure store unchanged (except for the device identity, SHARING-373.1); show the screen as SHARING-340.2 says, which at this point is the old phone's side; and show an alert titled "Leave Shared Groups First". Its message, when there is only one such shared ledger, is "This phone is still a member of <name>, and moving the data here would remove that group from it. Leave the group first, then try again."; when there are several, it is "This phone is still a member of <name>, and moving the data here would remove those groups from it. Leave them first, then try again.", with the names ordered and joined as backup's BACKUP-28.1 says. The old phone's approval stays on the API, and no one uses it, as when "Cancel" is tapped in the confirmation (SHARING-351.2). When there are only read-only copies, it is not stopped.

If it were not stopped, after the replacement the shared ledgers this phone was in would be replaced, yet the API would still count this phone as one of their member phones: the other members would see a phone that no longer syncs, and someone would have to remove it. Importing has the same rule (backup's BACKUP-28.1).

#### Scenario: joined before every chunk is received

- **WHEN** the shared ledger in Dana's phone's data is Osaka; the new phone sends a request to join Brisbane, and while waiting for approval, taps "Show QR Code"; a member phone of Brisbane approves it, and it joins Brisbane; after that, Dana's phone sends the data
- **THEN** "Replace All Data?" does not show; "Leave Shared Groups First" shows, with the message "This phone is still a member of Brisbane, and moving the data here would remove that group from it. Leave the group first, then try again."; the peer receives `{"type":"stop"}`, and the connection closes; the API has not received the finish request; in the local data, Brisbane is still a shared ledger, and there is no Osaka and no Coffee; no temporary file is left on the phone; the screen is the old phone's side, with "Scan QR Code"

#### Scenario: joined only after the confirmation shows

- **WHEN** the shared ledger in Dana's phone's data is Osaka; the new phone sends a request to join Brisbane, and while waiting for approval, taps "Show QR Code"; Dana's phone sends the data, and after "Replace All Data?" shows, a member phone of Brisbane approves the request, and the new phone joins Brisbane; "Replace" is then tapped
- **THEN** "Leave Shared Groups First" shows, with the message "This phone is still a member of Brisbane, and moving the data here would remove that group from it. Leave the group first, then try again."; in the local data, Brisbane is still a shared ledger, and there is no Osaka and no Coffee; the secure store has no group key of Osaka; the API has not received the finish request; the peer receives `{"type":"stop"}`

#### Scenario: several shared ledgers

- **WHEN** the new phone first has the group Tokyo, not yet a shared ledger; after showing the QR code, it joins Brisbane, and Tokyo also becomes a shared ledger; after that, Dana's phone sends the data
- **THEN** "Leave Shared Groups First" shows, with the message "This phone is still a member of Tokyo and Brisbane, and moving the data here would remove those groups from it. Leave them first, then try again.": Tokyo was created earlier on this phone

#### Scenario: only a read-only copy

- **WHEN** on the new phone, Brisbane is a read-only copy, with the reason left; "Show QR Code" is tapped, and Dana's phone sends the data
- **THEN** "Replace All Data?" shows

### Requirement: SHARING-353.1 The events the finish request carries make this phone represent the original member in the roster

WHEN the transaction replacing the data writes the events the finish request carries (SHARING-352.2), the mobile app SHALL write one event for each shared ledger waiting for the move to finish, each with a new event ID, as an event waiting to upload in that shared ledger: the event of this phone's roster record, whose record ID is this phone's device ID, representing the member ID of your member in this shared ledger (sync's SYNC-251.2, as the export file says), the user ID of the export file's local identity, and this phone's box public key (SHARING-136.1), carrying the version it is based on when the roster already has an entry for this phone. The old phone's roster record is not changed, and still represents that member: the phone that rotates the group's key after the move is done treats it as a phone leaving, as SHARING-271.1 says, and writes the event changing it to represent no one, encrypted with the new key epoch; so each member phone, when it downloads that event, gets the new group key as SHARING-278.2 says, and no phone's key epoch falls behind. There is no event of a member record: neither that member's name nor their "whether it is removed from the group" changes, and a phone represents them before and after the move (the same approach as SHARING-323.1's). Each event's format version is 1, it is judged as one that can be applied, and its stamp is a new stamp taken with the corrected time and this phone's device ID (SYNC-2.1), one after another when there are several shared ledgers, and later than the latest stamp the phone has seen that the export file records; this roster record is changed by the event in the same transaction. So as soon as the replacement is complete, you are still the original member on this phone.

#### Scenario: Dana's move

- **WHEN** the phone's clock and the API's time are T+60,000; Dana's phone sends the data, and the new phone taps "Replace"
- **THEN** Brisbane has one event waiting to upload: the first event of roster record N (the new phone's device ID), representing Dana's member ID, the user ID of Dana's phone and the new phone's box public key, with no version it is based on; the stamp's milliseconds are T+60,000, and its device ID is N; there is no event of a member record, and roster record D still represents Dana; Members has "Dana (You)"

#### Scenario: the phone that created the group has no roster record of its own

- **WHEN** the old phone is the one that created Brisbane, and the export file's roster has no entry for it; it sends the data, and the new phone taps "Replace"
- **THEN** Brisbane's event waiting to upload is the first event of roster record N, representing the member who created the group

#### Scenario: two shared ledgers

- **WHEN** the old phone is in Brisbane and Tokyo
- **THEN** the two shared ledgers each have one event of their own, with different event IDs, and stamps one after another

#### Scenario: this phone was in this group before

- **WHEN** N's entry in the export file's roster represents no one, changed to that by another phone at the stamp `T-40000/0/7c9e6679-7425-40de-944b-e07fc1f90ae7`
- **THEN** roster record N's event carries the version it is based on, `T-40000/0/7c9e6679-7425-40de-944b-e07fc1f90ae7`, the stamp at which it was changed to represent no one

### Requirement: SHARING-354.2 After replacing the data, sends the finish request, tells the old phone once the move is done, and the shared ledgers sync as usual

WHEN the transaction that replaces the data completes, the mobile app SHALL send the finish request: the path has the move ID kept in the local data, and `groups` is each shared ledger waiting for the move to finish, in ascending order of group ID, the `events` of each item being the events SHARING-353.1 wrote for it, in the order they were written, each encrypted as SYNC-67.1 says with the group key of this phone's key epoch in this shared ledger; events waiting to upload written after that are not in it. WHEN the API answers that the move is done, the mobile app SHALL, in one SQLite transaction, record those shared ledgers all as no longer waiting for the move to finish, no longer keep the move ID, and record those events as confirmed by the API, with the sequence numbers in the response (SYNC-77.1, SYNC-161.1); when the room's connection is still open, send `{"type":"done"}`, then close it; then sync each shared ledger once (SYNC-68.4): when the API says a key rotation is needed, this phone rotates the group's key once it has caught up (SHARING-275.2). After the request has a result or gets no response (SHARING-359.2), the mobile app SHALL go back to how the app is after loading, as backup's BACKUP-14.1 says, showing the data moved in, with no alert that it finished; the alert for a refusal follows SHARING-356.2, and shows after that. When the move is not done, `done` is not sent: the connection stays as it is, and closes when the app goes back to how it is after loading.

#### Scenario: finishing

- **WHEN** Dana's phone sends the data, and the new phone has tapped "Replace"
- **THEN** the API receives `POST /transfers/<X>/finish`, signed by the new phone, whose body has only `groups`, in which there is only Brisbane, whose one event can be decrypted with Brisbane's group key of key epoch 1 and is the event of the new phone's roster record, representing Dana's member ID (SHARING-353.1); once the API answers that the move is done, Brisbane is no longer waiting for the move to finish, and has no events waiting to upload; the peer receives `{"type":"done"}`, and the connection closes; the Expenses tab is selected, Coffee is on the list, and there is no alert

#### Scenario: syncing and rotating the key once the move is done

- **WHEN** Dana's phone sends the data, the new phone has tapped "Replace", and the API answers that the move is done; in the sync that follows, the API answers for Brisbane that a key rotation is needed
- **THEN** the new phone sends a key rotation request with `epoch` 2 and an empty `remove`, carrying one event: roster record D changed to represent no one; once the key is rotated, the secure store has Brisbane's group key of key epoch 2

#### Scenario: an expense added while waiting is not in the request

- **WHEN** the finish request gets no response the first time; the user adds Lunch in Brisbane; the finish request is sent again
- **THEN** in each of the two requests, `events` has only that one roster event, with the same event ID; only the sync after the move is done uploads Lunch

#### Scenario: not sending done when the move is not done

- **WHEN** the finish request gets no response; or it is refused, with the reason move stale
- **THEN** in each case, the peer does not receive `{"type":"done"}`

### Requirement: SHARING-355.2 A shared ledger waiting for the move to finish neither downloads nor uploads, and syncing it sends the finish request first

WHILE a shared ledger is waiting for the move to finish, the mobile app SHALL send no download, upload or snapshot requests for it, no request that gets keys and no key rotation request; WHEN it is to sync (SYNC-88.1, SYNC-89.4, SYNC-318.1, and the "sync first" other requirements speak of), the mobile app SHALL send the finish request instead (SHARING-354.2), sending only one when several shared ledgers of the same move are to sync at the same time; only once the API answers that the move is done does it sync as usual (sync's SYNC-68.4). At this point the API does not yet treat this phone as a member phone: the other requests it sends for this group—listing requests and member phones, inviting, approving and removing—are refused, with the reason not a member, each handled as its own requirement says, none of them changing the local data; the leave request is not sent before the move is done (SHARING-276.3). This request counts as a request of this sync: when it gets no response, this sync stops at a request that got no response, and the screen explains it as sync's SYNC-316.2 says. So the next time the app opens, it tries again by itself, with nothing for the user to do. A shared ledger waiting for the move to finish is used for bookkeeping and changed as usual, and the events written are uploaded only once the move is done (the same way as SYNC-165.1); it is not a read-only copy, and Members and the group's screen show it as a shared ledger. IF what the request gets is neither the answer that the move is done nor a refusal of SHARING-356.2—no response, 5xx, a response the phone cannot read, too many requests or clock—THEN the mobile app SHALL keep those shared ledgers waiting for the move to finish, keep the move ID, and send it again at the next sync. IF this phone's authorization has lapsed when the finish request is to be sent (SHARING-29.1), THEN the mobile app SHALL not send it, and, in one SQLite transaction, record each shared ledger waiting for the move to finish as a read-only copy with the reason authorization lapsed (sync's SYNC-301.1, SYNC-302.1), no longer waiting for the move to finish, no longer keeping the move ID, with no alert shown: this phone cannot sign requests, and however long it waits, it cannot finish. When an import makes this phone's authorization lapse (backup's BACKUP-29.1), the shared ledgers in the export file that are waiting for the move to finish are like this as soon as the import completes, without waiting for a sync. After that, this phone has no shared ledger waiting for the move to finish, and Move to a New Phone follows SHARING-340.2. The finish request relies only on this phone's signature and the move ID kept in the local data, so a file exported while waiting for the move to finish, when later imported on the same phone, also sends it again under this requirement.

#### Scenario: the data replaced with no network

- **WHEN** the new phone has tapped "Replace", and the finish request cannot be sent
- **THEN** the app goes back to how it is after loading, and Coffee is on the list; Brisbane is still waiting for the move to finish, and its screen has the line "Connect to the internet to sync this group. New changes stay on this phone until then."; the API receives no download or upload for Brisbane

#### Scenario: finishing by itself after a relaunch

- **WHEN** the new phone has tapped "Replace", the data is replaced, and the finish request cannot be sent, so Brisbane is waiting for the move to finish; then there is a network, and the app is relaunched
- **THEN** the API receives `POST /transfers/<X>/finish`, whose body has only `groups`, in which there is only Brisbane, with its one event, the event of the new phone's roster record that was waiting to upload (SHARING-353.1); only once the move is done does the API receive Brisbane's download

#### Scenario: bookkeeping while waiting

- **WHEN** Brisbane is waiting for the move to finish, with no network; Lunch is added in it
- **THEN** it is saved, and Lunch's event is an event waiting to upload, whose stamp's device ID is the new phone's; the API receives no upload

#### Scenario: two shared ledgers send only one request

- **WHEN** the old phone is in Brisbane and Tokyo; there is no network when the new phone replaces its data; then there is a network, and the app is relaunched
- **THEN** the API receives only one finish request, with `groups` being these two groups

#### Scenario: the API cannot answer for now

- **WHEN** the finish request gets 500; or a response the phone cannot read
- **THEN** in each case, Brisbane is still waiting for the move to finish and is not a read-only copy, and the local data still keeps the move ID; there is no alert

#### Scenario: pulling down

- **WHEN** Brisbane is waiting for the move to finish, and its screen is pulled down
- **THEN** the API receives the finish request

#### Scenario: exporting while waiting, importing after the move is done

- **WHEN** "Export Data" is tapped while Brisbane is waiting for the move to finish; afterwards there is a network, and the move is done; then that export file is imported on this phone
- **THEN** Brisbane is waiting for the move to finish again; the sync that follows sends the finish request, with the move ID and the event ID the same as the first time's; once the API answers that the move is done, Brisbane is no longer waiting for the move to finish, and syncs as usual

#### Scenario: a backup restored to another phone

- **WHEN** Brisbane is waiting for the move to finish; this phone's local data is copied to another phone, whose secure store is empty; the app is opened on that phone
- **THEN** Brisbane is a read-only copy with the reason authorization lapsed, and the local data no longer keeps the move ID; the app makes no network request, and there is no alert; Move to a New Phone is the new phone's side, with "Show QR Code" and without "Try Again"

#### Scenario: a file with no device identity

- **WHEN** "Export Data" is tapped while Brisbane is waiting for the move to finish; in that export file, the device identity's record was removed; a phone with no device identity imports it; afterwards there is a network, and Brisbane is to sync
- **THEN** after the import, Brisbane is still waiting for the move to finish (backup's BACKUP-29.1); the phone creates a device identity and registers it (SHARING-20.1, SHARING-22.1), then sends the finish request with the move ID the file keeps; the API refuses it with the reason no such move, as it was not sent by the phone that started the move (SHARING-313.3), so Brisbane becomes a read-only copy with the reason not a member, the local data no longer keeps the move ID, and "Shared Groups Weren't Moved" shows (SHARING-356.2)

#### Scenario: exporting while waiting, importing on another phone

- **WHEN** "Export Data" is tapped while Brisbane is waiting for the move to finish; a phone whose secure store does not have that seed imports that export file
- **THEN** as soon as the import completes, Brisbane is a read-only copy with the reason authorization lapsed, and the local data does not keep the move ID; Move to a New Phone is the new phone's side

### Requirement: SHARING-356.2 When finishing the move is refused, those shared ledgers become read-only copies, with an explanation that the old phone can still be used

IF the finish request is refused, with the reason no such move, move expired, move stale, already a member, group full or invalid body, THEN the mobile app SHALL, in one SQLite transaction, record each shared ledger waiting for the move to finish as a read-only copy with the reason not a member (sync's SYNC-302.1), no longer waiting for the move to finish, no longer keeping the move ID, and not recorded as taken over or as replaced by moving to a new phone (sync's SYNC-330.2); and show an alert titled "Shared Groups Weren't Moved" with the message "Your data is on this phone, but your shared groups couldn't be moved here. They are read-only copies on this phone, and your old phone still has access. To move them, show a new QR code on this phone and scan it with your old phone.". The API never answers the phone that started a move with move used: for a move it has finished, sending again gets the same answer (SHARING-316.2). The old phone has not been replaced (SHARING-315.2), and syncs as usual; the user shows a QR code again from this phone and moves again, and that move replaces all the data on this phone, these copies included. This alert shows after the app goes back to how it is after loading (SHARING-354.2); one refused only at a sync (SHARING-355.2) shows when that sync ends.

#### Scenario: stale

- **WHEN** the new phone taps "Replace"; the API answers the finish request with move stale
- **THEN** Brisbane is a read-only copy, with the banner "You're no longer a member of this group. This copy is read-only and won't update.", and its roster event is still an event waiting to upload; the local data no longer keeps the move ID; Coffee is on the list; "Shared Groups Weren't Moved" shows, with the message "Your data is on this phone, but your shared groups couldn't be moved here. They are read-only copies on this phone, and your old phone still has access. To move them, show a new QR code on this phone and scan it with your old phone."

#### Scenario: each reason

- **WHEN** the new phone taps "Replace"; the API answers the finish request with no such move; move expired; already a member; group full; or invalid body
- **THEN** in each case, Brisbane becomes a read-only copy, and "Shared Groups Weren't Moved" shows, with the message "Your data is on this phone, but your shared groups couldn't be moved here. They are read-only copies on this phone, and your old phone still has access. To move them, show a new QR code on this phone and scan it with your old phone."

#### Scenario: online only an hour later

- **WHEN** there is no network when the new phone replaces its data; an hour later there is a network, the app is relaunched, and the API answers the finish request with move expired
- **THEN** Brisbane becomes a read-only copy; "Shared Groups Weren't Moved" shows when this sync ends

#### Scenario: moving again afterwards

- **WHEN** the new phone taps "Replace", the API answers the finish request with move stale, and Brisbane becomes a read-only copy; then "Move to a New Phone" is tapped
- **THEN** it is the new phone's side, with "Show QR Code"

### Requirement: SHARING-357.2 When there are shared ledgers waiting for the move to finish, Move to a New Phone explains this and can try again

WHILE this phone has shared ledgers waiting for the move to finish, the mobile app SHALL make Move to a New Phone show, from top to bottom, "Your data is on this phone. Connect to the internet to finish moving your shared groups." and a button with the role button and the accessibility label "Try Again", with no "Show QR Code", "Scan QR Code", text field or "Continue". WHEN the user taps "Try Again", the mobile app SHALL send the finish request (SHARING-354.2), with the result as SHARING-354.2 to SHARING-356.2 say; when it gets no response, show an alert titled "Unable to Move Data" with the message "Connect to the internet and try again."; when this phone's authorization has lapsed, follow SHARING-355.2, sending no request and showing no alert either. Once there are no longer shared ledgers waiting for the move to finish, the screen follows SHARING-340.2.

#### Scenario: waiting to finish

- **WHEN** Brisbane is waiting for the move to finish; "Move to a New Phone" is tapped
- **THEN** from top to bottom are "Your data is on this phone. Connect to the internet to finish moving your shared groups." and "Try Again"; there is no "Show QR Code" or "Scan QR Code"

#### Scenario: trying again succeeds

- **WHEN** Brisbane is waiting for the move to finish, and "Move to a New Phone" is tapped; there is a network, and "Try Again" is tapped
- **THEN** the API receives the finish request; once the move is done, the screen becomes the old phone's side: this phone is in Brisbane

#### Scenario: still no network when trying again

- **WHEN** Brisbane is waiting for the move to finish, and "Move to a New Phone" is tapped; there is no network, and "Try Again" is tapped
- **THEN** "Unable to Move Data" shows, with the message "Connect to the internet and try again."; the screen does not change

#### Scenario: learning only on trying again that authorization has lapsed

- **WHEN** Brisbane is waiting for the move to finish, and Move to a New Phone is open; this phone's seed is gone from the secure store; "Try Again" is tapped
- **THEN** the API receives no request; Brisbane is a read-only copy with the reason authorization lapsed; the screen is the new phone's side, and there is no alert

### Requirement: SHARING-358.2 Moving to a new phone, exporting and importing: only one goes on at a time

WHILE a move is in progress, the mobile app SHALL make Move to a New Phone have no "Show QR Code", "Scan QR Code" and "Continue", or have them disabled, disable "Try Again" too while its request has no result yet, and disable "Export Data" and "Import Data" on the Settings root screen; leaving this screen does not interrupt the move, and alerts and confirmations still show. WHILE an export or an import is in progress (backup's BACKUP-8.1, BACKUP-22.1), the "Move to a New Phone" row is disabled. So tapping two times in a row does it only once.

#### Scenario: tapping Show QR Code two times in a row

- **WHEN** "Show QR Code" is tapped two times in a row
- **THEN** the API receives only one start request

#### Scenario: tapping Move to New Phone two times in a row

- **WHEN** on Dana's phone, after the verification code is typed, "Move to New Phone" is tapped two times in a row
- **THEN** the peer receives only one `key`

#### Scenario: a move in progress

- **WHEN** the new phone is showing the QR code; it goes back to the Settings root screen
- **THEN** "Export Data" and "Import Data" are disabled; after "Cancel" is tapped, each is no longer disabled

#### Scenario: the old phone getting ready

- **WHEN** Dana's phone reads P, and the sync's request has no response yet
- **THEN** the screen is "Preparing…", with no "Scan QR Code" or "Continue"; "Export Data" and "Import Data" on the Settings root screen are disabled

#### Scenario: exporting

- **WHEN** "Export Data" is tapped, and the share sheet is still open
- **THEN** "Move to a New Phone" is disabled; after the share sheet closes, it is no longer disabled

### Requirement: SHARING-359.2 When the move's requests and the peer's answers do not come in time, the wait is given up at the time limit

IF the start request, the approval request or the finish request has still got no response 60,000 milliseconds after it is sent, or the room's connection has still not connected in 60,000 milliseconds, THEN the mobile app SHALL give it up, and handle it as getting no response or failing to connect (SHARING-373.1, SHARING-377.1, SHARING-344.2, SHARING-355.2); a response that arrives afterwards does not count. IF the phone, waiting for a message the peer replies with on its own—the old phone, after sending `key`, waiting for `ready` or `wrong-code`, and after sending a chunk, waiting for its `ack`; the new phone, after receiving `start`, waiting for the zeroth chunk, and after sending an `ack`, waiting for the next chunk—has not received it in 60,000 milliseconds, THEN the mobile app SHALL treat it as the connection dropping (SHARING-384.1). When the new phone, after sending `ready`, waits for `start`, what it waits for is the old phone's approval request, and the old phone may still need to sync again, bundle again and send again (SHARING-381.1), so it waits longer: IF the phone's corrected time reaches the `expiresAtMs` of the response to the start request plus 60,000 milliseconds, and `start` has still not come, THEN the mobile app SHALL treat it as the connection dropping; past `expiresAtMs` the API no longer accepts an approval (SHARING-313.3), and an approval request sent before then waits at most another 60,000 milliseconds, so when there is still no `start` by that time, there will be none. After every chunk of the old phone is confirmed, it waits for `done`, that is, for the user of the new phone to tap "Replace": IF the phone's corrected time reaches the `expiresAtMs` of the response in which the API answered that the move is approved, and `done` has still not come, THEN the mobile app SHALL treat it as the connection dropping, that is, SHARING-384.1's "Check Your New Phone"; past that time the new phone cannot finish this move (SHARING-313.3), and `done` will not come. Waiting for the user does not count: the new phone waits for the old phone to connect and for `key` until the QR code expires (SHARING-374.1); the old phone waits for the user to type the verification code with no time limit.

#### Scenario: starting a move

- **WHEN** the start request never gets a response
- **THEN** after 60,000 milliseconds, "Unable to Show QR Code" shows, with the message "Connect to the internet and try again."

#### Scenario: an approval

- **WHEN** the approval request never gets a response
- **THEN** after 60,000 milliseconds, "Unable to Move Data" shows, with the message "Connect to the internet and try again."

#### Scenario: finishing the move

- **WHEN** the finish request never gets a response
- **THEN** after 60,000 milliseconds, the app goes back to how it is after loading, and Brisbane is still waiting for the move to finish; when that request later gets the response that the move is done, Brisbane is still waiting, and finishes only when the next sync sends it again

#### Scenario: the peer does not answer

- **WHEN** Dana's phone has sent `key`, and the peer never answers; or it has sent the zeroth chunk, and the peer never answers with an `ack`
- **THEN** at 59,999 milliseconds the screen does not change; at 60,000 milliseconds, "Unable to Move Data" shows, with the message "The connection to your new phone was lost. Nothing was moved from this phone. Show a new QR code on the new phone and try again." (SHARING-384.1)

#### Scenario: the old phone does not send start

- **WHEN** the new phone has shown the QR code, and the `expiresAtMs` of the response to the start request is E; it sends `ready` at T+30,000, and the peer never sends `start`
- **THEN** at E+59,999 the screen is still "Waiting for your old phone…", with no alert, and the connection is still open; at E+60,000, "Unable to Move Data" shows, with the message "The connection was lost. Your data was not changed. Show a new QR code and try again." (SHARING-384.1)

#### Scenario: the old phone stops sending partway

- **WHEN** the new phone receives `start`, and the peer never sends the zeroth chunk; or it has sent the zeroth chunk's `ack`, and the peer never sends the first chunk
- **THEN** at 59,999 milliseconds the screen does not change; at 60,000 milliseconds, "Unable to Move Data" shows, with the message "The connection was lost. Your data was not changed. Show a new QR code and try again." (SHARING-384.1)

#### Scenario: while waiting for the user

- **WHEN** Dana's phone shows the verification code's field, and the user taps nothing for five minutes; or every chunk it sent has been confirmed, and the peer does not send `done` for five minutes
- **THEN** in each case, there is no alert, and the connection is still open

#### Scenario: the new phone never says it is done

- **WHEN** every chunk of Dana's phone has been confirmed, and the `expiresAtMs` of the response in which the API answered that the move is approved is A; the peer never sends `done`
- **THEN** at the millisecond before A, the screen is still "Waiting for your new phone…", with no alert; at A, "Check Your New Phone" shows, the connection closes, and Brisbane is still a shared ledger

### Requirement: SHARING-383.1 When the new phone says the move is done, the old phone syncs and explains

WHEN, after every chunk of the old phone has been confirmed, the peer sends `done`, the mobile app SHALL close the connection, delete the temporary files, and sync once each shared ledger this phone is in (SYNC-68.4, SYNC-89.4): those for which the API answers that this phone is not a member, with `x-replaced: transfer`, become read-only copies, recorded as replaced by moving to a new phone (sync's SYNC-330.2); once the syncs have all ended, whatever their results, show an alert titled "Move Complete" with the message "Your data is on your new phone. This phone keeps your personal expenses and a read-only copy of each shared group.", and the screen follows SHARING-340.2. `done` itself does not change the local data: a shared ledger becomes a read-only copy only because of the API's answer, and when that sync gets no response, it becomes one only at the next sync.

#### Scenario: done

- **WHEN** every chunk of Dana's phone has been confirmed; on the API, the new phone has finished the move; the peer sends `{"type":"done"}`
- **THEN** the API receives Brisbane's download, and answers not a member, with `x-replaced: transfer`; Brisbane becomes a read-only copy, with the banner "You moved this group to another phone. This copy is read-only and won't update."; "Move Complete" shows, with the message "Your data is on your new phone. This phone keeps your personal expenses and a read-only copy of each shared group."; once it is closed, the screen is the new phone's side; Coffee is still there

#### Scenario: the sync gets no response

- **WHEN** every chunk of Dana's phone has been confirmed; on the API, the new phone has finished the move; the peer sends `{"type":"done"}`, and then Brisbane's download gets no response
- **THEN** "Move Complete" still shows; Brisbane is not a read-only copy yet, and becomes one only when the next sync's download is answered not a member, with `x-replaced: transfer`

#### Scenario: not actually replaced on the API yet

- **WHEN** the peer sends `done`, and the API answers Brisbane's download with a page as usual
- **THEN** Brisbane is still a shared ledger, not a read-only copy

### Requirement: SHARING-384.1 On cancelling, on the peer stopping and on the connection dropping, the two phones' data does not change

WHEN the user taps "Cancel" while a move is in progress, the mobile app SHALL end this move: send `{"type":"stop"}` when the peer is connected, close the connection, delete the temporary files, bring the screen back to SHARING-340.2, and show no alert. When the new phone has not yet received `hello`, there is no peer, and no message is sent. WHEN the peer sends `stop`, the mobile app SHALL close the connection, delete the temporary files, bring the screen back to SHARING-340.2, and show an alert titled "Unable to Move Data": the message on the old phone is "The move was stopped on your new phone. Nothing was moved from this phone.", and on the new phone "The move was stopped on your old phone. Your data was not changed.". WHEN the connection closes without this phone having first sent or received `stop` or `done`, or when its wait for the peer reaches the time limit (SHARING-359.2), the mobile app SHALL treat it as the connection dropping: close the connection, delete the temporary files, bring the screen back to SHARING-340.2, and show an alert. On the old phone, before every chunk is confirmed, the title is "Unable to Move Data", with the message "The connection to your new phone was lost. Nothing was moved from this phone. Show a new QR code on the new phone and try again."; after every chunk is confirmed, the title is "Check Your New Phone", with the message "The connection to your new phone was lost. Look at the new phone to see whether the move finished.". On the new phone, before it has received every chunk, the title is "Unable to Move Data", with the message "The connection was lost. Your data was not changed. Show a new QR code and try again."; once it has received every chunk, the connection closing does not count as dropping (SHARING-348.2). In each of these cases the original data on the two phones does not change: the new phone has not yet tapped "Replace", and the old phone is still in its shared ledgers; to move again, start by showing the QR code on the new phone again.

#### Scenario: the new phone taps Cancel

- **WHEN** the new phone, showing the QR code, taps "Cancel"; or taps it while showing the verification code; or taps it while showing "Receiving… 33%"
- **THEN** the connection closes; in the latter two cases the peer first receives `{"type":"stop"}`, and in the first the new phone sends no message; the screen is the new phone's side, with no alert; the local data has not changed, and no temporary files are left on the phone

#### Scenario: the old phone taps Cancel

- **WHEN** Dana's phone, showing the verification code's field, taps "Cancel"; or taps it while showing "Sending… 25%"
- **THEN** the peer receives `{"type":"stop"}`, and the connection closes; the screen is the old phone's side, with no alert; no temporary files are left on the phone

#### Scenario: the peer stops

- **WHEN** while Dana's phone shows "Sending… 25%", the peer sends `{"type":"stop"}`; or while the new phone shows "Receiving… 33%", the peer sends `{"type":"stop"}`
- **THEN** Dana's phone shows "Unable to Move Data", with the message "The move was stopped on your new phone. Nothing was moved from this phone."; the new phone shows the same title, with the message "The move was stopped on your old phone. Your data was not changed."

#### Scenario: the connection drops

- **WHEN** the connection closes while Dana's phone is showing the verification code's field; or closes while it shows "Sending… 25%"
- **THEN** in each case "Unable to Move Data" shows, with the message "The connection to your new phone was lost. Nothing was moved from this phone. Show a new QR code on the new phone and try again."; Brisbane is still a shared ledger

#### Scenario: dropping on the new phone's side

- **WHEN** the connection closes while the new phone is showing the QR code; or closes while it is showing the verification code; or closes while it shows "Receiving… 33%"
- **THEN** in each case "Unable to Move Data" shows, with the message "The connection was lost. Your data was not changed. Show a new QR code and try again."; the screen is the new phone's side; the local data has not changed

#### Scenario: dropping after every chunk is confirmed

- **WHEN** the connection closes while Dana's phone shows "Waiting for your new phone…", without `done` having been received
- **THEN** "Check Your New Phone" shows, with the message "The connection to your new phone was lost. Look at the new phone to see whether the move finished."; Brisbane is still a shared ledger, until the API says at the next sync that it was replaced by moving to a new phone

### Requirement: SHARING-385.1 The screen stays on while a move is in progress

WHILE a move is in progress—on the new phone from when "Show QR Code" is tapped, on the old phone from when it reads the pairing code, until this move ends—the mobile app SHALL ask the system not to lock the screen automatically; once this move has ended, it no longer asks so. A locked screen makes the app leave the foreground and the connection close, and the move then has to start over.

#### Scenario: the new phone

- **WHEN** the new phone has shown the QR code; then it taps "Cancel"
- **THEN** while the QR code shows, the app asks the system to keep the screen on; after "Cancel" is tapped, it no longer asks

#### Scenario: the old phone

- **WHEN** Dana's phone reads P and is all set; then it is all moved, and "Move Complete" shows
- **THEN** after reading P, and while showing the verification code's field, the app asks the system to keep the screen on; when "Move Complete" shows, it no longer asks

#### Scenario: no asking without a start

- **WHEN** Move to a New Phone is opened, and nothing is tapped
- **THEN** the app has not asked the system to keep the screen on

### Requirement: SHARING-386.1 Tapping Cancel while a request has no result yet ends the move at once, and this move's requests and messages are no longer sent afterwards

WHEN the user taps "Cancel" while this move has a request with no result yet—the registration, the start request, the sync of SHARING-341.3 and what it goes on to do, the upgrade request that connects to the room, or the approval request—the mobile app SHALL end this move at once as SHARING-384.1 says, without waiting for that request: the screen goes back to SHARING-340.2 at the tap, `{"type":"stop"}` is sent before the connection is closed when the peer is connected, and the temporary files are deleted; whether that request then succeeds, is refused, gets no response or reaches the time limit (SHARING-359.2), no alert shows. After the tap, none of this move's requests and messages not yet sent are sent, except that one `stop`: the start request is not sent, the room is not connected to, `hello` is not sent, the approval request is not sent—nor the one SHARING-381.1 does again—and neither `start` nor any chunk is sent. When an upgrade request gets 101 only after the tap, the connection is closed at once, with no message sent. Requests already sent are not taken back: a started move and an approval that arrived stay on the API, unused, until they expire (SHARING-313.3); the local data the sync wrote and the registered device identity stay as usual (SHARING-373.1). Right after the tap, another move can be started. Once the user has tapped cancel, the app does not send an approval for them, nor bother them with the result of a request they have given up.

#### Scenario: the new phone, with the start request never getting a response

- **WHEN** the new phone taps "Show QR Code", and the start request has not got a response yet; "Cancel" is tapped; then 60,000 milliseconds pass
- **THEN** at the tap, the screen is already the new phone's side; no alert shows at any point; the API receives no request to connect

#### Scenario: the new phone, with the API answering only after the cancel

- **WHEN** the new phone taps "Show QR Code", and the start request has not got a response yet; "Cancel" is tapped; then the API answers that the move has started
- **THEN** there is no QR code and no alert; the API receives no request to connect

#### Scenario: showing again after cancelling

- **WHEN** then "Show QR Code" is tapped again, and the API answers as usual
- **THEN** a QR code shows, and its move ID differs from the previous one's

#### Scenario: the old phone getting ready

- **WHEN** Dana's phone reads P, and Brisbane's download has not got a response yet; "Cancel" is tapped; then the download gets a response
- **THEN** at the tap, the screen is already the old phone's side; there is no alert; the API receives no request to connect to X; no temporary files are left on the phone

#### Scenario: the old phone getting ready, with the sync never getting a response

- **WHEN** Dana's phone reads P, and Brisbane's download has not got a response yet; "Cancel" is tapped; then 60,000 milliseconds pass
- **THEN** no alert shows at any point; the API receives no request to connect to X

#### Scenario: the approval request not answered yet

- **WHEN** after the peer answers `ready`, the approval request has not got a response yet; Dana's phone taps "Cancel"; then the API answers that the move is approved
- **THEN** at the tap, the peer receives `{"type":"stop"}`, the connection closes, and the screen is the old phone's side; there is no alert; the peer receives neither `start` nor any chunk

#### Scenario: while doing it again

- **WHEN** the API answers the first approval request with move stale, Dana's phone syncs again, and Brisbane's download has not got a response yet; "Cancel" is tapped; then the download gets a response
- **THEN** the peer receives `{"type":"stop"}`, and the connection closes; the API receives only one approval request; there is no alert

### Requirement: SHARING-387.1 When the new phone cannot write the temporary file after receiving every chunk, it tells the peer and explains, and the data does not change

IF, after the new phone has received every chunk, the export file in the bundle cannot be written as a temporary file (SHARING-348.2)—the folder for it failing to be created counts too—THEN the mobile app SHALL end this move as SHARING-349.3 says: send `{"type":"stop"}` when the peer is connected, close the connection, show no confirmation, leave the local data and the secure store unchanged, delete the temporary files this move has already written, bring the screen back to SHARING-340.2, and show an alert titled "Unable to Move Data", with the message "Your data could not be moved. Your data was not changed.", the same sentence as SHARING-352.2's when the data cannot be written. A phone with no space runs into this first: the bundle is at most 64 MiB. The old phone learns that the peer has stopped as SHARING-384.1 says, and is still in its shared ledgers.

#### Scenario: no space on the phone for the temporary file

- **WHEN** the new phone has no space for the temporary file; Dana's phone sends the data
- **THEN** there is no confirmation; "Unable to Move Data" shows, with the message "Your data could not be moved. Your data was not changed."; the peer receives `{"type":"stop"}`, and the connection closes; the screen is the new phone's side; the local data has not changed

### Requirement: SHARING-360.2 After a move, the new phone is the original member, and every phone is exactly the same

WHEN the new phone has finished moving (SHARING-373.1 to SHARING-354.2), and every member phone has synced, the mobile app SHALL make this shared ledger exactly the same on every phone (each item sync's SYNC-91.1 lists), you still being the member the old phone originally was: their member ID and name do not change, the group gains no member, and no one becomes a former member; their earlier payments and shares are still under their name, and each person's paid, share and net are the same as before the move; on the new phone their row is their name followed by " (You)"; in the roster, the new phone represents them, and the old phone's entry represents no one. The personal expenses, categories, settings and other groups on the new phone are as they were the moment the old phone wrote the export file, that is, when it had read the pairing code and finished syncing. Afterwards each phone is used for bookkeeping and syncs as usual; once the new phone syncs, it has every change others uploaded after the old phone wrote the export file and before the move was finished. At the old phone's next sync, those shared ledgers become read-only copies that record it was replaced by moving to a new phone (sync's SYNC-330.2), and the secure store no longer has their group keys (SYNC-302.1); its personal expenses can still be viewed and changed as usual.

#### Scenario: the new phone is Dana

- **WHEN** Brisbane's members are, in order, Taylor, Casey, Blake and Dana, and its member phones are Taylor's phone and Dana's phone; Dana's phone has the personal expense Coffee; there is Supper, which Dana paid 80.00 USD for, shared by Taylor, Casey, Blake and Dana; Dana's phone moves to the new phone; the new phone and Taylor's phone each sync
- **THEN** on the new phone, Brisbane's members are, in order, Taylor, Casey, Blake and Dana, Members has "Dana (You)", and there is no former member; Brisbane's data is exactly the same on the two phones: Supper is still paid by Dana, and each person's paid, share and net have not changed; in the roster, only the new phone represents Dana; on the API, Brisbane's key epoch is 2, and its member phones are Taylor's phone and the new phone; the new phone has Coffee

#### Scenario: bookkeeping by others after the export file is written

- **WHEN** Taylor's phone is a member phone of Brisbane too; after Dana's phone sends out the data and before the new phone taps "Replace", Taylor's phone adds Taxi and syncs; then the new phone finishes moving, and syncs again
- **THEN** the new phone has Taxi

#### Scenario: bookkeeping on each phone afterwards

- **WHEN** Taylor's phone is a member phone of Brisbane too; after Dana's phone moves to the new phone, and the new phone and Taylor's phone each sync, Brisbane's key epoch being 2, the new phone adds Lunch in Brisbane, Taylor's phone adds Tram, and each of the two phones syncs two times
- **THEN** each of the two phones has Lunch and Tram, one of each; the device ID of the stamp of Lunch's event is the new phone's; on the API, the key epoch of each of those two events is 2

#### Scenario: the old phone

- **WHEN** Taylor's phone is a member phone of Brisbane too, and Dana's phone has the personal expense Coffee; after Dana's phone moves to the new phone, the new phone adds Lunch in Brisbane, Taylor's phone adds Tram, and each of the two phones syncs two times; then Dana's phone relaunches the app, and tries to add an expense in Brisbane
- **THEN** the API refuses its download, with the reason not a member, and the response carries `x-replaced: transfer`; Brisbane is a read-only copy, with the banner "You moved this group to another phone. This copy is read-only and won't update." (groups' GROUPS-155.5), has neither Lunch nor Tram, and has no "Add expense"; the secure store has no group key of Brisbane; Coffee is still there, and personal expenses can be added as usual

#### Scenario: another member phone rotates the key first

- **WHEN** Taylor's phone is a member phone of Brisbane too; after the new phone finishes moving and before it syncs, Taylor's phone syncs first
- **THEN** Taylor's phone downloads the event of the new phone's roster record and rotates the group's key, with `boxes` for itself and the new phone, carrying the event that changes roster record D to represent no one; then the new phone syncs, its download stops before that event, it gets the group key of key epoch 2 as SHARING-278.2 says, and the data on the two phones is exactly the same

#### Scenario: a group with only one member phone

- **WHEN** Brisbane has only one member phone, Dana's phone; it moves to the new phone, and the new phone syncs
- **THEN** the new phone rotates the group's key, with `boxes` holding only the one for itself; expenses added in Brisbane afterwards are uploaded as usual

### Requirement: SHARING-361.2 (manual) Two real phones: moving to a new phone by scanning a QR code

WHEN the user taps "Show QR Code" on a real phone, and scans it by tapping "Scan QR Code" on another real phone that is in a shared ledger, with an iPhone and an Android phone each being the new phone once, the mobile app SHALL have the system ask for the camera permission the first time the old phone taps it, and once the code is scanned, show the verification code's field on the old phone and six digits on the new phone; after they are typed and "Move to New Phone" is tapped, the two phones each show the progress, the confirmation shows on the new phone, and after "Replace" is tapped the new phone is the original member, while "Move Complete" shows on the old phone right away, and the old phone's shared ledgers are read-only copies whose banner is the sentence for being replaced by moving to a new phone; from showing the QR code until the end, neither of the two phones, left untouched, locks its screen automatically. The system asks only for the camera permission, not for the microphone's. It is also done once without the camera: the new phone taps "Share Code" to send the pairing code to the old phone, where it is pasted and "Continue" is tapped, and the move goes through just the same. It is done again with each of the two phones on mobile data: the QR code is scanned only after it has shown for about nine minutes, and the move goes through just the same, without the connection dropping for being idle.

### Requirement: SHARING-362.3 A phone whose authorization has lapsed first gets a new device identity when Show QR Code is tapped

WHEN the user taps "Show QR Code", and this phone's authorization has lapsed (SHARING-29.1), the mobile app SHALL first get a new device identity for this phone as SHARING-321.1 says, then go on as usual (SHARING-373.1): the shared ledgers on it that are not yet read-only copies become read-only copies, with the reason authorization lapsed, and every request the local data stores is deleted, together with what the secure store keeps under them. IF it cannot get one, that is, in the cases SHARING-321.1 states, THEN the mobile app SHALL keep this phone's authorization lapsed as before, with the device ID, the shared ledgers and the requests unchanged (SHARING-321.1), send no request, and show an alert titled "Unable to Show QR Code", with the message "Something went wrong. Try again.", not the one SHARING-141.2 shows when sending a request; once it is closed, the screen is still the new phone's side.

#### Scenario: a phone that imported the old phone's export file

- **WHEN** a phone has imported the export file of Dana's phone, so its authorization has lapsed, and Brisbane on it is a read-only copy; "Show QR Code" is tapped
- **THEN** the API receives the registration of a new device ID, then a start request signed under that device ID; the box public key in the QR code's pairing code is derived from the new seed

#### Scenario: then moved

- **WHEN** a phone has imported the export file of Dana's phone, so its authorization has lapsed, and Brisbane on it is a read-only copy, with the reason authorization lapsed; "Show QR Code" is tapped, and it gets a new device identity, registering a new device ID; then Dana's phone sends the data, "Replace" is tapped, and the API answers that the move is done
- **THEN** Brisbane is a shared ledger, not a read-only copy, and the device ID this phone uses in it is the new one

#### Scenario: a new device identity cannot be got

- **WHEN** a phone has imported the export file of Dana's phone, so its authorization has lapsed, and Brisbane on it is a read-only copy, with the reason authorization lapsed; its secure store cannot save anything; "Show QR Code" is tapped
- **THEN** "Unable to Show QR Code" shows, with the message "Something went wrong. Try again."; the API receives neither a registration nor a start request; the device ID does not change, and Brisbane is still a read-only copy, with the reason authorization lapsed

### Requirement: SHARING-390.2 A phone with a request connects to that group's room

WHEN a registered phone sends the WebSocket upgrade request `GET /invites/<code>/socket`, and it has a request under this valid invite, the API SHALL answer 101, treat this connection as this phone's connection as a requesting phone, and hand it to the room of this invite's group (sync's doorbell): it receives only request notifications (SHARING-391.1), ledger notifications are not sent to it (sync's SYNC-361.1), and on the connection it sends only `ping`, as sync's SYNC-364.1 says, and is closed when it sends any other message. The upgrade request is a signed request, which passes the same checks as other requests (SHARING-31.2) and counts among this phone's 60 requests in one minute (SHARING-37.1); the messages after connecting are neither signed nor counted; the 101 answered does not carry `Sec-WebSocket-Extensions`. IF this request is not one that should connect, THEN the API SHALL refuse it, reporting the reason that comes first in this order: when the code is not 16 bytes written in base64url, the URL carries a query, or this `GET` is not a WebSocket upgrade request, the reason is invalid body (a request whose path is followed only by `?`, with no other characters, never reaches this: it cannot be assembled into the bytes to sign, and is refused with the reason signature before it is handed to the routes, SHARING-18.1, SHARING-34.2); when the code is not a valid invite's code, the reason is no such invite (404), and a code the API has not seen, an expired invite and a revoked invite get exactly the same response; when this phone is a member phone of that invite's group, the reason is already a member (409); when this phone has no request under this invite, the reason is no such request (404, `no-request`). A refused request gets that refusal's status code and body, not 101. WHEN a phone that already has a requesting phone's connection in this room connects again, the API SHALL close its earlier connection and keep the new one. The same path with another method is not this request: the API treats it as a request whose path has no route, and answers not found.

#### Scenario: connecting

- **WHEN** Casey's phone connects to code A's room; afterwards Taylor's phone rejects its request
- **THEN** the upgrade request gets 101, and the connection is open; it receives `{"type":"requests"}`

#### Scenario: no signature

- **WHEN** an upgrade request `GET /invites/3q2-7wEjRWeJq83vEjRWeA/socket` with no signature fields arrives
- **THEN** it is refused as SHARING-32.1 says, not 101; the same request, signed by Casey's phone, connects

#### Scenario: no requests

- **WHEN** a registered phone with no request under code A connects to code A's room; another time, Casey's phone has cancelled its request, or Taylor's phone has rejected it, and Casey's phone then connects again
- **THEN** each is refused, with the reason no such request (404), and the response is `{"error":"no-request"}`

#### Scenario: a member phone

- **WHEN** Taylor's phone connects to code A's room; another time, Taylor's phone has approved Casey's request, and Casey's phone then connects again
- **THEN** each is refused, with the reason already a member (409)

#### Scenario: no such invite

- **WHEN** Casey's phone connects to the room of code B, which no one has created; another time, Taylor's phone has revoked code A's invite, and Casey's phone and Taylor's phone each connect to code A's room
- **THEN** each is refused, with the reason no such invite (404): when the invite is gone, a member phone gets this reason too

#### Scenario: the moment the invite expires

- **WHEN** at the API's time T+604,799,999, Casey's phone connects to code A's room; another time, the API's time is T+604,800,000
- **THEN** the first time, it gets 101; the second time, it is refused, with the reason no such invite

#### Scenario: another group's invite

- **WHEN** Tokyo has a valid invite with code B; Casey's phone connects to code B's room
- **THEN** it is refused, with the reason no such request: its request is under code A

#### Scenario: malformed

- **WHEN** the upgrade request's code is one character short; one character too many; has the last character `B`, which 16 bytes written this way cannot end with; has a `.` in it; or the path is followed by `?x=1`
- **THEN** each is refused, with the reason invalid body (400)

#### Scenario: only `?` after the path

- **WHEN** Casey's phone sends the upgrade request `GET /invites/3q2-7wEjRWeJq83vEjRWeA/socket?`, signing exactly this path; afterwards it sends the same request without `?`
- **THEN** the first is refused, with the reason signature (401), not invalid body; the second gets 101

#### Scenario: malformed comes before other reasons

- **WHEN** Casey's phone connects to the room of code B, which no one has created, with `?x=1` after the path; Taylor's phone connects to code A's room, with `?x=1` after the path
- **THEN** each is refused, with the reason invalid body (400); without `?x=1`, the former's reason is no such invite, and the latter's already a member

#### Scenario: not an upgrade request, and another method

- **WHEN** Casey's phone sends a signed `GET /invites/3q2-7wEjRWeJq83vEjRWeA/socket` that does not ask to upgrade to WebSocket; it then sends a signed `POST` to the same path
- **THEN** the first is refused, with the reason invalid body; to the second, the API answers not found, as for a request whose path has no route

#### Scenario: compression not negotiated

- **WHEN** the upgrade request carries `Sec-WebSocket-Extensions: permessage-deflate; client_max_window_bits`
- **THEN** it gets 101, and the response has no `Sec-WebSocket-Extensions`

#### Scenario: counts as one request

- **WHEN** a full minute after Casey's phone sends its request, it sends 59 requests in the same minute, then connects to code A's room; after connecting it sends 100 `ping` messages, then one other request
- **THEN** it is connected, and the 100 `ping` messages each get one `pong`; the last request is refused, with the reason too many requests

#### Scenario: the same phone connects again

- **WHEN** Casey's phone, connected to code A's room, connects again; afterwards Taylor's phone rejects its request
- **THEN** the first connection is closed without receiving a notification; the second receives the request notification

#### Scenario: sending other messages

- **WHEN** Taylor's phone and Casey's phone are each connected; Casey's phone sends `{"type":"requests"}`
- **THEN** Casey's phone's connection is closed; Taylor's phone's connection receives no message, and stays open

### Requirement: SHARING-391.1 Notifies the member phones when requests change, and the requesting phone when its request has a result

WHEN a request of a group is stored or has its content replaced (SHARING-112.1, SHARING-113.1), is cancelled by the requesting phone (SHARING-117.2), is rejected by a member phone (SHARING-172.1), or is approved by the approval request (SHARING-173.2) or by a request of the takeover API (SHARING-300.1), or a member phone revokes this group's valid invite (SHARING-82.1), the API SHALL, once that request is done, send one request notification to each member phone's connection in this group's room, except the connection of the phone that sent this request. The notification is the text message `{"type":"requests"}`, carrying no request content, device ID, code or count. WHEN a request is rejected, approved, or approved in a takeover, the API SHALL also send one request notification to that requesting phone's connection in this room; other requesting phones are not notified, and no requesting phone is notified either when a request is stored, has its content replaced or is cancelled. WHEN the invite is revoked, or the group is deleted as its last member phone leaves (SHARING-255.1), the API SHALL send one request notification to the connection of each requesting phone under that invite: when they ask for the result, they learn that the invite is no longer valid. WHEN the request that creates an invite replaces a valid invite's card with the one it carries (SHARING-78.1: its cursor is greater than or equal to the stored one), the API SHALL send one request notification to the connection of each requesting phone under that invite, the connections staying as they are: the members on the card have changed, and a request may have to choose again (SHARING-212.2); neither a newly created invite nor a request that does not replace the card (its cursor is smaller than the stored one) notifies, and member phones' connections receive no notification because of the card. WHEN a phone no longer has a request under an invite—it cancelled it, its request was rejected, approved, or approved in a takeover, the invite was revoked, or the group was deleted as its last member phone left—the API SHALL close its requesting phone's connection, first sending the notification and then closing it when it is to be notified; when it connects again after that, it is refused as SHARING-390.2 says. A refused request, and a revocation that changes nothing (there is no such valid invite), notify no one and close no connection. Notifications go only to this group's room; the connections of phones that are no longer member phones at that time do not receive them, as sync's SYNC-362.1 says, and are closed.

#### Scenario: someone requests

- **WHEN** Taylor's phone and Dana's phone are connected to Brisbane's room; another phone sends a request under code A
- **THEN** the two connections each receive one text message `{"type":"requests"}`

#### Scenario: the content replaced

- **WHEN** Taylor's phone is connected to Brisbane's room, and Casey's phone to code A's room; Casey's phone sends the request again, with different content; afterwards Taylor's phone rejects it
- **THEN** after the content is replaced, Taylor's phone's connection receives one request notification; until it is closed, Casey's phone's connection receives only one, the one for the rejection

#### Scenario: cancelling

- **WHEN** Taylor's phone is connected to Brisbane's room, and Casey's phone to code A's room; Casey's phone cancels the request
- **THEN** Taylor's phone's connection receives one request notification; Casey's phone's connection is closed, having received no message at all before it is closed

#### Scenario: a rejection

- **WHEN** Taylor's phone and Dana's phone are connected to Brisbane's room, and Casey's phone to code A's room; Taylor's phone rejects Casey; afterwards Dana's phone uploads a new event
- **THEN** Casey's phone's connection receives one request notification and is then closed; Dana's phone's connection receives one request notification; the next message Taylor's phone's connection receives is the ledger notification for Dana's upload

#### Scenario: an approval

- **WHEN** Taylor's phone is connected to Brisbane's room, and Casey's phone to code A's room; Taylor's phone approves Casey; afterwards Dana's phone uploads a new event
- **THEN** Casey's phone's connection receives one request notification and is then closed; Taylor's phone's connection receives only the ledger notification for Dana's upload

#### Scenario: a takeover

- **WHEN** Casey's phone is connected to code A's room; Taylor's phone sends a request of the takeover API, letting Casey's phone take over Dana's phone
- **THEN** Casey's phone's connection receives one request notification and is then closed

#### Scenario: other requesting phones

- **WHEN** Evan's phone also has a request under code A and is connected to code A's room, and Taylor's phone is connected to Brisbane's room; another phone sends a request and then cancels it, yet another phone sends a request and is rejected by Taylor's phone, and Casey's phone sends its request again and is approved by Taylor's phone; afterwards Taylor's phone rejects Evan
- **THEN** Taylor's phone's connection receives four request notifications: two for sending, one for cancelling and one for replacing the content, its own rejection and approval not counting; until it is closed, Evan's phone's connection receives only one, the one for its own rejection

#### Scenario: refused requests

- **WHEN** Taylor's phone is connected to Brisbane's room, and Casey's phone to code A's room; Casey's phone sends a request with the body `{}`; or Dana's phone sends a request; or Dana's phone rejects Casey, `request` being the SHA-256 of other content; or Dana's phone sends an approval with the body `{}`; afterwards Dana's phone uploads a new event
- **THEN** that request is refused; the next message Taylor's phone's connection receives is the ledger notification for Dana's upload; Casey's phone's connection is still open, having received no message at all

#### Scenario: another group's room

- **WHEN** Taylor's phone is connected to Brisbane's room, and also to Tokyo's room; someone requests to join Brisbane; afterwards Dana's phone uploads a new event to Tokyo
- **THEN** the Brisbane connection receives the request notification; the next message the Tokyo connection receives is the ledger notification

#### Scenario: revoking the invite

- **WHEN** Casey's phone and another phone that has a request are connected to code A's room, and Taylor's phone and Dana's phone to Brisbane's room; Taylor's phone revokes the invite with code A; afterwards Dana's phone uploads a new event
- **THEN** the two requesting phones' connections each receive one request notification and are then closed; Casey's phone connects again and is refused, with the reason no such invite; Dana's phone's connection receives one request notification; the next message Taylor's phone's connection receives is the ledger notification for Dana's upload

#### Scenario: a revocation that changes nothing

- **WHEN** Taylor's phone and Dana's phone are connected to Brisbane's room, and Casey's phone to code A's room; Dana's phone revokes code B, which no one has ever created; afterwards Dana's phone uploads a new event
- **THEN** it is revoked; the next message Taylor's phone's connection receives is the ledger notification; Casey's phone's connection is still open, having received no message at all

#### Scenario: a newly created invite

- **WHEN** Brisbane has no invite; Taylor's phone and Casey's phone are connected to Brisbane's room; Dana's phone creates an invite using code A; then someone requests
- **THEN** the first message the two connections each receive is that request notification

#### Scenario: the card replaced

- **WHEN** Casey's phone and another phone that has a request are connected to code A's room, and Taylor's phone to Brisbane's room; Dana's phone sends another card for code A, with the cursor 0, the same as the stored one, and the API replaces the card with this one; afterwards Dana's phone uploads a new event, and Taylor's phone rejects Casey
- **THEN** after the card is replaced, the two requesting phones' connections each receive one request notification and are each still open; until it is closed, Casey's phone's connection receives two in all; the next message Taylor's phone's connection receives is the ledger notification for Dana's upload, with no notification because of the card

#### Scenario: the card not replaced

- **WHEN** Brisbane has one event, and Dana's phone has sent a card for code A with cursor 1; Casey's phone is connected to code A's room; Taylor's phone sends another card with cursor 0, and the API keeps the original one; afterwards Taylor's phone rejects Casey
- **THEN** until it is closed, Casey's phone's connection receives only one request notification, the one for the rejection

#### Scenario: the group deleted

- **WHEN** Brisbane has only one member phone, Taylor's phone, and Casey's phone and another phone that has a request are connected to code A's room; Taylor's phone leaves
- **THEN** the two requesting phones' connections each receive one request notification and are then closed; Casey's phone connects again and is refused, with the reason no such invite

### Requirement: SHARING-392.1 A member's phone lists requests when it receives a request notification

WHEN a shared ledger's doorbell connection (sync's SYNC-370.2) receives a request notification, the mobile app SHALL list its requests once as SHARING-190.2 says, without syncing or sending requests of the event API; when SHARING-190.2 does not list—an archived shared ledger, this phone storing no invite of it that has not yet expired, or it having a request being handled (SHARING-202.1)—no request is sent here either. Once the list is done, the received requests replace those of the time before as SHARING-190.2 says, and the group's screen and Members change with them, with no need to close them and open them again (groups' GROUPS-130.2, GROUPS-131.2); when listing does not succeed, the received requests do not change, as SHARING-190.2 says, and no message is shown. Listings of the same shared ledger started by notifications are at least 5,000 milliseconds apart between two starts, counted in elapsed time: a notification received when fewer than 5,000 milliseconds have passed since the previous such start lists only once a full 5,000 milliseconds have passed, and however many more arrive during the wait, there is only this one. This waiting listing is done once the full 5,000 milliseconds have passed, whether or not the connection that received the notification is still there; when the app goes to the background during the wait, or the whole content of the local data is replaced (sync's SYNC-370.2), this one is not listed, as in sync's SYNC-372.1: the sync on the connection being established after the app comes back to the foreground lists as SHARING-190.2 says. IF, when it is time to list, this shared ledger already has a request that lists requests and has not yet ended, THEN the mobile app SHALL list this one after waiting for that request to end: the notification is about something that happened only after that request was sent.

#### Scenario: receiving a notification

- **WHEN** Dana requests to be a new member; the room notifies that requests changed; afterwards Brisbane's screen is opened
- **THEN** when the notification arrives, the API at once receives one `GET /groups/<Brisbane's group ID>/requests`, and receives no request of the event API; Brisbane's screen has "1 person wants to join" as soon as it opens, and at that point the API receives no further request

#### Scenario: the group's screen open

- **WHEN** Brisbane's screen is open, with no requests button; Dana requests to be a new member; the room notifies that requests changed
- **THEN** fewer than 1 second later, "1 person wants to join" appears on the screen

#### Scenario: Members open

- **WHEN** Brisbane's Members is open, with no requests; Dana requests to be a new member, and the room notifies that requests changed; 5 seconds later Dana's phone cancels the request, and the room notifies again
- **THEN** fewer than 1 second after the first notification, the "Requests" section of Members has Dana's row; fewer than 1 second after the second, there is no such section

#### Scenario: a shared ledger with no invite

- **WHEN** Tokyo is a shared ledger that has never had an invite, and its doorbell connection is established; Tokyo's room notifies that requests changed, and 1 second passes; Brisbane's room notifies that requests changed
- **THEN** the API receives no request that lists Tokyo's requests; it receives one that lists Brisbane's

#### Scenario: an archived shared ledger

- **WHEN** the room notifies that requests changed, and the API receives one request that lists requests; Brisbane is archived; 5 seconds later the room notifies again, and 1 second passes
- **THEN** after the archiving, the API receives no request that lists Brisbane's requests

#### Scenario: a request being handled

- **WHEN** "Approve" is tapped for Dana's request on Brisbane's Members, and the API has not yet answered the approval request; the room notifies that requests changed, and 1 second passes
- **THEN** from the tap on, the API receives no request that lists requests

#### Scenario: notifications within 5 seconds

- **WHEN** the room notifies that requests changed, and the phone starts listing; 1 second later the room notifies two more times; counting from the first notification, 4,999 milliseconds pass, then 1 more millisecond, then 1 more minute
- **THEN** at 4,999 milliseconds the API has received only one request that lists requests; at 5,000 milliseconds it receives the second; in the 1 minute after, there is no third

#### Scenario: the connection dropped during the wait

- **WHEN** the room notifies that requests changed, and the phone starts listing; 1 second later Dana requests to be a new member, the room notifies again, then the connection drops, and the upgrade requests after that are all refused; counting from the first notification, 4,999 milliseconds pass, then 1 more millisecond
- **THEN** at 4,999 milliseconds the API has received only one request that lists requests; at 5,000 milliseconds it receives the second; when Brisbane's screen is opened, it has "1 person wants to join"

#### Scenario: the previous listing not yet ended

- **WHEN** the API does not answer the request that lists requests; the room notifies that requests changed, and notifies again; counting from the first notification, 6 seconds pass; Dana requests to be a new member; the API answers
- **THEN** at 6 seconds the API has received only one request that lists requests; after it answers, it receives the second; when Brisbane's screen is opened, it has "1 person wants to join"

#### Scenario: listing does not succeed

- **WHEN** Dana requests to be a new member, the room notifies that requests changed, and the phone lists; the phone has no network, and 5 seconds later the room notifies again; Brisbane's screen is opened; the app goes back to the Expenses tab, the network comes back, Evan also requests, and 5 seconds later the room notifies again
- **THEN** the time with no network, the phone tries, the API receives no request, there is no alert, and Brisbane's screen still shows "1 person wants to join"; when the last notification arrives, the API receives one request that lists requests, and Brisbane's screen shows "2 people want to join"

### Requirement: SHARING-393.2 A request waiting for approval keeps one doorbell connection, and asks for the result when it is established and when a notification is received

WHILE the app is in the foreground, the mobile app SHALL keep one requesting phone's connection for each request in the local data that is waiting for approval or must choose again: a WebSocket, whose URL is the API's URL with `https` replaced by `wss`, followed by `/invites/<code>/socket`; the upgrade request carries a signature in the same form as other requests (SHARING-25.1), with this phone's device identity, and has no body. It starts connecting for each one when the app opens, and starts connecting for a request when that request becomes waiting for approval (the API answers that the request is sent, or asking for the result learns that the API has already accepted it, SHARING-211.1); a request has at most one connection or one attempt at a time. Closing when the app goes to the background and connecting again when it comes back to the foreground, closing when the whole content of the local data is replaced, the requests in the local data at the moment the replacement completes connecting again only when the app next opens, a request that becomes waiting for approval only after the replacement starting to connect at that time as the previous sentence says, treating it as failing to connect when the secure store cannot be read for the moment, trying again after a while when it fails to connect or drops, and the `ping` on the connection all follow sync's SYNC-370.2, SYNC-373.1 and SYNC-374.1, except that what is done here when it is established is asking for the result, not syncing; when it fails to connect, no message is shown, and it does not ask for the result because of that either. WHEN this connection is established, every time it is established counting, or it receives a request notification, the mobile app SHALL ask for the result once for that request (SHARING-210.2's request), and act on what it learns (SHARING-211.1 to SHARING-221.1): once approved, it joins, and when Join Group is closed, it opens no screen, as SHARING-220.1 says; Join Group and the request card change with it, with no need to close them and open them again (SHARING-225.1, groups' GROUPS-108.2); when asking gets no result, the request does not change, as SHARING-215.1 says. IF this request is already asking for the result at that time, THEN the mobile app SHALL wait until that asking has a result, and then ask again: the notification is about something that happened only after that asking. Askings for the result of the same request started by notifications are at least 5,000 milliseconds apart between two starts, counted in elapsed time: a notification received when fewer than 5,000 milliseconds have passed since the previous such start asks only once a full 5,000 milliseconds have passed, and however many more arrive during the wait, there is only this one; the asking on the connection being established does not count among these. This waiting asking is done once the full 5,000 milliseconds have passed, whether or not the connection that received the notification is still there: when the request is approved or rejected, or the invite is revoked, the room closes the connection right after notifying (SHARING-391.1), and this one is asked all the same, so the phone learns at the latest at that time. IF the app goes to the background during the wait, or the whole content of the local data is replaced (sync's SYNC-370.2), THEN the mobile app SHALL not do this waiting asking: on coming back to the foreground, it asks once as SHARING-210.2 says and once when the connection is established. A waiting asking, whether it waits for the full 5,000 milliseconds or for the previous one to have a result, is not done when, by the time it is to be asked, this request is no longer waiting for approval or one that must choose again. WHEN a request is no longer waiting for approval or one that must choose again—it has joined, is approved but not yet fully joined, is rejected, its invite is no longer valid, or it is cancelled by the user and deleted—the mobile app SHALL close its connection, and no longer connect for it; the group joined has its own connection as sync's SYNC-370.2 says. An unsent request does not connect. IF this build has no API URL set, or this phone's authorization has lapsed (SHARING-29.1), THEN the mobile app SHALL send no upgrade request.

#### Scenario: connecting after sending

- **WHEN** sending the request
- **THEN** the phone has opened one connection, with the URL `wss://api.example.test/invites/3q2-7wEjRWeJq83vEjRWeA/socket`; the upgrade request's device ID is this phone's, and the signature passes the API's checks; when the connection is established, the API receives one `GET /invites/3q2-7wEjRWeJq83vEjRWeA/request`; Join Group still shows "Waiting for Approval"

#### Scenario: approved

- **WHEN** after sending the request, Join Group is closed, and the app stays on the Groups root screen; Taylor's phone approves it; the room notifies that requests changed; afterwards an hour passes
- **THEN** when the notification arrives, the API at once receives one request that asks for the result; Dana's phone joins Brisbane, the request card is replaced by the group's card, and no screen is opened; the request's connection is closed by the phone, and Brisbane's doorbell connection is established; in that hour, the phone does not connect for that request again

#### Scenario: two requests waiting for approval

- **WHEN** this phone has sent Brisbane's request (code A) and Tokyo's request (code B), each waiting for approval; code B's room notifies that requests changed
- **THEN** the two requests each have one connection established; the API receives only one more request that asks for the result, `GET /invites/<code B>/request`

#### Scenario: a request sent only after the data is replaced

- **WHEN** the API has rooms; a new phone receives Dana's phone's data, taps "Replace", and the API answers that the move is done; then it sends a request to join Brisbane
- **THEN** with the app neither relaunched nor having been to the background, the phone opens one connection for that request, and it is established

#### Scenario: the data replaced during the wait

- **WHEN** after sending the request, the data is exported; the room notifies that requests changed, and the phone asks for the result; 1 second later the room notifies again; fewer than 5 seconds later, the export file just made is imported, in which that request is still waiting for approval, and the app goes back to how it is after loading (backup's BACKUP-14.1); an hour passes; the app goes to the background and comes back
- **THEN** when the import completes, the request's connection is closed by the phone; in the hour after the app goes back to how it is after loading, the API receives no request, and the phone opens no new connection for that request: the waiting asking is not done; after the app comes back to the foreground, a new connection is established

#### Scenario: rejected while the waiting screen is open

- **WHEN** Join Group shows "Waiting for Approval"; Taylor's phone rejects it; the room notifies that requests changed; afterwards an hour passes
- **THEN** fewer than 1 second later, Join Group changes to "Request Declined", "Brisbane", "A member of this group declined your request." and "OK" (SHARING-213.1); the connection is closed by the phone, and it does not connect again in that hour

#### Scenario: the invite revoked

- **WHEN** Join Group shows "Waiting for Approval"; Taylor's phone revokes the invite; the room notifies that requests changed
- **THEN** fewer than 1 second later, Join Group changes to "Invite No Longer Valid", "Brisbane", "This invite has expired or was turned off. Ask a member for a new link." and "OK" (SHARING-214.1); the connection is closed by the phone

#### Scenario: still waiting

- **WHEN** after sending the request, the app stays on the Groups root screen; the room notifies that requests changed, and the API answers that it is still waiting; 20 seconds pass
- **THEN** the API receives only one more request that asks for the result; the request card is still "Waiting for approval", the connection is still established, and there is no alert

#### Scenario: a request that must choose again

- **WHEN** after sending the request, the app stays on the Groups root screen; the card has one more member named Dana; the room notifies that requests changed; the request card becomes "Choose again", and 5 seconds later the room notifies again
- **THEN** the API receives two more requests that ask for the result; the connection is still the original one, established

#### Scenario: notifications within 5 seconds

- **WHEN** after sending the request, the app stays on the Groups root screen; the room notifies that requests changed, and the phone asks for the result; 1 second later the room notifies two more times; counting from the first notification, 4,999 milliseconds pass, then 1 more millisecond, then 1 more minute
- **THEN** at 4,999 milliseconds the API has received only one more request that asks for the result; at 5,000 milliseconds it receives the second; in the 1 minute after, there is no third

#### Scenario: asking for the result in progress

- **WHEN** after sending the request, the app stays on the Groups root screen; the API does not answer the request that asks for the result; the room notifies that requests changed; Taylor's phone approves it, and the room notifies again; counting from the first notification, 6 seconds pass; afterwards the API answers the first request that asks for the result, saying it is still waiting
- **THEN** at 6 seconds the API has received only one more request that asks for the result; after the answer, it receives one more, and Dana's phone joins Brisbane

#### Scenario: approved during the wait, with the connection closed

- **WHEN** after sending the request, the app stays on the Groups root screen; the room notifies that requests changed, the phone asks for the result, and the API answers that it is still waiting; 2 seconds later Taylor's phone approves it, the room notifies again and then closes the connection, and the upgrade requests after that are all refused; counting from the first notification, 4,999 milliseconds pass, then 1 more millisecond
- **THEN** at 4,999 milliseconds the API has received only one more request that asks for the result, and Dana's phone has not joined yet; at 5,000 milliseconds it receives the second, and Dana's phone joins Brisbane

#### Scenario: going to the background during the wait

- **WHEN** after sending the request, the app stays on the Groups root screen; the room notifies that requests changed, and the phone asks for the result; 1 second later the room notifies again; the app goes to the background, and an hour passes; it comes back to the foreground, a new connection is established, and 1 more minute passes
- **THEN** in the hour in the background, the API receives no more requests that ask for the result; after the app comes back to the foreground, it receives two more, one when the app opens and one when the connection is established, and no third

#### Scenario: the previous asking learns of the approval

- **WHEN** after sending the request, the app stays on the Groups root screen; Taylor's phone approves it; the API does not answer the request that asks for the result; the room notifies that requests changed, and notifies again; afterwards the API answers, and 1 minute passes
- **THEN** Dana's phone joins Brisbane; the API receives only one more request that asks for the result

#### Scenario: approved but not yet fully joined

- **WHEN** after sending the request, the app stays on the Groups root screen; Taylor's phone approves it, and the API has no snapshot for it; the room notifies that requests changed; afterwards an hour passes
- **THEN** the request card becomes "Approved", and Dana's phone has not joined yet; the request's connection is closed by the phone, and in that hour, the phone does not connect for it again

#### Scenario: the connection drops and is established again

- **WHEN** after sending the request, the app stays on the Groups root screen; the room closes the connection; Taylor's phone approves it; 999 milliseconds pass, then 1 more millisecond
- **THEN** at 999 milliseconds the phone has not tried again, nor asked for the result; at 1,000 milliseconds a new connection is established, the API receives one request that asks for the result, and Dana's phone joins Brisbane; there is no alert

#### Scenario: going to the background and back

- **WHEN** after sending the request, the app stays on the Groups root screen; the app goes to the background, and an hour passes; it comes back to the foreground
- **THEN** when the app goes to the background, the connection is closed by the phone, and there is no attempt in that hour; after it comes back to the foreground, a new connection is established, and the API receives two more requests that ask for the result: one when the app opens (SHARING-210.2), and one when the connection is established

#### Scenario: relaunching

- **WHEN** after sending the request, the app is relaunched
- **THEN** the phone opens one new connection for that request; the API receives two more requests that ask for the result

#### Scenario: an unsent request

- **WHEN** with no network, "Send Request" is tapped; the network comes back, and 1 minute passes; "Try Again" is tapped, and the API answers that the request is sent
- **THEN** in that 1 minute the phone opens no connection for it; after it is sent, the phone opens one, and it is established

#### Scenario: cancelling the request

- **WHEN** Join Group shows "Waiting for Approval"; "Cancel Request" is tapped and confirmed, and the API answers that the request is cancelled; afterwards an hour passes
- **THEN** the connection is closed by the phone, and it does not connect again in that hour

#### Scenario: authorization has lapsed

- **WHEN** after sending the request, this phone's identity is gone from the secure store; the app is relaunched, and an hour passes
- **THEN** after the relaunch, the phone sends no upgrade request

#### Scenario: refused every time

- **WHEN** the API refuses every upgrade request; after sending the request, Join Group is closed, and 30 seconds pass
- **THEN** the phone tries once each when the request is sent and then, counting seconds after it, at the first and at seconds 6 and 21; the API receives no request that asks for the result; there is no alert

#### Scenario: ping

- **WHEN** after the request's connection is established, 29,999 milliseconds pass, then 1 more millisecond, and time runs to the 60,000th millisecond
- **THEN** the phone sends one `ping` each at the 30,000th and 60,000th milliseconds, and none before; the connection is still established, and the API receives no more requests that ask for the result
