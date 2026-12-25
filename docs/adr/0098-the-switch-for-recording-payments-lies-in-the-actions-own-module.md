# ADR-0098: The switch for recording payments lies in the action's own module

- Date: 2026-12-25
- Status: Accepted; parts are superseded by ADR-0100

## Context

An automation in Shortcuts hands the app the notifications of payments (ADR-0097). The user can turn that recording off in Settings (SHELL-121.1), but the app cannot stop the automation: the action still runs, and has to end without keeping anything (LEDGER-700.1). So the action needs the switch before it writes, while the database is closed, the phone may be locked and no JavaScript runs. The app needs the same switch to show it and to hide the payments that are recorded already (LEDGER-701.1).

The switch belongs to the phone and not to its data, because the shortcut is on that phone: an export leaves it out, and an import or a move leaves it as it is (BACKUP-125.1 to BACKUP-127.1).

Other ways considered:

- The database. The action never opens it (ADR-0097), and an export would carry the switch.
- A file beside the database, as ADR-0083 has it for the periods. Swift would have to know where that file lies and what it means, both of which TypeScript decides there.
- The system's defaults (`UserDefaults`). Setting a value there does not say whether it was saved, so the app could not tell the user when it was not (SHELL-124.1).
- One copy for the app and one for the action. They can differ, and then a payment is kept that the user does not want kept, or one is lost.

## Decision

- The local module `modules/payment-notifications` keeps the switch, in the folder where the action's records lie and with the same file protection, so that the action can read it whenever it can write a record. How it is written there is the module's own business, and it is not one of the records that the module lists.
- `apps/mobile/src/ledger/recorded-notifications.ts`, still the only file that names the module, asks how the switch is and turns it. The answer tells a switch that was never turned from one that was turned off, and is null on a phone without the action. So the module also says which phones have the setting, and no TypeScript asks for the version of iOS.
- The action looks at the switch before anything else. One that was never turned, or that cannot be read, is off. Only the app turns it.
- Hiding the payments is TypeScript, in the one function that gives them to the rest of the app.

For this setting this replaces ADR-0006's rule that settings live in the database, which ADR-0083 replaced for the periods only, and ADR-0083's rule that what is not in its file is in the database. It also replaces ADR-0059's rule that a module decides nothing that a requirement states, which ADR-0097 replaced for two things only: that nothing is kept while the switch is off is the third.

## Consequences

- Export, import and the move to a new phone need no change and no exception. A phone that has the setting and on which it was never turned on hides the payments that an import or a move brings, until the user turns it on.
- A backup that the system makes of the phone holds the switch, as it holds the records and the database.
- No transaction covers the switch and the database, so nothing in the database may depend on it. A payment that is recorded at the moment of turning it off can still be stored. It is hidden like the others.
- Deleting the app removes the switch, and the shortcut stays in Shortcuts. After the app is installed again, the action finds the switch off and keeps nothing until the user turns it on.
- Before a merge nothing runs the Swift. An acceptance test finds the names of the two functions in it; that the action keeps nothing while the switch is off is checked by hand (LEDGER-700.1).
- Android's side (#504) needs a place that its own listener can read, and can answer the same two functions.
