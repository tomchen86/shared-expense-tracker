# ADR-0102: An iPhone signs in with Apple through the system's sheet, and notes the sign-in before it sends it

- Date: 2026-12-31
- Status: Accepted

## Context

The API can link a person's Apple account to a phone, and believes only an ID token whose `nonce` binds the phone's device ID, its two public keys and the time at which the phone began (ADR-0101). The app needs a way to get that token on an iPhone, and has to know afterwards whether it is signed in (#568).

What has to hold:

- The token's time of issue is Apple's, and has to be within a day of the start. A phone's clock can be off by more than that.
- The answer to a request can be lost, and the app can end at any moment. The API can tell a phone the provider and the time of its last sign-in (ACCOUNTS-26.1), and never whose account it is.
- The database travels: in an export file, in a move and in the system's backup of the phone (ADR-0020, ADR-0051). A sign-in belongs to one phone.
- Nobody has to sign in, and a phone that nobody signs in on goes on as before.

A trial app of our own, which asks Apple the way `expo-apple-authentication` 58 does, got on an iPhone with iOS 27.2.1 a token that carried the `nonce` as it was given, and neither a name nor an e-mail address, because neither was asked for. A second sign-in gave a new token with the same ID. Closing the sheet gives an error of its own. On a simulator with iOS 27.2 and no Apple Account, iOS shows a message of its own, and then gives the app an error that says only that the reason is unknown.

Other ways considered:

- Signing in on Apple's page in the browser, which is how a system without such a sheet does it. It would be one way for every phone, but Apple sends its answer to an address of ours then, and the API would need a route and a way back into the app for what iOS has built in.
- Asking Apple for the name, to fill in the user's own. Apple gives it at the first sign-in only, the app has a name field already, and what the app does not have it cannot lose.
- A row in the database. Exports, moves and backups would carry it to phones that are not signed in, and each of them would need an exception.
- Noting the sign-in only once the API has answered. When the answer is lost, the account is linked and the phone does not know: a later answer of the API names a time that the phone cannot compare with anything.
- Keeping the token, to send it again after the app was closed. It is good for a day, says who somebody is, and a new one is one tap away.
- Going to Apple first and to the API once, with the token. It is one request less. But the start would come from a clock that may be wrong, and a phone without a connection would find that out only after the user has confirmed the sign-in.

## Decision

- On an iPhone the app uses the sheet and the button that iOS itself has for Sign in with Apple, through `expo-apple-authentication`. One file of `apps/mobile/src/accounts/` is the only code that names the package, and tests stand in for that file, as for the app's own modules (ADR-0059). It hands back a token, or that the user closed the sheet, or that it failed. The permission that iOS wants for it comes from the app's Expo configuration.
- The app asks Apple for neither the name nor the e-mail address, and hands over the sign-in nonce and nothing else.
- A sign-in begins with the question which account the phone is linked to. As any first request it registers the phone and corrects its clock (ADR-0015, ADR-0022). It also shows a missing connection before Apple's sheet does, and finds an earlier sign-in whose answer was lost. Only then does the phone take the start, in corrected time, and compute the nonce from it and from its own keys.
- A phone whose authorization has lapsed gets a new device identity first, the way it does for a request to join (ADR-0047): one occasion more than that decision names. The sign-in is something the user asks for, and without an identity there is nothing to link the account to.
- The phone reads the token before it sends it, for the ID, the time of issue and the `nonce` only, and does not check the signature, which is the API's part.
- The phone notes the sign-in before it sends it: the provider, the ID that the provider has for the person, the time of issue, and that the API has not taken it yet. The note lies in the system's secure store beside the seed, under the device ID and with the same protection, so it stays on the phone and belongs to one device identity. The phone counts as signed in once the API has taken the noted sign-in, by its 200 or by an answer that names the same provider and time.
- The phone keeps neither the token nor the authorization code that Apple hands over with it. A token that the API could not take now, or whose answer was lost, stays in memory while the page is open, so that the user need not go through the sheet twice.
- Signing out asks the API first and deletes the note once it has confirmed.
- One sign-in, sign-out or question runs at a time in the whole app, so on the phone none undoes what another has just settled.

## Consequences

- The app asks nobody to sign in. A phone contacts the API for this only when its user signs in or out, or opens the account page on a phone that has noted a sign-in.
- An export file, an import and a move need no exception: a phone is signed in where its note is, and not where its data is.
- After an import of another phone's file, or on a phone restored from a backup, the app shows that nobody is signed in, while the API still has the account linked to the device ID from before. Signing in there is then refused, as on any second phone, until the old phone signs out or the account can be moved (ADR-0101).
- The app cannot tell an iPhone without an Apple Account from another failure of the sheet, so it says the same for both.
- What the sheet does is checked by hand on a real iPhone. Before a merge nothing runs it.
- The note holds the ID that Apple has for the person, which is different for every developer. No screen shows it. It is kept because the API never tells a phone whose account it is linked to, and a phone that is to show that to another needs the ID.
- Another provider brings another file like the one for Apple. The note, the order of a sign-in and signing out are the same for it.
