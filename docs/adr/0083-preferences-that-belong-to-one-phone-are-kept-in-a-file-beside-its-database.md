# ADR-0083: Preferences that belong to one phone are kept in a file beside its database

- Date: 2026-12-22
- Status: Accepted; parts are superseded by ADR-0098

## Context

The menus of a list's period can offer two more periods, Fortnight and Quarter. Settings has a switch for each and, for Fortnight, the Payday its fortnights are counted from (SHELL-88.1). SHELL-89.1 has these preferences belong to the phone alone: Export leaves them out, and Replace leaves the receiving phone's as they are.

The database cannot do that by itself. ADR-0006 keeps all the phone's data in one SQLite database, settings included. The export file is a copy of that whole database, and an import replaces the rows of every table with the file's (ADR-0020). So whatever is in the database travels in an export and is replaced by an import. Moving to a new phone sends the same file (ADR-0051).

Also considered:

- A table in the database that export and import skip. Export copies the database in one step and import finds the tables by reading the schema, so that neither names a table (ADR-0020). The one thing an import keeps of the phone's own is about its sync clock (ADR-0025). A table to skip would put its name into both, the export would have to delete its rows from the copy, and every later version of the app would have to know the exception to read the file.
- `expo-secure-store`, which is outside the database already. It is for secrets (ADR-0002, ADR-0015), and these are none.

## Decision

- The two switches and Payday are kept in a small JSON file of their own, beside the database file and named after it: `<database file>.periods.json`. They are not in the database.
- A module in `apps/mobile/src/storage/` finds, reads and writes the file as text. What the text means is up to the capability whose preferences they are, here the shell.
- This replaces two statements for these preferences only: ADR-0006's that the app keeps all its data in one SQLite database and that settings live in it, and ADR-0020's that one module beside the one that opens the database reaches the phone's files. There are now two such modules, both in `storage/`, which is still the only place that reaches them. The rest of both ADRs stands.
- A setting goes into such a file only when a requirement says that it belongs to the phone alone, so that an export leaves it out and an import leaves it as it is. Every other setting stays in the database and travels with the data, as the name, the appearance, the chart type and each list's order and filters do. Bookkeeping data and secrets never go into such a file.

## Consequences

- Export, import and the move to a new phone need no change and no exception. The export file's format stays what ADR-0020 says.
- A phone the user moves to starts with both periods off, or keeps what it had.
- A missing file means that nothing was ever changed: both switches are off and there is no Payday. A file that cannot be read, or that does not hold both switches and, where Fortnight is on, a valid Payday, means the same, without a message, and the next change writes over it. That loses three choices the user can make again, and no expense.
- The file has no migrations. A later version that changes its form reads the older one itself, or those choices are lost as above.
- The file is not part of any transaction. A change to it and a change to the database cannot succeed or fail together, so nothing in the database may depend on it. A list keeps the first day of the fortnight it shows and not a reference to Payday, so changing Payday leaves it where it is.
- A write that fails is told to the user, and the screens go on with the preferences as they were. One cut short can leave a malformed file, which the next start reads as above.
- The file is read once the database is open, and the app does not wait for it.
- Clearing the app's data, or deleting the app, removes the file with the database. A development build that starts over because a migration changed (ADR-0006) empties the database only, so the file stays.
- The preferences are as readable as the database beside them to whoever holds the unlocked phone.
