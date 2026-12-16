# ADR-0067: A category's chosen icon is an emoji, synced as a unit that may be missing and written in an event of its own

- Date: 2026-12-12
- Status: Accepted

## Context

A category's emoji on an expense's card is worked out from the category's name on each phone, stored nowhere and synced nowhere (#295, #303, CATEGORIES-63). The owner decided on 2026-12-12 (#296) that the category form gets an icon choice like the list icons of iOS Reminders, and that a category whose icon was never chosen keeps the emoji its name gives. On 2026-12-09 the owner decided that a card shows an emoji, not a symbol on a tile (#303), and that what a user chooses later is an emoji.

What exists:

- A category is a record of three units: name, color and archived (ADR-0016). An expense's category unit carries the category's ID with its name and color at that save. Each space has its own categories (ADR-0011).
- Format version 1 changes only by a new ADR until a release tag holds it (ADR-0058, ADR-0061, ADR-0066). No release tag exists. A build from before such a change refuses an event that holds what it does not know for its structure, moves its cursor past it and does not get it back, and nobody is told (ADR-0058). It cannot take in a snapshot that holds it either.
- An event that changes a record holds only the units that changed (ADR-0016), so a rename writes the name alone.
- The export file is a copy of the phone's database (ADR-0020), and an import takes the phone's sync state back to the export (ADR-0025). A file with migrations the app does not have is refused as newer; an older one is upgraded on a copy (BACKUP-17.1, BACKUP-18.1).
- The API holds only encrypted events and reads nothing of a category (ADR-0015, ADR-0021).
- Builds from main run on the owner's two phones, which hold real data, and the two can run different builds for a while.

What the issue leaves open: which icons, what is stored, what a phone does with a value it does not know, whether a choice can be undone, and Uncategorized.

Also considered:

- Storing a code for each icon, as #296's text proposes, with a table from code to emoji in the app. That was written for symbols, which have a different name on each platform. An emoji is the same characters on both, so the characters are the code, and a later version can offer more of them, or any emoji, with no table to extend and no second kind of value.
- Offering any emoji, typed on the emoji keyboard, as Reminders also does. React Native cannot ask for that keyboard, so it takes native code on both platforms; what counts as one emoji would have to be judged; and a phone cannot tell whether its system font can draw an emoji another phone sent. The format decided here already allows it, so it stays possible without another format change.
- Making the format accept only the icons the app offers. Every icon added later would then be a change to the format, and after the first release a new format version (ADR-0016), which stops every phone that has not updated.
- Drawing whatever text the unit holds. A phone would then show an empty box for an emoji newer than its system font, or a word, when another client wrote one.
- A new format version. The owner decided against one for ADR-0058's changes, for reasons that hold here too: every build from main before it would stop and ask for an update, and version 1's rules would stay in the code for good for ledgers that exist only on development builds and staging.
- The icon inside the expense's category unit, beside the name and color at that save. Every expense event from a phone with this change would then be refused by a build from before it, and a card shows the category's emoji as it is now, as it shows the category's name and color as they are now (LEDGER-33.5).
- The icon in the category's first event, as an expense's store is in its first event (ADR-0058). A build from before this would refuse that whole event, so a new category with an icon would never appear on it, its expenses would show Uncategorized there (ADR-0016), and updating the app would not bring it back. Likewise a rename saved together with a new icon would be lost on that phone.
- No way back to the emoji the name gives. The format would need no "none" value, but a user who tried one icon could never have the name decide again.

## Decision

What a user chooses:

- The app offers 40 emoji (CATEGORIES-64.1): the 16 that names already give (CATEGORIES-63) and 24 more for common kinds of spending. Each is in Unicode 9.0 or earlier; the app already shows one of that version (U+1F6D2).
- A category has a chosen icon or none. With none, its emoji is the one its name gives, as before. The form's "Automatic icon" stands for none, so a choice can be undone (CATEGORIES-66.1, CATEGORIES-68.2). Every category that exists when this arrives has none.
- Uncategorized cannot be edited (CATEGORIES-14.2), so no form gives it an icon. An imported export file can hold one for it (BACKUP-57.1); it shows the emoji of its name whatever the local data holds for it (CATEGORIES-64.1).
- The icon follows the category as it is now, like the name and color on a card. An expense does not keep the icon its category had when the expense was saved.

