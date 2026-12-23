# ADR-0078: A store can carry a short address inside its one unit, left out when it has none

- Date: 2026-12-22
- Status: Accepted

## Context

The Store menu tells two branches of one chain apart by the address under the name (LEDGER-253.6). That address is the whole one, with the postcode, the city and the country, so it takes several lines and the part that differs is hard to find in it (#446). The owner decided on 2026-12-16 that a store chosen from the map also keeps a short address: the one Apple Maps gives on iOS 26 and later, and one built from the place's fields before that. The menu shows it, and it is part of the store's one sync unit.

What exists:

- An expense's store is one unit, merged whole: a name, and maybe an address and a location (ADR-0058). A phone refuses an event whose store holds anything else, for its structure.
- Format version 1 changes only by a new ADR until a release tag holds it (ADR-0058, ADR-0061, ADR-0066, ADR-0067). No release tag exists. Before the first release nothing is kept for the data of older builds (the owner).
- The app keeps a store's address as the one line Apple Maps gives. Only the search has the place's parts, and only while it holds the map's answer.
- Android has no map search (ADR-0059), so the stores with an address that it shows come from an event, a snapshot or an export file.
- Measured on 2026-12-22 with `MKLocalSearch` in Traditional Chinese and in English, on macOS 27.3 and in a simulator with iOS 27.2, which gave the same values for all 53 places searched on both: the short address has the road, the number when the place has one, and the district or city, as "板橋區 新站路28號", "No. 28 Xinzhan Rd, Banqiao District" and "60 Elizabeth St, Melbourne". It usually leaves out the floor, so two branches in one building can have the same one. Every place measured had one; the API says it can be missing.

Also considered:

- An item that is always there, null when the store has no short address, as the address is. Every store in an event, a record, a snapshot or an export file written before this would then break the structure, or need a rule of its own that says what its absence means.
- A unit of its own. A merge could then show one store's short address under another's name, which is what one unit for the store prevents (ADR-0058).
- An event of its own for it, as a category's icon has (ADR-0067), so that a build from before this would miss only the short address. It is a part of the store's value, not a unit, and an event cannot change a part of a value.
- Working it out from the address on each phone, with nothing to store or sync. In Chinese nothing marks where the city ends and the district or the road begins, and the order differs by country, so a phone would guess, and guess wrong.
- Searching the map again when the menu opens. Android cannot, a phone with no network cannot, and it would send the stores' names to Apple each time.
- Storing the road, the number and the locality, and building the text where it shows. iOS 26 gives the text, not only the parts, and each phone would build another text from the same store.
- Counting it as part of what makes two stores the same store. A branch chosen on an iPhone with iOS 26 and on one with an earlier iOS would then be two options of the menu whenever the two texts differ, as would a store chosen before this and after it.
- A new format version: the owner decided against one for ADR-0058's changes, for reasons that hold here too.

## Decision

Format version 1:

- A store can hold a fifth item, its short address: a text that is not empty, held to the same characters as the address, and only beside an address (SYNC-540.1). A store with none does not hold the item, and null is refused, so that "none" is written in one way. A money unit holds its split in the same way (ADR-0058).
- It has no stamp and no merge of its own: the store that is kept keeps the short address it holds, or none (SYNC-541.1). At equal stamps it is compared after the name, the address and the location, so two stores that differ in one of those are settled as before (SYNC-542.1).
- Nothing else changes. Every value version 1 allowed before, it still allows: a store in an event, a record, a snapshot or an export file that does not hold the item is a store with no short address, and nothing is converted.
- This row takes the place of the expense's row in ADR-0058's table:

  | Record | Units | Stays on each phone |
  |---|---|---|
  | Expense | title; date; note; category, with its name and color at that save; money: amount, currency, payments and shares in order, and the split when there is one; whether it is in the trash; store: its name, address and location, and its short address when it has one, or none | `trashOrder` |

On a phone:

- The short address is stored with the expense's store. The migration that gives an expense its store is edited to add it, since no release tag holds that migration (ADR-0006).
- For the menu and the form, two stores that differ only in it are the same store (LEDGER-486.1). For sync they are two values: a phone that receives the other one stores it, so every phone ends with the same store (SYNC-390.4, SYNC-544.1).
- The map's module gives the app the short address on iOS 26 and later, and the number, the road and the locality before that. The app builds the text in JavaScript (LEDGER-484.1), where the acceptance tests can check it (ADR-0059).

What a build from main from before this does:

- It refuses an event whose store holds the item, for its structure, moves its cursor past it, and does not get it back; nobody is told (ADR-0016). An expense's store is in its first event (ADR-0058), so an expense added with such a store never appears on that phone and is missing from its nets. It cannot take in a snapshot that holds one either.
- So every phone of a ledger takes a build with this before anyone in it chooses a store from the map.

What this narrows or extends in earlier decisions, none of which is replaced as a whole:

- ADR-0058: the expense's row of its table, and "It holds a name, and may hold an address and a location", which now also allows a short address beside an address.

## Consequences

- The menu tells branches apart by district, road and number. Branches in one building usually have the same short address, and then show their addresses (LEDGER-481.1).
- An expense whose store was recorded before this has no short address, and choosing the same place again on it does not add one, because that is no change of its store (LEDGER-486.1). The menu shows the short address once the store's most recently edited expense has it.
- A short address is in the language and the order of the phone that chose the store, as the address is.
- The text built before iOS 26 is not Apple's: it never has a floor, and it can differ from Apple's in its order.
- A phone that ran the store's migration before it was edited does not open its data with a build that has this, and a development build deletes it (ADR-0006). The app has nothing that brings such data over.
- After the first release, a change to what the item may hold takes a new format version (ADR-0016).
- The rules and the merge decided here are offline sync, and get branch coverage thresholds as they are added (`AGENTS.md` rule 8).
