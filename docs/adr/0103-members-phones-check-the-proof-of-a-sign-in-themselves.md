# ADR-0103: Members' phones check the proof of a sign-in themselves

- Date: 2026-12-31
- Status: Accepted

## Context

A place in a shared ledger belongs to a phone. A person with a new phone gets theirs back through an invite and the approval of another member (ADR-0047), or from the old phone while both are in hand (ADR-0048). Whoever approves sees a name, and nothing that shows who is asking (ADR-0015).

Since ADR-0101 a person can sign in with Apple or Google, and the API knows which phone an account is linked to. If the word of the API were enough for the members' phones, the server could name any phone to them, and they would give it the ledger's key. ADR-0015 rules that out. So the members' phones have to be able to tell by themselves that a sign-in on a new phone was made by the person who has a certain place in the group (#570).

What is there already:

- The provider signs a token for each sign-in, and its `nonce` ties it to the phone's device ID, to both of its public keys and to the time at which the phone began (ADR-0101). Whoever is shown the token and these values can check that tie.
- The keys that the providers sign with are public, at an address that anybody can ask.
- Who is in a group, and which phone stands for whom, the phones know from encrypted events and snapshots, which the API can neither read nor write, and which every phone merges in the same way (ADR-0015, ADR-0016).
- Which account a member has, that member's phone and the API know, and the phones of the other members do not.
- People open the app now and then. A token is good for a day at most, and the phone that is to check it may be opened days later.

Other ways considered:

- Having the API check the token and sign what it found. It would still be the word of the API.
- The ID that the provider has for the person, as it is, in the member's record. Every member would keep it for good, and Google's is the same for every app.
- A random value in place of the group's ID in the code. Every phone that compares codes needs that value, so it would be one more thing to sync, and hide nothing more from the members.
- Proving that the token has the right ID without showing it. It would keep the ID from the members' phones, and is far more code than all the rest of this decision.
- Writing the code when the user signs in. Without a complete download the phone does not know what the record says by now, nor whether it still stands for the member.
- Taking the account out of the record in the approval that gives a member's place to another phone. That would be one more event for the server to keep back, while the account says by itself which phone wrote it.
- Counting an account of another phone too when it is later than the record in the roster of the phone that is to be replaced. Any member could then write one that lets a phone in, and so could the person who had the place before, with a server that keeps their last event from the phone that approves.
- Refusing a token that has expired. A phone that is opened two days later could never check a sign-in.

## Decision

What a member's record says:

- A member takes a third unit, its account: a code for the account that the person is signed in to, with the time of the sign-in, or null once they have signed out. The unit can be missing for good: such a member is not signed in. It merges whole and by itself, the later stamp winning. No screen shows it.
- The code is the SHA-256 of a label, the provider, the provider's ID for the person and the group's ID. So it is another one in every group, and does not tell who the person is to somebody who does not know the ID already. The label carries a version, and what the code is computed from is fixed for good.
- The time is the token's time of issue, as at the API (ADR-0101). It is the same in all groups of a person, so whoever is in two of them can tell by it that two members are one person.
- This row takes the place of the member's row in ADR-0016's table:

  | Record | Units | Stays on each phone |
  |---|---|---|
  | Member | name; removed; account: a code and the time of the sign-in, or null, when the member has the unit | position, userId (from the roster, ADR-0015) |

Who writes it:

- Only the phone that stands for the member: by the roster or, while that has no record of the phone, as the one that created the group. It writes during a sync, once the download has been read to its end. It compares the unit with its own noted sign-in (ADR-0102) and writes an event that holds nothing else when the two differ, and also when they are the same but another phone wrote the account, which then does not count (see the check below). A null needs no second writing. So the phone also puts right what another phone has written there, and honest phones come to rest after one event each.
- The other phones take the unit as it is. By itself it lets nobody in.
- The event is no change of the user's: it does not count among the changes that have not been sent, and one that every phone refuses is not listed as a change that was not applied.

The check of a proof. A phone takes a sign-in on a new phone for that of a member only when all of this holds:

1. The provider signed the token, and issued it for this app.
2. The `nonce` is that of the device ID and the keys with which the new phone is to be let in, and of the start it names; and the token was issued within a day of that start.
3. The phone that is to be replaced still stands for a member of the group.
4. That member's record has an account that the phone to be replaced wrote itself, and its code is the one of the token.
5. The token was issued later than the sign-in that the record names.

- Which phone wrote an account is told by the device ID in its stamp. One that another phone wrote does not count, even when it is the right one. It can be that of the person who had the place before, and by an approval a place can go to somebody else (ADR-0047). Or a member can have made it up. The phone that has the place now writes what its own sign-in says at its first complete sync, and until then its member counts as one without an account, unless the account there is one that this phone wrote itself, when it had the place before. When an account was written plays no part, because a phone that created a group can write its own before the roster has a record of it.
- Each phone answers by its own copy of the group, and with keys that it got itself. It believes nothing of this from the API.
- There are three answers: the proof holds, it fails, or the phone cannot tell yet. The last one is given only when nothing speaks against the proof and the provider's key is missing. A phone without a connection must not call a right proof false.
- When a token expires plays no part. That time says how long a provider wants a token to be good for signing in. The question here is whether this person signed in on this phone, and the answer does not change after a day. An old token is stopped by the fifth point instead.
- The start is in the `nonce`, and the day's limit counts from it, because a provider may give out a new token later without a new sign-in, with a new time of issue and the old `nonce`. Without the limit such a token would pass for a later sign-in.

The provider's keys:

- A phone gets them from Apple's or Google's own address over TLS, never through our API, which could put in keys of its own. The app itself keeps them only in memory, for ten minutes, asks a provider at most once a minute, and gives up after five seconds: the numbers the API has (ADR-0101).
- It asks only when a proof cannot be judged without a key. The request names no group, no member and no proof.