Format version 1:

- A category takes a fourth unit, its icon (SYNC-6.2, SYNC-469.1). Its value is a text that is not empty and holds no control character and no unpaired surrogate, the characters ADR-0066 refuses in a typed text and for the same reasons, or null, which means no chosen icon. The format does not ask that the text be one of the 40, sets no length for it, and does not trim it.
- The unit can be missing for good: a category without it has no chosen icon. This narrows two sentences of ADR-0016 for a category, as ADR-0058 narrowed them for an expense: the units a first event must hold, and the units a phone must have before the category appears, are the other three (SYNC-16.3).
- It merges whole and by itself, the later stamp winning, in events and in snapshots alike. Null is a value with a stamp, so undoing a choice can beat an earlier choice. At equal stamps a text beats null, and two texts compare as strings do (SYNC-470.1, SYNC-471.1). It merges silently, as a name does.
- Nothing else changes: the other record kinds, the expense's category unit, stamps and bases, tombstones, the 65,536-byte limit (ADR-0021), the snapshot's shape and the version it names (ADR-0028). Every value version 1 allowed before, it still allows; ledgers, snapshots and export files written before this are read as they are.
- This row takes the place of the category's row in ADR-0016's table:

  | Record | Units | Stays on each phone |
  |---|---|---|
  | Category | name; color; archived; icon: the chosen emoji or none, when the category has the unit | `position` |

What a phone writes:

- The icon is written in an event of its own, which holds that unit and nothing else, after the event that the same save writes for the name, color or archived unit, if any (SYNC-472.3). A new category's first event holds its three units as before, and the icon follows in a second event. The format allows a first event that holds the icon, and a phone applies one; this app writes none.
- A save writes the icon only when the icon selected in the form differs from the one the category had when the form opened, and bases it on the stamp the icon unit had then, as Edit Expense does for each unit (SYNC-23.5). So a rename or a recolor that leaves the icon buttons alone never writes it, also when another phone's icon arrived while the form was open, and that icon stays. A category whose icon was never chosen has no icon unit, not a null one.
- A group's first Invite gives the icon unit to each category that has a chosen icon, with the stamp the category gets there, so the first snapshot carries it (SYNC-473.1).

What a phone does with what it receives:

- It stores the merged icon with the category, a text it does not offer included, and its snapshots and export files carry it (SYNC-474.2, BACKUP-57.1).
- It shows a chosen icon only when it is one of the 40 it offers; otherwise it shows the emoji the name gives, and its form marks no icon as selected (CATEGORIES-65.1, CATEGORIES-67.1). A phone that later offers that emoji shows it without receiving anything again.
- It never applies an event to a group's Uncategorized (SYNC-39.1), which covers the icon.

The phone's database, export and import:

- One migration, appended (ADR-0006), adds the icon to a category's row, empty for every category the phone holds. Nothing has to be brought in line when this build first runs: no build before it kept an icon unit.
- The export file carries the icon with the category and with the sync state (ADR-0020, ADR-0025). An import refuses a file whose icon the format would refuse (BACKUP-56.1), and takes one the app does not offer.

The API:

- Nothing changes: no route, no body, no limit, no column, no migration. It still reads no format version and sees no more of an event than before (ADR-0015).

What a build from main from before this does:

