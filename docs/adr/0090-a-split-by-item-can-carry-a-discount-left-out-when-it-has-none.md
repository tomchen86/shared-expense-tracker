# ADR-0090: A split By item can carry a discount, left out when it has none

- Date: 2026-12-23
- Status: Accepted

## Context

The items that are read on a receipt go into the split By item (#493). Many receipts also take money off everything that was bought, such as a voucher or a member's percentage. The items then come to more than was paid, and a split whose rows come to more than the amount cannot be saved (LEDGER-302.2). The owner decided on 2026-12-23 that all of this money is one amount, "Discount", which the user can change, and which is taken off in proportion to each person's items.

What exists:

- An expense's money unit can hold how the expense was split: the way, the people, the rows, each of 0 or more, and how the rest is split (ADR-0058). A phone refuses an event whose split holds anything else, for its structure.
- Format version 1 changes only by a new ADR until a release tag holds it (ADR-0058, ADR-0078). No release tag exists. Before the first release nothing is kept for the data of older builds (the owner).
- An amount is split in parts, each of 0 or more, and the odd units are given once for the whole amount (LEDGER-306.1).

Also considered:

- Taking the discount off each item's amount. The form would show amounts that are not on the receipt, the odd units of each item would have to go somewhere, and the user could not change the discount afterwards.
- One more row of the split, below 0. Whom it is for has no answer, because it follows the other rows, and every rule and every screen that reads a row would have to tell it from an item.
- An item that is always there, null when there is no discount. Every split written before this would then break the structure, as ADR-0078 says of a store.
- A unit or an event of its own. A merge could then put one phone's discount beside the other's items, which is what one money unit prevents (ADR-0058).
- A new format version: the owner decided against one for ADR-0058's changes, for reasons that hold here too.

## Decision

Format version 1:

- A split By item can hold a fifth item, its discount: the money off all its rows together, an integer from 1 to 999,999,999,999 (SYNC-565.1). The rows less the discount come to no less than 0 and to no more than the amount (SYNC-8.3). The rest is what they leave of the amount.
- A split with no discount does not hold the item, and null and 0 are refused, so that "none" is written in one way, as for a store's short address (ADR-0078). The other three ways never hold it.
- It has no stamp and no merge of its own: it is a part of the money unit. Two splits are compared by it last, so two that differ in anything else are settled as before (SYNC-388.2).
- Nothing else changes. Every value version 1 allowed before, it still allows, and nothing is converted.
- This row takes the place of the expense's row in ADR-0078's table:

  | Record | Units | Stays on each phone |
  |---|---|---|
  | Expense | title; date; note; category, with its name and color at that save; money: amount, currency, payments and shares in order, and the split when there is one, with its discount when it has one; whether it is in the trash; store: its name, address and location, and its short address when it has one, or none | `trashOrder` |

On a phone:

- What each person gets from the items is lowered in the same proportion, the rest is added, and the odd units are given once, for the whole expense. This is a rule beside LEDGER-306.1 and not a change of it (LEDGER-610.1), so the shares of an expense without a discount stay what they are.
- The discount is stored with the expense's split, in a column that is empty when there is none. The migration that gives an expense its items is edited to add it, since no release tag holds that migration (ADR-0006).

What a build from main from before this does:

- It refuses an event whose split holds the item, for its structure, moves its cursor past it, and does not get it back; nobody is told (ADR-0016). An expense added with a discount never appears on that phone, and one that is given a discount later keeps its old money there, so the nets differ. It cannot take in a snapshot that holds one either.
- So every phone of a ledger takes a build with this before anyone in it enters a discount.

What this narrows or extends in earlier decisions, none of which is replaced as a whole:

- ADR-0058 and ADR-0078: the expense's row of the table.
- ADR-0058: what a split holds, which can now be a discount too; "the rest being the amount less the rows", to which the discount is added back; and "the rows add up to no more than the amount", which now counts the rows less the discount.

## Consequences

- The API sees none of it. The split is in the encrypted content of an event or a snapshot.
- A phone that ran the items' migration before it was edited does not open its data with a build that has this, and a development build deletes it (ADR-0006). The app has nothing that brings such data over.
- Money that is added to everything, such as tax or a tip, has no item of its own. It is in the rest, which the user can split in three ways (LEDGER-293.3).
- After the first release, a change to what a split may hold takes a new format version (ADR-0016).
- The rules, the merge and the arithmetic decided here get branch coverage thresholds as they are added (`AGENTS.md` rule 8).
