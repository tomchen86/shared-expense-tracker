# ADR-0074: Keep the origin of a default category name with its initial version

- Date: 2026-12-17
- Status: Accepted

## Context

Each phone displays the same ledger in its own language (ADR-0073). A default can be renamed to another default's name. A custom category can have exactly the English spelling of a deleted default. A rename back to that spelling gives the same stored text as an untouched default. Neither a category's local creation flag nor its mutable color, icon or name identifies an untouched default on another phone. The reserved category already has its own identity.

## Decision

Keep an association between space, category and original editable template in a separate table. Append its migration at the end of the global list (ADR-0006). Extending the earlier block of category migrations would renumber later migrations. Record the association when creating defaults, in that transaction. The reserved category needs only its reserved identity and matching original name.

Compare a form with its initial display text. Saving a different name ends the association for an unshared category even when the typed name equals the stored English text. In a shared ledger the operation writes a name version in that case too. Changing only appearance, restoring from archive or changing languages leaves the initial name alone. Keep the original name for automatic icons (ADR-0067), merchant matching, uniqueness and saved filter keys. Translate the representative after grouping for Insights. Show both display names for one filter key when needed and distinguish choices that translation would make indistinguishable. Searching the displayed category keeps the result explainable from the card.

On first sharing, bind the association to the initial name stamp. Identify the unchanged editable defaults in a required list of IDs in the encrypted version 1 snapshot, empty when there are none (ADR-0016, ADR-0028). The matching records already supply the name, group context, seeded status and stamp. Check them together before accepting any part of the snapshot. At most one live, complete, seeded record per template can qualify, with the exact original name and all parts of the creation stamp on the name. An archived category is live. Read the list with the records and cursor, including on approval. The relay, ordinary events and event format stay unchanged.

An association belongs to that original version. Apply it only where the corresponding record can be merged, including the space check. Keep it through replay and a provisional rename or deletion so that undoing a refusal can use the received state. Re-evaluate it after merging the remaining events. A winning new name version, even with the same spelling, displays user text. A losing event cannot remove the winning version's evidence. Keep it with a read-only copy and clear it when disposing of that copy. Validate it in exports, including recoverable received state, and replace it with the rest of the database on import and transfer. Localized strings are never written back as translations.

## Consequences

This is level 2 offline sync (ADR-0001). Measure the added sync paths with traced acceptance tests and keep existing coverage thresholds. A sender can assert an origin consistent with its records. The format cannot prove what a user typed on a peer.

Before the first release we can change version 1 in place, as in ADR-0058. There is no release tag. This decision gives no compatibility guarantee for pre-release databases, snapshots, backup files or moves. There is no backfill from spelling or special reader for an earlier build. Use the same build on phones sharing or moving data.

Guessing from the English name would translate user data. A local flag alone would lose the association on joining. Storing translated text would change search keys, matching and data on the other phone. A separately merged event unit would add conflict and undo states even though only initial defaults need evidence. An optional list would make an incomplete snapshot indistinguishable from an intentionally empty list. A new snapshot version and two readers would add upgrade handling without a released peer to support.
