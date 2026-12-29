# ADR-0101: An account is a person at Apple or Google, linked to one phone

- Date: 2026-12-30
- Status: Accepted

## Context

The API knows phones, not people: a phone is a device ID and a public key, and nothing says whose it is (ADR-0015). Sign-in is to be offered without being needed, so the API has to be able to tell that a phone belongs to somebody who can show it again on another day (#567).

What a phone gets from "Sign in with Apple" or "Sign in with Google" is an ID token: a signed statement of the provider that this person signed in to this app, for whoever checks it with the provider's public keys (OpenID Connect). Three things about it matter here:

- Whoever holds it can show it. By itself it says nothing about the phone that shows it, so one that leaks would link its owner's account to somebody else's phone.
- It can carry a `nonce`, which the app chooses before the sign-in and the provider signs together with everything else.
- OpenID Connect allows a provider to give out a new token later without a new sign-in. That one has a new time of issue, and may carry the old `nonce`.

Every request to the API is already signed with the phone's own key (ADR-0022), so the API knows which phone is asking.

Other ways considered:

- A session or a login token of the API's own, given to the phone after a sign-in. It would be a second secret on the phone, with an end, a renewal and a way to take it back, and it would prove nothing that the phone's signature does not prove already.
- An account of our own with an e-mail address and a password, or a link sent by e-mail. The API would hold addresses and send mail, and the user would have one more password.
- An access or refresh token of Apple's or Google's. They open the user's data at the provider, and would have to be kept safe. A sign-in needs none of that data.
- Recording the account first, and linking the phone in a second step. A sign-in is one request, and nothing has to happen between the two; one that is cut off there would leave a record without a phone.
- Storing the person's ID as a hash. Every app with Google's sign-in has a list of such IDs, and could hash those and compare. With a key the hash would need one more secret, and whoever loses that loses every account.
- A library for tokens. What the API needs is one algorithm and a few values, and Web Crypto has that algorithm on Node and on Workers.

## Decision

- An account is a provider, Apple or Google, and the ID that the provider has for a person. The API stores these two as they are, the phone the account is linked to, and the time of the last sign-in. It stores no e-mail address and no name, because nothing uses them, and it keeps no token once it has checked it, because nothing reads one afterwards. The record lasts until that phone signs out or signs in to another account. What a token says reaches neither the API's log nor the text of an error.
- An account is linked to one phone at most, and a phone to one account at most. The database holds to both by itself.
- The API believes a sign-in only from an ID token, sent in a signed request. Its `nonce` is the SHA-256 of a label, the phone's device ID, its signing key, its box key and the time at which the phone began. So the token counts for the phone that asked for it and for no other. It binds the box key too, for which the API has no use of its own: whoever is shown the token and these values can check the tie between the person and both keys without having to believe the API. The provider can read nothing out of the hash, since the device ID and the keys are random. `packages/domain` holds the plain function that builds the bytes of the hash, and both sides use it, which adds it to what ADR-0007 lets the API import, as ADR-0015 did for the bytes of a signed request.
- The start is in the hash because of tokens that are given out later: the time of issue has to be within a day of it, so a token whose `nonce` is older than that is refused, however new the token is. How long a token is good is a question of its own, answered by the token's `exp` and the API's time.
- The time of a sign-in is the token's time of issue, not a clock of ours. It never goes back while the record is there: of two good sign-ins on one phone with no sign-out between them, the one with the later time of issue counts, whichever arrives first. A token tells its time in whole seconds, so of two within one second the one that arrives last counts.
- The API checks the token itself, with the provider's public keys, which it gets from the provider's own address over TLS and keeps in memory for ten minutes. While they cannot be had, a token with nothing wrong in its own words is put off, not called false. Each running copy of the API asks a provider at most once a minute, so that made-up key IDs cannot make it flood the provider. What it has begun to ask does not end with the request that caused it: others wait for the same answer.
- The app's IDs at the providers are in the code. While the app has none at a provider, as now at Google, every sign-in there is refused; the Node entry file, which is not deployed, can be given some for the tests. A variable would let a mistake in the configuration accept the tokens of another app.
- The API gives a phone no login token of its own. A phone that is linked goes on signing its requests as before.
- A second phone is refused while the account is linked to another one, and is told that this is the reason, which only somebody with a valid token of that account learns. Moving the account would leave the first phone in its shared ledgers with nobody told, and what should happen there is a decision of its own.
- Signing out deletes the record, because what it says is over, and touches nothing else: the phone's places in its shared ledgers do not depend on it.

## Consequences

- Nobody has to sign in, and a phone that is linked to no account goes on as before.
- What binds a sign-in to a phone is fixed for good. Its label carries a version, so another form is a new label beside the old one.
- As long as a second phone is refused, whoever loses the phone, or deletes the app without signing out, cannot sign in on another one: the account stays with the phone that is gone.
- Whoever reads the database sees which device ID belongs to which Apple or Google ID. Apple's IDs are different for every developer. Google's are the same for every app, so there the row says who somebody is to whoever can look the ID up.
- A provider that cannot be reached stops new sign-ins, at the latest once the kept keys are ten minutes old, and nothing else.
- A sign-in whose token was signed with a key that the provider has just begun to use can be put off for up to a minute.
