# Accounts

## Purpose

An account says which phone is a person's: somebody signs in with Apple or Google on a phone, and the API links their account to that phone (ADR-0101). Nobody needs one, and a phone that is linked to no account does everything the other specs say. This spec has three parts: the value that binds a sign-in to a phone, and how an answer of the API is read, both in `packages/domain` (ACCOUNTS-1.1 to 3.1); how the API takes a sign-in (ACCOUNTS-4.1 to 24.1, 29.1); and how a phone signs out and asks which account it is linked to, and what the API keeps and writes down (ACCOUNTS-25.1 to 28.1). The mobile app does not sign in.

A provider is Apple or Google, written `apple` and `google` in requests and answers. An account is a person at a provider: it is told by the provider and by the ID the provider has for that person, which the provider's tokens carry as `sub`. The linked phone of an account is the one phone that the API's record of the account names (ACCOUNTS-27.1), and that phone is linked to the account. An account without a record is one the API does not know.

A sign-in is a phone's request to be linked to an account: `PUT /account`, with the provider, a sign-in token, the phone's box public key and the start of the sign-in. A phone signs out with `DELETE /account` and asks which account it is linked to with `GET /account`. All three are signed requests, which reach their route only once they pass the checks (sharing's SHARING-31.2). The phone is the one whose device ID the request carries, its signing public key is the one it registered with (sharing's SHARING-38.1), and its box public key is that of its device identity (sharing's SHARING-136.1): the API takes it as the sign-in names it, and compares it with nothing but the token.

A sign-in token is the ID token that a provider gives a phone when somebody signs in there (OpenID Connect Core 1.0): a JSON Web Token (RFC 7519), with a header, claims and the provider's signature. The start of a sign-in is the time at which the phone began it, before it turned to the provider, in milliseconds since 1970-01-01T00:00:00Z, as the phone says it. The sign-in nonce is what the phone hands the provider at that moment, computed from its device ID, its two public keys and the start (ACCOUNTS-1.1); the provider puts it into the token as `nonce`, unchanged. The time of a sign-in is the time at which the provider issued the token, in whole seconds, its `iat`: neither the phone's time nor the API's.

A provider's keys are the public keys that its tokens can be checked with. The provider lists them at an address of its own, each with a key ID, and the `kid` in a token's header names the one that signed it. An instance of the API is one running copy of its code: the process on Node, an isolate on Cloudflare Workers. Several can run side by side and any can end at any time. Each has in its memory the keys that it got itself, so a new one has none.

The API's time is sharing's. A request to `/account` that has passed the checks on signed requests is refused for one of four reasons: `request`, it is not written as its route takes it; `token`, its token is not the proof of a sign-in on this phone, and only a new sign-in can bring a better one; `unavailable`, the provider's keys cannot be had now, and the same token may be taken later; `in-use`, the account is linked to another phone. What a refusal says and leaves is ACCOUNTS-20.1.

In the scenarios T is `2026-11-18T06:32:00Z`, that is, 1794983520000, and the API's time is T unless a scenario says otherwise. The device ID of Taylor's phone is `0f8fad5b-d9cb-469f-a165-70867728950e` and that of Casey's phone `7c9e6679-7425-40de-944b-e07fc1f90ae7`; both are registered and linked to no account. The `sub` of Taylor's Apple account is `001234.0a1b2c3d4e5f60718293a4b5c6d7e8f9.0632`, that of Casey's Apple account `001234.f9e8d7c6b5a4938271605f4e3d2c1b0a.0633`, and that of Taylor's Google account `110248495921238986420`. A sign-in starts at T, and its token is right for the phone and the start unless a scenario says otherwise: the provider issued it for this app at T, it expires a day later, it carries the phone's sign-in nonce, and a key that the provider lists signed it. "A token issued at T+60 s" is such a token with that one value. The app has no ID at Google (ACCOUNTS-12.1), so a scenario in which a sign-in with Google can succeed speaks of an API that was given `123456789012-tests.apps.googleusercontent.com` as one.

## Requirements

### Requirement: ACCOUNTS-1.1 The sign-in nonce is a hash of the phone's device ID, its two public keys and the start of the sign-in

WHEN the sign-in nonce is computed, the domain package SHALL return the SHA-256, in 64 lowercase hexadecimal characters, of the UTF-8 bytes of a JSON array of five values, with no space and no line break in it: the text `shared-expense/sign-in/v1`, the device ID, the signing public key, the box public key and the start of the sign-in, in this order. The device ID is a lowercase version 4 UUID and each public key 64 lowercase hexadecimal characters, each written as a JSON string; the start is written in decimal, with no sign, decimal point, exponent or extra 0s. The domain package also returns those bytes themselves, for whoever hashes them with what its runtime has, as the API does.

#### Scenario: Taylor's phone

- **WHEN** the device ID is `0f8fad5b-d9cb-469f-a165-70867728950e`, the signing public key `6fd0e31e547724487390b224a27934039e75568c032ed392a162b0537e9217f8`, the box public key `bc908a559c76aef30842db38b5e1844f63847c087cf94b793fe477da10d44e75` and the start 1794983520000
- **THEN** the bytes are the 216 of `["shared-expense/sign-in/v1","0f8fad5b-d9cb-469f-a165-70867728950e","6fd0e31e547724487390b224a27934039e75568c032ed392a162b0537e9217f8","bc908a559c76aef30842db38b5e1844f63847c087cf94b793fe477da10d44e75",1794983520000]`, and the sign-in nonce is `81e3c577a2496b11b2e198a3db56838a1cf72e9120b9366412c471397db469f5`

#### Scenario: every value counts

- **WHEN** one thing differs from the scenario above: the device ID is `7c9e6679-7425-40de-944b-e07fc1f90ae7`; or the two public keys have changed places; or the start is 1794983520001
- **THEN** the sign-in nonce is `efe1811b1b1ff4586176c61bd4a0a7e3a8669fc009fdd059c6b4a51040406750`; or `2e2b60f75d90bc4a41dafd1666fa62c456ed1e491d39dc0cc44bb41dd6786258`; or `fc1e3309b83cfa96a12dadf54ac7e65a4b007a28e12ce8a87295de96baf21115`

#### Scenario: the smallest and the largest start

- **WHEN** all is as for Taylor's phone, and the start is 0, or 9007199254740991
- **THEN** the sign-in nonce is `969534e7a1527e677bd9b652d47c9b710acd411ee8f848547ef419acabce2e96`, or `43d62b74b92975f3802e37cf28825485190fcdd6726e89701422a91c89edef1c`

### Requirement: ACCOUNTS-2.1 A value written another way gives no sign-in nonce

IF the device ID is not a lowercase version 4 UUID, a public key is not 64 lowercase hexadecimal characters, or the start is not a whole number between 0 and 9,007,199,254,740,991, THEN the domain package SHALL refuse: it throws an error, and returns neither the sign-in nonce nor its bytes.

#### Scenario: values written another way

- **WHEN** all is as for Taylor's phone in ACCOUNTS-1.1, except that the device ID is `0F8FAD5B-D9CB-469F-A165-70867728950E` or `phone-a`; or one of the two public keys has 62 or 66 characters, or has capitals, or is not text; or the start is -1, 1.5, 9007199254740992, not a number (NaN), or the text `1794983520000`
- **THEN** each is refused

### Requirement: ACCOUNTS-3.1 A reader of an answer passes over the fields it does not know

WHEN the domain package is asked whether a value is the API's answer to a phone that asks which account it is linked to (ACCOUNTS-26.1), or a refusal for one of the four reasons (ACCOUNTS-20.1), the domain package SHALL go by the fields this spec names, and pass over every other field, within the account too: a phone still understands an API that says more than the phone knows.

#### Scenario: an answer that says more

- **WHEN** the value is `{"account":{"provider":"apple","signedInAtMs":1794983520000,"nobodyKnows":1},"nobodyKnows":[]}`, or `{"account":null,"nobodyKnows":true}`
- **THEN** each is an answer

#### Scenario: a refusal that says more

- **WHEN** the value is `{"error":"in-use","nobodyKnows":3}`
- **THEN** it is a refusal

#### Scenario: a known field that is missing or wrong

- **WHEN** the value is `{}`; `{"account":{}}`; `{"account":"apple"}`; an account whose `provider` is `Apple`, or whose `signedInAtMs` is missing, -1, 1.5 or the text `1794983520000`; `{"error":"signature"}`; `{"error":"toString"}`; `{"reason":"token"}`; `null`; or the text `token`
- **THEN** none is an answer, and none is a refusal for one of the four reasons

### Requirement: ACCOUNTS-4.1 The first sign-in to an account links it to the phone

WHEN a phone signs in to an account that has no record, and nothing refuses the sign-in, the API SHALL record the account, with that phone as its linked phone and the time of that sign-in, and answer 200 with `{}`. Two accounts are the same only when both the provider and every character of the ID are: the same ID at the other provider is another account, and so is one in which a letter is a capital.

#### Scenario: a first sign-in

- **WHEN** the API's time is T+5 s, and Taylor's phone signs in to Taylor's Apple account with a token issued at T+2 s
- **THEN** the answer is 200 with `{}`; Taylor's phone, asking, gets `{"account":{"provider":"apple","signedInAtMs":1794983522000}}`

#### Scenario: a first sign-in with Google

- **WHEN** Taylor's phone signs in to Taylor's Google account with a token whose `iss` is `https://accounts.google.com`, and Casey's phone to another Google account with one whose `iss` is `accounts.google.com`
- **THEN** both are answered 200 with `{}`; each phone, asking, gets the provider `google` and the time 1794983520000

#### Scenario: IDs that look alike

- **WHEN** Taylor's phone has signed in with Apple with the `sub` `110248495921238986420.a`; then Casey's phone signs in with Google with the same `sub`, and a third phone with Apple with `110248495921238986420.A`
- **THEN** all three are answered 200, and each phone is linked to its own account

### Requirement: ACCOUNTS-5.1 The linked phone signs in again and gets the same answer, and only the time moves on

WHEN the linked phone of an account signs in to that account again, and nothing refuses the sign-in, the API SHALL answer 200 with `{}` as the first time, and change in the account's one record only the time, to that of this sign-in. A sign-in of the same second as the last one changes nothing.

#### Scenario: a later sign-in

- **WHEN** Taylor's phone has signed in to Taylor's Apple account with a token issued at T, and signs in to it again at T+3600 s with one issued at T+3600 s
- **THEN** the answer is 200 with `{}`; the account has one record, its linked phone is Taylor's phone and its time 1794987120000

#### Scenario: the same sign-in once more

- **WHEN** Taylor's phone sends a sign-in, does not get the answer, and sends the same token again, signed anew, a minute later
- **THEN** both are answered 200 with `{}`, and the account's record is after the second what it was after the first

### Requirement: ACCOUNTS-6.1 A sign-in older than the last one is refused

IF the time of a sign-in is earlier than the time in the account's record, or earlier than the time in the record of the account that the phone is linked to, THEN the API SHALL refuse it with the reason `token`. So the time in a record never goes back, and while a phone is linked to an account, a late copy of a sign-in from an earlier second than the last one never brings back the account the phone had before.

#### Scenario: an older token

- **WHEN** Taylor's phone has signed in to Taylor's Apple account with a token issued at T+60 s, and signs in to it with one issued at T+59 s
- **THEN** the second is refused with the reason `token`, and the time in the account's record is still 1794983580000

#### Scenario: an older token on another phone

- **WHEN** Taylor's phone has signed in to Taylor's Apple account with a token issued at T+60 s, and Casey's phone signs in to it with one issued at T+59 s
- **THEN** Casey's phone is refused with the reason `token`, not `in-use`

#### Scenario: another account in the same second

- **WHEN** Taylor's phone has signed in to Taylor's Apple account with a token issued at T, and signs in to Casey's Apple account with one that was also issued at T
- **THEN** the second is not older: it is answered 200 with `{}`, and Taylor's phone is linked to Casey's Apple account

#### Scenario: a late copy after a change of account

- **WHEN** Taylor's phone has signed in to Taylor's Apple account with a token issued at T, then to Casey's Apple account with one issued at T+60 s, and the first sign-in then arrives once more, signed anew
- **THEN** it is refused with the reason `token`; Taylor's phone is still linked to Casey's Apple account, and Taylor's Apple account has no record

### Requirement: ACCOUNTS-7.1 An account that is linked to another phone is refused

IF a phone signs in to an account whose linked phone is another one, THEN the API SHALL refuse the sign-in with the reason `in-use`: the account stays linked to that phone, and the phone that signs in stays linked to the account it had, or to none.

#### Scenario: a second phone

- **WHEN** Taylor's phone has signed in to Taylor's Apple account at T, and Casey's phone signs in to it with a token issued at T+60 s
- **THEN** Casey's phone is refused with the reason `in-use` and is linked to no account; Taylor's phone is still linked to the account, with the time 1794983520000

#### Scenario: a second phone that has an account

- **WHEN** Taylor's phone has signed in to Taylor's Apple account and Casey's phone to Casey's, both at T, and Casey's phone signs in to Taylor's with a token issued at T+60 s
- **THEN** it is refused with the reason `in-use`, and both accounts have the linked phone and the time they had

### Requirement: ACCOUNTS-8.1 A phone that signs in to another account leaves the one it had

WHEN a phone that is linked to an account signs in to another account, and nothing refuses the sign-in, the API SHALL link the phone to the other account as ACCOUNTS-4.1 says and delete the record of the account it was linked to, both or neither.

#### Scenario: another account

- **WHEN** Taylor's phone has signed in to Taylor's Apple account at T, and signs in to Casey's Apple account with a token issued at T+60 s
- **THEN** the answer is 200 with `{}`; Taylor's phone is linked to Casey's Apple account, with the time 1794983580000, and Taylor's Apple account has no record: another phone that signs in to it is linked to it

#### Scenario: an account at the other provider

- **WHEN** Taylor's phone has signed in to Taylor's Apple account at T, and signs in to Taylor's Google account with a token issued at T+60 s
- **THEN** the answer is 200 with `{}`; Taylor's phone, asking, gets the provider `google`, and Taylor's Apple account has no record

#### Scenario: the new record cannot be stored

- **WHEN** Taylor's phone has signed in to Taylor's Apple account at T, the database refuses to store anything more about accounts, and Taylor's phone signs in to Casey's Apple account
- **THEN** the answer is 500, and Taylor's phone is still linked to Taylor's Apple account, with the time 1794983520000

### Requirement: ACCOUNTS-9.1 Requests that arrive together end as if they had come one after the other

WHEN sign-ins and sign-outs that concern the same account or the same phone arrive together, the API SHALL answer them, and leave the records, as if they had come one after the other in some order. An account is never linked to two phones, and a phone never to two accounts, be they at one provider or at both. The database holds to that by itself: it takes no record that would make it so.

#### Scenario: two phones, one account

- **WHEN** Taylor's phone and Casey's phone sign in to Taylor's Apple account together, both with tokens issued at T
- **THEN** one is answered 200, the other is refused with the reason `in-use`, and the account has one record, which names the first

#### Scenario: one phone, two accounts

- **WHEN** Taylor's phone sends two sign-ins together: to Taylor's Apple account with a token issued at T, and to Casey's Apple account with one issued at T+1 s
- **THEN** the later one is answered 200, and the earlier one 200 or refused with the reason `token`; Taylor's phone is linked to Casey's Apple account, and Taylor's Apple account has no record

#### Scenario: two phones that want each other's account

- **WHEN** Taylor's phone is linked to Taylor's Apple account and Casey's phone to Casey's, and together each signs in to the other's with a token issued at T+60 s
- **THEN** both are refused with the reason `in-use`, and both accounts have the linked phone and the time they had

#### Scenario: a phone that leaves an account beside a sign-in to it

- **WHEN** Taylor's phone is linked to Taylor's Apple account; together it signs out, or signs in to Casey's Apple account, and Casey's phone signs in to Taylor's Apple account with a token issued at T+60 s
- **THEN** Taylor's phone is answered 200; Casey's phone is answered 200 and linked to Taylor's Apple account, or it is refused with the reason `in-use` and that account has no record

#### Scenario: one phone, two tokens of its account

- **WHEN** Taylor's phone, linked to Taylor's Apple account since T, sends two sign-ins to it together, with tokens issued at T+60 s and at T+61 s
- **THEN** the later one is answered 200, the earlier one 200 or refused with the reason `token`, and the time in the account's record is 1794983581000

#### Scenario: a request that is still under way

- **WHEN** Taylor's phone, linked to Taylor's Apple account, signs out, signs in to it again or signs in to Casey's Apple account; before that request is done the phone signs out, and Casey's phone then signs in to Taylor's Apple account with a token issued at T+60 s and is answered 200
- **THEN** whenever the first request is done, the account's linked phone is Casey's phone, and the time in its record is 1794983580000

#### Scenario: the same sign-in twice

- **WHEN** Taylor's phone sends two sign-ins together, both with the same token for Taylor's Apple account
- **THEN** both are answered 200 with `{}`, and the account has one record

#### Scenario: a record that the API did not write

- **WHEN** Taylor's phone is linked to Taylor's Apple account, Casey's phone to Casey's and a third phone to a Google account, and somebody changes the record of Casey's Apple account in the database so that it names Taylor's phone, the third phone, or Taylor's Apple account
- **THEN** the database refuses each of the three; a change to a phone that is linked to no account is taken

### Requirement: ACCOUNTS-10.1 A token has three parts, and its header asks for RS256 and names a key

IF a sign-in token is not a signed token in compact form (RFC 7515) with the header described here, THEN the API SHALL refuse the sign-in with the reason `token`. A token in compact form is three texts with a `.` between them, the header, the claims and the signature, each in base64url with no padding and in the one way base64url writes its bytes; the header and the claims are each a JSON object in UTF-8. In the header, `alg` is `RS256`, `kid` is a text that is not empty, and there is no `crit`.

#### Scenario: not three parts of base64url

- **WHEN** the token of a sign-in is right except that it is empty; or has only its first two parts, or a fourth; or a space or a line break stands before, behind or inside it; or a part has its padding `=`; or `+` or `/` stands for `-` or `_`; or the last character of a part differs in bits that belong to no byte
- **THEN** each is refused with the reason `token`

#### Scenario: a header or claims that are no JSON object

- **WHEN** the header, or the claims, of a token that a listed key signed is `null`, `[]`, `"text"`, `{` or bytes that are not UTF-8
- **THEN** each is refused with the reason `token`

#### Scenario: another algorithm

- **WHEN** the `alg` of a token is `none` with an empty signature; `HS256`, signed with the listed public key as the secret; `RS512` or `PS256`, signed that way by the listed key; `ES256`, signed that way by an elliptic-curve key that Apple lists too; `rs256`; or missing
- **THEN** each is refused with the reason `token`

#### Scenario: the key ID and `crit`

- **WHEN** the header of a token has no `kid`, an empty one, or the number 1; or has `crit`, be it `["exp"]` or `[]`
- **THEN** each is refused with the reason `token`

### Requirement: ACCOUNTS-11.1 The token is one of the provider that the sign-in names

IF the `iss` of a token is not that of the provider the sign-in names, THEN the API SHALL refuse the sign-in with the reason `token`. Apple's is `https://appleid.apple.com`. Google's is `https://accounts.google.com` or `accounts.google.com`, and its tokens have either.

#### Scenario: another issuer

- **WHEN** a sign-in names Apple, and the `iss` of its token is `https://accounts.google.com`, `https://appleid.apple.com/`, `appleid.apple.com`, a list of the right one, or missing; or it names Google, and the `iss` is `https://appleid.apple.com` or `https://accounts.google.com/`
- **THEN** each is refused with the reason `token`

#### Scenario: a token of the other provider

- **WHEN** a sign-in names Apple and its token is a right one of Google's, or the other way round
- **THEN** each is refused with the reason `token`

### Requirement: ACCOUNTS-12.1 The token was issued for this app

IF the `aud` of a token is not a text that is one of the app's IDs at its provider, THEN the API SHALL refuse the sign-in with the reason `token`. At Apple the app has one ID, its bundle ID `com.tomchen.sharedexpensetracker`. At Google it has none, so every sign-in with Google is refused. The IDs are in the API's code: on Cloudflare Workers no request and no variable or secret of the environment can add one, and only the Node entry file, which is not deployed, can be given IDs at Google.

#### Scenario: a token for another app

- **WHEN** the `aud` of an Apple token is `com.example.other`, `COM.TOMCHEN.SHAREDEXPENSETRACKER`, `com.tomchen.sharedexpensetracker.dev`, the list `["com.tomchen.sharedexpensetracker"]`, or missing
- **THEN** each is refused with the reason `token`

#### Scenario: a Google token for another app

- **WHEN** an API that was given `123456789012-tests.apps.googleusercontent.com` as the app's ID at Google gets a Google token whose `aud` is `123456789012-other.apps.googleusercontent.com`, whether its `azp` is the app's ID or not; `com.tomchen.sharedexpensetracker`; a list of the app's ID at Google; or missing
- **THEN** each is refused with the reason `token`

#### Scenario: more than one ID at Google

- **WHEN** an API that was given `123456789012-tests.apps.googleusercontent.com` and `123456789012-more.apps.googleusercontent.com` gets a right token with the first as its `aud` from Taylor's phone, and one with the second, for another account, from Casey's phone
- **THEN** both are answered 200 with `{}`

#### Scenario: the ID of the app itself

- **WHEN** the mobile app's `ios.bundleIdentifier` in its `app.json` is read
- **THEN** it is `com.tomchen.sharedexpensetracker`

#### Scenario: Google

- **WHEN** Taylor's phone signs in with Google at an API that was given no ID at Google, with a token that is right for `123456789012-tests.apps.googleusercontent.com`, or whose `aud` is empty, or missing
- **THEN** each is refused with the reason `token`, and Google is not asked for its keys

#### Scenario: Google at the deployed API

- **WHEN** the same sign-in goes to the entry file for Cloudflare Workers, and every variable that this file could read and the API does not know, whatever its name, holds `123456789012-tests.apps.googleusercontent.com`, as does a header of the request
- **THEN** it is refused with the reason `token`, and Google is not asked for its keys

### Requirement: ACCOUNTS-13.1 The token has not expired

IF the API's time has reached the `exp` of a token, or its `exp` is not a whole number, THEN the API SHALL refuse the sign-in with the reason `token`. `exp` is in seconds since 1970-01-01T00:00:00Z, and there is no time of grace.

#### Scenario: up to the last millisecond

- **WHEN** the `exp` of a token is 1794987120, and it arrives when the API's time is 1794987119999, or 1794987120000
- **THEN** the first is answered 200 with `{}`, and the second is refused with the reason `token`

#### Scenario: no such time

- **WHEN** the `exp` of a token is missing, the text `1795069920`, 1795069920.5 or `null`
- **THEN** each is refused with the reason `token`

### Requirement: ACCOUNTS-14.1 The token is bound to this phone's keys and this start

IF the `nonce` of a token is not the sign-in nonce (ACCOUNTS-1.1) of the phone's device ID, its signing public key, and the box public key and the start that the sign-in names, THEN the API SHALL refuse the sign-in with the reason `token`.

#### Scenario: the phone of ACCOUNTS-1.1

- **WHEN** Taylor's phone has the signing key and the box key of ACCOUNTS-1.1's first scenario, and signs in with the start 1794983520000 and a token whose `nonce` is `81e3c577a2496b11b2e198a3db56838a1cf72e9120b9366412c471397db469f5`
- **THEN** the answer is 200 with `{}`

#### Scenario: a token of another sign-in

- **WHEN** the `nonce` of a token is the sign-in nonce of Casey's device ID with all the rest Taylor's; of another signing public key; of another box public key than the sign-in names; or of a start one millisecond later than the sign-in names
- **THEN** each is refused with the reason `token`

#### Scenario: a phone that sends on the token of another

- **WHEN** Taylor's phone sends a right sign-in, and Casey's phone sends that same body
- **THEN** Casey's phone is refused with the reason `token`

#### Scenario: another writing of the nonce

- **WHEN** the `nonce` of a token is the right one in capitals, without its last character, as a list, `null`, or missing
- **THEN** each is refused with the reason `token`

### Requirement: ACCOUNTS-15.1 The token was issued within a day of the start

IF the `iat` of a token is not a whole number, or is more than 86,400 seconds before or after the start of the sign-in, THEN the API SHALL refuse the sign-in with the reason `token`. `iat` is in seconds since 1970-01-01T00:00:00Z. The API's time plays no part in this.

#### Scenario: a day and a second

- **WHEN** the start is T, and the token was issued at T-86400 s, or at T+86400 s; or at T-86401 s, or at T+86401 s; and each expires at T+200000 s
- **THEN** the first two are answered 200 with `{}`, and the last two are refused with the reason `token`

#### Scenario: a millisecond over a day

- **WHEN** the start is 1794983520001 and the token was issued at 1794897120, a day and a millisecond before
- **THEN** it is refused with the reason `token`

#### Scenario: no such time

- **WHEN** the `iat` of a token is missing, the text `1794983520`, 1794983520.5 or `null`
- **THEN** each is refused with the reason `token`

### Requirement: ACCOUNTS-16.1 The token names a person

IF the `sub` of a token is not a text of 1 to 255 visible ASCII characters, THEN the API SHALL refuse the sign-in with the reason `token`.

#### Scenario: the longest

- **WHEN** the `sub` of a token has 255 characters, or 256
- **THEN** the first is answered 200 with `{}`, and the second is refused with the reason `token`

#### Scenario: no such ID

- **WHEN** the `sub` of a token is missing, empty, the number 1, a list of the right one, or has a space, a NUL character or `é` in it
- **THEN** each is refused with the reason `token`

### Requirement: ACCOUNTS-29.1 What else a token says is passed over

WHEN the header or the claims of a token say something that ACCOUNTS-10.1 to 16.1 do not speak of, or leave it out, the API SHALL answer the sign-in the same: it needs no e-mail address, no name and no `azp`, and it never uses a key, or the address of a key, that a header brings along.

#### Scenario: no more than the API needs

- **WHEN** a right token has the header fields `alg` and `kid`, the claims `iss`, `aud`, `exp`, `iat`, `sub` and `nonce`, and nothing else
- **THEN** the answer is 200 with `{}`

#### Scenario: more than the API needs

- **WHEN** the header of a right token also has `typ` and a field nobody knows, and its claims also have an `azp` that is not the app's ID, an e-mail address that is not verified, and a claim nobody knows
- **THEN** the answer is 200 with `{}`

#### Scenario: a key in the header

- **WHEN** somebody else signs a token with a key of their own, and its header has a `kid`, be it one that Apple lists or not, and that key as `jwk`, its certificate in `x5c`, or the address of a list that has it as `jku` or `x5u`
- **THEN** each is refused with the reason `token`, and nobody has been asked at that address

### Requirement: ACCOUNTS-17.1 The provider's own key signed the token

IF the provider does not list a key with the `kid` of a token, or the token's signature is not one that this key verifies with RS256, that is, RSASSA-PKCS1-v1_5 with SHA-256, over the first two parts of the token as they were sent, THEN the API SHALL refuse the sign-in with the reason `token`. Only what the provider itself listed counts (ACCOUNTS-21.1).

#### Scenario: a token written another way

- **WHEN** the JSON of a right token has spaces and line breaks between its values in the header and in the claims, and `\/` for `/` in its texts, and the provider's key signed it so
- **THEN** the answer is 200 with `{}`

#### Scenario: a damaged token

- **WHEN** one bit of a right token's signature is changed; or its claims are replaced by those of another account, with the signature left as it is; or its signature is that of another right token, or empty
- **THEN** each is refused with the reason `token`

#### Scenario: somebody else's key

- **WHEN** a token is right except that a key of somebody else's signed it, under a `kid` that Apple lists; or that a key which Google lists signed it, under that key's `kid`
- **THEN** each is refused with the reason `token`

#### Scenario: a key ID that nobody lists

- **WHEN** a token is right except that its `kid` is one Apple does not list, such as `ABCDE12345`, `__proto__` or `constructor`, and the API has just got Apple's keys for this sign-in
- **THEN** each is refused with the reason `token`

### Requirement: ACCOUNTS-18.1 A request that is not written as its route takes it is refused

IF a request to `/account` has a query, a request to sign out has a body, or the body of a sign-in is not a JSON object with exactly its four fields, each written as it should be, THEN the API SHALL refuse it with the reason `request`. The provider is `apple` or `google`; the token is a text, whatever it says; the box public key is 64 lowercase hexadecimal characters; the start is a whole number of milliseconds between 0 and 9,007,199,254,740,991.

#### Scenario: another body

- **WHEN** the body of a sign-in is empty, not JSON, `null` or a list; lacks one of the four fields, or has a fifth; or names the provider `Apple` or `facebook`, a token that is a number, a box public key in capitals or of 63 characters, or a start of -1, 1.5 or `"1794983520000"`
- **THEN** each is refused with the reason `request`

#### Scenario: a query, or a body where none belongs

- **WHEN** Taylor's phone, linked to an account, signs in with `?x=1` behind the path, signs out with `?all=1` or with the body `{}`, or asks with `?of=me`
- **THEN** each is refused with the reason `request`, and the phone is still linked to its account

### Requirement: ACCOUNTS-19.1 The first thing that is wrong with a sign-in decides the reason

IF more than one thing would get a sign-in refused, THEN the API SHALL refuse it for the first in this order: the checks on signed requests (sharing's SHARING-31.2); the way the request is written (ACCOUNTS-18.1); what the token itself says (ACCOUNTS-10.1 to 16.1); the provider's keys cannot be had (ACCOUNTS-22.1, 24.1); the provider's key did not sign the token (ACCOUNTS-17.1); a later sign-in was already taken (ACCOUNTS-6.1); the account is linked to another phone (ACCOUNTS-7.1). What comes later is not looked at: a sign-in that is refused before the provider's keys are needed never makes the API ask for them, and only somebody with a right token of an account learns that it is linked to a phone.

#### Scenario: an unsigned sign-in

- **WHEN** a sign-in carries none of the four fields of a signed request, or is signed by a phone that is not registered
- **THEN** it is refused with the reason `signature`, and the provider is not asked

#### Scenario: a token that is wrong before its key is needed

- **WHEN** the API has no keys, Apple does not answer, and Taylor's phone signs in with a token that is wrong in one way: `alg` is `HS256`, or `iss`, `aud`, `exp`, `nonce`, `iat` or `sub` is not right
- **THEN** each is refused with the reason `token`, at once, and Apple is not asked

#### Scenario: a body that is wrong beside its token

- **WHEN** a sign-in has a fifth field, and its token has expired
- **THEN** it is refused with the reason `request`

#### Scenario: a forged token for an account in use

- **WHEN** Taylor's phone is linked to Taylor's Apple account, and Casey's phone signs in to it with a token issued at T+60 s that somebody else's key signed
- **THEN** it is refused with the reason `token`, not `in-use`

#### Scenario: no keys, for an account in use

- **WHEN** Taylor's phone is linked to Taylor's Apple account, Apple cannot be reached, the API has no keys of Apple's that are still good, and Casey's phone signs in to the account with a right token
- **THEN** it is refused with the reason `unavailable`, not `in-use`

### Requirement: ACCOUNTS-20.1 A refusal changes nothing and says only its reason

WHEN the API refuses a request to `/account` after sharing's checks, the API SHALL leave every account's record as it was, and answer with the reason and nothing else: the answer is the same whatever is wrong with a token, and holds nothing out of the token and nothing about the account. The request has passed sharing's checks, so it counts toward the phone's requests, and sent again as it is, it is refused (sharing's SHARING-37.1, SHARING-36.1).

#### Scenario: four reasons

- **WHEN** a sign-in is refused with the reason `request`, `token`, `unavailable` or `in-use`
- **THEN** the answer is 400 with `{"error":"request"}`, 403 with `{"error":"token"}`, 503 with `{"error":"unavailable"}` or 409 with `{"error":"in-use"}`

#### Scenario: nothing is left behind

- **WHEN** Taylor's phone, linked to no account, is refused for each of the reasons
- **THEN** the database holds what it held before, except that the requests are counted

### Requirement: ACCOUNTS-21.1 The API gets a provider's keys from the provider itself

WHEN the API asks a provider for its keys, the API SHALL send one `GET` to the provider's own address, follow no redirect, and take as the keys only an answer with status 200 that is a key list and has arrived whole within 5,000 milliseconds. The address is `https://appleid.apple.com/auth/keys` for Apple and `https://www.googleapis.com/oauth2/v3/certs` for Google. The request says nothing about the sign-in or the phone. A key list is a JSON object whose `keys` is a list with at least one key that RS256 can be checked with: its `kty` is `RSA`, it has a `kid`, its `use`, if it has one, is `sig`, and its `alg`, if it has one, is `RS256`. Any other key in the list is passed over.

#### Scenario: what the provider receives

- **WHEN** Taylor's phone signs in to Taylor's Apple account at an API that has no keys
- **THEN** Apple receives one `GET https://appleid.apple.com/auth/keys` with no body and no query, in whose headers neither the token, nor a part of it, nor the phone's device ID can be found

#### Scenario: other keys in the list

- **WHEN** Apple's list has, beside the key that signed the token, a key whose `kty` is `EC`, an RSA key whose `use` is `enc`, one whose `alg` is `RS512`, one with no `kid`, and `null`
- **THEN** the sign-in is answered 200 with `{}`; a token with the `kid` of the `EC` key, of the `enc` key or of the `RS512` key, signed by that very key, is refused with the reason `token`

#### Scenario: a slow answer

- **WHEN** Apple's answer arrives 3 seconds after it was asked
- **THEN** the sign-in is answered 200 with `{}`

### Requirement: ACCOUNTS-22.1 When a provider's keys cannot be had, the sign-in is not called false

IF a sign-in needs a provider's keys, and the API asks for them and does not get them (ACCOUNTS-21.1), THEN the API SHALL refuse the sign-in with the reason `unavailable`, never with `token`. The token is not used up by that: the same sign-in is taken once the API may ask again (ACCOUNTS-24.1) and the provider answers, unless something else speaks against it by then. What the API got from the provider before stays in use for as long as ACCOUNTS-23.1 says.

#### Scenario: the provider does not answer

- **WHEN** Apple never answers, or sends the headers and half of the list and then nothing more
- **THEN** the sign-in is refused with the reason `unavailable` 5 seconds after Apple was asked

#### Scenario: the provider answers something else

- **WHEN** Apple cannot be reached; or answers 500, 429 or 404 with a key list; or 302 to an address that has a key list; or 200 with an empty body, with a web page, or with `null`, `[]`, `{}`, `{"keys":{}}`, `{"keys":[]}` or a list that has only an `EC` key
- **THEN** each time the sign-in is refused with the reason `unavailable`

#### Scenario: the provider is back

- **WHEN** a sign-in was refused with the reason `unavailable`, Apple answers again, and the phone sends the same token two minutes later
- **THEN** the answer is 200 with `{}`

#### Scenario: the provider fails while its keys are kept

- **WHEN** the API got Apple's keys at T, Apple cannot be reached from then on, a sign-in whose `kid` is not among them comes at T+2 minutes, and one with a token of a kept key at T+4 minutes
- **THEN** the first is refused with the reason `unavailable`, and the second is answered 200 with `{}`

#### Scenario: one provider fails, the other does not

- **WHEN** Apple cannot be reached, and Casey's phone signs in with Google
- **THEN** the answer is 200 with `{}`

### Requirement: ACCOUNTS-23.1 An instance keeps a provider's keys for 10 minutes

WHILE less than 10 minutes have passed by the API's time since an instance of the API got a provider's keys, the API SHALL check a token whose key is among them without asking the provider; once 10 minutes have passed, it uses them no more. Keys that it gets in the meantime take the place of all it had from that provider.

#### Scenario: asked once in ten minutes

- **WHEN** the API got Apple's keys at T for a sign-in, and further sign-ins with tokens of the same key come at T+30 s, at T+9 minutes and at T+11 minutes
- **THEN** all are answered 200; Apple is asked no second time before T+9 minutes, and once more at T+11 minutes

#### Scenario: the provider is away for a while

- **WHEN** the API got Apple's keys at T, Apple cannot be reached from then on, and sign-ins with tokens of the same key come at T+9 minutes and at T+11 minutes
- **THEN** the first is answered 200 with `{}`, and the second is refused with the reason `unavailable`

#### Scenario: a key that the provider took back

- **WHEN** the API got a list with keys 1 and 2 from Apple at T; from T+5 minutes on Apple lists keys 2 and 3; a token of key 3 comes at T+6 minutes, and one of key 1 at T+8 minutes
- **THEN** the first is answered 200 with `{}`, and the second is refused with the reason `token`

### Requirement: ACCOUNTS-24.1 An instance asks a provider at most once a minute

WHEN a sign-in needs a key that the instance of the API does not have, the API SHALL ask the provider for its keys, but begin that at most once a minute by the API's time: a sign-in that comes while the instance is asking waits for the same answer and is judged by it, and one that comes later within the minute is refused with the reason `unavailable`. What the instance has begun to ask goes on to its end, also when the phone whose sign-in made it ask hangs up. That end comes 5,000 milliseconds after the provider was asked at the latest (ACCOUNTS-21.1), so nobody waits longer: without the keys, every sign-in that waits is then refused with the reason `unavailable`. So however many made-up key IDs arrive, the provider gets one request a minute from an instance, and a real token whose key the provider has listed since is put off, not called false. A sign-in whose key the instance has waits for nothing.

#### Scenario: a key that is new

- **WHEN** the API got Apple's keys at T; Apple then lists one more key, and a sign-in whose token this key signed comes at T+5 minutes
- **THEN** Apple is asked a second time, and the answer is 200 with `{}`

#### Scenario: a key that is new within the minute

- **WHEN** the API got Apple's keys at T; Apple then lists one more key, and a sign-in whose token this key signed comes at T+50 s, and again at T+70 s
- **THEN** the first is refused with the reason `unavailable`, and Apple is not asked; the second is answered 200 with `{}`

#### Scenario: made-up key IDs

- **WHEN** 40 sign-ins, right except that each has a made-up `kid` of its own, arrive together at an API that has no keys, because it has just begun or because its keys are too old, and 10 more within the same minute
- **THEN** Apple is asked once; the 10 are refused with the reason `unavailable`, and each of the 40 with `token` or `unavailable`

#### Scenario: two sign-ins at an API that has no keys

- **WHEN** Taylor's phone and Casey's phone sign in to their Apple accounts together, and Apple's answer takes a second
- **THEN** Apple is asked once, and both are answered 200 with `{}`

#### Scenario: the phone that made the API ask hangs up

- **WHEN** the API has no keys, Taylor's phone signs in to Taylor's Apple account and hangs up while Apple is being asked, Apple's whole answer is there a second later, and Casey's phone signs in to Casey's Apple account at T+10 s
- **THEN** Casey's phone is answered 200 with `{}`, and Apple was asked once

#### Scenario: a provider that never answers

- **WHEN** the API has no keys, Apple never answers, and Taylor's phone signs in to Taylor's Apple account at T and Casey's phone to Casey's at T+3 s
- **THEN** both are refused with the reason `unavailable` at T+5 s, and Apple was asked once

#### Scenario: a provider that failed

- **WHEN** Apple answered 500 to the request for its keys at T, be it the first one of an API that has just begun or not, and sign-ins come at T+50 s and at T+70 s, when Apple answers again
- **THEN** the first is refused with the reason `unavailable`, and Apple is not asked; the second is answered 200 with `{}`

#### Scenario: a sign-in that has its key

- **WHEN** the API got Apple's keys at T, six sign-ins, each with a made-up `kid`, come at T+2 minutes, Apple does not answer, and meanwhile Casey's phone signs in with a token of a key that the API has
- **THEN** Casey's phone is answered 200 with `{}` before any of the six has its answer

### Requirement: ACCOUNTS-25.1 A phone signs out and its account's record is deleted

WHEN a phone signs out, the API SHALL delete the record of the account that the phone is linked to, whichever it is, and answer 200 with `{}`; the answer is the same when the phone is linked to none. A 200 says that no record names the phone any more, so a sign-out that the database refuses is answered 500. Nothing else changes: the phone is still registered and a member phone of its groups, it keeps its push token, and other phones keep their accounts.

#### Scenario: signing out

- **WHEN** Taylor's phone and Casey's phone are each linked to an Apple account of their own, and Taylor's phone signs out
- **THEN** the answer is 200 with `{}`; Taylor's phone, asking, gets `{"account":null}`; the database holds what it held before Taylor's phone signed in, apart from the requests it counts, and Casey's phone is still linked to its account

#### Scenario: the account is free again

- **WHEN** Taylor's phone has signed out of Taylor's Apple account, and Casey's phone signs in to it
- **THEN** the answer is 200 with `{}`, and Casey's phone is linked to it

#### Scenario: the groups stay

- **WHEN** Taylor's phone, a member phone of Brisbane with Casey's phone, has handed over its push token and signed in, and signs out
- **THEN** the database holds what it held before the sign-in, apart from the requests it counts; Taylor's phone can still upload to Brisbane and download from it, and Casey's phone still sees both as Brisbane's member phones

#### Scenario: no account

- **WHEN** Taylor's phone, linked to no account, signs out, and does so once more
- **THEN** both are answered 200 with `{}`

#### Scenario: the database refuses

- **WHEN** Taylor's phone has signed in to Taylor's Apple account at T, the database refuses to delete the record, and Taylor's phone signs out
- **THEN** the answer is 500, and Taylor's phone, asking, gets `{"account":{"provider":"apple","signedInAtMs":1794983520000}}`

### Requirement: ACCOUNTS-26.1 A phone can ask which account it is linked to

WHEN a phone asks which account it is linked to, the API SHALL answer 200 with the provider of that account and the time of its last sign-in, in milliseconds since 1970-01-01T00:00:00Z, or with no account when there is none. No account means that the database was read and has none, so when it cannot be read the answer is 500. The response carries `Cache-Control: no-store`. The time tells a phone that never got the answer to a sign-in whether that sign-in was taken. The answer never holds the account's ID at the provider, and speaks of no phone but the one that asks.

#### Scenario: linked

- **WHEN** Taylor's phone has signed in to Taylor's Apple account with a token issued at T, and asks
- **THEN** the answer is 200 with `{"account":{"provider":"apple","signedInAtMs":1794983520000}}`, with `Cache-Control: no-store` in the headers

#### Scenario: not linked

- **WHEN** Casey's phone has never signed in, Taylor's phone has, and Casey's phone asks
- **THEN** the answer is 200 with `{"account":null}`, with `Cache-Control: no-store` in the headers

#### Scenario: the database fails

- **WHEN** Taylor's phone has signed in, the database can no longer read the records of the accounts, and Taylor's phone asks
- **THEN** the answer is 500, and does not say that the phone is linked to no account

### Requirement: ACCOUNTS-27.1 The API stores four things about an account

The API SHALL store about an account only its provider, the ID the provider has for the person, the device ID of its linked phone, and the time of its last sign-in; it stores none of it anywhere once the record is deleted. Of a sign-in it stores nothing else, whether it takes or refuses it, beyond what it stores of every request (sharing's SHARING-42.3): not the token, an e-mail address or a name in it, the box public key, the start, the sign-in nonce or the IP.

#### Scenario: the database after a sign-in

- **WHEN** Taylor's phone signs in to Taylor's Apple account with a token that also carries the e-mail address `taylor.example@icloud.example.test` and the name `Taylor Exämple`, and that was issued at T+2 s
- **THEN** all that the database holds beyond what it held before, apart from the counted request, is one record with the four values `apple`, `001234.0a1b2c3d4e5f60718293a4b5c6d7e8f9.0632`, `0f8fad5b-d9cb-469f-a165-70867728950e` and the time 1794983522000

#### Scenario: after another sign-in

- **WHEN** Taylor's phone then signs in to the same account with a token issued at T+60 s, and after that to Casey's Apple account with one issued at T+120 s
- **THEN** beyond what the database held before the first sign-in, apart from the counted requests, it holds one record each time: first with the time 1794983580000 and the other three values as they were, then with the four values `apple`, `001234.f9e8d7c6b5a4938271605f4e3d2c1b0a.0633`, `0f8fad5b-d9cb-469f-a165-70867728950e` and the time 1794983640000

### Requirement: ACCOUNTS-28.1 Nothing of a sign-in is written to the log

WHEN the API takes or refuses a request to `/account`, the API SHALL write nothing to its log, not even that a phone signed in. When the API itself fails, because the database does not do what it should, neither what it then writes to its log nor its answer holds the token or a part of it, the `sub`, an e-mail address or a name in it, the phone's device ID or its box public key, the sign-in nonce, or the IP.

#### Scenario: taken and refused

- **WHEN** Taylor's phone sends sign-ins that are taken, and ones that are refused for each of the four reasons, asks which account it is linked to, and signs out
- **THEN** the API writes nothing to its console, and none of its answers holds the token, one of its three parts, its `sub`, its e-mail address, its name or its `nonce`

#### Scenario: the database refuses

- **WHEN** the database refuses to store the record of a sign-in that is right, or to delete one when its phone signs out, and says so with the values of the record in its error
- **THEN** the answer is 500, and neither it nor the console holds any of these, nor the device ID of the phone