The app's IDs at the providers are in the app's code, and no setting of a build adds one. At Apple it is the ID of the app itself. At Google there is none yet, so a proof with Google fails, though its rules are here. No ID is taken for which the provider sends its result to an address on the web: whoever controls that address could show people a page of their own, and get tokens with a `nonce` of their own choosing. One exception is foreseen, the ID that Apple wants for a sign-in on Android, because Apple has no other way there (#569). It is the weaker one, for that reason.

RS256, the signature that both providers use:

- The check is a few lines of our own in `packages/domain`, with JavaScript's BigInt. They compute what the signature has to contain and compare all of it. They do not read the signature to find the hash in it, which is where such checks have gone wrong before. The key's size and exponent are checked first. No secret key goes in, so it does not matter that BigInt takes different times for different numbers.
- The libraries the app has cannot do it: noble has no RSA, `expo-crypto` checks no signatures, and Hermes has no Web Crypto.
- The package that comes closest, `micro-rsa-dsa-dh` 0.4.1, builds and compares the whole message in the same way, and refuses a signature of another length than the key or not smaller than it. It takes keys of any size up to 16,384 bits, and the exponent 3, and throws for what it takes for no key. So our own checks of the key would stay, and it would bring second copies of two noble packages. Its documentation names no audit.
- What shows that the lines are right are the vectors of Project Wycheproof, a public collection of signatures made to pass checks with known mistakes, and a comparison with Node's own implementation.

What this replaces, narrows or extends in earlier decisions:

- ADR-0015: its sentence that "approval is the only gate" is superseded: a proof of a sign-in is meant to become a second one. What stays is that a server must not be able to swap a public key to get a ledger's key, and the check is built for that.
- ADR-0047: it calls the approval the only gate as well. Taking a place over with an approval stays as it is.
- ADR-0016: the member's row of the table of units; and "its first event holds every unit" and "once a phone has all its units", which for a member mean the name and whether it is removed.
- ADR-0028: a snapshot can hold the new unit. Its format and the event version it names stay 1.
- ADR-0058 and ADR-0067: format version 1 takes one more change in the way they describe. Nothing has been released, and nothing is kept for a build from before this, which refuses an event or a snapshot with the unit.

## Consequences

- Nothing uses the check yet: a phone still gets in only by an approval or from the old phone. What a proof may open, and in which request, is a decision of its own.
- Once something uses it, whoever can sign in to a person's Apple or Google account can take that person's place in their groups. A member who has no account that counts on the phone that checks cannot be replaced this way: one who has never signed in, or who has signed out, once that phone has the event.
- The server cannot make a proof, change one, or tie one to other keys. It can keep events from a phone, so that the phone goes by an older state of the group: a sign-in that has been followed by a later one, or by a sign-out, passes there, and so does that of a person who has left or been removed since, or whose place has gone to somebody else. It still takes a real sign-in of that person on the very phone that is to be let in.
- The server can also name the phone that is to be replaced; an honest one names the phone that the account is linked to. When a member's place has gone to another person, the account of the one before does not count for the new phone, however late it arrives.
- A phone takes no event whose stamp names another phone than the one that uploaded it (ADR-0015, SYNC-65.1), so what a member writes into the record of another in an event lets nobody in by itself. A server that works with somebody who has or had the group's key can get around that, because who uploaded an event is the server's word.
- In a snapshot nobody can compare a stamp with who wrote it (ADR-0028, ADR-0069). A member who makes one for a phone that joins, or for one that has been away for too long, can put an account into it in the name of the phone that is to be replaced. It counts on the phone that takes that snapshot in, and on those that get theirs from it, until the phone that it names writes its account again with a later stamp, which a lost phone never does. Phones that go by the events are not deceived.
- An export file has such stamps too, and an import looks only at their form and at whether they are too far ahead. An account that somebody has put into a file counts on the phone that imports it, when the file is one of that very phone: from another phone's file the shared ledgers become read-only copies, and no proof holds in those. Only the phone's user can pick a file.
- None of this gives a member a power that they do not have already: any member can approve a phone of their own in somebody's place (ADR-0047).
- A member can keep a right proof from holding: what they write over an account is not what the replaced phone wrote. That phone puts it right at its next sync, unless somebody has also written a later roster record of another phone for its member; then it writes no more (SYNC-589.1). Nor does it write when the member who made the snapshot that it started from has put the right account there in this phone's name: it takes that for its own writing, while the others do not have it. Nor can it write when what came with a snapshot or an export file names a device ID so long that the event based on it would be too large (SYNC-593.1): until another phone writes that account again, the member has none that counts on the phones that have this one, and no other phone learns of a sign-in or a sign-out. When the phone is lost, nothing puts it right, and the right proof fails for good. What is left then is an invite and an approval.
- The account of somebody who has left stays in their record, and so in later snapshots and export files.
- The phones that check a proof see the provider's ID for the person. Apple's is different for every developer. Google's is the same for every app, so there a member who looks at the token can tell who the person is elsewhere. A member who knows such an ID already can also compute the code and compare it. No screen shows either.
- Apple and Google can see that a phone at some address on the network asked for their keys, as with anybody who checks their tokens.
- A provider changes its keys from time to time. A proof whose key is no longer listed cannot be confirmed any more, and the person signs in again.
- The ten minutes are the app's own. The phone's `fetch` takes no `cache` option, so the system can answer from its HTTP cache for as long as the provider allows: not at all at Apple (`no-store`), some hours at Google. A key that Google withdraws can go on counting on a phone for that long.
- After a takeover or a move, and after a handover by a proof once there is one, the member has no account that counts until the new phone's first complete sync, even when the same person is signed in on it. That sync writes the phone's own sign-in. A phone on which nobody has signed in writes null where the record has an account, and the member is signed in again only once the user signs in there. Until then the way back is an invite. A phone that gets back a place it had can find an account of its own there: that one counts at once, and until that sync also when its user has signed out meanwhile.
- A sign-in or a sign-out writes one small event in each shared ledger in which the phone stands for a member.
- The rules of the unit and of its merge are offline sync, and the check is security: both get branch coverage thresholds as they are added (`AGENTS.md` rule 8).
- After the first release, a change to the unit takes a new format version (ADR-0016).