- An event that holds the icon unit: it refuses the event for its structure, moves its cursor past it, and does not get it back. Because that event holds nothing else, the phone loses only the icon: the category, and every rename, recolor and archive of it, arrive in events it knows. After the phone is updated, it has no icon for that category until someone chooses one again, and it shows the emoji the name gives meanwhile. A first event that holds the icon, which only another client writes, it refuses whole.
- A rename, recolor or archive made on it: its event holds only the units it changed, so on every phone the icon keeps its value and its stamp (SYNC-470.1). It has no icon to wipe.
- A snapshot that holds an icon unit: it refuses the unit as one a category does not have (SYNC-98.7, by the three units SYNC-6.1 gave a category) and reports the snapshot as one it cannot use (SYNC-123.1). It does not show the line that asks for an update, which it shows only for a format version it does not know (SYNC-169.1). So a phone on that build that joins such a ledger, or has fallen behind the events the API still holds, gets nothing more of that ledger until it is updated, and nothing tells its user to update.
- Which snapshots hold the unit: every snapshot of a ledger from the first choice of an icon on. Undoing a choice does not take the unit out: it writes null with a stamp (SYNC-470.1), and the unit stays in every later snapshot. Only a ledger in which nobody has ever chosen an icon has no such unit, and its snapshots are as before.
- A snapshot it makes: it holds no icon, since the phone refused those events. A phone that starts from that snapshot has no icon for those categories until someone chooses again.
- An export file from a phone with this change: it has one more migration than the build knows, so the build refuses it as exported by a newer version (BACKUP-17.1), whether or not any icon was chosen. An export file from before this imports on a phone with this change after the upgrade, and every category in it has no chosen icon (BACKUP-18.1). A move to a new phone carries the same file (ADR-0048), so it goes from a build from before this to one with it, and not the other way.
- So every phone of a ledger takes a build with this change before anyone in it chooses an icon. Where that is not done, a phone that keeps receiving events misses icons, never a category, an expense or a name; a phone that needs a snapshot after the first choice misses the whole ledger from then on, until it is updated.

A later version that offers more icons, or any emoji:

- It changes neither the format nor the phone's database. A phone with this change stores what it receives, shows the emoji the name gives, and shows the icon once it is updated.
- It may not change what an icon means for a value this version already shows.

What this narrows or extends in earlier decisions, none of which is replaced as a whole:

- ADR-0016: the category's row of the table of units; "its first event holds every unit" and "once a phone has all its units", which for a category mean every unit but the icon; and "phones that have applied the same events show the same result", which for an icon holds between phones that offer the same icons.
- ADR-0028: a snapshot can hold the new unit. Its format and the event version it names stay 1.
- ADR-0058: version 1 takes one more change the same way, with what a build from before does written above. Unlike an expense's store, the unit is never in a first event this app writes.
- ADR-0066: the characters it refuses in a typed text are refused in an icon too, by the icon's own rule.

## Consequences

- An icon is one more unit with one more stamp on each category that has one. A snapshot and an export file grow by that much.
- Two phones on different builds can show different emoji for one category, with nobody told: a phone that does not offer an icon shows the emoji of the name. That ends when both offer it.
- An icon chosen while one phone of the ledger still ran a build from before this is missing on that phone for good, and on every phone that later starts from a snapshot it made, until someone chooses it again.
- Once anyone has chosen an icon in a ledger, a phone on a build from before this that joins it, or that has fallen behind the events the API still holds, cannot use its snapshots, and so gets nothing more of that ledger until it is updated. Going back to Automatic does not undo this, because null stays in the snapshots as a unit. That phone shows that the snapshot cannot be used, not that the app needs an update.
- Adding a category with an icon writes two events and takes two stamps. Between them a phone can show the category with the emoji of its name, when the two events arrive in different pages.
- When two members choose different icons for one category at the same time, the later one stays and nobody is told, as with two names.
- Another client can write any text as an icon. Every phone stores and relays it and shows the emoji of the name.
- The 40 emoji are not part of the format. Changing the list, or its order in the form, needs no ADR; removing one makes categories that chose it show the emoji of their name while keeping the choice.
- After the first release, a new unit, or a rule about the icon's text that is narrower or wider than this one, takes a new format version (ADR-0016).
- The rules and the merge decided here are offline sync, and get branch coverage thresholds as they are added (`AGENTS.md` rule 8).
