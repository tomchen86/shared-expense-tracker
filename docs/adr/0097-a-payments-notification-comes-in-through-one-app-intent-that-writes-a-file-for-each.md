# ADR-0097: A payment's notification comes in through one App Intent that writes a file for each

- Date: 2026-12-25
- Status: Accepted; parts are superseded by ADR-0098 and ADR-0100

## Context

From iOS 27 on, a Shortcuts automation can run when another app shows a notification, and hand the notification's app, title, subtitle and body to an action. An app offers its actions as App Intents: Swift types that the system reads from the built app. It runs one without showing the app, also while the app is closed or the phone is locked, and starts the app in the background when it needs to. That lets the app record a payment without anything being typed (#500). The same automation also hands over what is no payment, sign-in codes among it.

ADR-0059 puts native code of the app's own into local Expo modules that decide nothing a requirement states, because Jest sees only TypeScript. ADR-0006 keeps all the data in one SQLite database that opens when the app starts. An action that runs before JavaScript does, or without it, fits neither.

A trial on a simulator with iOS 27.2 showed:

- Xcode finds an App Intent that lies in a local module, and Shortcuts lists it as soon as the app is installed, before it is first opened.
- A shortcut finds the action by the app's bundle identifier and the intent's identifier, which is the name of its type. The module can be renamed. When a parameter is renamed, the shortcut goes on without an error and hands over nothing for it.
- With the app closed, `perform` ran about 0.3 seconds after the system had started the app. React Native started as well, opened the database, connected to the API and synced, with nobody looking at the app. Once in four times JavaScript was up before `perform` ran.
- A simulator shows neither a locked phone nor an automation that a real notification starts.

Other ways considered:

- The action writes a row into the app's database. The app has its own copy of SQLite, and Swift would bring the system's: with two copies on one file in one process, closing a file in one drops the locks of the other, which SQLite names as a way to damage a database. What a row may hold would be written in two languages.
- An extension of its own for the action, which would not start React Native: a second target and a folder that the two share, which only a script that writes into the generated project can add. ADR-0059 did not choose that way.
- The action gives the notification to JavaScript and waits for it: a payment is lost whenever React Native does not come up in the time that the system gives.
- Keep every notification and let the app sort them when it opens: sign-in codes would lie on the phone until then.

## Decision

- There is one App Intent, `RecordPaymentNotificationIntent`, in the local module `modules/payment-notifications`, from iOS 27 on and only in the background. Its identifier and its parameters `app`, `title`, `subtitle` and `body`, with their types, are a contract with every shortcut that a user has made or imported, and never change. An acceptance test looks for App Intents in the Swift of every module and fails unless it finds exactly this one.
- The action never opens the database. It writes each notification into a file of its own, whole or not at all, named by the record's ID, in the app's Application Support folder, where the app can read it once the phone was unlocked after it was switched on. Two runs at the same moment write two files. A backup of the phone holds the folder as it holds the database.
- What follows is TypeScript. The module lists the files with their text, deletes one when told to, and tells when the action has written one while the app runs. `apps/mobile/src/ledger/recorded-notifications.ts` is the only file that names it, and says what a file holds. TypeScript stores each file as a row whose key is the record's ID, and deletes the file only once the row is committed. So the app can end between any two steps: a file found again adds no second row.
- Swift decides two things that requirements state, because they must hold before anything is written: what of a text is kept (LEDGER-695.1), and whether that holds an amount (LEDGER-689.1). The limit of a text is one number and the rule for an amount one regular expression, both in `packages/domain`. Swift holds them again as the same number and the same text, and an acceptance test compares them. The expression uses only what JavaScript and the ICU library behind Swift read alike. TypeScript applies both to every file once more, which is where the tests see them.
- A row keeps what came in, not what it means: the amount, the store and the card are worked out when it is read (#501). It also keeps the phone's offset from UTC and the currency of its region as they were when the action ran. The day of a payment and the currency of a bare `$` depend on them, and after a flight or a change of region only that moment knew them. It says which system it came in on and has a column for the longer text of an Android notification, so that Android's side (#504) needs no other table.
- When the system starts the app in the background, everything that a launch does waits until the user first brings the app to the foreground (SYNC-575.1), in one place: where the phone's database is opened.
- The action's words lie in the files that `locales` in `app.json` names. The prebuild makes the app's `Localizable.strings` of them, where iOS looks them up.

This replaces ADR-0006 where it keeps all data in the database, for a record that is not stored yet, and where it opens the database when the app starts, for a start in the background. For the two things that Swift decides, it replaces ADR-0059's rule that a module decides nothing that a requirement states.

## Consequences

- A payment is recorded with the app closed, and becomes part of the data the next time the user opens the app or the app writes an export file.
- What the rule does not take for a payment is gone, and nobody is told. What it takes by mistake lies on the phone like a payment.
- A change to the rule or the limit, or a new currency code, changes the Swift too and needs a new native build. The test that compares them fails until then.
- Before a merge nothing runs the Swift. Of what only Swift does, four checks by hand show that Shortcuts lists the action, that it runs with the phone locked and two runs lose nothing, that it writes nothing without an amount, and that a run that cannot write fails (LEDGER-687.1, LEDGER-688.1, LEDGER-692.1, LEDGER-693.1). None of them shows that a file is there whole or not at all, that the offset and the region's currency in it are the phone's, or that the module tells an app that runs of a new file (`onRecorded`). When that word does not come, the payment is stored the next time the user comes back to the app.
- A file that a version of the app cannot read stays where it is, for a version that can.
- An iPhone before iOS 27 has the module and no action, and Android has neither, so nothing is recorded there.
