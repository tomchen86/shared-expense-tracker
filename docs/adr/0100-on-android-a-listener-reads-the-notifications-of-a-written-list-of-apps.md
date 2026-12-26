# ADR-0100: On Android a listener reads the notifications of a written list of apps

- Date: 2026-12-25
- Status: Accepted

## Context

On iOS a payment's notification reaches the app through a shortcut that the user has set up, and the user chooses there which apps it is about (ADR-0097). Android has no such shortcut. It has the notification listener: a service of the app to which the system hands the notifications of every other app, also while the app is closed, once the user has allowed that in Android's settings (#504). The app's manifest can decline whole kinds of notifications, such as conversations, but it cannot ask for those of certain apps alone. So what the app reads of them is the app's own promise, and has to hold before anything is written.

A trial on an emulator with Android 17 showed:

- A listener that connects can ask for everything that still stands among the notifications, also what was posted before the access was given, and also the ongoing ones that its manifest declines.
- Android posts summaries of its own once an app has several notifications.
- The app cannot learn another app's name unless its manifest says that it wants to see that app.
- After a restart of the phone Android starts the listener again, also when the app had asked to let it go. Without one it does not until the app asks for the listener; that the user takes the access away and gives it again does not bring it back.
- What was posted while the listener was let go is handed over once it is back.

Not tried there: Android keeps the access for one listener, by the name of the app's package and of the listener's class, so under another name it has none.

Other ways considered:

- Every app's notifications, with a filter over their words. Chats and mails with an amount in them would be stored, and nothing could tell a user plainly what is read.
- A list that the user puts together, or one from a server. The first is a page of settings before anything works. With the second the app could read another app from one day to the next without a new version, and the phone would have to ask a server for something that needs none (ADR-0015).
- An accessibility service, which reads the screen, or reading SMS. Both reach far more than payments, and Google Play has strict rules of its own for each.
- The banks' own interfaces. Each needs a contract or a licence, and a server that holds the user's access to the bank.

## Decision

- The listener is in Kotlin, in the local module that has the action, `modules/payment-notifications`. It writes the same kind of file into a folder of the module's own, and the same TypeScript stores it (ADR-0097). The file has one text more, the longer one of an expanded notification.
- It reads only the apps on a written list of package names, which is one file in that module. No other app's notification is looked at beyond the package that posted it. The manifest needs the same names a second time, so that the app may see which of them are on the phone, and an acceptance test compares the two.
- Kotlin decides whether a notification is recorded, in this order: its app is on the list, the recording switch is on, it is no conversation, ongoing notification or summary, one of its texts holds an amount, and it is no second notice of one that was recorded. All of that has to hold before a file is written. What a text means is decided in TypeScript, also that a refund is no payment: a refund is no secret as a sign-in code is, and there the words stand once, where tests see them.
- The recording switch is in the module on Android too (ADR-0098). Its answer is null on a phone that cannot give an app the access. While it is off, the module also asks Android to let the listener go. When it is turned on, the module asks for the listener and keeps the moment, because nothing that was posted before may be recorded. The access is Android's: the app keeps no copy, asks for it anew each time that it is opened or comes to the foreground, and has the listener connected then (LEDGER-762.1). Android promises no connection, so the module also says whether there is one (LEDGER-764.1): the access alone would let the app say that it records when it does not.
- A PR that adds or changes the module's Kotlin builds the Android app with it once and says so under Verification, as ADR-0059 asks of the build for the iOS simulator, which compiles no Kotlin. A PR that changes only Kotlin needs no build for iOS.
- The app asks the user first, in an alert of its own, and only then opens Android's page for the access (SHELL-131.1). Google Play's rules on user data ask for that.

This replaces two sentences of ADR-0097, that there is nothing on Android and that Swift alone decides, and in ADR-0098 what the null of the switch says. For what Kotlin decides, it replaces ADR-0059's rule that a module decides nothing that a requirement states, and for a change of Kotlin alone, its rule on the build.

## Consequences

- A payment that only an app outside the list tells of is missed, and only the recording screen tells the user, by naming the apps that it reads. An app is added with a new version of this app.
- What no app tells of is missed too. Wallets do not show a notification for every payment.
- Whoever has the phone's bank app and a wallet gets two notifications for one payment, which are two recorded payments and one payment in the list (LEDGER-714.2).
- Android warns the user, in its own words, that the app can read all notifications. The list cannot be seen there.
- The class of the listener can never be renamed or moved, or the users who have given the access record nothing from then on.
- Google Play's form on the data that an app handles, and the privacy policy, have to name this reading before a release.
- Before a merge nothing runs the Kotlin. Acceptance tests compare its names, its pattern and its numbers with those of TypeScript, as they do for the Swift. The rest is checked by hand (LEDGER-752.1 to LEDGER-758.1, LEDGER-761.1, LEDGER-762.1, LEDGER-764.1).
