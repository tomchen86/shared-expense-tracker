# ADR-0091: A personal expense's items are stored beside it, not as a split

- Date: 2026-12-24
- Status: Accepted

## Context

A scan reads the items of a receipt, and the money off all of them (LEDGER-615.2). They were kept only by a group expense that is split By item, so those of a receipt that is not shared were read and then lost. The owner decided on 2026-12-23 that a personal expense keeps them: the names, the amounts and the discount.

What exists:

- A stored split belongs to a group expense. A personal expense has none: it has one payment and one share, both the whole amount (LEDGER-21.2).
- By item's rows hang on the row of their split. Every reader of a split, on the form, on the details, in the events and in the import, takes such a row for a way in which people share an amount, and refuses or disables what does not add up (LEDGER-302.3, LEDGER-614.1, BACKUP-44.4).
- Nobody's share depends on a personal expense's items, so they need not come to its amount (LEDGER-632.1).
- Nothing of a personal expense is synced.
- A table is changed in the migration that creates it, and a development build that ran the migration before then deletes its data; a new migration keeps the data (ADR-0006). No release tag exists.

Also considered:

- The split's own tables, with a way of its own for "no split". Every reader of a split would have to know one that is none, and the rules on what a split's rows come to would need an exception in each. The migration that creates the split's tables would be edited, and each development build would lose its data.
- One table of items for both, hanging on the expense. The items of a split would lose the key that ties them to it, and every place that writes, reads or checks them would change, for rows that the two kinds of expense never share.
- The items as one text on the expense, such as JSON. The database could not check a row, and the import would need a reader of its own for them.

## Decision

- A personal expense's items are in a table of their own, `personal_expense_items`: the expense, the place in the form's order from 1, the name or none, and the amount. The discount is in another, `personal_expense_discounts`, with no row when there is none. Both hang on `expenses` and go with it. One new migration creates them.
- They are the expense's own data and no split. Only a personal expense has them, and it has a discount only together with an item (LEDGER-635.1, BACKUP-113.1).
- When a personal expense becomes a group expense, they are stored with its split if that is By item, and otherwise not at all. Either way none is left in these two tables (LEDGER-637.1).
- Nothing changes in what is synced: neither the events nor the snapshots have a place for a personal expense, and format version 1 stays what it is (ADR-0058, ADR-0090).

## Consequences

- An export file holds the two tables, because it is a copy of the whole database (ADR-0020), and so does the bundle that moves a phone (ADR-0048). An older file gets them, empty, when the import runs the migrations.
- A phone with a development build keeps its data.
- The app writes and reads items in two places, a split's and a personal expense's. The rules on a name and an amount are the same, and are stated once (LEDGER-300.3).
- What a scan was not sure of is not stored, as for a split (LEDGER-617.1), so it cannot be shown after the expense is saved.
- After the first release, a change to these tables takes a migration that keeps their rows (ADR-0006).
