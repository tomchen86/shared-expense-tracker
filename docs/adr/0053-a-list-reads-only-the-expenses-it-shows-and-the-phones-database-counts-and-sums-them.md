# ADR-0053: A list reads only the expenses it shows, and the phone's database counts and sums them

- Date: 2026-12-05
- Status: Accepted

## Context

Until #206, every screen that shows expenses read every expense on the phone and worked out in JavaScript what it showed: the expense list and a group's screen their period, filter, order, search and totals, the Groups screen and Balances each group's amounts, an expense's screen the one expense, Trash and Settings the trash. Each save and each return to a screen read them all again. #206 asks the app to stay as fast with 500,000 expenses, a lifetime of them, and leaves to the session that implements it whether "a screen reads only what it shows" is a decision of its own (it is: it moves what the lists show from JavaScript into SQL).

What was measured, with `apps/mobile/tests/tools/large-ledger.ts`, which writes a phone database with 500,000 expenses over 40 years (70% personal, the rest in three groups that are not shared), on the owner's Mac in Node's SQLite with the machine's load at 3 to 10:

- Reading every expense for the cards, as the lists did: 7.9 to 9.4 seconds, and the process grew to 2.2 GB, before any screen drew a card.
- With an index of the expenses by date, and one by space and date, through the queries this decision makes: a month's first 100 cards in 1 to 18 ms and its count and totals in 2 to 3 ms, a year's count and totals in 30 ms, All Time's first 100 cards in 1 to 14 ms, a group of 100,000 expenses' first 100 cards in 1 ms and its count and totals in 32 ms, and the cards in the trash, with an index of their own, in 5 ms. Adding the three indexes to a database of 500,000 expenses took 1.5 seconds.
- What still looks at every expense a list can show: All Time's count on the expense list, 1.2 seconds; what the filter offers, 0.9 seconds on the expense list and 0.3 on that group's screen; that group's balances, 0.5 seconds, and all three groups' 0.8; the words a search looks in, 0.9 seconds; Recently Edited and the two amount orders on All Time, 1.0 to 1.4 seconds.

On an iPhone 17 simulator (iOS 26.5) on the same Mac, a Release build of this change on the same database, timed by throwaway marks in its JavaScript: the first start, with the migration that adds the indexes, showed the first cards 2.5 seconds after launch; later starts 0.6 to 1.0 seconds after it, the JavaScript itself starting 0.5 to 0.7 seconds after launch (0.8 seconds on an empty database). After a period was chosen, its first cards came 0.12 to 0.16 seconds later; the count of All Time came 2.3 to 3.3 seconds later, about three times as slow as in Node. A group of 100,000 expenses showed its cards and total 0.18 seconds after its screen opened. Scrolling All Time through 1,200 cards read them 100 at a time and moved the app's memory from 364 MB to between 500 and 730 MB and back, not up with each page.

ADR-0006 keeps one connection that runs one operation at a time, so a read that takes a second delays every other read and write by as much. The first build on the simulator showed what that does: the cards of All Time waited 4.5 seconds behind its count, because the statements of the cards' read were queued one after another and the count's came between them, and a change made on a group's screen reached its cards 2.6 seconds later, behind the reads of the screens under it.

Also considered:

- Storing a subtotal per month, kept up to date by every write, so that All Time's count and the group balances need no pass over the expenses: every path that writes an expense (the form, the trash, a category's move, applied events, an import) would have to keep it right, and a SQLite trigger cannot do it, since an export file may hold none (BACKUP-24.1). The issue leaves it for when a measurement is over the standard; the ones above are, on the Mac, for those whole-list numbers only. It stays for the owner to decide, since a table in the schema is in every export file from then on.
- Searching in SQL: SQLite's `lower` and `LIKE` change the case of ASCII letters only, so a search for "é" would stop finding "É". A full-text index is #197's to decide.
- Wider indexes that cover the columns those passes read: the file grew by 38% and the passes did not get faster.

## Decision

- A list (the expense list, a group's screen) reads from the database only the cards it shows: the period, the filter and the order are the conditions and the order of one query, which reads the first 100 cards and 100 more each time the end of those read comes near. The count, the totals, whether the list has any expense, and the latest expense before an empty period are queries that count and sum. A search reads the words of every expense the list can show and matches them in JavaScript as before, then reads the cards of the first matches.
- What the filter offers is read only while Filters is open, a filter is on, or the amount popover is open, and the last options read stay until the next read.
- Each group's amounts (the Groups screen, a group's screen, Balances, leaving a group): the database sums, per currency, the total of the group's expenses out of the trash and each participant's payments and shares, read as text so that no digit is lost above 2^53, and `groupAmounts` in `packages/domain` turns those sums into each member's paid, share and net. The rule stays in one place (ADR-0002); what it starts from is now the sums, not every expense.
- An expense's screen reads that expense and the one its duplicate block shows. Trash and Settings read the expenses in the trash.
- The conditions and orders that used to be JavaScript are SQL in one place, `apps/mobile/src/ledger/expense-list.ts`, which also tells whether a filter hides an expense just added or put back (LEDGER-142.1). A test compares what it picks, orders, counts, totals, offers and hides, and the group amounts, with the JavaScript the app used, on random data.
- A read for a screen queues all its statements at once, and the statements of a list's cards before its count. When the expenses change, a screen that another covers queues its reads after those of the screen in sight; it still reads them then. A screen reads again when it comes back into focus, and not when another screen covers it: a group's screen has several reads, each renders it again, and under a sheet that had just opened (Group Categories) those renders held up the sheet's scrolling, which `category-vertical-scroll.yaml` failed on 7 times in 9.
- The indexes are a migration at the end of the list (ADR-0006): the expenses by date, by space and date, and those in the trash.
- Insights still reads every expense: #199 changes what it needs.

## Consequences

- With 500,000 expenses, a month, a year, the first page of All Time and a group's first page are read in milliseconds, and memory grows with the pages scrolled through, not with the phone's expenses.
- All Time's count on the expense list, a group's balances, the options of the filter, a search, and the orders other than Newest and Oldest First over All Time still take as long as the list has expenses, up to about a second and a half at 500,000 on the Mac and about three times that on the simulator. The cards come before the count and the totals, which are a read of their own, but a read that comes after such a pass waits for it. Nobody has measured any of it on a phone.
- The first start after the update adds the indexes, which takes time in proportion to the expenses: 1.5 seconds for 500,000 on the Mac, and that start showed its first cards after 2.5 seconds on the simulator.
- A list's cards stay as last read until the next read is in, so they can change a moment after its period or filter does. Its count, its totals and the notice of an empty period show only what was read for the period and filter it is on: until that is read, the total line shows nothing, as before the first read (LEDGER-43.3), and not another period's total.
- A read that comes back for an earlier key must not meet data that another hook has already read anew. Each group's amounts are therefore worked out at every render from the sums last read and the members the group has then, so a member that another phone adds while Balances is open has a balance at once (SYNC-36.4).
- The scroll bar grows as pages are read.
- An older export file gets the indexes when the import upgrades it, and the import compares them as it compares tables (BACKUP-24.1).
- A list's conditions exist once, in SQL; the JavaScript they replaced is kept only in the comparison test, as what the SQL has to match.
- Possible duplicates are still worked out from every expense of each shared ledger (ADR-0035), at every read of a list.
